package com.shadowtools.free.features.sandbox.repository;

import com.shadowtools.free.features.sandbox.models.Edit;
import com.shadowtools.free.features.sandbox.models.EditId;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Database access for the changes keys made to the shared sample records. */
public interface EditRepository extends JpaRepository<Edit, EditId> {

    List<Edit> findByBoxIdAndResource(long boxId, String resource);

    List<Edit> findByBoxId(long boxId);

    long countByBoxId(long boxId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Edit e where e.boxId = :box and e.resource = :resource and e.recordId = :id")
    void deleteRecord(@Param("box") long box, @Param("resource") String resource, @Param("id") long id);

    /** Deletes the sandbox's edits whose resource matches a "like" pattern such as "movie/%". */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Edit e where e.boxId = :box and e.resource like :pattern")
    void deleteMatching(@Param("box") long box, @Param("pattern") String pattern);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Edit e where e.boxId = :box")
    void deleteBox(@Param("box") long box);
}
