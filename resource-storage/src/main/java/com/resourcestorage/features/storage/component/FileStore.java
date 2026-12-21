package com.resourcestorage.features.storage.component;

import com.resourcestorage.config.FileProperties;

import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/** Reads and writes image files under the media root; rejects paths that escape it. */
@Component
public class FileStore {
    private final Path root;

    public FileStore(FileProperties config) {
        this.root = config.getRoot().toAbsolutePath().normalize();
    }

    public byte[] read(String key) throws IOException {
        Path path = resolve(key);
        if (!Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS))
            throw new NoSuchFileException(key);
        return Files.readAllBytes(path);
    }

    /** Writes through a temp file and an atomic move, so readers never see a partial image. */
    public void write(String key, byte[] data) throws IOException {
        Path path = resolve(key);
        Files.createDirectories(path.getParent());
        Path temp = Files.createTempFile(path.getParent(), ".upload-", ".part");
        try {
            Files.write(temp, data);
            Files.move(temp, path, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    public void remove(String key) throws IOException {
        Files.deleteIfExists(resolve(key));
    }

    /** Resolves {@code key} under the root, refusing traversal and symbolic links. */
    private Path resolve(String key) throws IOException {
        Path path = root.resolve(key).normalize();
        if (path.equals(root) || !path.startsWith(root))
            throw new IOException("Invalid media path");
        Path current = root;
        for (Path part : root.relativize(path)) {
            current = current.resolve(part);
            if (Files.isSymbolicLink(current)) throw new IOException("Invalid media path");
        }
        return path;
    }
}
