package com.shadowtools.features.testing;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestSource;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.features.testing.component.TestChecklist;
import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.dto.request.ManualReviewRequest;
import com.shadowtools.features.testing.dto.request.TestBulkRequest;
import com.shadowtools.features.testing.dto.response.TestBulkResult;
import com.shadowtools.features.testing.dto.response.TestDetail;
import com.shadowtools.features.testing.dto.response.TestHistoryEntry;
import com.shadowtools.features.testing.dto.response.TestImportResult;
import com.shadowtools.features.testing.dto.response.TestRow;
import com.shadowtools.features.testing.dto.response.TestStats;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.io.IOException;
import java.lang.reflect.Field;
import java.lang.reflect.RecordComponent;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** Field names and enums must equal the fixture the admin frontend's contract test checks itself against. */
class ToolTestingContractTest {

    private static final Path FIXTURE =
            Path.of("../frontend/src/features/categories/tooladmin/testing/__tests__/contract.json");

    private final JsonNode contract = read();

    private static JsonNode read() {
        try {
            return new ObjectMapper().readTree(FIXTURE.toFile());
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private List<String> expected(String key) {
        List<String> values = new ArrayList<>();
        contract.path(key).forEach(v -> values.add(v.asText()));
        assertThat(values).as(key).isNotEmpty();
        return values;
    }

    private static List<String> components(Class<? extends Record> type) {
        return Arrays.stream(type.getRecordComponents()).map(RecordComponent::getName).toList();
    }

    private static List<String> names(Enum<?>[] values) {
        return Arrays.stream(values).map(Enum::name).toList();
    }

    @Test
    void fieldsMatch() {
        assertThat(components(TestRow.class)).containsExactlyInAnyOrderElementsOf(expected("row"));
        // the detail's row is unwrapped into the response
        assertThat(Stream.concat(components(TestRow.class).stream(),
                        components(TestDetail.class).stream().filter(n -> !n.equals("row"))))
                .containsExactlyInAnyOrderElementsOf(expected("detail"));
        assertThat(components(TestDetail.AutomatedEvidence.class))
                .containsExactlyInAnyOrderElementsOf(expected("automatedEvidence"));
        assertThat(components(TestHistoryEntry.class)).containsExactlyInAnyOrderElementsOf(expected("history"));
        assertThat(components(TestStats.class)).containsExactlyInAnyOrderElementsOf(expected("stats"));
        assertThat(components(TestBulkResult.class)).containsExactlyInAnyOrderElementsOf(expected("bulkResult"));
        assertThat(components(TestImportResult.class)).containsExactlyInAnyOrderElementsOf(expected("importResult"));
        assertThat(components(ManualReviewRequest.class)).containsExactlyInAnyOrderElementsOf(expected("review"));
        assertThat(components(TestBulkRequest.class)).containsExactlyInAnyOrderElementsOf(expected("bulkRequest"));
        assertThat(Stream.of(BaseFilterRequest.class, TestFilterRequest.class)
                        .flatMap(c -> Arrays.stream(c.getDeclaredFields()))
                        .filter(f -> !f.isSynthetic())
                        .map(Field::getName))
                .containsExactlyInAnyOrderElementsOf(expected("filter"));
    }

    @Test
    void enumsMatch() {
        assertThat(names(TestStatus.values())).containsExactlyElementsOf(expected("testStatuses"));
        assertThat(names(OverallStatus.values())).containsExactlyElementsOf(expected("overallStatuses"));
        assertThat(names(CheckStatus.values())).containsExactlyElementsOf(expected("itemValues"));
        assertThat(names(TestSource.values())).containsExactlyElementsOf(expected("historySources"));
        assertThat(names(TestBulkRequest.Action.values())).containsExactlyElementsOf(expected("bulkActions"));
        assertThat(TestChecklist.KEYS).containsExactlyElementsOf(expected("checklistKeys"));
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        for (String issue : expected("issueTypes")) {
            for (String severity : expected("severities")) {
                assertThat(validator.validate(new ManualReviewRequest(0L, TestStatus.FAILED, false, Map.of(), issue,
                        severity, null, null, null, null, false, false))).isEmpty();
            }
        }
    }
}
