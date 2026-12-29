package com.shadowtools.features.testing.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestSource;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.component.CategoryTree;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.testing.component.TestChecklist;
import com.shadowtools.features.testing.component.TestCsv;
import com.shadowtools.features.testing.component.TestStatusRules;
import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.dto.request.ManualReviewRequest;
import com.shadowtools.features.testing.dto.request.TestBulkRequest;
import com.shadowtools.features.testing.dto.response.TestBulkResult;
import com.shadowtools.features.testing.dto.response.TestDetail;
import com.shadowtools.features.testing.dto.response.TestHistoryEntry;
import com.shadowtools.features.testing.dto.response.TestImportResult;
import com.shadowtools.features.testing.dto.response.TestRow;
import com.shadowtools.features.testing.dto.response.TestStats;
import com.shadowtools.features.testing.models.ToolTestAttachment;
import com.shadowtools.features.testing.models.ToolTestHistory;
import com.shadowtools.features.testing.models.ToolTestState;
import com.shadowtools.features.testing.repository.ToolTestAttachmentRepository;
import com.shadowtools.features.testing.repository.ToolTestHistoryRepository;
import com.shadowtools.features.testing.repository.ToolTestStateRepository;
import com.shadowtools.features.testing.service.ToolTestingService;
import com.shadowtools.features.testing.specification.ToolTestSpecification;
import com.shadowtools.features.verification.VerificationFiles;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Root;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
@Transactional
public class ToolTestingServiceImpl implements ToolTestingService {

    private static final long MAX_ATTACHMENT_BYTES = 2L * 1024 * 1024;
    private static final int MIN_REASON = 5;
    private static final Set<TestStatus> NEEDS_REASON =
            Set.of(TestStatus.FAILED, TestStatus.BLOCKED, TestStatus.NOT_APPLICABLE);
    private static final Set<TestStatus> FINAL_RESULTS = Set.of(TestStatus.PASSED, TestStatus.FAILED,
            TestStatus.PARTIAL, TestStatus.BLOCKED, TestStatus.NOT_APPLICABLE);
    private static final String ASKED_BY_ADMIN = "Marked for retest by an administrator";
    private static final String RERUN_REQUESTED = "Automated testing asks for a rerun";
    /** Fingerprint keys and how a change is described. The UI one is shared by every tool. */
    private static final Map<String, String> CHANGES = Map.of(
            "logic", "logic changed", "ui", "shared UI changed", "khmer", "Khmer text changed");

    private final ToolTestStateRepository states;
    private final ToolTestHistoryRepository history;
    private final ToolTestAttachmentRepository attachments;
    private final TestChecklist checklists;
    private final CategoryTree categoryTree;
    private final VerificationFiles files;
    private final SecurityUtils security;
    private final PaginationMapper paginationMapper;
    private final ObjectMapper mapper;
    private final EntityManager entities;

