package com.shadowtools.features.platform.settings.specification;

import com.shadowtools.shared.dto.SearchFilterRequest;
import com.shadowtools.features.platform.settings.models.SiteSetting;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Site settings: not deleted, search on key, description and value. */
public final class SettingSpecification extends BaseSpecification {
    private SettingSpecification() {}

    public static Specification<SiteSetting> filter(SearchFilterRequest f) {
        return BaseSpecification.<SiteSetting>active()
                .and(search(f.getSearch(), "key", "description", "value"));
    }
}
