package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;

import com.shadowtools.features.catalog.scanner.component.ScanSession;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.List;
import java.util.function.Consumer;

/** The raw ClientHello probe used for TLS 1.0 / 1.1, checked against scripted servers. */
class LegacyTlsProbeTest {

    private Boolean probe(int minor, Consumer<OutputStream> serverReply) throws Exception {
        try (ServerSocket server = new ServerSocket(0, 5, InetAddress.getLoopbackAddress())) {
            Thread.ofVirtual().start(() -> {
                try (Socket s = server.accept()) {
                    byte[] hello = new byte[5];
                    s.getInputStream().readNBytes(hello, 0, 5);
                    assertThat(hello[0]).isEqualTo((byte) 0x16); // a handshake record
                    s.getInputStream().readNBytes(((hello[3] & 0xff) << 8) | (hello[4] & 0xff));
                    serverReply.accept(s.getOutputStream());
                } catch (Exception ignored) {
                    // test thread asserts on the result
                }
            });
            ScannerRig rig = new ScannerRig();
            return rig.probe.legacyProtocolAccepted(new ScanSession(3_000), List.of(InetAddress.getLoopbackAddress()),
                    "scan.test", server.getLocalPort(), minor);
        }
    }

    private static void write(OutputStream out, int... bytes) {
        try {
            byte[] b = new byte[bytes.length];
            for (int i = 0; i < b.length; i++) b[i] = (byte) bytes[i];
            out.write(b);
            out.flush();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void serverHelloOfTheSameVersionMeansAccepted() throws Exception {
        assertThat(probe(1, o -> write(o, 0x16, 3, 1, 0, 6, 2, 0, 0, 2, 3, 1))).isTrue();
        assertThat(probe(2, o -> write(o, 0x16, 3, 2, 0, 6, 2, 0, 0, 2, 3, 2))).isTrue();
    }

    @Test
    void alertOrDifferentVersionMeansRefused() throws Exception {
        assertThat(probe(1, o -> write(o, 0x15, 3, 1, 0, 2, 2, 70))).isFalse();
        assertThat(probe(1, o -> write(o, 0x16, 3, 3, 0, 6, 2, 0, 0, 2, 3, 3))).isFalse();
        assertThat(probe(2, o -> write(o, 0x16, 3, 2, 0, 6, 2, 0, 0, 2, 3, 1))).isFalse();
        assertThat(probe(1, o -> { })).isFalse(); // closes without answering
    }

    @Test
    void clientHelloAdvertisesTheRequestedVersion() throws Exception {
        for (int minor : new int[] {1, 2}) {
            byte[][] seen = new byte[1][];
            try (ServerSocket server = new ServerSocket(0, 5, InetAddress.getLoopbackAddress())) {
                Thread t = Thread.ofVirtual().start(() -> {
                    try (Socket s = server.accept()) {
                        seen[0] = s.getInputStream().readNBytes(11);
                    } catch (Exception ignored) {
                        // checked below
                    }
                });
                new ScannerRig().probe.legacyProtocolAccepted(new ScanSession(2_000),
                        List.of(InetAddress.getLoopbackAddress()), "scan.test", server.getLocalPort(), minor);
                t.join(2_000);
            }
            assertThat(seen[0][5]).isEqualTo((byte) 1);          // ClientHello
            assertThat(seen[0][9]).isEqualTo((byte) 3);          // client_version major
            assertThat(seen[0][10]).isEqualTo((byte) minor);     // client_version minor
        }
    }
}
