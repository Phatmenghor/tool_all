package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.features.catalog.scanner.component.TargetGuard.ParsedUrl;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLSocket;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * A small HTTP/1.1 client that talks only to addresses the guard validated. It never resolves a
 * name, never uses a proxy, never sends cookies or credentials and caps everything it reads.
 */
@Component
@RequiredArgsConstructor
public class PinnedHttpClient {

    public record Header(String name, String value) {}

    public record Timing(long dnsMs, long connectMs, long tlsMs, long ttfbMs, long totalMs) {}

    /** Outcome of one request. {@code error} is a fixed code (null on success), never exception text. */
    public record HopResult(
            Integer status,
            String statusText,
            List<Header> headers,
            String remoteAddress,
            String tlsProtocol,
            long contentLength,
            long bodyBytes,
            boolean bodyTruncated,
            byte[] bodySample,
            Timing timing,
            String error) {

        public String header(String name) {
            if (headers == null) return null;
            for (Header h : headers) if (h.name().equalsIgnoreCase(name)) return h.value();
            return null;
        }
    }

    private static final class Protocol extends IOException {
        private static final long serialVersionUID = 1L;

        Protocol() {
            super("protocol");
        }
    }

    private final ScannerProperties properties;

    /**
     * Performs one request against the validated addresses.
     *
     * @param sampleLimit number of body bytes to keep (0 = none)
     * @param followingRedirects when true, the body of a redirect answer is not read
     */
    public HopResult fetch(
            ScanSession session,
            ParsedUrl url,
            TargetGuard.Resolved resolved,
            String method,
            Map<String, String> requestHeaders,
            boolean followingRedirects,
            int sampleLimit) {
        long start = System.nanoTime();
        long dnsMs = resolved.dnsMillis();
        long connectMs = 0, tlsMs = 0, ttfbMs = 0;
        String remote = null;
        String tlsProtocol = null;
        String phase = "CONNECT_FAILED";
        Socket socket = null;
        try {
            socket = connect(session, resolved.addresses(), url.port());
            remote = ((InetSocketAddress) socket.getRemoteSocketAddress()).getAddress().getHostAddress();
            connectMs = ms(start);
            Socket io = socket;
            if (url.https()) {
                phase = "TLS_FAILED";
                long t = System.nanoTime();
                SSLContext ctx = TlsSupport.custom(defaultTrust());
                SSLSocket ssl =
                        TlsSupport.wrap(ctx, socket, url.host().name(), url.port(), null, null, null, true);
                session.track(ssl);
                ssl.setSoTimeout(session.timeout(properties.getHandshakeTimeoutMs()));
                ssl.startHandshake();
                tlsProtocol = ssl.getSession().getProtocol();
                tlsMs = ms(t);
                io = ssl;
            }
            phase = "RESPONSE_INVALID";
            OutputStream out = io.getOutputStream();
            out.write(requestBytes(url, method, requestHeaders));
            out.flush();
            long sent = System.nanoTime();
            InputStream in = new BufferedInputStream(io.getInputStream(), 8192);
            io.setSoTimeout(session.timeout(properties.getReadTimeoutMs()));
            int first = in.read();
            if (first < 0) throw new Protocol();
            ttfbMs = ms(sent);

            int[] headerBudget = {properties.getMaxHeaderBytes(), properties.getMaxHeaderCount()};
            String statusLine = readLine(in, first, 512, headerBudget);
            int status;
            String text;
            List<Header> headers;
            int guard = 0;
            while (true) {
                String[] parts = statusLine.split(" ", 3);
                if (parts.length < 2 || !parts[0].startsWith("HTTP/1.") || parts[1].length() != 3) {
                    throw new Protocol();
                }
                status = Integer.parseInt(parts[1]);
                text = parts.length == 3 ? parts[2] : "";
                headers = readHeaders(session, io, in, headerBudget);
                if (status >= 100 && status < 200 && status != 101 && guard++ < 3) {
                    int b = in.read();
                    if (b < 0) throw new Protocol();
                    statusLine = readLine(in, b, 512, headerBudget);
                    continue;
                }
                break;
            }

            long contentLength = -1;
            boolean chunked = false;
            for (Header h : headers) {
                if (h.name().equalsIgnoreCase("content-length")) {
                    try {
                        long v = Long.parseLong(h.value().trim());
                        if (v >= 0) contentLength = v;
                    } catch (NumberFormatException ignored) {
                        // keep -1
                    }
                } else if (h.name().equalsIgnoreCase("transfer-encoding")
                        && h.value().toLowerCase(Locale.ROOT).contains("chunked")) {
                    chunked = true;
                }
            }
            long counted = 0;
            boolean truncated = false;
            ByteArrayOutputStream sample = new ByteArrayOutputStream();
            boolean redirect = status == 301 || status == 302 || status == 303 || status == 307 || status == 308;
            boolean bodyExpected =
                    !(followingRedirects && redirect)
                            && !method.equals("HEAD")
                            && status >= 200
                            && status != 204
                            && status != 304;
            if (bodyExpected) {
                long[] result = readBody(session, io, in, chunked, contentLength, sampleLimit, sample);
                counted = result[0];
                truncated = result[1] == 1;
            }
            Timing timing = new Timing(dnsMs, connectMs, tlsMs, ttfbMs, dnsMs + ms(start));
            return new HopResult(
                    status, text, headers, remote, tlsProtocol, contentLength, counted, truncated,
                    sampleLimit > 0 ? sample.toByteArray() : null, timing, null);
        } catch (ScanSession.DeadlineExceeded | SocketTimeoutException e) {
            return failure("TIMEOUT", remote, tlsProtocol, dnsMs, connectMs, tlsMs, ttfbMs, start);
        } catch (SSLException e) {
            return failure("TLS_FAILED", remote, tlsProtocol, dnsMs, connectMs, tlsMs, ttfbMs, start);
        } catch (IOException | RuntimeException e) {
            String code = session.expired() ? "TIMEOUT" : phase;
            return failure(code, remote, tlsProtocol, dnsMs, connectMs, tlsMs, ttfbMs, start);
        } finally {
            if (socket != null) {
                try {
                    socket.close();
                } catch (IOException ignored) {
                    // nothing to do
                }
            }
        }
    }

