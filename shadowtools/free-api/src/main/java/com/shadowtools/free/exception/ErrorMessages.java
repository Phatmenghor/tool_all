package com.shadowtools.free.exception;

import java.util.Locale;
import java.util.Map;

/** The sentence shown to a person for an error code; codes without their own sentence are spelled out. */
public final class ErrorMessages {

    private static final Map<String, String> SENTENCES = Map.ofEntries(
            Map.entry("API_KEY_REQUIRED", "API key is required for this operation"),
            Map.entry("API_KEY_EXPIRED", "Your API key has expired"),
            Map.entry("INVALID_API_KEY", "The API key is not valid"),
            Map.entry("API_KEY_INACTIVE", "This API key is disabled or revoked"),
            Map.entry("RATE_LIMIT_EXCEEDED", "Too many requests, please slow down and try again shortly"),
            Map.entry("RECORD_LIMIT", "Your sandbox is full: delete records or reset your data"),
            Map.entry("STORAGE_LIMIT", "Your upload storage is full"),
            Map.entry("KEY_LIMIT", "You have reached the limit of API keys"),
            Map.entry("NOT_FOUND", "The record was not found"),
            Map.entry("MAINTENANCE", "The service is in maintenance, please try again later"),
            Map.entry("FILE_TOO_LARGE", "The file is larger than 5 MB"),
            Map.entry("UNSUPPORTED_IMAGE", "Only PNG and JPEG images are supported"),
            Map.entry("INTERNAL_ERROR", "Something went wrong on our side"));

    private ErrorMessages() {}

    public static String of(String code) {
        String sentence = SENTENCES.get(code);

        return sentence != null ? sentence : code.replace('_', ' ').toLowerCase(Locale.ROOT);
    }
}
