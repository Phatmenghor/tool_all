package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.masterdata.repository.MovieTypeRepository;
import com.movie.shared.mapper.PaginationMapper;

import org.springframework.stereotype.Service;

/** MovieTypes: the shared catalog behaviour with no extra fields. */
@Service
public class MovieTypeService
        extends NamedCatalogService<MovieType, MovieTypeRequest, MovieTypeResponse> {

    /** Wires the repository, mapper and pagination. */
    public MovieTypeService(
            MovieTypeRepository repository, CatalogMapper mapper, PaginationMapper pagination) {
        super(repository, pagination, mapper, value -> mapper.movieType(value), MovieType::new);
    }
}
