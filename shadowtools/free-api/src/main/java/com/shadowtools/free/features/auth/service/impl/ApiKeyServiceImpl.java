package com.shadowtools.free.features.auth.service.impl;

import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.media.component.ResourceStorageClient;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;
import static com.shadowtools.free.shared.specification.ResourceSpecification.list;

@Component
@RequiredArgsConstructor
public class ApiKeyServiceImpl implements ApiKeyService {
    private final JdbcTemplate db;
    private final Clock clock;
    private final ObjectMapper json;
    private final ResourceStorageClient storage;
    private final SecureRandom random = new SecureRandom();
    private static final int MAX_NAME = 100;
    private static final long MAX_UPLOAD_BYTES = 50L * 1024 * 1024;
    private static final int MAX_DESCRIPTION = 500;

    /** Secrets are 43 chars; the last 6 are shown masked in listings. */
    private static final int SUFFIX_START = 37;

    private static final Set<String> LIST_FIELDS =
            Set.of("id", "name", "status", "createdAt", "expiresAt");
    private static final Set<String> INACTIVE = Set.of("EXPIRED", "REVOKED");

    public static String hash(String s) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public String secret() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    @Override
    public long authenticate(String key, boolean guest) {
        if (key == null) {
            require(guest, 401, "API_KEY_REQUIRED");
            return 0;
        }
        var ids =
                db.queryForList(
                        "select id from boxes where digest=? for update", Long.class, hash(key));
        require(!ids.isEmpty(), 401, "INVALID_API_KEY");
        long id = ids.getFirst();
        var box = details(id);
        require(!box.path("status").asText().equals("EXPIRED"), 401, "API_KEY_EXPIRED");
        require(
                Set.of("ACTIVE", "EXPIRING_SOON").contains(box.path("status").asText()),
                401,
                "API_KEY_INACTIVE");
        db.update("update boxes set hits=hits+1,last_used=? where id=?", clock.millis(), id);
        return id;
    }

    @Override
    public ObjectNode details(long id) {
        return db.queryForObject(
                "select * from boxes where id=?",
                (rs, n) -> {
                    long remaining = rs.getLong("expires") - clock.millis();
                    String state = rs.getString("state");
                    if (remaining <= 0) state = "EXPIRED";
                    else if (state.equals("ACTIVE") && remaining <= 3 * DAY)
                        state = "EXPIRING_SOON";
                    return json.createObjectNode()
                            .put("id", id)
                            .put("name", rs.getString("label"))
                            .put("description", rs.getString("description"))
                            .put("status", state)
                            .put("maskedKey", "****" + rs.getString("suffix"))
                            .put("totalRequests", rs.getLong("hits"))
                            .put(
                                    "createdAt",
                                    Instant.ofEpochMilli(rs.getLong("created_at")).toString())
                            .put(
                                    "lastUsed",
                                    rs.getObject("last_used") == null
                                            ? null
                                            : Instant.ofEpochMilli(rs.getLong("last_used"))
                                                    .toString())
                            .put(
                                    "expiresAt",
                                    Instant.ofEpochMilli(rs.getLong("expires")).toString())
                            .put("remainingHours", Math.max(0, remaining / 3600000))
                            .put(
                                    "records",
                                    db.queryForObject(
                                                    "select count(*) from edits where box_id=?",
                                                    Integer.class,
                                                    id)
                                            .intValue());
                },
                id);
    }

    @Override
    public ObjectNode usage(long id) {
        ObjectNode box = details(id);
        long uploads =
                db.queryForObject(
                        "select coalesce(sum(size_bytes),0) from uploads where box_id=?",
                        Long.class,
                        id);
        int maxRecords = db.queryForObject("select max_records from policy where id=1", Integer.class);
        return json.createObjectNode()
                .put("status", box.path("status").asText())
                .put("expiresAt", box.path("expiresAt").asText())
                .put("remainingHours", box.path("remainingHours").asLong())
                .put("records", box.path("records").asInt())
                .put("maxRecords", maxRecords)
                .put("remainingRecords", Math.max(0, maxRecords - box.path("records").asInt()))
                .put("uploadBytes", uploads)
                .put("maxUploadBytes", MAX_UPLOAD_BYTES)
                .put("totalRequests", box.path("totalRequests").asLong());
    }

