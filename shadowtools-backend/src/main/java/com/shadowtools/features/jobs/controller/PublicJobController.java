package com.shadowtools.features.jobs.controller;

import com.shadowtools.features.jobs.dto.JobDtos.JobResponse;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

/** Anonymous-friendly processing endpoints. Results are protected by an unguessable per-job token. */
@RestController
@RequestMapping("/api/v1/public/jobs")
@RequiredArgsConstructor
@Validated
public class PublicJobController {

    private final JobService jobService;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<JobResponse>> submit(
            @RequestParam("tool") @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String tool,
            @RequestParam(value = "options", required = false) @Size(max = 2_100_000) String options,
            @RequestPart(value = "files", required = false) List<MultipartFile> files,
            @RequestParam(value = "extraName", required = false) @Size(max = 60) String extraName,
            @RequestPart(value = "extra", required = false) MultipartFile extra,
            HttpServletRequest request) {
        JobResponse job = jobService.submit(tool, files == null ? List.of() : files, options, extraName, extra, ClientIpUtils.getClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Processing completed", job));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<JobResponse>> status(@PathVariable UUID id, @RequestParam @NotBlank @Size(max = 128) String token) {
        return ResponseEntity.ok(ApiResponse.success("Job retrieved successfully", jobService.status(id, token)));
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<org.springframework.core.io.Resource> download(@PathVariable UUID id, @RequestParam @NotBlank @Size(max = 128) String token) {
        JobService.Download d = jobService.download(id, token);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(d.contentType()))
                .contentLength(d.size())
                .header(HttpHeaders.CONTENT_DISPOSITION, (isPlainAscii(d.filename())
                        ? ContentDisposition.attachment().filename(d.filename()) : ContentDisposition.attachment().filename(d.filename(), StandardCharsets.UTF_8)).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore())
                .body(d.resource());
    }

    /** Printable ASCII without quote or backslash: safe to send as a plain filename= parameter. */
    private static boolean isPlainAscii(String name) {
        return name.chars().allMatch(c -> c > 31 && c < 127 && c != '"' && c != '\\');
    }
}
