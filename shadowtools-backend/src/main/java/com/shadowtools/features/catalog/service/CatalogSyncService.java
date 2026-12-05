package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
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
 * Loads the platform registry idempotently on startup: the curated PDF Tools category (62 flagship tools: 61 server-side + the client-side pdf-reader), the Image Tools category (60) and the Developer Tools category (68).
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

    // Start-up caches: the whole registry is preloaded once so the sync does not issue ~6,000 single-row SELECTs / merges.
    private final Map<String, ToolDefinition> toolsByCode = new HashMap<>();
    private final Map<String, ToolDefinition> toolsBySlug = new HashMap<>();
    private final Map<String, ToolTranslation> toolTranslations = new HashMap<>();
    private final Map<String, CategoryTranslation> categoryTranslations = new HashMap<>();

    private record CategorySeed(String code, String slug, String name, String khName, String icon, String desc, String khDesc, int order, int planned) {}

    private static final List<CategorySeed> CATEGORIES = List.of(
            new CategorySeed("cat_pdf", "pdf-tools", "PDF Tools", "ឧបករណ៍ PDF", "FileText", "All-in-one online PDF tools to merge, split, compress, convert, edit, OCR, and sign PDF files.", "ឧបករណ៍ PDF គ្រប់មុខសម្រាប់បញ្ចូល បំបែក បង្រួម បំលែង កែសម្រួល OCR និងចុះហត្ថលេខា។", 1, 62),
            new CategorySeed("cat_image", "image-tools", "Image Tools", "ឧបករណ៍រូបភាព", "Image",
                    "Free online image tools to convert, compress, resize, crop, edit, watermark and clean your photos, with no software to install.",
                    "ឧបករណ៍រូបភាពឥតគិតថ្លៃ សម្រាប់បំលែង បង្រួម ប្តូរទំហំ កាត់ កែសម្រួល ដាក់ស្លាកទឹក និងសម្អាតរូបថតរបស់អ្នក ដោយមិនចាំបាច់ដំឡើងកម្មវិធី។", 2, 60),
            new CategorySeed("cat_dev", "developer-tools", "Developer Tools", "ឧបករណ៍អ្នកអភិវឌ្ឍន៍", "Code2",
                    "Free online developer tools to format, convert, encode, hash, test and generate JSON, YAML, XML, JWT, regex, UUIDs, QR codes and more, all processed privately with no sign-up.",
                    "ឧបករណ៍អ្នកអភិវឌ្ឍន៍ឥតគិតថ្លៃ សម្រាប់រៀបចំ បំលែង អ៊ិនកូដ hash សាកល្បង និងបង្កើត JSON, YAML, XML, JWT, regex, UUID, QR code និងច្រើនទៀត ដោយមិនចាំបាច់ចុះឈ្មោះ។", 3, 68),
            new CategorySeed("cat_text", "text-tools", "Text Tools", "ឧបករណ៍អក្សរ", "Type",
                    "Free online text tools to clean, format, transform, extract and analyze text: remove extra spaces and line breaks, find and replace, shuffle and compare lists, extract emails and URLs, count words and more, all processed privately with no sign-up.",
                    "ឧបករណ៍អក្សរឥតគិតថ្លៃ សម្រាប់សម្អាត រៀបចំ បំលែង ទាញយក និងវិភាគអក្សរ៖ លុបចន្លោះ និងការចុះបន្ទាត់លើស ស្វែងរក និងជំនួស លាយ និងប្រៀបធៀបបញ្ជី ទាញយកអ៊ីមែល និង URL រាប់ពាក្យ និងច្រើនទៀត ដោយមិនចាំបាច់ចុះឈ្មោះ។", 4, 30),
            new CategorySeed("cat_file", "file-archive-tools", "File & Archive Tools", "ឧបករណ៍ឯកសារ និងបណ្ណសារ", "FolderArchive",
                    "Free online file and archive tools to zip and unzip, work with tar.gz and gzip, convert CSV, Excel and JSON, hash and compare files, split and merge big files, convert Base64, line endings and encodings, and inspect SQLite databases, all processed privately with no sign-up.",
                    "ឧបករណ៍ឯកសារ និងបណ្ណសារឥតគិតថ្លៃ សម្រាប់បង្កើត និងស្រាយ ZIP ធ្វើការជាមួយ tar.gz និង gzip បំលែង CSV, Excel និង JSON គណនា hash និងប្រៀបធៀបឯកសារ បំបែក និងភ្ជាប់ឯកសារធំ បំលែង Base64 ចុងបន្ទាត់ និងការអ៊ិនកូដ ព្រមទាំងពិនិត្យមូលដ្ឋានទិន្នន័យ SQLite ដោយមិនចាំបាច់ចុះឈ្មោះ។", 5, 28),
            new CategorySeed("cat_office", "document-office-tools", "Document & Office Tools", "ឧបករណ៍ឯកសារ និងការិយាល័យ", "Briefcase",
                    "Free online document and office tools to convert Word, RTF and ODT, turn Markdown, HTML and text into Word, merge Word, Excel and PowerPoint files, clean and inspect spreadsheets and slides, extract pictures, and remove hidden metadata, all processed privately with no sign-up.",
                    "ឧបករណ៍ឯកសារ និងការិយាល័យឥតគិតថ្លៃ សម្រាប់បំលែង Word, RTF និង ODT បំលែង Markdown, HTML និងអត្ថបទទៅជា Word បញ្ចូលឯកសារ Word, Excel និង PowerPoint សម្អាត និងពិនិត្យសៀវភៅបញ្ជី និងស្លាយ ទាញយករូបភាព និងលុបទិន្នន័យលាក់ ដោយមិនចាំបាច់ចុះឈ្មោះ។", 6, 34),
            new CategorySeed("cat_data", "data-csv-tools", "Data & CSV Tools", "ឧបករណ៍ទិន្នន័យ និង CSV", "Database",
                    "Free online data and CSV tools to clean, filter, sort, split, pivot and join CSV files, profile, validate, compare and anonymize data, and convert CSV to SQL, Markdown, HTML and NDJSON or generate mock data, all processed privately with no sign-up.",
                    "ឧបករណ៍ទិន្នន័យ និង CSV ឥតគិតថ្លៃ សម្រាប់សម្អាត ត្រង តម្រៀប បំបែក pivot និងភ្ជាប់ឯកសារ CSV វិភាគ ពិនិត្យ ប្រៀបធៀប និងលាក់អត្តសញ្ញាណទិន្នន័យ បំលែង CSV ទៅ SQL, Markdown, HTML និង NDJSON ឬបង្កើតទិន្នន័យសាកល្បង ដោយមិនចាំបាច់ចុះឈ្មោះ។", 7, 24),
            new CategorySeed("cat_qr", "qr-barcode-tools", "QR & Barcode Tools", "ឧបករណ៍ QR និងបាកូដ", "QrCode",
                    "Free online QR code and barcode tools to make Wi-Fi, contact, email, SMS, location, event and WhatsApp QR codes, style them with a logo, create EAN, UPC, Code 128 and ISBN barcodes in bulk, scan codes from pictures and PDFs, check digits, and print label sheets, all processed privately with no sign-up.",
                    "ឧបករណ៍ QR code និងបាកូដឥតគិតថ្លៃ សម្រាប់បង្កើត QR code Wi-Fi ទំនាក់ទំនង អ៊ីមែល SMS ទីតាំង ព្រឹត្តិការណ៍ និង WhatsApp តុបតែងដោយឡូហ្គោ បង្កើតបាកូដ EAN, UPC, Code 128 និង ISBN ជាបណ្តុំ ស្កេនកូដពីរូបភាព និង PDF ពិនិត្យខ្ទង់ត្រួតពិនិត្យ និងបោះពុម្ពសន្លឹកស្លាក ដោយមិនចាំបាច់ចុះឈ្មោះ។", 8, 22),
            new CategorySeed("cat_calc", "calculator-tools", "Calculator Tools", "ឧបករណ៍គណនា", "Calculator",
                    "Free online calculators for maths, money, dates and health: scientific, percentage, fraction and statistics calculators, loan EMI, mortgage, compound interest, ROI, margin, discount and tax calculators, age and date calculators, GPA, BMI and calorie calculators, a unit converter, geometry and a random number generator, all calculated privately with no sign-up.",
                    "ម៉ាស៊ីនគិតលេខអនឡាញឥតគិតថ្លៃ សម្រាប់គណិតវិទ្យា លុយ កាលបរិច្ឆេទ និងសុខភាព៖ ម៉ាស៊ីនគិតវិទ្យាសាស្ត្រ ភាគរយ ប្រភាគ និងស្ថិតិ ការបង់កម្ចី EMI កម្ចីទិញផ្ទះ ការប្រាក់ផ្សំ ROI រឹមចំណេញ ការបញ្ចុះតម្លៃ និងពន្ធ ម៉ាស៊ីនគិតអាយុ និងកាលបរិច្ឆេទ GPA BMI និងកាឡូរី ឧបករណ៍បម្លែងឯកតា ធរណីមាត្រ និងកម្មវិធីបង្កើតលេខចៃដន្យ ទាំងអស់គណនាដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 9, 28),
            new CategorySeed("cat_time", "date-time-tools", "Date & Time Tools", "ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលា", "Clock",
                    "Free online date and time tools: convert time zones and Unix timestamps, plan world meetings, check business hours and DST changes, count working days, convert and sort date formats, build schedules, find leap years, moon phases, sunrise, sunset and equinoxes, all privately with no sign-up.",
                    "ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលាអនឡាញឥតគិតថ្លៃ៖ បម្លែងល្វែងម៉ោង រៀបចំការប្រជុំជុំវិញពិភពលោក ប្តូររវាង UTC ISO 8601 និង Unix time ពិនិត្យការប្តូរម៉ោងរដូវ រាប់ថ្ងៃធ្វើការ បូក ឬដកពេលវេលា រាប់ថយក្រោយទៅកាលបរិច្ឆេទ បង្កើតកាលវិភាគដែលកើតឡើងម្តងទៀត និងប្រាក់ខែ រកលេខសប្តាហ៍ និងត្រីមាសសារពើពន្ធ ពិនិត្យឆ្នាំអធិកសុរទិន បង្កើតប្រតិទិន មើលដំណាក់កាលព្រះច័ន្ទ ម៉ោងថ្ងៃរះ និងថ្ងៃលិច និងបម្លែងលេខរ៉ូម៉ាំង និងឯកតាពេលវេលា ទាំងអស់គណនាដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 10, 30),
            new CategorySeed("cat_unit", "unit-conversion-tools", "Unit Conversion Tools", "ឧបករណ៍បំលែងឯកតា", "ArrowLeftRight",
                    "Free online unit converters with exact maths: length, weight, temperature, area, volume, speed, pressure, energy, power, data sizes, CSS pixels, electrical units, decibels, cooking measures, shoe and paper sizes and SI prefixes, each with the formula and an all-units table, all private with no sign-up.",
                    "ឧបករណ៍បំលែងឯកតាអនឡាញឥតគិតថ្លៃ ដោយគណិតវិទ្យាត្រឹមត្រូវ៖ ប្រវែង ទម្ងន់ សីតុណ្ហភាព ផ្ទៃក្រឡា មាឌ ល្បឿន សម្ពាធ ថាមពល អានុភាព ទំហំទិន្នន័យ ឯកតា CSS ឯកតាអគ្គិសនី ដេស៊ីប៊ែល រង្វាស់ចម្អិនអាហារ ទំហំស្បែកជើង និងក្រដាស និងបុព្វបទ SI ទាំងអស់បង្ហាញរូបមន្ត និងតារាងឯកតាទាំងអស់ ហើយគណនាដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 11, 28),
            new CategorySeed("cat_random", "random-generator-tools", "Random & Generator Tools", "ឧបករណ៍ចៃដន្យ និងបង្កើត", "Dices",
                    "Free online random and generator tools: make GUIDs, Nano IDs, API keys, passphrases and PINs with secure randomness, fake test names, e-mails and addresses, roll dice, flip coins, draw lottery numbers, shuffle cards, split teams, spin a wheel, plus random colours, IPs, dates and strings, all private.",
                    "ឧបករណ៍ចៃដន្យ និងបង្កើតអនឡាញឥតគិតថ្លៃ៖ បង្កើត GUID Nano ID API key ឃ្លាសម្ងាត់ និង PIN ដោយភាពចៃដន្យដែលមានសុវត្ថិភាព បង្កើតឈ្មោះ អ៊ីមែល និងអាសយដ្ឋានសាកល្បងក្លែងក្លាយ ទម្លាក់កូនគុជ បោះកាក់ ចាប់ឆ្នោត ក្រឡុកបៀរ បែងចែកក្រុម វិលកង់សម្រេចចិត្ត ព្រមទាំងពណ៌ IP កាលបរិច្ឆេទ និងខ្សែអក្សរចៃដន្យ ទាំងអស់ធ្វើដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 12, 26),
            new CategorySeed("cat_color", "color-tools", "Color Tools", "ឧបករណ៍ពណ៌", "Palette",
                    "Free online color tools: build palettes from one color, tints and shades, color-blindness simulation, readable text colors, WCAG contrast matrix, mixers, gradients, mesh gradients, swatch cards, OKLCH, Lab, HSV, CMYK and Delta E converters. Private, no sign-up.",
                    "ឧបករណ៍ពណ៌អនឡាញឥតគិតថ្លៃ៖ បង្កើតក្រុមពណ៌ ពណ៌ស្រាល និងងងឹត ក្លែងធ្វើការមិនស្គាល់ពណ៌ ពណ៌អក្សរដែលអានបាន តារាងកម្រិត WCAG ឧបករណ៍លាយពណ៌ ជម្រាលពណ៌ កាតគំរូ និងបំលែង OKLCH Lab HSV CMYK Delta E ទាំងអស់ធ្វើដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 13, 22),
            new CategorySeed("cat_font", "font-typography-tools", "Font & Typography Tools", "ឧបករណ៍ពុម្ពអក្សរ និងការរចនាអក្សរ", "ALargeSmall",
                    "Free online font and typography tools: pair fonts, build type scales, fluid clamp() sizes and variable-font CSS, generate @font-face, system stacks, Google Fonts snippets and text effects, inspect, convert (TTF, OTF, WOFF), subset and Base64-encode font files, and check Unicode coverage, metrics and contrast. Private, no sign-up.",
                    "ឧបករណ៍ពុម្ពអក្សរអនឡាញឥតគិតថ្លៃ៖ ផ្គូផ្គងពុម្ពអក្សរ បង្កើតមាត្រដ្ឋានទំហំអក្សរ ទំហំ clamp() បត់បែន និង CSS ពុម្ពអក្សរអថេរ បង្កើត @font-face បញ្ជីពុម្ពអក្សរប្រព័ន្ធ កូដ Google Fonts និងបែបផែនអក្សរ ពិនិត្យ បំលែង (TTF OTF WOFF) កាត់បន្ថយ និងបំលែងពុម្ពអក្សរទៅ Base64 ព្រមទាំងពិនិត្យ Unicode រង្វាស់ និងកម្រិតពណ៌ ទាំងអស់ធ្វើដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 14, 22),
// XK-SEED-BEGIN
            new CategorySeed("cat_gif", "gif-animation-tools", "GIF & Animation Tools", "ឧបករណ៍ GIF និងចលនា", "Film",
                    "Free online GIF and animation tools: make GIFs and animated WebP from pictures, optimise and resize GIFs, extract frames, change speed, reverse, loop, rotate, add text, reduce colours, build sprite sheets and loading spinners, and inspect frames. Private, no sign-up.",
                    "ឧបករណ៍ GIF និងចលនាអនឡាញឥតគិតថ្លៃ៖ បង្កើត GIF និង WebP មានចលនាពីរូបភាព បង្កើនប្រសិទ្ធភាព និងកែទំហំ GIF ទាញស៊ុម ប្តូរល្បឿន ត្រឡប់ រង្វិល បង្វិល បន្ថែមអក្សរ កាត់បន្ថយពណ៌ បង្កើតតារាង sprite និងរូប loading ព្រមទាំងពិនិត្យស៊ុម ទាំងអស់ធ្វើដោយឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 15, 20),
            new CategorySeed("cat_seo", "seo-website-tools", "SEO & Website Management Tools", "ឧបករណ៍ SEO និងគេហទំព័រ", "Globe",
                    "Free online SEO and website tools: build and validate XML sitemaps, robots.txt files, Open Graph and JSON-LD tags, hreflang and redirect rules, UTM links, security.txt and ads.txt, and audit headings, links and image alt text. Private, runs locally, no sign-up.",
                    "ឧបករណ៍ SEO និងគេហទំព័រអនឡាញឥតគិតថ្លៃ៖ បង្កើត និងផ្ទៀងផ្ទាត់ XML sitemap robots.txt ស្លាក Open Graph និង JSON-LD hreflang និងច្បាប់ redirect តំណ UTM security.txt និង ads.txt ព្រមទាំងត្រួតពិនិត្យចំណងជើង តំណ និងអក្សរ alt រូបភាព។ ឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 16, 20),
            new CategorySeed("cat_security", "security-privacy-tools", "Security & Privacy Tools", "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាព", "ShieldCheck",
                    "Free online security and privacy tools: AES-256-GCM text and file encryption, PBKDF2 and scrypt hashing, SSH key and CSR generators, TOTP codes, CSP and CORS builders, PII and secret redaction, API key leak scanning, SRI hashes, PEM and DER conversion and password entropy.",
                    "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាពអនឡាញឥតគិតថ្លៃ៖ អ៊ិនគ្រីបអក្សរ និងឯកសារ AES-256-GCM hash PBKDF2 និង scrypt ឧបករណ៍បង្កើតសោ SSH និង CSR កូដ TOTP ឧបករណ៍បង្កើត CSP និង CORS ការលុបព័ត៌មានផ្ទាល់ខ្លួន ស្កែន API key លេចធ្លាយ SRI បម្លែង PEM និង DER និង entropy ពាក្យសម្ងាត់។", 17, 20),
            new CategorySeed("cat_charts", "data-visualization-tools", "Data Visualization & Chart Tools", "ឧបករណ៍ក្រាហ្វិកទិន្នន័យ", "BarChart3",
                    "Free online chart makers: bar, line, area, pie, donut, scatter, bubble, histogram, box plot, radar, heatmap, funnel, gauge, Gantt, sparkline and KPI card from pasted CSV or JSON. Download sharp SVG or high-resolution PNG. Private, no sign-up, nothing leaves our server.",
                    "ឧបករណ៍បង្កើតតារាងអនឡាញឥតគិតថ្លៃ៖ របារ បន្ទាត់ តំបន់ រង្វង់ donut scatter bubble histogram box plot radar heatmap funnel gauge Gantt sparkline និងកាត KPI ពី CSV ឬ JSON ដែលបិទភ្ជាប់។ ទាញយក SVG ច្បាស់ ឬ PNG គុណភាពខ្ពស់។ ឯកជន ដោយមិនចាំបាច់ចុះឈ្មោះ។", 18, 20),
            new CategorySeed("cat_social", "social-media-tools", "Social Media Tools", "ឧបករណ៍បណ្តាញសង្គម", "Share2",
                    "Free online social media tools: resize pictures for Instagram, Story, YouTube, X, LinkedIn and Facebook, split carousels and grids, preview YouTube thumbnail safe zones, check character limits, clean hashtags, split threads, format chapters, make link-in-bio pages and share cards.",
                    "ឧបករណ៍បណ្តាញសង្គមអនឡាញឥតគិតថ្លៃ៖ កែទំហំរូបភាពសម្រាប់ Instagram Story YouTube X LinkedIn និង Facebook បំបែក carousel និង grid មើលតំបន់សុវត្ថិភាព thumbnail ពិនិត្យដែនកំណត់តួអក្សរ សម្អាត hashtag បំបែក thread រៀបចំ chapter បង្កើតទំព័រ link-in-bio និងកាតចែករំលែក។", 19, 20),
            new CategorySeed("cat_accounting", "accounting-invoicing-tools", "Accounting & Invoicing Tools", "ឧបករណ៍គណនេយ្យ និងវិក្កយបត្រ", "Receipt",
                    "Free online accounting and invoicing tools: make PDF invoices, receipts, credit notes and petty cash vouchers, summarise expenses, calculate depreciation, age receivables, find break-even, work out payroll, commission and cash runway, reconcile bank statements and validate journals.",
                    "ឧបករណ៍គណនេយ្យ និងវិក្កយបត្រអនឡាញឥតគិតថ្លៃ៖ បង្កើតវិក្កយបត្រ បង្កាន់ដៃ លិខិតឥណទាន និងប័ណ្ណសាច់ប្រាក់តូច PDF សង្ខេបចំណាយ គណនាការរំលស់ វិភាគអាយុគណនីត្រូវទទួល រកចំណុចស្មើទុន គណនាប្រាក់បៀវត្សរ៍ កុំមីស្យុង runway សាច់ប្រាក់ ផ្ទៀងផ្ទាត់ធនាគារ និងទិនានុប្បវត្តិ។", 20, 20),
            new CategorySeed("cat_business", "business-ecommerce-tools", "Business & E-Commerce Tools", "ឧបករណ៍អាជីវកម្ម និងពាណិជ្ជកម្ម", "Store",
                    "Free online business and e-commerce tools: make PDF quotes, purchase orders and packing slips, generate SKU and batch codes, calculate EOQ and reorder points, classify stock ABC, check marketplace profit, dimensional weight, unit prices, bulk discounts, LTV, MRR and return policies.",
                    "ឧបករណ៍អាជីវកម្ម និងពាណិជ្ជកម្មអនឡាញឥតគិតថ្លៃ៖ បង្កើតសម្រង់តម្លៃ បញ្ជាទិញ និងបញ្ជីវេចខ្ចប់ PDF បង្កើតកូដ SKU និងបាច់ គណនា EOQ និងចំណុចបញ្ជាទិញ បែងចែកស្តុក ABC ពិនិត្យប្រាក់ចំណេញទីផ្សារ ទម្ងន់មាឌ តម្លៃឯកតា បញ្ចុះតម្លៃបរិមាណ LTV MRR និងគោលការណ៍ប្រគល់ទំនិញ។", 21, 20),
            new CategorySeed("cat_print", "printing-scanning-tools", "Printing & Scanning Tools", "ឧបករណ៍បោះពុម្ព និងស្កេន", "Printer",
                    "Free online printing and scanning tools: make passport photo sheets and label sheets, clean up and straighten scans, split posters into pages, add bleed and crop marks, check print DPI, print flashcards, badges and graph paper, plan duplex page order and estimate ink coverage.",
                    "ឧបករណ៍បោះពុម្ព និងស្កេនអនឡាញឥតគិតថ្លៃ៖ បង្កើតសន្លឹករូបថតលិខិតឆ្លងដែន និងស្លាក សម្អាត និងកែស្កេនឱ្យត្រង់ បំបែកផ្ទាំងរូបជាទំព័រ បន្ថែម bleed និងស្លាកកាត់ ពិនិត្យ DPI បោះពុម្ពកាតរៀន ស្លាកឈ្មោះ និងក្រដាសក្រាហ្វ គ្រោងលំដាប់ទំព័រពីរមុខ និងប៉ាន់ស្មានគម្របទឹកថ្នាំ។", 22, 20),
            new CategorySeed("cat_project", "project-productivity-tools", "Project & Productivity Tools", "ឧបករណ៍គម្រោង និងផលិតភាព", "Kanban",
                    "Free online project and productivity tools: timesheets, critical path and milestone planning, sprint capacity, RACI matrices, PERT estimates, meeting minutes, Eisenhower priorities, printable habit trackers and planners, OKR progress, checklists, standup digests, risk matrices and decision scoring.",
                    "ឧបករណ៍គម្រោង និងផលិតភាពអនឡាញឥតគិតថ្លៃ៖ តារាងម៉ោង ផ្លូវសំខាន់ និងចំណុចសំខាន់ សមត្ថភាពស្ព្រីន តារាង RACI ការប៉ាន់ស្មាន PERT កំណត់ហេតុប្រជុំ អាទិភាព Eisenhower តារាងទម្លាប់ និងកាលវិភាគបោះពុម្ព វឌ្ឍនភាព OKR បញ្ជីត្រួតពិនិត្យ ហានិភ័យ និងការដាក់ពិន្ទុសម្រេចចិត្ត។", 23, 20),
            new CategorySeed("cat_edu", "education-career-forms-tools", "Education, Career & Forms Tools", "ឧបករណ៍អប់រំ ការងារ និងទម្រង់", "GraduationCap",
                    "Free online education, career and forms tools: generate APA, MLA, Chicago, IEEE and BibTeX citations, shuffle exams, build Anki cards, plan study time, calculate final grades, make ATS resumes and cover letters, count experience, track applications, and create surveys, forms, certificates and rubrics.",
                    "ឧបករណ៍អប់រំ ការងារ និងទម្រង់អនឡាញឥតគិតថ្លៃ៖ បង្កើតការដកស្រង់ APA MLA Chicago IEEE និង BibTeX លាយសំណួរប្រឡង បង្កើតកាត Anki រៀបចំពេលសិក្សា គណនាពិន្ទុចុងក្រោយ បង្កើតប្រវត្តិរូប ATS និងលិខិតគម្រប រាប់បទពិសោធន៍ តាមដានពាក្យសុំ និងបង្កើតកម្រងសំណួរ ទម្រង់ វិញ្ញាបនបត្រ និង rubric។", 24, 20),
            new CategorySeed("cat_geo", "location-geography-tools", "Location & Geography Tools", "ឧបករណ៍ទីតាំង និងភូមិសាស្ត្រ", "MapPin",
                    "Free online location and geography tools: convert coordinates between decimal, DMS, UTM and Plus Codes, measure distance and bearing, find polygon area, midpoints and destinations, convert GPX, KML and GeoJSON, analyze tracks, find sun position and solar noon, and plan great-circle routes.",
                    "ឧបករណ៍ទីតាំង និងភូមិសាស្ត្រអនឡាញឥតគិតថ្លៃ៖ បំលែងកូអរដោនេរវាងទសភាគ DMS UTM និង Plus Code វាស់ចម្ងាយ និងទិសដៅ រកក្រឡាផ្ទៃពហុកោណ ចំណុចកណ្តាល និងគោលដៅ បំលែង GPX KML និង GeoJSON វិភាគផ្លូវ រកទីតាំងព្រះអាទិត្យ និងថ្ងៃត្រង់ព្រះអាទិត្យ និងរៀបផែនការផ្លូវវង់ធំ។", 25, 20),
            new CategorySeed("cat_realestate", "real-estate-tools", "Real Estate Tools", "ឧបករណ៍អចលនទ្រព្យ", "Building2",
                    "Free online real estate tools: calculate rental yield and cap rate, property cash flow and ROI, rent vs buy, refinance break-even, extra mortgage payments, home affordability and DTI, land price per area, house flip MAO, NNN lease schedules, prorated rent, closing costs and paint and flooring needs.",
                    "ឧបករណ៍អចលនទ្រព្យអនឡាញឥតគិតថ្លៃ៖ គណនាអត្រាផលចំណេញជួល និង cap rate លំហូរសាច់ប្រាក់ និង ROI ជួល ឬទិញ ចំណុចស្មើ refinance ការបង់កម្ចីបន្ថែម សមត្ថភាពទិញផ្ទះ និង DTI តម្លៃដីក្នុងមួយឯកតា MAO ទិញលក់ផ្ទះ តារាងភតិសន្យា NNN ថ្លៃជួលតាមថ្ងៃ ថ្លៃបិទការទិញ និងតម្រូវការថ្នាំលាប និងកម្រាលឥដ្ឋ។", 26, 20),
            new CategorySeed("cat_science", "engineering-science-tools", "Engineering & Science Tools", "ឧបករណ៍វិស្វកម្ម និងវិទ្យាសាស្ត្រ", "Atom",
                    "Free online engineering and science calculators: Ohm's law, resistor colour codes, voltage dividers, filters, wire gauge and voltage drop, battery and solar sizing, kinematics, ideal gas law, molarity, molar mass, pH buffers, half-life, gear ratios, Reynolds number and RF link budget.",
                    "ម៉ាស៊ីនគណនាវិស្វកម្ម និងវិទ្យាសាស្ត្រអនឡាញឥតគិតថ្លៃ៖ ច្បាប់អូម កូដពណ៌រេស៊ីស្តង់ voltage divider តម្រង ខ្សែ និងការធ្លាក់វ៉ុល ថ្ម និងសូឡា ស៊ីនីម៉ាទិក ច្បាប់ឧស្ម័ន ម៉ូឡារីតេ ម៉ាស់ម៉ូល pH ពាក់កណ្តាលជីវិត សមាមាត្រប្រដាប់ធ្មេញ លេខ Reynolds និង RF link budget។", 27, 20),
            new CategorySeed("cat_health", "health-fitness-tools", "Health & Fitness Tools", "ឧបករណ៍សុខភាព និងកាយសម្បទា", "HeartPulse",
                    "Free online health and fitness tools: macro splits, running pace and race predictor, heart rate zones, one-rep max, daily water needs, ideal body weight, waist ratios, VO2 max, calories burned, pregnancy due date, caffeine and sleep debt, and blood pressure category.",
                    "ឧបករណ៍សុខភាព និងកាយសម្បទាអនឡាញឥតគិតថ្លៃ៖ ម៉ាក្រូ ល្បឿនរត់ និងការព្យាករណ៍ប្រណាំង តំបន់ចង្វាក់បេះដូង 1RM ទឹកប្រចាំថ្ងៃ ទម្ងន់ដ៏ល្អ សមាមាត្រចង្កេះ VO2 max កាឡូរីដុត ថ្ងៃសម្រាល កាហ្វេអ៊ីន និងបំណុលការគេង និងប្រភេទសម្ពាធឈាម។", 28, 20),
            new CategorySeed("cat_cooking", "cooking-recipe-tools", "Cooking & Recipe Tools", "ឧបករណ៍ធ្វើម្ហូប និងរូបមន្ត", "Utensils",
                    "Free online cooking and recipe tools: scale recipes with fractions, baker's percentages, pan size conversion, sourdough hydration, coffee ratios, pizza dough, roast times, brine ratios, ingredient substitutions, recipe cost, nutrition per serving and oven to air fryer conversion.",
                    "ឧបករណ៍ធ្វើម្ហូប និងរូបមន្តអនឡាញឥតគិតថ្លៃ៖ ប្តូរបរិមាណរូបមន្តជាប្រភាគ ភាគរយអ្នកដុតនំ បំលែងទំហំខ្ទះ ជាតិទឹក sourdough សមាមាត្រកាហ្វេ ម្សៅភីហ្សា ពេលដុតសាច់ សមាមាត្រទឹកអំបិល គ្រឿងផ្សំជំនួស តម្លៃរូបមន្ត អាហារូបត្ថម្ភក្នុងមួយចាន និងបំលែងឡទៅ air fryer។", 29, 20),
            new CategorySeed("cat_audio", "audio-tools", "Audio Tools", "ឧបករណ៍សំឡេង", "Music",
                    "Free online audio tools: convert MP3, WAV, FLAC, OGG, OPUS and M4A, trim, merge, compress to a target size, normalise volume, change speed and pitch, reverse, remove silence, fade, convert mono and stereo, make ringtones, draw waveforms, edit tags and inspect files.",
                    "ឧបករណ៍សំឡេងអនឡាញឥតគិតថ្លៃ៖ បំលែង MP3 WAV FLAC OGG OPUS និង M4A កាត់ ភ្ជាប់ បង្រួមតាមទំហំគោលដៅ ធ្វើឱ្យកម្រិតសំឡេងស្មើ ប្តូរល្បឿន និងកម្រិត បញ្ច្រាស លុបភាពស្ងាត់ fade បំលែង mono និង stereo បង្កើតសំឡេងរោទ៍ គូររលកសំឡេង កែ tag និងពិនិត្យឯកសារ។", 30, 20),
            new CategorySeed("cat_video", "video-tools", "Video Tools", "ឧបករណ៍វីដេអូ", "Video",
                    "Free online video tools: convert to MP4, WebM, MOV, MKV or AVI, compress to a target size for Discord or WhatsApp, trim, merge, resize and crop for Reels or TikTok, extract or remove audio, replace the soundtrack, make GIFs, grab frames, change speed, rotate, add watermarks and strip metadata.",
                    "ឧបករណ៍វីដេអូអនឡាញឥតគិតថ្លៃ៖ បំលែងទៅ MP4 WebM MOV MKV ឬ AVI បង្រួមតាមទំហំគោលដៅសម្រាប់ Discord ឬ WhatsApp កាត់ ភ្ជាប់ ប្តូរទំហំ និងកាត់សម្រាប់ Reels ឬ TikTok ទាញ ឬលុបសំឡេង ជំនួសសំឡេង បង្កើត GIF ទាញស៊ុម ប្តូរល្បឿន បង្វិល ដាក់ស្លាកទឹក និងលុបមេតា។", 31, 25),
            new CategorySeed("cat_db", "database-tools", "Database Tools", "ឧបករណ៍មូលដ្ឋានទិន្នន័យ", "Table2",
                    "Free online database tools: run safe read-only queries on a SQLite file, export tables, build CREATE TABLE and INSERT scripts from JSON or CSV, format and minify SQL, draw ER diagrams, convert SQL dialects, estimate Redis and storage size, build MongoDB queries and compare schemas.",
                    "ឧបករណ៍មូលដ្ឋានទិន្នន័យអនឡាញឥតគិតថ្លៃ៖ ដំណើរការសំណួរសុវត្ថិភាពអានតែប៉ុណ្ណោះលើឯកសារ SQLite នាំចេញតារាង បង្កើត CREATE TABLE និង INSERT ពី JSON ឬ CSV រៀបចំ និងបង្រួម SQL គូរ ER បំលែង SQL ប៉ាន់ស្មាន Redis និងទំហំផ្ទុក បង្កើតសំណួរ MongoDB និងប្រៀបធៀប schema។", 32, 20),
            new CategorySeed("cat_sysadmin", "system-admin-tools", "System Administration Tools", "ឧបករណ៍គ្រប់គ្រងប្រព័ន្ធ", "Terminal",
                    "Free online sysadmin tools: lint Dockerfiles and Compose files, generate nginx, Apache, systemd, Kubernetes, SSH and GitHub Actions configs, convert cron schedules, analyse access logs, diff .env files, build TLS cipher lists, and calculate RAID, bandwidth and JVM memory.",
                    "ឧបករណ៍គ្រប់គ្រងប្រព័ន្ធអនឡាញឥតគិតថ្លៃ៖ ពិនិត្យ Dockerfile និង Compose បង្កើតការកំណត់ nginx Apache systemd Kubernetes SSH និង GitHub Actions បំលែងកាលវិភាគ cron វិភាគ access log ប្រៀបធៀប .env បង្កើតបញ្ជី TLS cipher និងគណនា RAID កម្រិតបញ្ជូន និងអង្គចងចាំ JVM។", 33, 20),
            new CategorySeed("cat_api", "api-integration-tools", "API & Integration Tools", "ឧបករណ៍ API និងការតភ្ជាប់", "Plug",
                    "Free online API tools: validate OpenAPI specs, convert cURL to many languages, convert Postman collections, verify webhook HMAC signatures, format GraphQL, turn SDL into TypeScript, build OAuth PKCE URLs, plan rate limits and backoff, parse raw HTTP and SSE, and calculate latency percentiles.",
                    "ឧបករណ៍ API អនឡាញឥតគិតថ្លៃ៖ ផ្ទៀងផ្ទាត់ OpenAPI បំលែង cURL ទៅភាសាច្រើន បំលែង Postman ផ្ទៀងផ្ទាត់ហត្ថលេខា webhook HMAC រៀបចំ GraphQL បំលែង SDL ទៅ TypeScript បង្កើត OAuth PKCE URL គ្រោងដែនកំណត់អត្រា វិភាគ HTTP ដើម និង SSE និងគណនា latency percentile។", 34, 20),
            new CategorySeed("cat_email", "email-communication-tools", "Email & Communication Tools", "ឧបករណ៍អ៊ីមែល និងទំនាក់ទំនង", "Mail",
                    "Free online email tools: inspect raw email headers, build and check SPF, DKIM and DMARC records, make mailto links, HTML signatures and transactional email HTML, check subject lines, validate email lists, create ICS invites and vCards, build Slack and Discord messages, and read EML files.",
                    "ឧបករណ៍អ៊ីមែលអនឡាញឥតគិតថ្លៃ៖ ពិនិត្យ header អ៊ីមែលដើម បង្កើត និងពិនិត្យកំណត់ត្រា SPF DKIM និង DMARC បង្កើតតំណ mailto ហត្ថលេខា HTML និងអ៊ីមែលប្រតិបត្តិការ ពិនិត្យប្រធានបទ ផ្ទៀងផ្ទាត់បញ្ជីអ៊ីមែល បង្កើត ICS និង vCard បង្កើតសារ Slack និង Discord និងអានឯកសារ EML។", 35, 18),
            new CategorySeed("cat_home", "household-daily-life-tools", "Household & Daily Life Tools", "ឧបករណ៍គ្រួសារ និងជីវភាពប្រចាំថ្ងៃ", "Home",
                    "Free online household tools: plan a 50/30/20 budget, settle group expenses, estimate electricity and water bills, size an air conditioner or solar backup, plan a move, feed a pet, plan a garden, compare EV and gas cars, split receipts, and print packing, chore and home maintenance checklists.",
                    "ឧបករណ៍គ្រួសារអនឡាញឥតគិតថ្លៃ៖ រៀបចំថវិកា 50/30/20 ទូទាត់ចំណាយក្រុម ប៉ាន់ស្មានវិក្កយបត្រអគ្គិសនី និងទឹក កំណត់ទំហំម៉ាស៊ីនត្រជាក់ ឬសូឡាបម្រុង រៀបចំការផ្ទាស់ទី ចិញ្ចឹមសត្វចិញ្ចឹម រៀបចំសួន ប្រៀបធៀបឡាន EV និងសាំង ចែកវិក្កយបត្រ និងបោះពុម្ពបញ្ជីវ៉ាលី ការងារផ្ទះ និងថែទាំផ្ទះ។", 36, 20),
            new CategorySeed("cat_prompt", "ai-prompt-utilities", "AI & Prompt Engineering Tools", "ឧបករណ៍ AI និង Prompt", "Sparkles",
                    "Free offline prompt tools: estimate tokens and context-window use, expand prompt templates from CSV or JSON, validate fine-tuning JSONL, convert chat transcripts, calculate API cost, build JSON Schemas, chunk text for RAG, diff prompts, scrub personal data and secrets, and size embedding storage.",
                    "ឧបករណ៍ prompt ឥតគិតថ្លៃដំណើរការក្នុងម៉ាស៊ីន៖ ប៉ាន់ស្មាន token និងការប្រើ context window ពង្រីកគំរូ prompt ពី CSV ឬ JSON ផ្ទៀងផ្ទាត់ JSONL fine-tuning បំលែងប្រតិចារិកជជែក គណនាថ្លៃ API បង្កើត JSON Schema បំបែកអត្ថបទសម្រាប់ RAG ប្រៀបធៀប prompt លុបទិន្នន័យផ្ទាល់ខ្លួន និងសម្ងាត់ និងគណនាទំហំ embedding។", 37, 16),
            new CategorySeed("cat_legal", "legal-compliance-tools", "Legal & Compliance Templates", "ឧបករណ៍ច្បាប់ និងគោលការណ៍", "Scale",
                    "Free offline legal template tools: generate Privacy Policy, Terms of Service, Cookie Policy and consent config, NDA and freelance contract PDFs, DMCA notices, GDPR request replies, LICENSE files, accessibility statements, imprint pages and disclaimers, and calculate SLA downtime. Drafts only, not legal advice.",
                    "ឧបករណ៍គំរូច្បាប់ឥតគិតថ្លៃដំណើរការក្នុងម៉ាស៊ីន៖ បង្កើតគោលការណ៍ឯកជនភាព លក្ខខណ្ឌប្រើប្រាស់ គោលការណ៍ Cookie NDA និងកិច្ចសន្យាសេរី PDF លិខិត DMCA ចម្លើយសំណើ GDPR ឯកសារ LICENSE សេចក្តីថ្លែងការណ៍ភាពងាយស្រួល ទំព័រ imprint និងការបដិសេធ ហើយគណនា downtime SLA។ ជាសេចក្តីព្រាង មិនមែនដំបូន្មានច្បាប់ទេ។", 38, 14)
// XK-SEED-END
    );

// XK-SEO-BEGIN
    private static final Map<String, String> XK_SEO_TITLES = Map.ofEntries(
            Map.entry("cat_gif", "Free Online GIF & Animation Tools - GIF Maker, Optimizer, Resizer, Frame Extractor, Sprite Sheet | ShadowTools"),
            Map.entry("cat_seo", "Free SEO & Website Tools - Sitemap, Robots.txt, JSON-LD, Open Graph, Hreflang, UTM | ShadowTools"),
            Map.entry("cat_security", "Free Security & Privacy Tools - AES Encrypt, SSH Keys, TOTP, CSP, CORS, Secret Scanner | ShadowTools"),
            Map.entry("cat_charts", "Free Online Chart Maker - Bar, Line, Pie, Scatter, Heatmap, Gantt, Gauge (SVG & PNG) | ShadowTools"),
            Map.entry("cat_social", "Free Social Media Tools - Image Resizer, Carousel Splitter, Hashtag Cleaner, Thread Splitter | ShadowTools"),
            Map.entry("cat_accounting", "Free Accounting & Invoicing Tools - PDF Invoice, Receipt, Depreciation, Payroll, Bank Reconciliation | ShadowTools"),
            Map.entry("cat_business", "Free Business & E-Commerce Tools - Quote PDF, Purchase Order, EOQ, Marketplace Profit, Dimensional Weight | ShadowTools"),
            Map.entry("cat_print", "Free Printing & Scanning Tools - Passport Photo Sheet, Label Sheets, Deskew Scan, Poster Tiler, DPI Checker | ShadowTools"),
            Map.entry("cat_project", "Free Project & Productivity Tools - Critical Path, RACI, PERT, OKR, Risk Matrix, Printable Planners | ShadowTools"),
            Map.entry("cat_edu", "Free Education, Career & Forms Tools - Citation Generator, Exam Randomizer, Resume Builder, Rubric Maker | ShadowTools"),
            Map.entry("cat_geo", "Free Location & Geography Tools - Coordinate Converter, Distance Calculator, GPX/KML/GeoJSON Converter, Sun Position | ShadowTools"),
            Map.entry("cat_realestate", "Free Real Estate Tools - Rental Yield, Cap Rate, Rent vs Buy, Refinance Break-Even, Closing Costs, Prorated Rent | ShadowTools"),
            Map.entry("cat_science", "Free Engineering & Science Calculators - Ohm's Law, Resistor Codes, pH, Molar Mass, Wire Gauge, Link Budget | ShadowTools"),
            Map.entry("cat_health", "Free Health & Fitness Tools - Macro Calculator, Pace Predictor, Heart Rate Zones, 1RM, Due Date, Blood Pressure | ShadowTools"),
            Map.entry("cat_cooking", "Free Cooking & Recipe Tools - Recipe Scaler, Baker's Percentage, Substitutions, Cost per Serving, Air Fryer Converter | ShadowTools"),
            Map.entry("cat_audio", "Free Audio Tools - MP3 Converter, Audio Trimmer, Merger, Compressor, Volume Normalizer, Ringtone Maker, Tag Editor | ShadowTools"),
            Map.entry("cat_video", "Free Video Tools - Video Converter, Compressor, Trimmer, Merger, GIF Maker, Frame Extractor, Watermark, Metadata Stripper | ShadowTools"),
            Map.entry("cat_db", "Free Database Tools - SQLite Query Runner, SQL Formatter, DDL Builder, ER Diagram, SQL Dialect Converter, Storage Estimator | ShadowTools"),
            Map.entry("cat_sysadmin", "Free System Admin Tools - Dockerfile Linter, Nginx Config Generator, Cron Converter, Kubernetes YAML, Log Analyzer, RAID Calculator | ShadowTools"),
            Map.entry("cat_api", "Free API Tools - OpenAPI Validator, cURL Converter, Webhook HMAC Verifier, GraphQL Formatter, OAuth PKCE Builder, Rate Limit Calculator | ShadowTools"),
            Map.entry("cat_email", "Free Email Tools - Email Header Analyzer, SPF DKIM DMARC Builder, mailto Link, HTML Signature, ICS Generator, Email List Cleaner | ShadowTools"),
            Map.entry("cat_home", "Free Household Tools - Budget Planner, Group Expense Splitter, AC BTU Calculator, Solar Sizing, Pet Feeding, EV vs Gas Cost | ShadowTools"),
            Map.entry("cat_prompt", "Free AI Prompt Tools - Token Counter, Context Window Estimator, JSONL Validator, RAG Chunker, PII Scrubber, JSON Schema Builder | ShadowTools"),
            Map.entry("cat_legal", "Free Legal Template Tools - Privacy Policy Generator, Terms of Service, NDA PDF, Cookie Policy, DMCA Notice, LICENSE File, SLA Calculator | ShadowTools")
    );
// XK-SEO-END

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

            ToolCategory targetCat = resolveCategory(cats, groupCode, slug);

            ToolDefinition td = toolsByCode.get(code);
            boolean isNew = td == null;
            if (isNew) {
                td = new ToolDefinition();
                td.setCode(code);
                td.setName(p.path("name").asText());
                td.setSlug(slug);
                td.setStrategy("SERVER_PYTHON");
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
        newTools += syncRegistryTools(cats.get("cat_text"), "catalog/text-tools.json", "Text Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_file"), "catalog/file-archive-tools.json", "File Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_office"), "catalog/document-office-tools.json", "Office Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_data"), "catalog/data-csv-tools.json", "Data Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_qr"), "catalog/qr-barcode-tools.json", "QR Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_calc"), "catalog/calculator-tools.json", "Calculator Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_time"), "catalog/date-time-tools.json", "Time Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_unit"), "catalog/unit-conversion-tools.json", "Unit Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_random"), "catalog/random-generator-tools.json", "Random Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_color"), "catalog/color-tools.json", "Color Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_font"), "catalog/font-typography-tools.json", "Font Tool", bySlug);
