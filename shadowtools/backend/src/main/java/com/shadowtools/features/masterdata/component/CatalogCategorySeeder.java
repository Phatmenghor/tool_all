package com.shadowtools.features.masterdata.component;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.masterdata.models.CategoryTranslation;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.repository.CategoryTranslationRepository;
import com.shadowtools.features.masterdata.repository.ToolCategoryRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Maintains the curated top-level catalog categories and their localized metadata. */
@Component
@RequiredArgsConstructor
public class CatalogCategorySeeder {

    private final ToolCategoryRepository categoryRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;

    @Value
    private static class CategorySeed {
        String code;
        String slug;
        String name;
        String khName;
        String icon;
        String desc;
        String khDesc;
        int order;
        int planned;
    }

    private static final List<CategorySeed> CATEGORIES =
            List.of(
                    new CategorySeed(
                            "cat_pdf",
                            "pdf-tools",
                            "PDF Tools",
                            "ឧបករណ៍ PDF",
                            "FileText",
                            "All-in-one online PDF tools to merge, split, compress, convert,"
                                    + " reorder, protect, and sign PDF files.",
                            "ឧបករណ៍ PDF គ្រប់មុខសម្រាប់បញ្ចូល បំបែក បង្រួម បំលែង រៀបចំទំព័រ ការពារ"
                                    + " និងចុះហត្ថលេខា។",
                            1,
                            22),
                    new CategorySeed(
                            "cat_image",
                            "image-tools",
                            "Image Tools",
                            "ឧបករណ៍រូបភាព",
                            "Image",
                            "Free online image tools to convert, compress, resize, crop, edit,"
                                + " watermark, collage and clean your photos, with no software to"
                                + " install.",
                            "ឧបករណ៍រូបភាពឥតគិតថ្លៃ សម្រាប់បំលែង បង្រួម ប្តូរទំហំ កាត់ កែសម្រួល"
                                    + " ដាក់ស្លាកទឹក និងសម្អាតរូបថតរបស់អ្នក"
                                    + " ដោយមិនចាំបាច់ដំឡើងកម្មវិធី។",
                            2,
                            16),
                    new CategorySeed(
                            "cat_dev",
                            "developer-tools",
                            "Developer Tools",
                            "ឧបករណ៍អ្នកអភិវឌ្ឍន៍",
                            "Code2",
                            "Free online developer tools to format, convert, encode, hash, test and"
                                    + " generate JSON, YAML, SQL, JWT, regex, UUIDs and more, all"
                                    + " processed privately with no sign-up.",
                            "ឧបករណ៍អ្នកអភិវឌ្ឍន៍ឥតគិតថ្លៃ សម្រាប់រៀបចំ បំលែង អ៊ិនកូដ hash សាកល្បង"
                                    + " និងបង្កើត JSON, YAML, SQL, JWT, regex, UUID និងច្រើនទៀត"
                                    + " ដោយមិនចាំបាច់ចុះឈ្មោះ។",
                            3,
                            22),
                    new CategorySeed(
                            "cat_video",
                            "video-tools",
                            "Video Tools",
                            "ឧបករណ៍វីដេអូ",
                            "Video",
                            "Free online video tools: convert, compress to target size, trim,"
                                + " merge, resize, extract or mute audio, make GIFs, change speed"
                                + " and rotate videos.",
                            "ឧបករណ៍វីដេអូអនឡាញឥតគិតថ្លៃ៖ បំលែង បង្រួមតាមទំហំគោលដៅ កាត់ ភ្ជាប់"
                                + " ប្តូរទំហំ ទាញ ឬលុបសំឡេង បង្កើត GIF ប្តូរល្បឿន និងបង្វិលវីដេអូ។",
                            4,
                            10),
                    new CategorySeed(
                            "cat_audio",
                            "audio-tools",
                            "Audio Tools",
                            "ឧបករណ៍សំឡេង",
                            "Music",
                            "Free online audio tools: convert formats, trim, merge, compress,"
                                + " normalize volume, change speed and pitch, make ringtones and"
                                + " reduce noise.",
                            "ឧបករណ៍សំឡេងអនឡាញឥតគិតថ្លៃ៖ បំលែងទ្រង់ទ្រាយ កាត់ ភ្ជាប់ បង្រួម"
                                    + " ធ្វើឱ្យកម្រិតសំឡេងស្មើ ប្តូរល្បឿន បង្កើតសំឡេងរោទ៍"
                                    + " និងកាត់បន្ថយសំឡេងរំខាន។",
                            5,
                            8),
                    new CategorySeed(
                            "cat_text",
                            "text-tools",
                            "Text Tools",
                            "ឧបករណ៍អក្សរ",
                            "Type",
                            "Free online text tools to clean spaces and line breaks, find and"
                                + " replace, compare lists, extract emails and URLs, and count word"
                                + " frequency.",
                            "ឧបករណ៍អក្សរឥតគិតថ្លៃ សម្រាប់សម្អាតចន្លោះ និងបន្ទាត់ ស្វែងរក និងជំនួស"
                                    + " ប្រៀបធៀបបញ្ជី ទាញយកអ៊ីមែល និង URL និងរាប់ប្រេកង់ពាក្យ។",
                            6,
                            8),
                    new CategorySeed(
                            "cat_office",
                            "document-office-tools",
                            "Document & Office Tools",
                            "ឧបករណ៍ឯកសារ និងការិយាល័យ",
                            "Briefcase",
                            "Free online document and office tools to convert Word to text, HTML or"
                                    + " Markdown, merge Word and Excel files, split Excel sheets,"
                                    + " export slides to images and strip metadata.",
                            "ឧបករណ៍ឯកសារ និងការិយាល័យឥតគិតថ្លៃ សម្រាប់បំលែង Word ទៅអត្ថបទ HTML ឬ"
                                + " Markdown បញ្ចូល Word និង Excel បំបែក Excel និងលុបទិន្នន័យលាក់។",
                            7,
                            8),
                    new CategorySeed(
                            "cat_file",
                            "file-archive-tools",
                            "File & Archive Tools",
                            "ឧបករណ៍ឯកសារ និងបណ្ណសារ",
                            "FolderArchive",
                            "Free online file and archive tools to create, extract and inspect ZIP"
                                + " archives, convert between CSV and Excel, and generate or verify"
                                + " file hashes.",
                            "ឧបករណ៍ឯកសារ និងបណ្ណសារឥតគិតថ្លៃ សម្រាប់បង្កើត ស្រាយ និងពិនិត្យ ZIP"
                                    + " បំលែង CSV និង Excel និងគណនា ឬផ្ទៀងផ្ទាត់ hash ឯកសារ។",
                            8,
                            7),
                    new CategorySeed(
                            "cat_data",
                            "data-csv-tools",
                            "Data & CSV Tools",
                            "ឧបករណ៍ទិន្នន័យ និង CSV",
                            "Database",
                            "Free online data and CSV tools to clean, deduplicate, filter, sort,"
                                + " split CSV files and generate SQL INSERT statements privately"
                                + " with no sign-up.",
                            "ឧបករណ៍ទិន្នន័យ និង CSV ឥតគិតថ្លៃ សម្រាប់សម្អាត លុបជួរស្ទួន ត្រង តម្រៀប"
                                    + " បំបែក CSV និងបង្កើតកូដ SQL INSERT ដោយមិនចាំបាច់ចុះឈ្មោះ។",
                            9,
                            6),
                    new CategorySeed(
                            "cat_qr",
                            "qr-barcode-tools",
                            "QR & Barcode Tools",
                            "ឧបករណ៍ QR និងបាកូដ",
                            "QrCode",
                            "Free online QR code and barcode tools to generate styled, Wi-Fi and"
                                    + " vCard QR codes, create barcodes and scan codes privately in"
                                    + " your browser.",
                            "ឧបករណ៍ QR code និងបាកូដឥតគិតថ្លៃ សម្រាប់បង្កើត QR Wi-Fi និង vCard"
                                    + " បង្កើតបាកូដ និងស្កេនកូដដោយផ្ទាល់ក្នុងកម្មវិធីរុករក។",
                            10,
                            6),
                    new CategorySeed(
                            "cat_calc",
                            "calculator-tools",
                            "Calculator Tools",
                            "ឧបករណ៍គណនា",
                            "Calculator",
                            "Free online calculators for scientific math, percentages, loans,"
                                + " mortgages, compound interest, discounts, sales tax, tips, age"
                                + " and BMI.",
                            "ម៉ាស៊ីនគិតលេខអនឡាញឥតគិតថ្លៃ សម្រាប់វិទ្យាសាស្ត្រ ភាគរយ កម្ចី EMI"
                                + " កម្ចីទិញផ្ទះ ការប្រាក់ផ្សំ ការបញ្ចុះតម្លៃ ពន្ធ អាយុ និង BMI។",
                            11,
                            10),
                    new CategorySeed(
                            "cat_unit",
                            "unit-conversion-tools",
                            "Unit Conversion Tools",
                            "ឧបករណ៍បំលែងឯកតា",
                            "ArrowLeftRight",
                            "Free online unit converters with exact maths for length, weight,"
                                    + " temperature, area, volume, speed, data storage and CSS"
                                    + " typography units.",
                            "ឧបករណ៍បំលែងឯកតាអនឡាញឥតគិតថ្លៃ សម្រាប់ប្រវែង ទម្ងន់ សីតុណ្ហភាព"
                                    + " ផ្ទៃក្រឡា មាឌ ល្បឿន ទំហំទិន្នន័យ និងឯកតា CSS។",
                            12,
                            8),
                    new CategorySeed(
                            "cat_time",
                            "date-time-tools",
                            "Date & Time Tools",
                            "ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលា",
                            "Clock",
                            "Free online date and time tools to convert timezones, plan global"
                                + " meetings, add or subtract time, count working days and track"
                                + " countdowns.",
                            "ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលាឥតគិតថ្លៃ សម្រាប់បម្លែងល្វែងម៉ោង"
                                + " រៀបចំការប្រជុំ បូកដកពេលវេលា រាប់ថ្ងៃធ្វើការ និងរាប់ថយក្រោយ។",
                            13,
                            5),
                    new CategorySeed(
                            "cat_color",
                            "color-tools",
                            "Color Tools",
                            "ឧបករណ៍ពណ៌",
                            "Palette",
                            "Free online color tools to pick colors, generate harmonies, build"
                                    + " tints and shades, design CSS gradients and check WCAG"
                                    + " contrast.",
                            "ឧបករណ៍ពណ៌អនឡាញឥតគិតថ្លៃ សម្រាប់ជ្រើសពណ៌ បង្កើតក្រុមពណ៌ ពណ៌ស្រាលងងឹត"
                                    + " CSS gradient និងពិនិត្យកម្រិត WCAG។",
                            14,
                            5),
                    new CategorySeed(
                            "cat_security",
                            "security-privacy-tools",
                            "Security & Privacy Tools",
                            "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាព",
                            "ShieldCheck",
                            "Free online security and privacy tools for AES-GCM encryption,"
                                + " encrypted file vaults, SSH keys, TOTP 2FA codes and password"
                                + " strength.",
                            "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាពឥតគិតថ្លៃ សម្រាប់អ៊ិនគ្រីប AES-GCM សោ SSH"
                                    + " កូដ TOTP 2FA និងពិនិត្យកម្លាំងពាក្យសម្ងាត់។",
                            15,
                            5),
                    new CategorySeed(
                            "cat_json",
                            "json-tools",
                            "JSON Tools",
                            "ឧបករណ៍ JSON",
                            "Braces",
                            "Free online JSON tools to format, validate, repair, compare, query and"
                                + " convert JSON, and to generate code, schemas and SQL from it."
                                + " Everything runs in your browser.",
                            "ឧបករណ៍ JSON អនឡាញឥតគិតថ្លៃ សម្រាប់រៀបចំ ផ្ទៀងផ្ទាត់ ជួសជុល ប្រៀបធៀប"
                                    + " សួរ និងបម្លែង JSON ព្រមទាំងបង្កើតកូដ schema និង SQL ពីវា។"
                                    + " ដំណើរការទាំងអស់ក្នុងកម្មវិធីរុករករបស់អ្នក។",
                            16,
                            144));

