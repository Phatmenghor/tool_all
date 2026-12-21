package com.resourcestorage.features.storage.controller;

import com.resourcestorage.features.storage.component.ImageDelivery;
import com.resourcestorage.features.storage.dto.request.ImageQueryRequest;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import java.util.UUID;

/** Public image delivery by URL (cached, no key needed). */
@RestController
@RequiredArgsConstructor
@RequestMapping("/media")
public class ImageController {

    private final ImageDelivery images;

    @GetMapping("/{project}/{month}/{id}")
    public ResponseEntity<Resource> getImage(
            @PathVariable String project,
            @PathVariable String month,
            @PathVariable UUID id,
            @Valid @ModelAttribute ImageQueryRequest query,
            WebRequest request) {
        String path = "/media/" + project + "/" + month + "/" + id;

        return images.deliver(new ImageReadRequest(path, query.requestedSize()), request);
    }
}
