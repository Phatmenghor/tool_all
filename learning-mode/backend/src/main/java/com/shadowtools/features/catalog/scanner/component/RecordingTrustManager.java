package com.shadowtools.features.catalog.scanner.component;

import javax.net.ssl.SSLEngine;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509ExtendedTrustManager;
import javax.net.ssl.X509TrustManager;
import java.net.Socket;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;

/**
 * Never rejects a certificate, so the handshake completes and the chain can be shown. It keeps the
 * chain the server sent and what the JVM's default trust manager said about it.
 */
public final class RecordingTrustManager extends X509ExtendedTrustManager {

    private final X509ExtendedTrustManager delegate;
    private volatile X509Certificate[] chain;
    private volatile CertificateException error;

    public RecordingTrustManager() {
        this.delegate = defaultManager();
    }

    private static X509ExtendedTrustManager defaultManager() {
        try {
            TrustManagerFactory f = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            f.init((KeyStore) null);
            for (TrustManager tm : f.getTrustManagers()) {
                if (tm instanceof X509ExtendedTrustManager x) return x;
            }
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("trust store unavailable", e);
        }
        throw new IllegalStateException("trust store unavailable");
    }

    public X509Certificate[] chain() {
        return chain;
    }

    public CertificateException error() {
        return error;
    }

    public X509Certificate[] acceptedIssuers() {
        return delegate.getAcceptedIssuers();
    }

    @Override
    public void checkServerTrusted(X509Certificate[] c, String authType, Socket socket) {
        chain = c.clone();
        try {
            delegate.checkServerTrusted(c, authType, socket);
        } catch (CertificateException e) {
            error = e;
        }
    }

    @Override
    public void checkServerTrusted(X509Certificate[] c, String authType, SSLEngine engine) {
        chain = c.clone();
        try {
            delegate.checkServerTrusted(c, authType, engine);
        } catch (CertificateException e) {
            error = e;
        }
    }

    @Override
    public void checkServerTrusted(X509Certificate[] c, String authType) {
        chain = c.clone();
        try {
            delegate.checkServerTrusted(c, authType);
        } catch (CertificateException e) {
            error = e;
        }
    }

    @Override public void checkClientTrusted(X509Certificate[] c, String a, Socket s) {}
    @Override public void checkClientTrusted(X509Certificate[] c, String a, SSLEngine e) {}
    @Override public void checkClientTrusted(X509Certificate[] c, String a) {}

    @Override
    public X509Certificate[] getAcceptedIssuers() {
        return delegate.getAcceptedIssuers();
    }

    /** Marker so callers can pass this where a plain X509TrustManager is expected. */
    public X509TrustManager asPlain() {
        return this;
    }
}
