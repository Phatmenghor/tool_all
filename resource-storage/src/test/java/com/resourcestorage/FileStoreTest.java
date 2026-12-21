package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.resourcestorage.config.FileProperties;
import com.resourcestorage.features.storage.component.FileStore;
import com.resourcestorage.shared.enums.StorageMode;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.util.stream.Stream;

class FileStoreTest {
    @TempDir Path root;
    @TempDir Path outside;

    private FileStore store;

    @BeforeEach
    void setUp() {
        store =
                new FileStore(
                        new FileProperties(
                                "movie", null, StorageMode.FILESYSTEM, root, 10, 1_000_000));
    }

    @Test
    void writesAndReadsBackNestedFiles() throws IOException {
        store.write("movie/2026-12/abc/md.jpg", new byte[] {1, 2, 3});

        assertArrayEquals(new byte[] {1, 2, 3}, store.read("movie/2026-12/abc/md.jpg"));
    }

    @Test
    void overwritesAnExistingFile() throws IOException {
        store.write("movie/a.jpg", new byte[] {1});
        store.write("movie/a.jpg", new byte[] {9, 9});

        assertArrayEquals(new byte[] {9, 9}, store.read("movie/a.jpg"));
    }

    @Test
    void leavesNoTemporaryFilesBehind() throws IOException {
        store.write("movie/a.jpg", new byte[] {1});

        try (Stream<Path> files = Files.walk(root)) {
            assertFalse(files.anyMatch(path -> path.getFileName().toString().endsWith(".part")));
        }
    }

    @Test
    void readingAMissingFileIsNoSuchFile() {
        assertThrows(NoSuchFileException.class, () -> store.read("movie/missing.jpg"));
    }

    @Test
    void removesFilesAndIgnoresMissingOnes() throws IOException {
        store.write("movie/a.jpg", new byte[] {1});

        store.remove("movie/a.jpg");
        store.remove("movie/a.jpg");

        assertFalse(Files.exists(root.resolve("movie/a.jpg")));
    }

    @Test
    void rejectsPathsThatEscapeTheRoot() {
        assertThrows(IOException.class, () -> store.read("../secret"));
        assertThrows(IOException.class, () -> store.write("movie/../../secret", new byte[] {1}));
        assertThrows(IOException.class, () -> store.remove("../secret"));
    }

    @Test
    void rejectsTheRootItself() {
        assertThrows(IOException.class, () -> store.read(""));
        assertThrows(IOException.class, () -> store.remove("."));
    }

    @Test
    void doesNotFollowSymbolicLinksOutOfTheRoot() throws IOException {
        Files.write(outside.resolve("secret.jpg"), new byte[] {7});
        Files.createSymbolicLink(root.resolve("link"), outside);

        assertThrows(IOException.class, () -> store.read("link/secret.jpg"));
        assertThrows(IOException.class, () -> store.write("link/new.jpg", new byte[] {1}));
        assertFalse(Files.exists(outside.resolve("new.jpg")));
        assertTrue(Files.exists(outside.resolve("secret.jpg")));
    }
}
