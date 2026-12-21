package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

public interface MovieGroupService {
    PaginationResponse<MovieGroupResponse> search(CatalogFilter filter);

    PaginationResponse<MovieGroupResponse> published(PageCriteria filter);

    MovieGroupResponse get(long movieGroupId);

    MovieGroupResponse create(MovieGroupRequest request);

    MovieGroupResponse update(long movieGroupId, MovieGroupRequest request);

    MovieGroupResponse delete(long movieGroupId);

    MovieGroup association(Long movieGroupId, MovieGroup current);
}
