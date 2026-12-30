package com.shadowtools.free.features.auth.mapper;

import com.shadowtools.free.features.auth.dto.request.CreateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.UpdateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.shared.constant.TimeConstants;
import java.time.Clock;
import java.time.Instant;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.Named;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;
import org.springframework.beans.factory.annotation.Autowired;

/** Maps API key requests, the entity and the response. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.IGNORE)
public abstract class ApiKeyMapper {

    /** A key with this much time left (or less) is reported as EXPIRING_SOON. */
    private static final long EXPIRING_SOON_MS = 3 * TimeConstants.DAY;

    @Autowired
    protected Clock clock;

    /** Creates the entity from the create request; secret, state and times are set by the service. */
    @Mapping(target = "name", expression = "java(request.getName().strip())")
    @Mapping(target = "description", source = "description", defaultValue = "")
    public abstract ApiKey toEntity(CreateApiKeyRequest request);

    /** Copies the fields that were sent; fields left out keep their value. */
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    public abstract void updateEntity(UpdateApiKeyRequest request, @MappingTarget ApiKey key);

    /** The key as its owner sees it; {@code records} is the number of personal records in its sandbox. */
    @Mapping(target = "status", expression = "java(statusOf(key))")
    @Mapping(target = "maskedKey", expression = "java(\"****\" + key.getSuffix())")
    @Mapping(target = "totalRequests", source = "key.hits")
    @Mapping(target = "createdAt", source = "key.createdAt", qualifiedByName = "iso")
    @Mapping(target = "lastUsed", source = "key.lastUsed", qualifiedByName = "iso")
    @Mapping(target = "expiresAt", source = "key.expires", qualifiedByName = "iso")
    @Mapping(target = "remainingHours", expression = "java(remainingHours(key))")
    @Mapping(target = "expiryWarning", expression = "java(warningOf(key))")
    @Mapping(target = "records", source = "records")
    @Mapping(target = "secret", ignore = true)
    public abstract ApiKeyResponse toResponse(ApiKey key, int records);

    /** ACTIVE, DISABLED or REVOKED as stored, or EXPIRED / EXPIRING_SOON from the expiry time. */
    public String statusOf(ApiKey key) {
        long remaining = key.getExpires() - clock.millis();

        if (remaining <= 0) {
            return "EXPIRED";
        }

        if (key.getState() == ApiKeyState.ACTIVE && remaining <= EXPIRING_SOON_MS) {
            return "EXPIRING_SOON";
        }

        return key.getState().name();
    }

    /** The closest warning step that applies: 1 hour, 1 day or 3 days before expiry; null when none or already expired. */
    public String warningOf(ApiKey key) {
        long remaining = key.getExpires() - clock.millis();

        if (remaining <= 0) {
            return null;
        }

        if (remaining <= 3_600_000L) {
            return "IN_1_HOUR";
        }

        if (remaining <= TimeConstants.DAY) {
            return "IN_1_DAY";
        }

        return remaining <= EXPIRING_SOON_MS ? "IN_3_DAYS" : null;
    }

    /** Whole hours left, never negative. */
    public long remainingHours(ApiKey key) {
        return Math.max(0, (key.getExpires() - clock.millis()) / 3_600_000L);
    }

    @Named("iso")
    protected String iso(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis).toString();
    }
}
