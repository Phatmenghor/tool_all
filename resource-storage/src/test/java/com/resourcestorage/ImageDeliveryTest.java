package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.resourcestorage.features.storage.component.ImageDelivery;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.response.StoredImageResponse;
import com.resourcestorage.features.storage.service.StorageService;
import com.resourcestorage.shared.enums.ImageSize;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.context.request.ServletWebRequest;

import java.lang.reflect.Proxy;
import java.util.UUID;

class ImageDeliveryTest {
    private static final UUID ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final byte[] BYTES = {1, 2, 3, 4};

    private final ImageDelivery delivery = new ImageDelivery(storage());

    @Test
    void servesTheImageWithLongLivedCacheHeaders() {
        var request = new ImageReadRequest("/media/movie/2026-12/x", ImageSize.MEDIUM);

        var response = delivery.deliver(request, web(new MockHttpServletRequest()));

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("image/jpeg", response.getHeaders().getContentType().toString());
        assertEquals(BYTES.length, response.getHeaders().getContentLength());
        assertEquals("W/\"" + ID + "-md\"", response.getHeaders().getETag());
        String cache = response.getHeaders().getCacheControl();
        assertTrue(
                cache.contains("public")
                        && cache.contains("immutable")
                        && cache.contains("max-age=31536000"));
        assertEquals("nosniff", response.getHeaders().getFirst("X-Content-Type-Options"));
    }

    @Test
    void answersNotModifiedWhenTheEtagMatches() {
        var http = new MockHttpServletRequest();
        http.addHeader(HttpHeaders.IF_NONE_MATCH, "W/\"" + ID + "-sm\"");

        var response =
                delivery.deliver(
                        new ImageReadRequest("/media/movie/2026-12/x", ImageSize.SMALL), web(http));

        assertEquals(HttpStatus.NOT_MODIFIED, response.getStatusCode());
        assertNull(response.getBody());
    }

    @Test
    void eachSizeHasItsOwnEtag() {
        var http = new MockHttpServletRequest();
        http.addHeader(HttpHeaders.IF_NONE_MATCH, "W/\"" + ID + "-sm\"");

        var response =
                delivery.deliver(
                        new ImageReadRequest("/media/movie/2026-12/x", ImageSize.MEDIUM),
                        web(http));

        assertEquals(HttpStatus.OK, response.getStatusCode());
    }

    private static ServletWebRequest web(MockHttpServletRequest request) {
        return new ServletWebRequest(request, new MockHttpServletResponse());
    }

    private static StorageService storage() {
        return (StorageService)
                Proxy.newProxyInstance(
                        StorageService.class.getClassLoader(),
                        new Class<?>[] {StorageService.class},
                        (proxy, method, args) ->
                                new StoredImageResponse(
                                        "image/jpeg",
                                        BYTES.length,
                                        ID,
                                        new ByteArrayResource(BYTES)));
    }
}
