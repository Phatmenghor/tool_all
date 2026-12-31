package com.shadowtools.features.catalog.shortlink.service;

import com.shadowtools.shared.constants.RedisKeys;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.shortlink.component.ShortLinkCodes;
import com.shadowtools.features.catalog.shortlink.component.ShortLinkTargetValidator;
import com.shadowtools.features.catalog.shortlink.component.ShortLinkTargetValidator.Rejected;
import com.shadowtools.features.catalog.shortlink.dto.request.ShortLinkCreateRequest;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkAliasResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkCreateResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkDeleteResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkManageResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkResolveResponse;
import com.shadowtools.features.catalog.shortlink.models.ShortLink;
import com.shadowtools.features.catalog.shortlink.repository.ShortLinkClickRepository;
import com.shadowtools.features.catalog.shortlink.repository.ShortLinkRepository;
import lombok.extern.slf4j.Slf4j;
import com.shadowtools.shared.ratelimit.LocalWindowCounter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Anonymous short links. Nothing about a visitor is stored: not the address, not the user agent.
 * The client address is only used, hashed with a salt, as a short-lived Redis key for limits.
 */
@Service
@Slf4j
public class ShortLinkService {

    private static final String CREATE_KEY = RedisKeys.SHORT_LINK_CREATE;
    private static final String FAIL_KEY = RedisKeys.SHORT_LINK_PASSWORD_FAIL;
    private static final int MAX_PASSWORD_FAILS = 10;
    /** Across all addresses, so changing (or forging) the client address does not reopen guessing. */
    private static final int MAX_PASSWORD_FAILS_PER_LINK = 100;
    private static final Duration FAIL_WINDOW = Duration.ofMinutes(15);
    private static final Duration CREATE_WINDOW = Duration.ofHours(1);
    private static final int MAX_BULK = 25;

    private final ShortLinkRepository links;
    private final ShortLinkClickRepository clicks;
    private final PasswordEncoder encoder;
    private final StringRedisTemplate redis;
    /** Used while Redis is unreachable. */
    private final LocalWindowCounter local = new LocalWindowCounter(20_000);
    private final ShortLinkTargetValidator validator;
    private final AppProperties app;
    private final int createPerIpPerHour;
    private final int dailyCap;

    public ShortLinkService(
            ShortLinkRepository links,
            ShortLinkClickRepository clicks,
            PasswordEncoder encoder,
            StringRedisTemplate redis,
            ShortLinkTargetValidator validator,
            AppProperties app,
            @Value("${app.short-links.create-per-ip-per-hour:30}") int createPerIpPerHour,
            @Value("${app.short-links.daily-cap:5000}") int dailyCap) {
        this.links = links;
        this.clicks = clicks;
        this.encoder = encoder;
        this.redis = redis;
        this.validator = validator;
        this.app = app;
        this.createPerIpPerHour = createPerIpPerHour;
        this.dailyCap = dailyCap;
    }

    static LocalDateTime nowUtc() {
        return LocalDateTime.now(ZoneOffset.UTC);
    }

    // ─── Create ─────────────────────────────────────────────────────────────

    @Transactional
    public ShortLinkCreateResponse create(ShortLinkCreateRequest request, String clientIp) {
        boolean hasUrl = request.getUrl() != null;
        boolean hasUrls = request.getUrls() != null && !request.getUrls().isEmpty();
        if (hasUrl == hasUrls) {
            throw BusinessException.badRequest("Send either url or urls.", "VALIDATION_ERROR", Map.of("reason", "URL_OR_URLS"));
        }
        if (hasUrls && request.getAlias() != null && !request.getAlias().isBlank()) {
            throw BusinessException.badRequest("An alias works with a single url only.", "INVALID_ALIAS", Map.of("reason", "ALIAS_SINGLE_ONLY"));
        }
        List<String> inputs = hasUrl ? List.of(request.getUrl()) : request.getUrls();
        if (inputs.size() > MAX_BULK) {
            throw BusinessException.badRequest("At most 25 URLs per request.", "VALIDATION_ERROR", Map.of("reason", "TOO_MANY"));
        }

        String alias = null;
        if (request.getAlias() != null && !request.getAlias().isBlank()) {
            alias = request.getAlias().strip().toLowerCase(Locale.ROOT);
            String problem = aliasProblem(alias);
            if (problem != null) throw aliasError(problem);
        }

        // Validate everything first; a single URL fails the request, a batch reports per item.
        String[] validated = new String[inputs.size()];
        String[] errors = new String[inputs.size()];
        int valid = 0;
        for (int i = 0; i < inputs.size(); i++) {
            try {
                validated[i] = validator.validate(inputs.get(i));
                valid++;
            } catch (Rejected r) {
                if (hasUrl) {
                    throw BusinessException.badRequest(
                            "That URL cannot be shortened.", "INVALID_TARGET", Map.of("reason", r.reason()));
                }
                errors[i] = r.reason();
            }
        }
        if (valid > 0) {
            checkCreateBudget(clientIp, valid);
        }

        LocalDateTime expiresAt =
                request.getExpiresInMinutes() == null ? null : nowUtc().truncatedTo(java.time.temporal.ChronoUnit.SECONDS).plusMinutes(request.getExpiresInMinutes());
        String passwordHash =
                valid > 0 && request.getPassword() != null && !request.getPassword().isEmpty()
                        ? encoder.encode(request.getPassword())
                        : null;

        List<ShortLinkCreateResponse.Item> items = new ArrayList<>();
        int created = 0;
        for (int i = 0; i < inputs.size(); i++) {
            String shown = inputs.get(i) == null ? "" : inputs.get(i).strip();
            if (validated[i] == null) {
                items.add(new ShortLinkCreateResponse.Item(shown, false, null, null, null, false, null, errors[i]));
                continue;
            }
            String token = ShortLinkCodes.newManageToken();
            ShortLink link = new ShortLink();
            link.setCode(alias != null ? alias : freshCode());
            link.setTargetUrl(validated[i]);
            link.setPasswordHash(passwordHash);
            link.setExpiresAt(expiresAt);
            link.setManageTokenHash(ShortLinkCodes.sha256(token));
            try {
                links.saveAndFlush(link);
            } catch (DataIntegrityViolationException taken) {
                throw aliasError("TAKEN");
            }
            created++;
            items.add(
                    new ShortLinkCreateResponse.Item(
                            shown, true, link.getCode(), shortUrl(link.getCode()), iso(expiresAt),
                            passwordHash != null, token, null));
        }
        return new ShortLinkCreateResponse(items, created, inputs.size() - created);
    }

