package com.shadowtools.free.shared.component;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.shared.dto.ApiResponse;
import com.shadowtools.free.shared.specification.ResourceSpecification;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

/** Turns typed rows into the standard list answer: search, sort, field selection and pagination from the query string. */
@Component
@RequiredArgsConstructor
public class ListResponder {

    private final ObjectMapper json;

    /** Builds the answer for the rows; {@code all} returns every match without paging. */
    public ResponseEntity<? extends ApiResponse<?>> respond(
            String label, Collection<?> rows, Set<String> fields, Map<String, String[]> query, boolean all) {
        Collection<ObjectNode> nodes = rows.stream().map(row -> (ObjectNode) json.valueToTree(row)).toList();

        return ResourceSpecification.list(label, nodes, fields, query, all);
    }
}
