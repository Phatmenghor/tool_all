package com.movie.features.video.dto.request;

import static com.movie.shared.constant.VideoConstants.MAX_ORIGINS;
import static com.movie.shared.constant.VideoConstants.MAX_PRIORITY;
import static com.movie.shared.constant.VideoConstants.MAX_PROVIDER_NAME;
import static com.movie.shared.constant.VideoConstants.MIN_PRIORITY;

import com.movie.shared.enums.EntityStatus;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Value;

import java.util.List;

@Value
public class ProviderUpdate {
    EntityStatus status;

    @Min(MIN_PRIORITY)
    @Max(MAX_PRIORITY)
    Integer priority;

    @Size(max = MAX_PROVIDER_NAME)
    String display_name;

    Boolean manual_upload_enabled;

    @Size(max = MAX_ORIGINS)
    List<@NotBlank @Size(max = 300) String> allowed_origins;
}
