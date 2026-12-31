package com.shadowtools.features.platform.middleware.files.component;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Serializes attachment and deletion on the upload's ownership row. */
@Component
@RequiredArgsConstructor
public class MediaOwnership {

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final MediaStorageClient storage;

    public void record(UUID imageId, UUID ownerId) {
        jdbc.update("INSERT INTO media_ownership (image_id, user_id) VALUES (?, ?)", imageId, ownerId);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void requireOwner(UUID imageId, UUID ownerId) {
        var matches =
                jdbc.query(
                        "SELECT image_id FROM media_ownership WHERE image_id = ? AND user_id = ? FOR UPDATE",
                        (rs, row) -> rs.getObject("image_id", UUID.class),
                        imageId,
                        ownerId);
        if (matches.isEmpty()) {
            throw BusinessException.notFound("Image not found", "IMAGE_NOT_FOUND");
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deleteUnused(UUID imageId, UUID ownerId) {
        requireOwner(imageId, ownerId);
        String suffix = "/" + imageId;
        if (users.existsByAvatarUrlEndingWithOrCoverUrlEndingWith(suffix, suffix)) {
            throw BusinessException.conflict("The image is still in use", "IMAGE_IN_USE");
        }
        storage.delete(imageId);
        jdbc.update("DELETE FROM media_ownership WHERE image_id = ?", imageId);
    }
}
