package com.movie.features.masterdata.mapper;

import com.movie.features.masterdata.dto.request.CatalogRequest;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.models.MovieType;

import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface CatalogMapper {
    @Mapping(target = "id", source = "value.id")
    @Mapping(target = "thumbnail_url", source = "value.thumbnailUrl")
    @Mapping(target = "video_url", source = "value.videoUrl")
    @Mapping(target = "embed_url", source = "embedUrl")
    @Mapping(target = "external_video_id", source = "value.externalVideoId")
    @Mapping(target = "duration_seconds", source = "value.durationSeconds")
    @Mapping(target = "category_id", source = "value.category.id")
    @Mapping(target = "category", source = "value.category.name")
    @Mapping(target = "category_km", source = "value.category.nameKm")
    @Mapping(target = "movie_type_id", source = "value.movieType.id")
    @Mapping(target = "movie_type", source = "value.movieType.name")
    @Mapping(target = "movie_type_km", source = "value.movieType.nameKm")
    @Mapping(target = "group_id", source = "value.group.id")
    @Mapping(target = "group", source = "value.group.name")
    @Mapping(target = "group_km", source = "value.group.nameKm")
    MovieResponse movie(Movie value, String embedUrl);

    default MovieResponse movie(Movie value) {
        return movie(value, value == null ? null : value.getEmbedUrl());
    }

    @Mapping(target = "name_km", source = "nameKm")
    @Mapping(target = "sort_order", source = "sortOrder")
    @Mapping(target = "created_at", source = "createdAt")
    @Mapping(target = "updated_at", source = "updatedAt")
    @Mapping(target = "image_url", source = "imageUrl")
    CategoryResponse category(Category value);

    @Mapping(target = "name_km", source = "nameKm")
    @Mapping(target = "sort_order", source = "sortOrder")
    @Mapping(target = "created_at", source = "createdAt")
    @Mapping(target = "updated_at", source = "updatedAt")
    MovieTypeResponse movieType(MovieType value);

    @Mapping(target = "name_km", source = "nameKm")
    @Mapping(target = "sort_order", source = "sortOrder")
    @Mapping(target = "created_at", source = "createdAt")
    @Mapping(target = "updated_at", source = "updatedAt")
    MovieGroupResponse group(MovieGroup value);

    @BeanMapping(ignoreByDefault = true)
    @Mapping(target = "name", source = "name")
    @Mapping(target = "nameKm", source = "name_km")
    @Mapping(target = "description", source = "description")
    @Mapping(
            target = "sortOrder",
            source = "sort_order",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(
            target = "status",
            source = "status",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateCategory(CatalogRequest request, @MappingTarget Category entry);

    @BeanMapping(ignoreByDefault = true)
    @Mapping(target = "name", source = "name")
    @Mapping(target = "nameKm", source = "name_km")
    @Mapping(target = "description", source = "description")
    @Mapping(
            target = "sortOrder",
            source = "sort_order",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(
            target = "status",
            source = "status",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateMovieType(CatalogRequest request, @MappingTarget MovieType entry);

    @BeanMapping(ignoreByDefault = true)
    @Mapping(target = "name", source = "name")
    @Mapping(target = "nameKm", source = "name_km")
    @Mapping(target = "description", source = "description")
    @Mapping(
            target = "sortOrder",
            source = "sort_order",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(
            target = "status",
            source = "status",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateGroup(CatalogRequest request, @MappingTarget MovieGroup entry);

    @BeanMapping(ignoreByDefault = true)
    @Mapping(target = "title", source = "title")
    @Mapping(target = "rating", source = "request.rating")
    @Mapping(target = "category", source = "category")
    @Mapping(target = "movieType", source = "movieType")
    @Mapping(target = "group", source = "group")
    void updateMovie(
            MovieRequest request,
            String title,
            Category category,
            MovieType movieType,
            MovieGroup group,
            @MappingTarget Movie movie);
}
