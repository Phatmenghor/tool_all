package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.models.MovieType;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

public interface MovieTypeService {
    PaginationResponse<MovieTypeResponse> search(CatalogFilter filter);

    PaginationResponse<MovieTypeResponse> published(PageCriteria filter);

    MovieTypeResponse get(long movieTypeId);

    MovieTypeResponse create(MovieTypeRequest request);

    MovieTypeResponse update(long movieTypeId, MovieTypeRequest request);

    MovieTypeResponse delete(long movieTypeId);

    MovieType association(Long movieTypeId, MovieType current);
}
