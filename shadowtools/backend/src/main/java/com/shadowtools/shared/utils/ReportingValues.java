package com.shadowtools.shared.utils;

import java.time.LocalDate;

/** Converts date and count projections returned by reporting queries. */
public final class ReportingValues {

    private static final int ISO_DATE_LENGTH = "yyyy-MM-dd".length();

    private ReportingValues() {}

    /** Converts SQL dates, Java dates and ISO date-prefixed strings to a reporting day. */
    public static LocalDate toDate(Object value) {
        if (value instanceof java.sql.Date date) return date.toLocalDate();
        if (value instanceof LocalDate date) return date;
        if (value instanceof java.util.Date date)
            return new java.sql.Date(date.getTime()).toLocalDate();
        return LocalDate.parse(value.toString().substring(0, ISO_DATE_LENGTH));
    }

    /** Converts a nullable aggregate count to a primitive count. */
    public static long countOrZero(Object value) {
        return value == null ? 0L : ((Number) value).longValue();
    }
}
