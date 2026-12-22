package com.shadowtools.features.masterdata.component;

import com.shadowtools.features.masterdata.component.ToolStrategies;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.masterdata.component.CatalogCategorySeeder;
import com.shadowtools.features.masterdata.component.CatalogPruner;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.repository.ToolTranslationRepository;
import lombok.RequiredArgsConstructor;
import lombok.Value;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.StreamSupport;

/**
 * Loads the curated platform registry idempotently on startup across 15 core categories and 146
 * flagship tools.
 */
@Component
@Order(0)
@RequiredArgsConstructor
@Slf4j
public class CatalogSyncService implements ApplicationRunner {

    private static final String PDF_CATEGORY = "cat_pdf";
    private static final String FREE_API_SLUG = "free-api";
    private static final String DEVELOPER_CATEGORY = "cat_dev";
    private static final String SLUG_FIELD = "slug";
    private static final String CODE_FIELD = "code";
    private static final String NAME_FIELD = "name";
    private static final String SHORT_DESCRIPTION_FIELD = "shortDescription";
    private static final String KHMER_NAME_FIELD = "khName";
    private static final String KHMER_DESCRIPTION_FIELD = "khShortDesc";
    private static final String STATUS_FIELD = "status";
    private static final String STRATEGY_FIELD = "strategy";
    private static final String ENGINE_FIELD = "engineCode";
    private static final String DEFINITION_FIELD = "definition";
    private static final int EXTRA_PDF_START_ORDER = 300;

    private static final String FREE_API_REGISTRY = "catalog/free-api.json";
    private static final String DEVELOPER_LABEL = "Developer Tool";

    @Value
    private static class Registry {
        String category;
        String resource;
        String label;
    }

    private static final List<Registry> REGISTRIES =
            List.of(
                    new Registry("cat_image", "catalog/image-tools.json", "Image Tool"),
                    new Registry(
                            DEVELOPER_CATEGORY, "catalog/developer-tools.json", DEVELOPER_LABEL),
                    new Registry(DEVELOPER_CATEGORY, FREE_API_REGISTRY, DEVELOPER_LABEL),
                    new Registry("cat_text", "catalog/text-tools.json", "Text Tool"),
                    new Registry("cat_file", "catalog/file-archive-tools.json", "File Tool"),
                    new Registry("cat_office", "catalog/document-office-tools.json", "Office Tool"),
                    new Registry("cat_data", "catalog/data-csv-tools.json", "Data Tool"),
                    new Registry("cat_qr", "catalog/qr-barcode-tools.json", "QR Tool"),
                    new Registry("cat_calc", "catalog/calculator-tools.json", "Calculator Tool"),
                    new Registry("cat_time", "catalog/date-time-tools.json", "Time Tool"),
                    new Registry("cat_unit", "catalog/unit-conversion-tools.json", "Unit Tool"),
                    new Registry("cat_color", "catalog/color-tools.json", "Color Tool"),
                    new Registry(
                            "cat_security", "catalog/security-privacy-tools.json", "Security Tool"),
                    new Registry("cat_audio", "catalog/audio-tools.json", "Audio Tool"),
                    new Registry("cat_json", "catalog/json-tools.json", "JSON Tool"),
                    new Registry("cat_video", "catalog/video-tools.json", "Video Tool"));

    private final CatalogCategorySeeder categorySeeder;
    private final CatalogPruner pruner;
    private final ToolDefinitionRepository toolRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final ObjectMapper mapper;
    private final Environment env;
    private final ToolContentSeeder toolContentSeeder;

    // Start-up caches: the whole registry is preloaded once so the sync does not issue ~6,000
    // single-row SELECTs / merges.
    private final Map<String, ToolDefinition> toolsByCode = new HashMap<>();
    private final Map<String, ToolDefinition> toolsBySlug = new HashMap<>();
    private final Map<String, ToolTranslation> toolTranslations = new HashMap<>();

