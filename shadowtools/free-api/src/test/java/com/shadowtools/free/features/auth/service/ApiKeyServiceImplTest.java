package com.shadowtools.free.features.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.auth.dto.request.CreateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.UpdateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.mapper.ApiKeyMapper;
import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.auth.service.impl.ApiKeyServiceImpl;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.features.quotas.repository.RequestStatsRepository;
import com.shadowtools.free.features.sandbox.component.SandboxWiper;
import com.shadowtools.free.features.sandbox.repository.SandboxDataRepository;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.component.SecretGenerator;
import com.shadowtools.free.shared.constant.TimeConstants;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mapstruct.factory.Mappers;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

/** Rules of ApiKeyServiceImpl with every collaborator replaced by a mock. */
class ApiKeyServiceImplTest {

    private static final long NOW = 1_800_000_000_000L;

    private final ApiKeyRepository keys = Mockito.mock(ApiKeyRepository.class);
    private final SandboxDataRepository data = Mockito.mock(SandboxDataRepository.class);
    private final SandboxWiper wiper = Mockito.mock(SandboxWiper.class);
    private final RequestStatsRepository stats = Mockito.mock(RequestStatsRepository.class);
    private final PolicyRepository policy = Mockito.mock(PolicyRepository.class);
    private final ApiKeyMapper mapper = Mappers.getMapper(ApiKeyMapper.class);
    private ApiKeyServiceImpl service;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.ofEpochMilli(NOW), ZoneOffset.UTC);
        ReflectionTestUtils.setField(mapper, "clock", clock);
        service = new ApiKeyServiceImpl(keys, mapper, data, wiper, stats, policy, new SecretGenerator(), clock);
        when(policy.maxDays()).thenReturn(90);
        when(policy.maxKeys()).thenReturn(5);
    }

    private ApiKey stored(ApiKeyState state, long expires) {
        ApiKey key = new ApiKey();
        key.setId(1L);
        key.setOwnerId("owner");
        key.setName("demo");
        key.setDescription("");
        key.setSuffix("abcdef");
        key.setState(state);
        key.setExpires(expires);
        key.setCreatedAt(NOW);

        return key;
    }

    private void owns(ApiKey key) {
        when(keys.findByIdAndOwnerId(1L, "owner")).thenReturn(Optional.of(key));
    }

    private ApiException failure(Executable call) {
        return assertThrows(ApiException.class, call);
    }

    @Test
    void createReturnsTheSecretOnceAndStoresOnlyItsHash() {
        // The database assigns the id when a key is saved
        when(keys.save(any(ApiKey.class))).thenAnswer(call -> {
            ApiKey saved = call.getArgument(0);
            saved.setId(9L);

            return saved;
        });
        CreateApiKeyRequest request = new CreateApiKeyRequest();
        request.setName("demo");

        ApiKeyResponse response = service.create("owner", request);

        assertThat(response.getSecret()).hasSize(43);
        assertThat(response.getMaskedKey()).isEqualTo("****" + response.getSecret().substring(37));
        assertThat(response.getStatus()).isEqualTo("ACTIVE");
        // Default retention is 7 days
        assertThat(response.getRemainingHours()).isEqualTo(168);
        verify(keys).save(Mockito.argThat(saved -> saved.getDigest().equals(DigestHasher.hash(response.getSecret()))));
    }

    @Test
    void createIsRefusedWhenTheOwnerHasTooManyKeys() {
        when(keys.countByOwnerIdAndExpiresGreaterThanAndStateNot("owner", NOW, ApiKeyState.REVOKED)).thenReturn(5L);
        CreateApiKeyRequest request = new CreateApiKeyRequest();
        request.setName("sixth");

        assertThat(failure(() -> service.create("owner", request)).getStatus()).isEqualTo(429);
        verify(keys, never()).save(any());
    }

    @Test
    void createRejectsARetentionBeyondThePlatformLimit() {
        CreateApiKeyRequest request = new CreateApiKeyRequest();
        request.setName("long");
        request.setRetentionDays(91);

        assertThat(failure(() -> service.create("owner", request)).getMessage()).isEqualTo("INVALID_EXPIRY");
    }

    @Test
    void anotherOwnersKeyIsReportedAsNotFound() {
        when(keys.findByIdAndOwnerId(1L, "intruder")).thenReturn(Optional.empty());

        assertThat(failure(() -> service.get("intruder", 1L)).getStatus()).isEqualTo(404);
    }

    @Test
    void maintenanceBlocksKeyManagement() {
        when(policy.isMaintenance()).thenReturn(true);

        assertThat(failure(() -> service.get("owner", 1L)).getStatus()).isEqualTo(503);
    }

    @Test
    void revokedAndExpiredKeysCannotBeChanged() {
        owns(stored(ApiKeyState.REVOKED, NOW + TimeConstants.DAY));
        assertThat(failure(() -> service.changeState("owner", 1L, ApiKeyState.ACTIVE)).getStatus()).isEqualTo(409);

        owns(stored(ApiKeyState.ACTIVE, NOW - 1));
        assertThat(failure(() -> service.regenerate("owner", 1L)).getStatus()).isEqualTo(409);
    }

    @Test
    void disableThenEnableSwitchesTheStoredState() {
        ApiKey key = stored(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY);
        owns(key);

        assertThat(service.changeState("owner", 1L, ApiKeyState.DISABLED).getStatus()).isEqualTo("DISABLED");
        assertThat(service.changeState("owner", 1L, ApiKeyState.ACTIVE).getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void regenerateReplacesTheHashAndKeepsTheData() {
        ApiKey key = stored(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY);
        key.setDigest("old");
        owns(key);

        ApiKeyResponse response = service.regenerate("owner", 1L);

        assertThat(key.getDigest()).isEqualTo(DigestHasher.hash(response.getSecret())).isNotEqualTo("old");
        verify(wiper, never()).wipe(anyLong());
    }

    @Test
    void extendMovesTheExpiryFromTheCurrentOne() {
        ApiKey key = stored(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY);
        owns(key);
        ExtendApiKeyRequest request = new ExtendApiKeyRequest();
        request.setExtendDays(5);

        service.extend("owner", 1L, request);

        assertThat(key.getExpires()).isEqualTo(NOW + 15 * TimeConstants.DAY);
    }

    @Test
    void shorteningNeedsConfirmation() {
        ApiKey key = stored(ApiKeyState.ACTIVE, NOW + 30 * TimeConstants.DAY);
        owns(key);
        UpdateApiKeyRequest request = new UpdateApiKeyRequest();
        request.setRetentionDays(2);

        assertThat(failure(() -> service.update("owner", 1L, request, false)).getMessage()).isEqualTo("CONFIRM_SHORTEN");

        request.setConfirmShorten(true);
        service.update("owner", 1L, request, false);
        assertThat(key.getExpires()).isEqualTo(NOW + 2 * TimeConstants.DAY);
    }

    @Test
    void putNeedsANameButPatchDoesNot() {
        owns(stored(ApiKeyState.ACTIVE, NOW + TimeConstants.DAY));
        UpdateApiKeyRequest request = new UpdateApiKeyRequest();

        assertThat(failure(() -> service.update("owner", 1L, request, true)).getMessage()).isEqualTo("NAME_REQUIRED");
        assertThat(service.update("owner", 1L, request, false).getName()).isEqualTo("demo");
    }

    @Test
    void authenticateRefusesMissingUnknownExpiredAndDisabledKeys() {
        assertThat(failure(() -> service.authenticate(null, false)).getMessage()).isEqualTo("API_KEY_REQUIRED");
        assertThat(service.authenticate(null, true)).isZero();

        when(keys.findByDigest(DigestHasher.hash("nope"))).thenReturn(Optional.empty());
        assertThat(failure(() -> service.authenticate("nope", false)).getMessage()).isEqualTo("INVALID_API_KEY");

        when(keys.findByDigest(DigestHasher.hash("old"))).thenReturn(Optional.of(stored(ApiKeyState.ACTIVE, NOW)));
        assertThat(failure(() -> service.authenticate("old", false)).getMessage()).isEqualTo("API_KEY_EXPIRED");

        when(keys.findByDigest(DigestHasher.hash("off"))).thenReturn(Optional.of(stored(ApiKeyState.DISABLED, NOW + TimeConstants.DAY)));
        assertThat(failure(() -> service.authenticate("off", false)).getMessage()).isEqualTo("API_KEY_INACTIVE");
    }

    @Test
    void authenticateCountsTheRequestAndReturnsTheSandbox() {
        when(keys.findByDigest(DigestHasher.hash("good"))).thenReturn(Optional.of(stored(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY)));

        assertThat(service.authenticate("good", false)).isEqualTo(1L);
        verify(keys).recordHit(1L, NOW);
    }

    @Test
    void cleanupWipesEveryExpiredSandbox() {
        when(keys.findExpiredIds(NOW)).thenReturn(List.of(3L, 4L));

        service.cleanup();

        verify(wiper).wipe(3L);
        verify(wiper).wipe(4L);
    }

    @Test
    void usageReportsRecordsAndRemainingRoom() {
        owns(stored(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY));
        when(keys.findById(1L)).thenReturn(Optional.of(stored(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY)));
        when(data.countEdits(1L)).thenReturn(40);
        when(policy.maxRecords()).thenReturn(1000);

        var usage = service.usage("owner", 1L);

        assertThat(usage.getRecords()).isEqualTo(40);
        assertThat(usage.getRemainingRecords()).isEqualTo(960);
    }
}
