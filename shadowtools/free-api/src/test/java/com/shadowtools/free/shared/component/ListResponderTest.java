package com.shadowtools.free.shared.component;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.AllArgsConstructor;
import lombok.Data;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

class ListResponderTest {

    @Data
    @AllArgsConstructor
    static class Row {
        long id;
        String name;
    }

    private final ListResponder responder = new ListResponder(new ObjectMapper());
    private final List<Row> rows = List.of(new Row(1, "alpha"), new Row(2, "beta"), new Row(3, "gamma"));
    private final Set<String> fields = Set.of("id", "name");

    @Test
    void allReturnsEveryRowWithATotalAndNoPagination() {
        ResponseEntity<? extends ApiResponse<?>> answer = responder.respond("Rows", rows, fields, Map.of(), true);

        assertThat(answer.getBody().getTotal()).isEqualTo(3);
        assertThat(answer.getBody().getPagination()).isNull();
        assertThat(answer.getBody().getMessage()).isEqualTo("Rows retrieved successfully");
    }

    @Test
    void pagedReturnsOnePageWithPaginationDetails() {
        ResponseEntity<? extends ApiResponse<?>> answer =
                responder.respond("Rows", rows, fields, Map.of("page", new String[] {"1"}, "size", new String[] {"5"}), false);

        assertThat(answer.getBody().getPagination().getTotalElements()).isEqualTo(3);
        assertThat((List<?>) answer.getBody().getData()).hasSize(3);
    }

    @Test
    void searchNarrowsTheRows() {
        ResponseEntity<? extends ApiResponse<?>> answer =
                responder.respond("Rows", rows, fields, Map.of("search", new String[] {"bet"}), true);

        assertThat(answer.getBody().getTotal()).isEqualTo(1);
    }
}
