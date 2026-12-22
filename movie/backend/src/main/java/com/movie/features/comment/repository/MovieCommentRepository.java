package com.movie.features.comment.repository;

import com.movie.features.comment.models.MovieComment;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Optional;
import java.util.UUID;

public interface MovieCommentRepository
        extends JpaRepository<MovieComment, UUID>, JpaSpecificationExecutor<MovieComment> {
    @Override
    @EntityGraph(attributePaths = {"movie", "user"})
    Page<MovieComment> findAll(Specification<MovieComment> specification, Pageable page);

    @EntityGraph(attributePaths = {"movie", "user"})
    Optional<MovieComment> findByIdAndIsDeletedFalse(UUID id);
}
