package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import com.shadowtools.features.catalog.scanner.dto.response.DnsScanResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A minimal DNS stub client (UDP, TCP on truncation) that asks only the configured public
 * resolvers, so internal DNS is never consulted. A hand-rolled client is used because the JDK's
 * JNDI DNS provider has no CAA support and little control over timeouts.
 */
@Component
@RequiredArgsConstructor
public class MiniDnsClient {

    public static final Map<String, Integer> TYPES =
            Map.of("A", 1, "NS", 2, "CNAME", 5, "SOA", 6, "PTR", 12, "MX", 15, "TXT", 16, "AAAA", 28, "CAA", 257);

    /** Result of one question. */
    public record Answer(String status, List<DnsScanResponse.Record> records) {}

    private static final int MAX_RECORDS = 100;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ScannerProperties properties;

    public Answer query(ScanSession session, String name, String type) {
        int qtype = TYPES.get(type);
        String lastStatus = "TIMEOUT";
        for (String server : properties.getDnsServers()) {
            if (session.expired()) return new Answer("TIMEOUT", List.of());
            try {
                byte[] reply = exchange(session, server, name, qtype);
                Answer answer = parse(reply, type);
                if (answer != null) return answer;
                lastStatus = "ERROR";
            } catch (ScanSession.DeadlineExceeded e) {
                return new Answer("TIMEOUT", List.of());
            } catch (IOException | RuntimeException e) {
                lastStatus = session.expired() ? "TIMEOUT" : "TIMEOUT";
            }
        }
        return new Answer(lastStatus, List.of());
    }

    private byte[] exchange(ScanSession session, String server, String name, int qtype) throws IOException {
        InetAddress address = InetAddress.getByName(server); // configured literal, no lookup
        int id = RANDOM.nextInt(0x10000);
        byte[] question = buildQuery(id, name, qtype);
        try (DatagramSocket udp = new DatagramSocket()) {
            session.track(udp::close);
            udp.setSoTimeout(session.timeout(properties.getDnsTimeoutMs()));
            udp.connect(new InetSocketAddress(address, properties.getDnsServerPort()));
            udp.send(new DatagramPacket(question, question.length));
            byte[] buf = new byte[4096];
            DatagramPacket packet = new DatagramPacket(buf, buf.length);
            while (true) {
                udp.receive(packet);
                if (packet.getLength() >= 12 && ((buf[0] & 0xff) << 8 | (buf[1] & 0xff)) == id) break;
            }
            byte[] reply = java.util.Arrays.copyOf(buf, packet.getLength());
            if ((reply[2] & 0x02) == 0) return reply; // not truncated
        }
        try (Socket tcp = new Socket(java.net.Proxy.NO_PROXY)) {
            session.track(tcp);
            tcp.connect(new InetSocketAddress(address, properties.getDnsServerPort()), session.timeout(properties.getDnsTimeoutMs()));
            tcp.setSoTimeout(session.timeout(properties.getDnsTimeoutMs()));
            var out = tcp.getOutputStream();
            out.write(new byte[] {(byte) (question.length >> 8), (byte) question.length});
            out.write(question);
            out.flush();
            DataInputStream in = new DataInputStream(tcp.getInputStream());
            int len = in.readUnsignedShort();
            byte[] reply = in.readNBytes(len);
            if (reply.length != len || len < 12 || (((reply[0] & 0xff) << 8) | (reply[1] & 0xff)) != id) {
                throw new IOException("bad reply");
            }
            return reply;
        }
    }

