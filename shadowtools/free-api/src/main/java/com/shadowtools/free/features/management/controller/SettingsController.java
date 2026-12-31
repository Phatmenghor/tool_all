package com.shadowtools.free.features.management.controller;

import com.shadowtools.free.features.management.dto.request.UpdateSettingsRequest;
import com.shadowtools.free.features.management.dto.response.SettingsResponse;
import com.shadowtools.free.features.management.service.SettingsService;
import com.shadowtools.free.shared.constant.ApiPaths;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Platform settings for the service bridge (not part of the public API). */
@RestController
@RequestMapping(ApiPaths.INTERNAL_SETTINGS)
@RequiredArgsConstructor
public class SettingsController {

    private final SettingsService service;

    @GetMapping
    public SettingsResponse read(HttpServletRequest request) {
        return service.read(request);
    }

    @PutMapping
    public SettingsResponse save(@Valid @RequestBody UpdateSettingsRequest body, HttpServletRequest request) {
        return service.save(request, body);
    }
}
