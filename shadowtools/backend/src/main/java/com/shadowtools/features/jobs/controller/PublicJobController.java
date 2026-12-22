package com.shadowtools.features.jobs.controller;

import com.shadowtools.features.jobs.dto.response.JobResponse;
import com.shadowtools.features.jobs.dto.request.JobSubmitRequest;
import com.shadowtools.features.jobs.dto.filter.JobTokenQuery;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Anonymous-friendly processing endpoints. Results are protected by an unguessable per-job token.
 */
@RestController
@RequestMapping("/api/v1/public/jobs")
@RequiredArgsConstructor
@Validated
public class PublicJobController {

    private final JobService jobService;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<JobResponse>> submit(
            @Valid @ModelAttribute JobSubmitRequest body, HttpServletRequest request) {
        JobResponse job =
                jobService.submit(
                        body.getTool(),
                        body.filesOrEmpty(),
                        body.getOptions(),
                        body.getExtraName(),
                        body.getExtra(),
                        ClientIpUtils.getClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Processing completed", job));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<JobResponse>> status(
            @PathVariable UUID id, @Valid @ModelAttribute JobTokenQuery query) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Job retrieved successfully", jobService.status(id, query.getToken())));
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> download(
            @PathVariable UUID id, @Valid @ModelAttribute JobTokenQuery query) {
        JobService.Download d = jobService.download(id, query.getToken());
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(d.getContentType()))
                .contentLength(d.getSize())
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        (isPlainAscii(d.getFilename())
                                        ? ContentDisposition.attachment().filename(d.getFilename())
                                        : ContentDisposition.attachment()
                                                .filename(d.getFilename(), StandardCharsets.UTF_8))
                                .build()
                                .toString())
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore())
                .body(d.getResource());
    }

    /** Printable ASCII without quote or backslash: safe to send as a plain filename= parameter. */
    private static boolean isPlainAscii(String name) {
        return name.chars().allMatch(c -> c > 31 && c < 127 && c != '"' && c != '\\');
    }
}
