package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.net.InetAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.List;

/** Real TLS handshakes against validated, pinned addresses. */
@Component
@RequiredArgsConstructor
public class TlsProbe {

    /** What one successful handshake revealed. */
    public record Handshake(
            String protocol,
            String cipherSuite,
            String alpn,
            InetAddress remote,
            long connectMs,
            long tlsMs) {}

    private final PinnedHttpClient client;
    private final ScannerProperties properties;

    /**
     * Connects to the pinned addresses and completes a handshake restricted to the given protocol,
     * suite and ALPN lists. A {@code recorder} captures the chain; without one, any certificate is
     * accepted (the probe sends no data).
     */
    public Handshake handshake(
            ScanSession session,
            List<InetAddress> addresses,
            String host,
            int port,
            String[] protocols,
            String[] suites,
            String[] alpn,
            RecordingTrustManager recorder)
            throws IOException {
        long start = System.nanoTime();
        Socket tcp = client.connect(session, addresses, port);
        try {
            long connectMs = (System.nanoTime() - start) / 1_000_000L;
            SSLContext ctx = recorder != null ? TlsSupport.custom(recorder) : TlsSupport.trustAll();
            SSLSocket ssl = TlsSupport.wrap(ctx, tcp, host, port, protocols, suites, alpn, false);
            session.track(ssl);
            ssl.setSoTimeout(session.timeout(properties.getHandshakeTimeoutMs()));
            long t = System.nanoTime();
            ssl.startHandshake();
            long tlsMs = (System.nanoTime() - t) / 1_000_000L;
            String negotiatedAlpn = ssl.getApplicationProtocol();
            return new Handshake(
                    ssl.getSession().getProtocol(),
                    ssl.getSession().getCipherSuite(),
                    negotiatedAlpn == null || negotiatedAlpn.isEmpty() ? null : negotiatedAlpn,
                    ((java.net.InetSocketAddress) tcp.getRemoteSocketAddress()).getAddress(),
                    connectMs,
                    tlsMs);
        } finally {
            session.untrack(tcp);
            try {
                tcp.close();
            } catch (IOException ignored) {
                // nothing to do
            }
        }
    }

    /**
     * Sends a hand-built ClientHello for TLS 1.0 or 1.1 (minor 1 or 2) and reports whether the
     * server answers with a ServerHello of exactly that version. The JVM refuses to speak these
     * versions, so this is the only way to test them. {@code null} when it could not be decided.
     */
    public Boolean legacyProtocolAccepted(
            ScanSession session, List<InetAddress> addresses, String host, int port, int minor) {
        Socket tcp = null;
        try {
            tcp = client.connect(session, addresses, port);
            tcp.setSoTimeout(session.timeout(properties.getHandshakeTimeoutMs()));
            tcp.getOutputStream().write(clientHello(host, minor));
            tcp.getOutputStream().flush();
            DataInputStream in = new DataInputStream(tcp.getInputStream());
            int type = in.readUnsignedByte();
            in.readUnsignedShort(); // record version
            int length = in.readUnsignedShort();
            if (type == 0x15) return false; // alert
            if (type != 0x16 || length < 6) return false;
            int handshakeType = in.readUnsignedByte();
            in.readNBytes(3);
            int major = in.readUnsignedByte();
            int serverMinor = in.readUnsignedByte();
            return handshakeType == 2 && major == 3 && serverMinor == minor;
        } catch (SocketTimeoutException | ScanSession.DeadlineExceeded e) {
            return null;
        } catch (EOFException e) {
            return false;
        } catch (IOException e) {
            return session.expired() ? null : false;
        } finally {
            if (tcp != null) {
                session.untrack(tcp);
                try {
                    tcp.close();
                } catch (IOException ignored) {
                    // nothing to do
                }
            }
        }
    }

    static byte[] clientHello(String host, int minor) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(3);
        body.write(minor);
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        body.writeBytes(random);
        body.write(0); // empty session id
        int[] suites = {
            0xc014, 0xc013, 0xc00a, 0xc009, 0x0039, 0x0033, 0x0035, 0x002f, 0x000a, 0x0005, 0x0004, 0x00ff
        };
        body.write(0);
        body.write(suites.length * 2);
        for (int s : suites) {
            body.write(s >> 8);
            body.write(s & 0xff);
        }
        body.write(1);
        body.write(0); // null compression

        ByteArrayOutputStream ext = new ByteArrayOutputStream();
        if (!TlsSupport.isLiteral(host)) {
            byte[] name = host.getBytes(StandardCharsets.US_ASCII);
            writeExt(ext, 0, concat(u16(name.length + 3), new byte[] {0}, u16(name.length), name));
        }
        writeExt(ext, 0x0a, concat(u16(6), u16(0x0017), u16(0x0018), u16(0x0019)));
        writeExt(ext, 0x0b, new byte[] {1, 0});
        byte[] extBytes = ext.toByteArray();
        body.writeBytes(u16(extBytes.length));
        body.writeBytes(extBytes);

        byte[] hello = body.toByteArray();
        ByteArrayOutputStream record = new ByteArrayOutputStream();
        record.write(0x16);
        record.write(3);
        record.write(1);
        record.writeBytes(u16(hello.length + 4));
        record.write(1);
        record.write(0);
        record.writeBytes(u16(hello.length));
        record.writeBytes(hello);
        return record.toByteArray();
    }

    private static void writeExt(ByteArrayOutputStream out, int type, byte[] data) {
        out.writeBytes(u16(type));
        out.writeBytes(u16(data.length));
        out.writeBytes(data);
    }

    private static byte[] u16(int v) {
        return new byte[] {(byte) (v >> 8), (byte) v};
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] p : parts) out.writeBytes(p);
        return out.toByteArray();
    }
}