// XK-SYNC-BEGIN
        newTools += syncRegistryTools(cats.get("cat_gif"), "catalog/gif-animation-tools.json", "GIF Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_seo"), "catalog/seo-website-tools.json", "SEO Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_security"), "catalog/security-privacy-tools.json", "Security Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_charts"), "catalog/data-visualization-tools.json", "Data Visualization Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_social"), "catalog/social-media-tools.json", "Social Media Tools Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_accounting"), "catalog/accounting-invoicing-tools.json", "Accounting Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_business"), "catalog/business-ecommerce-tools.json", "Business Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_print"), "catalog/printing-scanning-tools.json", "Printing Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_project"), "catalog/project-productivity-tools.json", "Project Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_edu"), "catalog/education-career-forms-tools.json", "Education Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_geo"), "catalog/location-geography-tools.json", "Location Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_realestate"), "catalog/real-estate-tools.json", "Real Estate Tools Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_science"), "catalog/engineering-science-tools.json", "Engineering Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_health"), "catalog/health-fitness-tools.json", "Health Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_cooking"), "catalog/cooking-recipe-tools.json", "Cooking Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_audio"), "catalog/audio-tools.json", "Audio Tools Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_video"), "catalog/video-tools.json", "Video Tools Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_db"), "catalog/database-tools.json", "Database Tools Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_sysadmin"), "catalog/system-admin-tools.json", "System Administration Tools Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_api"), "catalog/api-integration-tools.json", "API Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_email"), "catalog/email-communication-tools.json", "Email Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_home"), "catalog/household-daily-life-tools.json", "Household Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_prompt"), "catalog/ai-prompt-utilities.json", "AI Tool", bySlug);
        newTools += syncRegistryTools(cats.get("cat_legal"), "catalog/legal-compliance-tools.json", "Legal Tool", bySlug);
