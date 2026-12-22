package com.shadowtools.free.features.media.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import com.shadowtools.free.features.middleware.files.component.ResourceStorageClient;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Random;
import java.util.Set;
import java.util.stream.IntStream;
import javax.imageio.ImageIO;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;
import static com.shadowtools.free.shared.specification.ResourceSpecification.list;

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
