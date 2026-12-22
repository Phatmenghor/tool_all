package com.shadowtools.features.middleware.worker.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import lombok.Value;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Calls the internal Python worker. Only the backend talks to it; browsers never see its address or
 * key.
 */
@Component
@Slf4j
public class WorkerClient {

    /** A named byte payload sent as a worker multipart upload. */
    @Value
    public static class UploadPart {
        String filename;
        byte[] data;
    }

    /** Worker output bytes and response metadata. */
    @Value
    public static class WorkerResult {
        byte[] data;
        String filename;
        String contentType;
        String metaJson;
    }

    private static final int CONNECT_TIMEOUT_MS = 3_000;
    private static final long BATCH_TIMEOUT_MULTIPLIER = 5;
    private static final long BATCH_TIMEOUT_GRACE_SECONDS = 30;
    private static final String WORKER_KEY_HEADER = "X-Worker-Key";
    private static final String WORKER_UNAVAILABLE = "WORKER_UNAVAILABLE";
    private static final String WORKER_UNAVAILABLE_MESSAGE =
            "The processing service is unavailable. Please try again shortly.";

    private final AppProperties props;
    private final ObjectMapper mapper;
    private final RestClient client;

    /**
     * Same worker, longer read timeout: a multi-file batch runs several conversions in one request.
     */
    private final RestClient batchClient;

    private volatile Map<String, Boolean> cachedTools = Map.of();
    private volatile Instant cachedAt = Instant.EPOCH;

    public WorkerClient(AppProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
        SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
        f.setConnectTimeout(CONNECT_TIMEOUT_MS);
        f.setReadTimeout(
                (int) Duration.ofSeconds(props.getWorker().getTimeoutSeconds()).toMillis());
        this.client =
                RestClient.builder()
                        .baseUrl(props.getWorker().getBaseUrl())
                        .requestFactory(f)
                        .defaultHeader(WORKER_KEY_HEADER, props.getWorker().getApiKey())
                        .build();
        SimpleClientHttpRequestFactory bf = new SimpleClientHttpRequestFactory();
        bf.setConnectTimeout(CONNECT_TIMEOUT_MS);
        bf.setReadTimeout(
                (int)
                        Duration.ofSeconds(
                                        props.getWorker().getTimeoutSeconds()
                                                        * BATCH_TIMEOUT_MULTIPLIER
                                                + BATCH_TIMEOUT_GRACE_SECONDS)
                                .toMillis());
        this.batchClient =
                RestClient.builder()
                        .baseUrl(props.getWorker().getBaseUrl())
                        .requestFactory(bf)
                        .defaultHeader(WORKER_KEY_HEADER, props.getWorker().getApiKey())
                        .build();
    }

    /**
     * slug -> can the worker run it right now (e.g. false for Office conversions without
     * LibreOffice). Cached briefly.
     */
    public Map<String, Boolean> availableTools() {
        if (Instant.now().isBefore(cachedAt.plusSeconds(props.getWorker().getHealthCacheSeconds())))
            return cachedTools;
        try {
            JsonNode body = client.get().uri("/health").retrieve().body(JsonNode.class);
            Map<String, Boolean> map = new HashMap<>();
            body.path("data")
                    .path("tools")
                    .fields()
                    .forEachRemaining(e -> map.put(e.getKey(), e.getValue().asBoolean()));
            cachedTools = Map.copyOf(map);
        } catch (Exception e) {
            log.warn("Worker health check failed: {}", e.getMessage());
            cachedTools = Map.of();
        }
        cachedAt = Instant.now();
        return cachedTools;
    }

    /** Sends a multipart processing request and reads the worker output. */
    public WorkerResult process(
            String tool,
            List<UploadPart> files,
            String optionsJson,
            String limitsJson,
            String extraName,
            UploadPart extra) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("tool", tool);
        form.add("options", optionsJson);
        form.add("limits", limitsJson);
        for (UploadPart p : files) form.add("files", resource(p));
        if (extra != null && extraName != null) {
            form.add("extra_name", extraName);
            form.add("extra", resource(extra));
        }
        try {
            return (files.size() > 1 ? batchClient : client)
                    .post()
                    .uri("/v1/process")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(form)
                    .exchange(
                            (req, res) -> {
                                byte[] bytes = res.getBody().readAllBytes();
                                if (res.getStatusCode().is2xxSuccessful()) {
                                    HttpHeaders h = res.getHeaders();
                                    return new WorkerResult(
                                            bytes,
                                            h.getFirst("X-Result-Filename"),
                                            h.getContentType() == null
                                                    ? "application/octet-stream"
                                                    : h.getContentType().toString(),
                                            h.getFirst("X-Result-Meta"));
                                }
                                throw toBusinessException(res.getStatusCode().value(), bytes);
                            });
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.error("Worker call failed: {}", e.toString());
            throw BusinessException.serviceUnavailable(
                    WORKER_UNAVAILABLE_MESSAGE, WORKER_UNAVAILABLE);
        }
    }

    private BusinessException toBusinessException(int status, byte[] body) {
        String code = "PROCESSING_FAILED", message = "The file could not be processed.";
        try {
            JsonNode n = mapper.readTree(body);
            message = n.path("message").asText(message);
            code = n.path("data").path("errorCode").asText(code);
        } catch (IOException e) {
            log.debug("Worker error body is not JSON; using defaults");
        }
        if (status == HttpStatus.UNAUTHORIZED.value()
                || status >= HttpStatus.INTERNAL_SERVER_ERROR.value()
                        && !"TIMEOUT".equals(code)
                        && !"CONVERTER_UNAVAILABLE".equals(code)) {
            log.error(
                    "Worker returned {} code={}",
                    status,
                    code); // internal misconfiguration: do not blame the user's file
            return BusinessException.serviceUnavailable(
                    WORKER_UNAVAILABLE_MESSAGE, WORKER_UNAVAILABLE);
        }
        return BusinessException.of(message, HttpStatus.valueOf(status), code);
    }

    private static ByteArrayResource resource(UploadPart p) {
        return new ByteArrayResource(p.getData()) {
            @Override
            public String getFilename() {
                return p.getFilename();
            }
        };
    }
}