    @Override
    public ObjectNode statistics(long id) {
        String today = Instant.ofEpochMilli(clock.millis()).toString().substring(0, 10);
        ObjectNode result = json.createObjectNode();
        var totals =
                db.queryForMap(
                        "select coalesce(sum(hits),0) total, coalesce(sum(millis),0) millis,"
                                + " coalesce(sum(case when status<400 then hits else 0 end),0) ok,"
                                + " coalesce(sum(case when stat_day=? then hits else 0 end),0) today"
                                + " from request_stats where box_id=?",
                        today,
                        id);
        long total = ((Number) totals.get("total")).longValue();
        result.put("totalRequests", total)
                .put("requestsToday", ((Number) totals.get("today")).longValue())
                .put("successful", ((Number) totals.get("ok")).longValue())
                .put("failed", total - ((Number) totals.get("ok")).longValue())
                .put(
                        "averageResponseMs",
                        total == 0 ? 0 : ((Number) totals.get("millis")).longValue() / total);
        ObjectNode methods = result.putObject("methods");
        db.query(
                "select method, sum(hits) n from request_stats where box_id=? group by method",
                rs -> {
                    methods.put(rs.getString(1), rs.getLong(2));
                },
                id);
        ObjectNode statuses = result.putObject("statuses");
        db.query(
                "select status, sum(hits) n from request_stats where box_id=? group by status"
                        + " order by status",
                rs -> {
                    statuses.put(String.valueOf(rs.getInt(1)), rs.getLong(2));
                },
                id);
        var daily = result.putArray("daily");
        db.query(
                "select stat_day, sum(hits) n from request_stats where box_id=? group by stat_day"
                        + " order by stat_day desc limit 14",
                rs -> {
                    daily.insert(0, json.createObjectNode().put("date", rs.getString(1)).put("count", rs.getLong(2)));
                },
                id);
        var top = result.putArray("topEndpoints");
        db.query(
                "select method, endpoint, sum(hits) n from request_stats where box_id=?"
                        + " group by method, endpoint order by n desc, endpoint limit 5",
                rs -> {
                    top.add(
                            json.createObjectNode()
                                    .put("endpoint", rs.getString(1) + " " + rs.getString(2))
                                    .put("count", rs.getLong(3)));
                },
                id);
        return result;
    }

    @Override
    public void reset(long id) {
        db.queryForList(
                        "select media_url from uploads where box_id=? and media_url is not null",
                        String.class,
                        id)
                .forEach(storage::deleteQuietly);
        for (String table : List.of("credentials", "sessions", "uploads", "edits"))
            db.update("delete from " + table + " where box_id=?", id);
    }

    @Override
    public long expiry(ObjectNode b, long start, int max) {
        long now = clock.millis();
        int days = b.path("extendDays").asInt(b.path("retentionDays").asInt(7));
        long end =
                b.has("expiresAt")
                        ? Instant.parse(b.path("expiresAt").asText()).toEpochMilli()
                        : start + days * DAY;
        require(end > now && end <= now + max * DAY && days > 0, 400, "INVALID_EXPIRY");
        return end;
    }

    /** Handles every owner-facing api-keys route; {@code path} is the OpenAPI route template. */
    @Override
    public ResponseEntity<? extends ApiResponse<?>> manage(
            String owner,
            String path,
            long id,
            String method,
            ObjectNode b,
            HttpServletRequest r,
            int maxDays,
            int maxKeys) {
        var ids =
                db.queryForList(
                        "select id from boxes where owner_id=? order by id for update",
                        Long.class,
                        owner);
        boolean create = method.equals("POST") && path.equals("api-keys");
        if (!path.contains("{id}") && !create)
            return list(
                    "API keys",
                    ids.stream().map(this::details).toList(),
                    LIST_FIELDS,
                    r.getParameterMap(),
                    path.endsWith("/all"));
        String name = b.path("name").asText("").strip();
        require(
                name.length() <= MAX_NAME
                        && b.path("description").asText("").length() <= MAX_DESCRIPTION,
                400,
                "INVALID_KEY_DETAILS");
        if (create) return create(owner, name, b, maxDays, maxKeys);
        require(ids.contains(id), 404, "KEY_NOT_FOUND");
        if (method.equals("GET")) {
            String tail = path.substring(path.lastIndexOf('/') + 1);
            return ok(
                    switch (tail) {
                        case "usage" -> usage(id);
                        case "statistics" -> statistics(id);
                        default -> details(id);
                    },
                    200);
        }
        if (method.equals("DELETE")) {
            db.update("delete from boxes where id=? and owner_id=?", id, owner);
            return ok(null, 200);
        }
        ObjectNode box = details(id);
        require(!INACTIVE.contains(box.path("status").asText()), 409, "KEY_INACTIVE");
        return switch (path.substring(path.lastIndexOf('/') + 1)) {
            case "enable", "disable", "revoke" -> changeState(id, path);
            case "regenerate" -> regenerate(id);
            case "reset" -> {
                reset(id);
                yield ok(details(id), 200);
            }
            default -> update(id, box, b, name, method, path.endsWith("extend"), maxDays);
        };
    }

