package com.shadowtools.features.middleware.files.component;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.files.constants.MediaHttp;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.mapstruct.Named;
import org.springframework.stereotype.Component;

/**
 * Converts between what the database stores (relative {@code /media/...} path or an external https
 * URL such as a Google picture) and what the API shows (full public URL).
 */
@Component
public class MediaUrls {
    public static final String TO_PUBLIC = "mediaPublicUrl";
    public static final String TO_STORED = "mediaStoredPath";

    private static final Pattern EXTERNAL = Pattern.compile("^https?://\\S+$");
    private static final String INVALID = "INVALID_IMAGE_URL";

    private final String publicBase;
    private final Pattern ownPath;

    public MediaUrls(AppProperties properties) {
        AppProperties.Media media = properties.getMedia();
        this.publicBase = trimTrailingSlash(media.getPublicUrl());
        this.ownPath =
                Pattern.compile(
                        "^"
                                + Pattern.quote(MediaHttp.PATH_PREFIX + media.getProject() + "/")
                                + "[^/\\s]+/[0-9a-fA-F-]{36}$");
    }

    /** Full URL for a stored value; external URLs pass through unchanged. */
    @Named(TO_PUBLIC)
    public String toPublic(String stored) {
        if (stored == null || stored.isBlank()) return null;
        return stored.startsWith(MediaHttp.PATH_PREFIX) ? publicBase + stored : stored;
    }

    /**
     * Normalises client input for storage: a public URL or relative path of this project becomes
     * the relative path (query dropped), an external http(s) URL is kept, blank clears the value.
     */
    @Named(TO_STORED)
    public String toStored(String input) {
        if (input == null || input.isBlank()) return null;
        String value = input.trim();
        if (value.startsWith(publicBase + MediaHttp.PATH_PREFIX)) {
            value = value.substring(publicBase.length());
        }
        if (value.startsWith(MediaHttp.PATH_PREFIX)) {
            String path = MediaPaths.stripQuery(value);
            if (!ownPath.matcher(path).matches()) throw invalid();
            return path;
        }
        if (EXTERNAL.matcher(value).matches()) return value;
        throw invalid();
    }

    /** Image id of a value stored by this project, empty for external or foreign values. */
    public Optional<UUID> imageId(String stored) {
        if (stored == null || !ownPath.matcher(stored).matches()) return Optional.empty();
        return Optional.of(UUID.fromString(stored.substring(stored.lastIndexOf('/') + 1)));
    }

    private static BusinessException invalid() {
        return BusinessException.badRequest("Image URL is not valid", INVALID, null);
    }

    private static String trimTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
