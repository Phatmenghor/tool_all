package com.shadowtools.free.features.sandbox.service.impl;

import com.shadowtools.free.features.sandbox.service.ResourceRelationService;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Manages relations between sandbox resources. */
@Service
@RequiredArgsConstructor
public class ResourceRelationServiceImpl implements ResourceRelationService {
    private final SandboxAccess access;
    private final ResourceRepository repository;
    private final SeedRepository samples;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> list(
            String base, String child, long id, HttpServletRequest request) {
        require(id > 0, 400, ErrorCode.INVALID_ID);
        String module = base.split("/")[0];
        var policy = access.policy(false);
        long box = access.authorize(request, policy, module, base);
        var rows = repository.visible(box, base);
        var old = rows.get(id);
        require(old != null, 404, ErrorCode.NOT_FOUND);
        if (child.equals("related")) {
            String field = module.equals("movie") ? "genreId" : "categoryId";
            return ok(
                    rows.values().stream()
                            .filter(
                                    r ->
                                            r.path("id").asLong() != id
                                                    && r.path(field).equals(old.path(field)))
                            .toList(),
                    200);
        }
        String target =
                module
                        + "/"
                        + (child.equals("items")
                                ? (base.endsWith("carts") ? "cart-items" : "order-items")
                                : child);
        String field =
                samples.schema(target).getRelations().entrySet().stream()
                        .filter(e -> e.getValue().equals(base))
                        .findFirst()
                        .orElseThrow()
                        .getKey();
        return ok(
                repository.visible(box, target).values().stream()
                        .filter(r -> r.path(field).asLong() == id)
                        .toList(),
                200);
    }
}
