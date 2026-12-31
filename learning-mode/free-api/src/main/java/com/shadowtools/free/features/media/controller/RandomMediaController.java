package com.shadowtools.free.features.media.controller;

import com.shadowtools.free.features.media.dto.request.RandomMediaQuery;
import com.shadowtools.free.features.media.models.RandomMediaKind;
import com.shadowtools.free.features.media.service.RandomMediaService;
import com.shadowtools.free.shared.constant.ApiPaths;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.propertyeditors.CustomNumberEditor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Random sample pictures and video, open to guests. */
@RestController
@RequestMapping(ApiPaths.RANDOM)
@RequiredArgsConstructor
public class RandomMediaController {

    private final RandomMediaService service;

    /** An empty count in the query string means 1. */
    @InitBinder("randomMediaQuery")
    void bindQuery(WebDataBinder binder) {
        binder.registerCustomEditor(int.class, "count", new CustomNumberEditor(Integer.class, false) {
            @Override
            public void setAsText(String text) {
                super.setAsText("".equals(text) ? "1" : text);
            }
        });
    }

    @GetMapping({"/video", "/trailer"})
    public ResponseEntity<?> video(HttpServletRequest request) {
        return service.video(request, null);
    }

    @GetMapping("/avatar")
    public ResponseEntity<?> avatar(@Valid @ModelAttribute RandomMediaQuery query, HttpServletRequest request) {
        return service.image(request, RandomMediaKind.AVATAR, query);
    }

    @GetMapping("/image")
    public ResponseEntity<?> image(@Valid @ModelAttribute RandomMediaQuery query, HttpServletRequest request) {
        return service.image(request, RandomMediaKind.IMAGE, query);
    }

    @GetMapping("/product-image")
    public ResponseEntity<?> productImage(@Valid @ModelAttribute RandomMediaQuery query, HttpServletRequest request) {
        return service.image(request, RandomMediaKind.PRODUCT_IMAGE, query);
    }

    @GetMapping("/movie-poster")
    public ResponseEntity<?> moviePoster(@Valid @ModelAttribute RandomMediaQuery query, HttpServletRequest request) {
        return service.image(request, RandomMediaKind.MOVIE_POSTER, query);
    }

    @GetMapping("/movie-cover")
    public ResponseEntity<?> movieCover(@Valid @ModelAttribute RandomMediaQuery query, HttpServletRequest request) {
        return service.image(request, RandomMediaKind.MOVIE_COVER, query);
    }

    @GetMapping("/banner")
    public ResponseEntity<?> banner(@Valid @ModelAttribute RandomMediaQuery query, HttpServletRequest request) {
        return service.image(request, RandomMediaKind.BANNER, query);
    }
}
