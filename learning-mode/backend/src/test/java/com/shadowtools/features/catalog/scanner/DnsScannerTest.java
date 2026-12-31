package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.dto.request.DnsScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.DnsScanResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** DNS scans against a tiny fake UDP name server on loopback. */
class DnsScannerTest {

    private DatagramSocket dnsServer;
    private final List<String> asked = new CopyOnWriteArrayList<>();

    @BeforeEach
    void startFakeDns() throws Exception {
        dnsServer = new DatagramSocket(0, InetAddress.getLoopbackAddress());
        Thread.ofVirtual().start(() -> {
            byte[] buf = new byte[512];
            while (!dnsServer.isClosed()) {
                try {
                    DatagramPacket in = new DatagramPacket(buf, buf.length);
                    dnsServer.receive(in);
                    byte[] reply = answer(java.util.Arrays.copyOf(buf, in.getLength()));
                    if (reply != null) dnsServer.send(new DatagramPacket(reply, reply.length, in.getSocketAddress()));
                } catch (Exception ignored) {
                    // socket closed
                }
            }
        });
    }

    @AfterEach
    void stop() {
        dnsServer.close();
    }

    private ScannerRig rig() {
        return new ScannerRig(p -> {
            p.setDnsServers(List.of("127.0.0.1"));
            p.setDnsServerPort(dnsServer.getLocalPort());
            p.setDnsTimeoutMs(500);
            p.setDnsDeadlineMs(3_000);
        });
    }

    private DnsScanRequest req(String name, String... types) {
        DnsScanRequest r = new DnsScanRequest();
        r.setName(name);
        if (types.length > 0) r.setTypes(List.of(types));
        return r;
    }

    private DnsScanResponse.Result result(DnsScanResponse res, String type) {
        return res.results().stream().filter(x -> x.type().equals(type)).findFirst().orElseThrow();
    }

    @Test
    void returnsParsedRecordsForEveryType() {
        DnsScanResponse res = rig().dns.scan(req("Example.TEST.", "a", "AAAA", "MX", "TXT", "NS", "SOA", "CAA", "CNAME"));
        assertThat(res.name()).isEqualTo("example.test");
        assertThat(result(res, "A").status()).isEqualTo("OK");
        assertThat(result(res, "A").records().get(0).data()).isEqualTo("93.184.216.34");
        assertThat(result(res, "A").records().get(0).ttl()).isEqualTo(300);
        assertThat(result(res, "AAAA").records().get(0).data()).isEqualTo("2606:2800:21f:cb07:6820:80da:af6b:8b2c");
        assertThat(result(res, "MX").records().get(0).fields()).containsEntry("priority", 10).containsEntry("exchange", "mail.example.test");
        assertThat(result(res, "TXT").records().get(0).data()).isEqualTo("v=spf1 -all");
        assertThat(result(res, "NS").records().get(0).data()).isEqualTo("ns1.example.test");
        assertThat(result(res, "SOA").records().get(0).fields()).containsEntry("serial", 2024010101L).containsEntry("mname", "ns1.example.test");
        assertThat(result(res, "CAA").records().get(0).fields()).containsEntry("tag", "issue").containsEntry("value", "letsencrypt.org").containsEntry("flags", 0);
        assertThat(result(res, "CNAME").status()).isEqualTo("NODATA");
    }

    @Test
    void reportsNxdomainAndTimeout() {
        assertThat(result(rig().dns.scan(req("gone.test", "A")), "A").status()).isEqualTo("NXDOMAIN");
        assertThat(result(rig().dns.scan(req("silent.test", "A")), "A").status()).isEqualTo("TIMEOUT");
    }

    @Test
    void defaultTypesAreUsedWhenNoneGiven() {
        DnsScanResponse res = rig().dns.scan(req("example.test"));
        assertThat(res.results()).extracting(DnsScanResponse.Result::type)
                .containsExactly("A", "AAAA", "CNAME", "MX", "TXT", "NS");
    }

    @Test
    void ptrForPublicAddressUsesReverseName() {
        DnsScanResponse res = rig().dns.scan(req("93.184.216.34", "PTR"));
        assertThat(res.name()).isEqualTo("34.216.184.93.in-addr.arpa");
        assertThat(asked).contains("34.216.184.93.in-addr.arpa");
        assertThat(result(res, "PTR").records().get(0).data()).isEqualTo("host.example.test");
        assertThat(rig().dns.scan(req("34.216.184.93.in-addr.arpa")).results()).extracting(DnsScanResponse.Result::type).containsExactly("PTR");
    }

