package com.shadowtools.features.verification;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Files shared with the tool test scripts on the host. Unset directory (the default, and any deployment without the
 * mounts) means they are off: there is no evidence to read and queueing is refused.
 */
@Component
public class VerificationFiles {

    private static final Pattern SLUG = Pattern.compile("[a-z0-9-]{1,160}");
    private final Path root;

    public VerificationFiles(@Value("${app.verification.dir:}") String dir) {
        this.root = dir.isBlank() ? null : Path.of(dir).toAbsolutePath().normalize();
    }

    /** Automated test evidence written by scripts/report/export-test-evidence.mjs, or null. */
    public Path testEvidence() {
        return existing("control/test-evidence.json");
    }

    /** Appends tools to the queue scripts/report/run-tool-tests.mjs consumes. */
    public synchronized void queueTests(List<String> slugs) {
        if (slugs.stream().anyMatch(s -> s == null || !SLUG.matcher(s).matches())) {
            throw new IllegalArgumentException("Invalid tool name");
        }
        Path file = control().resolve("test-queue.jsonl");
        try {
            Files.write(file, slugs.stream().map(s -> "{\"slug\":\"" + s + "\"}").toList(),
                    StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Path control() {
        Path dir = root == null ? null : root.resolve("control");
        if (dir == null || !Files.isDirectory(dir)) {
            throw new IllegalArgumentException("Test controls are not available on this server");
        }
        return dir;
    }

    private Path existing(String relative) {
        if (root == null) return null;
        Path path = root.resolve(relative);
        return Files.isRegularFile(path) ? path : null;
    }
}
