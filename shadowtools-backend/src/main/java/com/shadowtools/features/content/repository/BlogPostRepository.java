package com.shadowtools.features.content.repository;

import com.shadowtools.features.content.models.BlogPost;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface BlogPostRepository extends JpaRepository<BlogPost, UUID> {
    Optional<BlogPost> findBySlugAndIsDeletedFalseAndStatus(String slug, String status);
    Optional<BlogPost> findByIdAndIsDeletedFalse(UUID id);
    boolean existsBySlug(String slug);
    Page<BlogPost> findByIsDeletedFalseAndStatus(String status, Pageable pageable);
    Page<BlogPost> findByIsDeletedFalse(Pageable pageable);
}
