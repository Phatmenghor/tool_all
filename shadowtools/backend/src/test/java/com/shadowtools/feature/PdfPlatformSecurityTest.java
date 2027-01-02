package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.features.catalog.masterdata.dto.response.SectionDto;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolContentResponse;
import com.shadowtools.features.catalog.masterdata.models.ToolContentSection;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolContentSectionRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolTranslationRepository;
import com.shadowtools.features.catalog.masterdata.service.CategoryService;
import com.shadowtools.features.catalog.masterdata.service.ToolContentService;
import com.shadowtools.shared.security.HtmlSanitizerService;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;

import java.util.List;
import java.util.stream.Collectors;

class PdfPlatformSecurityTest extends AbstractApiTest {

    @Autowired private HtmlSanitizerService sanitizer;
    @Autowired private ToolContentService contentService;
    @Autowired private ToolContentSectionRepository sectionRepository;
    @Autowired private ToolDefinitionRepository toolRepository;
    @Autowired private ToolCategoryRepository categoryRepository;
    @Autowired private ToolTranslationRepository translationRepository;
    @Autowired private CategoryService categoryService;
    @Autowired private CacheManager cacheManager;

    private void clearToolCache() {
        var c = cacheManager.getCache("toolDetail");
        if (c != null) c.clear();
    }

    @Test
    void htmlSanitizerNeutralizesAllXssBypassPayloads() {
        List<String> payloads =
                List.of(
                        "<img/src=x/onerror=alert(1)>",
                        "<svg/onload=alert(1)>",
                        "<a href=javascript:alert(1)>click</a>",
                        "<a href=\"&#106;avascript:alert(1)\">click</a>",
                        "<script >alert(1)</script >",
                        "<scr<script>ipt>alert(1)</scr</script>ipt>",
                        "<p style=\"background:url(javascript:alert(1))\">styled</p>",
                        "<img src=\"data:text/html,<script>alert(1)</script>\">",
                        "<a href=\"data:text/html,hi\">data-link</a>",
                        "<iframe src=\"https://evil.example/embed\"></iframe>");

        for (String payload : payloads) {
            String clean = sanitizer.sanitize("<p>Safe</p>" + payload);
            assertThat(clean).contains("<p>Safe</p>");
            assertThat(clean.toLowerCase())
                    .doesNotContain(
                            "onerror",
                            "onload",
                            "javascript:",
                            "<script",
                            "<svg",
                            "evil.example",
                            "style=",
                            "data:text/html");
        }

        String good =
                sanitizer.sanitize(
                        "<a href=\"https://example.com\">ok</a><iframe"
                                + " src=\"https://www.youtube.com/embed/dQw4w9WgXcQ\"></iframe>");
        assertThat(good).contains("rel=\"noopener noreferrer\"");
        assertThat(good).contains("https://www.youtube.com/embed/dQw4w9WgXcQ");
    }

    @Test
    void toolContentSanitizesOnSaveAndOnRender() {
        ToolDefinition merge = toolRepository.findBySlug("merge-pdf").get(0);
        SectionDto saved =
                contentService.saveSection(
                        merge.getId(),
                        new SectionDto(
                                null,
                                "guide",
                                "HTML",
                                "Guide",
                                "Guide KH",
                                "<p>Good</p><img/src=x/onerror=alert(1)><a"
                                        + " href=javascript:alert(2)>bad</a>",
                                "<p>Kh</p><svg/onload=alert(3)>",
                                1,
                                true));
        assertThat(saved.getBodyHtmlEn()).doesNotContain("onerror", "javascript:");
        assertThat(saved.getBodyHtmlKh()).doesNotContain("onload", "<svg");

        // Even if raw DB row is mutated directly, render path re-sanitizes
        ToolContentSection row =
                sectionRepository
                        .findByToolIdAndSectionKeyAndIsDeletedFalse(merge.getId(), "guide")
                        .orElseThrow();
        row.setBodyHtmlEn("<p>Bypassed</p><script>alert(9)</script>");
        sectionRepository.save(row);

        ToolContentResponse rendered = contentService.getPublicContent("merge-pdf");
        assertThat(rendered.getSections())
                .filteredOn(x -> "guide".equals(x.getSectionKey()))
                .singleElement()
                .satisfies(x -> assertThat(x.getBodyHtmlEn()).doesNotContain("<script>", "alert(9)"));
        contentService.deleteSection(merge.getId(), saved.getId());
    }

