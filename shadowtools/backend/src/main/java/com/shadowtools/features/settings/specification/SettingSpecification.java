package com.shadowtools.features.settings.specification;

import com.shadowtools.features.settings.dto.filter.SettingFilterRequest;
import com.shadowtools.features.settings.models.SiteSetting;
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
