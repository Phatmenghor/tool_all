package com.shadowtools.support;

import com.shadowtools.support.StubHttpServer.Req;
import com.shadowtools.support.StubHttpServer.Res;

import java.util.function.Function;

/** Canned behaviours of the Python worker's HTTP contract. */
public final class WorkerStubs {
    private WorkerStubs() {}

    private static final String HEALTH = "{\"success\":true,\"message\":\"ok\",\"data\":{\"status\":\"UP\",\"tools\":{\"powerpoint-to-images\":true}}}";

    public static Function<Req, Res> rendererUnavailable() {
        return req -> new Res(200, HEALTH.replace(":true}}}", ":false}}}"));
    }

    public static Function<Req, Res> ok() {
        return req -> req.uri().startsWith("/health") ? new Res(200, HEALTH) : new Res(200, "%PDF-1.4 RESULT");
    }

    /** A successful worker reply that carries a custom X-Result-Meta (e.g. the per-file items of a multi-file batch). */
    public static Function<Req, Res> okWithMeta(String metaJson) {
        return req -> req.uri().startsWith("/health") ? new Res(200, HEALTH) : new Res(200, "%PDF-1.4 RESULT", metaJson);
    }

    public static Function<Req, Res> error(int status, String code, String message) {
        return req -> req.uri().startsWith("/health") ? new Res(200, HEALTH)
                : new Res(status, "{\"success\":false,\"message\":\"" + message + "\",\"data\":{\"errorCode\":\"" + code + "\"}}");
    }
}
