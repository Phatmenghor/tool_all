package com.movie.support;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.mock.http.client.MockClientHttpResponse;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/** In-memory HTTP transport for {@code RestClient} tests; records every request. */
public final class StubTransport implements ClientHttpRequestFactory {
    /** A recorded request. */
    /** Captured request sent to the stub transport. */
    @lombok.Value
    @lombok.experimental.Accessors(fluent = true)
    public static class Sent {
        HttpMethod method;
        URI uri;
        HttpHeaders headers;
        String body;
    }

    private final List<Sent> sent = new ArrayList<>();
    private Function<Sent, MockClientHttpResponse> responder = request -> json(HttpStatus.OK, "{}");

    public static MockClientHttpResponse json(HttpStatus status, String body) {
        var response = new MockClientHttpResponse(body.getBytes(StandardCharsets.UTF_8), status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        return response;
    }

    public StubTransport respond(Function<Sent, MockClientHttpResponse> responder) {
        this.responder = responder;
        return this;
    }

    public StubTransport respondWith(HttpStatus status, String body) {
        return respond(request -> json(status, body));
    }

    public List<Sent> sent() {
        return sent;
    }

    @Override
    public MockClientHttpRequest createRequest(URI uri, HttpMethod method) {
        return new MockClientHttpRequest(method, uri) {
            @Override
            protected MockClientHttpResponse executeInternal() {
                var request = new Sent(method, uri, getHeaders(), getBodyAsString());
                sent.add(request);
                return responder.apply(request);
            }
        };
    }
}