    private static final Map<String, String> PHASE2_DEFINITIONS =
            Map.of(
                    "pdf-to-png",
                            "{\"files\":{\"label\":\"PDF"
                                + " file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[{\"name\":\"dpi\",\"label\":\"DPI\",\"type\":\"select\",\"default\":\"150\",\"options\":[{\"value\":\"72\",\"label\":\"72"
                                + " DPI\"},{\"value\":\"150\",\"label\":\"150"
                                + " DPI\"},{\"value\":\"300\",\"label\":\"300"
                                + " DPI\"}]}],\"output\":\"png|zip\"}",
                    "png-to-pdf",
                            "{\"files\":{\"label\":\"PNG"
                                + " images\",\"accept\":[\".png\"],\"min\":1,\"max\":50},\"options\":[{\"name\":\"page_size\",\"label\":\"Page"
                                + " size\",\"type\":\"select\",\"default\":\"A4\",\"options\":[{\"value\":\"A4\",\"label\":\"A4\"},{\"value\":\"Letter\",\"label\":\"Letter\"},{\"value\":\"fit\",\"label\":\"Fit"
                                + " image\"}]}],\"output\":\"pdf\"}");

    /** Synchronizes the curated catalog in one startup transaction. */
    @Override
    @Transactional
    public void run(ApplicationArguments args) throws IOException {
        preload();
        Map<String, ToolCategory> cats = categorySeeder.seedCategories();

        Map<String, ToolDefinition> bySlug = new HashMap<>();
        ToolCategory pdfCategory = cats.get(PDF_CATEGORY);
        int newTools = syncPdfMaster(pdfCategory, bySlug);
        newTools += syncExtraPdfTools(pdfCategory, bySlug);
        newTools += syncRegistries(cats, bySlug);

        toolRepository.flush();
        pruner.pruneRemovedTools(bySlug.keySet());
        pruner.removeLegacyCategories(cats.get(PDF_CATEGORY), cats.values());
        if (!env.acceptsProfiles(Profiles.of("test"))) {
            toolContentSeeder.seedAll(bySlug.values());
        }
        log.info(
                "Catalog synced: {} categories, {} tools ({} new)",
                cats.size(),
                bySlug.size(),
                newTools);
    }

    private int syncPdfMaster(ToolCategory pdfCategory, Map<String, ToolDefinition> bySlug)
            throws IOException {
        // Load baseline 25 PDF tool definitions from tools.json (only cat_pdf entries)
        JsonNode tools = read("catalog/tools.json");
        Map<String, JsonNode> baselineBySlug = new HashMap<>();
        for (JsonNode t : tools) {
            if (PDF_CATEGORY.equals(t.path("categoryId").asText())) {
                baselineBySlug.put(t.path(SLUG_FIELD).asText(), t);
            }
        }

        JsonNode pdfMaster = read("catalog/pdf-master-243.json");
        int newTools = 0;

        for (JsonNode p : pdfMaster) {
            String code = p.path(CODE_FIELD).asText();
            String slug = p.path(SLUG_FIELD).asText();
            ToolStatus st =
                    ToolStatus.valueOf(p.path(STATUS_FIELD).asText(ToolStatus.PLANNED.name()));
            boolean archived = p.path("archived").asBoolean(false);
            String engineCode =
                    p.path(ENGINE_FIELD).isNull() ? null : p.path(ENGINE_FIELD).asText();

            String strategy =
                    p.path(STRATEGY_FIELD).isNull() || p.path(STRATEGY_FIELD).asText("").isBlank()
                            ? null
                            : p.path(STRATEGY_FIELD).asText();

            ToolDefinition td = toolsByCode.get(code);
            boolean isNew = td == null;
            if (isNew) {
                td = new ToolDefinition();
                td.setCode(code);
                td.setName(p.path(NAME_FIELD).asText());
                td.setSlug(slug);
                td.setStrategy(strategy != null ? strategy : ToolStrategies.SERVER_WORKER);
                td.setSortOrder(p.path("sortOrder").asInt());
                td.setStatus(st);
                td.setEnabled(!archived);
                td.setPublished(st.isUsable() && !archived);
                if (strategy != null) {
                    td.setStrategy(strategy);
                }
                td.setArchived(archived);
                td.setEngineCode(engineCode);
                if (PHASE2_DEFINITIONS.containsKey(slug)) {
                    td.setDefinitionJson(PHASE2_DEFINITIONS.get(slug));
                } else if (baselineBySlug.containsKey(slug)) {
                    applyBaselineJson(td, baselineBySlug.get(slug));
                }
                newTools++;
            } else {
                if (PHASE2_DEFINITIONS.containsKey(slug) && td.getStatus() == ToolStatus.PLANNED) {
                    td.setStatus(st);
                    td.setPublished(true);
                    td.setEnabled(true);
                    td.setEngineCode(engineCode);
                    td.setDefinitionJson(PHASE2_DEFINITIONS.get(slug));
                } else if (td.getStatus() == ToolStatus.IMPLEMENTED && st == ToolStatus.READY) {
                    td.setStatus(ToolStatus.READY);
                    td.setEngineCode(engineCode);
                } else if (td.getStatus() == ToolStatus.BLOCKED
                        && st == ToolStatus.ENGINE_UNAVAILABLE) {
                    td.setStatus(ToolStatus.ENGINE_UNAVAILABLE);
                    td.setEngineCode(engineCode);
                }
                if (td.getDefinitionJson() == null && baselineBySlug.containsKey(slug)) {
                    applyBaselineJson(td, baselineBySlug.get(slug));
                }
                if (strategy != null) {
                    td.setStrategy(strategy);
                }
                td.setArchived(archived);
                if (archived) {
                    td.setPublished(false);
                    td.setEnabled(false);
                }
            }
            td.setCategory(pdfCategory);
            td.setGroup(null);

            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            String khName =
                    p.path(KHMER_NAME_FIELD).isNull()
                            ? null
                            : p.path(KHMER_NAME_FIELD).asText(null);
            String khDesc =
                    p.path(KHMER_DESCRIPTION_FIELD).isNull()
                            ? null
                            : p.path(KHMER_DESCRIPTION_FIELD).asText(null);
            ensureToolTranslations(saved, khName, khDesc);
        }

        linkMergedTools(pdfMaster, bySlug);
        return newTools;
    }

