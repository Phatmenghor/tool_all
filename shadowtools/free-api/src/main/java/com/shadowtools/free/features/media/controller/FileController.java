package com.shadowtools.free.features.media.controller;

import com.shadowtools.free.features.media.dto.response.FileResponse;
import com.shadowtools.free.features.media.service.FileService;
import com.shadowtools.free.shared.component.ListResponder;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Image upload, listing, download and delete inside the caller's own sandbox. */
@RestController
@RequestMapping(ApiPaths.FILES)
@RequiredArgsConstructor
public class FileController {

    /** Fields a file list can be sorted, searched and selected by. */
    private static final Set<String> LIST_FIELDS = Set.of("id", "size", "type", "url");

    private final FileService service;
    private final ListResponder responder;

    @PostMapping(value = "/upload", consumes = "multipart/form-data")
    public ResponseEntity<ApiResponse<FileResponse>> upload(@RequestPart MultipartFile file, HttpServletRequest request) {
        return ApiResponse.ok(service.upload(request, file), 201, "File uploaded successfully");
    }

    @PostMapping(value = "/upload-multiple", consumes = "multipart/form-data")
    public ResponseEntity<ApiResponse<List<FileResponse>>> uploadMultiple(@RequestPart MultipartFile[] files, HttpServletRequest request) {
        return ApiResponse.ok(service.uploadMultiple(request, files), 201, "Files uploaded successfully");
    }

    @GetMapping
    public ResponseEntity<? extends ApiResponse<?>> list(HttpServletRequest request) {
        return responder.respond("Files", service.list(request), LIST_FIELDS, request.getParameterMap(), false);
    }

    @GetMapping("/all")
    public ResponseEntity<? extends ApiResponse<?>> listAll(HttpServletRequest request) {
        return responder.respond("Files", service.list(request), LIST_FIELDS, request.getParameterMap(), true);
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FileResponse>> get(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.get(request, id), 200, "File retrieved successfully");
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<?> download(@PathVariable long id, HttpServletRequest request) {
        return service.download(request, id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable long id, HttpServletRequest request) {
        service.delete(request, id);

        return ApiResponse.ok(null, 200, "File deleted successfully");
    }
}
