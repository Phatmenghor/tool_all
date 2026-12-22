package com.shadowtools.free.features.media.service.impl;

import com.shadowtools.free.features.media.service.MediaService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.features.media.component.ResourceStorageClient;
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

@Service
@Transactional
@RequiredArgsConstructor
public class MediaServiceImpl implements MediaService {
    private final ResourceRepository api;
    private final ApiKeyService keys;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final ResourceStorageClient storage;
    private static final String PNG = "image/png";

    long box(HttpServletRequest r, boolean guest) {
        require(
                !db.queryForObject("select maintenance from policy where id=1", Boolean.class),
                503,
                "MAINTENANCE");
        return keys.authenticate(r.getHeader("X-API-Key"), guest);
    }

    @Override
    public ResponseEntity<?> video(Long id, HttpServletRequest r) {
        long box = box(r, true);
        if (id != null) {
            require(
                    db.queryForObject("select movie from policy where id=1", Boolean.class),
                    503,
                    "MODULE_DISABLED");
            require(api.visible(box, "movie/movies").containsKey(id), 404, "NOT_FOUND");
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("video/webm"))
                .body(new ClassPathResource("sunrise.webm"));
    }

    @Override
    public ResponseEntity<?> image(
            Integer width, Integer height, int count, Integer seed, HttpServletRequest r)
            throws IOException {
        box(r, true);
        String path = r.getRequestURI();
        boolean portrait = path.endsWith("poster"), avatar = path.endsWith("avatar");
        int w = width == null ? (portrait || avatar ? 240 : 480) : width,
                h = height == null ? (portrait ? 360 : 240) : height;
        require(
                w >= 32 && w <= 1024 && h >= 32 && h <= 1024 && count >= 1 && count <= 20,
                400,
                "INVALID_DIMENSIONS");
        var rand = new Random(seed == null ? keys.secret().hashCode() : seed);
        if (count > 1)
            return ok(
                    IntStream.range(0, count)
                            .mapToObj(
                                    i ->
                                            path
                                                    + "?seed="
                                                    + rand.nextInt()
                                                    + "&width="
                                                    + w
                                                    + "&height="
                                                    + h)
                            .toList(),
                    200);
        var img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        var g = img.createGraphics();
        g.setColor(Color.getHSBColor(rand.nextFloat(), .6f, .65f));
        g.fillRect(0, 0, w, h);
        g.setColor(new Color(255, 224, 173));
        if (avatar) {
            g.fillOval(w / 3, h / 6, w / 3, h / 3);
            g.fillOval(w / 6, h * 3 / 5, w * 2 / 3, h * 2 / 3);
        } else if (path.endsWith("product-image")) {
            g.fillRoundRect(w / 3, h / 6, w / 3, 2 * h / 3, 20, 20);
            g.setColor(Color.DARK_GRAY);
            g.fillRect(w / 3 + 8, h / 6 + 8, w / 3 - 16, 2 * h / 3 - 25);
        } else {
            g.fillOval(w / 3, h / 5, w / 4, w / 4);
            g.setColor(new Color(20, 46, 62));
            g.fillPolygon(
                    new int[] {0, w / 3, w * 2 / 3, w, w, 0},
                    new int[] {h / 2, h / 3, h * 2 / 3, h / 2, h, h},
                    6);
        }
        g.dispose();
        return png(img);
    }

    ResponseEntity<byte[]> png(BufferedImage img) throws IOException {
        var out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(out.toByteArray());
    }