    private void linkMergedTools(JsonNode pdfMaster, Map<String, ToolDefinition> bySlug) {
        // Wire mergedInto pointers for remaining archived/consolidated entries
        for (JsonNode p : pdfMaster) {
            String slug = p.path(SLUG_FIELD).asText();
            if (!p.path("mergedIntoSlug").isNull()) {
                String targetSlug = p.path("mergedIntoSlug").asText();
                ToolDefinition src = bySlug.get(slug);
                ToolDefinition tgt = bySlug.get(targetSlug);
                if (src != null
                        && tgt != null
                        && (src.getMergedInto() == null
                                || !src.getMergedInto().getId().equals(tgt.getId()))) {
                    src.setMergedInto(tgt);
                    persist(src);
                }
            }
        }
    }

    private int syncExtraPdfTools(ToolCategory pdfCategory, Map<String, ToolDefinition> bySlug)
            throws IOException {
        // Sync all Phase 3 implemented & AI-configured PDF tools from pdf-platform-extra.json
        JsonNode extraTools = read("catalog/pdf-platform-extra.json");
        int extraOrder = EXTRA_PDF_START_ORDER;
        int newTools = 0;
        for (JsonNode e : extraTools) {
            String slug = e.path(SLUG_FIELD).asText();
            String code = e.path(CODE_FIELD).asText();
            ToolStatus st =
                    ToolStatus.valueOf(e.path(STATUS_FIELD).asText(ToolStatus.READY.name()));
            String strategy = e.path(STRATEGY_FIELD).asText(ToolStrategies.SERVER_WORKER);
            String engineCode = e.path(ENGINE_FIELD).asText(slug);

            ToolDefinition td = toolsBySlug.get(slug);
            if (td == null) {
                td = codeOrNew(code);
                if (td.getCode() == null) td.setCode(code);
                td.setSlug(slug);
                td.setSortOrder(extraOrder++);
                newTools++;
            }
            td.setCategory(pdfCategory);
            td.setGroup(null);
            td.setName(e.path(NAME_FIELD).asText());
            td.setShortDescription(e.path(SHORT_DESCRIPTION_FIELD).asText(null));
            td.setStrategy(strategy);
            td.setEngineCode(engineCode);
            td.setStatus(st);
            td.setEnabled(true);
            td.setPublished(st.isUsable());
            td.setArchived(false);
            td.setMergedInto(null);
            td.setSeoTitle(e.path(NAME_FIELD).asText() + " Online - Free PDF Tool | ShadowTools");
            td.setSeoDescription(e.path(SHORT_DESCRIPTION_FIELD).asText(null));
            td.setDefinitionJson(mapper.writeValueAsString(e.path(DEFINITION_FIELD)));
            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            ensureToolTranslations(
                    saved,
                    e.path(KHMER_NAME_FIELD).asText(null),
                    e.path(KHMER_DESCRIPTION_FIELD).asText(null));
        }

        return newTools;
    }