    /** Creates a key, enforcing the per-owner limit; the secret is only returned here. */
    private ResponseEntity<? extends ApiResponse<?>> create(
            String owner, String name, ObjectNode b, int maxDays, int maxKeys) {
        long now = clock.millis();
        require(!name.isEmpty(), 400, "NAME_REQUIRED");
        require(
                db.queryForObject(
                                "select count(*) from boxes where owner_id=? and expires>? and"
                                        + " state<>'REVOKED'",
                                Integer.class,
                                owner,
                                now)
                        < maxKeys,
                429,
                "KEY_LIMIT");
        String secret = secret();
        db.update(
                "insert into"
                    + " boxes(owner_id,digest,suffix,label,description,state,created_at,expires)"
                    + " values(?,?,?,?,?,?,?,?)",
                owner,
                hash(secret),
                secret.substring(SUFFIX_START),
                name,
                b.path("description").asText(""),
                b.path("status").asText().equals("DISABLED") ? "DISABLED" : "ACTIVE",
                now,
                expiry(b, now, maxDays));
        long id =
                db.queryForObject("select id from boxes where digest=?", Long.class, hash(secret));
        return ok(details(id).put("secret", secret), 201);
    }

    /** enable, disable and revoke only differ in the stored state. */
    private ResponseEntity<? extends ApiResponse<?>> changeState(long id, String path) {
        String state =
                path.endsWith("enable")
                        ? "ACTIVE"
                        : path.endsWith("disable") ? "DISABLED" : "REVOKED";
        db.update("update boxes set state=? where id=?", state, id);
        return ok(details(id), 200);
    }

    /** Replaces the secret; the old one stops working immediately. */
    private ResponseEntity<? extends ApiResponse<?>> regenerate(long id) {
        String secret = secret();
        db.update(
                "update boxes set digest=?,suffix=? where id=?",
                hash(secret),
                secret.substring(SUFFIX_START),
                id);
        return ok(details(id).put("secret", secret), 200);
    }

    /** PUT, PATCH and extend: rename, change the description and move the expiry. */
    private ResponseEntity<? extends ApiResponse<?>> update(
            long id,
            ObjectNode box,
            ObjectNode b,
            String name,
            String method,
            boolean extend,
            int maxDays) {
        if (b.has("name") || method.equals("PUT")) require(!name.isEmpty(), 400, "NAME_REQUIRED");
        long now = clock.millis();
        long old = Instant.parse(box.path("expiresAt").asText()).toEpochMilli();
        long end = old;
        if (extend) end = expiry(b, old, maxDays);
        else if (b.has("expiresAt") || b.has("retentionDays")) end = expiry(b, now, maxDays);
        require(end >= old || b.path("confirmShorten").asBoolean(), 409, "CONFIRM_SHORTEN");
        db.update(
                "update boxes set label=?,description=?,expires=? where id=?",
                b.path("name").asText(box.path("name").asText()),
                b.path("description").asText(box.path("description").asText()),
                end,
                id);
        return ok(details(id), 200);
    }

    @Scheduled(fixedDelay = 60000)
    @Transactional
    @Override
    public void cleanup() {
        for (long id :
                db.queryForList(
                        "select id from boxes where expires<=? for update",
                        Long.class,
                        clock.millis())) reset(id);
    }
}
