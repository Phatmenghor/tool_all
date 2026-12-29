package com.shadowtools.features.testing.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** The manual checklist keys and which of them apply to a tool, derived from its metadata. */
@Component
@RequiredArgsConstructor
public class TestChecklist {

    public static final List<String> KEYS = List.of(
            "fn.load", "fn.defaults", "fn.valid", "fn.invalid", "fn.empty", "fn.output", "fn.sample", "fn.copy",
            "fn.paste", "fn.clear", "fn.reset", "fn.upload", "fn.download", "fn.import", "fn.export", "fn.errors",
            "ui.appearance", "ui.fonts", "ui.readability", "ui.colors", "ui.icons", "ui.buttons", "ui.borders",
            "ui.spacing", "ui.panels", "ui.responsive", "ui.overflow", "theme.light", "theme.dark", "lang.en",
            "lang.km", "device.desktop", "device.laptop", "device.tablet", "device.mobile", "perf.load",
            "perf.process", "perf.large", "perf.repeat");

    /** Outputs shown on screen only, with nothing to save as a file. */
    private static final Set<String> NO_DOWNLOAD = Set.of("report", "check");

    private static final Set<String> EXPORTS =
            Set.of("csv", "xlsx", "json", "db-backup", "images-backup", "web-data-backup");

    private final ObjectMapper mapper;

    public List<String> applicable(ToolDefinition tool) {
        JsonNode definition = read(tool.getDefinitionJson());
        boolean unknown = definition.isEmpty();
        boolean files = definition.path("files").isObject();
        String output = definition.path("output").asText("");
        boolean textArea = false;
        boolean typed = false;
        for (JsonNode option : definition.path("options")) {
            String type = option.path("type").asText("");
            textArea |= type.equals("textarea");
            typed |= Set.of("textarea", "text", "password", "number").contains(type);
        }
        boolean input = unknown || files || typed;
        boolean sample = unknown || definition.path("workspace").path("examples").size() > 0;
        boolean download = files || (!unknown && !NO_DOWNLOAD.contains(output));
        boolean importable = textArea && !files;
        boolean paste = unknown || typed;
        boolean large = unknown || files || textArea;
        return KEYS.stream().filter(key -> switch (key) {
            case "fn.invalid", "fn.empty" -> input;
            case "fn.sample" -> sample;
            case "fn.paste" -> paste;
            case "fn.upload" -> files;
            case "fn.download" -> download;
            case "fn.import" -> importable;
            case "fn.export" -> EXPORTS.contains(output);
            case "perf.large" -> large;
            default -> true;
        }).toList();
    }

    private JsonNode read(String json) {
        try {
            return mapper.readTree(json == null || json.isBlank() ? "{}" : json);
        } catch (java.io.IOException e) {
            return mapper.createObjectNode();
        }
    }
}
