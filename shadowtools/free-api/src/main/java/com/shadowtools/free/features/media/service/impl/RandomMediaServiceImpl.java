package com.shadowtools.free.features.media.service.impl;

import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

import com.shadowtools.free.features.media.component.ImageSynthesizer;
import com.shadowtools.free.features.media.dto.request.RandomMediaQuery;
import com.shadowtools.free.features.media.models.RandomMediaKind;
import com.shadowtools.free.features.media.service.RandomMediaService;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.features.sandbox.component.SandboxGate;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.component.SecretGenerator;
import com.shadowtools.free.shared.constant.MediaConstants;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Random;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

/** Sample pictures and video for avatars, products, posters, covers and banners. */
@Service
@RequiredArgsConstructor
public class RandomMediaServiceImpl implements RandomMediaService {

    private final ResourceRepository sandbox;
    private final PolicyRepository policy;
    private final SandboxGate gate;
    private final ImageSynthesizer synthesizer;
    private final SecretGenerator secrets;

    @Override
    public ResponseEntity<?> image(HttpServletRequest request, RandomMediaKind kind, RandomMediaQuery query) {
        gate.open(request, true);
        int width = query.getWidth() == null ? kind.defaultWidth() : query.getWidth();
        int height = query.getHeight() == null ? kind.defaultHeight() : query.getHeight();
        Random random = new Random(query.getSeed() == null ? secrets.randomUrlSafeSecret(8).hashCode() : query.getSeed());

        // Several pictures are returned as links, each with its own seed
        if (query.getCount() > 1) {
            String path = request.getRequestURI();

            return ok(IntStream.range(0, query.getCount()).mapToObj(i -> path + "?seed=" + random.nextInt() + "&width=" + width + "&height=" + height).toList(), 200);
        }

        try {
            return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(synthesizer.draw(kind, width, height, random));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public ResponseEntity<?> video(HttpServletRequest request, Long movieId) {
        long box = gate.open(request, true);

        // A video for one movie needs the movie module on and the movie to exist
        if (movieId != null) {
            require(policy.isMovieEnabled(), 503, "MODULE_DISABLED");
            require(sandbox.visible(box, "movie/movies").containsKey(movieId), 404, "NOT_FOUND");
        }

        return ResponseEntity.ok().contentType(MediaType.parseMediaType(MediaConstants.VIDEO_WEBM)).body(new ClassPathResource(MediaConstants.SAMPLE_VIDEO));
    }
}
