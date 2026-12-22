package com.shadowtools.free.features.media.repository;

import com.shadowtools.free.features.media.models.Upload;
import com.shadowtools.free.features.media.models.UploadId;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Database access for uploaded images. */
public interface UploadRepository extends JpaRepository<Upload, UploadId> {

    List<Upload> findByBoxIdOrderById(long boxId);

    Optional<Upload> findByBoxIdAndId(long boxId, long id);

    /** Total bytes the sandbox has stored. */
    @Query("select coalesce(sum(u.sizeBytes), 0) from Upload u where u.boxId = :box")
    long totalBytes(@Param("box") long box);

    /** Deletes one file; returns how many rows went (0 when it did not exist). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Upload u where u.boxId = :box and u.id = :id")
    int deleteFile(@Param("box") long box, @Param("id") long id);

    /** Stored-file addresses of the sandbox's uploads (old rows that keep their bytes have none). */
    @Query("select u.mediaUrl from Upload u where u.boxId = :box and u.mediaUrl is not null")
    List<String> mediaUrls(@Param("box") long box);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Upload u where u.boxId = :box")
    void deleteBox(@Param("box") long box);
}
