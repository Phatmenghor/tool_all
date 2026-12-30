package com.shadowtools.free.features.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.auth.component.PasswordVault;
import com.shadowtools.free.features.auth.component.SessionTokens;
import com.shadowtools.free.features.auth.models.Credential;
import com.shadowtools.free.features.auth.repository.CredentialRepository;
import com.shadowtools.free.features.auth.service.impl.AuthenticationServiceImpl;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AuthenticationServiceImplTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final CredentialRepository credentials = mock(CredentialRepository.class);
    private final SessionTokens tokens = mock(SessionTokens.class);
    private final AuthenticationServiceImpl service = new AuthenticationServiceImpl(credentials, tokens, new PasswordVault());
    private final ResourceRepository api = mock(ResourceRepository.class);

    private ObjectNode row(String status, int roleId) {
        return JSON.createObjectNode().put("status", status).put("roleId", roleId);
    }

    private void world(ObjectNode user, ObjectNode role) {
        when(api.visible(1, "users")).thenReturn(new TreeMap<>(Map.of(7L, user)));
        when(api.visible(1, "roles")).thenReturn(new TreeMap<>(Map.of(2L, role)));
        when(tokens.resolve(1, "tok", "access")).thenReturn(7L);
    }

    @Test
    void passwordIsStoredAsAHashAfterTheOldOneIsCleared() {
        service.password(1, 7, "correct-horse-1");

        ArgumentCaptor<Credential> saved = ArgumentCaptor.forClass(Credential.class);
        verify(tokens).revokeAll(1, 7);
        verify(credentials).deleteFor(1, 7);
        verify(credentials).save(saved.capture());
        assertThat(saved.getValue().getVerification()).doesNotContain("correct-horse-1");
    }

    @Test
    void aBadPasswordChangesNothing() {
        assertThrows(ApiException.class, () -> service.password(1, 7, "short"));

        verify(credentials, never()).deleteFor(1, 7);
        verify(credentials, never()).save(any());
    }

    @Test
    void currentNeedsABearerHeader() {
        assertThat(assertThrows(ApiException.class, () -> service.current(1, null, api)).getMessage()).isEqualTo("TOKEN_REQUIRED");
        assertThat(assertThrows(ApiException.class, () -> service.current(1, "Basic abc", api)).getStatus()).isEqualTo(401);
    }

    @Test
    void currentReturnsTheActiveUser() {
        world(row("ACTIVE", 2), row("ACTIVE", 2));

        assertThat(service.current(1, "Bearer tok", api).path("status").asText()).isEqualTo("ACTIVE");
    }

    @Test
    void inactiveUsersAndRolesAreForbidden() {
        world(row("DISABLED", 2), row("ACTIVE", 2));
        assertThat(assertThrows(ApiException.class, () -> service.current(1, "Bearer tok", api)).getMessage()).isEqualTo("INACTIVE_USER");

        world(row("ACTIVE", 2), row("DISABLED", 2));
        assertThat(assertThrows(ApiException.class, () -> service.current(1, "Bearer tok", api)).getMessage()).isEqualTo("INACTIVE_ROLE");
    }
}
