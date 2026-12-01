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
import java.util.stream.StreamSupport;

/**
 * Loads the registry (categories.json, tools.json, and pdf-master-243.json) idempotently on startup.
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

    private record GroupSeed(String code, String slug, String name, String khName, String icon, String desc, String khDesc, int order, int planned, CategoryStatus status) {}

    private static final List<GroupSeed> PDF_GROUPS = List.of(
            new GroupSeed("grp_pdf_01", "convert-pdf", "Convert PDF", "បំលែង PDF", "FileOutput", "Convert PDF files to Word, Excel, PowerPoint, images, and text formats.", "បំលែងឯកសារ PDF ទៅជា Word, Excel, PowerPoint, រូបភាព និងអក្សរ។", 1, 20, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_02", "convert-to-pdf", "Convert to PDF", "បំលែងទៅជា PDF", "FileInput", "Create PDFs from Word, Excel, PowerPoint, images, HTML, and text.", "បង្កើត PDF ពី Word, Excel, PowerPoint, រូបភាព, HTML និងអក្សរ។", 2, 20, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_03", "organize-pdf", "Organize PDF", "រៀបចំទំព័រ PDF", "Layers", "Merge, split, rotate, extract, delete, and reorder PDF pages.", "បញ្ចូល បំបែក បង្វិល ទាញយក លុប និងរៀបចំលំដាប់ទំព័រ PDF។", 3, 18, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_04", "edit-pdf-group", "Edit PDF", "កែសម្រួល PDF", "Pencil", "Edit PDF text, add watermarks, page numbers, annotations, and metadata.", "កែសម្រួលអក្សរ បន្ថែម Watermark និងលេខទំព័រលើ PDF។", 4, 18, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_05", "pdf-security", "PDF Security", "សុវត្ថិភាព PDF", "Shield", "Protect, unlock, set permissions, and redact sensitive PDF content.", "ការពារ ដោះសោ កំណត់សិទ្ធិ និងលាក់ព័ត៌មានសម្ងាត់ក្នុង PDF។", 5, 14, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_06", "compress-optimize", "Compress & Optimize", "បង្រួម និងបង្កើនប្រសិទ្ធភាព PDF", "Minimize2", "Reduce PDF file size, convert to grayscale, and optimize documents.", "កាត់បន្ថយទំហំឯកសារ PDF និងបំលែងទៅជាស-ខ្មៅ។", 6, 12, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_07", "ocr-scanning", "OCR & Scanning", "OCR និងស្កេន PDF", "ScanText", "OCR scanned PDFs and convert scans into searchable documents.", "បំលែងឯកសារស្កេនទៅជាអក្សរដែលអាចស្វែងរកបាន។", 7, 24, CategoryStatus.PLANNED),
            new GroupSeed("grp_pdf_08", "ai-pdf-tools", "AI PDF Tools", "ឧបករណ៍ AI PDF", "Sparkles", "AI summarization, Q&A, translation, and study tools for PDFs.", "សង្ខេប សួរ-ឆ្លើយ និងបកប្រែឯកសារ PDF ដោយ AI។", 8, 25, CategoryStatus.PLANNED),
            new GroupSeed("grp_pdf_09", "pdf-forms", "PDF Forms", "ទម្រង់បែបបទ PDF", "ClipboardList", "Create, fill, extract, and flatten interactive PDF forms.", "បង្កើត បំពេញ និងទាញទិន្នន័យពីទម្រង់ PDF។", 9, 11, CategoryStatus.PLANNED),
            new GroupSeed("grp_pdf_10", "pdf-signatures", "PDF Signatures", "ហត្ថលេខា PDF", "PenTool", "Sign PDF documents and verify digital signatures.", "ចុះហត្ថលេខា និងផ្ទៀងផ្ទាត់ហត្ថលេខាឌីជីថលលើ PDF។", 10, 8, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_11", "extract-pdf-data", "Extract PDF Data", "ទាញយកទិន្នន័យ PDF", "Database", "Extract text, images, tables, links, and metadata from PDFs.", "ទាញយកអក្សរ រូបភាព តារាង និងទិន្នន័យពី PDF។", 11, 15, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_12", "pdf-comparison-group", "PDF Comparison", "ប្រៀបធៀប PDF", "GitCompare", "Compare two PDF documents for text and visual differences.", "ប្រៀបធៀបឯកសារ PDF ពីរ ដើម្បីរកភាពខុសគ្នា។", 12, 5, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_13", "pdf-productivity", "PDF Productivity", "ផលិតភាព PDF", "BookOpen", "PDF reader, search, bookmarks, and workspace productivity tools.", "កម្មវិធីអាន ស្វែងរក និងគ្រប់គ្រងចំណាំ PDF។", 13, 14, CategoryStatus.PLANNED),
            new GroupSeed("grp_pdf_14", "batch-pdf-tools", "Batch PDF Tools", "ដំណើរការ PDF ជាបាច់", "Files", "Multi-file batch processing workflows with ZIP packaging.", "ដំណើរការឯកសារ PDF ច្រើនក្នុងពេលតែមួយ។", 14, 12, CategoryStatus.PLANNED),
            new GroupSeed("grp_pdf_15", "advanced-pdf-tools", "Advanced PDF Tools", "ឧបករណ៍ PDF កម្រិតខ្ពស់", "Sliders", "PDF/A compliance, booklets, imposition, and deep inspection.", "PDF/A សៀវភៅតូច និងការវិភាគស៊ីជម្រៅលើ PDF។", 15, 20, CategoryStatus.ACTIVE),
            new GroupSeed("grp_pdf_16", "automation-api", "Automation & API", "ស្វ័យប្រវត្តិកម្ម និង API", "Webhook", "Workflow automation, developer APIs, webhooks, and queues.", "ស្វ័យប្រវត្តិកម្ម និង API សម្រាប់អ្នកអភិវឌ្ឍន៍។", 16, 7, CategoryStatus.PLANNED)
    );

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
        JsonNode categories = read("catalog/categories.json");
        JsonNode tools = read("catalog/tools.json");
        JsonNode pdfMaster = read("catalog/pdf-master-243.json");

        Map<String, ToolCategory> byCode = new HashMap<>();
        int newCats = 0, newTools = 0;
        for (JsonNode c : categories) {
            ToolCategory cat = categoryRepository.findByCode(c.path("id").asText()).orElse(null);
            boolean isNew = cat == null;
            if (isNew) {
                cat = new ToolCategory();
                cat.setCode(c.path("id").asText());
                cat.setStatus(CategoryStatus.valueOf(c.path("status").asText("PLANNED")));
                cat.setSeoTitle(c.path("seoTitle").asText(null));
                cat.setSeoDescription(c.path("seoDescription").asText(null));
                cat.setIntroContent(c.path("introContent").asText(null));
                newCats++;
            }
            cat.setLevel(0);
            cat.setName(c.path("name").asText());
            cat.setSlug(c.path("slug").asText());
            cat.setIcon(c.path("icon").asText(null));
            cat.setDescription(c.path("description").asText(null));
            cat.setSortOrder(c.path("order").asInt());
            cat.setPlannedTools(c.path("plannedTools").asInt());
            ToolCategory saved = categoryRepository.save(cat);
            byCode.put(saved.getCode(), saved);
            if ("cat_pdf".equals(saved.getCode())) {
                ensureCategoryTranslations(saved, "ឧបករណ៍ PDF", "បញ្ចូល បំបែក បង្រួម បំលែង និងកែសម្រួលឯកសារ PDF តាមអ៊ីនធឺណិត។");
            } else {
                ensureCategoryTranslations(saved, null, null);
            }
        }

        // Sync baseline tools (keeps 285 non-PDF + 25 existing PDF definitions)
        for (JsonNode t : tools) {
            ToolDefinition tool = toolRepository.findByCode(t.path("id").asText()).orElse(null);
            boolean isNew = tool == null;
            if (isNew) {
                tool = new ToolDefinition();
                tool.setCode(t.path("id").asText());
                ToolStatus st = ToolStatus.valueOf(t.path("status").asText("PLANNED"));
                tool.setStatus(st);
                tool.setEnabled(true);
                tool.setPublished(st.isUsable());
                tool.setArchived(false);
                if (st.isUsable() || st == ToolStatus.BLOCKED || st == ToolStatus.ENGINE_UNAVAILABLE) {
                    tool.setEngineCode(t.path("slug").asText());
                }
                tool.setTier(ToolTier.valueOf(t.path("tier").asText("FREE")));
                tool.setPremium(t.path("premium").asBoolean(false));
                tool.setSeoTitle(t.path("seoTitle").asText(null));
                tool.setSeoDescription(t.path("seoDescription").asText(null));
                tool.setFeatured(t.path("featured").asBoolean(false));
                newTools++;
            }
            tool.setCategory(byCode.get(t.path("categoryId").asText()));
            tool.setName(t.path("name").asText());
            tool.setSlug(t.path("slug").asText());
            tool.setShortDescription(t.path("shortDescription").asText(null));
            String strat = t.path("strategy").asText();
            if ("PYTHON_WORKER".equals(strat)) strat = "SERVER_PYTHON";
            tool.setStrategy(strat);
            tool.setEngine(t.path("engine").asText(null));
            tool.setSortOrder(t.path("sortOrder").asInt());
            tool.setVersionLabel(t.path("version").asText("1.0.0"));
            tool.setLimitations(t.path("limitations").asText(null));
            tool.setKeywords(t.path("keywords").asText(null));
            tool.setRelatedSlugs(String.join(",", StreamSupport.stream(t.path("related").spliterator(), false).map(JsonNode::asText).toList()));
            tool.setDefinitionJson(mapper.writeValueAsString(t));
            ToolDefinition savedTool = toolRepository.save(tool);
            ensureToolTranslations(savedTool, t.path("khName").asText(null), t.path("khShortDescription").asText(null));
        }

        // Sync 16 PDF child groups and all 243 master PDF entries
        ToolCategory pdfRoot = byCode.get("cat_pdf");
        if (pdfRoot != null) {
            Map<String, ToolCategory> groups = seedPdfGroups(pdfRoot);
            Map<String, ToolDefinition> bySlug = new HashMap<>();
            for (JsonNode p : pdfMaster) {
                String code = p.path("code").asText();
                String slug = p.path("slug").asText();
                String groupCode = p.path("groupCode").asText();
                ToolStatus st = ToolStatus.valueOf(p.path("status").asText("PLANNED"));
                boolean archived = p.path("archived").asBoolean(false);
                String engineCode = p.path("engineCode").isNull() ? null : p.path("engineCode").asText();

                ToolDefinition td = toolRepository.findByCode(code).orElse(null);
                boolean isNew = td == null;
                if (isNew) {
                    td = new ToolDefinition();
                    td.setCode(code);
                    td.setCategory(pdfRoot);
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
                    }
                    newTools++;
                } else {
                    // Preserve admin overrides, but ensure group, archived, and new Phase-2 engine mappings sync cleanly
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
                    td.setArchived(archived);
                    if (archived) {
                        td.setPublished(false);
                        td.setEnabled(false);
                    }
                }
                if (groups.containsKey(groupCode)) {
                    td.setGroup(groups.get(groupCode));
                }
                ToolDefinition saved = toolRepository.save(td);
                bySlug.put(saved.getSlug(), saved);
                String khName = p.path("khName").isNull() ? null : p.path("khName").asText(null);
                String khDesc = p.path("khShortDesc").isNull() ? null : p.path("khShortDesc").asText(null);
                ensureToolTranslations(saved, khName, khDesc);
            }

            // Second pass: wire mergedInto pointers for consolidated / batch entries
            for (JsonNode p : pdfMaster) {
                if (!p.path("mergedIntoSlug").isNull()) {
                    String targetSlug = p.path("mergedIntoSlug").asText();
                    ToolDefinition src = bySlug.get(p.path("slug").asText());
                    ToolDefinition tgt = bySlug.get(targetSlug);
                    if (src != null && tgt != null && (src.getMergedInto() == null || !src.getMergedInto().getId().equals(tgt.getId()))) {
                        src.setMergedInto(tgt);
                        toolRepository.save(src);
                    }
                }
            }
        }
        log.info("Catalog synced: {} categories ({} new), {} baseline + 243 PDF entries ({} new)", categories.size(), newCats, tools.size(), newTools);
    }

    private Map<String, ToolCategory> seedPdfGroups(ToolCategory pdfRoot) {
        Map<String, ToolCategory> groups = new HashMap<>();
        for (GroupSeed g : PDF_GROUPS) {
            ToolCategory grp = categoryRepository.findByCode(g.code()).orElseGet(() -> {
                ToolCategory c = new ToolCategory();
                c.setCode(g.code());
                c.setStatus(g.status());
                return c;
            });
            grp.setParent(pdfRoot);
            grp.setLevel(1);
            grp.setName(g.name());
            grp.setSlug(g.slug());
            grp.setIcon(g.icon());
            grp.setDescription(g.desc());
            grp.setSortOrder(g.order());
            grp.setPlannedTools(g.planned());
            ToolCategory saved = categoryRepository.save(grp);
            ensureCategoryTranslations(saved, g.khName(), g.khDesc());
            groups.put(g.code(), saved);
        }
        return groups;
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
