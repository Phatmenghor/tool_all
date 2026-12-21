package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.resourcestorage.config.FileProperties;
import com.resourcestorage.exception.ApiException;
import com.resourcestorage.exception.HttpErrorCode;
import com.resourcestorage.features.projectkey.component.ProjectKeyGenerator;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.features.projectkey.component.ProjectKeyLifecycle;
import com.resourcestorage.features.projectkey.models.ProjectKeyEntity;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.shared.enums.StorageMode;

import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

import java.lang.reflect.Proxy;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

class ProjectKeyComponentsTest {
    private static final String KEY = "sm_pk_" + "k".repeat(43);

    private final List<String> calls = new ArrayList<>();
    private final ProjectKeyGenerator generator = new ProjectKeyGenerator();

    @Test
    void authorizeReturnsTheProjectCodeOfAnActiveKey() {
        assertEquals("movie", guard(Optional.of("movie"), Optional.empty()).authorize(KEY));
    }

    @Test
    void authorizeGivesTheSameAnswerForUnknownAndMalformedKeys() {
        var guard = guard(Optional.empty(), Optional.empty());

        var unknown = assertThrows(ApiException.class, () -> guard.authorize(KEY));
        var tooShort = assertThrows(ApiException.class, () -> guard.authorize("short"));
        var missing = assertThrows(ApiException.class, () -> guard.authorize(null));

        assertEquals(unknown.getReason(), tooShort.getReason());
        assertEquals(unknown.getReason(), missing.getReason());
        assertEquals(HttpErrorCode.FORBIDDEN, unknown.code());
    }

    @Test
    void malformedKeysNeverReachTheDatabase() {
        var guard = guard(Optional.of("movie"), Optional.empty());

        assertThrows(ApiException.class, () -> guard.authorize("short"));

        assertTrue(calls.isEmpty());
    }

    @Test
    void lockActiveFailsForAMissingProject() {
        var guard = guard(Optional.empty(), Optional.empty());

        var error = assertThrows(ApiException.class, () -> guard.lockActive("movie"));

        assertEquals(HttpErrorCode.NOT_FOUND, error.code());
        assertEquals(List.of("lock:movie:ACTIVE"), calls);
    }

    @Test
    void lockActiveAcceptsAnActiveProject() {
        guard(Optional.empty(), Optional.of(new ProjectKeyEntity())).lockActive("movie");

        assertEquals(List.of("lock:movie:ACTIVE"), calls);
    }

    @Test
    void lifecycleDoesNothingWithoutABootstrapKey() {
        lifecycle(null).run(new DefaultApplicationArguments());
        lifecycle("").run(new DefaultApplicationArguments());

        assertTrue(calls.isEmpty());
    }

    @Test
    void lifecycleRefusesAKeyThatIsTooShort() {
        var lifecycle = lifecycle("too-short");

        assertThrows(
                IllegalArgumentException.class,
                () -> lifecycle.run(new DefaultApplicationArguments()));
        assertTrue(calls.isEmpty());
    }

    @Test
    void lifecycleRegistersTheBootstrapKeyForTheConfiguredProject() {
        lifecycle(KEY).run(new DefaultApplicationArguments());

        assertEquals(List.of("bootstrap:movie:" + KEY), calls);
    }

    private ProjectKeyGuard guard(Optional<String> resolved, Optional<ProjectKeyEntity> locked) {
        return new ProjectKeyGuard(repository(resolved, locked), generator);
    }

    private ProjectKeyLifecycle lifecycle(String key) {
        var config =
                new FileProperties("movie", key, StorageMode.DATABASE, Path.of("."), 10, 1_000_000);
        return new ProjectKeyLifecycle(
                repository(Optional.empty(), Optional.empty()), generator, config);
    }

    private ProjectKeyRepository repository(
            Optional<String> resolved, Optional<ProjectKeyEntity> locked) {
        return (ProjectKeyRepository)
                Proxy.newProxyInstance(
                        ProjectKeyRepository.class.getClassLoader(),
                        new Class<?>[] {ProjectKeyRepository.class},
                        (proxy, method, args) ->
                                switch (method.getName()) {
                                    case "resolveActiveKey" -> {
                                        calls.add("resolve");
                                        yield resolved;
                                    }
                                    case "findByCodeAndIsDeletedFalseAndStatus" -> {
                                        calls.add("lock:" + args[0] + ":" + args[1]);
                                        yield locked;
                                    }
                                    case "bootstrap" -> {
                                        calls.add("bootstrap:" + args[0] + ":" + args[1]);
                                        yield null;
                                    }
                                    default ->
                                            throw new UnsupportedOperationException(
                                                    method.getName());
                                });
    }
}
