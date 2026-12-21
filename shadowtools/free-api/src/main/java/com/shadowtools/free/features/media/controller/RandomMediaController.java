package com.shadowtools.free.features.media.controller;

import com.shadowtools.free.features.media.service.impl.MediaService;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class RandomMediaController {
    private final MediaService service;

    @GetMapping({"/random/video", "/random/trailer"})
    public ResponseEntity<?> video(HttpServletRequest r) {
        return service.video(null, r);
    }

    @GetMapping({
        "/random/avatar",
        "/random/image",
        "/random/product-image",
        "/random/movie-poster",
        "/random/movie-cover",
        "/random/banner"
    })
    public ResponseEntity<?> image(
            @RequestParam(required = false) Integer width,
            @RequestParam(required = false) Integer height,
            @RequestParam(defaultValue = "1") int count,
            @RequestParam(required = false) Integer seed,
            HttpServletRequest r)
            throws IOException {
        return service.image(width, height, count, seed, r);
    }
}
