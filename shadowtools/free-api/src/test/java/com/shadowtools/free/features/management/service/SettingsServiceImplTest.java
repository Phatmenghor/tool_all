package com.shadowtools.free.features.management.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.management.dto.request.UpdateSettingsRequest;
import com.shadowtools.free.features.management.mapper.SettingsMapper;
import com.shadowtools.free.features.management.models.AuditEvent;
import com.shadowtools.free.features.management.repository.AuditEventRepository;
import com.shadowtools.free.features.management.service.impl.SettingsServiceImpl;
import com.shadowtools.free.features.media.repository.UploadRepository;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.shared.component.AccountBridge;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;

class SettingsServiceImplTest {

    private final AccountBridge bridge = mock(AccountBridge.class);
    private final PolicyRepository policies = mock(PolicyRepository.class);
    private final ApiKeyRepository keys = mock(ApiKeyRepository.class);
    private final UploadRepository uploads = mock(UploadRepository.class);
    private final AuditEventRepository audit = mock(AuditEventRepository.class);
    private final SettingsServiceImpl service = new SettingsServiceImpl(
            bridge, policies, keys, uploads, audit, Mappers.getMapper(SettingsMapper.class), Clock.fixed(Instant.ofEpochMilli(5), ZoneOffset.UTC));
    private final MockHttpServletRequest request = new MockHttpServletRequest();

    @Test
    void readReturnsThePolicyAndTheTotals() {
        Policy policy = new Policy();
        policy.setRequestsPerSecond(5);
        when(policies.current()).thenReturn(policy);
        when(keys.count()).thenReturn(3L);
        when(keys.totalHits()).thenReturn(40L);
        when(uploads.count()).thenReturn(2L);

        var settings = service.read(request);

        assertThat(settings.getPolicy().getRequestsPerSecond()).isEqualTo(5);
        assertThat(settings.getKeys()).isEqualTo(3);
        assertThat(settings.getRequests()).isEqualTo(40);
        assertThat(settings.getUploads()).isEqualTo(2);
    }

    @Test
    void saveAppliesTheSettingsAndLeavesAnAuditRecord() {
        Policy policy = new Policy();
        when(bridge.owner(request)).thenReturn("admin");
        when(policies.lockCurrent()).thenReturn(policy);
        when(policies.current()).thenReturn(policy);
        UpdateSettingsRequest body = new UpdateSettingsRequest();
        body.setRequestsPerSecond(9);

        service.save(request, body);

        ArgumentCaptor<AuditEvent> event = ArgumentCaptor.forClass(AuditEvent.class);
        verify(audit).save(event.capture());
        verify(policies).save(policy);
        assertThat(policy.getRequestsPerSecond()).isEqualTo(9);
        assertThat(event.getValue().getActor()).isEqualTo("admin");
        assertThat(event.getValue().getHappenedAt()).isEqualTo(5);
    }
}