    private int syncRegistries(Map<String, ToolCategory> cats, Map<String, ToolDefinition> bySlug)
            throws IOException {
        int newTools = 0;
        for (Registry registry : REGISTRIES) {
            // Preserve admin edits to the Free API listing once it has been seeded.
            if (FREE_API_REGISTRY.equals(registry.getResource())
                    && toolsBySlug.containsKey(FREE_API_SLUG)) {
                bySlug.put(FREE_API_SLUG, toolsBySlug.get(FREE_API_SLUG));
            } else {
                newTools +=
                        syncRegistryTools(
                                cats.get(registry.getCategory()),
                                registry.getResource(),
                                registry.getLabel(),
                                bySlug);
            }
        }
        return newTools;
    }

    /**
     * Loads every existing tool / translation once (inside the sync transaction they stay managed,
     * so unchanged rows cost no SQL).
     */
    private void preload() {
        toolsByCode.clear();
        toolsBySlug.clear();
        toolTranslations.clear();
        List<ToolDefinition> all = new ArrayList<>(toolRepository.findAll());
        for (ToolDefinition t : all) {
            if (t.getCode() != null) toolsByCode.put(t.getCode(), t);
        }
        // same winner as the former "where slug = ? and is_deleted = false order by sort_order"
        // query
        all.sort(
                Comparator.comparing(
                        ToolDefinition::getSortOrder,
                        Comparator.nullsLast(Comparator.naturalOrder())));
        for (ToolDefinition t : all) {
            if (!Boolean.TRUE.equals(t.getIsDeleted()) && t.getSlug() != null)
                toolsBySlug.putIfAbsent(t.getSlug(), t);
        }
        for (ToolTranslation tr : toolTranslationRepository.findAll()) {
            toolTranslations.put(tr.getTool().getId() + "|" + tr.getLocale(), tr);
        }
    }

    private ToolDefinition codeOrNew(String code) {
        ToolDefinition t = toolsByCode.get(code);
        return t != null ? t : new ToolDefinition();
    }

    /**
     * Saves a tool only when it is new (or when there is no surrounding transaction, where entities
     * are detached). Inside the sync transaction an existing row is managed, so Hibernate's dirty
     * check writes exactly the changed columns and nothing for unchanged tools.
     */
    private ToolDefinition persist(ToolDefinition td) {
        ToolDefinition saved = td;
        if (td.getId() == null || !TransactionSynchronizationManager.isActualTransactionActive())
            saved = toolRepository.save(td);
        if (saved.getCode() != null) toolsByCode.put(saved.getCode(), saved);
        if (saved.getSlug() != null) toolsBySlug.put(saved.getSlug(), saved);
        return saved;
    }

    private static boolean inTx() {
        return TransactionSynchronizationManager.isActualTransactionActive();
    }

