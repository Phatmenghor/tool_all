package com.shadowtools.features.middleware.files.service.impl;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.files.component.MediaOwnership;
import com.shadowtools.features.middleware.files.component.MediaPaths;
import com.shadowtools.features.middleware.files.component.MediaStorageClient;
import com.shadowtools.features.middleware.files.component.MediaUrls;
import com.shadowtools.features.middleware.files.constants.MediaHttp;
import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import com.shadowtools.features.middleware.files.service.MediaService;
import com.shadowtools.security.SecurityUtils;
import java.io.IOException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/** Validates and forwards image uploads to resource storage. */
@Service
@RequiredArgsConstructor
@Slf4j
public class MediaServiceImpl implements MediaService {

    private static final byte[] PNG_SIGNATURE = HexFormat.of().parseHex("89504e470d0a1a0a");
    private static final byte[] JPEG_SIGNATURE = HexFormat.of().parseHex("ffd8ff");
    private static final byte[] RIFF_SIGNATURE = HexFormat.of().parseHex("52494646");
    private static final byte[] WEBP_SIGNATURE = HexFormat.of().parseHex("57454250");

    private final MediaStorageClient storage;
    private final MediaUrls urls;
    private final MediaOwnership ownership;
    private final SecurityUtils security;
    private final AppProperties properties;

    @Override
    public MediaResponse upload(MultipartFile file, String variants) {
        UUID owner = security.currentUserId();
        byte[] content = readChecked(file);
        String link =
                storage.upload(
                        safeName(file.getOriginalFilename()),
                        imageType(file, content),
                        content,
                        variants);
        recordOwner(link, owner);
        return new MediaResponse(MediaPaths.stripQuery(link), null);
    }

    @Override
    public MediaResponse uploadMulti(MultipartFile file) {
        UUID owner = security.currentUserId();
        byte[] content = readChecked(file);
        Map<String, String> links =
                storage.uploadMulti(
                        safeName(file.getOriginalFilename()), imageType(file, content), content);
        recordOwner(links.get(MediaHttp.SIZE_ORIGINAL), owner);
        return new MediaResponse(null, links);
    }

    @Override
    public void delete(UUID id) {
        ownership.deleteUnused(id, security.currentUserId());
    }

    @Override
    public void deleteReplaced(String previousStored, String currentStored) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || !TransactionSynchronizationManager.isSynchronizationActive()) {
            return;
        }
        UUID id = urls.imageId(previousStored).orElse(null);
        if (id == null || urls.imageId(currentStored).filter(id::equals).isPresent()) return;
        security.getCurrentUserOptional().ifPresent(user -> scheduleCleanup(id, user.getId()));
    }

    private void scheduleCleanup(UUID id, UUID owner) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    ownership.deleteUnused(id, owner);
                } catch (BusinessException e) {
                    if (!"IMAGE_NOT_FOUND".equals(e.getErrorCode())
                            && !"IMAGE_IN_USE".equals(e.getErrorCode())) {
                        log.warn("Could not delete replaced image {}", id);
                    }
                } catch (RuntimeException e) {
                    log.warn("Could not delete replaced image {}", id);
                }
            }
        });
    }

    private void recordOwner(String link, UUID owner) {
        UUID id = urls.imageId(link == null ? null : MediaPaths.stripQuery(link))
                .orElseThrow(() -> BusinessException.badGateway(
                        "Image storage returned an invalid response", "MEDIA_STORAGE_ERROR"));
        ownership.record(id, owner);
    }

    private byte[] readChecked(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw BusinessException.badRequest("File is empty", "FILE_EMPTY", null);
        }
        long maxMb = properties.getMedia().getMaxFileMb();
        if (file.getSize() > maxMb * 1024L * 1024) {
            throw BusinessException.payloadTooLarge(
                    "Image must be " + maxMb + " MB or smaller", "FILE_TOO_LARGE");
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw BusinessException.badRequest(
                    "The image could not be read", "FILE_UNREADABLE", null);
        }
    }

    private static String imageType(MultipartFile file, byte[] content) {
        String type = null;
        if (matches(content, 0, PNG_SIGNATURE)) {
            type = "image/png";
        } else if (matches(content, 0, JPEG_SIGNATURE)) {
            type = "image/jpeg";
        } else if (matches(content, 0, RIFF_SIGNATURE) && matches(content, 8, WEBP_SIGNATURE)) {
            type = "image/webp";
        }
        String declared = file.getContentType();
        if (type == null
                || !(type.equalsIgnoreCase(declared)
                        || ("image/jpeg".equals(type) && "image/jpg".equalsIgnoreCase(declared)))) {
            throw BusinessException.badRequest(
                    "Upload a JPEG, PNG or WebP image with a matching media type",
                    "FILE_NOT_IMAGE",
                    null);
        }
        return type;
    }

    private static boolean matches(byte[] content, int offset, byte[] signature) {
        int end = offset + signature.length;
        return content.length >= end
                && Arrays.equals(content, offset, end, signature, 0, signature.length);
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
