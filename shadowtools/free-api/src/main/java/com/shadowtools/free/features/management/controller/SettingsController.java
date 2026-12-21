package com.shadowtools.free.features.management.controller;

import com.shadowtools.free.features.management.service.impl.SettingsService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/internal/settings")
@RequiredArgsConstructor
public class SettingsController {
    private final SettingsService service;

    @GetMapping
    public Map<String, Object> read(HttpServletRequest request) {
        return service.read(request);
    }

    @PutMapping
    public Map<String, Object> save(
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        return service.save(body, request);
    }
}
