package com.movie.shared.aop;

import com.movie.config.LoggingProperties;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Makes request data safe to log: secrets are masked, long text is cut, uploads are described by
 * name and size only.
 */
@Component
public class LogSanitizer {
    private static final Pattern SECRET_PAIR =
            Pattern.compile(
                    "(?i)(\"?[a-z_]*(?:password|passwd|secret|token|key|authorization|cookie|otp|session)[a-z_]*\"?"
                        + "\\s*[:=]\\s*)(\"[^\"]*\"|[^,;&}\\s]+)");
    private static final Pattern BEARER = Pattern.compile("(?i)(bearer\\s+)[A-Za-z0-9._~+/=-]+");
    private static final String TRUNCATED_SUFFIX = "...(truncated)";

    private final int maxLength;
    private final String mask;

    /** Takes the length limit and mask text from the configuration. */
    public LogSanitizer(LoggingProperties properties) {
        this.maxLength = properties.getMaxBodyLength();
        this.mask = properties.getMask();
    }

    /** Masks secret values in free text or JSON, then truncates. */
    public String clean(String text) {
        if (text == null) return null;
        String masked =
                SECRET_PAIR
                        .matcher(text)
                        .replaceAll(match -> match.group(1) + quoted(match.group(2)));
        masked =
                BEARER.matcher(masked)
                        .replaceAll(
                                match ->
                                        Matcher.quoteReplacement(
                                                match.group(1) + mask));
        return truncate(singleLine(masked));
    }

    /** Cuts text to the configured length. */
    public String truncate(String text) {
        if (text == null || text.length() <= maxLength) return text;
        return text.substring(0, maxLength) + TRUNCATED_SUFFIX;
    }

    /** One loggable description of a controller argument. */
    public String describe(Object argument) {
        if (argument == null) return "null";
        if (argument instanceof MultipartFile file) {
            return "file[name="
                    + clean(file.getOriginalFilename())
                    + ", size="
                    + file.getSize()
                    + "]";
        }
        return clean(String.valueOf(argument));
    }

    /** All arguments, comma separated. */
    public String describe(Object[] arguments) {
        return truncate(
                Arrays.stream(arguments).map(this::describe).collect(Collectors.joining(", ")));
    }

    /** Request path without the query string (the query may carry tokens). */
    public static String pathOnly(String uri) {
        if (uri == null) return "";
        int query = uri.indexOf('?');
        return singleLine(query < 0 ? uri : uri.substring(0, query));
    }

    private static String singleLine(String value) {
        return value.replaceAll("\\p{Cntrl}", "_");
    }

    private String quoted(String value) {
        String replacement = value.startsWith("\"") ? "\"" + mask + "\"" : mask;
        return Matcher.quoteReplacement(replacement);
    }
}
