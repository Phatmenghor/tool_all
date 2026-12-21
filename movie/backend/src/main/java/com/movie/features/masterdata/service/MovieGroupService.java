package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.repository.MovieGroupRepository;
import com.movie.shared.mapper.PaginationMapper;

import org.springframework.stereotype.Service;

/** MovieGroups: the shared catalog behaviour with no extra fields. */
@Service
public class MovieGroupService
        extends NamedCatalogService<MovieGroup, MovieGroupRequest, MovieGroupResponse> {

    /** Wires the repository, mapper and pagination. */
    public MovieGroupService(
            MovieGroupRepository repository, CatalogMapper mapper, PaginationMapper pagination) {
        super(repository, pagination, mapper, value -> mapper.group(value), MovieGroup::new);
    }
}
