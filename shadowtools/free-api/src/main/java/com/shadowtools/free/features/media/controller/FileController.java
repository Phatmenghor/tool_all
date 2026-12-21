package com.shadowtools.free.features.media.controller;

import com.shadowtools.free.features.media.service.impl.MediaService;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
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

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class FileController {
    private final MediaService service;

    @PostMapping(value = "/files/upload", consumes = "multipart/form-data")
    public ResponseEntity<?> upload(@RequestPart MultipartFile file, HttpServletRequest r)
            throws IOException {
        return service.upload(file, r);
    }

    @PostMapping(value = "/files/upload-multiple", consumes = "multipart/form-data")
    public ResponseEntity<?> multiple(@RequestPart MultipartFile[] files, HttpServletRequest r)
            throws IOException {
        return service.multiple(files, r);
    }

    @GetMapping({"/files", "/files/all", "/files/{id}"})
    public ResponseEntity<?> files(@PathVariable(required = false) Long id, HttpServletRequest r) {
        return service.files(id, r);
    }

    @GetMapping("/files/{id}/download")
    public ResponseEntity<?> download(@PathVariable long id, HttpServletRequest r) {
        return service.download(id, r);
    }

    @DeleteMapping("/files/{id}")
    public ResponseEntity<?> delete(@PathVariable long id, HttpServletRequest r) {
        return service.delete(id, r);
    }
}