    @Test
    void enabledPublishedArchivedFlagsAreEnforcedEverywhere() throws Exception {
        ToolDefinition merge = toolRepository.findBySlug("merge-pdf").get(0);
        try {
            // 1. disabled (enabled = false)
            merge.setEnabled(false);
            merge = toolRepository.save(merge);
            clearToolCache();
            mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isNotFound());
            assertThat(
                            categoryService.getSitemapEntries().stream()
                                    .anyMatch(e -> e.getPath().equals("/merge-pdf")))
                    .isFalse();

            // 2. unpublished (published = false)
            merge.setEnabled(true);
            merge.setPublished(false);
            merge = toolRepository.save(merge);
            clearToolCache();
            mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isNotFound());

            // 3. archived (archived = true)
            merge.setPublished(true);
            merge.setArchived(true);
            merge = toolRepository.save(merge);
            clearToolCache();
            mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isNotFound());
        } finally {
            merge.setEnabled(true);
            merge.setPublished(true);
            merge.setArchived(false);
            toolRepository.save(merge);
            clearToolCache();
        }
    }

    @Autowired private org.flywaydb.core.Flyway flyway;

    @Test
    void sixteenPdfGroupsAndRealKhmerTranslationsAreSeeded() throws Exception {
        long topCategories =
                categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                        .filter(c -> Integer.valueOf(0).equals(c.getLevel()))
                        .count();
        assertThat(topCategories).isEqualTo(6); // categories; the old 16 are now subcategories
        long subcategories =
                categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                        .filter(c -> Integer.valueOf(1).equals(c.getLevel()))
                        .count();
        var families = com.shadowtools.support.SeededToolFamilies.load(flyway, json);
        // 21 earlier subcategories, minus Other Dev Tools, plus Free APIs; SQL Tools was already one of the 21; the other families add their own.
        assertThat(subcategories).isEqualTo(21 + families.size() - (families.containsKey("sql-tools") ? 1 : 0)
                - (families.containsKey("encoding") ? 1 : 0) - (families.containsKey("api-tools") ? 1 : 0)
                - (families.containsKey("color-tools") ? 1 : 0)
                - (families.containsKey("security-tools") ? 1 : 0));
        int expectedActiveTools = 293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + families.values().stream().mapToInt(family -> family.created().size()).sum();
        var activeTools = toolRepository.findAllActive();
        assertThat(activeTools).hasSize(expectedActiveTools);
        var activeIds =
                activeTools.stream()
                        .map(ToolDefinition::getId)
                        .collect(Collectors.toSet());
        long realKh =
                translationRepository.findAll().stream()
                        .filter(
                                t ->
                                        activeIds.contains(t.getTool().getId())
                                                && "kh".equals(t.getLocale())
                                                && !Boolean.TRUE.equals(t.getNeedsReview())
                                                && t.getName() != null
                                                && !t.getName().isBlank())
                        .count();
        assertThat(realKh).isGreaterThanOrEqualTo(expectedActiveTools);
        long placeholderKh =
                translationRepository.findAll().stream()
                        .filter(
                                t ->
                                        activeIds.contains(t.getTool().getId())
                                                && "kh".equals(t.getLocale())
                                                && Boolean.TRUE.equals(t.getNeedsReview())
                                                && t.getName() == null)
                        .count();
        assertThat(realKh + placeholderKh).isEqualTo(expectedActiveTools);
    }

    @Test
    void adminContentSupportsDeleteAndReorderWithSanitization() {
        ToolDefinition merge = toolRepository.findBySlug("merge-pdf").get(0);
        SectionDto s1 =
                contentService.saveSection(
                        merge.getId(),
                        new SectionDto(
                                null, "sec-a", "HTML", "A", null, "<p>A</p>", null, 1, true));
        SectionDto s2 =
                contentService.saveSection(
                        merge.getId(),
                        new SectionDto(
                                null, "sec-b", "HTML", "B", null, "<p>B</p>", null, 2, true));

        contentService.reorderSections(merge.getId(), List.of(s2.getId(), s1.getId()));
        List<String> afterReorder =
                contentService.getPublicContent("merge-pdf").getSections().stream()
                        .map(SectionDto::getSectionKey)
                        .toList();
        assertThat(afterReorder.indexOf("sec-b")).isLessThan(afterReorder.indexOf("sec-a"));

        contentService.deleteSection(merge.getId(), s1.getId());
        contentService.deleteSection(merge.getId(), s2.getId());
        assertThat(contentService.getPublicContent("merge-pdf").getSections())
                .extracting(SectionDto::getSectionKey)
                .doesNotContain("sec-a", "sec-b");
    }
}
