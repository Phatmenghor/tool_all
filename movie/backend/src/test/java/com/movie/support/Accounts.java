package com.movie.support;

import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.AuthSessionRepository;
import com.movie.features.auth.repository.AuthSessionRepository.SessionState;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** In-memory accounts and sessions standing in for the SQL repositories. */
public final class Accounts {
    public static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder(4);

    public final Map<Long, Map<String, Object>> rows = new LinkedHashMap<>();
    public final Map<UUID, SessionState> sessions = new HashMap<>();
    public final List<String> events = new ArrayList<>();
    private long nextId = 1;

    /** Adds an account and returns its numeric id. */
    public long add(String email, String password, String role, boolean enabled) {
        long id = nextId++;
        var row = new HashMap<String, Object>();
        row.put("id", id);
        row.put("public_id", UUID.nameUUIDFromBytes(("user-" + id).getBytes()));
        row.put("email", email);
        row.put("display_name", email.split("@")[0]);
        row.put("password_hash", ENCODER.encode(password));
        row.put("role", role);
        row.put("role_name", role);
        row.put("status", enabled ? "ACTIVE" : "INACTIVE");
        row.put("profile", "{}");
        row.put("last_login_at", null);
        row.put("created_at", Timestamp.from(Instant.EPOCH));
        row.put("updated_at", Timestamp.from(Instant.EPOCH));
        row.put("created_by", "system");
        row.put("updated_by", "system");
        rows.put(id, row);
        return id;
    }

    public UUID publicId(long id) {
        return (UUID) rows.get(id).get("public_id");
    }

    public AccountRepository repository() {
        return Fake.of(AccountRepository.class)
                .on(
                        "get",
                        args -> rows.containsKey(args[0]) ? new HashMap<>(rows.get(args[0])) : null)
                .on(
                        "legacyId",
                        args ->
                                rows.values().stream()
                                        .filter(r -> r.get("public_id").equals(args[0]))
                                        .map(r -> (Long) r.get("id"))
                                        .findFirst()
                                        .orElse(null))
                .on(
                        "byPublicIds",
                        args ->
                                rows.values().stream()
                                        .filter(
                                                r ->
                                                        ((List<?>) args[0])
                                                                .contains(r.get("public_id")))
                                        .toList())
                .on(
                        "lockByEmail",
                        args ->
                                rows.values().stream()
                                        .filter(r -> r.get("email").equals(args[0]))
                                        .findFirst()
                                        .orElse(null))
                .on(
                        "lockAccount",
                        args -> Optional.ofNullable(rows.get(args[0])).map(r -> (Long) r.get("id")))
                .on("recordLogin", args -> events.add("login:" + args[0]))
                .on(
                        "createAccount",
                        args -> {
                            long id =
                                    add(
                                            (String) args[0],
                                            "placeholder",
                                            (String) args[3],
                                            "ACTIVE".equals(args[4]));
                            rows.get(id).put("display_name", args[1]);
                            rows.get(id).put("password_hash", args[2]);
                            rows.get(id).put("profile", args[5]);
                            events.add("create:" + args[0]);
                            return id;
                        })
                .on(
                        "updateAccount",
                        args -> {
                            var row = rows.get(args[0]);
                            row.put("display_name", args[1]);
                            row.put("role", args[2]);
                            row.put("status", args[3]);
                            row.put("profile", args[4]);
                            events.add("update:" + args[0]);
                            return null;
                        })
                .on(
                        "updateProfile",
                        args -> {
                            var row = rows.get(args[0]);
                            row.put("display_name", args[1]);
                            row.put("profile", args[2]);
                            row.put("avatar_url", args[3]);
                            row.put("cover_url", args[4]);
                            events.add("profile:" + args[0]);
                            return null;
                        })
                .on(
                        "deleteAccount",
                        args -> {
                            rows.remove(args[0]);
                            events.add("delete:" + args[0]);
                            return null;
                        })
                .on(
                        "changePassword",
                        args -> {
                            rows.get(args[0]).put("password_hash", args[1]);
                            events.add("password:" + args[0]);
                            return null;
                        })
                .on(
                        "countByRole",
                        args ->
                                rows.values().stream()
                                        .filter(r -> r.get("role").equals(args[0]))
                                        .count())
                .on(
                        "countActiveAdmins",
                        args ->
                                rows.values().stream()
                                        .filter(
                                                r ->
                                                        "ADMIN".equals(r.get("role"))
                                                                && "ACTIVE".equals(r.get("status")))
                                        .count())
                .build();
    }

    public AuthSessionRepository sessionRepository() {
        return new AuthSessionRepository(null) {
            @Override
            public void create(UUID id, long userId, Instant expiresAt) {
                sessions.put(id, new SessionState(id, expiresAt, null));
                events.add("session:" + userId);
            }

            @Override
            public Optional<SessionState> lockSession(UUID id) {
                return Optional.ofNullable(sessions.get(id));
            }

            @Override
            public Optional<String> activeRole(UUID session, long id) {
                return Optional.empty();
            }

            @Override
            public void revokeOther(long userId, UUID keep) {
                events.add("revokeOther:" + userId + ":" + keep);
            }

            @Override
            public void revoke(UUID id, Instant now) {
                var state = sessions.get(id);
                sessions.put(id, new SessionState(id, state.getExpiresAt(), now));
                events.add("revoke:" + id);
            }

            @Override
            public void revokeByToken(String hash) {
                events.add("revokeByToken");
            }

            @Override
            public void prune(Instant now) {
                events.add("prune");
            }
        };
    }
}
