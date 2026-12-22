package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

import java.util.UUID;

public interface MovieGroupService {
    PaginationResponse<MovieGroupResponse> search(CatalogFilter filter);

    PaginationResponse<MovieGroupResponse> published(PageCriteria filter);

    MovieGroupResponse get(UUID id);

    MovieGroupResponse create(MovieGroupRequest request);

    MovieGroupResponse update(UUID id, MovieGroupRequest request);

    MovieGroupResponse delete(UUID id);

    MovieGroup association(UUID id, MovieGroup current);
}
