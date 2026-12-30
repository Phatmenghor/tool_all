package com.shadowtools.features.testing.component;

import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestStatus;
import java.util.Collection;
import java.util.regex.Pattern;

/** The overall-status rule, and the clean-up of free text before it is stored. */
public final class TestStatusRules {
    private TestStatusRules() {}

    public static OverallStatus overall(
            TestStatus automated, TestStatus manual, boolean retestRequired, Collection<CheckStatus> items) {
        if (automated == TestStatus.FAILED || manual == TestStatus.FAILED || items.contains(CheckStatus.FAILED)) {
            return OverallStatus.FAILED;
        }
        if (automated == TestStatus.BLOCKED || manual == TestStatus.BLOCKED) return OverallStatus.BLOCKED;
        if (retestRequired || automated == TestStatus.RETEST_REQUIRED || manual == TestStatus.RETEST_REQUIRED) {
            return OverallStatus.RETEST_REQUIRED;
        }
        boolean partialItem = items.contains(CheckStatus.PARTIAL);
        if (automated == TestStatus.PASSED && manual == TestStatus.PASSED && !partialItem) {
            return OverallStatus.FULLY_VERIFIED;
        }
        if (automated == TestStatus.PARTIAL || manual == TestStatus.PARTIAL || partialItem) {
            return OverallStatus.PARTIAL;
        }
        if (automated == TestStatus.PASSED && manual == TestStatus.NOT_TESTED) return OverallStatus.MANUAL_PENDING;
        return OverallStatus.PENDING;
    }

    private static final Pattern PRIVATE_KEY =
            Pattern.compile("-----BEGIN [A-Z ]*PRIVATE KEY-----[\\s\\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)");
    private static final Pattern JWT = Pattern.compile("eyJ[\\w-]{5,}\\.[\\w-]{5,}\\.[\\w-]*");
    private static final Pattern BEARER = Pattern.compile("(?i)\\bbearer\\s+[\\w.~+/=-]{12,}");
    /** Also matches prefixed names (DB_PASSWORD, client_secret, access_token) and quoted JSON keys and values. */
    private static final Pattern ASSIGNED = Pattern.compile(
            "(?i)((?:password|passwd|secret|token|api[_-]?key|access[_-]?key)(?:[_-]key)?[\"']?\\s*[:=]\\s*)"
                    + "(?:\\[REDACTED]|\"[^\"]*\"|'[^']*'|[^\\s,;]+)");
    private static final Pattern URL_PASSWORD = Pattern.compile("(://[^/\\s:@]*:)[^/\\s@]+@");

    /** Removes credentials that were pasted into a note. */
    public static String redact(String text) {
        if (text == null) return null;
        String out = PRIVATE_KEY.matcher(text).replaceAll("[REDACTED]");
        out = JWT.matcher(out).replaceAll("[REDACTED]");
        out = BEARER.matcher(out).replaceAll("Bearer [REDACTED]");
        out = URL_PASSWORD.matcher(out).replaceAll("$1[REDACTED]@");
        return ASSIGNED.matcher(out).replaceAll("$1[REDACTED]");
    }
}