    private HopResult failure(
            String code, String remote, String tls, long dns, long connect, long tlsMs, long ttfb, long start) {
        return new HopResult(
                null, null, List.of(), remote, tls, -1, 0, false, null,
                new Timing(dns, connect, tlsMs, ttfb, dns + ms(start)), code);
    }

    private static long ms(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000L;
    }

    private javax.net.ssl.X509TrustManager defaultTrust() throws IOException {
        try {
            var factory = javax.net.ssl.TrustManagerFactory.getInstance(
                    javax.net.ssl.TrustManagerFactory.getDefaultAlgorithm());
            factory.init((java.security.KeyStore) null);
            for (var tm : factory.getTrustManagers()) {
                if (tm instanceof javax.net.ssl.X509TrustManager x) return x;
            }
        } catch (java.security.GeneralSecurityException e) {
            throw new IOException("trust store unavailable");
        }
        throw new IOException("trust store unavailable");
    }

    /** Opens a TCP connection to the first reachable validated address (at most three tried). */
    public Socket connect(ScanSession session, List<InetAddress> addresses, int port) throws IOException {
        IOException last = null;
        int attempts = 0;
        for (InetAddress address : addresses) {
            if (attempts++ >= 3) break;
            Socket s = new Socket(Proxy.NO_PROXY);
            try {
                session.track(s);
                s.setTcpNoDelay(true);
                s.connect(new InetSocketAddress(address, port), session.timeout(properties.getConnectTimeoutMs()));
                return s;
            } catch (IOException e) {
                last = e;
                session.untrack(s);
                try {
                    s.close();
                } catch (IOException ignored) {
                    // nothing to do
                }
                if (e instanceof SocketTimeoutException && session.expired()) throw e;
            }
        }
        throw last != null ? last : new IOException("no address");
    }

    static byte[] requestBytes(ParsedUrl url, String method, Map<String, String> custom) {
        StringBuilder sb = new StringBuilder(256);
        sb.append(method).append(' ').append(url.pathAndQuery()).append(" HTTP/1.1\r\n");
        sb.append("Host: ").append(url.hostHeader()).append("\r\n");
        boolean ua = false, accept = false, enc = false;
        if (custom != null) {
            for (Map.Entry<String, String> e : custom.entrySet()) {
                String name = e.getKey().toLowerCase(Locale.ROOT);
                ua |= name.equals("user-agent");
                accept |= name.equals("accept");
                enc |= name.equals("accept-encoding");
                sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
            }
        }
        if (!ua) sb.append("User-Agent: LearningModeScanner/1.0\r\n");
        if (!accept) sb.append("Accept: */*\r\n");
        if (!enc) sb.append("Accept-Encoding: identity\r\n");
        sb.append("Connection: close\r\n\r\n");
        return sb.toString().getBytes(StandardCharsets.ISO_8859_1);
    }

