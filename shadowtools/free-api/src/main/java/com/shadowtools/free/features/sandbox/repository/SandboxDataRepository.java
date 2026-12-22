package com.shadowtools.free.features.sandbox.repository;

import com.shadowtools.free.features.auth.repository.AuthSessionRepository;
import com.shadowtools.free.features.auth.repository.CredentialRepository;
import com.shadowtools.free.features.media.repository.UploadRepository;
import com.shadowtools.free.features.sandbox.models.Edit;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Reads and clears the personal data (edits, uploads, practice accounts) of one sandbox. */
@Component
@RequiredArgsConstructor
public class SandboxDataRepository {

    private final EditRepository edits;
    private final UploadRepository uploads;
    private final CredentialRepository credentials;
    private final AuthSessionRepository sessions;

    public int countEdits(long box) {
        return (int) edits.countByBoxId(box);
    }

    public long uploadBytes(long box) {
        return uploads.totalBytes(box);
    }

    /** Stored-media addresses of the sandbox's uploads. */
    public List<String> uploadUrls(long box) {
        return uploads.mediaUrls(box);
    }

    /** Deletes the sandbox's edits whose resource name matches a "like" pattern, e.g. "movie/%". */
    public void deleteEdits(long box, String resourcePattern) {
        edits.deleteMatching(box, resourcePattern);
    }

    /** Drops the key's change to one record, so the default record shows again. */
    public void restore(long box, String resource, long id) {
        edits.deleteRecord(box, resource, id);
    }

    /** Every change the sandbox holds. */
    public List<Edit> allEdits(long box) {
        return edits.findByBoxId(box);
    }

    /** Deletes every personal row of the sandbox. */
    public void deleteAll(long box) {
        credentials.deleteBox(box);
        sessions.deleteBox(box);
        uploads.deleteBox(box);
        edits.deleteBox(box);
    }
}
