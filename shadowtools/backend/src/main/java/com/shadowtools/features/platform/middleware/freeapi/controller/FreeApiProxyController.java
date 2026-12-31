package com.shadowtools.features.platform.middleware.freeapi.controller;

import static com.shadowtools.features.platform.middleware.freeapi.constant.FreeApiConstants.ADMIN_SETTINGS_PATH;
import static com.shadowtools.features.platform.middleware.freeapi.constant.FreeApiConstants.API_KEYS;
import static com.shadowtools.features.platform.middleware.freeapi.constant.FreeApiConstants.API_KEYS_ALL;
import static com.shadowtools.features.platform.middleware.freeapi.constant.FreeApiConstants.MAX_REQUEST_BYTES;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.platform.middleware.freeapi.component.FreeApiProxy;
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

    private final FreeApiProxy proxy;

    @RequestMapping(
            value = {API_KEYS, API_KEYS_ALL, ADMIN_SETTINGS_PATH},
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
