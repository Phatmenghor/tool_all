package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.enums.catalog.ToolTier;
import com.shadowtools.features.catalog.models.CategoryTranslation;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.features.catalog.repository.CategoryTranslationRepository;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.repository.ToolTranslationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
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
    private final ObjectMapper mapper;

    private record CategorySeed(String code, String slug, String name, String khName, String icon, String desc, String khDesc, int order, int planned) {}

    private static final List<CategorySeed> PDF_CATEGORIES = List.of(
            new CategorySeed("grp_pdf_01", "convert-pdf", "Convert PDF", "បំលែង PDF", "FileOutput", "Convert PDF files to Word, Excel, PowerPoint, images, and text formats.", "បំលែងឯកសារ PDF ទៅជា Word, Excel, PowerPoint, រូបភាព និងអក្សរ។", 1, 19),
            new CategorySeed("grp_pdf_02", "convert-to-pdf", "Convert to PDF", "បំលែងទៅជា PDF", "FileInput", "Create PDFs from Word, Excel, PowerPoint, images, HTML, and text.", "បង្កើត PDF ពី Word, Excel, PowerPoint, រូបភាព, HTML និងអក្សរ។", 2, 20),
            new CategorySeed("grp_pdf_03", "organize-pdf", "Organize PDF", "រៀបចំទំព័រ PDF", "Layers", "Merge, split, rotate, extract, delete, crop, and reorder PDF pages.", "បញ្ចូល បំបែក បង្វិល ទាញយក លុប និងរៀបចំលំដាប់ទំព័រ PDF។", 3, 22),
            new CategorySeed("grp_pdf_04", "edit-pdf-group", "Edit PDF", "កែសម្រួល PDF", "Pencil", "Edit PDF text, add watermarks, shapes, links, annotations, and stamps.", "កែសម្រួលអក្សរ បន្ថែម Watermark រូបភាព និងចំណាំលើ PDF។", 4, 18),
            new CategorySeed("grp_pdf_05", "pdf-security", "PDF Security", "សុវត្ថិភាព PDF", "Shield", "Protect, unlock, set permissions, redact sensitive content, and verify integrity.", "ការពារ ដោះសោ កំណត់សិទ្ធិ និងលាក់ព័ត៌មានសម្ងាត់ក្នុង PDF។", 5, 8),
            new CategorySeed("grp_pdf_06", "compress-optimize", "Compress & Optimize", "បង្រួម និងបង្កើនប្រសិទ្ធភាព PDF", "Minimize2", "Reduce PDF file size, flatten, linearize, repair, and convert to grayscale.", "កាត់បន្ថយទំហំឯកសារ PDF និងបង្កើនប្រសិទ្ធភាព។", 6, 9),
            new CategorySeed("grp_pdf_07", "ocr-scanning", "OCR & Scanning", "OCR និងស្កេន PDF", "ScanText", "OCR scanned PDFs and convert scans into searchable documents.", "បំលែងឯកសារស្កេនទៅជាអក្សរដែលអាចស្វែងរកបាន។", 7, 19),
            new CategorySeed("grp_pdf_09", "pdf-forms", "PDF Forms", "ទម្រង់បែបបទ PDF", "ClipboardList", "Create, fill, extract, validate, and flatten interactive PDF forms.", "បង្កើត បំពេញ និងទាញទិន្នន័យពីទម្រង់ PDF។", 9, 10),
            new CategorySeed("grp_pdf_10", "pdf-signatures", "PDF Signatures", "ហត្ថលេខា PDF", "PenTool", "Sign PDF documents and verify digital signatures and certificates.", "ចុះហត្ថលេខា និងផ្ទៀងផ្ទាត់ហត្ថលេខាឌីជីថលលើ PDF។", 10, 8),
            new CategorySeed("grp_pdf_11", "extract-pdf-data", "Extract PDF Data", "ទាញយកទិន្នន័យ PDF", "Database", "Extract text, images, tables, links, fonts, and structured data from PDFs.", "ទាញយកអក្សរ រូបភាព តារាង និងទិន្នន័យពី PDF។", 11, 13),
            new CategorySeed("grp_pdf_12", "pdf-comparison-group", "PDF Comparison", "ប្រៀបធៀប PDF", "GitCompare", "Compare two PDF documents for text, metadata, and visual differences.", "ប្រៀបធៀបឯកសារ PDF ពីរ ដើម្បីរកភាពខុសគ្នា។", 12, 6),
            new CategorySeed("grp_pdf_13", "pdf-productivity", "PDF Productivity", "ផលិតភាព PDF", "BookOpen", "PDF reader, full-text search, bookmarks, and table of contents tools.", "កម្មវិធីអាន ស្វែងរក និងគ្រប់គ្រងចំណាំ PDF។", 13, 10),
            new CategorySeed("grp_pdf_15", "advanced-pdf-tools", "Advanced PDF Tools", "ឧបករណ៍ PDF កម្រិតខ្ពស់", "Sliders", "PDF/A conversion, booklets, N-up imposition, bleed, and analyzers.", "PDF/A សៀវភៅតូច និងការវិភាគស៊ីជម្រៅលើ PDF។", 14, 14),
            new CategorySeed("grp_pdf_info", "pdf-info-validation", "PDF Information & Validation", "ព័ត៌មាន និងផ្ទៀងផ្ទាត់ PDF", "FileCheck", "Inspect PDF metadata, version, fonts, structure, encryption, and PDF/A compliance.", "ពិនិត្យមើលព័ត៌មានលម្អិត ទំហំ ពុម្ពអក្សរ និងសុពលភាព PDF។", 15, 10)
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
            ToolCategory cat = cats.getOrDefault(catCode, cats.get("grp_pdf_15"));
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

        log.info("PDF Platform Catalog synced: {} categories, {} master + {} extra PDF entries ({} new)", cats.size(), pdfMaster.size(), extraTools.size(), newTools);
    }

    private ToolCategory resolveCategory(Map<String, ToolCategory> cats, String groupCode, String slug) {
        if (INFO_VALIDATION_SLUGS.contains(slug)) {
            return cats.get("grp_pdf_info");
        }
        if (cats.containsKey(groupCode)) {
            return cats.get(groupCode);
        }
        return cats.get("grp_pdf_15");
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
