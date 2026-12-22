package com.shadowtools.free.features.media.controller;

import com.shadowtools.free.features.media.dto.request.RandomMediaQuery;
import com.shadowtools.free.features.media.service.impl.MediaService;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.propertyeditors.CustomNumberEditor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class RandomMediaController {
    private final MediaService service;

    @InitBinder("randomMediaQuery")
    void bindQuery(WebDataBinder binder) {
        binder.registerCustomEditor(int.class, "count", new CustomNumberEditor(Integer.class, false) {
            @Override
            public void setAsText(String text) {
                super.setAsText("".equals(text) ? "1" : text);
            }
        });
    }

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
    public ResponseEntity<?> image(@ModelAttribute RandomMediaQuery query, HttpServletRequest r)
            throws IOException {
        return service.image(query.getWidth(), query.getHeight(), query.getCount(), query.getSeed(), r);
    }
}
