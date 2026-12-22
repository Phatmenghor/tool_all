package com.shadowtools.features.middleware.files.service;

import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

/** Validates images and stores them in Resource Storage. */
public interface MediaService {

    /** Uploads one image in all sizes and returns its public URLs. */
    MediaResponse upload(MultipartFile file);

    /** Uploads several images (bounded by {@code app.media.max-files}). */
    List<MediaResponse> uploadAll(List<MultipartFile> files);

    /** Best-effort removal of an image that was replaced; never throws. */
    void deleteReplaced(String previousStored, String currentStored);
}
