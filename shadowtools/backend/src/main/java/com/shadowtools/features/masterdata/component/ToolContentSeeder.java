package com.shadowtools.features.masterdata.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.features.masterdata.models.ToolContentSection;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolFaq;
import com.shadowtools.features.masterdata.repository.ToolContentSectionRepository;
import com.shadowtools.features.masterdata.repository.ToolFaqRepository;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Seeds every tool's guide sections, FAQs and workspace texts (EN + KH) from {@code
 * catalog/tool-content-seed.json}. Safe to run on every startup: legacy boilerplate rows are
 * upgraded, rows only the system ever wrote follow the seed file, and anything an admin created,
 * edited or deleted is left alone.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ToolContentSeeder {

    static final String SEED_RESOURCE = "catalog/tool-content-seed.json";

    /** The auditor name of everything written without a signed-in user (see ApplicationConfig). */
    private static final String SYSTEM = "system";

    private final ToolContentSectionRepository sectionRepository;
    private final ToolFaqRepository faqRepository;
    private final ObjectMapper mapper;

    private volatile JsonNode seed;

    /** The parsed seed file (empty object when the resource is missing). */
    public JsonNode seed() {
        JsonNode s = seed;
        if (s == null) {
            try (InputStream in = new ClassPathResource(SEED_RESOURCE).getInputStream()) {
                s = mapper.readTree(in);
            } catch (Exception e) {
                log.warn(
                        "Tool content seed {} could not be read: {}",
                        SEED_RESOURCE,
                        e.getMessage());
                s = mapper.createObjectNode();
            }
            seed = s;
        }
        return s;
    }

    /**
     * Seeds / upgrades content for every non-deleted tool. Returns the number of tools that
     * received sections or FAQs.
     */
    @Transactional
    public int seedAll(Collection<ToolDefinition> tools) {
        JsonNode all = seed();
        Map<UUID, List<ToolContentSection>> sections = new HashMap<>();
        for (ToolContentSection s : sectionRepository.findAll())
            sections.computeIfAbsent(s.getTool().getId(), k -> new ArrayList<>()).add(s);
        Map<UUID, List<ToolFaq>> faqs = new HashMap<>();
        for (ToolFaq f : faqRepository.findAll())
            faqs.computeIfAbsent(f.getTool().getId(), k -> new ArrayList<>()).add(f);

        List<ToolContentSection> sectionOut = new ArrayList<>();
        List<ToolFaq> faqOut = new ArrayList<>();
        int touched = 0;
        for (ToolDefinition td : tools) {
            if (td.getId() == null || Boolean.TRUE.equals(td.getIsDeleted())) continue;
            JsonNode entry = all.get(td.getSlug());
            boolean changed =
                    seedSections(
                            td, entry, sections.getOrDefault(td.getId(), List.of()), sectionOut);
            changed |= seedFaqs(td, entry, faqs.getOrDefault(td.getId(), List.of()), faqOut);
            if (changed) touched++;
        }
        sectionRepository.saveAll(sectionOut);
        faqRepository.saveAll(faqOut);
        log.info(
                "Tool content seeded for {} tools ({} sections, {} FAQs written)",
                touched,
                sectionOut.size(),
                faqOut.size());
        return touched;
    }

    /**
     * A brand-new tool (POST /admin/tools): starter how_to_use / about / good_to_know / privacy
     * sections so Admin can edit them at once.
     */
    @Transactional
    public void seedStarter(ToolDefinition td) {
        List<ToolContentSection> out = new ArrayList<>();
        seedSections(td, null, List.of(), out);
        sectionRepository.saveAll(out);
    }

    // ───────────────────────── sections ─────────────────────────

    static boolean isLegacySection(ToolContentSection s) {
        String body = s.getBodyHtmlEn() == null ? "" : s.getBodyHtmlEn();
        return ("overview".equals(s.getSectionKey())
                        && body.contains("files and get clean")
                        && body.contains("results in seconds"))
                || ("privacy".equals(s.getSectionKey())
                        && body.contains("Your documents are secret and private."));
    }

    static boolean isLegacyFaq(ToolFaq f) {
        String q = f.getQuestionEn() == null ? "" : f.getQuestionEn();
        return q.startsWith("Are my files kept private when using ")
                || q.startsWith("What input and output formats does ");
    }

    private boolean seedSections(
            ToolDefinition td,
            JsonNode entry,
            List<ToolContentSection> existing,
            List<ToolContentSection> out) {
        boolean admin = false;
        Map<String, ToolContentSection> byKey = new HashMap<>();
        for (ToolContentSection s : existing) {
            byKey.put(s.getSectionKey(), s);
            if (!isLegacySection(s))
                admin = true; // live or deleted: an admin has touched this tool, so leave it alone
        }
        if (admin)
            return existing.stream().allMatch(ToolContentSeeder::isUntouched)
                    && refreshSections(td, entry, existing, out);
        boolean changed = false;
        for (ToolContentSection s : existing) {
            if (!Boolean.TRUE.equals(s.getIsDeleted())) {
                s.setIsDeleted(true);
                out.add(s);
                changed = true;
            } // legacy boilerplate
        }
        JsonNode list = entry == null ? null : entry.get("sections");
        List<ToolContentSection> wanted = new ArrayList<>();
        if (list != null && list.isArray() && !list.isEmpty()) {
            for (JsonNode n : list) wanted.add(fromSeed(td, n));
        } else {
            wanted.addAll(starterSections(td));
        }
        for (ToolContentSection w : wanted) {
            ToolContentSection legacy =
                    byKey.get(w.getSectionKey()); // unique (tool, key): reuse the old legacy
            // row in place
            if (legacy != null) {
                legacy.setIsDeleted(false);
                legacy.setSectionType(w.getSectionType());
                legacy.setTitleEn(w.getTitleEn());
                legacy.setTitleKh(w.getTitleKh());
                legacy.setBodyHtmlEn(w.getBodyHtmlEn());
                legacy.setBodyHtmlKh(w.getBodyHtmlKh());
                legacy.setSortOrder(w.getSortOrder());
                legacy.setVisible(true);
                if (!out.contains(legacy)) out.add(legacy);
            } else {
                out.add(w);
            }
            changed = true;
        }
        return changed;
    }

    /**
     * True when only the system (never an admin) has written this row, so it may follow the seed
     * file.
     */
    static boolean isUntouched(BaseUUIDEntity row) {
        return SYSTEM.equals(row.getCreatedBy())
                && (row.getUpdatedBy() == null || SYSTEM.equals(row.getUpdatedBy()));
    }

    private boolean refreshSections(
            ToolDefinition td,
            JsonNode entry,
            List<ToolContentSection> existing,
            List<ToolContentSection> out) {
        JsonNode list = entry == null ? null : entry.get("sections");
        if (list == null) return false;
        boolean changed = false;
        for (JsonNode n : list) {
            ToolContentSection w = fromSeed(td, n);
            for (ToolContentSection s : existing) {
                if (Boolean.TRUE.equals(s.getIsDeleted())
                        || !s.getSectionKey().equals(w.getSectionKey())) continue;
                if (Objects.equals(s.getTitleEn(), w.getTitleEn())
                        && Objects.equals(s.getTitleKh(), w.getTitleKh())
                        && Objects.equals(s.getBodyHtmlEn(), w.getBodyHtmlEn())
                        && Objects.equals(s.getBodyHtmlKh(), w.getBodyHtmlKh())) continue;
                s.setTitleEn(w.getTitleEn());
                s.setTitleKh(w.getTitleKh());
                s.setBodyHtmlEn(w.getBodyHtmlEn());
                s.setBodyHtmlKh(w.getBodyHtmlKh());
                out.add(s);
                changed = true;
            }
        }
        return changed;
    }

    private boolean refreshFaqs(JsonNode entry, List<ToolFaq> existing, List<ToolFaq> out) {
        JsonNode list = entry == null ? null : entry.get("faqs");
        if (list == null) return false;
        boolean changed = false;
        for (JsonNode n : list) {
            for (ToolFaq f : existing) {
                if (Boolean.TRUE.equals(f.getIsDeleted())
                        || f.getSortOrder() == null
                        || f.getSortOrder() != n.path("sortOrder").asInt(0)) continue;
                if (Objects.equals(f.getQuestionEn(), text(n, "questionEn"))
                        && Objects.equals(f.getQuestionKh(), text(n, "questionKh"))
                        && Objects.equals(f.getAnswerHtmlEn(), text(n, "answerHtmlEn"))
                        && Objects.equals(f.getAnswerHtmlKh(), text(n, "answerHtmlKh"))) continue;
                f.setQuestionEn(text(n, "questionEn"));
                f.setQuestionKh(text(n, "questionKh"));
                f.setAnswerHtmlEn(text(n, "answerHtmlEn"));
                f.setAnswerHtmlKh(text(n, "answerHtmlKh"));
                out.add(f);
                changed = true;
            }
        }
        return changed;
    }

    private ToolContentSection fromSeed(ToolDefinition td, JsonNode n) {
        ToolContentSection s = new ToolContentSection();
        s.setTool(td);
        s.setSectionKey(text(n, "sectionKey"));
        s.setSectionType(orElse(text(n, "sectionType"), "HTML"));
        s.setTitleEn(text(n, "titleEn"));
        s.setTitleKh(text(n, "titleKh"));
        s.setBodyHtmlEn(text(n, "bodyHtmlEn"));
        s.setBodyHtmlKh(text(n, "bodyHtmlKh"));
        s.setSortOrder(n.path("sortOrder").asInt(0));
        s.setVisible(true);
        return s;
    }

    /** Starter copy for a tool without seed data: built from its name and short description. */
    List<ToolContentSection> starterSections(ToolDefinition td) {
        String name = HtmlUtils.htmlEscape(orElse(td.getName(), td.getSlug()));
        String desc = HtmlUtils.htmlEscape(orElse(td.getShortDescription(), td.getName()));
        List<ToolContentSection> list = new ArrayList<>();
        list.add(
                starter(
                        td,
                        "how_to_use",
                        "STEPS",
                        1,
                        "How to use",
                        "របៀបប្រើប្រាស់",
                        "<ol><li>Add your input in the box.</li><li>Check the settings. The"
                                + " defaults suit most cases.</li><li>Press Run.</li><li>Copy or"
                                + " download the result.</li></ol>",
                        "<ol><li>បញ្ចូលទិន្នន័យរបស់អ្នកក្នុងប្រអប់។</li><li>ពិនិត្យការកំណត់។"
                            + " តម្លៃលំនាំដើមសមស្របនឹងករណីភាគច្រើន។</li><li>ចុច Run។</li><li>ចម្លង"
                            + " ឬទាញយកលទ្ធផល។</li></ol>"));
        list.add(
                starter(
                        td,
                        "about",
                        "HTML",
                        2,
                        "About this tool",
                        "អំពីឧបករណ៍នេះ",
                        "<p>" + name + ": " + desc + "</p>",
                        "<p>" + name + ": " + desc + "</p>"));
        list.add(
                starter(
                        td,
                        "good_to_know",
                        "HTML",
                        3,
                        "Good to know",
                        "ព័ត៌មានគួរដឹង",
                        "<ul><li>Results depend on the input you provide.</li></ul>",
                        "<ul><li>លទ្ធផលអាស្រ័យលើទិន្នន័យដែលអ្នកបញ្ចូល។</li></ul>"));
        list.add(
                starter(
                        td,
                        "privacy",
                        "PRIVACY",
                        4,
                        "Privacy",
                        "ឯកជនភាព",
                        "<p>Your input is used only to produce your result and is not kept longer"
                                + " than needed.</p>",
                        "<p>ទិន្នន័យរបស់អ្នកត្រូវបានប្រើតែដើម្បីបង្កើតលទ្ធផល"
                                + " ហើយមិនត្រូវបានរក្សាទុកលើសពីតម្រូវការឡើយ។</p>"));
        return list;
    }

    private ToolContentSection starter(
            ToolDefinition td,
            String key,
            String type,
            int order,
            String titleEn,
            String titleKh,
            String bodyEn,
            String bodyKh) {
        ToolContentSection s = new ToolContentSection();
        s.setTool(td);
        s.setSectionKey(key);
        s.setSectionType(type);
        s.setTitleEn(titleEn);
        s.setTitleKh(titleKh);
        s.setBodyHtmlEn(bodyEn);
        s.setBodyHtmlKh(bodyKh);
        s.setSortOrder(order);
        s.setVisible(true);
        return s;
    }

    // ───────────────────────── FAQs ─────────────────────────

    private boolean seedFaqs(
            ToolDefinition td, JsonNode entry, List<ToolFaq> existing, List<ToolFaq> out) {
        for (ToolFaq f : existing) {
            if (!isLegacyFaq(f))
                return existing.stream().allMatch(ToolContentSeeder::isUntouched)
                        && refreshFaqs(entry, existing, out);
        }
        boolean changed = false;
        for (ToolFaq f : existing) {
            if (!Boolean.TRUE.equals(f.getIsDeleted())) {
                f.setIsDeleted(true);
                out.add(f);
                changed = true;
            }
        }
        JsonNode list = entry == null ? null : entry.get("faqs");
        if (list == null || !list.isArray()) return changed;
        for (JsonNode n : list) {
            ToolFaq f = new ToolFaq();
            f.setTool(td);
            f.setQuestionEn(text(n, "questionEn"));
            f.setQuestionKh(text(n, "questionKh"));
            f.setAnswerHtmlEn(text(n, "answerHtmlEn"));
            f.setAnswerHtmlKh(text(n, "answerHtmlKh"));
            f.setSortOrder(n.path("sortOrder").asInt(0));
            f.setActive(true);
            out.add(f);
            changed = true;
        }
        return changed;
    }

    private static String text(JsonNode n, String field) {
        JsonNode v = n.get(field);
        return v == null || v.isNull() ? null : v.asText();
    }

    private static String orElse(String v, String fallback) {
        return v == null || v.isBlank() ? fallback : v;
    }
}
