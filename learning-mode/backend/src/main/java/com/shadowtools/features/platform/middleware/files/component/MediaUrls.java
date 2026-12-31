package com.shadowtools.features.platform.middleware.files.component;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.platform.middleware.files.constants.MediaHttp;
import com.shadowtools.security.SecurityUtils;
import java.net.URI;
import java.net.URISyntaxException;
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

    private final String publicBase;
    private final String projectPrefix;
    private final Pattern ownPath;
    private final MediaOwnership ownership;
    private final SecurityUtils security;

    public MediaUrls(AppProperties properties, MediaOwnership ownership, SecurityUtils security) {
        AppProperties.Media media = properties.getMedia();
        this.publicBase = trimTrailingSlash(media.getPublicUrl());
        this.projectPrefix = MediaHttp.PATH_PREFIX + media.getProject() + "/";
        this.ownPath = Pattern.compile(
                "^" + Pattern.quote(projectPrefix)
                        + "[0-9]{4}-[0-9]{2}/[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$");
        this.ownership = ownership;
        this.security = security;
    }

    /** Full URL for a stored value; external URLs pass through unchanged. */
    @Named(TO_PUBLIC)
    public String toPublic(String stored) {
        if (stored == null || stored.isBlank()) return null;
        return stored.startsWith(MediaHttp.PATH_PREFIX) ? publicBase + stored : stored;
    }

    /**
     * Normalises client input for storage: a public URL or relative path of this project becomes
     * the relative path after checking its uploader. Other HTTP(S) URLs pass through, and
     * blank clears the value.
     */
    @Named(TO_STORED)
    public String toStored(String input) {
        if (input == null || input.isBlank()) return null;
        String value = input.trim();
        if (value.startsWith(publicBase + MediaHttp.PATH_PREFIX)) {
            value = value.substring(publicBase.length());
        }
        if (value.startsWith(MediaHttp.PATH_PREFIX)) {
            return ownedPath(MediaPaths.stripQuery(value));
        }

        try {
            URI external = new URI(value);
            if (external.getHost() == null
                    || !("https".equalsIgnoreCase(external.getScheme())
                            || "http".equalsIgnoreCase(external.getScheme()))) {
                throw invalid();
            }
            // The same project can be served through more than one hostname.
            String path = new URI(external.getScheme(), external.getAuthority(), external.getPath(), null, null)
                    .normalize().getPath();
            if (path.startsWith(projectPrefix)) {
                return ownedPath(path);
            }
            return value;
        } catch (URISyntaxException e) {
            throw invalid();
        }
    }

    private String ownedPath(String path) {
        UUID id = imageId(path).orElseThrow(MediaUrls::invalid);
        // Keeping a picture you already have must work, including ones uploaded before ownership
        // was recorded. Administrators may set any picture while editing an account.
        String suffix = "/" + id;
        boolean alreadyMine = security.getCurrentUserOptional()
                .map(user -> (user.getAvatarUrl() != null && user.getAvatarUrl().endsWith(suffix))
                        || (user.getCoverUrl() != null && user.getCoverUrl().endsWith(suffix)))
                .orElse(false);
        if (!alreadyMine && !security.isAdmin()) {
            ownership.requireOwner(id, security.currentUserId());
        }
        return path.substring(0, path.lastIndexOf('/') + 1) + id;
    }

    /** Image id of a value stored by this project, empty for external or foreign values. */
    public Optional<UUID> imageId(String stored) {
        if (stored == null || !ownPath.matcher(stored).matches()) return Optional.empty();
        return Optional.of(UUID.fromString(stored.substring(stored.lastIndexOf('/') + 1)));
    }

    private static BusinessException invalid() {
        return BusinessException.badRequest("Image URL is not valid", "INVALID_IMAGE_URL", null);
    }

    private static String trimTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
