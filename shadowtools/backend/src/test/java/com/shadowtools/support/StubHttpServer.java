package com.shadowtools.support;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpServer;
import lombok.AllArgsConstructor;
import lombok.Value;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;

/** Tiny real HTTP server standing in for YouTube / Anthropic in integration tests. */
public class StubHttpServer implements AutoCloseable {

    @Value
    public static class Req {
        String method;
        String uri;
        String body;
        Headers headers;
    }

    @Value
    @AllArgsConstructor
    public static class Res {
        int status;
        String body;
        String meta;

        public Res(int status, String body) {
            this(status, body, "{\"pages\":2}");
        }
    }

    private final HttpServer server;
    public final List<Req> requests = new CopyOnWriteArrayList<>();
    private volatile Function<Req, Res> handler = r -> new Res(404, "{}");

    public StubHttpServer() {
        try {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        server.createContext(
                "/",
                ex -> {
                    String body =
                            new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                    Req req =
                            new Req(
                                    ex.getRequestMethod(),
                                    ex.getRequestURI().toString(),
                                    body,
                                    ex.getRequestHeaders());
                    requests.add(req);
                    Res res = handler.apply(req);
                    byte[] bytes = res.getBody().getBytes(StandardCharsets.UTF_8);
                    boolean isJson = res.getBody().startsWith("{");
                    ex.getResponseHeaders()
                            .add("Content-Type", isJson ? "application/json" : "application/zip");
                    if (res.getStatus() == 200 && !isJson) {
                        ex.getResponseHeaders().add("X-Result-Filename", "slides.zip");
                        ex.getResponseHeaders().add("X-Result-Meta", res.getMeta());
                    }
                    ex.sendResponseHeaders(res.getStatus(), bytes.length);
                    ex.getResponseBody().write(bytes);
                    ex.close();
                });
        server.start();
    }

    public StubHttpServer respond(Function<Req, Res> handler) {
        this.handler = handler;
        return this;
    }

    public String baseUrl() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
