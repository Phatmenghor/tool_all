package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.resourcestorage.config.ApiLoggingAspect;
import com.resourcestorage.config.RequestIdFilter;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.Signature;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.lang.reflect.Proxy;
import java.util.concurrent.atomic.AtomicReference;

class RequestScopedComponentsTest {

    @Test
    void requestIdIsInTheLogContextOnlyDuringTheRequest() throws Exception {
        var response = new MockHttpServletResponse();
        var seen = new AtomicReference<String>();

        new RequestIdFilter()
                .doFilter(
                        new MockHttpServletRequest(),
                        response,
                        (request, servletResponse) -> seen.set(MDC.get("traceId")));

        String header = response.getHeader("X-Request-Id");
        assertEquals(8, header.length());
        assertEquals(header, seen.get());
        assertNull(MDC.get("traceId"));
    }

    @Test
    void requestIdIsClearedEvenWhenTheRequestFails() {
        var failure = new IllegalStateException("boom");

        var thrown =
                assertThrows(
                        IllegalStateException.class,
                        () ->
                                new RequestIdFilter()
                                        .doFilter(
                                                new MockHttpServletRequest(),
                                                new MockHttpServletResponse(),
                                                (request, response) -> {
                                                    throw failure;
                                                }));

        assertSame(failure, thrown);
        assertNull(MDC.get("traceId"));
    }

    @Test
    void everyRequestGetsADifferentId() throws Exception {
        var first = new MockHttpServletResponse();
        var second = new MockHttpServletResponse();
        var filter = new RequestIdFilter();

        filter.doFilter(new MockHttpServletRequest(), first, (request, response) -> {});
        filter.doFilter(new MockHttpServletRequest(), second, (request, response) -> {});

        assertEquals(
                false, first.getHeader("X-Request-Id").equals(second.getHeader("X-Request-Id")));
    }

    @Test
    void loggingAspectReturnsTheResultUnchanged() throws Throwable {
        var aspect = new ApiLoggingAspect();
        var result = ResponseEntity.status(HttpStatus.CREATED).body("ok");

        assertSame(result, aspect.api(joinPoint(() -> result)));
        assertSame(result, aspect.service(joinPoint(() -> result)));
    }

    @Test
    void loggingAspectRethrowsTheOriginalError() {
        var failure = new IllegalArgumentException("bad");
        var aspect = new ApiLoggingAspect();

        assertSame(
                failure,
                assertThrows(
                        IllegalArgumentException.class,
                        () ->
                                aspect.api(
                                        joinPoint(
                                                () -> {
                                                    throw failure;
                                                }))));
        assertSame(
                failure,
                assertThrows(
                        IllegalArgumentException.class,
                        () ->
                                aspect.service(
                                        joinPoint(
                                                () -> {
                                                    throw failure;
                                                }))));
    }

    private interface Action {
        Object run() throws Throwable;
    }

    private static ProceedingJoinPoint joinPoint(Action action) {
        var signature =
                (Signature)
                        Proxy.newProxyInstance(
                                Signature.class.getClassLoader(),
                                new Class<?>[] {Signature.class},
                                (proxy, method, args) -> "Test.method()");
        return (ProceedingJoinPoint)
                Proxy.newProxyInstance(
                        ProceedingJoinPoint.class.getClassLoader(),
                        new Class<?>[] {ProceedingJoinPoint.class},
                        (proxy, method, args) ->
                                switch (method.getName()) {
                                    case "proceed" -> action.run();
                                    case "getSignature" -> signature;
                                    default ->
                                            throw new UnsupportedOperationException(
                                                    method.getName());
                                });
    }
}
