package com.movie.features.video.mapper;

import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.Verification;
import com.movie.features.video.dto.response.Capabilities;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.shared.mapper.SqlValueMapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

import java.util.Map;

@Mapper(
        componentModel = "spring",
        uses = SqlValueMapper.class,
        unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface VideoMapper {
    ProviderResponse provider(Map<String, Object> row);

    @Mapping(target = "valid", constant = "true")
    @Mapping(target = "external_video_id", source = "parsed.externalId")
    @Mapping(target = "embed_url", source = "embedUrl")
    @Mapping(target = "source_url", source = "parsed.sourceUrl")
    @Mapping(target = "duration_seconds", source = "check.durationSeconds")
    @Mapping(target = "thumbnail_url", source = "check.thumbnailUrl")
    ValidationResponse validation(Parsed parsed, Verification check, String embedUrl);

    ProviderHealthResponse health(Map<String, Object> row);

    default Capabilities capabilities(Object value) {
        return (Capabilities) value;
    }
}
