package com.shadowtools.features.catalog.scanner.component;

import java.net.InetAddress;
import java.util.List;

/** Decides which addresses the scanner may ever connect to: public unicast only. */
public final class IpPolicy {

    private record Net(byte[] prefix, int bits) {
        boolean contains(byte[] address) {
            if (address.length != prefix.length) return false;
            int full = bits / 8;
            for (int i = 0; i < full; i++) if (address[i] != prefix[i]) return false;
            int rest = bits % 8;
            if (rest == 0) return true;
            int mask = 0xFF << (8 - rest) & 0xFF;
            return (address[full] & mask) == (prefix[full] & mask);
        }
    }

    private static Net v4(String text, int bits) {
        String[] p = text.split("\\.");
        byte[] b = new byte[4];
        for (int i = 0; i < 4; i++) b[i] = (byte) Integer.parseInt(p[i]);
        return new Net(b, bits);
    }

    private static Net v6(String hexGroups, int bits) {
        // Eight 16-bit groups written in hex, e.g. "fc00:0:0:0:0:0:0:0".
        String[] g = hexGroups.split(":");
        byte[] b = new byte[16];
        for (int i = 0; i < 8; i++) {
            int v = Integer.parseInt(g[i], 16);
            b[i * 2] = (byte) (v >> 8);
            b[i * 2 + 1] = (byte) v;
        }
        return new Net(b, bits);
    }

    private static final List<Net> BLOCKED_V4 =
            List.of(
                    v4("0.0.0.0", 8), // "this network", unspecified
                    v4("10.0.0.0", 8), // RFC1918
                    v4("100.64.0.0", 10), // CGNAT, includes 100.100.100.200 (Alibaba metadata)
                    v4("127.0.0.0", 8), // loopback
                    v4("169.254.0.0", 16), // link-local, 169.254.169.254, 169.254.170.2
                    v4("172.16.0.0", 12), // RFC1918
                    v4("192.0.0.0", 24), // IETF protocol assignments, 192.0.0.192 (Oracle)
                    v4("192.0.2.0", 24), // TEST-NET-1
                    v4("192.88.99.0", 24), // 6to4 relay anycast
                    v4("192.168.0.0", 16), // RFC1918
                    v4("198.18.0.0", 15), // benchmarking
                    v4("198.51.100.0", 24), // TEST-NET-2
                    v4("203.0.113.0", 24), // TEST-NET-3
                    v4("224.0.0.0", 4), // multicast
                    v4("240.0.0.0", 4), // reserved, broadcast
                    v4("168.63.129.16", 32)); // Azure wire server

    /** Only global unicast 2000::/3 is allowed; these are carved out of it. */
    private static final Net V6_GLOBAL_UNICAST = v6("2000:0:0:0:0:0:0:0", 3);

    private static final List<Net> BLOCKED_V6_WITHIN_GLOBAL =
            List.of(
                    v6("2001:0:0:0:0:0:0:0", 32), // Teredo
                    v6("2001:db8:0:0:0:0:0:0", 32), // documentation
                    v6("2002:0:0:0:0:0:0:0", 16), // 6to4 (embeds IPv4)
                    v6("3fff:0:0:0:0:0:0:0", 20)); // documentation

    private IpPolicy() {}

    public static boolean isBlocked(InetAddress address) {
        byte[] b = address.getAddress();
        if (b.length == 16 && isIpv4Mapped(b)) {
            b = new byte[] {b[12], b[13], b[14], b[15]};
        }
        if (b.length == 4) {
            for (Net net : BLOCKED_V4) if (net.contains(b)) return true;
            return false;
        }
        if (!V6_GLOBAL_UNICAST.contains(b)) return true; // ::, ::1, fc00::/7, fe80::/10, ff00::/8, ...
        for (Net net : BLOCKED_V6_WITHIN_GLOBAL) if (net.contains(b)) return true;
        return false;
    }

    private static boolean isIpv4Mapped(byte[] b) {
        for (int i = 0; i < 10; i++) if (b[i] != 0) return false;
        return b[10] == (byte) 0xFF && b[11] == (byte) 0xFF;
    }
}