    @Test
    void internalNamesAndPrivateAddressesAreRefused() {
        ScannerRig rig = rig();
        for (String name : new String[] {"localhost", "db.internal", "printer.local", "intranet", "127.0.0.1", "10.1.2.3",
                "169.254.169.254", "[::1]", "::1", "fd00:ec2::254", "1.2.168.192.in-addr.arpa", "0x7f.1", "2130706433"}) {
            assertThatThrownBy(() -> rig.dns.scan(req(name, "PTR"))).as(name)
                    .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.getStatus().value()).isIn(400, 403));
        }
        assertThatThrownBy(() -> rig.dns.scan(req("93.184.216.34", "A"))).isInstanceOf(BusinessException.class);
        assertThat(asked).isEmpty(); // nothing was ever sent to a resolver for those
    }

    // ─── fake server ────────────────────────────────────────────────────────

    private byte[] answer(byte[] q) {
        int pos = 12;
        List<String> labels = new ArrayList<>();
        while (q[pos] != 0) {
            int l = q[pos] & 0xff;
            labels.add(new String(q, pos + 1, l, StandardCharsets.US_ASCII));
            pos += 1 + l;
        }
        int nameEnd = pos + 1;
        int qtype = ((q[nameEnd] & 0xff) << 8) | (q[nameEnd + 1] & 0xff);
        String name = String.join(".", labels);
        asked.add(name);
        if (name.equals("silent.test")) return null;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(q, 0, 2);
        List<byte[]> answers = new ArrayList<>();
        int rcode = 0;
        if (name.equals("gone.test")) {
            rcode = 3;
        } else if (name.equals("example.test")) {
            switch (qtype) {
                case 1 -> answers.add(rr(1, new byte[] {93, (byte) 184, (byte) 216, 34}));
                case 28 -> answers.add(rr(28, java.util.HexFormat.of().parseHex("260628000 21fcb07682080daaf6b8b2c".replace(" ", ""))));
                case 15 -> answers.add(rr(15, cat(new byte[] {0, 10}, name("mail.example.test"))));
                case 16 -> answers.add(rr(16, cat(new byte[] {11}, "v=spf1 -all".getBytes(StandardCharsets.US_ASCII))));
                case 2 -> answers.add(rr(2, name("ns1.example.test")));
                case 6 -> answers.add(rr(6, cat(name("ns1.example.test"), name("hostmaster.example.test"),
                        u32(2024010101L), u32(7200), u32(3600), u32(1209600), u32(300))));
                case 257 -> answers.add(rr(257, cat(new byte[] {0, 5}, "issue".getBytes(StandardCharsets.US_ASCII),
                        "letsencrypt.org".getBytes(StandardCharsets.US_ASCII))));
                default -> { }
            }
        } else if (name.endsWith("in-addr.arpa") && qtype == 12) {
            answers.add(rr(12, name("host.example.test")));
        }
        out.write(0x81);
        out.write(0x80 | rcode);
        out.write(q, 4, 2); // QDCOUNT
        out.write(0);
        out.write(answers.size());
        out.write(0);
        out.write(0);
        out.write(0);
        out.write(0);
        out.write(q, 12, nameEnd + 4 - 12); // question
        for (byte[] a : answers) out.writeBytes(a);
        return out.toByteArray();
    }

    private static byte[] rr(int type, byte[] rdata) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(0xc0);
        o.write(0x0c); // pointer to the question name
        o.write(type >> 8);
        o.write(type);
        o.write(0);
        o.write(1);
        o.writeBytes(u32(300));
        o.write(rdata.length >> 8);
        o.write(rdata.length);
        o.writeBytes(rdata);
        return o.toByteArray();
    }

    private static byte[] name(String n) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (String l : n.split("\\.")) {
            o.write(l.length());
            o.writeBytes(l.getBytes(StandardCharsets.US_ASCII));
        }
        o.write(0);
        return o.toByteArray();
    }

    private static byte[] u32(long v) {
        return new byte[] {(byte) (v >> 24), (byte) (v >> 16), (byte) (v >> 8), (byte) v};
    }

    private static byte[] cat(byte[]... parts) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (byte[] p : parts) o.writeBytes(p);
        return o.toByteArray();
    }
}
