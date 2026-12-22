package com.shadowtools.features.middleware.files.service;

import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import org.springframework.web.multipart.MultipartFile;

import java.util.UUID;

/** Validates images and stores them in Resource Storage. */
public interface MediaService {

    /** Uploads one image in one size set and returns its relative link. */
    MediaResponse upload(MultipartFile file, String variants);

    /** Uploads one image in all three sizes and returns the relative links. */
    MediaResponse uploadMulti(MultipartFile file);

    /** Deletes an image that no account uses any more. */
    void delete(UUID id);

    /** Best-effort removal of an image that was replaced; never throws. */
    void deleteReplaced(String previousStored, String currentStored);
}
