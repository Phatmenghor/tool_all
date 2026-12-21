package com.movie.features.video.specification;

import com.movie.features.video.models.VideoProvider;
import com.movie.shared.enums.EntityStatus;
import com.movie.shared.specification.BaseSpecification;

import org.springframework.data.jpa.domain.Specification;

/** Filters for video providers. */
public final class VideoProviderSpecification extends BaseSpecification {
    private VideoProviderSpecification() {}

    /** Providers that are switched on and not deleted. */
    public static Specification<VideoProvider> enabled() {
        return VideoProviderSpecification.<VideoProvider>active()
                .and(equalIfPresent("status", EntityStatus.ACTIVE));
    }

    /** The provider with the given code. */
    public static Specification<VideoProvider> byCode(String code) {
        return equalIfPresent("providerCode", code);
    }
}
