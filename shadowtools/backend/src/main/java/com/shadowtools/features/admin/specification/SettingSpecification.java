package com.shadowtools.features.admin.specification;

import com.shadowtools.features.admin.dto.SettingDtos.SettingFilterRequest;
import com.shadowtools.features.admin.models.SiteSetting;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Site settings: not deleted, search on key, description and value. */
public final class SettingSpecification extends BaseSpecification {
    private SettingSpecification() {}

    public static Specification<SiteSetting> filter(SettingFilterRequest f) {
        return Specification.<SiteSetting>where(active())
                .and(search(f.getSearch(), "key", "description", "value"));
    }
}
