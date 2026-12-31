package com.shadowtools.features.catalog.scanner.component;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509ExtendedTrustManager;
import java.io.IOException;
import java.net.InetAddress;
import java.net.Socket;
import java.security.GeneralSecurityException;
import java.security.cert.X509Certificate;
import java.util.List;

/** TLS building blocks shared by the HTTP and TLS scanners. */
public final class TlsSupport {

    private TlsSupport() {}

    /** Accepts any certificate. Only for probes that read handshake facts and send no data. */
    private static final class TrustAll extends X509ExtendedTrustManager {
        @Override public void checkClientTrusted(X509Certificate[] c, String a, Socket s) {}
        @Override public void checkServerTrusted(X509Certificate[] c, String a, Socket s) {}
        @Override public void checkClientTrusted(X509Certificate[] c, String a, SSLEngine e) {}
        @Override public void checkServerTrusted(X509Certificate[] c, String a, SSLEngine e) {}
        @Override public void checkClientTrusted(X509Certificate[] c, String a) {}
        @Override public void checkServerTrusted(X509Certificate[] c, String a) {}
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }

    private static volatile SSLContext trustAllContext;

    public static SSLContext trustAll() {
        SSLContext ctx = trustAllContext;
        if (ctx == null) {
            try {
                ctx = SSLContext.getInstance("TLS");
                ctx.init(null, new TrustManager[] {new TrustAll()}, null);
            } catch (GeneralSecurityException e) {
                throw new IllegalStateException("TLS unavailable", e);
            }
            trustAllContext = ctx;
        }
        return ctx;
    }

    public static SSLContext custom(TrustManager manager) {
        try {
            SSLContext ctx = SSLContext.getInstance("TLS");
            ctx.init(null, new TrustManager[] {manager}, null);
            return ctx;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("TLS unavailable", e);
        }
    }

    /** Wraps an already connected (pinned) socket. The name is used for SNI only, never resolved. */
    public static SSLSocket wrap(
            SSLContext ctx,
            Socket connected,
            String host,
            int port,
            String[] protocols,
            String[] cipherSuites,
            String[] alpn,
            boolean verifyHostname)
            throws IOException {
        SSLSocket ssl = (SSLSocket) ctx.getSocketFactory().createSocket(connected, host, port, true);
        SSLParameters p = ssl.getSSLParameters();
        if (protocols != null) p.setProtocols(protocols);
        if (cipherSuites != null) p.setCipherSuites(cipherSuites);
        if (alpn != null) p.setApplicationProtocols(alpn);
        p.setEndpointIdentificationAlgorithm(verifyHostname ? "HTTPS" : null);
        ssl.setSSLParameters(p);
        return ssl;
    }

    /** Filters the JVM's supported suites to ones worth offering (no NULL, anonymous or export). */
    public static List<String> offerableSuites() {
        String[] all = trustAll().getSupportedSSLParameters().getCipherSuites();
        return java.util.Arrays.stream(all)
                .filter(s -> s.startsWith("TLS_"))
                .filter(s -> !s.contains("_NULL_") && !s.contains("_anon_") && !s.contains("EXPORT"))
                .filter(s -> !s.equals("TLS_EMPTY_RENEGOTIATION_INFO_SCSV"))
                .toList();
    }

    public static boolean isTls13Suite(String suite) {
        return suite.startsWith("TLS_AES_") || suite.startsWith("TLS_CHACHA20_");
    }

    public static boolean forwardSecrecy(String suite, String protocol) {
        return "TLSv1.3".equals(protocol) || suite.contains("_ECDHE_") || suite.contains("_DHE_");
    }

    public static boolean isLiteral(String host) {
        return host.indexOf(':') >= 0 || host.chars().allMatch(c -> c == '.' || (c >= '0' && c <= '9'));
    }

    public static InetAddress first(List<InetAddress> list) {
        return list.get(0);
    }
}
