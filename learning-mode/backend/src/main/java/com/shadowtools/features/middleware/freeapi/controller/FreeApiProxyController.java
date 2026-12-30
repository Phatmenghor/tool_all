package com.shadowtools.features.middleware.freeapi.controller;

import static com.shadowtools.features.middleware.freeapi.component.FreeApiProxy.ADMIN_SETTINGS_PATH;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.freeapi.component.FreeApiProxy;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

/**
 * Routes API-key management and free-api settings calls to the internal free-api service on behalf
 * of the signed-in user.
 */
@RestController
@RequiredArgsConstructor
public class FreeApiProxyController {

    private static final int MAX_REQUEST_BYTES = 64 * 1024;

    private final FreeApiProxy proxy;

    @RequestMapping(
            value = {"/api/v1/api-keys", "/api/v1/api-keys/**", ADMIN_SETTINGS_PATH},
            method = {
                RequestMethod.GET,
                RequestMethod.POST,
                RequestMethod.PUT,
                RequestMethod.PATCH,
                RequestMethod.DELETE
            })
    public ResponseEntity<byte[]> forward(HttpServletRequest request) throws IOException {
        if (request.getContentLengthLong() > MAX_REQUEST_BYTES) {
            throw requestTooLarge();
        }
        byte[] body = request.getInputStream().readNBytes(MAX_REQUEST_BYTES + 1);
        if (body.length > MAX_REQUEST_BYTES) {
            throw requestTooLarge();
        }
        return proxy.forward(
                request.getMethod(), request.getRequestURI(), body.length == 0 ? null : body);
    }

    private static BusinessException requestTooLarge() {
        return BusinessException.payloadTooLarge(
                "The API key request must be 64 KiB or smaller", "FREE_API_REQUEST_TOO_LARGE");
    }
}
