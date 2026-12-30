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
        assertNull(files.testEvidence());
        assertThrows(IllegalArgumentException.class, () -> files.queueTests(List.of("json-formatter")));
    }

    @Test
    void readsEvidenceAndQueuesOnlyValidNames(@TempDir Path dir) throws IOException {
        Files.createDirectories(dir.resolve("control"));
        var files = new VerificationFiles(dir.toString());

        assertNull(files.testEvidence());
        Files.writeString(dir.resolve("control/test-evidence.json"), "{}");
        assertNotNull(files.testEvidence());
        files.queueTests(List.of("a-tool", "b-tool"));
        assertEquals(2, Files.readAllLines(dir.resolve("control/test-queue.jsonl")).size());
        assertThrows(IllegalArgumentException.class, () -> files.queueTests(List.of("../x")));
    }
}
