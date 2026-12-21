package com.shadowtools.features.files.repository;

import com.shadowtools.features.files.models.StoredFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface StoredFileRepository extends JpaRepository<StoredFile, UUID> {

    @Query("select f.contentType from StoredFile f where f.id = :id and f.isDeleted = false")
    Optional<String> findContentType(UUID id);

    @Query("select f.thumbBase64 from StoredFile f where f.id = :id and f.isDeleted = false")
    Optional<String> findThumb(UUID id);

    @Query("select f.mediumBase64 from StoredFile f where f.id = :id and f.isDeleted = false")
    Optional<String> findMedium(UUID id);

    @Query("select f.largeBase64 from StoredFile f where f.id = :id and f.isDeleted = false")
    Optional<String> findLarge(UUID id);
}
