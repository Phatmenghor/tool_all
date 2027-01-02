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

    /** JSON tools added after the families below; every count of seeded tools includes them. */
    public static final int JSON_EXPANSION_TOOLS = 47;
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
                // Crypto keeps the slug of the older Security Tools subcategory, so its script name differs.
                String script = subcategory.equals("security-tools")
                        ? "__crypto_tools.sql"
                        : "__" + subcategory.replace('-', '_') + ".sql";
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
                    if (reuse.equals("existing") && (subcategory.equals("sql-tools") || subcategory.equals("color-tools"))) continue; // already lived in subcategory
                    if (reuse.equals("existing") && subcategory.equals("yaml-tools")) moved.add(slug);
                    else if (subcategory.equals("jwt-tools") && reuse.equals("crypto-tools")
                            && scripts.stream().noneMatch(name -> name.startsWith("V63__"))) continue;
                    else if (!reuse.isEmpty()) linked.add(slug);
                    else created.add(slug);
                }
                if (subcategory.equals("security-tools")) splitCrypto(json, manifest, created, linked);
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

    /** Crypto has no reuse hints: a tool is new when the engine catalog describes it, otherwise it is linked. */
    private static void splitCrypto(ObjectMapper json, JsonNode manifest, Set<String> created, Set<String> linked)
            throws IOException {
        Set<String> catalog = new HashSet<>();
        json.readTree(Files.readString(Path.of("../frontend/src/tools/docs/crypto/catalog.json")))
                .forEach(spec -> catalog.add(spec.path("slug").asText()));

        // These already lived in the subcategory before the Crypto seed.
        Set<String> alreadyThere = Set.of("hash-generator", "jwt-decoder", "jwt-generator", "password-generator",
                "ssh-keypair-generator", "totp-2fa-authenticator-helper");

        Map<String, String> aliases = Map.of(
                "pem-to-der-converter", "pem-to-der",
                "der-to-pem-converter", "der-to-pem",
                "jwt-algorithm-inspector", "jwt-algorithm-validator",
                "jwt-expiration-checker", "jwt-expiration-validator",
                "jwt-security-reference", "jwt-security-best-practices");

        created.clear();
        linked.clear();
        for (JsonNode tool : manifest.path("tools")) {
            String requested = tool.path("slug").asText();
            String slug = aliases.getOrDefault(requested, requested);
            if (alreadyThere.contains(slug)) continue;
            if (catalog.contains(requested)) created.add(slug);
            else linked.add(slug);
        }
    }
}
