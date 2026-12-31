package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.Certificate;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.SubjectAltName;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.Trust;
import org.springframework.stereotype.Component;

import javax.security.auth.x500.X500Principal;
import java.net.InetAddress;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.cert.CertPathValidatorException;
import java.security.cert.CertificateException;
import java.security.cert.CertificateExpiredException;
import java.security.cert.CertificateNotYetValidException;
import java.security.cert.X509Certificate;
import java.security.interfaces.ECPublicKey;
import java.security.interfaces.RSAPublicKey;
import java.security.interfaces.DSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

/** Turns the chain a server sent into report objects and trust / completeness verdicts. */
@Component
public class CertificateInspector {

    public List<Certificate> describe(X509Certificate[] chain) {
        List<Certificate> out = new ArrayList<>();
        Instant now = Instant.now();
        for (int i = 0; i < chain.length; i++) {
            X509Certificate c = chain[i];
            boolean self = isSelfSigned(c);
            String role = i == 0 ? "LEAF" : self ? "ROOT" : "INTERMEDIATE";
            long days = Duration.between(now, c.getNotAfter().toInstant()).toDays();
            boolean expired = now.isAfter(c.getNotAfter().toInstant());
            out.add(
                    new Certificate(
                            i,
                            role,
                            c.getSubjectX500Principal().getName(),
                            c.getIssuerX500Principal().getName(),
                            c.getSerialNumber().toString(16).toUpperCase(Locale.ROOT),
                            c.getNotBefore().toInstant().toString(),
                            c.getNotAfter().toInstant().toString(),
                            days,
                            expired,
                            self,
                            c.getBasicConstraints() >= 0,
                            sans(c),
                            c.getPublicKey().getAlgorithm(),
                            keySize(c.getPublicKey()),
                            c.getSigAlgName(),
                            fingerprint(c),
                            ocsp(c),
                            crl(c),
                            caIssuers(c)));
        }
        return out;
    }

    public boolean isSelfSigned(X509Certificate c) {
        if (!c.getSubjectX500Principal().equals(c.getIssuerX500Principal())) return false;
        try {
            c.verify(c.getPublicKey());
            return true;
        } catch (GeneralSecurityException e) {
            return false;
        }
    }

    /**
     * True when the certificates link up (each signed by the next) and, at some point, reach a
     * trusted root: a certificate that is itself a trust anchor, or is issued by one. Extra
     * certificates after that point (for example a cross-signed root) do not matter. A server that
     * leaves out an intermediate gives false.
     */
    public boolean chainComplete(X509Certificate[] chain, X509Certificate[] trustedRoots) {
        for (int i = 0; i < chain.length; i++) {
            X509Certificate c = chain[i];
            for (X509Certificate root : trustedRoots) {
                if (root.equals(c)) return true;
                if (!root.getSubjectX500Principal().equals(c.getIssuerX500Principal())) continue;
                try {
                    c.verify(root.getPublicKey());
                    return true;
                } catch (GeneralSecurityException ignored) {
                    // try the next anchor with the same name
                }
            }
            if (i + 1 < chain.length) {
                if (!c.getIssuerX500Principal().equals(chain[i + 1].getSubjectX500Principal())) return false;
                try {
                    c.verify(chain[i + 1].getPublicKey());
                } catch (GeneralSecurityException e) {
                    return false;
                }
            }
        }
        return isSelfSigned(chain[chain.length - 1]);
    }

    public Trust trust(
            X509Certificate[] chain, CertificateException pathError, boolean complete, String host) {
        boolean hostOk = hostnameMatches(chain[0], host);
        if (pathError != null) {
            return new Trust(false, classify(pathError, chain, complete), hostOk);
        }
        if (!hostOk) return new Trust(false, "HOSTNAME_MISMATCH", false);
        return new Trust(true, null, true);
    }

