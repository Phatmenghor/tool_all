package com.shadowtools.features.files.service;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.files.models.StoredFile;
import com.shadowtools.features.files.repository.StoredFileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

/** Validates, resizes (thumb / medium / large) and stores uploaded images as base64 in the database. */
@Service
@RequiredArgsConstructor
public class FileStorageService {

    public static final long MAX_BYTES = 5L * 1024 * 1024;
    public static final int MAX_FILES = 10;
    private static final int THUMB = 160, MEDIUM = 640, LARGE = 1600;
    private static final int MAX_PIXELS = 40_000_000;

    public enum Size { THUMB, MEDIUM, LARGE;
        public static Size parse(String v) {
            if (v == null || v.isBlank()) return LARGE;
            try { return valueOf(v.trim().toUpperCase()); } catch (IllegalArgumentException e) { throw BusinessException.badRequest("size must be thumb, medium or large"); }
        }
    }

    public record Image(String contentType, byte[] data) {}

    private final StoredFileRepository repository;

    @Transactional
    public StoredFile store(MultipartFile file) {
        if (file == null || file.isEmpty()) throw BusinessException.badRequest("File is empty", "FILE_EMPTY", null);
        if (file.getSize() > MAX_BYTES) throw BusinessException.badRequest("Image must be 5 MB or smaller", "FILE_TOO_LARGE", null);
        try {
            BufferedImage src = ImageIO.read(file.getInputStream()); // content sniffing: the declared type is never trusted
            if (src == null) throw BusinessException.badRequest("Only PNG, JPEG, GIF or BMP images are allowed", "FILE_NOT_IMAGE", null);
            if ((long) src.getWidth() * src.getHeight() > MAX_PIXELS) throw BusinessException.badRequest("Image dimensions are too large", "FILE_TOO_LARGE", null);

            boolean alpha = src.getColorModel().hasAlpha();
            String format = alpha ? "png" : "jpg";
            StoredFile f = new StoredFile();
            f.setFilename(safeName(file.getOriginalFilename()));
            f.setContentType(alpha ? "image/png" : "image/jpeg");
            f.setWidth(src.getWidth());
            f.setHeight(src.getHeight());
            f.setThumbBase64(encode(src, THUMB, format, alpha));
            f.setMediumBase64(encode(src, MEDIUM, format, alpha));
            f.setLargeBase64(encode(src, LARGE, format, alpha));
            return repository.save(f);
        } catch (IOException e) {
            throw BusinessException.badRequest("The image could not be read", "FILE_UNREADABLE", null);
        }
    }

    @Transactional
    public List<StoredFile> storeAll(List<MultipartFile> files) {
        List<MultipartFile> real = files == null ? List.of() : files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (real.isEmpty()) throw BusinessException.badRequest("No files were sent", "FILE_EMPTY", null);
        if (real.size() > MAX_FILES) throw BusinessException.badRequest("You can upload up to " + MAX_FILES + " images at once", "TOO_MANY_FILES", null);
        return real.stream().map(this::store).toList();
    }

    @Transactional(readOnly = true)
    public Image read(UUID id, Size size) {
        String type = repository.findContentType(id).orElseThrow(() -> BusinessException.notFound("Image not found"));
        var data = switch (size) {
            case THUMB -> repository.findThumb(id);
            case MEDIUM -> repository.findMedium(id);
            case LARGE -> repository.findLarge(id);
        };
        return new Image(type, Base64.getDecoder().decode(data.orElseThrow(() -> BusinessException.notFound("Image not found"))));
    }

    /** Scales down to {@code maxWidth} (never up) and encodes as base64. */
    private static String encode(BufferedImage src, int maxWidth, String format, boolean alpha) throws IOException {
        int w = src.getWidth(), h = src.getHeight();
        int tw = Math.min(w, maxWidth);
        int th = Math.max(1, Math.round((float) h * tw / w));
        BufferedImage out = new BufferedImage(tw, th, alpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            if (!alpha) { g.setColor(Color.WHITE); g.fillRect(0, 0, tw, th); }
            g.drawImage(src, 0, 0, tw, th, null);
        } finally { g.dispose(); }
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        if (!ImageIO.write(out, format, bos)) throw new IOException("No writer for " + format);
        return Base64.getEncoder().encodeToString(bos.toByteArray());
    }

    private static String safeName(String name) {
        String n = name == null ? "image" : name.replaceAll("[\\\\/\\r\\n]", "_");
        return n.length() > 200 ? n.substring(n.length() - 200) : n;
    }
}
