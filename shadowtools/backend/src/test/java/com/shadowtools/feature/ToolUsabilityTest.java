package com.shadowtools.feature;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.component.ClientManifestService;
import com.shadowtools.features.masterdata.component.ToolUsability;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ToolUsabilityTest extends AbstractApiTest {

    @Autowired private ClientManifestService clientManifest;
    @Autowired private ToolUsability toolUsability;
    @Autowired private ToolDefinitionRepository toolRepository;
    @Autowired private ObjectMapper mapper;

    @Test
    void clientManifestMatchesFrontendBuildManifestExactly() throws Exception {
        Path frontendManifest = Path.of("../frontend/src/tools/client-manifest.json").normalize();
        assertThat(Files.exists(frontendManifest)).isTrue();
        List<String> expected =
                mapper.readValue(Files.readString(frontendManifest), new TypeReference<>() {});
        assertThat(clientManifest.registeredCodes())
                .containsExactlyInAnyOrderElementsOf(new LinkedHashSet<>(expected));
    }

    @Test
    void everyReadyClientToolExistsInClientManifest() {
        List<ToolDefinition> readyClientTools =
                toolRepository.findAllActive().stream()
                        .filter(
                                t ->
                                        "CLIENT_SIDE".equals(toolUsability.effectiveStrategy(t))
                                                && t.getStatus().isUsable())
                        .toList();
        for (ToolDefinition t : readyClientTools) {
            String code = toolUsability.effectiveEngineCode(t);
            assertThat(clientManifest.isAvailable(code))
                    .as(
                            "READY CLIENT_SIDE tool '%s' (engine '%s') must be in"
                                    + " client-manifest.json",
                            t.getSlug(), code)
                    .isTrue();
        }
    }

    @Test
    void usabilityEnforcesAllFlagsAndStrategiesAndPresets() {
        ToolCategory cat = new ToolCategory();
        cat.setStatus(CategoryStatus.ACTIVE);

        ToolDefinition base = new ToolDefinition();
        base.setSlug("merge-pdf");
        base.setEngineCode("merge-pdf");
        base.setStrategy("CLIENT_SIDE");
        base.setStatus(ToolStatus.READY);
        base.setCategory(cat);
        base.setActive(true);
        base.setEnabled(true);
        base.setPublished(true);
        base.setArchived(false);

        Map<String, Boolean> emptyWorker = Map.of();
        assertThat(toolUsability.isPubliclyVisibleAndUsable(base, emptyWorker)).isTrue();

        base.setEnabled(false);
        assertThat(toolUsability.isPubliclyVisibleAndUsable(base, emptyWorker)).isFalse();
        base.setEnabled(true);

        base.setPublished(false);
        assertThat(toolUsability.isPubliclyVisibleAndUsable(base, emptyWorker)).isFalse();
        base.setPublished(true);

        base.setArchived(true);
        assertThat(toolUsability.isPubliclyVisibleAndUsable(base, emptyWorker)).isFalse();
        base.setArchived(false);

        cat.setStatus(CategoryStatus.DISABLED);
        assertThat(toolUsability.isPubliclyVisibleAndUsable(base, emptyWorker)).isFalse();
        cat.setStatus(CategoryStatus.ACTIVE);

        // Preset inherits parent engine availability
        ToolDefinition preset = new ToolDefinition();
        preset.setSlug("json-minifier-preset");
        preset.setStrategy("CLIENT_SIDE");
        preset.setStatus(ToolStatus.READY);
        preset.setCategory(cat);
        preset.setPresetOf(base);
        preset.setActive(true);
        preset.setEnabled(true);
        preset.setPublished(true);
        preset.setArchived(false);
        assertThat(toolUsability.effectiveEngineCode(preset)).isEqualTo("merge-pdf");
        assertThat(toolUsability.isPubliclyVisibleAndUsable(preset, emptyWorker)).isTrue();
    }

    @Test
    void corePdfToolsAreServedWithStrategyAndEngineCode() throws Exception {
        for (String slug :
                Set.of(
                        "merge-pdf",
                        "pdf-to-word",
                        "word-to-pdf",
                        "compress-pdf",
                        "pdf-to-png",
                        "rotate-pdf",
                        "powerpoint-to-pdf",
                        "heic-to-jpg")) {
            String bodyStr =
                    mvc.perform(get("/api/v1/public/tools/" + slug))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            var data = mapper.readTree(bodyStr).path("data").path("tool");
            assertThat(data.path("strategy").asText()).isEqualTo("CLIENT_SIDE");
            assertThat(data.path("engineCode").asText()).isEqualTo(slug);
        }
        for (String slug : Set.of("powerpoint-to-images")) {
            String bodyStr =
                    mvc.perform(get("/api/v1/public/tools/" + slug))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            var data = mapper.readTree(bodyStr).path("data").path("tool");
            assertThat(data.path("strategy").asText()).isEqualTo("SERVER_WORKER");
        }
    }
}
