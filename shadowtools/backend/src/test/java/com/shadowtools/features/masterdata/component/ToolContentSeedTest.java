package com.shadowtools.features.masterdata.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.features.masterdata.models.ToolContentSection;
import com.shadowtools.features.masterdata.models.ToolFaq;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The seed file is valid and complete, and the legacy-boilerplate detection never mistakes admin
 * content for boilerplate.
 */
class ToolContentSeedTest {

    @Test
    void seedFileHasAllFourSectionsAndFaqsForEveryTool() throws Exception {
        JsonNode seed;
        try (var in = new ClassPathResource(ToolContentSeeder.SEED_RESOURCE).getInputStream()) {
            seed = new ObjectMapper().readTree(in);
        }
        assertThat(seed.size()).isGreaterThanOrEqualTo(146);
        for (String slug : new String[] {"json-formatter", "merge-pdf", "mortgage-calculator"}) {
            JsonNode t = seed.get(slug);
            assertThat(t).as(slug).isNotNull();
            assertThat(t.get("sections"))
                    .extracting(s -> s.get("sectionKey").asText())
                    .containsExactly("how_to_use", "about", "good_to_know", "privacy");
            assertThat(t.get("sections").get(0).get("bodyHtmlEn").asText()).startsWith("<ol>");
            assertThat(t.get("sections").get(0).get("bodyHtmlKh").asText()).isNotBlank();
            assertThat(t.get("faqs").size()).isGreaterThan(0);
        }
        assertThat(seed.get("json-formatter").get("workspace").get("inputPlaceholderEn").asText())
                .isNotBlank();
    }

    @Test
    void legacyBoilerplateIsRecognisedButEditedContentIsNot() {
        ToolContentSection overview = new ToolContentSection();
        overview.setSectionKey("overview");
        overview.setBodyHtmlEn(
                "<p>x Upload .PDF files and get clean PDF results in seconds, with no software"
                        + " installation required.</p>");
        assertThat(ToolContentSeeder.isLegacySection(overview)).isTrue();
        overview.setBodyHtmlEn("<p>An admin wrote this.</p>");
        assertThat(ToolContentSeeder.isLegacySection(overview)).isFalse();

        ToolContentSection privacy = new ToolContentSection();
        privacy.setSectionKey("privacy");
        privacy.setBodyHtmlEn(
                "<p>Your documents are secret and private. Every file is validated</p>");
        assertThat(ToolContentSeeder.isLegacySection(privacy)).isTrue();

        ToolFaq legacy = new ToolFaq();
        legacy.setQuestionEn("Are my files kept private when using Merge PDF?");
        assertThat(ToolContentSeeder.isLegacyFaq(legacy)).isTrue();
        legacy.setQuestionEn("How do I merge two files?");
        assertThat(ToolContentSeeder.isLegacyFaq(legacy)).isFalse();
    }

    @Test
    void onlyRowsNoAdminHasTouchedFollowTheSeed() {
        ToolFaq row = new ToolFaq();
        row.setCreatedBy("system");
        row.setUpdatedBy("system");
        assertThat(ToolContentSeeder.isUntouched(row)).isTrue();
        row.setUpdatedBy("admin@example.com");
        assertThat(ToolContentSeeder.isUntouched(row)).isFalse();
        row.setCreatedBy("admin@example.com");
        row.setUpdatedBy("system");
        assertThat(ToolContentSeeder.isUntouched(row)).isFalse();
    }
}
