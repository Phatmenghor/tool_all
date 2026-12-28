package com.shadowtools.features.verification;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;

/** One page of the verification report: filtered and sorted here, so the browser never downloads all the tools. */
@Component
@RequiredArgsConstructor
class VerificationPage {

    private final ObjectMapper mapper;

    private JsonNode cached;
    private FileTime cachedAt;

    record Query(int page, int size, String category, String stage, String who, String search, String slugs, boolean slugsOnly) {}

    ObjectNode read(Path status, Query q) {
        JsonNode report = load(status);
        Set<String> wanted = q.slugs() == null ? null : Set.copyOf(Arrays.asList(q.slugs().split(",")));
        String search = q.search() == null ? "" : q.search().trim().toLowerCase(Locale.ROOT);
        var categories = new TreeSet<String>();
        ObjectNode counts = mapper.createObjectNode();
        List<JsonNode> found = new ArrayList<>();
        int all = 0;
        for (JsonNode tool : report.path("tools")) {
            all++;
            categories.add(tool.path("category").asText());
            String stage = tool.path("stage").asText();
            counts.put(stage, counts.path(stage).asInt() + 1);
            if (wanted != null) {
                if (wanted.contains(tool.path("slug").asText())) found.add(tool);
            } else if (matches(tool, q, search)) {
                found.add(tool);
            }
        }
        // Finished first, then failed, queued for retest and the rest; newest first inside each.
        found.sort(Comparator.<JsonNode>comparingInt(VerificationPage::rank)
                .thenComparing(t -> t.path("lastTested").asText(), Comparator.reverseOrder()));

        ObjectNode out = mapper.createObjectNode();
        for (String key : new String[]{"generated", "commit", "paused", "queued"}) {
            if (report.has(key)) out.set(key, report.get(key));
        }
        out.put("all", all).put("total", found.size());
        out.set("counts", counts);
        ArrayNode names = out.putArray("categories");
        categories.forEach(names::add);
        int size = Math.clamp(q.size(), 1, 200);
        ArrayNode tools = out.putArray("tools");
        if (q.slugsOnly()) {
            ArrayNode slugs = out.putArray("slugs");
            found.forEach(t -> slugs.add(t.path("slug").asText()));
        } else {
            found.stream().skip((long) (Math.max(q.page(), 1) - 1) * size).limit(wanted == null ? size : 200).forEach(tools::add);
        }
        return out;
    }

    private static boolean done(JsonNode t) {
        String stage = t.path("stage").asText();
        return stage.equals("VERIFIED") || stage.equals("APPROVED");
    }

    private static int rank(JsonNode t) {
        if (done(t)) return 0;
        String stage = t.path("stage").asText();
        return stage.equals("FAILED") ? 1 : stage.equals("RETESTING") ? 2 : 3;
    }

    private static boolean matches(JsonNode t, Query q, String search) {
        if (q.category() != null && !q.category().equals(t.path("category").asText())) return false;
        if (q.stage() != null && !(q.stage().equals("completed") ? done(t) : q.stage().equals(t.path("stage").asText()))) return false;
        if (q.who() != null) {
            boolean named = false;
            for (JsonNode ai : t.path("ai")) named |= ai.asText().equals(q.who());
            boolean browser = q.who().equals("browser") && t.path("ai").isEmpty() && !t.path("automated").asText().equals("PENDING");
            if (!named && !browser) return false;
        }
        return search.isEmpty()
                || t.path("name").asText().toLowerCase(Locale.ROOT).contains(search)
                || t.path("slug").asText().contains(search);
    }

    private synchronized JsonNode load(Path status) {
        try {
            FileTime at = Files.getLastModifiedTime(status);
            if (cached == null || !at.equals(cachedAt)) {
                cached = mapper.readTree(status.toFile());
                cachedAt = at;
            }
            return cached;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