    private static final Map<String, String> XK_SEO_TITLES =
            Map.of(
                    "cat_json",
                            "Free JSON Tools - Formatter, Validator, Converter, Schema & Code"
                                    + " Generator | ShadowTools",
                    "cat_security",
                            "Free Security & Privacy Tools - AES Encrypt, SSH Keys, TOTP, Password"
                                    + " Entropy | ShadowTools",
                    "cat_audio",
                            "Free Audio Tools - Format Converter, Trimmer, Merger, Compressor,"
                                    + " Volume Normalizer | ShadowTools",
                    "cat_video",
                            "Free Video Tools - Video Converter, Compressor, Trimmer, Merger, GIF"
                                    + " Maker, Rotate & Crop | ShadowTools");

    /** Upserts the curated categories and their translations in the caller's transaction. */
    public Map<String, ToolCategory> seedCategories() {
        Map<String, CategoryTranslation> categoryTranslations = new HashMap<>();
        for (CategoryTranslation translation : categoryTranslationRepository.findAll()) {
            categoryTranslations.put(
                    translation.getCategory().getId() + "|" + translation.getLocale(), translation);
        }
        Map<String, ToolCategory> cats = new HashMap<>();
        for (CategorySeed g : CATEGORIES) {
            ToolCategory cat =
                    categoryRepository
                            .findByCode(g.getCode())
                            .orElseGet(
                                    () -> {
                                        ToolCategory c = new ToolCategory();
                                        c.setCode(g.getCode());
                                        return c;
                                    });
            cat.setParent(null);
            cat.setLevel(0);
            cat.setStatus(CategoryStatus.ACTIVE);
            cat.setName(g.getName());
            cat.setSlug(g.getSlug());
            cat.setIcon(g.getIcon());
            cat.setDescription(g.getDesc());
            cat.setSortOrder(g.getOrder());
            cat.setPlannedTools(g.getPlanned());
            if ("cat_image".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Image Tools - Convert, Compress, Resize & Edit Images |"
                                + " ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_dev".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Developer Tools - JSON, YAML, JWT, Regex, Hash & More |"
                                + " ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_text".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Text Tools - Clean, Format, Extract & Analyze Text |"
                                + " ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_file".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online File & Archive Tools - ZIP, TAR.GZ, CSV, Excel, Hash & More |"
                                + " ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_office".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Document & Office Tools - Word, Excel, PowerPoint, RTF, ODT &"
                                + " More | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_data".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Data & CSV Tools - Clean, Filter, Join, Pivot, Convert CSV to"
                                + " SQL & More | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_qr".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online QR Code & Barcode Tools - Generate, Scan, Bulk & Label Sheets"
                                + " | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_calc".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Calculators - Scientific, Loan EMI, Mortgage, Percentage, BMI"
                                + " & Age | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_time".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Date & Time Tools - Timezone Converter, Working Days &"
                                + " Countdown | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_unit".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Unit Converters - Length, Weight, Temperature, Speed, Data"
                                + " Size & CSS | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if ("cat_color".equals(g.getCode())) {
                cat.setSeoTitle(
                        "Free Online Color Tools - Color Picker, Harmony, Tints & Shades, Gradient"
                                + " & Contrast | ShadowTools");
                cat.setSeoDescription(g.getDesc());
            }
            if (XK_SEO_TITLES.containsKey(g.getCode())) {
                cat.setSeoTitle(XK_SEO_TITLES.get(g.getCode()));
                cat.setSeoDescription(g.getDesc());
            }
            if (cat.getSeoTitle() == null)
                cat.setSeoTitle(
                        g.getName()
                                + " Online - Free "
                                + ("cat_image".equals(g.getCode()) ? "Image" : "PDF")
                                + " Tools | ShadowTools");
            if (cat.getSeoDescription() == null) cat.setSeoDescription(g.getDesc());
            ToolCategory saved = categoryRepository.save(cat);
            ensureCategoryTranslations(categoryTranslations, saved, g.getKhName(), g.getKhDesc());
            cats.put(g.getCode(), saved);
        }
        return cats;
    }

    private void ensureCategoryTranslations(
            Map<String, CategoryTranslation> categoryTranslations,
            ToolCategory c,
            String khName,
            String khDesc) {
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
        if (enNew || !TransactionSynchronizationManager.isActualTransactionActive()) {
            en = categoryTranslationRepository.save(en);
            categoryTranslations.put(c.getId() + "|en", en);
        }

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
        if (khNew || !TransactionSynchronizationManager.isActualTransactionActive()) {
            kh = categoryTranslationRepository.save(kh);
            categoryTranslations.put(c.getId() + "|kh", kh);
        }
    }
}