    private String freshCode() {
        for (int i = 0; i < 10; i++) {
            String code = ShortLinkCodes.randomCode();
            if (!ShortLinkCodes.RESERVED.contains(code) && !links.existsByCode(code)) return code;
        }
        throw BusinessException.serviceUnavailable("Could not create a link right now. Try again.", "CODE_UNAVAILABLE");
    }

    private void checkCreateBudget(String clientIp, int count) {
        // Auditing stores createdAt as server-local wall time.
        LocalDateTime startOfDay = nowUtc().toLocalDate().atStartOfDay(ZoneOffset.UTC)
                .withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
        if (links.countByCreatedAtGreaterThanEqual(startOfDay) + count > dailyCap) {
            throw BusinessException.tooManyRequests(
                    "The daily limit for new short links was reached. Try again tomorrow.", "DAILY_CAP_REACHED");
        }
        try {
            String key = CREATE_KEY + clientKey(clientIp);
            long total = 0;
            for (int i = 0; i < count; i++) {
                Long n = redis.opsForValue().increment(key);
                total = n == null ? 0 : n;
                if (n != null && n == 1L) redis.expire(key, CREATE_WINDOW);
            }
            if (total > createPerIpPerHour) {
                throw BusinessException.tooManyRequests(
                        "Too many short links created. Please try again later.", "RATE_LIMITED");
            }
        } catch (BusinessException limited) {
            throw limited;
        } catch (RuntimeException unavailable) {
            log.warn("Redis unavailable, using this instance's short link create limit: {}", unavailable.getMessage());
            long total = 0;
            for (int i = 0; i < count; i++) {
                total = local.increment(CREATE_KEY + clientKey(clientIp), CREATE_WINDOW);
            }
            if (total > createPerIpPerHour) {
                throw BusinessException.tooManyRequests(
                        "Too many short links created. Please try again later.", "RATE_LIMITED");
            }
        }
    }

    // ─── Alias ──────────────────────────────────────────────────────────────

    /** Null when usable, else INVALID, RESERVED or TAKEN. */
    private String aliasProblem(String alias) {
        if (!ShortLinkCodes.ALIAS.matcher(alias).matches()) return "INVALID";
        if (ShortLinkCodes.RESERVED.contains(alias)) return "RESERVED";
        if (links.existsByCode(alias)) return "TAKEN";
        return null;
    }

    private static BusinessException aliasError(String problem) {
        return switch (problem) {
            case "TAKEN" -> BusinessException.conflict("That alias is already taken.", "ALIAS_TAKEN");
            case "RESERVED" -> BusinessException.badRequest("That alias is reserved.", "ALIAS_RESERVED", Map.of("reason", "RESERVED"));
            default -> BusinessException.badRequest(
                    "An alias is 3 to 32 characters: a-z, 0-9, _ and -.", "INVALID_ALIAS", Map.of("reason", "INVALID"));
        };
    }

    @Transactional(readOnly = true)
    public ShortLinkAliasResponse alias(String raw) {
        String alias = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
        String problem = aliasProblem(alias);
        return new ShortLinkAliasResponse(alias, problem == null, problem);
    }

    // ─── Resolve ────────────────────────────────────────────────────────────

