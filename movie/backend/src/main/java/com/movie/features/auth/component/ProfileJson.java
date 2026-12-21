package com.movie.features.auth.component;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.movie.exception.ApiException;
import com.movie.features.auth.dto.request.ProfileUpdate;
import com.movie.features.masterdata.service.MediaReferences;
import com.movie.shared.constant.StaffRoles;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/** Reads, validates and updates the JSON profile column of an account (text and images). */
@Component
@RequiredArgsConstructor
public class ProfileJson {
    private static final Pattern PHONE = Pattern.compile("[+0-9 ()-]{5,30}");
    private static final String AVATAR = "avatarUrl";
    private static final String COVER = "coverUrl";
    private static final List<String> IMAGE_FIELDS = List.of(AVATAR, COVER);

    private final ObjectMapper json;
    private final MediaReferences media;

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

    /** Current avatar and cover paths stored in the account row. */
    public Map<String, Object> images(Map<String, Object> account) {
        try {
            var profile = json.readTree(account.get("profile").toString());
            Map<String, Object> images = new HashMap<>();
            for (String field : IMAGE_FIELDS) images.put(field, profile.path(field).asText(null));
            return images;
        } catch (IOException error) {
            throw new IllegalStateException("Cannot read profile", error);
        }
    }

    /** Queues the stored profile images for cleanup when their account is deleted. */
    public void releaseImages(Map<String, Object> account) {
        media.deleteReplaced(images(account), Map.of(), AVATAR, COVER);
    }

    /**
     * Applies avatar/cover changes to {@code changes}, checks that only staff add images, and
     * deletes the images that were replaced.
     */
    public void applyImages(ProfileUpdate body, Map<String, Object> account, ObjectNode changes) {
        if (body.getAvatarUrl() == null && body.getCoverUrl() == null) return;

        // Only staff accounts may add images; clearing is always allowed.
        boolean addingImage = notBlank(body.getAvatarUrl()) || notBlank(body.getCoverUrl());
        if (addingImage && !StaffRoles.isStaff((String) account.get("role"))) {
            throw ApiException.forbidden("Access denied");
        }

        if (body.getAvatarUrl() != null) changes.put(AVATAR, media.asset(body.getAvatarUrl()));
        if (body.getCoverUrl() != null) changes.put(COVER, media.asset(body.getCoverUrl()));

        // Remove the storage files that no longer belong to the profile.
        Map<String, Object> previous = images(account);
        Map<String, Object> current = new HashMap<>(previous);
        for (String field : IMAGE_FIELDS) {
            if (changes.has(field)) current.put(field, changes.path(field).asText(null));
        }
        media.deleteReplaced(previous, current, AVATAR, COVER);
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static void put(ObjectNode profile, String field, String value) {
        if (value != null) profile.put(field, value);
    }
}