    private List<Header> readHeaders(ScanSession session, Socket io, InputStream in, int[] budget)
            throws IOException {
        List<Header> headers = new ArrayList<>();
        while (true) {
            io.setSoTimeout(session.timeout(properties.getReadTimeoutMs()));
            int b = in.read();
            if (b < 0) throw new Protocol();
            String line = readLine(in, b, 8192, budget);
            if (line.isEmpty()) return headers;
            if (--budget[1] < 0) throw new Protocol();
            int colon = line.indexOf(':');
            if (colon <= 0 || line.charAt(0) == ' ' || line.charAt(0) == '\t') throw new Protocol();
            String name = line.substring(0, colon);
            if (name.indexOf(' ') >= 0) throw new Protocol();
            headers.add(new Header(name, line.substring(colon + 1).strip()));
        }
    }

    /** Reads one line whose first byte is already read; enforces the shared header byte budget. */
    private static String readLine(InputStream in, int firstByte, int max, int[] budget)
            throws IOException {
        StringBuilder sb = new StringBuilder();
        int b = firstByte;
        while (b != '\n') {
            if (b < 0) throw new Protocol();
            if (--budget[0] < 0 || sb.length() >= max) throw new Protocol();
            sb.append((char) b);
            b = in.read();
        }
        int n = sb.length();
        if (n > 0 && sb.charAt(n - 1) == '\r') sb.setLength(n - 1);
        return sb.toString();
    }

    /** Returns {bytesCounted, truncated(0/1)}; counts at most {@code maxBodyBytes}. */
    private long[] readBody(
            ScanSession session,
            Socket io,
            InputStream in,
            boolean chunked,
            long contentLength,
            int sampleLimit,
            ByteArrayOutputStream sample)
            throws IOException {
        long cap = properties.getMaxBodyBytes();
        long counted = 0;
        byte[] buf = new byte[8192];
        if (chunked) {
            int[] lineBudget = {65_536, Integer.MAX_VALUE};
            while (true) {
                io.setSoTimeout(session.timeout(properties.getReadTimeoutMs()));
                int b = in.read();
                if (b < 0) throw new Protocol();
                String size = readLine(in, b, 64, lineBudget);
                lineBudget[0] = 65_536;
                int semi = size.indexOf(';');
                if (semi >= 0) size = size.substring(0, semi);
                long chunk;
                try {
                    chunk = Long.parseLong(size.strip(), 16);
                } catch (NumberFormatException e) {
                    throw new Protocol();
                }
                if (chunk < 0) throw new Protocol();
                if (chunk == 0) return new long[] {counted, 0};
                long left = chunk;
                while (left > 0) {
                    session.check();
                    io.setSoTimeout(session.timeout(properties.getReadTimeoutMs()));
                    int n = in.read(buf, 0, (int) Math.min(buf.length, left));
                    if (n < 0) throw new Protocol();
                    left -= n;
                    counted += n;
                    keep(sample, buf, n, sampleLimit);
                    if (counted >= cap) return new long[] {Math.min(counted, cap), 1};
                }
                int cr = in.read();
                int lf = in.read();
                if (cr != '\r' || lf != '\n') throw new Protocol();
            }
        }
        long remaining = contentLength >= 0 ? contentLength : Long.MAX_VALUE;
        while (remaining > 0) {
            session.check();
            io.setSoTimeout(session.timeout(properties.getReadTimeoutMs()));
            int n = in.read(buf, 0, (int) Math.min(buf.length, remaining));
            if (n < 0) {
                if (contentLength >= 0) throw new Protocol();
                break; // body delimited by connection close
            }
            remaining -= n;
            counted += n;
            keep(sample, buf, n, sampleLimit);
            if (counted >= cap) {
                boolean more = contentLength < 0 || contentLength > cap;
                return new long[] {Math.min(counted, cap), more ? 1 : 0};
            }
        }
        return new long[] {counted, 0};
    }

    private static void keep(ByteArrayOutputStream sample, byte[] buf, int n, int limit) {
        int room = limit - sample.size();
        if (room > 0) sample.write(buf, 0, Math.min(room, n));
    }
}
