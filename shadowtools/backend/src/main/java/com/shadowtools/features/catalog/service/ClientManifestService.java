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
public interface ClientManifestService {

    Set<String> registeredCodes();

    boolean isAvailable(String engineCode);
}