    ObjectNode store(long box, MultipartFile file) throws IOException {
        require(file.getSize() <= 5242880, 413, "FILE_TOO_LARGE");
        try (var input = ImageIO.createImageInputStream(file.getInputStream())) {
            var readers = ImageIO.getImageReaders(input);
            require(readers.hasNext(), 415, "IMAGE_REQUIRED");
            var reader = readers.next();
            try {
                require(
                        Set.of("png", "jpeg")
                                .contains(reader.getFormatName().toLowerCase(Locale.ROOT)),
                        415,
                        "UNSUPPORTED_IMAGE");
                reader.setInput(input);
                require(
                        (long) reader.getWidth(0) * reader.getHeight(0) <= 4000000,
                        413,
                        "IMAGE_TOO_LARGE");
                byte[] bytes = png(reader.read(0)).getBody();
                require(
                        db.queryForObject(
                                                "select coalesce(sum(size_bytes),0) from uploads"
                                                        + " where box_id=?",
                                                Long.class,
                                                box)
                                        + bytes.length
                                <= 52428800,
                        429,
                        "STORAGE_LIMIT");
                long id = api.next(box);
                String url = storage.upload(bytes, id + ".png");
                try {
                    db.update(
                            "insert into uploads(box_id,id,content_type,size_bytes,media_url)"
                                    + " values(?,?,?,?,?)",
                            box,
                            id,
                            PNG,
                            bytes.length,
                            url);
                } catch (RuntimeException e) {
                    storage.deleteQuietly(url);
                    throw e;
                }
                return describe(id, bytes.length, url);
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw new ApiException(415, "INVALID_IMAGE");
        }
    }

    /** Upload description; {@code url} is absent for legacy rows that still hold their bytes. */
    ObjectNode describe(long id, long size, String url) {
        var node = json.createObjectNode().put("id", id).put("size", size).put("type", PNG);
        if (url != null) node.put("url", storage.publicUrl(url, "o"));
        return node;
    }

    @Override
    public ResponseEntity<?> upload(MultipartFile file, HttpServletRequest r) throws IOException {
        return ok(store(box(r, false), file), 201);
    }

    @Override
    public ResponseEntity<?> multiple(MultipartFile[] files, HttpServletRequest r)
            throws IOException {
        long box = box(r, false);
        require(files.length > 0 && files.length <= 10, 400, "FILE_COUNT");
        var result = new ArrayList<ObjectNode>();
        for (var file : files) result.add(store(box, file));
        return ok(result, 201);
    }

    @Override
    public ResponseEntity<?> files(Long id, HttpServletRequest r) {
        long box = box(r, false);
        var rows =
                db.query(
                        "select id,size_bytes,media_url from uploads where box_id=? order by id",
                        (rs, n) -> describe(rs.getLong(1), rs.getLong(2), rs.getString(3)),
                        box);
        if (id != null)
            return ok(
                    rows.stream()
                            .filter(v -> v.path("id").asLong() == id)
                            .findFirst()
                            .orElseThrow(() -> new ApiException(404, "NOT_FOUND")),
                    200);
        return list(
                "Files",
                rows,
                Set.of("id", "size", "type", "url"),
                r.getParameterMap(),
                r.getRequestURI().endsWith("/all"));
    }

    /** Redirects to Resource Storage; legacy rows are still served from the database. */
    @Override
    public ResponseEntity<?> download(long id, HttpServletRequest r) {
        var rows =
                db.query(
                        "select media_url,content from uploads where box_id=? and id=?",
                        (rs, n) -> new Object[] {rs.getString(1), rs.getBytes(2)},
                        box(r, false),
                        id);
        require(!rows.isEmpty(), 404, "NOT_FOUND");
        if (rows.getFirst()[0] instanceof String url)
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(URI.create(storage.publicUrl(url, "o")))
                    .build();
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .body((byte[]) rows.getFirst()[1]);
    }

    @Override
    public ResponseEntity<?> delete(long id, HttpServletRequest r) {
        long box = box(r, false);
        var urls =
                db.queryForList(
                        "select media_url from uploads where box_id=? and id=?",
                        String.class,
                        box,
                        id);
        require(
                db.update("delete from uploads where box_id=? and id=?", box, id) == 1,
                404,
                "NOT_FOUND");
        if (urls.getFirst() != null) storage.delete(urls.getFirst());
        return ok(null, 200);
    }
}
