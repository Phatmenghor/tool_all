package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.service.FavoriteService;
import com.shadowtools.features.jobs.dto.filter.JobFilterRequest;
import com.shadowtools.features.jobs.dto.response.JobResponse;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** The signed-in user's own data: favorite tools and processing history. */
@RestController
@RequestMapping("/api/v1/account")
@RequiredArgsConstructor
@Validated
public class AccountController {

    private final FavoriteService favoriteService;
    private final JobService jobService;

    @GetMapping("/favorites")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> favorites() {
        return ResponseEntity.ok(
                ApiResponse.success("Favorites retrieved successfully", favoriteService.list()));
    }

    @PutMapping("/favorites/{toolId}")
    public ResponseEntity<ApiResponse<ToolSummary>> addFavorite(@PathVariable UUID toolId) {
        return ResponseEntity.ok(
                ApiResponse.success("Added to favorites", favoriteService.add(toolId)));
    }

    @DeleteMapping("/favorites/{toolId}")
    public ResponseEntity<ApiResponse<Void>> removeFavorite(@PathVariable UUID toolId) {
        favoriteService.remove(toolId);
        return ResponseEntity.ok(ApiResponse.success("Removed from favorites"));
    }

    /**
     * Processing history (metadata only: result files are deleted after a short retention window).
     */
    @PostMapping("/jobs/all")
    public ResponseEntity<ApiResponse<PaginationResponse<JobResponse>>> jobs(
            @Valid @RequestBody JobFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Processing history retrieved successfully", jobService.myJobs(filter)));
    }
}