// XK-SYNC-END

        toolRepository.flush();
        removeLegacyCategories(cats.get("cat_pdf"), cats.values());
        if (!env.acceptsProfiles(Profiles.of("test"))) {
            seedDefaultToolContent(bySlug.values());
        }
        log.info("Catalog synced: {} categories, {} master + {} extra PDF entries, image tools included ({} new)", cats.size(), pdfMaster.size(), extraTools.size(), newTools);
    }

    private void seedDefaultToolContent(java.util.Collection<ToolDefinition> tools) {
        Set<UUID> withSections = new HashSet<>();
        sectionRepository.findAll().forEach(x -> { if (!Boolean.TRUE.equals(x.getIsDeleted())) withSections.add(x.getTool().getId()); });
        Set<UUID> withFaqs = new HashSet<>();
        faqRepository.findAll().forEach(x -> { if (!Boolean.TRUE.equals(x.getIsDeleted())) withFaqs.add(x.getTool().getId()); });
        for (ToolDefinition td : tools) {
            if (!Boolean.TRUE.equals(td.getPublished()) || Boolean.TRUE.equals(td.getArchived())) continue;
            String acceptText = ".PDF";
            String outputText = "PDF";
            try {
                JsonNode def = td.getDefinitionJson() == null ? null : mapper.readTree(td.getDefinitionJson());
                if (def != null) {
                    JsonNode acc = def.path("files").path("accept");
                    if (def.has("files") && def.path("files").isNull()) acceptText = "text";
                    if (acc.isArray() && !acc.isEmpty()) {
                        List<String> exts = new java.util.ArrayList<>();
                        acc.forEach(n -> exts.add(n.asText().toUpperCase()));
                        acceptText = String.join(", ", exts);
                    }
                    String out = def.path("output").asText("");
                    if (!out.isBlank()) outputText = out.replace("|", " or ").toUpperCase();
                }
            } catch (Exception ignored) {}

            if (!withSections.contains(td.getId())) {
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

            if (!withFaqs.contains(td.getId())) {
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
            td.setSeoTitle(e.path("name").asText() + " Online - Free " + label + " | ShadowTools");
            td.setSeoDescription(e.path("shortDescription").asText(null));
            td.setDefinitionJson(mapper.writeValueAsString(e.path("definition")));
            ToolDefinition saved = persist(td);
            bySlug.put(saved.getSlug(), saved);
            ensureToolTranslations(saved, e.path("khName").asText(null), e.path("khShortDesc").asText(null));
        }
        return created;
    }

    /** Keeps every seeded category (cats) and removes any other category; tools of a removed category move to PDF Tools. */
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
        td.setFeatured(t.path("featured").asBoolean(false));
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
                cat.setSeoTitle("Free Online Calculators - Scientific, Loan EMI, Mortgage, Percentage, BMI, Age, GPA & Unit Converter | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_time".equals(g.code())) {
                cat.setSeoTitle("Free Online Date & Time Tools - Timezone Converter, Working Days, Countdown, Calendar, Moon Phase & Sunrise | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_unit".equals(g.code())) {
                cat.setSeoTitle("Free Online Unit Converters - Length, Weight, Temperature, Pressure, Data Size, CSS px to rem, Cooking & Shoe Size | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_random".equals(g.code())) {
                cat.setSeoTitle("Free Online Random & Generator Tools - GUID, API Key, Passphrase, Dice, Coin Flip, Lottery, Fake Test Data | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_color".equals(g.code())) {
                cat.setSeoTitle("Free Online Color Tools - Palette Generator, Contrast Checker, Gradient, OKLCH, Lab, CMYK & Delta E | ShadowTools");
                cat.setSeoDescription(g.desc());
            }
            if ("cat_font".equals(g.code())) {
                cat.setSeoTitle("Free Online Font & Typography Tools - Font Pairing, Type Scale, @font-face, Font Converter & Subsetter | ShadowTools");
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
