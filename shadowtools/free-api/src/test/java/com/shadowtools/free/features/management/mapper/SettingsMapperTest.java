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
        request.setMaxRecords(11);
        request.setMaxDays(12);
        request.setMaxKeys(13);
        request.setGuestMinute(14);
        request.setGuestDay(15);
        request.setKeyMinute(16);
        request.setKeyDay(17);
        request.setVideoMinute(18);

        return request;
    }

    @Test
    void updateEntityCopiesEverySetting() {
        Policy policy = new Policy();
        policy.setId(1);

        mapper.updateEntity(request(), policy);

        assertThat(policy.getId()).isEqualTo(1);
        assertThat(policy.isMaintenance()).isTrue();
        assertThat(policy.isEcommerce()).isFalse();
        assertThat(policy.getMaxDays()).isEqualTo(12);
        assertThat(policy.getVideoMinute()).isEqualTo(18);
    }

    @Test
    void toResponseMirrorsThePolicy() {
        Policy policy = new Policy();
        mapper.updateEntity(request(), policy);

        var response = mapper.toResponse(policy);

        assertThat(response.getMaxKeys()).isEqualTo(13);
        assertThat(response.isMovie()).isTrue();
    }
}