    static byte[] buildQuery(int id, String name, int qtype) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(id >> 8);
        out.write(id);
        out.write(0x01); // RD
        out.write(0x00);
        out.write(0);
        out.write(1); // QDCOUNT
        out.write(0);
        out.write(0); // ANCOUNT
        out.write(0);
        out.write(0); // NSCOUNT
        out.write(0);
        out.write(1); // ARCOUNT (EDNS0)
        for (String label : name.split("\\.")) {
            byte[] b = label.getBytes(StandardCharsets.US_ASCII);
            out.write(b.length);
            out.write(b, 0, b.length);
        }
        out.write(0);
        out.write(qtype >> 8);
        out.write(qtype);
        out.write(0);
        out.write(1); // IN
        // OPT pseudo record advertising a 4096-byte UDP payload
        out.write(0);
        out.write(0);
        out.write(41);
        out.write(0x10);
        out.write(0x00);
        out.writeBytes(new byte[] {0, 0, 0, 0, 0, 0});
        return out.toByteArray();
    }

    /** Null when the reply is unusable. */
    static Answer parse(byte[] m, String wantedType) {
        if (m.length < 12) return null;
        int rcode = m[3] & 0x0f;
        int qd = u16(m, 4);
        int an = u16(m, 6);
        int pos = 12;
        try {
            for (int i = 0; i < qd; i++) pos = skipName(m, pos) + 4;
            if (rcode == 3) return new Answer("NXDOMAIN", List.of());
            if (rcode == 2) return new Answer("SERVFAIL", List.of());
            if (rcode == 5) return new Answer("REFUSED", List.of());
            if (rcode != 0) return new Answer("ERROR", List.of());
            int wanted = TYPES.get(wantedType);
            boolean addressQuery = wantedType.equals("A") || wantedType.equals("AAAA");
            List<DnsScanResponse.Record> records = new ArrayList<>();
            for (int i = 0; i < an && records.size() < MAX_RECORDS; i++) {
                String owner = readName(m, pos);
                pos = skipName(m, pos);
                int type = u16(m, pos);
                long ttl = ((long) u16(m, pos + 4) << 16) | u16(m, pos + 6);
                int rdlen = u16(m, pos + 8);
                int rd = pos + 10;
                pos = rd + rdlen;
                if (pos > m.length) return null;
                if (type == wanted) {
                    records.add(decode(m, rd, rdlen, type, owner, ttl));
                } else if (addressQuery && type == 5) {
                    var rec = decode(m, rd, rdlen, type, owner, ttl);
                    rec.fields().put("recordType", "CNAME");
                    records.add(rec);
                }
            }
            boolean any = records.stream().anyMatch(r -> !"CNAME".equals(r.fields().get("recordType")) || !addressQuery);
            return new Answer(records.isEmpty() || !any && addressQuery ? "NODATA" : "OK", records);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static DnsScanResponse.Record decode(byte[] m, int rd, int len, int type, String owner, long ttl) {
        Map<String, Object> f = new LinkedHashMap<>();
        String data;
        switch (type) {
            case 1 -> data = (m[rd] & 0xff) + "." + (m[rd + 1] & 0xff) + "." + (m[rd + 2] & 0xff) + "." + (m[rd + 3] & 0xff);
            case 28 -> data = ipv6(m, rd);
            case 2, 5, 12 -> data = readName(m, rd);
            case 15 -> {
                int pref = u16(m, rd);
                String ex = readName(m, rd + 2);
                if (ex.isEmpty()) ex = "."; // null MX (RFC 7505)
                f.put("priority", pref);
                f.put("exchange", ex);
                data = pref + " " + ex;
            }
            case 16 -> {
                List<String> strings = new ArrayList<>();
                int p = rd;
                while (p < rd + len) {
                    int l = m[p] & 0xff;
                    strings.add(new String(m, p + 1, l, StandardCharsets.UTF_8));
                    p += 1 + l;
                }
                f.put("strings", strings);
                data = String.join("", strings);
            }
            case 6 -> {
                String mname = readName(m, rd);
                int p = skipName(m, rd);
                String rname = readName(m, p);
                p = skipName(m, p);
                long serial = u32(m, p), refresh = u32(m, p + 4), retry = u32(m, p + 8), expire = u32(m, p + 12), min = u32(m, p + 16);
                f.put("mname", mname);
                f.put("rname", rname);
                f.put("serial", serial);
                f.put("refresh", refresh);
                f.put("retry", retry);
                f.put("expire", expire);
                f.put("minimum", min);
                data = mname + " " + rname + " " + serial + " " + refresh + " " + retry + " " + expire + " " + min;
            }
            case 257 -> {
                int flags = m[rd] & 0xff;
                int tagLen = m[rd + 1] & 0xff;
                String tag = new String(m, rd + 2, tagLen, StandardCharsets.US_ASCII);
                String value = new String(m, rd + 2 + tagLen, len - 2 - tagLen, StandardCharsets.UTF_8);
                f.put("flags", flags);
                f.put("tag", tag);
                f.put("value", value);
                data = flags + " " + tag + " \"" + value + "\"";
            }
            default -> data = "";
        }
        return new DnsScanResponse.Record(owner, ttl, data, f);
    }

    private static String ipv6(byte[] m, int off) {
        int[] g = new int[8];
        for (int i = 0; i < 8; i++) g[i] = u16(m, off + i * 2);
        int bestStart = -1, bestLen = 0;
        for (int i = 0; i < 8; ) {
            if (g[i] != 0) { i++; continue; }
            int j = i;
            while (j < 8 && g[j] == 0) j++;
            if (j - i > bestLen && j - i >= 2) { bestStart = i; bestLen = j - i; }
            i = j;
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 8; i++) {
            if (i == bestStart) {
                sb.append("::");
                i += bestLen - 1;
                continue;
            }
            if (sb.length() > 0 && sb.charAt(sb.length() - 1) != ':') sb.append(':');
            sb.append(Integer.toHexString(g[i]));
        }
        return sb.toString();
    }

    private static int u16(byte[] m, int p) {
        return ((m[p] & 0xff) << 8) | (m[p + 1] & 0xff);
    }

    private static long u32(byte[] m, int p) {
        return ((long) u16(m, p) << 16) | u16(m, p + 2);
    }

    private static int skipName(byte[] m, int pos) {
        while (true) {
            int l = m[pos] & 0xff;
            if (l == 0) return pos + 1;
            if ((l & 0xc0) == 0xc0) return pos + 2;
            pos += 1 + l;
        }
    }

    private static String readName(byte[] m, int pos) {
        StringBuilder sb = new StringBuilder();
        int jumps = 0;
        while (true) {
            int l = m[pos] & 0xff;
            if (l == 0) break;
            if ((l & 0xc0) == 0xc0) {
                if (++jumps > 10) throw new IllegalArgumentException();
                pos = ((l & 0x3f) << 8) | (m[pos + 1] & 0xff);
                continue;
            }
            if (sb.length() > 0) sb.append('.');
            sb.append(new String(m, pos + 1, l, StandardCharsets.ISO_8859_1));
            pos += 1 + l;
            if (sb.length() > 255) throw new IllegalArgumentException();
        }
        return sb.toString();
    }
}
