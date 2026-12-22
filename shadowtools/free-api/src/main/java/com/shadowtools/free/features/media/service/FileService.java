package com.shadowtools.free.features.media.service;

import com.shadowtools.free.features.media.dto.response.FileResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;

/** Images a key holder uploads into the key's own sandbox. */
public interface FileService {

    /** Stores one PNG or JPEG (at most 5 MB) as a PNG. */
    FileResponse upload(HttpServletRequest request, MultipartFile file);

    /** Stores up to 10 images at once. */
    List<FileResponse> uploadMultiple(HttpServletRequest request, MultipartFile[] files);

    List<FileResponse> list(HttpServletRequest request);

    FileResponse get(HttpServletRequest request, long id);

    /** Redirects to Resource Storage; old rows are served from the database. */
    ResponseEntity<?> download(HttpServletRequest request, long id);

    void delete(HttpServletRequest request, long id);
}
