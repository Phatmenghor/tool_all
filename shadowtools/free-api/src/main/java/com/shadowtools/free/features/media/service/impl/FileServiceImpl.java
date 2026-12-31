package com.shadowtools.free.features.media.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.media.component.ImageNormalizer;
import com.shadowtools.free.features.media.component.ResourceStorageClient;
import com.shadowtools.free.features.media.dto.response.FileResponse;
import com.shadowtools.free.features.media.mapper.FileMapper;
import com.shadowtools.free.features.media.models.Upload;
import com.shadowtools.free.features.media.repository.UploadRepository;
import com.shadowtools.free.features.media.service.FileService;
import com.shadowtools.free.features.sandbox.component.SandboxGate;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.constant.LimitConstants;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/** Upload, list, download and delete of a key holder's images. */
@Service
@Transactional
@RequiredArgsConstructor
public class FileServiceImpl implements FileService {

    private final UploadRepository uploads;
    private final ResourceRepository sandbox;
    private final SandboxGate gate;
    private final ImageNormalizer normalizer;
    private final ResourceStorageClient storage;
    private final FileMapper mapper;

    @Override
    public FileResponse upload(HttpServletRequest request, MultipartFile file) {
        return store(gate.open(request, false), file);
    }

    @Override
    public List<FileResponse> uploadMultiple(HttpServletRequest request, MultipartFile[] files) {
        long box = gate.open(request, false);
        require(files.length > 0 && files.length <= 10, 400, "FILE_COUNT");

        List<FileResponse> stored = new ArrayList<>();
        for (MultipartFile file : files) {
            stored.add(store(box, file));
        }

        return stored;
    }

    @Override
    @Transactional(readOnly = true)
    public List<FileResponse> list(HttpServletRequest request) {
        return uploads.findByBoxIdOrderById(gate.open(request, false)).stream().map(mapper::toResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public FileResponse get(HttpServletRequest request, long id) {
        return mapper.toResponse(owned(gate.open(request, false), id));
    }

    @Override
    @Transactional(readOnly = true)
    public ResponseEntity<?> download(HttpServletRequest request, long id) {
        Upload upload = owned(gate.open(request, false), id);

        // New files redirect to Resource Storage; old rows are served from the database
        if (upload.getMediaUrl() != null) {
            return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(storage.publicUrl(upload.getMediaUrl(), "o"))).build();
        }

        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(upload.getContent());
    }

    @Override
    public void delete(HttpServletRequest request, long id) {
        long box = gate.open(request, false);
        Upload upload = owned(box, id);

        // Remove the row, then the stored file (a storage failure rolls the row back)
        uploads.deleteFile(box, id);
        if (upload.getMediaUrl() != null) {
            storage.delete(upload.getMediaUrl());
        }
    }

    private Upload owned(long box, long id) {
        return uploads.findByBoxIdAndId(box, id).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
    }

    /** Validates, stores in Resource Storage and records one image. */
    private FileResponse store(long box, MultipartFile file) {
        byte[] bytes = normalizer.toPng(file);
        require(uploads.totalBytes(box) + bytes.length <= LimitConstants.MAX_STORAGE_BYTES, 429, "STORAGE_LIMIT");

        long id = sandbox.next(box);
        String url = storage.upload(bytes, id + ".png");

        Upload upload = new Upload();
        upload.setBoxId(box);
        upload.setId(id);
        upload.setContentType(MediaType.IMAGE_PNG_VALUE);
        upload.setSizeBytes(bytes.length);
        upload.setMediaUrl(url);
        try {
            uploads.saveAndFlush(upload);
        } catch (RuntimeException e) {
            // Do not leave an orphan file behind
            storage.deleteQuietly(url);
            throw e;
        }

        return mapper.toResponse(upload);
    }
}
