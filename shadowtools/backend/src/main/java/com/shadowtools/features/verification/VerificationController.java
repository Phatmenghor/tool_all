package com.shadowtools.features.verification;

import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Tool verification progress for administrators. Everything under /api/v1/admin/** requires the admin authority. */
@RestController
@RequiredArgsConstructor
@Validated
public class VerificationController {

    private final VerificationFiles files;
    private final VerificationPage pages;

    public record QueueRequest(@NotNull @Size(min = 1, max = 7000) List<String> slugs) {}

    public record PauseRequest(boolean paused) {}

    @GetMapping("/api/v1/admin/verification/status")
    public ResponseEntity<com.fasterxml.jackson.databind.JsonNode> status(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String stage,
            @RequestParam(required = false) String who,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String slugs,
            @RequestParam(defaultValue = "false") boolean slugsOnly) {
        var path = files.status();
        if (path == null) return ResponseEntity.notFound().build();
        var query = new VerificationPage.Query(page, size, category, stage, who, search, slugs, slugsOnly);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(pages.read(path, query));
    }

    /** What the browser workers are doing right now, as written by their supervisor. */
    @GetMapping("/api/v1/admin/verification/live")
    public ResponseEntity<Resource> live() {
        return file(files.live(), MediaType.APPLICATION_JSON, null);
    }

    /** Account and limits of each AI, as written on the host by scripts/report/ai-status.mjs. */
    @GetMapping("/api/v1/admin/verification/ai")
    public ResponseEntity<Resource> ai() {
        return file(files.ai(), MediaType.APPLICATION_JSON, null);
    }

    @PostMapping("/api/v1/admin/verification/ai/refresh")
    public ResponseEntity<ApiResponse<Boolean>> refreshAi() {
        files.refreshAi();
        return ResponseEntity.ok(ApiResponse.success("Refresh requested", true));
    }

    @GetMapping("/api/v1/admin/verification/screenshot")
    public ResponseEntity<Resource> screenshot(@RequestParam String path) {
        return file(files.screenshot(path), MediaType.IMAGE_JPEG, null);
    }

    @GetMapping("/api/v1/admin/verification/report")
    public ResponseEntity<Resource> report() {
        return file(
                files.report(),
                MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                "ShadowTools_Full_Project_Verification_Report.xlsx");
    }

    @PostMapping("/api/v1/admin/verification/queue")
    public ResponseEntity<ApiResponse<Integer>> queue(@Valid @RequestBody QueueRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Queued for retesting", files.queue(request.slugs())));
    }

    @PostMapping("/api/v1/admin/verification/pause")
    public ResponseEntity<ApiResponse<Boolean>> pause(@RequestBody PauseRequest request) {
        files.pause(request.paused());
        return ResponseEntity.ok(ApiResponse.success("Saved", request.paused()));
    }

    private static ResponseEntity<Resource> file(java.nio.file.Path path, MediaType type, String downloadName) {
        if (path == null) return ResponseEntity.notFound().build();
        var response = ResponseEntity.ok().contentType(type).cacheControl(CacheControl.noStore());
        if (downloadName != null) {
            response.header(HttpHeaders.CONTENT_DISPOSITION,
                    ContentDisposition.attachment().filename(downloadName).build().toString());
        }
        return response.body(new FileSystemResource(path));
    }
}
