package com.shadowtools.free.features.management.mapper;

import static org.assertj.core.api.Assertions.assertThat;

import com.shadowtools.free.features.management.dto.request.UpdateSettingsRequest;
import com.shadowtools.free.features.quotas.models.Policy;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

class SettingsMapperTest {

    private final SettingsMapper mapper = Mappers.getMapper(SettingsMapper.class);

    private UpdateSettingsRequest request() {
        UpdateSettingsRequest request = new UpdateSettingsRequest();
        request.setMaintenance(true);
        request.setEcommerce(false);
        request.setMovie(true);
        request.setRequestsPerSecond(14);

        return request;
    }

    @Test
    void updateEntityCopiesEverySettingAndKeepsTheStorageCaps() {
        Policy policy = new Policy();
        policy.setId(1);
        policy.setMaxKeys(5);

        mapper.updateEntity(request(), policy);

        assertThat(policy.getId()).isEqualTo(1);
        assertThat(policy.getMaxKeys()).isEqualTo(5);
        assertThat(policy.isMaintenance()).isTrue();
        assertThat(policy.isEcommerce()).isFalse();
        assertThat(policy.getRequestsPerSecond()).isEqualTo(14);
    }

    @Test
    void toResponseMirrorsThePolicy() {
        Policy policy = new Policy();
        mapper.updateEntity(request(), policy);

        var response = mapper.toResponse(policy);

        assertThat(response.getRequestsPerSecond()).isEqualTo(14);
        assertThat(response.isMovie()).isTrue();
    }
}
