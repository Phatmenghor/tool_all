package com.shadowtools.shared.utils;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;

/** Converts date and count projections returned by reporting queries. */
public final class ReportingValues {

    private static final int ISO_DATE_LENGTH = "yyyy-MM-dd".length();

    private ReportingValues() {}

    /** Converts SQL dates, Java dates and ISO date-prefixed strings to a reporting day. */
    public static LocalDate toDate(Object value) {
        if (value instanceof LocalDate date) return date;
        if (value instanceof Date date)
            return Instant.ofEpochMilli(date.getTime()).atZone(ZoneId.systemDefault()).toLocalDate();
        return LocalDate.parse(value.toString().substring(0, ISO_DATE_LENGTH));
    }

    /** Converts a nullable aggregate count to a primitive count. */
    public static long countOrZero(Object value) {
        return value == null ? 0L : ((Number) value).longValue();
    }
}
