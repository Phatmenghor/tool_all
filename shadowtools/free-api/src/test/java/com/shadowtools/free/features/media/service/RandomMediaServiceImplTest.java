package com.shadowtools.free.features.media.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.media.component.ImageSynthesizer;
import com.shadowtools.free.features.media.dto.request.RandomMediaQuery;
import com.shadowtools.free.features.media.models.RandomMediaKind;
import com.shadowtools.free.features.media.service.impl.RandomMediaServiceImpl;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.features.sandbox.component.SandboxGate;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.component.SecretGenerator;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;

class RandomMediaServiceImplTest {

    private final ResourceRepository sandbox = mock(ResourceRepository.class);
    private final PolicyRepository policy = mock(PolicyRepository.class);
    private final SandboxGate gate = mock(SandboxGate.class);
    private final RandomMediaServiceImpl service =
            new RandomMediaServiceImpl(sandbox, policy, gate, new ImageSynthesizer(), new SecretGenerator());
    private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/random/avatar");

    @Test
    void oneImageIsAPng() {
        RandomMediaQuery query = new RandomMediaQuery();
        query.setSeed(1);

        var response = service.image(request, RandomMediaKind.AVATAR, query);

        assertThat(response.getHeaders().getContentType()).isEqualTo(MediaType.IMAGE_PNG);
    }

    @Test
    void severalImagesComeBackAsLinksWithTheirOwnSeeds() {
        RandomMediaQuery query = new RandomMediaQuery();
        query.setCount(3);
        query.setSeed(5);

        var response = service.image(request, RandomMediaKind.AVATAR, query);

        var links = (java.util.List<?>) ((com.shadowtools.free.shared.dto.ApiResponse<?>) response.getBody()).getData();
        assertThat(links).hasSize(3);
        assertThat(links.get(0).toString()).contains("seed=").contains("width=240");
    }

    @Test
    void aMovieVideoNeedsTheModuleAndTheMovie() {
        when(gate.open(request, true)).thenReturn(3L);
        when(policy.isMovieEnabled()).thenReturn(false);
        assertThat(assertThrows(ApiException.class, () -> service.video(request, 1L)).getMessage()).isEqualTo("MODULE_DISABLED");

        when(policy.isMovieEnabled()).thenReturn(true);
        when(sandbox.visible(3L, "movie/movies")).thenReturn(new TreeMap<Long, ObjectNode>());
        assertThat(assertThrows(ApiException.class, () -> service.video(request, 1L)).getStatus()).isEqualTo(404);
    }

    @Test
    void theRandomVideoIsOpenToGuests() {
        assertThat(service.video(request, null).getHeaders().getContentType()).isEqualTo(MediaType.parseMediaType("video/webm"));
    }
}
