package com.shadowtools.support;

import com.shadowtools.support.StubHttpServer.Req;
import com.shadowtools.support.StubHttpServer.Res;

import java.util.function.Function;

/** Canned behaviours of the Python worker's HTTP contract. */
public final class WorkerStubs {
    private WorkerStubs() {}

    public static final String HEALTH = "{\"success\":true,\"message\":\"ok\",\"data\":{\"status\":\"UP\",\"tools\":{"
            + "\"merge-pdf\":true,\"split-pdf\":true,\"compress-pdf\":true,\"rotate-pdf\":true,\"pdf-to-word\":true,\"word-to-pdf\":false,\"pdf-metadata-viewer\":true,"
            + "\"watermark-pdf\":true,\"protect-pdf\":true,\"unlock-pdf\":true,\"text-to-pdf\":true,\"html-to-pdf\":true}}}";

    public static Function<Req, Res> ok() {
        return req -> req.uri().startsWith("/health") ? new Res(200, HEALTH) : new Res(200, "%PDF-1.4 RESULT");
    }

    public static Function<Req, Res> error(int status, String code, String message) {
        return req -> req.uri().startsWith("/health") ? new Res(200, HEALTH)
                : new Res(status, "{\"success\":false,\"message\":\"" + message + "\",\"data\":{\"errorCode\":\"" + code + "\"}}");
    }
}
