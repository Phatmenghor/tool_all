package com.shadowtools.features.shortlink.repository;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;

/** Daily click counters per code (table short_link_clicks_daily): counts only, never a visitor. */
@Repository
@RequiredArgsConstructor
public class ShortLinkClickRepository {

    private final JdbcTemplate jdbc;

    public void increment(String code, LocalDate day) {
        String update = "update short_link_clicks_daily set click_count = click_count + 1 where code = ? and click_date = ?";
        if (jdbc.update(update, code, java.sql.Date.valueOf(day)) > 0) return;
        try {
            jdbc.update(
                    "insert into short_link_clicks_daily (code, click_date, click_count) values (?, ?, 1)",
                    code, java.sql.Date.valueOf(day));
        } catch (DuplicateKeyException raced) {
            jdbc.update(update, code, java.sql.Date.valueOf(day));
        }
    }

    /** Clicks per day from {@code from} (inclusive); days without clicks are absent. */
    public Map<LocalDate, Long> since(String code, LocalDate from) {
        Map<LocalDate, Long> out = new LinkedHashMap<>();
        jdbc.query(
                "select click_date, click_count from short_link_clicks_daily where code = ? and click_date >= ? order by click_date",
                rs -> {
                    out.put(rs.getDate(1).toLocalDate(), rs.getLong(2));
                },
                code, java.sql.Date.valueOf(from));
        return out;
    }

    public int deleteForCodes(Collection<String> codes) {
        if (codes.isEmpty()) return 0;
        String marks = String.join(",", java.util.Collections.nCopies(codes.size(), "?"));
        return jdbc.update("delete from short_link_clicks_daily where code in (" + marks + ")", codes.toArray());
    }
}
