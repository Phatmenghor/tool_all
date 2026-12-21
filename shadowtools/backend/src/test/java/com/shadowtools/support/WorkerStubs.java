package com.shadowtools.support;

import com.shadowtools.support.StubHttpServer.Req;
import com.shadowtools.support.StubHttpServer.Res;

import java.util.function.Function;

/** Canned behaviours of the Python worker's HTTP contract. */
public final class WorkerStubs {
    private WorkerStubs() {}

    private static final String HEALTH =
            "{\"success\":true,\"message\":\"ok\",\"data\":{\"status\":\"UP\",\"tools\":{\"powerpoint-to-images\":true}}}";

    public static Function<Req, Res> rendererUnavailable() {
        return req ->
                req.getUri().startsWith("/health")
                        ? new Res(200, HEALTH.replace("images\":true", "images\":false"))
                        : new Res(503, "{}");
    }

    public static Function<Req, Res> ok() {
        return req ->
                req.getUri().startsWith("/health")
                        ? new Res(200, HEALTH)
                        : new Res(200, "STUB SLIDE ARCHIVE");
    }

    public static Function<Req, Res> error(int status, String code, String message) {
        return req ->
                req.getUri().startsWith("/health")
                        ? new Res(200, HEALTH)
                        : new Res(
                                status,
                                "{\"success\":false,\"message\":\""
                                        + message
                                        + "\",\"data\":{\"errorCode\":\""
                                        + code
                                        + "\"}}");
    }
}
