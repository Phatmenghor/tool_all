package com.movie.features.auth.component;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.movie.exception.ApiException;
import com.movie.features.auth.dto.request.ProfileUpdate;
import com.movie.features.middleware.files.service.FileService;
import com.movie.shared.constant.StaffRoles;

import lombok.RequiredArgsConstructor;
import lombok.Value;

import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/** Validates profile text and resolves avatar and cover changes. */
@Component
@RequiredArgsConstructor
public class ProfileJson {
    private static final Pattern PHONE = Pattern.compile("[+0-9 ()-]{5,30}");
    private final ObjectMapper json;
    private final FileService media;

    /** Builds the changed text fields; a missing value is left out so it keeps its stored value. */
    public ObjectNode read(String description, String phoneNumber, LocalDate birthDate) {
        var profile = json.createObjectNode();
        put(profile, "description", description);

        // The phone is optional but must look like a phone number when present.
        var phone = phoneNumber == null ? "" : phoneNumber;
        if (!phone.isBlank() && !PHONE.matcher(phone).matches()) {
            throw ApiException.badRequest("Enter a valid phone number");
        }
        put(profile, "phoneNumber", phoneNumber);

        if (birthDate != null) put(profile, "birthDate", birthDate.toString());
        return profile;
    }

    /** Image URLs written to the account in the same transaction as the profile edit. */
    @Value
    public static class Images {
        String avatar;
        String cover;
    }

    /** Queues the stored profile images for cleanup when their account is deleted. */
    public void releaseImages(Map<String, Object> account) {
        media.deleteReplacedPath((String) account.get("avatar_url"), null);
        media.deleteReplacedPath((String) account.get("cover_url"), null);
    }

    public Images updateImages(ProfileUpdate body, Map<String, Object> account) {
        String oldAvatar = (String) account.get("avatar_url");
        String oldCover = (String) account.get("cover_url");
        String avatar = image(body.getAvatarUrl(), oldAvatar);
        String cover = image(body.getCoverUrl(), oldCover);

        // A viewer may use a shared project image, so clearing it only updates the profile.
        if (StaffRoles.isStaff((String) account.get("role"))) {
            media.deleteReplacedPath(oldAvatar, avatar);
            media.deleteReplacedPath(oldCover, cover);
        }
        return new Images(avatar, cover);
    }

    private String image(String requested, String existing) {
        if (requested == null || Objects.equals(requested, existing)) return existing;
        return media.asset(requested);
    }

    private static void put(ObjectNode profile, String field, String value) {
        if (value != null) profile.put(field, value);
    }
}