    @Override
    public PaginationResponse<TestRow> search(TestFilterRequest f) {
        states.addMissingRows();
        f.setToolIds(null);
        // The specification orders the rows, so the pageable carries no sort of its own.
        Pageable bounds = PaginationUtils.createPageable(f);
        Page<ToolTestState> page =
                states.findAll(specification(f), PageRequest.of(bounds.getPageNumber(), bounds.getPageSize()));
        Map<UUID, ToolDefinition> tools = tools(page.getContent());
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(s -> row(s, tools.get(s.getToolId()))).toList());
    }

    @Override
    public TestStats stats(TestFilterRequest f) {
        states.addMissingRows();
        return statistics(specification(f));
    }

    @Override
    public TestDetail detail(UUID toolId) {
        ToolTestState s = state(toolId);
        ToolDefinition tool = tool(toolId);
        List<String> applicable = checklists.applicable(tool);
        Map<String, CheckStatus> stored = checklist(s.getChecklistJson());
        Map<String, CheckStatus> items = new LinkedHashMap<>();
        applicable.forEach(k -> items.put(k, stored.getOrDefault(k, CheckStatus.NOT_TESTED)));
        return new TestDetail(row(s, tool), tool.getVersionLabel(),
                s.getGitCommit() != null ? s.getGitCommit() : s.getAutomatedGitCommit(), items, applicable,
                s.isDraft(), s.getExpected(), s.getActual(), s.getSuggestions(), attachments.existsById(toolId),
                new TestDetail.AutomatedEvidence(s.getAutomatedStatus(), s.getAutomatedSource(),
                        s.getAutomatedNote(), s.getAutomatedTestedAt(), s.getAutomatedGitCommit()));
    }

    @Override
    public List<TestHistoryEntry> history(UUID toolId) {
        tool(toolId);
        return history.findByToolIdOrderByAtDescRecordedAtDesc(toolId).stream()
                .map(h -> new TestHistoryEntry(h.getAt(), h.getSource(), h.getPreviousStatus(), h.getNewStatus(),
                        checklist(h.getChecklistJson()), h.getRemarks(), h.getExpected(), h.getActual(),
                        h.getIssueType(), h.getSeverity(), h.getTestedBy(), h.getToolVersion(), h.getGitCommit(),
                        h.getRetestReason()))
                .toList();
    }

    @Override
    public TestRow review(UUID toolId, ManualReviewRequest request) {
        ToolTestState s = state(toolId);
        if (!Objects.equals(s.getVersion(), request.version())) {
            throw BusinessException.conflict(
                    "Someone else just changed this review. Please reload it and try again.", "CONFLICT");
        }
        ToolDefinition tool = tool(toolId);
        List<String> applicable = checklists.applicable(tool);
        Map<String, CheckStatus> items = checklist(s.getChecklistJson());
        boolean itemHadFailed = items.containsValue(CheckStatus.FAILED);
        if (request.checklist() != null) {
            request.checklist().forEach((key, value) -> {
                if (!TestChecklist.KEYS.contains(key) || value == null) {
                    throw BusinessException.badRequest("Unknown checklist item: " + key);
                }
                items.put(key, value);
            });
        }
        items.keySet().retainAll(applicable);
        TestStatus previous = s.getManualStatus();
        TestStatus status = request.status();
        if (!request.draft()) validate(request, applicable, items);

        TestStatus next = request.draft() ? TestStatus.IN_PROGRESS : status;
        // A failure is resolved only by a pass: an incomplete later review does not remove it.
        if (next != TestStatus.PASSED && (previous == TestStatus.FAILED
                || (itemHadFailed && !items.containsValue(CheckStatus.FAILED)))) {
            next = TestStatus.FAILED;
        }
        s.setManualStatus(next);
        s.setDraft(request.draft());
        s.setChecklistJson(json(items));
        boolean noIssue = !request.draft() && (next == TestStatus.PASSED || next == TestStatus.NOT_TESTED
                || next == TestStatus.NOT_APPLICABLE);
        // The form always sends both choices, so null means "none".
        s.setIssueType(noIssue ? null : clip(request.issueType(), 30));
        s.setSeverity(noIssue ? null : clip(request.severity(), 10));
        s.setExpected(merge(TestStatusRules.redact(request.expected()), s.getExpected()));
        s.setActual(merge(TestStatusRules.redact(request.actual()), s.getActual()));
        s.setRemarks(merge(TestStatusRules.redact(request.remarks()), s.getRemarks()));
        s.setSuggestions(merge(TestStatusRules.redact(request.suggestions()), s.getSuggestions()));

        boolean asksRetest = !request.draft() && status == TestStatus.RETEST_REQUIRED;
        // A flag that is merely sent back unchanged keeps its original reason.
        if (asksRetest || (Boolean.TRUE.equals(request.retestRequired()) && !s.isRetestRequired())) {
            String reason = TestStatusRules.redact(request.remarks());
            s.setRetestAdminReason(clip(reason == null || reason.isBlank() ? ASKED_BY_ADMIN : reason, 500));
        } else if (!Boolean.TRUE.equals(request.retestRequired()) && !request.draft()
                && FINAL_RESULTS.contains(status)) {
            // A person cannot answer for the automated side.
            s.setRetestAdminReason(null);
            s.setRetestManualReason(null);
        }

        String actor = security.currentEmail();
        Instant now = now();
        if (!request.draft()) {
            boolean untested = next == TestStatus.NOT_TESTED;
            s.setTestedBy(untested ? null : actor);
            s.setManualTestedAt(untested ? null : now);
            s.setToolVersion(tool.getVersionLabel());
            s.setGitCommit(s.getAutomatedGitCommit());
            if (status == TestStatus.PASSED) s.setManualFingerprints(s.getAutomatedFingerprints());
        }
        recompute(s);
        record(s, tool.getSlug(), TestSource.MANUAL, previous, next, actor, now, s.getChecklistJson(), true,
                tool.getVersionLabel(), s.getAutomatedGitCommit());
        states.saveAndFlush(s);
        return row(s, tool);
    }

    private void validate(ManualReviewRequest request, List<String> applicable, Map<String, CheckStatus> items) {
        TestStatus status = request.status();
        if (NEEDS_REASON.contains(status)
                && (request.remarks() == null || request.remarks().trim().length() < MIN_REASON)) {
            throw BusinessException.badRequest(
                    "Please explain why in the remarks (at least " + MIN_REASON + " characters).");
        }
        if (status == TestStatus.PASSED) {
            if (!request.confirmedPersonally()) {
                throw BusinessException.badRequest("Confirm that you personally verified this tool.");
            }
            List<String> open = applicable.stream()
                    .filter(k -> {
                        CheckStatus v = items.getOrDefault(k, CheckStatus.NOT_TESTED);
                        return v != CheckStatus.PASSED && v != CheckStatus.NOT_APPLICABLE;
                    })
                    .toList();
            if (!open.isEmpty()) {
                throw BusinessException.badRequest("Some checklist items have not passed yet.", open);
            }
        }
    }

    @Override
    public void attach(UUID toolId, MultipartFile file) {
        tool(toolId);
        if (file.isEmpty() || file.getSize() > MAX_ATTACHMENT_BYTES) {
            throw BusinessException.badRequest("The image must be at most 2 MB.");
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw BusinessException.badRequest("The upload could not be read.");
        }
        String type = imageType(content);
        if (type == null) {
            throw BusinessException.unsupportedMediaType(
                    "Only PNG, JPEG and WebP images are accepted.", "UNSUPPORTED_MEDIA_TYPE");
        }
        attachments.save(new ToolTestAttachment(toolId, type, content, now(), security.currentEmail()));
    }

    /** The type according to the file's own first bytes, never the client's claim. */
    private static String imageType(byte[] b) {
        if (b.length < 12) return null;
        if (b[0] == (byte) 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (b[0] == (byte) 0xFF && b[1] == (byte) 0xD8 && b[2] == (byte) 0xFF) return "image/jpeg";
        if (Arrays.equals(b, 0, 4, "RIFF".getBytes(), 0, 4) && Arrays.equals(b, 8, 12, "WEBP".getBytes(), 0, 4)) {
            return "image/webp";
        }
        return null;
    }

    @Override
    public ToolTestAttachment attachment(UUID toolId) {
        return attachments.findById(toolId)
                .orElseThrow(() -> BusinessException.notFound("No attachment for this tool"));
    }

    @Override
    public TestBulkResult bulk(TestBulkRequest request) {
        states.addMissingRows();
        Set<UUID> ids = new HashSet<>(request.toolIds());
        List<ToolTestState> found = states.findAllById(ids);
        Map<UUID, ToolDefinition> tools = tools(found);
        List<ToolTestState> live = found.stream()
                .filter(s -> !Boolean.TRUE.equals(tools.get(s.getToolId()).getIsDeleted()))
                .toList();
        String actor = security.currentEmail();
        Instant now = now();
        String reason = TestStatusRules.redact(request.reason());
        int processed = 0;
        switch (request.action()) {
            case RUN_AUTOMATED -> {
                try {
                    files.queueTests(live.stream().map(s -> tools.get(s.getToolId()).getSlug()).toList());
                } catch (IllegalArgumentException e) {
                    throw BusinessException.serviceUnavailable(e.getMessage(), "TEST_QUEUE_UNAVAILABLE");
                }
                processed = live.size();
            }
            case RETEST -> {
                for (ToolTestState s : live) {
                    s.setRetestAdminReason(clip(reason == null || reason.isBlank() ? ASKED_BY_ADMIN : reason, 500));
                    recompute(s);
                    ToolDefinition t = tools.get(s.getToolId());
                    record(s, t.getSlug(), TestSource.SYSTEM, s.getManualStatus(), s.getManualStatus(), actor, now,
                            null, false, t.getVersionLabel(), s.getAutomatedGitCommit());
                    processed++;
                }
            }
            case ASSIGN_REVIEW -> {
                for (ToolTestState s : live) {
                    TestStatus previous = s.getManualStatus();
                    if (previous != TestStatus.NOT_TESTED && previous != TestStatus.RETEST_REQUIRED) continue;
                    s.setManualStatus(TestStatus.IN_PROGRESS);
                    recompute(s);
                    ToolDefinition t = tools.get(s.getToolId());
                    record(s, t.getSlug(), TestSource.SYSTEM, previous, TestStatus.IN_PROGRESS, actor, now, null,
                            false, t.getVersionLabel(), s.getAutomatedGitCommit());
                    processed++;
                }
            }
            case SET_PRIORITY -> {
                if (request.priority() == null || request.priority().isEmpty()) {
                    throw BusinessException.badRequest("Choose a priority.");
                }
                for (ToolTestState s : live) {
                    s.setPriority(request.priority());
                    processed++;
                }
            }
        }
        states.flush();
        return new TestBulkResult(processed, ids.size() - processed);
    }

    @Override
    public TestImportResult importEvidence() {
        Path file = files.testEvidence();
        if (file == null) {
            throw BusinessException.notFound("No test evidence file is available on this server");
        }
        JsonNode root;
        try {
            root = mapper.readTree(Files.readAllBytes(file));
        } catch (IOException e) {
            throw BusinessException.badRequest("The test evidence file could not be read");
        }
        states.addMissingRows();
        Map<String, Object[]> slugs = states.toolSlugs().stream()
                .collect(Collectors.toMap(r -> (String) r[1], Function.identity()));
        Map<UUID, ToolTestState> byTool = states.findAll().stream()
                .collect(Collectors.toMap(ToolTestState::getToolId, Function.identity()));
        String actor = security.currentEmail();
        Instant now = now();
        int imported = 0;
        int unchanged = 0;
        int flagged = 0;
        List<String> unknown = new ArrayList<>();
        for (JsonNode entry : root.path("tools")) {
            String slug = entry.path("slug").asText("");
            Object[] known = slugs.get(slug);
            if (known == null) {
                unknown.add(slug);
                continue;
            }
            UUID toolId = (UUID) known[0];
            String version = (String) known[2];
            ToolTestState s = byTool.get(toolId);
            TestStatus status = status(entry.path("status").asText(""));
            Instant testedAt = parse(text(entry, "testedAt"));
            String source = clip(text(entry, "source"), 200);
            String note = clip(TestStatusRules.redact(text(entry, "note")), 2000);
            // The file's commit only stands in for a run: an untested entry must not change with every export.
            String commit = clip(entry.hasNonNull("gitCommit") ? text(entry, "gitCommit")
                    : testedAt == null ? null : text(root, "gitCommit"), 64);
            String prints = fingerprints(entry.path("fingerprints"));
            Instant stored = s.getAutomatedTestedAt();
            Instant effective = testedAt != null ? testedAt : stored;
            TestStatus previous = s.getAutomatedStatus();
            // Only a later test time proves a re-run.
            boolean fresh = testedAt != null && (stored == null || testedAt.isAfter(stored));
            boolean same = status == previous && Objects.equals(effective, stored)
                    && Objects.equals(commit, s.getAutomatedGitCommit())
                    && Objects.equals(source, s.getAutomatedSource()) && Objects.equals(note, s.getAutomatedNote())
                    && Objects.equals(prints, s.getAutomatedFingerprints());
            boolean older = stored != null && testedAt != null && testedAt.isBefore(stored);
            // A failure is only improved on by a later run.
            boolean unproven = status != null && severity(status) < severity(previous)
                    && !(fresh && FINAL_RESULTS.contains(status));
            if (status == null || same || older || unproven) {
                unchanged++;
                continue;
            }
            List<String> manualChanges = s.getManualStatus() == TestStatus.PASSED
                    ? changed(s.getManualFingerprints(), prints) : List.of();
            // A pass not re-run since its own logic or text changed proves nothing. The shared UI
            // fingerprint never invalidates automated results.
            List<String> autoChanges = !fresh && previous == TestStatus.PASSED && status == TestStatus.PASSED
                    ? changed(s.getAutomatedFingerprints(), prints).stream().filter(k -> !k.equals("ui")).toList()
                    : List.of();

            s.setAutomatedStatus(status);
            s.setAutomatedTestedAt(effective);
            s.setAutomatedSource(source);
            s.setAutomatedNote(note);
            s.setAutomatedGitCommit(commit);
            s.setAutomatedFingerprints(prints);
            if (s.getManualStatus() == TestStatus.PASSED && s.getManualFingerprints() == null) {
                s.setManualFingerprints(prints);
            }
            if (fresh && FINAL_RESULTS.contains(status)) s.setRetestAutoReason(null);
            boolean flag = false;
            if (status == TestStatus.RETEST_REQUIRED) s.setRetestAutoReason(RERUN_REQUESTED);
            if (!autoChanges.isEmpty()) {
                String reason = "Since the automated pass: " + described(autoChanges);
                flag = !reason.equals(s.getRetestAutoReason());
                s.setRetestAutoReason(reason);
            }
            if (!manualChanges.isEmpty()) {
                String reason = "Since the manual pass: " + described(manualChanges);
                flag |= !reason.equals(s.getRetestManualReason());
                s.setRetestManualReason(reason);
            }
            recompute(s);
            history.save(ToolTestHistory.builder().toolId(toolId).slug(slug)
                    .at(testedAt != null ? testedAt : now).recordedAt(now).source(TestSource.AUTOMATED)
                    .previousStatus(previous).newStatus(status).remarks(note).testedBy(source)
                    .toolVersion(version).gitCommit(commit).build());
            if (flag) {
                record(s, slug, TestSource.SYSTEM, s.getManualStatus(), s.getManualStatus(), actor, now, null, false,
                        version, commit);
                flagged++;
            }
            imported++;
        }
        states.flush();
        return new TestImportResult(imported, unchanged, unknown, flagged);
    }

    @Override
    public byte[] exportCsv(TestFilterRequest f) {
        states.addMissingRows();
        Specification<ToolTestState> spec = specification(f);
        List<ToolTestState> matching = states.findAll(spec);
        Map<UUID, ToolDefinition> tools = tools(matching);
        TestCsv csv = new TestCsv();
        List<Object> header = new ArrayList<>(List.of("Tool ID", "Slug", "Name", "Category", "Subcategory", "Group",
                "Strategy", "Tool status", "Automated status", "Manual status", "Overall status", "Retest required",
                "Retest reason", "Last tested", "Tested by", "Issue type", "Severity", "Priority", "Expected",
                "Actual", "Remarks", "Suggestions", "Tool version", "Git commit", "Automated source",
                "Automated note", "Automated tested at"));
        header.addAll(TestChecklist.KEYS);
        csv.line(header);
        for (ToolTestState s : matching) {
            ToolDefinition t = tools.get(s.getToolId());
            TestRow r = row(s, t);
            List<Object> line = new ArrayList<>(Arrays.asList(r.toolId(), r.slug(), r.name(), r.categoryName(),
                    r.subcategoryName(), r.groupName(), r.strategy(), r.toolStatus(), r.automatedStatus(),
                    r.manualStatus(), r.overallStatus(), r.retestRequired(), r.retestReason(), r.lastTestedAt(),
                    r.testedBy(), r.issueType(), r.severity(), r.priority(), s.getExpected(), s.getActual(),
                    r.remarks(), s.getSuggestions(), t.getVersionLabel(), s.getGitCommit(), s.getAutomatedSource(),
                    s.getAutomatedNote(), s.getAutomatedTestedAt()));
            Map<String, CheckStatus> items = checklist(s.getChecklistJson());
            Set<String> applicable = new HashSet<>(checklists.applicable(t));
            TestChecklist.KEYS.forEach(k -> line.add(applicable.contains(k)
                    ? items.getOrDefault(k, CheckStatus.NOT_TESTED) : CheckStatus.NOT_APPLICABLE));
            csv.line(line);
        }
        return csv.bytes();
    }

    // ─── Helpers ─────────────────────────────────────────────────────────────

    private Specification<ToolTestState> specification(TestFilterRequest f) {
        CategoryTree.Snapshot snap = categoryTree.load();
        List<Set<UUID>> nodes = new ArrayList<>();
        addNode(nodes, snap, f.getCategorySlug(), 0);
        addNode(nodes, snap, f.getSubcategorySlug(), 1);
        return ToolTestSpecification.filter(f, nodes);
    }

    private static void addNode(List<Set<UUID>> nodes, CategoryTree.Snapshot snap, String slug, int level) {
        if (slug == null || slug.isBlank()) return;
        ToolCategory n = snap.bySlug(slug);
        nodes.add(n == null || n.getLevel() != level ? Set.of() : snap.subtreeIds(n.getId()));
    }

    /** One grouped query, so the counters always agree with the listing's filters. */
    private TestStats statistics(Specification<ToolTestState> spec) {
        CriteriaBuilder cb = entities.getCriteriaBuilder();
        CriteriaQuery<Tuple> query = cb.createTupleQuery();
        Root<ToolTestState> root = query.from(ToolTestState.class);
        query.where(spec.toPredicate(root, query, cb));
        query.multiselect(root.get("automatedStatus"), root.get("manualStatus"), root.get("overallStatus"),
                root.get("retestRequired"), cb.count(root));
        query.groupBy(root.get("automatedStatus"), root.get("manualStatus"), root.get("overallStatus"),
                root.get("retestRequired"));
        long total = 0, autoPassed = 0, autoFailed = 0, autoDone = 0, passed = 0, failed = 0, untested = 0,
                progress = 0, retest = 0, blocked = 0, verified = 0;
        for (Tuple t : entities.createQuery(query).getResultList()) {
            TestStatus auto = t.get(0, TestStatus.class);
            TestStatus manual = t.get(1, TestStatus.class);
            OverallStatus overall = t.get(2, OverallStatus.class);
            boolean again = t.get(3, Boolean.class);
            // Counts the same tools as the RETEST_REQUIRED quick filter.
            boolean rerun = again || auto == TestStatus.RETEST_REQUIRED;
            long n = t.get(4, Long.class);
            total += n;
            if (auto == TestStatus.PASSED) autoPassed += n;
            if (auto == TestStatus.FAILED) autoFailed += n;
            if (auto != TestStatus.NOT_TESTED && auto != TestStatus.IN_PROGRESS
                    && auto != TestStatus.RETEST_REQUIRED) autoDone += n;
            if (manual == TestStatus.PASSED) passed += n;
            if (manual == TestStatus.FAILED) failed += n;
            if (manual == TestStatus.NOT_TESTED) untested += n;
            if (manual == TestStatus.IN_PROGRESS) progress += n;
            if (rerun) retest += n;
            if (overall == OverallStatus.BLOCKED) blocked += n;
            if (overall == OverallStatus.FULLY_VERIFIED) verified += n;
        }
        TestFilterRequest mine = new TestFilterRequest();
        mine.setQuickFilter("NEED_MY_REVIEW");
        long needReview = states.count(spec.and(ToolTestSpecification.filter(mine, List.of())));
        long reviewed = states.count(spec.and(ToolTestSpecification.reviewed())
                .and((r, q, c) -> r.get("manualStatus").in(FINAL_RESULTS.stream()
                        .filter(v -> v != TestStatus.BLOCKED).toList())));
        return new TestStats(total, autoPassed, autoFailed, passed, failed, untested, progress, retest, blocked,
                verified, needReview, percent(autoDone, total), percent(reviewed, total),
                percent(verified, total));
    }

    private static double percent(long part, long total) {
        return total == 0 ? 0 : Math.floor(part * 1000.0 / total) / 10;
    }

    private ToolTestState state(UUID toolId) {
        states.addMissingRows();
        tool(toolId);
        return states.findById(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
    }

    private ToolDefinition tool(UUID toolId) {
        return states.findTools(List.of(toolId)).stream()
                .filter(t -> !Boolean.TRUE.equals(t.getIsDeleted()))
                .findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
    }

    private Map<UUID, ToolDefinition> tools(List<ToolTestState> list) {
        if (list.isEmpty()) return new HashMap<>();
        return states.findTools(list.stream().map(ToolTestState::getToolId).toList()).stream()
                .collect(Collectors.toMap(ToolDefinition::getId, Function.identity()));
    }

    private static TestRow row(ToolTestState s, ToolDefinition t) {
        return new TestRow(t.getId(), t.getSlug(), t.getName(), t.getCategory().getName(),
                t.getSubcategory().getName(), t.getGroup() == null ? null : t.getGroup().getName(), t.getStrategy(),
                t.getStatus(), t.getCreatedAt(), s.getAutomatedStatus(), s.getManualStatus(), s.getOverallStatus(),
                s.isRetestRequired(), s.getRetestReason(), s.getLastTestedAt(), s.getTestedBy(), s.getIssueType(),
                s.getSeverity(), s.getRemarks(), s.getPriority(), s.getVersion());
    }

    private void recompute(ToolTestState s) {
        String reasons = java.util.stream.Stream.of(
                        s.getRetestAdminReason(), s.getRetestManualReason(), s.getRetestAutoReason())
                .filter(Objects::nonNull)
                .collect(Collectors.joining("; "));
        s.setRetestRequired(!reasons.isEmpty());
        s.setRetestReason(reasons.isEmpty() ? null : reasons);
        s.setOverallStatus(TestStatusRules.overall(s.getAutomatedStatus(), s.getManualStatus(),
                s.isRetestRequired(), checklist(s.getChecklistJson()).values()));
        Instant manual = s.getManualTestedAt();
        Instant auto = s.getAutomatedStatus() == TestStatus.NOT_TESTED ? null : s.getAutomatedTestedAt();
        s.setLastTestedAt(manual == null || (auto != null && auto.isAfter(manual)) ? auto : manual);
    }

    private void record(ToolTestState s, String slug, TestSource source, TestStatus previous, TestStatus next,
            String actor, Instant at, String checklistJson, boolean withTexts, String version, String commit) {
        history.save(ToolTestHistory.builder()
                .toolId(s.getToolId()).slug(slug).at(at).recordedAt(at).source(source)
                .previousStatus(previous).newStatus(next)
                .checklistJson(checklistJson)
                .remarks(withTexts ? s.getRemarks() : null)
                .expected(withTexts ? s.getExpected() : null)
                .actual(withTexts ? s.getActual() : null)
                .issueType(withTexts ? s.getIssueType() : null)
                .severity(withTexts ? s.getSeverity() : null)
                .testedBy(actor).toolVersion(version).gitCommit(commit)
                .retestReason(s.getRetestReason())
                .build());
    }

    /** How bad an unresolved result is; a better one needs proof. */
    private static int severity(TestStatus status) {
        return switch (status) {
            case FAILED -> 3;
            case BLOCKED -> 2;
            case PARTIAL -> 1;
            default -> 0;
        };
    }

    private static String described(List<String> keys) {
        return keys.stream().map(CHANGES::get).collect(Collectors.joining(", "));
    }

    private Map<String, CheckStatus> checklist(String json) {
        if (json == null) return new LinkedHashMap<>();
        try {
            return mapper.readValue(json, new TypeReference<LinkedHashMap<String, CheckStatus>>() {});
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored checklist is not readable", e);
        }
    }

    private String json(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String text(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asText() : null;
    }

    private String fingerprints(JsonNode node) {
        if (!node.isObject()) return null;
        Map<String, String> prints = new LinkedHashMap<>();
        for (String key : List.of("logic", "ui", "khmer")) {
            if (node.hasNonNull(key)) prints.put(key, clip(node.get(key).asText(), 200));
        }
        return prints.isEmpty() ? null : json(prints);
    }

    /** Which fingerprints present on both sides differ. */
    private List<String> changed(String before, String after) {
        if (before == null || after == null) return List.of();
        try {
            JsonNode a = mapper.readTree(before);
            JsonNode b = mapper.readTree(after);
            return List.of("logic", "ui", "khmer").stream()
                    .filter(k -> a.has(k) && b.has(k) && !a.get(k).equals(b.get(k)))
                    .toList();
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored fingerprints are not readable", e);
        }
    }

    private static TestStatus status(String value) {
        return Arrays.stream(TestStatus.values()).filter(s -> s.name().equals(value)).findFirst().orElse(null);
    }

    private static Instant parse(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return OffsetDateTime.parse(value).toInstant().truncatedTo(ChronoUnit.MILLIS);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static Instant now() {
        return Instant.now().truncatedTo(ChronoUnit.MILLIS);
    }

    /** null keeps the stored value, an empty string clears it. */
    private static String merge(String requested, String stored) {
        if (requested == null) return stored;
        return requested.isBlank() ? null : requested.trim();
    }

    private static String clip(String value, int max) {
        if (value == null || value.isBlank()) return null;
        String v = value.trim();
        return v.length() <= max ? v : v.substring(0, max);
    }
}
