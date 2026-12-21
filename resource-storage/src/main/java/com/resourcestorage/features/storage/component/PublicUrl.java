package com.resourcestorage.features.storage.component;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/** Public address clients use to reach this service, for example https://files.example.com. */
@Component
public class PublicUrl {

    private final String configured;

    public PublicUrl(@Value("${app.media.public-base-url:}") String configured) {
        this.configured = configured == null ? "" : configured.strip();
    }

    /** The configured address, or the one this request came in on. */
    public String base() {
        if (!configured.isEmpty()) {
            return configured.endsWith("/")
                    ? configured.substring(0, configured.length() - 1)
                    : configured;
        }

        return ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
    }
}
