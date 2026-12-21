package com.shadowtools.shared.aop;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.validation.BindingResult;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.multipart.MultipartFile;

import java.util.Collection;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * One place that logs every REST call, so controllers never log by hand:
 *
 * <pre>
 * → POST /api/v1/auth/register ip=203.0.113.7 user=- handler=AuthController.register body={"request":{"email":"a@b.c","password":"***"}}
 * ← 201 POST /api/v1/auth/register 84ms body={"success":true,"message":"…","data":{…}}
 * ✗ 400 POST /api/v1/auth/register 12ms VALIDATION … (BusinessException)
 * </pre>
 *
 * The IP is the real client address: behind a reverse proxy, Tomcat resolves X-Forwarded-For from
 * trusted proxies only ({@code server.forward-headers-strategy}), so a client cannot fake it.
 * Secrets (passwords, tokens, codes, credentials) are masked, uploads are logged as name + size,
 * query strings are never logged (job download tokens live there), and bodies are cut at {@code
 * app.logging.http.max-body-chars}.
 */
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
            @Value("${app.logging.http.enabled:true}") boolean enabled,
            @Value("${app.logging.http.max-body-chars:1000}") int maxBodyChars) {
        this.mapper = mapper;
        this.enabled = enabled;
        this.maxBodyChars = Math.max(100, maxBodyChars);
    }

    /** Logs request handling and timing around a controller call. */
    @Around(
            "within(@org.springframework.web.bind.annotation.RestController *) && execution(public"
                    + " * com.shadowtools.features..*(..))")
    public Object logCall(ProceedingJoinPoint pjp) throws Throwable {
        if (!enabled || !log.isInfoEnabled()) return pjp.proceed();
        HttpServletRequest request = currentRequest();
        String method = request == null ? "-" : request.getMethod();
        String path = request == null ? "-" : request.getRequestURI(); // never the query string
        String handler =
                pjp.getSignature().getDeclaringType().getSimpleName()
                        + "."
                        + pjp.getSignature().getName();
        log.info(
                "→ {} {} ip={} user={} handler={} body={}",
                method,
                path,
                request == null ? "-" : ClientIpUtils.getClientIp(request),
                user(),
                handler,
                requestBody(pjp));
        long start = System.nanoTime();
        try {
            Object result = pjp.proceed();
            long ms = (System.nanoTime() - start) / 1_000_000;
            int status = result instanceof ResponseEntity<?> re ? re.getStatusCode().value() : 200;
            log.info("← {} {} {} {}ms body={}", status, method, path, ms, responseBody(result));
            return result;
        } catch (Throwable ex) {
            long ms = (System.nanoTime() - start) / 1_000_000;
            if (ex instanceof BusinessException be) {
                log.warn(
                        "✗ {} {} {} {}ms {} ({})",
                        be.getStatus().value(),
                        method,
                        path,
                        ms,
                        be.getMessage(),
                        ex.getClass().getSimpleName());
            } else {
                log.warn(
                        "✗ {} {} {}ms {}: {}",
                        method,
                        path,
                        ms,
                        ex.getClass().getSimpleName(),
                        ex.getMessage());
            }
            throw ex;
        }
    }

    // ── request / response rendering ──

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

    private String responseBody(Object result) {
        Object body = result instanceof ResponseEntity<?> re ? re.getBody() : result;
        if (body == null) return "-";
        if (body instanceof Resource r) return "<file " + r.getFilename() + ">";
        if (body instanceof byte[] b) return "<" + b.length + " bytes>";
        return render(body);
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
            if (java.lang.reflect.Modifier.isStatic(f.getModifiers())) continue;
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

    private static String user() {
        String id = MDC.get("userId");
        return id == null || id.isBlank() ? "-" : id;
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a
                ? a.getRequest()
                : null;
    }
}
