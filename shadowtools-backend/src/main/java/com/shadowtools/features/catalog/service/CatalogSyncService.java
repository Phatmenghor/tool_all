package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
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
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Set;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.StreamSupport;

/**
 * Loads the curated platform registry idempotently on startup across 15 core categories and 146 flagship tools.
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
    private final ToolContentSeeder toolContentSeeder;

    // Start-up caches: the whole registry is preloaded once so the sync does not issue ~6,000 single-row SELECTs / merges.
    private final Map<String, ToolDefinition> toolsByCode = new HashMap<>();
    private final Map<String, ToolDefinition> toolsBySlug = new HashMap<>();
    private final Map<String, ToolTranslation> toolTranslations = new HashMap<>();
    private final Map<String, CategoryTranslation> categoryTranslations = new HashMap<>();

    private record CategorySeed(String code, String slug, String name, String khName, String icon, String desc, String khDesc, int order, int planned) {}

    private static final List<CategorySeed> CATEGORIES = List.of(
            new CategorySeed("cat_pdf", "pdf-tools", "PDF Tools", "ឧបករណ៍ PDF", "FileText", "All-in-one online PDF tools to merge, split, compress, convert, reorder, protect, and sign PDF files.", "ឧបករណ៍ PDF គ្រប់មុខសម្រាប់បញ្ចូល បំបែក បង្រួម បំលែង រៀបចំទំព័រ ការពារ និងចុះហត្ថលេខា។", 1, 22),
            new CategorySeed("cat_image", "image-tools", "Image Tools", "ឧបករណ៍រូបភាព", "Image",
                    "Free online image tools to convert, compress, resize, crop, edit, watermark, collage and clean your photos, with no software to install.",
                    "ឧបករណ៍រូបភាពឥតគិតថ្លៃ សម្រាប់បំលែង បង្រួម ប្តូរទំហំ កាត់ កែសម្រួល ដាក់ស្លាកទឹក និងសម្អាតរូបថតរបស់អ្នក ដោយមិនចាំបាច់ដំឡើងកម្មវិធី។", 2, 16),
            new CategorySeed("cat_dev", "developer-tools", "Developer Tools", "ឧបករណ៍អ្នកអភិវឌ្ឍន៍", "Code2",
                    "Free online developer tools to format, convert, encode, hash, test and generate JSON, YAML, SQL, JWT, regex, UUIDs and more, all processed privately with no sign-up.",
                    "ឧបករណ៍អ្នកអភិវឌ្ឍន៍ឥតគិតថ្លៃ សម្រាប់រៀបចំ បំលែង អ៊ិនកូដ hash សាកល្បង និងបង្កើត JSON, YAML, SQL, JWT, regex, UUID និងច្រើនទៀត ដោយមិនចាំបាច់ចុះឈ្មោះ។", 3, 22),
            new CategorySeed("cat_video", "video-tools", "Video Tools", "ឧបករណ៍វីដេអូ", "Video",
                    "Free online video tools: convert, compress to target size, trim, merge, resize, extract or mute audio, make GIFs, change speed and rotate videos.",
                    "ឧបករណ៍វីដេអូអនឡាញឥតគិតថ្លៃ៖ បំលែង បង្រួមតាមទំហំគោលដៅ កាត់ ភ្ជាប់ ប្តូរទំហំ ទាញ ឬលុបសំឡេង បង្កើត GIF ប្តូរល្បឿន និងបង្វិលវីដេអូ។", 4, 10),
            new CategorySeed("cat_audio", "audio-tools", "Audio Tools", "ឧបករណ៍សំឡេង", "Music",
                    "Free online audio tools: convert formats, trim, merge, compress, normalize volume, change speed and pitch, make ringtones and reduce noise.",
                    "ឧបករណ៍សំឡេងអនឡាញឥតគិតថ្លៃ៖ បំលែងទ្រង់ទ្រាយ កាត់ ភ្ជាប់ បង្រួម ធ្វើឱ្យកម្រិតសំឡេងស្មើ ប្តូរល្បឿន បង្កើតសំឡេងរោទ៍ និងកាត់បន្ថយសំឡេងរំខាន។", 5, 8),
            new CategorySeed("cat_text", "text-tools", "Text Tools", "ឧបករណ៍អក្សរ", "Type",
                    "Free online text tools to clean spaces and line breaks, find and replace, compare lists, extract emails and URLs, and count word frequency.",
                    "ឧបករណ៍អក្សរឥតគិតថ្លៃ សម្រាប់សម្អាតចន្លោះ និងបន្ទាត់ ស្វែងរក និងជំនួស ប្រៀបធៀបបញ្ជី ទាញយកអ៊ីមែល និង URL និងរាប់ប្រេកង់ពាក្យ។", 6, 8),
            new CategorySeed("cat_office", "document-office-tools", "Document & Office Tools", "ឧបករណ៍ឯកសារ និងការិយាល័យ", "Briefcase",
                    "Free online document and office tools to convert Word to text, HTML or Markdown, merge Word and Excel files, split Excel sheets, export slides to images and strip metadata.",
                    "ឧបករណ៍ឯកសារ និងការិយាល័យឥតគិតថ្លៃ សម្រាប់បំលែង Word ទៅអត្ថបទ HTML ឬ Markdown បញ្ចូល Word និង Excel បំបែក Excel និងលុបទិន្នន័យលាក់។", 7, 8),
            new CategorySeed("cat_file", "file-archive-tools", "File & Archive Tools", "ឧបករណ៍ឯកសារ និងបណ្ណសារ", "FolderArchive",
                    "Free online file and archive tools to create, extract and inspect ZIP archives, convert between CSV and Excel, and generate or verify file hashes.",
                    "ឧបករណ៍ឯកសារ និងបណ្ណសារឥតគិតថ្លៃ សម្រាប់បង្កើត ស្រាយ និងពិនិត្យ ZIP បំលែង CSV និង Excel និងគណនា ឬផ្ទៀងផ្ទាត់ hash ឯកសារ។", 8, 7),
            new CategorySeed("cat_data", "data-csv-tools", "Data & CSV Tools", "ឧបករណ៍ទិន្នន័យ និង CSV", "Database",
                    "Free online data and CSV tools to clean, deduplicate, filter, sort, split CSV files and generate SQL INSERT statements privately with no sign-up.",
                    "ឧបករណ៍ទិន្នន័យ និង CSV ឥតគិតថ្លៃ សម្រាប់សម្អាត លុបជួរស្ទួន ត្រង តម្រៀប បំបែក CSV និងបង្កើតកូដ SQL INSERT ដោយមិនចាំបាច់ចុះឈ្មោះ។", 9, 6),
            new CategorySeed("cat_qr", "qr-barcode-tools", "QR & Barcode Tools", "ឧបករណ៍ QR និងបាកូដ", "QrCode",
                    "Free online QR code and barcode tools to generate styled, Wi-Fi and vCard QR codes, create barcodes and scan codes privately in your browser.",
                    "ឧបករណ៍ QR code និងបាកូដឥតគិតថ្លៃ សម្រាប់បង្កើត QR Wi-Fi និង vCard បង្កើតបាកូដ និងស្កេនកូដដោយផ្ទាល់ក្នុងកម្មវិធីរុករក។", 10, 6),
            new CategorySeed("cat_calc", "calculator-tools", "Calculator Tools", "ឧបករណ៍គណនា", "Calculator",
                    "Free online calculators for scientific math, percentages, loans, mortgages, compound interest, discounts, sales tax, tips, age and BMI.",
                    "ម៉ាស៊ីនគិតលេខអនឡាញឥតគិតថ្លៃ សម្រាប់វិទ្យាសាស្ត្រ ភាគរយ កម្ចី EMI កម្ចីទិញផ្ទះ ការប្រាក់ផ្សំ ការបញ្ចុះតម្លៃ ពន្ធ អាយុ និង BMI។", 11, 10),
            new CategorySeed("cat_unit", "unit-conversion-tools", "Unit Conversion Tools", "ឧបករណ៍បំលែងឯកតា", "ArrowLeftRight",
                    "Free online unit converters with exact maths for length, weight, temperature, area, volume, speed, data storage and CSS typography units.",
                    "ឧបករណ៍បំលែងឯកតាអនឡាញឥតគិតថ្លៃ សម្រាប់ប្រវែង ទម្ងន់ សីតុណ្ហភាព ផ្ទៃក្រឡា មាឌ ល្បឿន ទំហំទិន្នន័យ និងឯកតា CSS។", 12, 8),
            new CategorySeed("cat_time", "date-time-tools", "Date & Time Tools", "ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលា", "Clock",
                    "Free online date and time tools to convert timezones, plan global meetings, add or subtract time, count working days and track countdowns.",
                    "ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលាឥតគិតថ្លៃ សម្រាប់បម្លែងល្វែងម៉ោង រៀបចំការប្រជុំ បូកដកពេលវេលា រាប់ថ្ងៃធ្វើការ និងរាប់ថយក្រោយ។", 13, 5),
            new CategorySeed("cat_color", "color-tools", "Color Tools", "ឧបករណ៍ពណ៌", "Palette",
                    "Free online color tools to pick colors, generate harmonies, build tints and shades, design CSS gradients and check WCAG contrast.",
                    "ឧបករណ៍ពណ៌អនឡាញឥតគិតថ្លៃ សម្រាប់ជ្រើសពណ៌ បង្កើតក្រុមពណ៌ ពណ៌ស្រាលងងឹត CSS gradient និងពិនិត្យកម្រិត WCAG។", 14, 5),
            new CategorySeed("cat_security", "security-privacy-tools", "Security & Privacy Tools", "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាព", "ShieldCheck",
                    "Free online security and privacy tools for AES-GCM encryption, encrypted file vaults, SSH keys, TOTP 2FA codes and password strength.",
                    "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាពឥតគិតថ្លៃ សម្រាប់អ៊ិនគ្រីប AES-GCM សោ SSH កូដ TOTP 2FA និងពិនិត្យកម្លាំងពាក្យសម្ងាត់។", 15, 5),
            new CategorySeed("cat_json", "json-tools", "JSON Tools", "ឧបករណ៍ JSON", "Braces",
                    "Free online JSON tools to format, validate, repair, compare, query and convert JSON, and to generate code, schemas and SQL from it. Everything runs in your browser.",
                    "ឧបករណ៍ JSON អនឡាញឥតគិតថ្លៃ សម្រាប់រៀបចំ ផ្ទៀងផ្ទាត់ ជួសជុល ប្រៀបធៀប សួរ និងបម្លែង JSON ព្រមទាំងបង្កើតកូដ schema និង SQL ពីវា។ ដំណើរការទាំងអស់ក្នុងកម្មវិធីរុករករបស់អ្នក។", 16, 144)
    );

    private static final Map<String, String> XK_SEO_TITLES = Map.of(
            "cat_json", "Free JSON Tools - Formatter, Validator, Converter, Schema & Code Generator | ShadowTools",
            "cat_security", "Free Security & Privacy Tools - AES Encrypt, SSH Keys, TOTP, Password Entropy | ShadowTools",
            "cat_audio", "Free Audio Tools - Format Converter, Trimmer, Merger, Compressor, Volume Normalizer | ShadowTools",
            "cat_video", "Free Video Tools - Video Converter, Compressor, Trimmer, Merger, GIF Maker, Rotate & Crop | ShadowTools"
    );

    private static final Map<String, String> PHASE2_DEFINITIONS = Map.of(
            "pdf-to-png", "{\"files\":{\"label\":\"PDF file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[{\"name\":\"dpi\",\"label\":\"DPI\",\"type\":\"select\",\"default\":\"150\",\"options\":[{\"value\":\"72\",\"label\":\"72 DPI\"},{\"value\":\"150\",\"label\":\"150 DPI\"},{\"value\":\"300\",\"label\":\"300 DPI\"}]}],\"output\":\"png|zip\"}",
            "png-to-pdf", "{\"files\":{\"label\":\"PNG images\",\"accept\":[\".png\"],\"min\":1,\"max\":50},\"options\":[{\"name\":\"page_size\",\"label\":\"Page size\",\"type\":\"select\",\"default\":\"A4\",\"options\":[{\"value\":\"A4\",\"label\":\"A4\"},{\"value\":\"Letter\",\"label\":\"Letter\"},{\"value\":\"fit\",\"label\":\"Fit image\"}]}],\"output\":\"pdf\"}"
    );

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws IOException {
        preload();
        Map<String, ToolCategory> cats = seedCategories();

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
            boolean archived = p.path("archived").asBoolean(false);
            String engineCode = p.path("engineCode").isNull() ? null : p.path("engineCode").asText();

            String strategy = p.path("strategy").isNull() || p.path("strategy").asText("").isBlank()
                    ? null : p.path("strategy").asText();

            ToolCategory targetCat = resolveCategory(cats, groupCode, slug);

            ToolDefinition td = toolsByCode.get(code);
            boolean isNew = td == null;
            if (isNew) {
                td = new ToolDefinition();
                td.setCode(code);
                td.setName(p.path("name").asText());
                td.setSlug(slug);
                td.setStrategy(strategy != null ? strategy : "SERVER_PYTHON");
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
                } else if (td.getStatus() == ToolStatus.BLOCKED && st == ToolStatus.ENGINE_UNAVAILABLE) {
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
            td.setCategory(targetCat);
            td.setGroup(null);

            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            String khName = p.path("khName").isNull() ? null : p.path("khName").asText(null);
            String khDesc = p.path("khShortDesc").isNull() ? null : p.path("khShortDesc").asText(null);
            ensureToolTranslations(saved, khName, khDesc);
        }

        // Wire mergedInto pointers for remaining archived/consolidated entries
        for (JsonNode p : pdfMaster) {
            String slug = p.path("slug").asText();
            if (!p.path("mergedIntoSlug").isNull()) {
                String targetSlug = p.path("mergedIntoSlug").asText();
                ToolDefinition src = bySlug.get(slug);
                ToolDefinition tgt = bySlug.get(targetSlug);
                if (src != null && tgt != null && (src.getMergedInto() == null || !src.getMergedInto().getId().equals(tgt.getId()))) {
                    src.setMergedInto(tgt);
                    persist(src);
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

            ToolDefinition td = toolsBySlug.get(slug);
            if (td == null) {
                td = codeOrNew(code);
                if (td.getCode() == null) td.setCode(code);
                td.setSlug(slug);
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
            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            ensureToolTranslations(saved, e.path("khName").asText(null), e.path("khShortDesc").asText(null));
        }

        newTools += syncImageTools(cats.get("cat_image"), bySlug);
        newTools += syncRegistryTools(cats.get("cat_dev"), "catalog/developer-tools.json", "Developer Tool", bySlug);
        // Seed only once so subsequent admin visibility, order and content edits survive startup.
        if (!toolsBySlug.containsKey("free-api")) {
            newTools += syncRegistryTools(cats.get("cat_dev"), "catalog/free-api.json", "Developer Tool", bySlug);
        } else {
            bySlug.put("free-api", toolsBySlug.get("free-api"));
        }
        newTools += syncRegistryTools(cats.get("cat_text"), "catalog/text-tools.json", "Text Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_file"), "catalog/file-archive-tools.json", "File Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_office"), "catalog/document-office-tools.json", "Office Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_data"), "catalog/data-csv-tools.json", "Data Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_qr"), "catalog/qr-barcode-tools.json", "QR Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_calc"), "catalog/calculator-tools.json", "Calculator Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_time"), "catalog/date-time-tools.json", "Time Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_unit"), "catalog/unit-conversion-tools.json", "Unit Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_color"), "catalog/color-tools.json", "Color Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_security"), "catalog/security-privacy-tools.json", "Security Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_audio"), "catalog/audio-tools.json", "Audio Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_json"), "catalog/json-tools.json", "JSON Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_video"), "catalog/video-tools.json", "Video Tool", bySlug);

        toolRepository.flush();
        pruneRemovedTools(bySlug.keySet());
        removeLegacyCategories(cats.get("cat_pdf"), cats.values());
        if (!env.acceptsProfiles(Profiles.of("test"))) {
            seedDefaultToolContent(bySlug.values());
        }
        log.info("Catalog synced: {} categories, {} tools ({} new)", cats.size(), bySlug.size(), newTools);
    }

    private void seedDefaultToolContent(java.util.Collection<ToolDefinition> tools) {
        toolContentSeeder.seedAll(tools);
    }

    /** Loads the Image Tools registry (catalog/image-tools.json): 60 READY, enabled, published SERVER_PYTHON tools in cat_image. */
    /** Loads every existing tool / translation once (inside the sync transaction they stay managed, so unchanged rows cost no SQL). */
    private void preload() {
        toolsByCode.clear();
        toolsBySlug.clear();
        toolTranslations.clear();
        categoryTranslations.clear();
        List<ToolDefinition> all = new ArrayList<>(toolRepository.findAll());
        for (ToolDefinition t : all) {
            if (t.getCode() != null) toolsByCode.put(t.getCode(), t);
        }
        // same winner as the former "where slug = ? and is_deleted = false order by sort_order" query
        all.sort(Comparator.comparing(ToolDefinition::getSortOrder, Comparator.nullsLast(Comparator.naturalOrder())));
        for (ToolDefinition t : all) {
            if (!Boolean.TRUE.equals(t.getIsDeleted()) && t.getSlug() != null) toolsBySlug.putIfAbsent(t.getSlug(), t);
        }
        for (ToolTranslation tr : toolTranslationRepository.findAll()) {
            toolTranslations.put(tr.getTool().getId() + "|" + tr.getLocale(), tr);
        }
        for (CategoryTranslation tr : categoryTranslationRepository.findAll()) {
            categoryTranslations.put(tr.getCategory().getId() + "|" + tr.getLocale(), tr);
        }
    }

    private ToolDefinition codeOrNew(String code) {
        ToolDefinition t = toolsByCode.get(code);
        return t != null ? t : new ToolDefinition();
    }

    /**
     * Saves a tool only when it is new (or when there is no surrounding transaction, where entities are detached). Inside the sync
     * transaction an existing row is managed, so Hibernate's dirty check writes exactly the changed columns and nothing for unchanged tools.
     */
    private ToolDefinition persist(ToolDefinition td) {
        ToolDefinition saved = td;
        if (td.getId() == null || !TransactionSynchronizationManager.isActualTransactionActive()) saved = toolRepository.save(td);
        if (saved.getCode() != null) toolsByCode.put(saved.getCode(), saved);
        if (saved.getSlug() != null) toolsBySlug.put(saved.getSlug(), saved);
        return saved;
    }

    private static boolean inTx() {
        return TransactionSynchronizationManager.isActualTransactionActive();
    }

    private int syncImageTools(ToolCategory imageCat, Map<String, ToolDefinition> bySlug) throws IOException {
        return syncRegistryTools(imageCat, "catalog/image-tools.json", "Image Tool", bySlug);
    }

    /** Loads a self-contained tool registry file (READY, enabled, published SERVER_PYTHON tools) into one category. Idempotent. */
    private int syncRegistryTools(ToolCategory imageCat, String resource, String label, Map<String, ToolDefinition> bySlug) throws IOException {
        if (imageCat == null) return 0;
        int created = 0;
        for (JsonNode e : read(resource)) {
            String slug = e.path("slug").asText();
            String code = e.path("code").asText();
            ToolStatus st = ToolStatus.valueOf(e.path("status").asText("READY"));

            ToolDefinition td = toolsBySlug.get(slug);
            if (td == null) {
                td = codeOrNew(code);
                if (td.getCode() == null) td.setCode(code);
                td.setSlug(slug);
                created++;
            }
            td.setCategory(imageCat);
            td.setGroup(null);
            td.setName(e.path("name").asText());
            td.setShortDescription(e.path("shortDescription").asText(null));
            td.setLimitations(e.path("limitations").asText(null));
            td.setStrategy(e.path("strategy").asText("SERVER_PYTHON"));
            td.setEngineCode(e.path("engineCode").asText(slug));
            td.setStatus(st);
            td.setSortOrder(e.path("sortOrder").asInt());
            td.setEnabled(true);
            td.setPublished(st.isUsable());
            td.setArchived(false);
            td.setMergedInto(null);
            td.setSeoTitle(e.hasNonNull("seoTitle") ? e.path("seoTitle").asText() + " | ShadowTools"
                    : e.path("name").asText() + " Online - Free " + label + " | ShadowTools");
            td.setSeoDescription(e.hasNonNull("seoDescription") ? e.path("seoDescription").asText() : e.path("shortDescription").asText(null));
            if (e.path("keywords").isArray()) td.setKeywords(String.join(",", StreamSupport.stream(e.path("keywords").spliterator(), false).map(JsonNode::asText).toList()));
            if (e.path("related").isArray()) td.setRelatedSlugs(String.join(",", StreamSupport.stream(e.path("related").spliterator(), false).map(JsonNode::asText).toList()));
            td.setDefinitionJson(mapper.writeValueAsString(e.path("definition")));
            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            ensureToolTranslations(saved, e.path("khName").asText(null), e.path("khShortDesc").asText(null));
        }
        return created;
    }

    /** Hard-deletes any tools outside the curated catalog along with their child metadata rows. */
    private void pruneRemovedTools(Set<String> keepSlugs) {
        if (keepSlugs.isEmpty()) return;
        String marks = String.join(", ", java.util.Collections.nCopies(keepSlugs.size(), "?"));
        Object[] slugs = keepSlugs.toArray();
        String sub = "SELECT id FROM tool_definitions WHERE slug NOT IN (" + marks + ")";
        jdbc.update("UPDATE tool_definitions SET merged_into_id = NULL WHERE merged_into_id IN (" + sub + ")", slugs);
        jdbc.update("UPDATE tool_definitions SET preset_of_id = NULL WHERE preset_of_id IN (" + sub + ")", slugs);
        for (String tbl : List.of(
                "favorite_tools", "tool_content_sections", "tool_faqs", "tool_formats",
                "tool_limitations", "tool_options", "tool_processing_config", "tool_stats_daily",
                "tool_steps", "tool_translations", "tool_upload_config")) {
            jdbc.update("DELETE FROM " + tbl + " WHERE tool_id IN (" + sub + ")", slugs);
        }
        Object[] twice = new Object[slugs.length * 2];
        System.arraycopy(slugs, 0, twice, 0, slugs.length);
        System.arraycopy(slugs, 0, twice, slugs.length, slugs.length);
        jdbc.update("DELETE FROM tool_related WHERE tool_id IN (" + sub + ") OR related_tool_id IN (" + sub + ")", twice);
        jdbc.update("DELETE FROM tool_definitions WHERE slug NOT IN (" + marks + ")", slugs);
    }

    /** Keeps every seeded category (cats) and removes any other category; tools of a removed category are already pruned. */
    private void removeLegacyCategories(ToolCategory pdfCat, java.util.Collection<ToolCategory> seeded) {
        if (pdfCat == null) return;
        java.util.LinkedHashSet<UUID> keep = new java.util.LinkedHashSet<>();
        keep.add(pdfCat.getId());
        for (ToolCategory c : seeded) if (c != null) keep.add(c.getId());
        String marks = String.join(", ", java.util.Collections.nCopies(keep.size(), "?"));
        Object[] ids = keep.toArray();
        Object[] withFallback = new Object[ids.length + 1];
        withFallback[0] = pdfCat.getId();
        System.arraycopy(ids, 0, withFallback, 1, ids.length);
        jdbc.update("UPDATE tool_definitions SET category_id = ? WHERE category_id NOT IN (" + marks + ")", withFallback);
        jdbc.update("DELETE FROM category_translations WHERE category_id NOT IN (" + marks + ")", ids);
        jdbc.update("DELETE FROM tool_categories WHERE id NOT IN (" + marks + ")", ids);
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
        td.setRelatedSlugs(String.join(",", StreamSupport.stream(t.path("related").spliterator(), false).map(JsonNode::asText).toList()));
        try {
            td.setDefinitionJson(mapper.writeValueAsString(t));
        } catch (Exception ignored) {}
    }

    private Map<String, ToolCategory> seedCategories() {
        Map<String, ToolCategory> cats = new HashMap<>();
        for (CategorySeed g : CATEGORIES) {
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
            if ("cat_image".equals(g.code())) {
                cat.setSeoTitle("Free Online Image Tools - Convert, Compress, Resize & Edit Images | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_dev".equals(g.code())) {
                cat.setSeoTitle("Free Online Developer Tools - JSON, YAML, JWT, Regex, Hash & More | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_text".equals(g.code())) {
                cat.setSeoTitle("Free Online Text Tools - Clean, Format, Extract & Analyze Text | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_file".equals(g.code())) {
                cat.setSeoTitle("Free Online File & Archive Tools - ZIP, TAR.GZ, CSV, Excel, Hash & More | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_office".equals(g.code())) {
                cat.setSeoTitle("Free Online Document & Office Tools - Word, Excel, PowerPoint, RTF, ODT & More | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_data".equals(g.code())) {
                cat.setSeoTitle("Free Online Data & CSV Tools - Clean, Filter, Join, Pivot, Convert CSV to SQL & More | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_qr".equals(g.code())) {
                cat.setSeoTitle("Free Online QR Code & Barcode Tools - Generate, Scan, Bulk & Label Sheets | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_calc".equals(g.code())) {
                cat.setSeoTitle("Free Online Calculators - Scientific, Loan EMI, Mortgage, Percentage, BMI & Age | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_time".equals(g.code())) {
                cat.setSeoTitle("Free Online Date & Time Tools - Timezone Converter, Working Days & Countdown | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_unit".equals(g.code())) {
                cat.setSeoTitle("Free Online Unit Converters - Length, Weight, Temperature, Speed, Data Size & CSS | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_color".equals(g.code())) {
                cat.setSeoTitle("Free Online Color Tools - Color Picker, Harmony, Tints & Shades, Gradient & Contrast | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if (XK_SEO_TITLES.containsKey(g.code())) {
                cat.setSeoTitle(XK_SEO_TITLES.get(g.code()));
                cat.setSeoDescription(g.desc());
            }
            if (cat.getSeoTitle() == null) cat.setSeoTitle(g.name() + " Online - Free " + ("cat_image".equals(g.code()) ? "Image" : "PDF") + " Tools | ShadowTools");
            if (cat.getSeoDescription() == null) cat.setSeoDescription(g.desc());
            ToolCategory saved = categoryRepository.save(cat);
            ensureCategoryTranslations(saved, g.khName(), g.khDesc());
            cats.put(g.code(), saved);
        }
        return cats;
    }

    private void ensureCategoryTranslations(ToolCategory c, String khName, String khDesc) {
        CategoryTranslation en = categoryTranslations.get(c.getId() + "|en");
        boolean enNew = en == null;
        if (enNew) en = new CategoryTranslation();
        en.setCategory(c);
        en.setLocale("en");
        en.setName(c.getName());
        en.setDescription(c.getDescription());
        en.setSeoTitle(c.getSeoTitle());
        en.setSeoDescription(c.getSeoDescription());
        en.setIntroContent(c.getIntroContent());
        en.setNeedsReview(false);
        if (enNew || !inTx()) { en = categoryTranslationRepository.save(en); categoryTranslations.put(c.getId() + "|en", en); }

        CategoryTranslation kh = categoryTranslations.get(c.getId() + "|kh");
        boolean khNew = kh == null;
        if (khNew) kh = new CategoryTranslation();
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
        if (khNew || !inTx()) { kh = categoryTranslationRepository.save(kh); categoryTranslations.put(c.getId() + "|kh", kh); }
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
        if (enNew || !inTx()) { en = toolTranslationRepository.save(en); toolTranslations.put(t.getId() + "|en", en); }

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
        if (khNew || !inTx()) { kh = toolTranslationRepository.save(kh); toolTranslations.put(t.getId() + "|kh", kh); }
    }

    private JsonNode read(String path) throws IOException {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return mapper.readTree(in);
        }
    }
}
