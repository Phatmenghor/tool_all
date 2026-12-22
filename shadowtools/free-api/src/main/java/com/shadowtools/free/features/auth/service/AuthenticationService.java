package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;

/**
 * Practice accounts inside a sandbox. The users and roles themselves are sandbox resources (seed rows
 * plus the key's own edits, handled by the shared sandbox engine); this service keeps their passwords and tokens.
 */
public interface AuthenticationService {

    /** Sets or replaces a user's password (8 characters or more, at most 72 bytes) and signs the user out everywhere. */
    void password(long box, long user, String value);

    /** Removes a user's password and tokens. */
    void clear(long box, long user);

    /** The signed-in user of an "Authorization: Bearer" header; 401 or 403 when it is missing, wrong or the user is inactive. */
    ObjectNode current(long box, String header, ResourceRepository api);
}
