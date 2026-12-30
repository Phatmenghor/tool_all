package com.shadowtools.free.features.management.service.impl;

import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.management.dto.request.UpdateSettingsRequest;
import com.shadowtools.free.features.management.dto.response.SettingsResponse;
import com.shadowtools.free.features.management.mapper.SettingsMapper;
import com.shadowtools.free.features.management.models.AuditEvent;
import com.shadowtools.free.features.management.repository.AuditEventRepository;
import com.shadowtools.free.features.management.service.SettingsService;
import com.shadowtools.free.features.media.repository.UploadRepository;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.shared.component.AccountBridge;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads and changes the platform policy for the service bridge. */
@Service
@RequiredArgsConstructor
public class SettingsServiceImpl implements SettingsService {

    private final AccountBridge bridge;
    private final PolicyRepository policies;
    private final ApiKeyRepository keys;
    private final UploadRepository uploads;
    private final AuditEventRepository audit;
    private final SettingsMapper mapper;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public SettingsResponse read(HttpServletRequest request) {
        bridge.owner(request);

        return response();
    }

    @Override
    @Transactional
    public SettingsResponse save(HttpServletRequest request, UpdateSettingsRequest body) {
        String actor = bridge.owner(request);

        // Apply every setting, then leave a record of who did it
        Policy policy = policies.lockCurrent();
        mapper.updateEntity(body, policy);
        policies.save(policy);
        audit.save(new AuditEvent(actor, clock.millis(), "settings updated"));

        return response();
    }

    private SettingsResponse response() {
        return SettingsResponse.builder()
                .policy(mapper.toResponse(policies.current()))
                .keys(keys.count())
                .requests(keys.totalHits())
                .uploads(uploads.count())
                .build();
    }
}