    private String classify(CertificateException e, X509Certificate[] chain, boolean complete) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof CertificateExpiredException) return "EXPIRED";
            if (t instanceof CertificateNotYetValidException) return "NOT_YET_VALID";
            if (t instanceof CertPathValidatorException v
                    && v.getReason() == CertPathValidatorException.BasicReason.REVOKED) return "REVOKED";
            if (t instanceof CertPathValidatorException v
                    && v.getReason() == CertPathValidatorException.BasicReason.EXPIRED) return "EXPIRED";
            if (t instanceof CertPathValidatorException v
                    && v.getReason() == CertPathValidatorException.BasicReason.NOT_YET_VALID) return "NOT_YET_VALID";
        }
        if (chain.length == 1 && isSelfSigned(chain[0])) return "SELF_SIGNED";
        String message = String.valueOf(e.getMessage());
        if (message.contains("PKIX path building failed")) return complete ? "UNTRUSTED_ROOT" : "INCOMPLETE_CHAIN";
        if (!complete) return "INCOMPLETE_CHAIN";
        return "INVALID";
    }

    // ─── Host name matching (RFC 6125 style, no internal JDK API) ───────────

    public boolean hostnameMatches(X509Certificate leaf, String host) {
        String h = host.toLowerCase(Locale.ROOT);
        boolean ip = TlsSupport.isLiteral(h);
        boolean sawDns = false;
        try {
            Collection<List<?>> names = leaf.getSubjectAlternativeNames();
            if (names != null) {
                for (List<?> n : names) {
                    int type = (Integer) n.get(0);
                    String value = String.valueOf(n.get(1));
                    if (ip && type == 7) {
                        if (sameAddress(value, h)) return true;
                    } else if (!ip && type == 2) {
                        sawDns = true;
                        if (dnsMatches(value.toLowerCase(Locale.ROOT), h)) return true;
                    }
                }
            }
        } catch (CertificateException ignored) {
            // treat as no SANs
        }
        if (ip || sawDns) return false;
        // Legacy fallback: common name only when there is no DNS SAN at all.
        String cn = commonName(leaf.getSubjectX500Principal());
        return cn != null && dnsMatches(cn.toLowerCase(Locale.ROOT), h);
    }

    private static boolean sameAddress(String a, String b) {
        try {
            return InetAddress.getByName(a).equals(InetAddress.getByName(b));
        } catch (Exception e) {
            return false;
        }
    }

    static boolean dnsMatches(String pattern, String host) {
        if (pattern.endsWith(".")) pattern = pattern.substring(0, pattern.length() - 1);
        if (!pattern.startsWith("*.")) return pattern.equals(host);
        String suffix = pattern.substring(1); // ".example.com"
        if (!host.endsWith(suffix)) return false;
        String left = host.substring(0, host.length() - suffix.length());
        return !left.isEmpty() && left.indexOf('.') < 0 && suffix.indexOf('.', 1) > 0;
    }

    private static String commonName(X500Principal p) {
        for (String part : p.getName(X500Principal.RFC2253).split(",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)")) {
            if (part.regionMatches(true, 0, "CN=", 0, 3)) return part.substring(3);
        }
        return null;
    }

    // ─── Fields ─────────────────────────────────────────────────────────────

    private static List<SubjectAltName> sans(X509Certificate c) {
        List<SubjectAltName> out = new ArrayList<>();
        try {
            Collection<List<?>> names = c.getSubjectAlternativeNames();
            if (names == null) return out;
            for (List<?> n : names) {
                int type = (Integer) n.get(0);
                String label =
                        switch (type) {
                            case 1 -> "EMAIL";
                            case 2 -> "DNS";
                            case 6 -> "URI";
                            case 7 -> "IP";
                            default -> "OTHER";
                        };
                if (n.get(1) instanceof String s && out.size() < 200) out.add(new SubjectAltName(label, s));
            }
        } catch (CertificateException ignored) {
            // unreadable extension: report none
        }
        return out;
    }

    static int keySize(PublicKey key) {
        if (key instanceof RSAPublicKey rsa) return rsa.getModulus().bitLength();
        if (key instanceof ECPublicKey ec) return ec.getParams().getOrder().bitLength();
        if (key instanceof DSAPublicKey dsa) return dsa.getParams().getP().bitLength();
        String alg = key.getAlgorithm();
        if (alg.equalsIgnoreCase("Ed25519") || alg.equalsIgnoreCase("EdDSA")) return 255;
        if (alg.equalsIgnoreCase("Ed448")) return 448;
        return -1;
    }

    private static String fingerprint(X509Certificate c) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(c.getEncoded());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < d.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format("%02X", d[i] & 0xff));
            }
            return sb.toString();
        } catch (GeneralSecurityException e) {
            return null;
        }
    }

    private static final String AIA = "1.3.6.1.5.5.7.1.1";
    private static final String CRL_DP = "2.5.29.31";
    private static final byte[] OID_OCSP = {0x2B, 0x06, 0x01, 0x05, 0x05, 0x07, 0x30, 0x01};
    private static final byte[] OID_CA_ISSUERS = {0x2B, 0x06, 0x01, 0x05, 0x05, 0x07, 0x30, 0x02};

    private static List<String> ocsp(X509Certificate c) {
        return accessLocations(c, OID_OCSP);
    }

    private static List<String> caIssuers(X509Certificate c) {
        return accessLocations(c, OID_CA_ISSUERS);
    }

    private static List<String> accessLocations(X509Certificate c, byte[] method) {
        List<String> urls = new ArrayList<>();
        byte[] ext = c.getExtensionValue(AIA);
        if (ext == null) return urls;
        try {
            byte[] inner = Der.contents(ext, 0); // OCTET STRING -> SEQUENCE
            for (byte[] description : Der.children(Der.contents(inner, 0))) { // SEQUENCE OF AccessDescription
                List<byte[]> parts = Der.children(Der.contents(description, 0));
                if (parts.size() == 2
                        && java.util.Arrays.equals(Der.contents(parts.get(0), 0), method)
                        && (parts.get(1)[0] & 0xff) == 0x86) {
                    urls.add(new String(Der.contents(parts.get(1), 0), java.nio.charset.StandardCharsets.US_ASCII));
                }
            }
        } catch (RuntimeException e) {
            // malformed extension: report what was found
        }
        return urls;
    }

    private static List<String> crl(X509Certificate c) {
        List<String> urls = new ArrayList<>();
        byte[] ext = c.getExtensionValue(CRL_DP);
        if (ext == null) return urls;
        try {
            collectUris(Der.contents(ext, 0), urls, 0);
        } catch (RuntimeException e) {
            // malformed extension: report what was found
        }
        return urls;
    }

    private static void collectUris(byte[] der, List<String> out, int depth) {
        if (depth > 8) return;
        for (byte[] node : Der.children(der)) {
            int tag = node[0] & 0xff;
            if (tag == 0x86) {
                if (out.size() < 20) {
                    out.add(new String(Der.contents(node, 0), java.nio.charset.StandardCharsets.US_ASCII));
                }
            } else if ((tag & 0x20) != 0) {
                collectUris(Der.contents(node, 0), out, depth + 1);
            }
        }
    }

    /** Just enough DER to read extension payloads. */
    static final class Der {
        private Der() {}

        /** Content bytes of the TLV at {@code offset}. */
        static byte[] contents(byte[] d, int offset) {
            int[] hl = header(d, offset);
            return java.util.Arrays.copyOfRange(d, offset + hl[0], offset + hl[0] + hl[1]);
        }

        /** Whole TLVs found one level down in a block of concatenated TLVs. */
        static List<byte[]> children(byte[] block) {
            List<byte[]> out = new ArrayList<>();
            int pos = 0;
            while (pos < block.length) {
                int[] hl = header(block, pos);
                int end = pos + hl[0] + hl[1];
                out.add(java.util.Arrays.copyOfRange(block, pos, end));
                pos = end;
            }
            return out;
        }

        private static int[] header(byte[] d, int offset) {
            if (offset + 2 > d.length) throw new IllegalArgumentException();
            int lenByte = d[offset + 1] & 0xff;
            int headerLen = 2;
            int len = lenByte;
            if (lenByte >= 0x80) {
                int n = lenByte & 0x7f;
                if (n == 0 || n > 3 || offset + 2 + n > d.length) throw new IllegalArgumentException();
                len = 0;
                for (int i = 0; i < n; i++) len = (len << 8) | (d[offset + 2 + i] & 0xff);
                headerLen += n;
            }
            if (offset + headerLen + len > d.length) throw new IllegalArgumentException();
            return new int[] {headerLen, len};
        }
    }
}
