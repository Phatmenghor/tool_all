package com.shadowtools.free.features.auth.mapper;

import static org.assertj.core.api.Assertions.assertThat;

import com.shadowtools.free.features.auth.dto.request.CreateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.UpdateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.shared.constant.TimeConstants;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.springframework.test.util.ReflectionTestUtils;

class ApiKeyMapperTest {

    private static final long NOW = 1_800_000_000_000L;

    private final ApiKeyMapper mapper = Mappers.getMapper(ApiKeyMapper.class);

    @BeforeEach
    void fixClock() {
        ReflectionTestUtils.setField(mapper, "clock", Clock.fixed(Instant.ofEpochMilli(NOW), ZoneOffset.UTC));
    }

    private ApiKey key(ApiKeyState state, long expires) {
        ApiKey key = new ApiKey();
        key.setId(7L);
        key.setName("demo");
        key.setDescription("d");
        key.setSuffix("abcdef");
        key.setState(state);
        key.setCreatedAt(NOW - TimeConstants.DAY);
        key.setExpires(expires);

        return key;
    }

    @Test
    void createRequestBecomesAnEntityWithATrimmedNameAndEmptyDescription() {
        CreateApiKeyRequest request = new CreateApiKeyRequest();
        request.setName("  My key  ");

        ApiKey entity = mapper.toEntity(request);

        assertThat(entity.getName()).isEqualTo("My key");
        assertThat(entity.getDescription()).isEmpty();
    }

    @Test
    void updateKeepsFieldsThatWereNotSent() {
        ApiKey key = key(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY);
        UpdateApiKeyRequest request = new UpdateApiKeyRequest();
        request.setName("renamed");

        mapper.updateEntity(request, key);

        assertThat(key.getName()).isEqualTo("renamed");
        assertThat(key.getDescription()).isEqualTo("d");
    }

    @Test
    void responseMasksTheKeyAndNeverCarriesTheSecret() {
        ApiKeyResponse response = mapper.toResponse(key(ApiKeyState.ACTIVE, NOW + 10 * TimeConstants.DAY), 4);

        assertThat(response.getMaskedKey()).isEqualTo("****abcdef");
        assertThat(response.getSecret()).isNull();
        assertThat(response.getRecords()).isEqualTo(4);
        assertThat(response.getRemainingHours()).isEqualTo(240);
        assertThat(response.getStatus()).isEqualTo("ACTIVE");
        assertThat(response.getLastUsed()).isNull();
    }

    @Test
    void statusFollowsStateAndExpiry() {
        assertThat(mapper.statusOf(key(ApiKeyState.ACTIVE, NOW))).isEqualTo("EXPIRED");
        assertThat(mapper.statusOf(key(ApiKeyState.ACTIVE, NOW + 3 * TimeConstants.DAY))).isEqualTo("EXPIRING_SOON");
        assertThat(mapper.statusOf(key(ApiKeyState.ACTIVE, NOW + 4 * TimeConstants.DAY))).isEqualTo("ACTIVE");
        assertThat(mapper.statusOf(key(ApiKeyState.DISABLED, NOW + 2 * TimeConstants.DAY))).isEqualTo("DISABLED");
        assertThat(mapper.statusOf(key(ApiKeyState.REVOKED, NOW + 20 * TimeConstants.DAY))).isEqualTo("REVOKED");
    }

    @Test
    void expiryWarningsStepFromThreeDaysToOneDayToOneHour() {
        assertThat(mapper.warningOf(key(ApiKeyState.ACTIVE, NOW + 5 * TimeConstants.DAY))).isNull();
        assertThat(mapper.warningOf(key(ApiKeyState.ACTIVE, NOW + 2 * TimeConstants.DAY))).isEqualTo("IN_3_DAYS");
        assertThat(mapper.warningOf(key(ApiKeyState.ACTIVE, NOW + TimeConstants.DAY / 2))).isEqualTo("IN_1_DAY");
        assertThat(mapper.warningOf(key(ApiKeyState.ACTIVE, NOW + 1_800_000L))).isEqualTo("IN_1_HOUR");
        assertThat(mapper.warningOf(key(ApiKeyState.ACTIVE, NOW - 1))).isNull();
    }
}
