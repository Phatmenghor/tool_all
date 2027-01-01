package com.shadowtools.free.features.auth.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.auth.dto.filter.ApiKeyFilterRequest;
import com.shadowtools.free.features.auth.dto.request.CreateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.UpdateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyUsageResponse;
import com.shadowtools.free.features.auth.mapper.ApiKeyMapper;
import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.features.auth.specification.ApiKeySpecification;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.features.quotas.repository.RequestStatsRepository;
import com.shadowtools.free.features.sandbox.component.SandboxWiper;
import com.shadowtools.free.features.sandbox.repository.SandboxDataRepository;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.component.SecretGenerator;
import com.shadowtools.free.shared.constant.LimitConstants;
import com.shadowtools.free.shared.constant.TimeConstants;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Business rules of API keys: ownership, limits, retention, state changes and statistics. */
@Service
@RequiredArgsConstructor
public class ApiKeyServiceImpl implements ApiKeyService {

    private static final String SHARED_OWNER = "shared-default";

    private final ApiKeyRepository keys;
    private final ApiKeyMapper mapper;
    private final SandboxDataRepository data;
    private final SandboxWiper wiper;
    private final RequestStatsRepository stats;
    private final PolicyRepository policy;
    private final SecretGenerator secrets;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public List<ApiKeyResponse> list(String owner, ApiKeyFilterRequest filter) {
        requireOpen();

        // Filter in the database, then add each key's record count
        return keys.findAll(ApiKeySpecification.forOwner(owner, filter, clock.millis())).stream().map(this::toResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyResponse get(String owner, long id) {
        requireOpen();

        return toResponse(owned(owner, id));
    }

    @Override
    @Transactional
    public ApiKeyResponse create(String owner, CreateApiKeyRequest request) {
        // Serialise creates, then enforce the per-owner limit
        requireOpen();
        policy.lock();
        long now = clock.millis();
        long active = keys.countByOwnerIdAndExpiresGreaterThanAndStateNot(owner, now, ApiKeyState.REVOKED);
        require(active < policy.maxKeys(), 429, "KEY_LIMIT");

        // Build the key; only the hash of the secret is stored
        ApiKey key = mapper.toEntity(request);
        String secret = newSecret(key);
        key.setOwnerId(owner);
        key.setCreatedAt(now);
        key.setState("DISABLED".equals(request.getStatus()) ? ApiKeyState.DISABLED : ApiKeyState.ACTIVE);
        key.setExpires(expiry(request.getRetentionDays(), request.getExpiresAt(), now));

        return withSecret(keys.save(key), secret);
    }

    @Override
    @Transactional
    public ApiKeyResponse update(String owner, long id, UpdateApiKeyRequest request, boolean replace) {
        requireOpen();
        ApiKey key = mutable(owner, id);

        // A full update must keep a name; a partial one only checks a name it was given
        boolean nameSent = request.getName() != null;
        require(!(replace || nameSent) || (nameSent && !request.getName().isBlank()), 400, "NAME_REQUIRED");
        mapper.updateEntity(request, key);

        // Move the expiry only when one was asked for, and ask for confirmation to shorten it
        boolean expiryAsked = request.getExpiresAt() != null || request.getRetentionDays() != null;
        if (expiryAsked) {
            long end = expiry(request.getRetentionDays(), request.getExpiresAt(), clock.millis());
            require(end >= key.getExpires() || request.isConfirmShorten(), 409, "CONFIRM_SHORTEN");
            key.setExpires(end);
        }

        return toResponse(key);
    }

    @Override
    @Transactional
    public ApiKeyResponse extend(String owner, long id, ExtendApiKeyRequest request) {
        requireOpen();

        return extendKey(mutable(owner, id), request);
    }

    @Override
    @Transactional
    public ApiKeyResponse regenerate(String owner, long id) {
        requireOpen();
        ApiKey key = mutable(owner, id);
        String secret = newSecret(key);

        return withSecret(key, secret);
    }

    @Override
    @Transactional
    public ApiKeyResponse changeState(String owner, long id, ApiKeyState state) {
        requireOpen();
        ApiKey key = mutable(owner, id);
        key.setState(state);

        return toResponse(key);
    }

    @Override
    @Transactional
    public ApiKeyResponse reset(String owner, long id) {
        requireOpen();
        ApiKey key = mutable(owner, id);
        wiper.wipe(key.getId());

        return toResponse(key);
    }

    @Override
    @Transactional
    public void delete(String owner, long id) {
        requireOpen();
        keys.delete(owned(owner, id));
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyUsageResponse usage(String owner, long id) {
        requireOpen();

        return usageOf(owned(owner, id).getId());
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyStatisticsResponse statistics(String owner, long id) {
        requireOpen();

        return statisticsOf(owned(owner, id).getId());
    }

    @Override
    @Transactional
    public long authenticate(String key, boolean guest) {
        // A guest may read without a key; anything else needs one
        if (key == null) {
            require(guest, 401, "API_KEY_REQUIRED");

            return 0;
        }

        // The key must exist, be unexpired and be switched on
        ApiKey found = keys.findByDigest(DigestHasher.hash(key)).orElse(null);
        require(found != null, 401, "INVALID_API_KEY");
        String status = mapper.statusOf(found);
        require(!"EXPIRED".equals(status), 401, "API_KEY_EXPIRED");
        require("ACTIVE".equals(status) || "EXPIRING_SOON".equals(status), 401, "API_KEY_INACTIVE");
        keys.recordHit(found.getId(), clock.millis());

        return found.getId();
    }

    @Override
    @Transactional(readOnly = true)
    public long sharedSandbox() {
        return keys.findFirstByOwnerId(SHARED_OWNER).orElseThrow().getId();
    }

    /** Anyone can write to the shared sandbox, so it goes back to the samples every night. */
    @Scheduled(cron = "0 0 0 * * *", zone = "UTC")
    @Transactional
    public void resetShared() {
        wiper.wipe(sharedSandbox());
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyResponse describe(long id) {
        return toResponse(keys.findById(id).orElseThrow());
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyUsageResponse usageOf(long id) {
        ApiKey key = keys.findById(id).orElseThrow();
        int records = data.countEdits(id);
        int maxRecords = policy.maxRecords();

        ApiKeyUsageResponse usage = new ApiKeyUsageResponse();
        usage.setStatus(mapper.statusOf(key));
        usage.setExpiresAt(Instant.ofEpochMilli(key.getExpires()).toString());
        usage.setRemainingHours(mapper.remainingHours(key));
        usage.setRecords(records);
        usage.setMaxRecords(maxRecords);
        usage.setRemainingRecords(Math.max(0, maxRecords - records));
        usage.setUploadBytes(data.uploadBytes(id));
        usage.setMaxUploadBytes(LimitConstants.MAX_STORAGE_BYTES);
        usage.setTotalRequests(key.getHits());

        return usage;
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyStatisticsResponse statisticsOf(long id) {
        String today = LocalDate.ofInstant(Instant.ofEpochMilli(clock.millis()), ZoneOffset.UTC).toString();
        RequestStatsRepository.Totals totals = stats.totals(id, today);

        ApiKeyStatisticsResponse response = new ApiKeyStatisticsResponse();
        response.setTotalRequests(totals.getRequests());
        response.setRequestsToday(totals.getToday());
        response.setSuccessful(totals.getSuccessful());
        response.setFailed(totals.getRequests() - totals.getSuccessful());
        response.setAverageResponseMs(totals.getRequests() == 0 ? 0 : totals.getMillis() / totals.getRequests());
        response.setMethods(stats.byMethod(id));
        response.setStatuses(stats.byStatus(id));

        // The newest 14 days, shown oldest first
        List<ApiKeyStatisticsResponse.DailyCount> days = new ArrayList<>(stats.latestDays(id, 14));
        Collections.reverse(days);
        response.setDaily(days);
        response.setTopEndpoints(stats.topEndpoints(id, 5));

        return response;
    }

    @Override
    @Transactional
    public ApiKeyResponse extendBox(long id, ExtendApiKeyRequest request) {
        return extendKey(keys.findById(id).orElseThrow(), request);
    }

    @Override
    @Transactional
    public void wipe(long id) {
        wiper.wipe(id);
    }

    @Override
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void cleanup() {
        keys.findExpiredIds(clock.millis()).forEach(wiper::wipe);
    }

    // ----- helpers

    private void requireOpen() {
        require(!policy.isMaintenance(), 503, "MAINTENANCE");
    }

    /** The owner's key, or 404 for a missing key or one that belongs to someone else. */
    private ApiKey owned(String owner, long id) {
        return keys.findByIdAndOwnerId(id, owner).orElseThrow(() -> new ApiException(404, "KEY_NOT_FOUND"));
    }

    /** The owner's key, refused with 409 when it is expired or revoked. */
    private ApiKey mutable(String owner, long id) {
        ApiKey key = owned(owner, id);
        String status = mapper.statusOf(key);
        require(!"EXPIRED".equals(status) && key.getState() != ApiKeyState.REVOKED, 409, "KEY_INACTIVE");

        return key;
    }

    /** Gives the key a new secret and returns it; only the hash and the last characters are stored. */
    private String newSecret(ApiKey key) {
        String secret = secrets.randomUrlSafeSecret(32);
        key.setDigest(DigestHasher.hash(secret));
        key.setSuffix(secret.substring(secret.length() - 6));

        return secret;
    }

    private ApiKeyResponse withSecret(ApiKey key, String secret) {
        ApiKeyResponse response = toResponse(key);
        response.setSecret(secret);

        return response;
    }

    private ApiKeyResponse toResponse(ApiKey key) {
        return mapper.toResponse(key, data.countEdits(key.getId()));
    }

    private ApiKeyResponse extendKey(ApiKey key, ExtendApiKeyRequest request) {
        // Count from the current expiry unless an exact date is given
        long end = expiry(request.getExtendDays(), request.getExpiresAt(), key.getExpires());
        key.setExpires(end);

        return toResponse(key);
    }

    /**
     * The expiry that results from a number of days (counted from {@code start}) or an exact date.
     * It must lie in the future and within the platform's longest retention.
     */
    private long expiry(Integer days, Instant exactly, long start) {
        long now = clock.millis();
        int chosen = days == null ? TimeConstants.DEFAULT_RETENTION_DAYS : days;
        long end = exactly != null ? exactly.toEpochMilli() : start + chosen * TimeConstants.DAY;
        require(chosen > 0 && end > now && end <= now + policy.maxDays() * TimeConstants.DAY, 400, "INVALID_EXPIRY");

        return end;
    }
}
