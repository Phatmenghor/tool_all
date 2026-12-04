package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.enums.catalog.ToolTier;
import com.shadowtools.features.catalog.models.CategoryTranslation;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolContentSection;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolFaq;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.features.catalog.repository.CategoryTranslationRepository;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolContentSectionRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.repository.ToolFaqRepository;
import com.shadowtools.features.catalog.repository.ToolTranslationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.StreamSupport;

/**
 * Loads the PDF-only platform registry (15 PDF categories + PDF tool definitions) idempotently on startup.
 */
@Component
@Order(0)
@RequiredArgsConstructor
@Slf4j
public class CatalogSyncService implements ApplicationRunner {

    private final ToolCategoryRepository categoryRepository;
    private final ToolDefinitionRepository toolRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final ToolContentSectionRepository sectionRepository;
    private final ToolFaqRepository faqRepository;
    private final ObjectMapper mapper;
    private final JdbcTemplate jdbc;
    private final Environment env;

    private record CategorySeed(String code, String slug, String name, String khName, String icon, String desc, String khDesc, int order, int planned) {}

    private static final List<CategorySeed> PDF_CATEGORIES = List.of(
            new CategorySeed("cat_pdf", "pdf-tools", "PDF Tools", "ឧបករណ៍ PDF", "FileText", "All-in-one online PDF tools to merge, split, compress, convert, edit, OCR, and sign PDF files.", "ឧបករណ៍ PDF គ្រប់មុខសម្រាប់បញ្ចូល បំបែក បង្រួម បំលែង កែសម្រួល OCR និងចុះហត្ថលេខា។", 1, 187)
    );

    private static final Set<String> RESTORED_ARCHIVED_SLUGS = Set.of("compare-pdf-text", "compare-pdf-pages-visually", "pdfa-converter");
    private static final Set<String> INFO_VALIDATION_SLUGS = Set.of("pdf-metadata-viewer", "pdf-information-viewer");

    private static final Map<String, String> PHASE2_DEFINITIONS = Map.of(
            "pdf-to-png", "{\"files\":{\"label\":\"PDF file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[{\"name\":\"dpi\",\"label\":\"DPI\",\"type\":\"select\",\"default\":\"150\",\"options\":[{\"value\":\"72\",\"label\":\"72 DPI\"},{\"value\":\"150\",\"label\":\"150 DPI\"},{\"value\":\"300\",\"label\":\"300 DPI\"}]}],\"output\":\"png|zip\"}",
            "png-to-pdf", "{\"files\":{\"label\":\"PNG images\",\"accept\":[\".png\"],\"min\":1,\"max\":50},\"options\":[{\"name\":\"page_size\",\"label\":\"Page size\",\"type\":\"select\",\"default\":\"A4\",\"options\":[{\"value\":\"A4\",\"label\":\"A4\"},{\"value\":\"Letter\",\"label\":\"Letter\"},{\"value\":\"fit\",\"label\":\"Fit image\"}]}],\"output\":\"pdf\"}",
            "extract-pdf-text", "{\"files\":{\"label\":\"PDF file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[{\"name\":\"pages\",\"label\":\"Pages (optional)\",\"type\":\"pageRange\"}],\"output\":\"json\"}",
            "remove-pdf-metadata", "{\"files\":{\"label\":\"PDF file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[],\"output\":\"pdf\"}",
            "reverse-pdf-pages", "{\"files\":{\"label\":\"PDF file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[],\"output\":\"pdf\"}",
            "convert-pdf-to-grayscale", "{\"files\":{\"label\":\"PDF file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[{\"name\":\"dpi\",\"label\":\"DPI\",\"type\":\"select\",\"default\":\"150\",\"options\":[{\"value\":\"72\",\"label\":\"72 DPI\"},{\"value\":\"150\",\"label\":\"150 DPI\"},{\"value\":\"300\",\"label\":\"300 DPI\"}]}],\"output\":\"pdf\"}"
    );

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws IOException {
        Map<String, ToolCategory> cats = seedPdfCategories();

        // Load baseline 25 PDF tool definitions from tools.json (only cat_pdf entries)
        JsonNode tools = read("catalog/tools.json");
        Map<String, JsonNode> baselineBySlug = new HashMap<>();
        for (JsonNode t : tools) {
            if ("cat_pdf".equals(t.path("categoryId").asText())) {
                baselineBySlug.put(t.path("slug").asText(), t);
            }
        }

        JsonNode pdfMaster = read("catalog/pdf-master-243.json");
        Map<String, ToolDefinition> bySlug = new HashMap<>();
        int newTools = 0;

        for (JsonNode p : pdfMaster) {
            String code = p.path("code").asText();
            String slug = p.path("slug").asText();
            String groupCode = p.path("groupCode").asText();
            ToolStatus st = ToolStatus.valueOf(p.path("status").asText("PLANNED"));
            boolean archived = !RESTORED_ARCHIVED_SLUGS.contains(slug) && p.path("archived").asBoolean(false);
            String engineCode = p.path("engineCode").isNull() ? null : p.path("engineCode").asText();

            ToolCategory targetCat = resolveCategory(cats, groupCode, slug);

            ToolDefinition td = toolRepository.findByCode(code).orElse(null);
            boolean isNew = td == null;
            if (isNew) {
                td = new ToolDefinition();
                td.setCode(code);
                td.setName(p.path("name").asText());
                td.setSlug(slug);
                td.setStrategy("SERVER_PYTHON");
                td.setTier(ToolTier.FREE);
                td.setPremium(false);
                td.setSortOrder(p.path("sortOrder").asInt());
                td.setStatus(st);
                td.setEnabled(!archived);
                td.setPublished(st.isUsable() && !archived);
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
                } else if (td.getStatus() == ToolStatus.BLOCKED && st == ToolStatus.ENGINE_UNAVAILABLE) {
                    td.setStatus(ToolStatus.ENGINE_UNAVAILABLE);
                    td.setEngineCode(engineCode);
                }
                if (td.getDefinitionJson() == null && baselineBySlug.containsKey(slug)) {
                    applyBaselineJson(td, baselineBySlug.get(slug));
                }
                td.setArchived(archived);
                if (archived) {
                    td.setPublished(false);
                    td.setEnabled(false);
                }
            }
            td.setCategory(targetCat);
            td.setGroup(null);

            ToolDefinition saved = toolRepository.save(td);
            bySlug.put(saved.getSlug(), saved);
            String khName = p.path("khName").isNull() ? null : p.path("khName").asText(null);
            String khDesc = p.path("khShortDesc").isNull() ? null : p.path("khShortDesc").asText(null);
            ensureToolTranslations(saved, khName, khDesc);
        }

