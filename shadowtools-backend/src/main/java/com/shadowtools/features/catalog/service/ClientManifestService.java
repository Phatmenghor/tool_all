package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Loads the build-time manifest of implemented client-side tool engines
 * generated from {@code shadowtools-frontend/src/tools/registry.ts}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ClientManifestService {

    private final ObjectMapper mapper;
    private Set<String> codes = Set.of();

    @PostConstruct
    void init() {
        ClassPathResource res = new ClassPathResource("catalog/client-manifest.json");
        if (!res.exists()) {
            log.warn("catalog/client-manifest.json not found on classpath; no CLIENT_SIDE tools will be marked usable");
            codes = Set.of();
            return;
        }
        try (InputStream in = res.getInputStream()) {
            List<String> list = mapper.readValue(in, new TypeReference<>() {});
            codes = Collections.unmodifiableSet(new LinkedHashSet<>(list));
            log.info("Loaded {} client-side tool engines from catalog/client-manifest.json", codes.size());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to load catalog/client-manifest.json", e);
        }
    }

    public Set<String> registeredCodes() {
        return codes;
    }

    public boolean isAvailable(String engineCode) {
        return engineCode != null && !engineCode.isBlank() && codes.contains(engineCode);
    }
}
