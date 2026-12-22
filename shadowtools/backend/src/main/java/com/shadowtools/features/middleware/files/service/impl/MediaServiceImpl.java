package com.shadowtools.features.middleware.files.service.impl;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.middleware.files.component.MediaStorageClient;
import com.shadowtools.features.middleware.files.component.MediaPaths;
import com.shadowtools.features.middleware.files.component.MediaUrls;
import com.shadowtools.features.middleware.files.constants.MediaHttp;
import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import com.shadowtools.features.middleware.files.service.MediaService;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Validates and forwards image uploads to resource storage. */
@Service
@RequiredArgsConstructor
@Slf4j
public class MediaServiceImpl implements MediaService {

    private final MediaStorageClient storage;
    private final MediaUrls urls;
    private final UserRepository users;
    private final AppProperties properties;

    @Override
    public MediaResponse upload(MultipartFile file, String variants) {
        validate(file);
        String link =
                storage.upload(
                        safeName(file.getOriginalFilename()),
                        file.getContentType(),
                        read(file),
                        variants);
        return new MediaResponse(MediaPaths.stripQuery(link), null);
    }

    @Override
    public MediaResponse uploadMulti(MultipartFile file) {
        validate(file);
        Map<String, String> links =
                storage.uploadMulti(
                        safeName(file.getOriginalFilename()), file.getContentType(), read(file));
        return new MediaResponse(null, links);
    }

    @Override
    public void delete(UUID id) {
        String suffix = "/" + id;
        if (users.existsByAvatarUrlEndingWithOrCoverUrlEndingWith(suffix, suffix)) {
            throw BusinessException.conflict("The image is still in use", "IMAGE_IN_USE");
        }
        storage.delete(id);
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

    private void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw BusinessException.badRequest("File is empty", "FILE_EMPTY", null);
        }
        long maxMb = properties.getMedia().getMaxFileMb();
        if (file.getSize() > maxMb * 1024L * 1024) {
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
                        ? "image"
                        : name.replaceAll("[\\\\/\\r\\n]", "_");
        return clean.length() > 200
                ? clean.substring(clean.length() - 200)
                : clean;
    }
}