        // Wire mergedInto pointers for remaining archived/consolidated entries
        for (JsonNode p : pdfMaster) {
            String slug = p.path("slug").asText();
            if (!RESTORED_ARCHIVED_SLUGS.contains(slug) && !p.path("mergedIntoSlug").isNull()) {
                String targetSlug = p.path("mergedIntoSlug").asText();
                ToolDefinition src = bySlug.get(slug);
                ToolDefinition tgt = bySlug.get(targetSlug);
                if (src != null && tgt != null && (src.getMergedInto() == null || !src.getMergedInto().getId().equals(tgt.getId()))) {
                    src.setMergedInto(tgt);
                    toolRepository.save(src);
                }
            }
        }

        // Sync all Phase 3 implemented & AI-configured PDF tools from pdf-platform-extra.json
        JsonNode extraTools = read("catalog/pdf-platform-extra.json");
        int extraOrder = 300;
        for (JsonNode e : extraTools) {
            String slug = e.path("slug").asText();
            String code = e.path("code").asText();
            String catCode = e.path("categoryCode").asText();
            ToolCategory cat = cats.get("cat_pdf");
            ToolStatus st = ToolStatus.valueOf(e.path("status").asText("READY"));
            String strategy = e.path("strategy").asText("SERVER_PYTHON");
            String engineCode = e.path("engineCode").asText(slug);

            ToolDefinition td = toolRepository.findBySlug(slug).stream().findFirst().orElse(null);
            if (td == null) {
                td = toolRepository.findByCode(code).orElseGet(ToolDefinition::new);
                if (td.getCode() == null) td.setCode(code);
                td.setSlug(slug);
                td.setTier(ToolTier.FREE);
                td.setPremium(false);
                td.setSortOrder(extraOrder++);
                newTools++;
            }
            td.setCategory(cat);
            td.setGroup(null);
            td.setName(e.path("name").asText());
            td.setShortDescription(e.path("shortDescription").asText(null));
            td.setStrategy(strategy);
            td.setEngineCode(engineCode);
            td.setStatus(st);
            td.setEnabled(true);
            td.setPublished(st.isUsable());
            td.setArchived(false);
            td.setMergedInto(null);
            td.setSeoTitle(e.path("name").asText() + " Online - Free PDF Tool | ShadowTools");
            td.setSeoDescription(e.path("shortDescription").asText(null));
            td.setDefinitionJson(mapper.writeValueAsString(e.path("definition")));
            ToolDefinition saved = toolRepository.save(td);
            bySlug.put(saved.getSlug(), saved);
            ensureToolTranslations(saved, e.path("khName").asText(null), e.path("khShortDesc").asText(null));
        }

