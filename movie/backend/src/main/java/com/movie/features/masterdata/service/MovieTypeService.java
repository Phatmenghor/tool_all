package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.models.MovieType;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

import java.util.UUID;

public interface MovieTypeService {
    PaginationResponse<MovieTypeResponse> search(CatalogFilter filter);

    PaginationResponse<MovieTypeResponse> published(PageCriteria filter);

    MovieTypeResponse get(UUID id);

    MovieTypeResponse create(MovieTypeRequest request);

    MovieTypeResponse update(UUID id, MovieTypeRequest request);

    MovieTypeResponse delete(UUID id);

    MovieType association(UUID id, MovieType current);
}
