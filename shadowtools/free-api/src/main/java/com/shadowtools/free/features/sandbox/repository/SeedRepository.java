package com.shadowtools.free.features.sandbox.repository;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.component.ResourceCatalog;
import com.shadowtools.free.features.sandbox.mapper.ResourceMediaMapper;
import com.shadowtools.free.features.sandbox.specification.ResourceSchema;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.SortedMap;
import java.util.TreeMap;
import org.springframework.stereotype.Component;

/** Builds the shared sample records and their relationships at startup. */
@Component
public class SeedRepository {
    private static final List<String> NAMES =
            List.of("Dara", "Sokha", "Maya", "Lin", "Sophia", "Vanna", "Chenda");
    private static final List<String> CITIES =
            List.of("Kampot", "Siem Reap", "Tokyo", "Seoul", "Paris", "Phnom Penh");
    private static final List<String> PRODUCTS =
            List.of("Keyboard", "Phone", "Notebook", "Tea", "Camera");

    private final Map<String, SortedMap<Long, ObjectNode>> data = new LinkedHashMap<>();
    private final ResourceCatalog catalog;

    public Set<String> resources() {
        return data.keySet();
    }

    public SortedMap<Long, ObjectNode> rows(String resource) {
        return data.get(resource);
    }

    public ResourceSchema schema(String base) {
        return catalog.get(base);
    }

    SeedRepository(ObjectMapper mapper, ResourceCatalog catalog) throws Exception {
        this.catalog = catalog;
        JsonNode counts;
        try (var in = getClass().getResourceAsStream("/counts.json")) {
            counts = mapper.readTree(in);
        }
        counts.properties().forEach(entry -> seedResource(mapper, entry));
        for (String resource : data.keySet()) {
            catalog.get(resource)
                    .getRelations()
                    .forEach((field, target) -> link(resource, field, target));
        }
    }

    private void seedResource(ObjectMapper mapper, Map.Entry<String, JsonNode> entry) {
        String resource = entry.getKey();
        String kind = resource.substring(resource.lastIndexOf('/') + 1);
        var rows = new TreeMap<Long, ObjectNode>();
        data.put(resource, rows);
        for (int id = 1; id <= entry.getValue().asInt(); id++) {
            var row =
                    mapper.createObjectNode()
                            .put("id", id)
                            .put("status", "ACTIVE")
                            .put(
                                    "createdAt",
                                    LocalDate.of(2026, 1, 1).plusDays(id % 330).toString());
            rows.put((long) id, row);
            ResourceMediaMapper.apply(resource, row, id);
            populateFields(kind, row, id);
        }
    }

    private void populateFields(String kind, ObjectNode row, int id) {
        String name = NAMES.get(id % NAMES.size());
        String city = CITIES.get(id % CITIES.size());
        row.put("name", city + " " + kind + " " + id);
        switch (kind) {
            case "roles" ->
                    row.put("name", id == 1 ? "Administrator" : "Student")
                            .put("code", id == 1 ? "ADMIN" : "USER");
            case "users" ->
                    row.put("name", name + " " + id)
                            .put("username", name.toLowerCase() + id)
                            .put("email", "student" + id + "@example.com")
                            .put("roleId", id == 1 ? 1 : 2);
            case "products" -> populateProduct(row, id, city);
            case "movies" -> populateMovie(row, id, city);
            case "actors", "directors" -> row.put("name", name + " " + city + " " + id);
            case "ratings", "reviews" -> row.put("rating", 1 + id % 5);
            case "orders", "payments" -> row.put("total", 3 * (id == 1 ? 100 : 10 + id % 490));
            case "cart-items", "order-items" -> row.put("quantity", 1);
            case "coupons" -> row.put("code", "SAVE" + id).put("discount", id);
        }
    }

    private void populateProduct(ObjectNode row, int id, String city) {
        String name =
                id == 1
                        ? "Wireless Headphones"
                        : city + " " + PRODUCTS.get(id % PRODUCTS.size()) + " " + id;
        row.put("name", name).put("price", id == 1 ? 100 : 10 + id % 490).put("stock", id % 90);
    }

    private void populateMovie(ObjectNode row, int id, String city) {
        int year = 2000 + id % 27;
        row.put("title", "Letters from " + city + " " + id)
                .put("year", year)
                .put("releaseDate", LocalDate.of(year, 1, 1).plusDays(id % 365).toString())
                .put("rating", 1 + id % 5)
                .put("featured", id % 6 == 0)
                .put("views", id * 17 % 501);
    }

    void link(String from, String field, String to) {
        data.get(from)
                .forEach(
                        (id, row) -> {
                            if (!row.has(field)) {
                                long ref = 1 + (id - 1) % data.get(to).size();
                                if (from.endsWith("order-items") && field.equals("productId"))
                                    ref = 1 + (id - 1) % 500;
                                row.put(field, ref);
                            }
                        });
    }
}