    /**
     * Loads a self-contained tool registry file (READY, enabled, published SERVER_WORKER tools)
     * into one category. Idempotent.
     */
    private int syncRegistryTools(
            ToolCategory category,
            String resource,
            String label,
            Map<String, ToolDefinition> bySlug)
            throws IOException {
        if (category == null) return 0;
        int created = 0;
        for (JsonNode e : read(resource)) {
            String slug = e.path(SLUG_FIELD).asText();
            String code = e.path(CODE_FIELD).asText();
            ToolStatus st =
                    ToolStatus.valueOf(e.path(STATUS_FIELD).asText(ToolStatus.READY.name()));

            ToolDefinition td = toolsBySlug.get(slug);
            if (td == null) {
                td = codeOrNew(code);
                if (td.getCode() == null) td.setCode(code);
                td.setSlug(slug);
                created++;
            }
            td.setCategory(category);
            td.setGroup(null);
            td.setName(e.path(NAME_FIELD).asText());
            td.setShortDescription(e.path(SHORT_DESCRIPTION_FIELD).asText(null));
            td.setLimitations(e.path("limitations").asText(null));
            td.setStrategy(e.path(STRATEGY_FIELD).asText(ToolStrategies.SERVER_WORKER));
            td.setEngineCode(e.path(ENGINE_FIELD).asText(slug));
            td.setStatus(st);
            td.setSortOrder(e.path("sortOrder").asInt());
            td.setEnabled(true);
            td.setPublished(st.isUsable());
            td.setArchived(false);
            td.setMergedInto(null);
            td.setSeoTitle(
                    e.hasNonNull("seoTitle")
                            ? e.path("seoTitle").asText() + " | ShadowTools"
                            : e.path(NAME_FIELD).asText()
                                    + " Online - Free "
                                    + label
                                    + " | ShadowTools");
            td.setSeoDescription(
                    e.hasNonNull("seoDescription")
                            ? e.path("seoDescription").asText()
                            : e.path(SHORT_DESCRIPTION_FIELD).asText(null));
            if (e.path("keywords").isArray())
                td.setKeywords(
                        String.join(
                                ",",
                                StreamSupport.stream(e.path("keywords").spliterator(), false)
                                        .map(JsonNode::asText)
                                        .toList()));
            if (e.path("related").isArray())
                td.setRelatedSlugs(
                        String.join(
                                ",",
                                StreamSupport.stream(e.path("related").spliterator(), false)
                                        .map(JsonNode::asText)
                                        .toList()));
            td.setDefinitionJson(mapper.writeValueAsString(e.path(DEFINITION_FIELD)));
            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            ensureToolTranslations(
                    saved,
                    e.path(KHMER_NAME_FIELD).asText(null),
                    e.path(KHMER_DESCRIPTION_FIELD).asText(null));
        }
        return created;
    }

    private void applyBaselineJson(ToolDefinition td, JsonNode t) {
        td.setShortDescription(t.path(SHORT_DESCRIPTION_FIELD).asText(null));
        td.setLimitations(t.path("limitations").asText(null));
        td.setSeoTitle(t.path("seoTitle").asText(null));
        td.setSeoDescription(t.path("seoDescription").asText(null));
        td.setKeywords(t.path("keywords").asText(null));
        td.setRelatedSlugs(
                String.join(
                        ",",
                        StreamSupport.stream(t.path("related").spliterator(), false)
                                .map(JsonNode::asText)
                                .toList()));
        try {
            td.setDefinitionJson(mapper.writeValueAsString(t));
        } catch (JsonProcessingException e) {
            log.warn(
                    "Could not serialise definition for tool {}: {}", td.getSlug(), e.getMessage());
        }
    }

    private void ensureToolTranslations(ToolDefinition t, String khName, String khDesc) {
        ToolTranslation en = toolTranslations.get(t.getId() + "|en");
        boolean enNew = en == null;
        if (enNew) en = new ToolTranslation();
        en.setTool(t);
        en.setLocale("en");
        en.setName(t.getName());
        en.setShortDescription(t.getShortDescription());
        en.setSeoTitle(t.getSeoTitle());
        en.setSeoDescription(t.getSeoDescription());
        en.setKeywords(t.getKeywords());
        en.setNeedsReview(false);
        if (enNew || !inTx()) {
            en = toolTranslationRepository.save(en);
            toolTranslations.put(t.getId() + "|en", en);
        }

        ToolTranslation kh = toolTranslations.get(t.getId() + "|kh");
        boolean khNew = kh == null;
        if (khNew) kh = new ToolTranslation();
        kh.setTool(t);
        kh.setLocale("kh");
        if (khName != null && !khName.isBlank()) {
            kh.setName(khName);
            kh.setShortDescription(khDesc);
            kh.setNeedsReview(false);
        } else {
            kh.setName(null);
            kh.setShortDescription(null);
            kh.setNeedsReview(true);
        }
        if (khNew || !inTx()) {
            kh = toolTranslationRepository.save(kh);
            toolTranslations.put(t.getId() + "|kh", kh);
        }
    }

    private JsonNode read(String path) throws IOException {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return mapper.readTree(in);
        }
    }
}
