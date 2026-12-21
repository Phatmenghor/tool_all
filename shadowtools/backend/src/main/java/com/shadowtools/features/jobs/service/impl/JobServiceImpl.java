package com.shadowtools.features.jobs.service.impl;

import com.shadowtools.features.catalog.component.ToolStrategies;
import com.shadowtools.features.catalog.component.CatalogLookup;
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
import static com.shadowtools.features.jobs.component.JobUploads.safeName;

import com.shadowtools.features.jobs.component.JobUploads;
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
import org.springframework.core.io.FileSystemResource;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Coordinates worker jobs, state transitions and downloads. */
@Service
@RequiredArgsConstructor
@Slf4j
public class JobServiceImpl implements JobService {

    private static final int MIN_WORKER_KEY_LENGTH = 32;
    private static final int RESULT_TOKEN_BYTES = 32;
    private static final int MAX_OPTIONS_LENGTH = 2_100_000;
    private static final long OUTPUT_LIMIT_MULTIPLIER = 4;
    private static final String TOOL_UNAVAILABLE = "TOOL_UNAVAILABLE";
    private static final String RESULT_EXPIRED = "RESULT_EXPIRED";
    private static final String IO_ERROR = "IO_ERROR";
    private static final String UPLOAD_READ_FAILURE = "The upload could not be read.";
    private static final String INTERNAL_ERROR = "INTERNAL_ERROR";
    private static final String PROCESSING_FAILURE =
            "Something went wrong while processing your file.";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final ProcessingJobRepository jobRepository;
    private final JobStateService jobState;
    private final CatalogLookup catalogLookup;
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
        if (props.getWorker().getApiKey() == null
                || props.getWorker().getApiKey().length() < MIN_WORKER_KEY_LENGTH) {
            throw new IllegalStateException(
                    "app.worker.api-key must be set to a random value of at least 32 characters"
                            + " (WORKER_API_KEY)");
        }
    }

    @Override
    // ───────────────────────── submit ─────────────────────────

    public JobResponse submit(
            String toolSlug,
            List<MultipartFile> files,
            String optionsJson,
            String extraName,
            MultipartFile extra,
            String clientIp) {
        return executeJob(
                resolveUsableTool(toolSlug), files, optionsJson, extraName, extra, clientIp, true);
    }

    @Override
    public JobResponse submitPreview(
            String toolSlug,
            List<MultipartFile> files,
            String optionsJson,
            String extraName,
            MultipartFile extra,
            String clientIp) {
        ToolDefinition tool = catalogLookup.requirePreviewTool(toolSlug);
        if (!toolUsability.isEngineAvailable(tool)) {
            throw BusinessException.serviceUnavailable(
                    "Engine '"
                            + toolUsability.effectiveEngineCode(tool)
                            + "' is not available on the processing worker yet.",
                    TOOL_UNAVAILABLE);
        }
        return executeJob(tool, files, optionsJson, extraName, extra, clientIp, false);
    }

    private JobResponse executeJob(
            ToolDefinition tool,
            List<MultipartFile> files,
            String optionsJson,
            String extraName,
            MultipartFile extra,
            String clientIp,
            boolean countUsage) {
        String engineCode = toolUsability.effectiveEngineCode(tool);
        String strategy = toolUsability.effectiveStrategy(tool);
        if (!ToolStrategies.SERVER_PYTHON.equals(strategy)
                && !ToolStrategies.PYTHON_WORKER.equals(strategy)
                && !ToolStrategies.HYBRID.equals(strategy)) {
            throw BusinessException.unprocessable("This tool does not run on the Python worker.");
        }
        String workerSlug = engineRegistry.requireWorkerSlug(engineCode);
        Optional<User> user = securityUtils.getCurrentUserOptional();
        ProcessingLimitService.Limits limits = limitService.limits(user);

        JsonNode def = definition(tool);
        JobUploads.validate(def, files, extra, limits);
        JsonNode options = parseOptions(optionsJson);
        ToolOptionValidator.validate(def, options);
        String subject = limitService.subjectKey(user, clientIp);

        long inBytes = files.stream().mapToLong(MultipartFile::getSize).sum();
        UUID jobId =
                jobState.start(
                        tool.getSlug(),
                        user.map(User::getId).orElse(null),
                        subject,
                        files.size(),
                        inBytes);

        long started = System.currentTimeMillis();
        try {
            WorkerClient.WorkerResult result =
                    processUploads(workerSlug, files, options, limits, extraName, extra);

            String storageName = UUID.randomUUID().toString().replace("-", "");
            Files.write(resolve(storageName), result.data());
            String token = newToken();
            ProcessingJob job =
                    jobState.complete(
                            jobId,
                            storageName,
                            sha256(token),
                            result.filename() == null ? "result" : result.filename(),
                            result.contentType(),
                            result.data().length,
                            fitMeta(result.metaJson()),
                            System.currentTimeMillis() - started,
                            LocalDateTime.now().plusMinutes(props.getStorage().getTtlMinutes()));
            if (countUsage) jobState.bumpToolUse(tool.getSlug());
            return jobMapper.toResponse(job, token);
        } catch (BusinessException e) {
            jobState.fail(
                    jobId, e.getErrorCode(), e.getMessage(), System.currentTimeMillis() - started);
            throw e;
        } catch (IOException e) {
            jobState.fail(
                    jobId, IO_ERROR, UPLOAD_READ_FAILURE, System.currentTimeMillis() - started);
            throw BusinessException.badRequest(UPLOAD_READ_FAILURE, IO_ERROR, null);
        } catch (RuntimeException e) {
            log.error("Job {} failed unexpectedly", jobId, e);
            jobState.fail(
                    jobId,
                    INTERNAL_ERROR,
                    PROCESSING_FAILURE,
                    System.currentTimeMillis() - started);
            throw BusinessException.internal(PROCESSING_FAILURE, INTERNAL_ERROR);
        }
    }

    private WorkerClient.WorkerResult processUploads(
            String workerSlug,
            List<MultipartFile> files,
            JsonNode options,
            ProcessingLimitService.Limits limits,
            String extraName,
            MultipartFile extra)
            throws IOException {
        List<WorkerClient.UploadPart> parts = new ArrayList<>();
        for (MultipartFile f : files)
            parts.add(new WorkerClient.UploadPart(safeName(f.getOriginalFilename()), f.getBytes()));
        WorkerClient.UploadPart extraPart =
                (extra != null && !extra.isEmpty())
                        ? new WorkerClient.UploadPart(
                                safeName(extra.getOriginalFilename()), extra.getBytes())
                        : null;
        long outputMb = limits.maxFileMb() * OUTPUT_LIMIT_MULTIPLIER;
        String workerLimits =
                mapper.writeValueAsString(
                        Map.of(
                                "maxFileBytes",
                                limits.maxFileMb() * JobUploads.BYTES_PER_MIB,
                                "maxPages",
                                limits.maxPages(),
                                "maxDpi",
                                limitService.maxDpi(),
                                "maxOutputBytes",
                                outputMb * JobUploads.BYTES_PER_MIB,
                                "maxBatchBytes",
                                limits.maxBatchMb() * JobUploads.BYTES_PER_MIB));
        return workerClient.process(
                workerSlug,
                parts,
                mapper.writeValueAsString(options),
                workerLimits,
                extraName,
                extraPart);
    }

    private static final int META_MAX_CHARS = 19_000;

    /**
     * meta_json is bounded; a huge multi-file report keeps its summary but drops per-item details
     * instead of failing the job.
     */
    String fitMeta(String metaJson) {
        if (metaJson == null || metaJson.length() <= META_MAX_CHARS) return metaJson;
        try {
            com.fasterxml.jackson.databind.node.ObjectNode n =
                    (com.fasterxml.jackson.databind.node.ObjectNode) mapper.readTree(metaJson);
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
            for (String k :
                    new String[] {"input", "output", "inputBytes", "sizeBytes", "status", "count"})
                if (i.has(k)) o.set(k, i.get(k));
            out.add(o);
        }
        return out;
    }

    private ToolDefinition resolveUsableTool(String slug) {
        List<ToolDefinition> matches = toolRepository.findBySlug(slug);
        ToolDefinition t =
                matches.stream()
                        .filter(
                                x ->
                                        Boolean.TRUE.equals(x.getActive())
                                                && Boolean.TRUE.equals(x.getEnabled())
                                                && !Boolean.TRUE.equals(x.getArchived())
                                                && x.getCategory().getStatus()
                                                        != CategoryStatus.DISABLED)
                        .findFirst()
                        .orElseThrow(CatalogLookup::toolNotFound);
        if (!t.getStatus().isUsable() || !Boolean.TRUE.equals(t.getPublished())) {
            throw BusinessException.conflict(
                    "This tool is not available yet.", "TOOL_NOT_AVAILABLE");
        }
        if (!toolUsability.isEngineAvailable(t)) {
            throw BusinessException.serviceUnavailable(
                    "This tool is temporarily unavailable. Please try again later.",
                    TOOL_UNAVAILABLE);
        }
        return t;
    }

    private JsonNode definition(ToolDefinition t) {
        try {
            return mapper.readTree(t.getDefinitionJson());
        } catch (Exception e) {
            throw BusinessException.internal(
                    "Tool definition is invalid.", "TOOL_DEFINITION_INVALID");
        }
    }

    private JsonNode parseOptions(String json) {
        try {
            JsonNode n = mapper.readTree(json == null || json.isBlank() ? "{}" : json);
            if (!n.isObject() || json != null && json.length() > MAX_OPTIONS_LENGTH)
                throw new IllegalArgumentException();
            return n;
        } catch (Exception e) {
            throw BusinessException.badRequest(
                    "Options must be a JSON object.", "INVALID_OPTIONS", null);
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
            throw BusinessException.gone("This result is no longer available.", RESULT_EXPIRED);
        }
        if (job.getExpiresAt() != null && job.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw BusinessException.gone(
                    "This result has expired. Run the tool again.", RESULT_EXPIRED);
        }
        Path file = resolve(job.getStorageName());
        if (!Files.isRegularFile(file))
            throw BusinessException.gone("This result is no longer available.", RESULT_EXPIRED);
        return new Download(
                new FileSystemResource(file),
                job.getResultFilename(),
                job.getResultMime(),
                job.getOutputBytes() == null ? 0 : job.getOutputBytes());
    }

    /**
     * The download token is the capability; owner status is irrelevant so anonymous visitors can
     * use their own results.
     */
    private ProcessingJob authorized(UUID id, String token) {
        ProcessingJob job =
                jobRepository
                        .findByIdAndIsDeletedFalse(id)
                        .orElseThrow(() -> BusinessException.notFound("Result not found"));
        if (token == null
                || job.getTokenHash() == null
                || !MessageDigest.isEqual(
                        sha256(token).getBytes(StandardCharsets.UTF_8),
                        job.getTokenHash().getBytes(StandardCharsets.UTF_8))) {
            throw BusinessException.notFound(
                    "Result not found"); // same answer as unknown id: no oracle
        }
        return job;
    }

    @Override
    public PaginationResponse<JobResponse> myJobs(JobFilterRequest f) {
        UUID uid = securityUtils.currentUserId();
        return page(f, JobSpecification.ownedBy(uid));
    }

    private PaginationResponse<JobResponse> page(
            JobFilterRequest f, Specification<ProcessingJob> base) {
        Specification<ProcessingJob> s = JobSpecification.filter(f, base);
        Page<ProcessingJob> page =
                jobRepository.findAll(
                        s,
                        PaginationUtils.createPageable(
                                f.getPageNo(), f.getPageSize(), "createdAt", f.getSortDirection()));
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(j -> jobMapper.toResponse(j, null)).toList());
    }

    @Override
    // ───────────────────────── cleanup ─────────────────────────

    public int cleanupExpired() {
        List<ProcessingJob> expired =
                jobRepository.findByStatusAndExpiresAtBefore(
                        JobStatus.COMPLETED, LocalDateTime.now());
        for (ProcessingJob j : expired) {
            deleteQuietly(j.getStorageName());
            jobState.expire(j.getId());
        }
        // orphans: files with no live job (e.g. crash between write and save) older than the TTL +
        // grace
        try (var stream = Files.list(storageDir)) {
            long cutoff =
                    System.currentTimeMillis()
                            - (props.getStorage().getTtlMinutes() + 15L) * 60_000;
            Set<String> live = new HashSet<>();
            jobRepository.findAll().stream()
                    .filter(j -> j.getStorageName() != null)
                    .forEach(j -> live.add(j.getStorageName()));
            stream.filter(Files::isRegularFile)
                    .filter(p -> !live.contains(p.getFileName().toString()))
                    .filter(p -> p.toFile().lastModified() < cutoff)
                    .forEach(p -> deleteQuietly(p.getFileName().toString()));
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
        if (storageName == null || !storageName.matches("[a-f0-9]{32}"))
            throw new IllegalArgumentException("bad storage name");
        Path p = storageDir.resolve(storageName).normalize();
        if (!p.startsWith(storageDir)) throw new IllegalArgumentException("bad storage path");
        return p;
    }

    private static String newToken() {
        byte[] b = new byte[RESULT_TOKEN_BYTES];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String sha256(String s) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
