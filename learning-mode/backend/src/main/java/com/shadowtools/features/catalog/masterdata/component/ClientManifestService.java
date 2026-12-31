package com.shadowtools.features.catalog.masterdata.component;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import java.io.InputStream;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** Loads the browser tool manifest and exposes its available implementations. */
@Slf4j
@Component
@RequiredArgsConstructor
public class ClientManifestService {

    private final ObjectMapper mapper;
    private Set<String> codes = Set.of();

    @PostConstruct
    void init() {
        ClassPathResource res = new ClassPathResource("category/client-manifest.json");
        if (!res.exists()) {
            log.warn(
                    "category/client-manifest.json not found on classpath; no CLIENT_SIDE tools will"
                            + " be marked usable");
            codes = Set.of();
            return;
        }
        try (InputStream in = res.getInputStream()) {
            List<String> list = mapper.readValue(in, new TypeReference<>() {});
            codes = Collections.unmodifiableSet(new LinkedHashSet<>(list));
            log.info(
                    "Loaded {} client-side tool engines from category/client-manifest.json",
                    codes.size());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to load category/client-manifest.json", e);
        }
    }

    public Set<String> registeredCodes() {
        return codes;
    }

    public boolean isAvailable(String engineCode) {
        return engineCode != null && !engineCode.isBlank() && codes.contains(engineCode);
    }
}
