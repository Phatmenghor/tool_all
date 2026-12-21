package com.movie.features.masterdata.repository;

import com.movie.features.masterdata.models.MovieType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Optional;
import java.util.UUID;

/** Persistence for {@link MovieType}. */
public interface MovieTypeRepository
        extends JpaRepository<MovieType, UUID>, JpaSpecificationExecutor<MovieType> {
    Optional<MovieType> findByMovieTypeIdAndIsDeletedFalse(long movieTypeId);
}
