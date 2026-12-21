package com.shadowtools.features.media.service.impl;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.media.component.MediaStorageClient;
import com.shadowtools.features.media.component.MediaPaths;
import com.shadowtools.features.media.component.MediaUrls;
import com.shadowtools.features.media.constants.MediaHttp;
import com.shadowtools.features.media.dto.MediaDtos.MediaResponse;
import com.shadowtools.features.media.service.MediaService;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Validates and forwards image uploads to resource storage. */
@Service
@RequiredArgsConstructor
@Slf4j
public class MediaServiceImpl implements MediaService {
    private static final long BYTES_PER_MB = 1024L * 1024;
    private static final String DEFAULT_NAME = "image";
    private static final int MAX_NAME_LENGTH = 200;

    private final MediaStorageClient storage;
    private final MediaUrls urls;
    private final AppProperties properties;

    @Override
    public MediaResponse upload(MultipartFile file) {
        validate(file);
        byte[] content = read(file);
        String name = safeName(file.getOriginalFilename());
        Map<String, String> links = storage.uploadMulti(name, file.getContentType(), content);
        return toResponse(name, links);
    }

    @Override
    public List<MediaResponse> uploadAll(List<MultipartFile> files) {
        List<MultipartFile> real =
                files == null
                        ? List.of()
                        : files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (real.isEmpty())
            throw BusinessException.badRequest("No files were sent", "FILE_EMPTY", null);
        int max = properties.getMedia().getMaxFiles();
        if (real.size() > max) {
            throw BusinessException.badRequest(
                    "You can upload up to " + max + " images at once", "TOO_MANY_FILES", null);
        }
        return real.stream().map(this::upload).toList();
    }

    @Override
    public void deleteReplaced(String previousStored, String currentStored) {
        if (Objects.equals(previousStored, currentStored)) return;
        urls.imageId(previousStored)
                .ifPresent(
                        id -> {
                            try {
                                storage.delete(id);
                            } catch (RuntimeException e) {
                                // The new image is already saved; an orphan is cheaper than a
                                // failed request.
                                log.warn("Could not delete replaced image {}", id);
                            }
                        });
    }

    private MediaResponse toResponse(String name, Map<String, String> links) {
        String original = links.get(MediaHttp.SIZE_ORIGINAL);
        return new MediaResponse(
                name,
                MediaPaths.stripQuery(original),
                urls.toPublic(original),
                urls.toPublic(links.get(MediaHttp.SIZE_SMALL)),
                urls.toPublic(links.get(MediaHttp.SIZE_MEDIUM)),
                urls.toPublic(original));
    }

    private void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw BusinessException.badRequest("File is empty", "FILE_EMPTY", null);
        }
        long maxMb = properties.getMedia().getMaxFileMb();
        if (file.getSize() > maxMb * BYTES_PER_MB) {
            throw BusinessException.payloadTooLarge(
                    "Image must be " + maxMb + " MB or smaller", "FILE_TOO_LARGE");
        }
        String type = file.getContentType();
        if (type == null || !type.toLowerCase().startsWith("image/")) {
            throw BusinessException.badRequest(
                    "Only image files are allowed", "FILE_NOT_IMAGE", null);
        }
    }

    private static byte[] read(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw BusinessException.badRequest(
                    "The image could not be read", "FILE_UNREADABLE", null);
        }
    }

    private static String safeName(String name) {
        String clean =
                name == null || name.isBlank()
                        ? DEFAULT_NAME
                        : name.replaceAll("[\\\\/\\r\\n]", "_");
        return clean.length() > MAX_NAME_LENGTH
                ? clean.substring(clean.length() - MAX_NAME_LENGTH)
                : clean;
    }
}
