package com.shadowtools.free.features.auth.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.component.PasswordVault;
import com.shadowtools.free.features.auth.component.SessionTokens;
import com.shadowtools.free.features.auth.models.Credential;
import com.shadowtools.free.features.auth.repository.CredentialRepository;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.constant.HeaderNames;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Passwords and bearer-token checks of practice accounts. */
@Service
@RequiredArgsConstructor
public class AuthenticationServiceImpl implements AuthenticationService {

    private final CredentialRepository credentials;
    private final SessionTokens tokens;
    private final PasswordVault vault;

    @Override
    @Transactional
    public void password(long box, long user, String value) {
        // Validate and hash first, so a bad password changes nothing
        String hash = vault.hash(value);
        clear(box, user);

        Credential credential = new Credential();
        credential.setBoxId(box);
        credential.setUserId(user);
        credential.setVerification(hash);
        credentials.save(credential);
    }

    @Override
    @Transactional
    public void clear(long box, long user) {
        tokens.revokeAll(box, user);
        credentials.deleteFor(box, user);
    }

    @Override
    @Transactional(readOnly = true)
    public ObjectNode current(long box, String header, ResourceRepository api) {
        // The header must carry a bearer token that belongs to this sandbox
        require(header != null && header.startsWith(HeaderNames.BEARER_PREFIX), 401, "TOKEN_REQUIRED");
        long id = tokens.resolve(box, header.substring(HeaderNames.BEARER_PREFIX.length()), "access");

        // The user and the user's role must both still be active
        ObjectNode user = api.visible(box, "users").get(id);
        require(user != null && "ACTIVE".equals(user.path("status").asText()), 403, "INACTIVE_USER");
        ObjectNode role = api.visible(box, "roles").get(user.path("roleId").asLong());
        require(role != null && "ACTIVE".equals(role.path("status").asText()), 403, "INACTIVE_ROLE");

        return user;
    }
}
