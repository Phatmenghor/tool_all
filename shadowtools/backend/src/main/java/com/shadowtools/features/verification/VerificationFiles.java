package com.shadowtools.features.verification;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.regex.Pattern;

/**
 * The verification evidence on disk. Unset directory (the default, and any deployment without the mounts) means the
 * feature is off: every read answers "not found" and writes are refused.
 */
@Component
public class VerificationFiles {

    private static final Pattern SLUG = Pattern.compile("[a-z0-9-]{1,160}");
    private static final Pattern SCREENSHOT =
            Pattern.compile("backups/ui-evidence/previews/([a-z-]{1,40})/([a-z0-9-]{1,160}-(?:initial|result|before)\\.jpg)");

    private final Path root;

    public VerificationFiles(@Value("${app.verification.dir:}") String dir) {
        this.root = dir.isBlank() ? null : Path.of(dir).toAbsolutePath().normalize();
    }

    Path status() {
        return existing("report/status/status.json");
    }

    Path live() {
        return existing("control/live.json");
    }

    Path ai() {
        return existing("control/ai.json");
    }

    Path report() {
        return existing("report/ShadowTools_Full_Project_Verification_Report.xlsx");
    }

    Path screenshot(String recorded) {
        var match = SCREENSHOT.matcher(recorded);
        return match.matches() ? existing("previews/" + match.group(1) + "/" + match.group(2)) : null;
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

    /** Adds tools to the retest queue the browser sweep reads. Returns how many are now queued. */
    synchronized int queue(List<String> slugs) {
        if (slugs.stream().anyMatch(s -> s == null || !SLUG.matcher(s).matches())) {
            throw new IllegalArgumentException("Invalid tool name");
        }
        Path file = control().resolve("queue.txt");
        try {
            var all = new LinkedHashSet<String>(Files.exists(file) ? Files.readAllLines(file) : List.of());
            all.addAll(slugs);
            Path temp = file.resolveSibling("queue.tmp");
            Files.write(temp, all, StandardCharsets.UTF_8);
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            return all.size();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    synchronized void pause(boolean paused) {
        Path file = control().resolve("sweep.pause");
        try {
            if (paused && !Files.exists(file)) Files.createFile(file);
            else if (!paused) Files.deleteIfExists(file);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Asks the collector on the host to read the AI limits again now. */
    synchronized void refreshAi() {
        try {
            Path file = control().resolve("ai.refresh");
            if (!Files.exists(file)) Files.createFile(file);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Path control() {
        Path dir = root == null ? null : root.resolve("control");
        if (dir == null || !Files.isDirectory(dir)) {
            throw new IllegalArgumentException("Verification controls are not available on this server");
        }
        return dir;
    }

    private Path existing(String relative) {
        if (root == null) return null;
        Path path = root.resolve(relative);
        return Files.isRegularFile(path) ? path : null;
    }
}
