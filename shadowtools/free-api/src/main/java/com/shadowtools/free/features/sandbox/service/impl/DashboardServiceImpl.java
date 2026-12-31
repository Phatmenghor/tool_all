package com.shadowtools.free.features.sandbox.service.impl;

import com.shadowtools.free.features.sandbox.service.DashboardService;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Aggregates dashboard metrics from records visible to a sandbox. */
@Service
@RequiredArgsConstructor
public class DashboardServiceImpl implements DashboardService {
    private final SandboxAccess access;

    private final ResourceRepository repository;
    private final SeedRepository samples;

    @Override
    public ResponseEntity<? extends ApiResponse<?>> dashboard(
            long box, String module, String metric) {
        var counts = resourceCounts(box, module);
        if (metric.equals("summary")) return ok(counts, 200);
        boolean movie = module.equals("movie");
        var rows = repository.visible(box, movie ? "movie/movies" : "ecommerce/orders").values();
        return switch (metric) {
            case "views" ->
                    ok(rows.stream().mapToLong(row -> row.path("views").asLong()).sum(), 200);
            case "revenue" ->
                    ok(
                            dailySales(rows).values().stream()
                                    .mapToDouble(Double::doubleValue)
                                    .sum(),
                            200);
            case "sales" -> ok(dailySales(rows), 200);
            case "low-stock" -> ok(lowStock(box), 200);
            case "top-products", "top-genres" -> ok(rankings(box, rows, movie), 200);
            default -> ok(topRecords(rows, metric), 200);
        };
    }

    private Map<String, Integer> resourceCounts(long box, String module) {
        var counts = new TreeMap<String, Integer>();
        samples.resources().stream()
                .filter(resource -> resource.startsWith(module + "/"))
                .forEach(
                        resource ->
                                counts.put(
                                        resource.split("/")[1],
                                        repository.visible(box, resource).size()));
        return counts;
    }

    private Map<String, Double> dailySales(Collection<ObjectNode> rows) {
        var sales = new TreeMap<String, Double>();
        for (var row : rows) {
            if (!row.path("status").asText().equals("CANCELLED")) {
                String date = row.path("createdAt").asText().split("T")[0];
                sales.merge(date, row.path("total").asDouble(), Double::sum);
            }
        }
        return sales;
    }

    private List<ObjectNode> lowStock(long box) {
        return repository.visible(box, "ecommerce/products").values().stream()
                .filter(row -> row.path("stock").asInt() < 10)
                .toList();
    }

    private List<Map.Entry<Long, Long>> rankings(
            long box, Collection<ObjectNode> rows, boolean movie) {
        var rank = new HashMap<Long, Long>();
        var rankedRows = movie ? rows : repository.visible(box, "ecommerce/order-items").values();
        String groupField = movie ? "genreId" : "productId";
        String scoreField = movie ? "views" : "quantity";
        for (var row : rankedRows) {
            rank.merge(row.path(groupField).asLong(), row.path(scoreField).asLong(), Long::sum);
        }
        return rank.entrySet().stream()
                .sorted(Map.Entry.<Long, Long>comparingByValue().reversed())
                .limit(10)
                .toList();
    }

    private List<ObjectNode> topRecords(Collection<ObjectNode> rows, String metric) {
        return rows.stream()
                .sorted(Comparator.comparing((ObjectNode row) -> sortKey(row, metric)).reversed())
                .limit(10)
                .toList();
    }

    private String sortKey(ObjectNode row, String metric) {
        if (metric.startsWith("recent")) return row.path("createdAt").asText();
        String field = metric.equals("top-rated") ? "rating" : "views";
        return String.format("%010d", row.path(field).asInt());
    }

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> execute(
            String module, String metric, HttpServletRequest request) {
        var policy = access.policy(false);
        long box = access.authorize(request, policy, module, "");
        return dashboard(box, module, metric);
    }
}
