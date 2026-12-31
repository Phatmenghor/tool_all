package com.shadowtools.features.catalog.masterdata.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.catalog.masterdata.service.FavoriteService;
import com.shadowtools.shared.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** The signed-in user's own data: favorite tools. */
@RestController
@RequestMapping(ApiPaths.ACCOUNT)
@RequiredArgsConstructor
@Validated
public class AccountController {

    private final FavoriteService favoriteService;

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
}
