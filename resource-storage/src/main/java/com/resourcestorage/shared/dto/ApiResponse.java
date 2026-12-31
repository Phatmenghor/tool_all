package com.resourcestorage.shared.dto;

import com.resourcestorage.shared.constant.Formats;

import com.fasterxml.jackson.annotation.JsonFormat;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * Standard API response envelope used by all endpoints.
 *
 * <p>Success shape: { "success": true, "message": "...", "data": {...}, "timestamp": "..." }
 * Failure shape: { "success": false, "message": "...", "data": {...}, "timestamp": "..." }
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApiResponse<T> {

    private boolean success;
    private String message;
    private T data;

    private static final ZoneId ZONE = ZoneId.of(Formats.TIME_ZONE);

    @Builder.Default
    @JsonFormat(
            shape = JsonFormat.Shape.STRING,
            pattern = Formats.TIMESTAMP_PATTERN,
            timezone = Formats.TIME_ZONE)
    private ZonedDateTime timestamp = ZonedDateTime.now(ZONE);

    public static <T> ApiResponse<T> success(String message, T data) {
        return of(true, message, data);
    }

    public static <T> ApiResponse<T> failure(String message, T details) {
        return of(false, message, details);
    }

    private static <T> ApiResponse<T> of(boolean success, String message, T data) {
        return new ApiResponse<>(success, message, data, ZonedDateTime.now(ZONE));
    }
}