    @Transactional
    public ShortLinkResolveResponse resolve(String code, String password, String clientIp) {
        ShortLink link = find(code);
        if (isExpired(link)) {
            throw BusinessException.gone("This short link has expired.", "LINK_EXPIRED");
        }
        if (link.getPasswordHash() != null) {
            if (password == null) {
                throw BusinessException.unauthorized("This link is password protected.", "PASSWORD_REQUIRED");
            }
            String failKey = FAIL_KEY + link.getCode() + ":" + clientKey(clientIp);
            String linkKey = FAIL_KEY + link.getCode();
            if (failures(failKey) >= MAX_PASSWORD_FAILS || failures(linkKey) >= MAX_PASSWORD_FAILS_PER_LINK) {
                throw BusinessException.tooManyRequests("Too many wrong passwords. Try again later.", "RATE_LIMITED");
            }
            if (!encoder.matches(password, link.getPasswordHash())) {
                recordFailure(failKey);
                recordFailure(linkKey);
                throw BusinessException.unauthorized("The password is not correct.", "PASSWORD_INVALID");
            }
        }
        links.addClick(link.getCode());
        clicks.increment(link.getCode(), nowUtc().toLocalDate());
        return new ShortLinkResolveResponse(link.getCode(), link.getTargetUrl(), iso(link.getExpiresAt()));
    }

    private long failures(String key) {
        try {
            String v = redis.opsForValue().get(key);
            return v == null ? 0 : Long.parseLong(v);
        } catch (RuntimeException unavailable) {
            log.warn("Redis unavailable, using this instance's password attempt limit: {}", unavailable.getMessage());
            return local.count(key);
        }
    }

    private void recordFailure(String key) {
        try {
            Long n = redis.opsForValue().increment(key);
            if (n != null && n == 1L) redis.expire(key, FAIL_WINDOW);
        } catch (RuntimeException unavailable) {
            log.warn("Redis unavailable, wrong password counted in this instance: {}", unavailable.getMessage());
            local.increment(key, FAIL_WINDOW);
        }
    }

    // ─── Manage ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public ShortLinkManageResponse manage(String code, String token) {
        ShortLink link = authorised(code, token);
        LocalDate today = nowUtc().toLocalDate();
        LocalDate from = today.minusDays(29);
        Map<LocalDate, Long> perDay = clicks.since(link.getCode(), from);
        List<ShortLinkManageResponse.Day> daily = new ArrayList<>();
        long last30 = 0;
        for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) {
            long n = perDay.getOrDefault(d, 0L);
            last30 += n;
            daily.add(new ShortLinkManageResponse.Day(d.toString(), n));
        }
        return new ShortLinkManageResponse(
                link.getCode(), shortUrl(link.getCode()), link.getTargetUrl(), isoLocal(link.getCreatedAt()),
                iso(link.getExpiresAt()), isExpired(link), link.getPasswordHash() != null,
                link.getClickCount(), last30, daily);
    }

    @Transactional
    public ShortLinkDeleteResponse delete(String code, String token) {
        ShortLink link = authorised(code, token);
        link.softDelete();
        links.save(link);
        return new ShortLinkDeleteResponse(link.getCode(), true);
    }

    private ShortLink authorised(String code, String token) {
        ShortLink link = find(code);
        if (token == null
                || token.isBlank()
                || !ShortLinkCodes.constantTimeEquals(ShortLinkCodes.sha256(token.strip()), link.getManageTokenHash())) {
            throw BusinessException.forbidden("The manage token is not correct.", "MANAGE_TOKEN_INVALID");
        }
        return link;
    }

    // ─── Helpers ────────────────────────────────────────────────────────────

    private ShortLink find(String code) {
        String normalized = code == null ? "" : code.strip().toLowerCase(Locale.ROOT);
        return links.findByCodeAndIsDeletedFalse(normalized)
                .orElseThrow(() -> BusinessException.notFound("Short link not found.", "LINK_NOT_FOUND"));
    }

    private static boolean isExpired(ShortLink link) {
        return link.getExpiresAt() != null && !link.getExpiresAt().isAfter(nowUtc());
    }

    private String shortUrl(String code) {
        String base = app.getSite().getPublicUrl();
        if (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        return base + "/s/" + code;
    }

    /** Expiry values are stored in UTC. */
    private static String iso(LocalDateTime value) {
        return value == null ? null : value.toInstant(ZoneOffset.UTC).toString();
    }

    /** JPA auditing stamps use the server's zone. */
    private static String isoLocal(LocalDateTime value) {
        return value == null ? null : value.atZone(java.time.ZoneId.systemDefault()).toInstant().toString();
    }

    /** Salted hash of the address, used only as a short-lived limiter key. Never stored or logged. */
    private String clientKey(String ip) {
        return ShortLinkCodes.sha256(app.getSite().getIpHashSalt() + "|" + (ip == null ? "" : ip)).substring(0, 32);
    }
}
