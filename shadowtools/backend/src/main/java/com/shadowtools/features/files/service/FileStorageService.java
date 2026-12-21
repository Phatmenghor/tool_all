package com.shadowtools.features.files.service;

import com.shadowtools.features.files.mapper.FileMapper;
import com.shadowtools.features.files.dto.FileDtos.FileResponse;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.files.models.StoredFile;
import com.shadowtools.features.files.repository.StoredFileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

/** Validates, resizes (thumb / medium / large) and stores uploaded images as base64 in the database. */
public interface FileStorageService {

    long MAX_BYTES = 5L * 1024 * 1024;

    int MAX_FILES = 10;

    enum Size { THUMB, MEDIUM, LARGE;
        public static Size parse(String v) {
            if (v == null || v.isBlank()) return LARGE;
            try { return valueOf(v.trim().toUpperCase()); } catch (IllegalArgumentException e) { throw BusinessException.badRequest("size must be thumb, medium or large"); }
        }
    }

    record Image(String contentType, byte[] data) {}

    /** Stores one image and returns its public URLs. */
    FileResponse upload(MultipartFile file);

    /** Stores several images (max {@value #MAX_FILES}) and returns their public URLs. */
    List<FileResponse> uploadAll(List<MultipartFile> files);

    StoredFile store(MultipartFile file);

    List<StoredFile> storeAll(List<MultipartFile> files);

    Image read(UUID id, Size size);
}
