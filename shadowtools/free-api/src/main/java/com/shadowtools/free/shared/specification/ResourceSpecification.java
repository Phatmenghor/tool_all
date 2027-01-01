package com.shadowtools.free.shared.specification;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.shared.dto.ApiResponse;
import com.shadowtools.free.shared.dto.PaginationResponse;
import com.shadowtools.free.shared.dto.filter.ResourceFilter;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import static com.shadowtools.free.exception.ApiException.require;

/** Applies query filters, sorting, projections, and pagination to resource lists. */
public class ResourceSpecification {
    public static ResponseEntity<? extends ApiResponse<?>> list(
            String label,
            Collection<ObjectNode> values,
            Set<String> fields,
            Map<String, String[]> query,
            boolean all) {
        var filter = new ResourceFilter();
        var rows = new ArrayList<>(values);
        applyQuery(rows, fields, query, filter);
        validateFilter(fields, filter);
        sortRows(rows, filter);
        return pageResponse(label, rows, filter, all);
    }

    private static void applyQuery(
            List<ObjectNode> rows,
            Set<String> fields,
            Map<String, String[]> query,
            ResourceFilter filter) {
        for (var entry : query.entrySet()) {
            require(entry.getValue().length == 1, 400, ErrorCode.DUPLICATE_PARAMETER);
            String key = entry.getKey();
            String value = entry.getValue()[0];
            // a copied URL lists every parameter; the ones left empty ask for nothing
            if (value.isBlank()) continue;
            switch (key) {
                case "page" -> filter.setPage(Integer.parseInt(value));
                case "size" -> filter.setSize(Integer.parseInt(value));
                case "sort" -> filter.setSort(value);
                case "order" -> filter.setOrder(value);
                case "fields" -> filter.getFields().addAll(List.of(value.split(",", -1)));
                case "search" -> filterSearch(rows, value);
                case "minPrice", "maxPrice", "minRating" -> filterNumber(rows, fields, key, value);
                case "startDate", "endDate" -> filterDate(rows, key, value);
                default -> {
                    require(fields.contains(key), 400, ErrorCode.INVALID_FILTER);
                    rows.removeIf(row -> !row.path(key).asText().equalsIgnoreCase(value));
                }
            }
        }
    }

    private static void filterSearch(List<ObjectNode> rows, String value) {
        rows.removeIf(
                row ->
                        row.properties().stream()
                                .noneMatch(
                                        property -> {
                                            String text =
                                                    property.getValue()
                                                            .asText()
                                                            .toLowerCase(Locale.ROOT);
                                            return text.contains(value.toLowerCase(Locale.ROOT));
                                        }));
    }

    private static void filterNumber(
            List<ObjectNode> rows, Set<String> fields, String key, String value) {
        String field = key.endsWith("Price") ? "price" : "rating";
        require(fields.contains(field), 400, ErrorCode.INVALID_FILTER);
        double threshold = Double.parseDouble(value);
        require(Double.isFinite(threshold), 400, ErrorCode.INVALID_FILTER);
        rows.removeIf(
                row ->
                        key.startsWith("min")
                                ? row.path(field).asDouble() < threshold
                                : row.path(field).asDouble() > threshold);
    }

    private static void filterDate(List<ObjectNode> rows, String key, String value) {
        LocalDate.parse(value);
        rows.removeIf(
                row -> {
                    int comparison = row.path("createdAt").asText().split("T")[0].compareTo(value);
                    return key.equals("startDate") ? comparison < 0 : comparison > 0;
                });
    }

    private static void validateFilter(Set<String> fields, ResourceFilter filter) {
        require(
                fields.containsAll(filter.getFields())
                        && fields.contains(filter.getSort())
                        && Set.of("asc", "desc").contains(filter.getOrder()),
                400,
                ErrorCode.INVALID_FIELD);
        require(
                filter.getPage() > 0 && Set.of(5, 10, 20, 25, 50, 100).contains(filter.getSize()),
                400,
                ErrorCode.INVALID_PAGE);
    }

    private static void sortRows(List<ObjectNode> rows, ResourceFilter filter) {
        String field = filter.getSort();
        Comparator<ObjectNode> by =
                (a, b) -> {
                    var x = a.path(field);
                    var y = b.path(field);
                    return x.isNumber() && y.isNumber()
                            ? x.decimalValue().compareTo(y.decimalValue())
                            : x.asText().compareToIgnoreCase(y.asText());
                };
        rows.sort(
                (filter.getOrder().equals("desc") ? by.reversed() : by)
                        .thenComparingLong(row -> row.path("id").asLong()));
    }

    private static ResponseEntity<? extends ApiResponse<?>> pageResponse(
            String label,
            List<ObjectNode> rows, ResourceFilter filter, boolean all) {
        int page = filter.getPage();
        int size = filter.getSize();
        Set<String> selected = filter.getFields();
        int total = rows.size();
        int pages = (total + size - 1) / size;
        int start = all ? 0 : (int) Math.min(total, (long) (page - 1) * size);
        int end = all ? total : Math.min(total, start + size);
        var pageRows =
                rows.subList(start, end).stream()
                        .map(row -> selected.isEmpty() ? row : row.deepCopy().retain(selected))
                        .toList();
        var result =
                ApiResponse.builder().success(true).code(200).message(label + " retrieved successfully").data(pageRows);
        if (all) {
            result.total(total);
        } else {
            result.pagination(
                    new PaginationResponse(
                            page,
                            size,
                            total,
                            pages,
                            page == 1,
                            page >= pages,
                            page < pages,
                            page > 1));
        }
        return ResponseEntity.ok(result.build());
    }
}