        toolRepository.flush();
        removeLegacyCategories(cats.get("cat_pdf"));
        if (!env.acceptsProfiles(Profiles.of("test"))) {
            seedDefaultToolContent(bySlug.values());
        }
        log.info("PDF Platform Catalog synced: {} categories, {} master + {} extra PDF entries ({} new)", cats.size(), pdfMaster.size(), extraTools.size(), newTools);
    }

    private void seedDefaultToolContent(java.util.Collection<ToolDefinition> tools) {
        for (ToolDefinition td : tools) {
            if (!Boolean.TRUE.equals(td.getPublished()) || Boolean.TRUE.equals(td.getArchived())) continue;
            String acceptText = ".PDF";
            String outputText = "PDF";
            try {
                JsonNode def = td.getDefinitionJson() == null ? null : mapper.readTree(td.getDefinitionJson());
                if (def != null) {
                    JsonNode acc = def.path("files").path("accept");
                    if (acc.isArray() && !acc.isEmpty()) {
                        List<String> exts = new java.util.ArrayList<>();
                        acc.forEach(n -> exts.add(n.asText().toUpperCase()));
                        acceptText = String.join(", ", exts);
                    }
                    String out = def.path("output").asText("");
                    if (!out.isBlank()) outputText = out.replace("|", " or ").toUpperCase();
                }
            } catch (Exception ignored) {}

            if (sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(td.getId()).isEmpty()) {
                ToolContentSection overview = new ToolContentSection();
                overview.setTool(td);
                overview.setSectionKey("overview");
                overview.setSectionType("HTML");
                overview.setTitleEn("About " + td.getName());
                overview.setTitleKh("អំពី " + td.getName());
                String desc = td.getShortDescription() != null ? td.getShortDescription() : td.getName();
                overview.setBodyHtmlEn("<p>" + desc + " Upload " + acceptText + " files and get clean " + outputText + " results in seconds, with no software installation required.</p>");
                overview.setBodyHtmlKh("<p>" + desc + " បង្ហោះឯកសារ " + acceptText + " ដើម្បីទទួលបានលទ្ធផល " + outputText + " យ៉ាងឆាប់រហ័ស ដោយមិនចាំបាច់ដំឡើងកម្មវិធីបន្ថែមឡើយ។</p>");
                overview.setSortOrder(1);
                overview.setVisible(true);
                sectionRepository.save(overview);

                ToolContentSection privacy = new ToolContentSection();
                privacy.setTool(td);
                privacy.setSectionKey("privacy");
                privacy.setSectionType("HTML");
                privacy.setTitleEn("Privacy & Zero Permanent Storage");
                privacy.setTitleKh("ឯកជនភាព និងមិនរក្សាទុកឯកសារ");
                privacy.setBodyHtmlEn("<p>Your documents are secret and private. Every file is validated by signature, processed in an isolated sandbox, never shared or used for AI training, and automatically deleted shortly after download.</p>");
                privacy.setBodyHtmlKh("<p>ឯកសាររបស់អ្នកត្រូវបានរក្សាជាការសម្ងាត់ និងដំណើរការដោយឯកជនភាព។ ឯកសារបណ្តោះអាសន្នត្រូវបានលុបចោលដោយស្វ័យប្រវត្តិបន្ទាប់ពីទាញយករួច។</p>");
                privacy.setSortOrder(2);
                privacy.setVisible(true);
                sectionRepository.save(privacy);
            }

            if (faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(td.getId()).isEmpty()) {
                ToolFaq f1 = new ToolFaq();
                f1.setTool(td);
                f1.setQuestionEn("Are my files kept private when using " + td.getName() + "?");
                f1.setQuestionKh("តើឯកសាររបស់ខ្ញុំមានសុវត្ថិភាព និងរក្សាការសម្ងាត់នៅពេលប្រើ " + td.getName() + " ដែរឬទេ?");
                f1.setAnswerHtmlEn("<p>Yes. Files are processed in an isolated environment, never stored permanently, and automatically removed after processing completes.</p>");
                f1.setAnswerHtmlKh("<p>បាទ/ចាស។ ឯកសារត្រូវបានដំណើរការដោយឯកជនភាព និងលុបចោលដោយស្វ័យប្រវត្តិបន្ទាប់ពីដំណើរការចប់។</p>");
                f1.setSortOrder(1);
                f1.setActive(true);
                faqRepository.save(f1);

                ToolFaq f2 = new ToolFaq();
                f2.setTool(td);
                f2.setQuestionEn("What input and output formats does " + td.getName() + " use?");
                f2.setQuestionKh("តើ " + td.getName() + " គាំទ្រប្រភេទឯកសារអ្វីខ្លះ?");
                f2.setAnswerHtmlEn("<p>This tool accepts " + acceptText + " input and outputs " + outputText + ".</p>");
                f2.setAnswerHtmlKh("<p>ឧបករណ៍នេះទទួលយកឯកសារ " + acceptText + " និងបង្កើតលទ្ធផលជា " + outputText + "។</p>");
                f2.setSortOrder(2);
                f2.setActive(true);
                faqRepository.save(f2);
            }
        }
    }

    private void removeLegacyCategories(ToolCategory pdfCat) {
        if (pdfCat == null) return;
        jdbc.update("UPDATE tool_definitions SET category_id = ? WHERE category_id <> ?", pdfCat.getId(), pdfCat.getId());
        jdbc.update("DELETE FROM category_translations WHERE category_id <> ?", pdfCat.getId());
        jdbc.update("DELETE FROM tool_categories WHERE id <> ?", pdfCat.getId());
    }

    private ToolCategory resolveCategory(Map<String, ToolCategory> cats, String groupCode, String slug) {
        return cats.get("cat_pdf");
    }

    private void applyBaselineJson(ToolDefinition td, JsonNode t) {
        td.setShortDescription(t.path("shortDescription").asText(null));
        td.setLimitations(t.path("limitations").asText(null));
        td.setSeoTitle(t.path("seoTitle").asText(null));
        td.setSeoDescription(t.path("seoDescription").asText(null));
        td.setKeywords(t.path("keywords").asText(null));
        td.setFeatured(t.path("featured").asBoolean(false));
        td.setRelatedSlugs(String.join(",", StreamSupport.stream(t.path("related").spliterator(), false).map(JsonNode::asText).toList()));
        try {
            td.setDefinitionJson(mapper.writeValueAsString(t));
        } catch (Exception ignored) {}
    }

    private Map<String, ToolCategory> seedPdfCategories() {
        Map<String, ToolCategory> cats = new HashMap<>();
        for (CategorySeed g : PDF_CATEGORIES) {
            ToolCategory cat = categoryRepository.findByCode(g.code()).orElseGet(() -> {
                ToolCategory c = new ToolCategory();
                c.setCode(g.code());
                return c;
            });
            cat.setParent(null);
            cat.setLevel(0);
            cat.setStatus(CategoryStatus.ACTIVE);
            cat.setName(g.name());
            cat.setSlug(g.slug());
            cat.setIcon(g.icon());
            cat.setDescription(g.desc());
            cat.setSortOrder(g.order());
            cat.setPlannedTools(g.planned());
            if (cat.getSeoTitle() == null) cat.setSeoTitle(g.name() + " Online - Free PDF Tools | ShadowTools");
            if (cat.getSeoDescription() == null) cat.setSeoDescription(g.desc());
            ToolCategory saved = categoryRepository.save(cat);
            ensureCategoryTranslations(saved, g.khName(), g.khDesc());
            cats.put(g.code(), saved);
        }
        return cats;
    }

    private void ensureCategoryTranslations(ToolCategory c, String khName, String khDesc) {
        CategoryTranslation en = categoryTranslationRepository.findByCategoryIdAndLocale(c.getId(), "en").orElseGet(CategoryTranslation::new);
        en.setCategory(c);
        en.setLocale("en");
        en.setName(c.getName());
        en.setDescription(c.getDescription());
        en.setSeoTitle(c.getSeoTitle());
        en.setSeoDescription(c.getSeoDescription());
        en.setIntroContent(c.getIntroContent());
        en.setNeedsReview(false);
        categoryTranslationRepository.save(en);

        CategoryTranslation kh = categoryTranslationRepository.findByCategoryIdAndLocale(c.getId(), "kh").orElseGet(CategoryTranslation::new);
        kh.setCategory(c);
        kh.setLocale("kh");
        if (khName != null && !khName.isBlank()) {
            kh.setName(khName);
            kh.setDescription(khDesc);
            kh.setNeedsReview(false);
        } else {
            kh.setName(null);
            kh.setDescription(null);
            kh.setNeedsReview(true);
        }
        categoryTranslationRepository.save(kh);
    }

    private void ensureToolTranslations(ToolDefinition t, String khName, String khDesc) {
        ToolTranslation en = toolTranslationRepository.findByToolIdAndLocale(t.getId(), "en").orElseGet(ToolTranslation::new);
        en.setTool(t);
        en.setLocale("en");
        en.setName(t.getName());
        en.setShortDescription(t.getShortDescription());
        en.setSeoTitle(t.getSeoTitle());
        en.setSeoDescription(t.getSeoDescription());
        en.setKeywords(t.getKeywords());
        en.setNeedsReview(false);
        toolTranslationRepository.save(en);

        ToolTranslation kh = toolTranslationRepository.findByToolIdAndLocale(t.getId(), "kh").orElseGet(ToolTranslation::new);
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
        toolTranslationRepository.save(kh);
    }

    private JsonNode read(String path) throws IOException {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return mapper.readTree(in);
        }
    }
}
