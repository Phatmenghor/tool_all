package com.movie.features.video.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

@Value
public class UploadRequest {
    @NotBlank
    @Pattern(regexp = "DAILYMOTION|PEERTUBE|RUMBLE")
    String provider;

    @NotBlank
    @Size(max = 120)
    String title;

    Boolean publicAccess;
    Boolean forKids;
    @NotNull MultipartFile file;

    /** Whether the video is public; a missing value means private. */
    public boolean isPublicAccess() {
        return Boolean.TRUE.equals(publicAccess);
    }

    /** Whether the video is made for kids; a missing value means no. */
    public boolean isForKids() {
        return Boolean.TRUE.equals(forKids);
    }
}
