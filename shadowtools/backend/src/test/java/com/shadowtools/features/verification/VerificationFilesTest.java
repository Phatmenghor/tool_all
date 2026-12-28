package com.shadowtools.features.verification;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class VerificationFilesTest {

    @Test
    void offUntilADirectoryIsConfigured() {
        var files = new VerificationFiles("");
        assertNull(files.status());
        assertThrows(IllegalArgumentException.class, () -> files.queue(List.of("json-formatter")));
    }

    @Test
    void servesOnlyRecordedScreenshotsAndQueuesValidNames(@TempDir Path dir) throws IOException {
        Files.createDirectories(dir.resolve("previews/phone-en-dark"));
        Files.createDirectories(dir.resolve("control"));
        Files.writeString(dir.resolve("previews/phone-en-dark/a-tool-result.jpg"), "x");
        Files.writeString(dir.resolve("secret.jpg"), "x");
        var files = new VerificationFiles(dir.toString());

        assertNotNull(files.screenshot("backups/ui-evidence/previews/phone-en-dark/a-tool-result.jpg"));
        assertNull(files.screenshot("backups/ui-evidence/previews/phone-en-dark/../../secret.jpg"));
        assertNull(files.screenshot("/etc/passwd"));
        assertEquals(2, files.queue(List.of("a-tool", "b-tool")));
        assertEquals(2, files.queue(List.of("a-tool")));
        assertThrows(IllegalArgumentException.class, () -> files.queue(List.of("../x")));
        assertNull(files.ai());
        files.refreshAi();
        assertEquals(true, Files.exists(dir.resolve("control/ai.refresh")));
        Files.writeString(dir.resolve("control/ai.json"), "{}");
        assertNotNull(files.ai());
        files.pause(true);
        assertEquals(true, Files.exists(dir.resolve("control/sweep.pause")));
        files.pause(false);
        assertEquals(false, Files.exists(dir.resolve("control/sweep.pause")));
    }
}
