package com.movie.features.video.mapper;

import com.movie.features.masterdata.models.Movie;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.Verification;
import com.movie.features.video.dto.request.SourceInput;
import com.movie.features.video.dto.request.SourceUpdate;
import com.movie.features.video.dto.response.Capabilities;
import com.movie.features.video.dto.response.PlaybackSource;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.models.VideoProvider;
import com.movie.features.video.models.VideoSource;
import com.movie.shared.mapper.SqlValueMapper;

import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;

import java.util.Map;

@Mapper(
        componentModel = "spring",
        uses = SqlValueMapper.class,
        unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface VideoMapper {
    @BeanMapping(ignoreByDefault = true)
    @Mapping(target = "movie", source = "movie")
    @Mapping(target = "provider", source = "provider")
    @Mapping(target = "externalVideoId", source = "parsed.externalId")
    @Mapping(target = "sourceUrl", source = "parsed.sourceUrl")
    @Mapping(target = "embedUrl", source = "parsed.embedUrl")
    @Mapping(target = "displayName", source = "name")
    @Mapping(target = "priority", source = "priority")
    @Mapping(target = "enabled", source = "input.enabled", defaultValue = "true")
    VideoSource createSource(
            Movie movie,
            VideoProvider provider,
            Parsed parsed,
            SourceInput input,
            String name,
            int priority);

    @BeanMapping(
            ignoreByDefault = true,
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(target = "displayName", source = "display_name")
    @Mapping(target = "priority", source = "priority")
    @Mapping(target = "enabled", source = "enabled")
    void updateSource(SourceUpdate input, @MappingTarget VideoSource source);

    ProviderResponse provider(Map<String, Object> row);

    @Mapping(target = "valid", constant = "true")
    @Mapping(target = "external_video_id", source = "parsed.externalId")
    @Mapping(target = "embed_url", source = "embedUrl")
    @Mapping(target = "source_url", source = "parsed.sourceUrl")
    @Mapping(target = "duration_seconds", source = "check.durationSeconds")
    ValidationResponse validation(Parsed parsed, Verification check, String embedUrl);

    @Mapping(target = "source", source = "source")
    @Mapping(target = "duration_seconds", source = "check.durationSeconds")
    SourceVerificationResponse verification(Verification check, SourceResponse source);

    @Mapping(target = "id", source = "source.sourceId")
    @Mapping(target = "movie_id", source = "source.movie.movieId")
    @Mapping(target = "provider_id", source = "source.provider.providerId")
    @Mapping(target = "provider", source = "source.provider.providerCode")
    @Mapping(target = "display_name", source = "source.displayName")
    @Mapping(target = "source_url", source = "source.sourceUrl")
    @Mapping(target = "embed_url", source = "embedUrl")
    @Mapping(target = "external_video_id", source = "source.externalVideoId")
    @Mapping(target = "duration_seconds", source = "source.durationSeconds")
    @Mapping(target = "last_checked_at", source = "source.lastCheckedAt")
    @Mapping(target = "last_success_at", source = "source.lastSuccessAt")
    @Mapping(target = "image_url", source = "source.imageUrl")
    SourceResponse source(VideoSource source, String embedUrl);

    ProviderHealthResponse health(Map<String, Object> row);

    PlaybackSource playbackSource(Map<String, Object> row);

    default String status(VideoSource.Status status) {
        return status.name();
    }

    default Capabilities capabilities(Object value) {
        return (Capabilities) value;
    }
}
