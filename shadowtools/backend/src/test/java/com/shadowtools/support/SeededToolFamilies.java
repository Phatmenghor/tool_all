package com.shadowtools.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.flywaydb.core.Flyway;

/** Fixture expectations from manifests whose family seed migration ran in the test database. */
public final class SeededToolFamilies {
    public record Family(String parent, Set<String> created, Set<String> linked, Set<String> moved) {}

    private SeededToolFamilies() {}

    public static Map<String, Family> load(Flyway flyway, ObjectMapper json) {
        Set<String> scripts = java.util.Arrays.stream(flyway.info().applied())
                .map(migration -> migration.getScript())
                .collect(Collectors.toSet());
        Set<String> jwtEncodingCompanions = new HashSet<>();
        Map<String, Family> families = new LinkedHashMap<>();
        try (var files = Files.list(Path.of("../../docs"))) {
            for (Path file : files.filter(path -> path.toString().endsWith("-tools-manifest.json")).sorted().toList()) {
                JsonNode manifest = json.readTree(Files.readString(file));
                String subcategory = manifest.path("subcategory").asText();
                String script = "__" + subcategory.replace('-', '_') + ".sql";
                if (scripts.stream().noneMatch(name -> name.endsWith(script))) continue;
                if (subcategory.equals("jwt-tools")) {
                    manifest.path("encodingCompanions").forEach(tool -> jwtEncodingCompanions.add(tool.asText()));
                }

                Set<String> created = new HashSet<>();
                Set<String> linked = new HashSet<>();
                Set<String> moved = new HashSet<>();
                manifest.path("reusedExisting").forEach(tool -> linked.add(tool.asText()));
                Set<String> existingJsonSchema = Set.of(
                        "json-schema-editor", "json-schema-viewer", "json-schema-generator", "json-schema-validator");
                for (JsonNode tool : manifest.path("tools")) {
                    String slug = tool.path("slug").asText();
                    String reuse = tool.path("reuse").asText();
                    if (subcategory.equals("api-tools")) {
                        JsonNode also = tool.path("alsoInManifests");
                        if (also.isArray() && !also.isEmpty()) {
                            String owner = also.get(0).asText();
                            boolean ownerApplied = switch (owner) {
                                case "xml" -> scripts.stream().anyMatch(n -> n.endsWith("__xml_tools.sql"));
                                case "encoding" -> scripts.stream().anyMatch(n -> n.endsWith("__encoding.sql"));
                                case "crypto" -> scripts.stream().anyMatch(n -> n.startsWith("V63__"));
                                case "jwt" -> scripts.stream().anyMatch(n -> n.endsWith("__jwt_tools.sql"));
                                default -> false;
                            };
                            if (ownerApplied) linked.add(slug);
                            continue;
                        }
                        if (existingJsonSchema.contains(slug)) {
                            linked.add(slug);
                            continue;
                        }
                        created.add(slug);
                        continue;
                    }
                    if (reuse.equals("existing") && subcategory.equals("sql-tools")) continue; // already lived in SQL Tools
                    if (reuse.equals("existing") && subcategory.equals("yaml-tools")) moved.add(slug);
                    else if (subcategory.equals("jwt-tools") && reuse.equals("crypto-tools")
                            && scripts.stream().noneMatch(name -> name.startsWith("V63__"))) continue;
                    else if (!reuse.isEmpty()) linked.add(slug);
                    else created.add(slug);
                }
                created.removeAll(linked);
                families.put(subcategory, new Family(manifest.path("category").asText(), Set.copyOf(created), Set.copyOf(linked), Set.copyOf(moved)));
            }
        } catch (IOException exception) {
            throw new UncheckedIOException("Could not read tool family manifests", exception);
        }
        Family encoding = families.get("encoding");
        if (encoding != null && !jwtEncodingCompanions.isEmpty()) {
            Set<String> created = new HashSet<>(encoding.created());
            Set<String> linked = new HashSet<>(encoding.linked());
            created.addAll(jwtEncodingCompanions);
            linked.removeAll(jwtEncodingCompanions);
            families.put("encoding", new Family(encoding.parent(), Set.copyOf(created), Set.copyOf(linked), encoding.moved()));
        }
        return families;
    }
}
