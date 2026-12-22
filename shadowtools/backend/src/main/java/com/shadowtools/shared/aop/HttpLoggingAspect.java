package com.shadowtools.shared.aop;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.validation.BindingResult;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.multipart.MultipartFile;

import java.lang.reflect.Modifier;
import java.util.Collection;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/** Logs controller outcomes and durations, with masked request arguments at debug level. */
@Aspect
@Component
@Slf4j
public class HttpLoggingAspect {

    private static final Pattern SECRET =
            Pattern.compile(
                    "(?i)(.*(password|passwd|secret|token|credential|authorization|apikey|api_key|otp)|code|otpcode)");
    private static final String MASK = "***";

    private final ObjectMapper mapper;
    private final boolean enabled;
    private final int maxBodyChars;

    public HttpLoggingAspect(
            ObjectMapper mapper,
            @Value("${app.logging.http.enabled}") boolean enabled,
            @Value("${app.logging.http.max-body-chars}") int maxBodyChars) {
        this.mapper = mapper;
        this.enabled = enabled;
        this.maxBodyChars = Math.max(100, maxBodyChars);
    }

    /** Logs request handling and timing around a controller call. */
    @Around("execution(public * com.shadowtools.features..controller..*(..))")
    public Object logCall(ProceedingJoinPoint pjp) throws Throwable {
        if (!enabled || !log.isInfoEnabled()) return pjp.proceed();
        HttpServletRequest request = currentRequest();
        String method = request == null ? "-" : request.getMethod();
        String path = request == null ? "-" : request.getRequestURI(); // never the query string
        if (log.isDebugEnabled()) {
            log.debug("API request {} {} args={}", method, path, requestBody(pjp));
        }
        long start = System.nanoTime();
        try {
            Object result = pjp.proceed();
            Object outcome = result instanceof ResponseEntity<?> response
                    ? response.getStatusCode().value() : "success";
            log.info("API {} {} outcome={} durationMs={}", method, path, outcome, elapsed(start));
            return result;
        } catch (Throwable error) {
            log.info("API {} {} failureType={} durationMs={}", method, path,
                    error.getClass().getSimpleName(), elapsed(start));
            throw error;
        }
    }

    private static long elapsed(long start) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
    }

    private String requestBody(ProceedingJoinPoint pjp) {
        String[] names = ((MethodSignature) pjp.getSignature()).getParameterNames();
        Object[] args = pjp.getArgs();
        Map<String, Object> shown = new LinkedHashMap<>();
        for (int i = 0; i < args.length; i++) {
            Object a = args[i];
            if (a == null
                    || a instanceof ServletRequest
                    || a instanceof ServletResponse
                    || a instanceof BindingResult) continue;
            String name = names != null && i < names.length ? names[i] : "arg" + i;
            shown.put(name, SECRET.matcher(name).matches() ? MASK : describeUploads(a));
        }
        return shown.isEmpty() ? "-" : render(shown);
    }

    /** Uploads become {name, size, type}; everything else is passed through to JSON rendering. */
    private Object describeUploads(Object a) {
        if (a instanceof MultipartFile f)
            return Map.of("file", String.valueOf(f.getOriginalFilename()), "bytes", f.getSize());
        if (a instanceof Collection<?> c
                && !c.isEmpty()
                && c.iterator().next() instanceof MultipartFile)
            return c.stream().map(this::describeUploads).toList();
        return a;
    }

    private String render(Object value) {
        try {
            JsonNode tree =
                    mapper.valueToTree(value instanceof Map<?, ?> m ? uploadsInFields(m) : value);
            mask(tree);
            String json = mapper.writeValueAsString(tree);
            return json.length() > maxBodyChars
                    ? json.substring(0, maxBodyChars) + "…(" + json.length() + " chars)"
                    : json;
        } catch (Exception | StackOverflowError e) {
            return "<" + value.getClass().getSimpleName() + ">";
        }
    }

    /**
     * DTOs that carry uploads (multipart forms): replace MultipartFile fields before Jackson sees
     * them.
     */
    private Map<?, ?> uploadsInFields(Map<?, ?> m) {
        Map<Object, Object> out = new LinkedHashMap<>();
        m.forEach(
                (k, v) ->
                        out.put(
                                k,
                                v == null || v instanceof Map || v instanceof Collection
                                        ? describeUploads(v)
                                        : withoutUploads(v)));
        return out;
    }

    private Object withoutUploads(Object dto) {
        if (dto instanceof MultipartFile) return describeUploads(dto);
        boolean hasUpload = false;
        for (var f : dto.getClass().getDeclaredFields()) {
            if (MultipartFile.class.isAssignableFrom(f.getType())
                    || Collection.class.isAssignableFrom(f.getType())) {
                hasUpload = true;
                break;
            }
        }
        if (!hasUpload) return dto;
        Map<String, Object> fields = new LinkedHashMap<>();
        for (var f : dto.getClass().getDeclaredFields()) {
            if (Modifier.isStatic(f.getModifiers())) continue;
            try {
                f.setAccessible(true);
                fields.put(f.getName(), describeUploads(f.get(dto)));
            } catch (IllegalAccessException | RuntimeException e) {
                fields.put(f.getName(), "?");
            }
        }
        return fields;
    }

    private static void mask(JsonNode node) {
        if (node instanceof ObjectNode o) {
            Iterator<Map.Entry<String, JsonNode>> it = o.fields();
            while (it.hasNext()) {
                Map.Entry<String, JsonNode> e = it.next();
                String key = e.getKey();
                if (SECRET.matcher(key).matches() && !e.getValue().isNull()) {
                    e.setValue(TextNode.valueOf(MASK));
                } else if ("downloadUrl".equals(key) && e.getValue().isTextual()) {
                    e.setValue(
                            TextNode.valueOf(
                                    e.getValue()
                                            .asText()
                                            .replaceAll("token=[^&]+", "token=" + MASK)));
                } else {
                    mask(e.getValue());
                }
            }
        } else if (node instanceof ArrayNode a) {
            a.forEach(HttpLoggingAspect::mask);
        }
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a
                ? a.getRequest()
                : null;
    }
}
