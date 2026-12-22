package com.movie.features.middleware.providers.dto;

import com.fasterxml.jackson.databind.JsonNode;

import lombok.Value;

/** Verification result; a null flag means the provider could not confirm the source. */
@Value
public class Verification {
    Boolean verified;
    String message;
    Integer durationSeconds;
    String title;
    String thumbnailUrl;

    /** A result without metadata. */
    public static Verification of(Boolean verified, String message) {
        return new Verification(verified, message, null, null, null);
    }

    public static Verification fromMetadata(
            Boolean verified, String message, JsonNode metadata, String titleField) {
        return fromMetadata(verified, message, metadata, titleField, null);
    }

    public static Verification fromMetadata(
            Boolean verified,
            String message,
            JsonNode metadata,
            String titleField,
            String thumbnailUrl) {
        return new Verification(
                verified,
                message,
                metadata.hasNonNull("duration") ? metadata.get("duration").asInt() : null,
                metadata.hasNonNull(titleField) ? metadata.get(titleField).asText() : null,
                thumbnailUrl == null || thumbnailUrl.isBlank() ? null : thumbnailUrl);
    }
}
