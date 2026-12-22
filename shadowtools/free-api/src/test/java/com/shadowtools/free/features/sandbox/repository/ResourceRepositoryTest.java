package com.shadowtools.free.features.sandbox.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.sandbox.models.Edit;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class ResourceRepositoryTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final EditRepository edits = mock(EditRepository.class);
    private final ApiKeyRepository keys = mock(ApiKeyRepository.class);
    private final SeedRepository samples = mock(SeedRepository.class);
    private final ResourceRepository repository = new ResourceRepository(edits, keys, samples, JSON);

    private ObjectNode row(String name) {
        return JSON.createObjectNode().put("name", name);
    }

    private void seed() {
        when(samples.rows("products")).thenReturn(new TreeMap<>(Map.of(1L, row("seed one"), 2L, row("seed two"))));
    }

    @Test
    void aGuestSeesOnlyTheSeedRecords() {
        seed();

        assertThat(repository.visible(0, "products")).containsOnlyKeys(1L, 2L);
    }

    @Test
    void editsReplaceHideAndAddRecords() {
        seed();
        when(edits.findByBoxIdAndResource(5L, "products"))
                .thenReturn(List.of(new Edit(5, "products", 1, row("mine").toString()), new Edit(5, "products", 2, null), new Edit(5, "products", 2001, row("new").toString())));

        var visible = repository.visible(5, "products");

        assertThat(visible).containsOnlyKeys(1L, 2001L);
        assertThat(visible.get(1L).path("name").asText()).isEqualTo("mine");
    }

    @Test
    void saveRefusesGuestsAndFullSandboxes() {
        assertThat(assertThrows(ApiException.class, () -> repository.save(0, "products", 1, row("x"), 10)).getStatus()).isEqualTo(401);

        when(edits.countByBoxId(5L)).thenReturn(10L);
        assertThat(assertThrows(ApiException.class, () -> repository.save(5, "products", 1, row("x"), 10)).getStatus()).isEqualTo(429);
    }

    @Test
    void saveReplacesTheEarlierEditAndStoresTheJson() {
        when(edits.countByBoxId(5L)).thenReturn(0L);

        repository.save(5, "products", 3, row("x"), 10);

        ArgumentCaptor<Edit> saved = ArgumentCaptor.forClass(Edit.class);
        verify(edits).deleteRecord(5, "products", 3);
        verify(edits).save(saved.capture());
        assertThat(saved.getValue().getPayload()).contains("\"name\":\"x\"");
    }

    @Test
    void nextBumpsTheCounterThenReadsIt() {
        when(keys.nextId(5L)).thenReturn(2001L);

        assertThat(repository.next(5)).isEqualTo(2001L);
        verify(keys).bumpNextId(5L);
    }
}
