package com.shadowtools.free.features.media.service;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;

/** Contract of MediaService; see MediaServiceImpl. */
public interface MediaService {

    ResponseEntity<?> video(Long id, HttpServletRequest r);

    ResponseEntity<?> image(Integer width, Integer height, int count, Integer seed, HttpServletRequest r) throws IOException;

    ResponseEntity<?> upload(MultipartFile file, HttpServletRequest r) throws IOException;

    ResponseEntity<?> multiple(MultipartFile[] files, HttpServletRequest r) throws IOException;

    ResponseEntity<?> files(Long id, HttpServletRequest r);

    /** Redirects to Resource Storage; legacy rows are still served from the database. */
    ResponseEntity<?> download(long id, HttpServletRequest r);

    ResponseEntity<?> delete(long id, HttpServletRequest r);
}
