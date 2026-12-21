package com.shadowtools.features.jobs.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.JobStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.dto.JobDtos.*;
import com.shadowtools.features.jobs.mapper.JobMapper;
import com.shadowtools.features.jobs.models.ProcessingJob;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.EngineRegistry;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.jobs.service.JobStateService;
import com.shadowtools.features.jobs.service.ProcessingLimitService;
import com.shadowtools.features.jobs.service.ToolOptionValidator;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.features.jobs.specification.JobSpecification;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.*;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.tika.Tika;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
@Slf4j
public class JobServiceImpl implements JobService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Tika TIKA = new Tika();
    private static final Map<String, Set<String>> EXT_MIME_ALLOWLIST = Map.ofEntries(
            Map.entry(".pdf", Set.of("application/pdf")),
            Map.entry(".jpg", Set.of("image/jpeg")),
            Map.entry(".jpeg", Set.of("image/jpeg")),
            Map.entry(".png", Set.of("image/png")),
            Map.entry(".webp", Set.of("image/webp")),
            Map.entry(".tiff", Set.of("image/tiff")),
            Map.entry(".tif", Set.of("image/tiff")),
            Map.entry(".bmp", Set.of("image/bmp", "image/x-ms-bmp")),
            Map.entry(".gif", Set.of("image/gif")),
            Map.entry(".ico", Set.of("image/vnd.microsoft.icon", "image/x-icon", "image/x-ico")),
            Map.entry(".heic", Set.of("image/heic", "image/heif", "application/octet-stream")),
            Map.entry(".heif", Set.of("image/heif", "image/heic", "application/octet-stream")),
            Map.entry(".svg", Set.of("image/svg+xml", "text/plain", "application/xml", "text/xml")),
            Map.entry(".txt", Set.of("text/plain", "text/csv", "text/tab-separated-values")),
            Map.entry(".csv", Set.of("text/csv", "text/plain", "text/tab-separated-values")),
            Map.entry(".md", Set.of("text/markdown", "text/plain")),
            Map.entry(".markdown", Set.of("text/markdown", "text/plain")),
            Map.entry(".html", Set.of("text/html", "text/plain", "application/xhtml+xml")),
            Map.entry(".htm", Set.of("text/html", "text/plain", "application/xhtml+xml")),
            Map.entry(".rtf", Set.of("application/rtf", "text/rtf", "text/plain")),
            Map.entry(".epub", Set.of("application/epub+zip", "application/zip")),
            Map.entry(".odt", Set.of("application/vnd.oasis.opendocument.text", "application/zip")),
            Map.entry(".ods", Set.of("application/vnd.oasis.opendocument.spreadsheet", "application/zip")),
            Map.entry(".odp", Set.of("application/vnd.oasis.opendocument.presentation", "application/zip")),
            Map.entry(".docx", Set.of("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip", "application/x-tika-ooxml")),
            Map.entry(".doc", Set.of("application/msword", "application/x-tika-msoffice")),
            Map.entry(".xlsx", Set.of("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/zip", "application/x-tika-ooxml")),
            Map.entry(".xls", Set.of("application/vnd.ms-excel", "application/x-tika-msoffice")),
            Map.entry(".pptx", Set.of("application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip", "application/x-tika-ooxml")),
            Map.entry(".ppt", Set.of("application/vnd.ms-powerpoint", "application/x-tika-msoffice"))
    );

    private final ProcessingJobRepository jobRepository;
    private final JobStateService jobState;
    private final ToolDefinitionRepository toolRepository;
    private final ToolUsability toolUsability;
    private final EngineRegistry engineRegistry;
    private final WorkerClient workerClient;
    private final ProcessingLimitService limitService;
    private final SecurityUtils securityUtils;
    private final PaginationMapper paginationMapper;
    private final AppProperties props;
    private final ObjectMapper mapper;
    private final JobMapper jobMapper;

    private Path storageDir;

    @PostConstruct
    void init() throws IOException {
        storageDir = Path.of(props.getStorage().getDir()).toAbsolutePath().normalize();
        Files.createDirectories(storageDir);
        if (props.getWorker().getApiKey() == null || props.getWorker().getApiKey().length() < 32) {
            throw new IllegalStateException("app.worker.api-key must be set to a random value of at least 32 characters (WORKER_API_KEY)");
        }
    }

    @Override
    // ───────────────────────── submit ─────────────────────────

    public JobResponse submit(String toolSlug, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp) {
        return executeJob(resolveUsableTool(toolSlug), files, optionsJson, extraName, extra, clientIp, true);
    }

    @Override
    public JobResponse submitPreview(String toolSlug, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp) {
        ToolDefinition tool = toolRepository.findBySlug(toolSlug).stream()
                .filter(x -> !Boolean.TRUE.equals(x.getIsDeleted()))
                .findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (!toolUsability.isEngineAvailable(tool)) {
            throw BusinessException.of("Engine '" + toolUsability.effectiveEngineCode(tool) + "' is not available on the processing worker yet.",
                    HttpStatus.SERVICE_UNAVAILABLE, "TOOL_UNAVAILABLE");
        }
        return executeJob(tool, files, optionsJson, extraName, extra, clientIp, false);
    }

    private JobResponse executeJob(ToolDefinition tool, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp, boolean countUsage) {
        String engineCode = toolUsability.effectiveEngineCode(tool);
        String strategy = toolUsability.effectiveStrategy(tool);
        if (!"SERVER_PYTHON".equals(strategy) && !"PYTHON_WORKER".equals(strategy) && !"HYBRID".equals(strategy)) {
            throw BusinessException.unprocessable("This tool does not run on the Python worker.");
        }
        String workerSlug = engineRegistry.requireWorkerSlug(engineCode);
        Optional<User> user = securityUtils.getCurrentUserOptional();
        ProcessingLimitService.Limits limits = limitService.limits(user);

        JsonNode def = definition(tool);
        validateFiles(def, files, limits);
        if (extra != null && !extra.isEmpty() && extra.getSize() > limits.maxFileMb() * 1024L * 1024L) {
            throw BusinessException.of("File '" + safeName(extra.getOriginalFilename()) + "' is larger than the " + limits.maxFileMb() + " MB upload limit.",
                    HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE");
        }
        JsonNode options = parseOptions(optionsJson);
        ToolOptionValidator.validate(def, options);
        String subject = limitService.subjectKey(user, clientIp);

        long inBytes = files.stream().mapToLong(MultipartFile::getSize).sum();
        UUID jobId = jobState.start(tool.getSlug(), user.map(User::getId).orElse(null), subject, files.size(), inBytes);

        long started = System.currentTimeMillis();
        try {
            List<WorkerClient.UploadPart> parts = new ArrayList<>();
            for (MultipartFile f : files) parts.add(new WorkerClient.UploadPart(safeName(f.getOriginalFilename()), f.getBytes()));
            WorkerClient.UploadPart extraPart = (extra != null && !extra.isEmpty()) ? new WorkerClient.UploadPart(safeName(extra.getOriginalFilename()), extra.getBytes()) : null;
            // Single file: result may be up to 4x the per-file limit. Multi-file: the combined result (zip) may use the batch output ceiling.
            long outputMb = files.size() > 1 ? limits.maxBatchOutputMb() : limits.maxFileMb() * 4L;
            String workerLimits = mapper.writeValueAsString(Map.of(
                    "maxFileBytes", limits.maxFileMb() * 1024L * 1024L, "maxPages", limits.maxPages(), "maxDpi", limitService.maxDpi(),
                    "maxOutputBytes", outputMb * 1024L * 1024L, "maxBatchBytes", limits.maxBatchMb() * 1024L * 1024L));
            WorkerClient.WorkerResult result = workerClient.process(workerSlug, parts, mapper.writeValueAsString(options), workerLimits, extraName, extraPart);

            String storageName = UUID.randomUUID().toString().replace("-", "");
            Files.write(resolve(storageName), result.data());
            String token = newToken();
            ProcessingJob job = jobState.complete(jobId, storageName, sha256(token), result.filename() == null ? "result" : result.filename(), result.contentType(),
                    result.data().length, fitMeta(result.metaJson()), System.currentTimeMillis() - started, LocalDateTime.now().plusMinutes(props.getStorage().getTtlMinutes()));
            if (countUsage) jobState.bumpToolUse(tool.getSlug());
            return jobMapper.toResponse(job, token);
        } catch (BusinessException e) {
            jobState.fail(jobId, e.getErrorCode(), e.getMessage(), System.currentTimeMillis() - started);
            throw e;
        } catch (IOException e) {
            jobState.fail(jobId, "IO_ERROR", "The upload could not be read.", System.currentTimeMillis() - started);
            throw BusinessException.badRequest("The upload could not be read.", "IO_ERROR", null);
        } catch (RuntimeException e) {
            log.error("Job {} failed unexpectedly", jobId, e);
            jobState.fail(jobId, "INTERNAL_ERROR", "Something went wrong while processing your file.", System.currentTimeMillis() - started);
            throw BusinessException.of("Something went wrong while processing your file.", HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR");
        }
    }

    private static final int META_MAX_CHARS = 19_000;

    /** meta_json is bounded; a huge multi-file report keeps its summary but drops per-item details instead of failing the job. */
    String fitMeta(String metaJson) {
        if (metaJson == null || metaJson.length() <= META_MAX_CHARS) return metaJson;
        try {
            com.fasterxml.jackson.databind.node.ObjectNode n = (com.fasterxml.jackson.databind.node.ObjectNode) mapper.readTree(metaJson);
            JsonNode items = n.path("items");
            if (items.isArray()) {
                n.putArray("items").addAll(slimItems(mapper, items));
            }
            String slim = mapper.writeValueAsString(n);
            if (slim.length() <= META_MAX_CHARS) return slim;
            n.remove("items");
            n.put("itemsOmitted", true);
            return mapper.writeValueAsString(n);
        } catch (Exception e) {
            return null;
        }
    }

    static java.util.List<JsonNode> slimItems(ObjectMapper mapper, JsonNode items) {
        java.util.List<JsonNode> out = new ArrayList<>();
        for (JsonNode i : items) {
            com.fasterxml.jackson.databind.node.ObjectNode o = mapper.createObjectNode();
            for (String k : new String[]{"input", "output", "inputBytes", "sizeBytes", "status", "count"}) if (i.has(k)) o.set(k, i.get(k));
            out.add(o);
        }
        return out;
    }

    private ToolDefinition resolveUsableTool(String slug) {
        List<ToolDefinition> matches = toolRepository.findBySlug(slug);
        ToolDefinition t = matches.stream()
                .filter(x -> Boolean.TRUE.equals(x.getActive())
                        && Boolean.TRUE.equals(x.getEnabled())
                        && !Boolean.TRUE.equals(x.getArchived())
                        && x.getCategory().getStatus() != CategoryStatus.DISABLED)
                .findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (!t.getStatus().isUsable() || !Boolean.TRUE.equals(t.getPublished())) {
            throw BusinessException.of("This tool is not available yet.", HttpStatus.CONFLICT, "TOOL_NOT_AVAILABLE");
        }
        if (!toolUsability.isEngineAvailable(t)) {
            throw BusinessException.of("This tool is temporarily unavailable. Please try again later.", HttpStatus.SERVICE_UNAVAILABLE, "TOOL_UNAVAILABLE");
        }
        return t;
    }

    private JsonNode definition(ToolDefinition t) {
        try {
            return mapper.readTree(t.getDefinitionJson());
        } catch (Exception e) {
            throw BusinessException.of("Tool definition is invalid.", HttpStatus.INTERNAL_SERVER_ERROR, "TOOL_DEFINITION_INVALID");
        }
    }

    private void validateFiles(JsonNode def, List<MultipartFile> files, ProcessingLimitService.Limits limits) {
        JsonNode rules = def.path("files");
        int min = rules.isMissingNode() || rules.isNull() ? 0 : rules.path("min").asInt(1);
        int max = rules.isMissingNode() || rules.isNull() ? 0 : rules.path("max").asInt(1);
        if (files.size() < min || files.size() > max) {
            throw BusinessException.badRequest(max == 0 ? "This tool does not take files." : (min == max ? "Upload exactly " + min + " file(s)." : "Upload between " + min + " and " + max + " files."),
                    "WRONG_FILE_COUNT", null);
        }
        Set<String> acceptedExts = new HashSet<>();
        rules.path("accept").forEach(a -> acceptedExts.add(a.asText("").toLowerCase(Locale.ROOT)));
        long limit = limits.maxFileMb() * 1024L * 1024L;
        long total = files.stream().mapToLong(MultipartFile::getSize).sum();
        if (files.size() > 1 && total > limits.maxBatchMb() * 1024L * 1024L) {
            throw BusinessException.of("The files together are larger than the " + limits.maxBatchMb() + " MB batch limit.",
                    HttpStatus.PAYLOAD_TOO_LARGE, "BATCH_TOO_LARGE");
        }
        for (MultipartFile f : files) {
            if (f.isEmpty()) throw BusinessException.badRequest("An uploaded file is empty.", "EMPTY_FILE", null);
            if (f.getSize() > limit) {
                throw BusinessException.of("File '" + safeName(f.getOriginalFilename()) + "' is larger than the " + limits.maxFileMb() + " MB upload limit.",
                        HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE");
            }
            validateSignature(f, acceptedExts);
        }
    }

    private void validateSignature(MultipartFile file, Set<String> acceptedExts) {
        if (acceptedExts.isEmpty()) return;
        // "*" = any file type (File & Archive Tools). The engine checks the real content itself (magic bytes, safe archive reading),
        // and PDF / image tools never use the wildcard, so their extension and signature checks below are unchanged.
        if (acceptedExts.contains("*")) return;
        String name = safeName(file.getOriginalFilename()).toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot) : "";
        if (!acceptedExts.contains(ext)) {
            throw BusinessException.badRequest("Unsupported file type '" + ext + "'.", "UNSUPPORTED_FILE_TYPE", null);
        }
        Set<String> allowedMimes = EXT_MIME_ALLOWLIST.get(ext);
        if (allowedMimes == null) return;
        try (var in = file.getInputStream()) {
            String detected = TIKA.detect(in, name);
            if (detected == null || !allowedMimes.contains(detected.toLowerCase(Locale.ROOT))) {
                throw BusinessException.badRequest("File content does not match '" + ext + "' (" + detected + ").", "INVALID_FILE_SIGNATURE", null);
            }
        } catch (IOException e) {
            throw BusinessException.badRequest("The upload could not be read.", "IO_ERROR", null);
        }
    }

    private JsonNode parseOptions(String json) {
        try {
            JsonNode n = mapper.readTree(json == null || json.isBlank() ? "{}" : json);
            if (!n.isObject() || json != null && json.length() > 2_100_000) throw new IllegalArgumentException();
            return n;
        } catch (Exception e) {
            throw BusinessException.badRequest("Options must be a JSON object.", "INVALID_OPTIONS", null);
        }
    }

    @Override
    // ───────────────────────── read / download ─────────────────────────

    public JobResponse status(UUID id, String token) {
        ProcessingJob job = authorized(id, token);
        return jobMapper.toResponse(job, null);
    }

    @Override
    public Download download(UUID id, String token) {
        ProcessingJob job = authorized(id, token);
        if (job.getStatus() != JobStatus.COMPLETED || job.getStorageName() == null) {
            throw BusinessException.of("This result is no longer available.", HttpStatus.GONE, "RESULT_EXPIRED");
        }
        if (job.getExpiresAt() != null && job.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw BusinessException.of("This result has expired. Run the tool again.", HttpStatus.GONE, "RESULT_EXPIRED");
        }
        Path file = resolve(job.getStorageName());
        if (!Files.isRegularFile(file)) throw BusinessException.of("This result is no longer available.", HttpStatus.GONE, "RESULT_EXPIRED");
        return new Download(new FileSystemResource(file), job.getResultFilename(), job.getResultMime(), job.getOutputBytes() == null ? 0 : job.getOutputBytes());
    }

    /** The download token is the capability; owner status is irrelevant so anonymous visitors can use their own results. */
    private ProcessingJob authorized(UUID id, String token) {
        ProcessingJob job = jobRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Result not found"));
        if (token == null || job.getTokenHash() == null
                || !MessageDigest.isEqual(sha256(token).getBytes(StandardCharsets.UTF_8), job.getTokenHash().getBytes(StandardCharsets.UTF_8))) {
            throw BusinessException.notFound("Result not found"); // same answer as unknown id: no oracle
        }
        return job;
    }

    @Override
    public PaginationResponse<JobResponse> myJobs(JobFilterRequest f) {
        UUID uid = securityUtils.currentUserId();
        return page(f, JobSpecification.ownedBy(uid));
    }

    private PaginationResponse<JobResponse> page(JobFilterRequest f, Specification<ProcessingJob> base) {
        Specification<ProcessingJob> s = JobSpecification.filter(f, base);
        Page<ProcessingJob> page = jobRepository.findAll(s, PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), "createdAt", f.getSortDirection()));
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(j -> jobMapper.toResponse(j, null)).toList());
    }

    @Override
    // ───────────────────────── cleanup ─────────────────────────

    public int cleanupExpired() {
        List<ProcessingJob> expired = jobRepository.findByStatusAndExpiresAtBefore(JobStatus.COMPLETED, LocalDateTime.now());
        for (ProcessingJob j : expired) {
            deleteQuietly(j.getStorageName());
            jobState.expire(j.getId());
        }
        // orphans: files with no live job (e.g. crash between write and save) older than the TTL + grace
        try (var stream = Files.list(storageDir)) {
            long cutoff = System.currentTimeMillis() - (props.getStorage().getTtlMinutes() + 15L) * 60_000;
            Set<String> live = new HashSet<>();
            jobRepository.findAll().stream().filter(j -> j.getStorageName() != null).forEach(j -> live.add(j.getStorageName()));
            stream.filter(Files::isRegularFile).filter(p -> !live.contains(p.getFileName().toString()))
                    .filter(p -> p.toFile().lastModified() < cutoff).forEach(p -> deleteQuietly(p.getFileName().toString()));
        } catch (IOException e) {
            log.warn("Orphan cleanup failed: {}", e.getMessage());
        }
        return expired.size();
    }

    private void deleteQuietly(String storageName) {
        if (storageName == null) return;
        try {
            Files.deleteIfExists(resolve(storageName));
        } catch (Exception e) {
            log.warn("Could not delete result file: {}", e.getMessage());
        }
    }

    // ───────────────────────── helpers ─────────────────────────

    /** Storage names are random hex; anything else (traversal attempts) is rejected. */
    private Path resolve(String storageName) {
        if (storageName == null || !storageName.matches("[a-f0-9]{32}")) throw new IllegalArgumentException("bad storage name");
        Path p = storageDir.resolve(storageName).normalize();
        if (!p.startsWith(storageDir)) throw new IllegalArgumentException("bad storage path");
        return p;
    }

    private static String safeName(String n) {
        String base = n == null ? "file" : n.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1);
        return base.isBlank() ? "file" : base.substring(0, Math.min(base.length(), 150));
    }

    private static String newToken() {
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

}
