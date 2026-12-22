package com.shadowtools.features.middleware.freeapi.controller;

import static com.shadowtools.features.middleware.freeapi.component.FreeApiProxy.ADMIN_SETTINGS_PATH;

import com.shadowtools.features.middleware.freeapi.component.FreeApiProxy;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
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
            value = {"/api/v1/api-keys", "/api/v1/api-keys/**", ADMIN_SETTINGS_PATH},
            method = {
                RequestMethod.GET,
                RequestMethod.POST,
                RequestMethod.PUT,
                RequestMethod.PATCH,
                RequestMethod.DELETE
            })
    public ResponseEntity<byte[]> forward(
            HttpServletRequest request, @RequestBody(required = false) byte[] body) {
        return proxy.forward(request.getMethod(), request.getRequestURI(), body);
    }
}
