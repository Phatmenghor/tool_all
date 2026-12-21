package com.shadowtools.free.features.sandbox.repository;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import java.util.SortedMap;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import static com.shadowtools.free.exception.ApiException.require;

/** Overlays sandbox edits and deletions on the shared seed records. */
@Repository
@RequiredArgsConstructor
public class ResourceRepository {
    private final JdbcTemplate db;
    private final SeedRepository samples;
    private final ObjectMapper json;

    public SortedMap<Long, ObjectNode> visible(long box, String base) {
        var rows = new TreeMap<>(samples.rows(base));
        if (box != 0)
            db.query(
                    "select record_id,payload from edits where box_id=? and resource=?",
                    rs -> {
                        long id = rs.getLong(1);
                        if (rs.getString(2) == null) rows.remove(id);
                        else
                            try {
                                rows.put(id, (ObjectNode) json.readTree(rs.getString(2)));
                            } catch (Exception e) {
                                throw new IllegalStateException(e);
                            }
                    },
                    box,
                    base);
        return rows;
    }

    public void save(long box, String base, long id, ObjectNode row, int limit) {
        require(box > 0, 401, ErrorCode.API_KEY_REQUIRED);
        db.update("delete from edits where box_id=? and resource=? and record_id=?", box, base, id);
        require(
                db.queryForObject("select count(*) from edits where box_id=?", Integer.class, box)
                        < limit,
                429,
                ErrorCode.RECORD_LIMIT);
        db.update(
                "insert into edits(box_id,resource,record_id,payload) values(?,?,?,?)",
                box,
                base,
                id,
                row == null ? null : row.toString());
    }

    public long next(long box) {
        db.update("update boxes set next_id=next_id+1 where id=?", box);
        return db.queryForObject("select next_id from boxes where id=?", Long.class, box);
    }
}
