package com.shadowtools.features.jobs.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.jobs.service.ProcessingLimitService.Limits;
import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.apache.tika.Tika;
import org.springframework.web.multipart.MultipartFile;

/** Validates worker uploads against the catalog definition and processing limits. */
public final class JobUploads {

    public static final long BYTES_PER_MIB = 1024L * 1024;
    private static final int MAX_FILENAME_LENGTH = 150;
    private static final int DEFAULT_FILES_PER_JOB = 1;
    private static final String PPTX_EXTENSION = ".pptx";
    private static final Tika TIKA = new Tika();
    private static final Set<String> PPTX_MIME_TYPES =
            Set.of(
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                    "application/zip",
                    "application/x-tika-ooxml");

    private JobUploads() {}

    /** Checks the primary file count, sizes and signatures, and the optional extra file size. */
    public static void validate(
            JsonNode definition, List<MultipartFile> files, MultipartFile extra, Limits limits) {
        validateFiles(definition, files, limits);
        if (extra != null
                && !extra.isEmpty()
                && extra.getSize() > limits.getMaxFileMb() * BYTES_PER_MIB) {
            throw fileTooLarge(extra, limits);
        }
    }

    private static BusinessException fileTooLarge(MultipartFile file, Limits limits) {
        return BusinessException.payloadTooLarge(
                "File '"
                        + safeName(file.getOriginalFilename())
                        + "' is larger than the "
                        + limits.getMaxFileMb()
                        + " MB upload limit.",
                "FILE_TOO_LARGE");
    }

    private static void validateFiles(JsonNode def, List<MultipartFile> files, Limits limits) {
        JsonNode rules = def.path("files");
        int min =
                rules.isMissingNode() || rules.isNull()
                        ? 0
                        : rules.path("min").asInt(DEFAULT_FILES_PER_JOB);
        int max =
                rules.isMissingNode() || rules.isNull()
                        ? 0
                        : rules.path("max").asInt(DEFAULT_FILES_PER_JOB);
        if (files.size() < min || files.size() > max) {
            throw BusinessException.badRequest(
                    max == 0
                            ? "This tool does not take files."
                            : (min == max
                                    ? "Upload exactly " + min + " file(s)."
                                    : "Upload between " + min + " and " + max + " files."),
                    "WRONG_FILE_COUNT",
                    null);
        }
        Set<String> acceptedExts = new HashSet<>();
        rules.path("accept").forEach(a -> acceptedExts.add(a.asText("").toLowerCase(Locale.ROOT)));
        long limit = limits.getMaxFileMb() * BYTES_PER_MIB;
        long total = files.stream().mapToLong(MultipartFile::getSize).sum();
        if (files.size() > 1 && total > limits.getMaxBatchMb() * BYTES_PER_MIB) {
            throw BusinessException.payloadTooLarge(
                    "The files together are larger than the "
                            + limits.getMaxBatchMb()
                            + " MB batch limit.",
                    "BATCH_TOO_LARGE");
        }
        for (MultipartFile f : files) {
            if (f.isEmpty())
                throw BusinessException.badRequest(
                        "An uploaded file is empty.", "EMPTY_FILE", null);
            if (f.getSize() > limit) {
                throw fileTooLarge(f, limits);
            }
            validateSignature(f, acceptedExts);
        }
    }

    private static void validateSignature(MultipartFile file, Set<String> acceptedExts) {
        String name = safeName(file.getOriginalFilename()).toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot) : "";
        if (!PPTX_EXTENSION.equals(ext) || !acceptedExts.contains(ext)) {
            throw BusinessException.badRequest(
                    "Unsupported file type '" + ext + "'.", "UNSUPPORTED_FILE_TYPE", null);
        }
        try (var in = file.getInputStream()) {
            String detected = TIKA.detect(in, name);
            if (detected == null || !PPTX_MIME_TYPES.contains(detected.toLowerCase(Locale.ROOT))) {
                throw BusinessException.badRequest(
                        "File content does not match '" + ext + "' (" + detected + ").",
                        "INVALID_FILE_SIGNATURE",
                        null);
            }
        } catch (IOException e) {
            throw BusinessException.badRequest("The upload could not be read.", "IO_ERROR", null);
        }
    }

    /** Returns a bounded basename for worker multipart headers and upload errors. */
    public static String safeName(String n) {
        String base = n == null ? "file" : n.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1);
        return base.isBlank()
                ? "file"
                : base.substring(0, Math.min(base.length(), MAX_FILENAME_LENGTH));
    }
}
