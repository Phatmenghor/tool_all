package com.shadowtools.features.testing;

import static com.shadowtools.enums.OverallStatus.BLOCKED;
import static com.shadowtools.enums.OverallStatus.FAILED;
import static com.shadowtools.enums.OverallStatus.FULLY_VERIFIED;
import static com.shadowtools.enums.OverallStatus.MANUAL_PENDING;
import static com.shadowtools.enums.OverallStatus.PARTIAL;
import static com.shadowtools.enums.OverallStatus.PENDING;
import static com.shadowtools.enums.OverallStatus.RETEST_REQUIRED;
import static org.assertj.core.api.Assertions.assertThat;

import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.features.testing.component.TestStatusRules;
import java.util.List;
import org.junit.jupiter.api.Test;

class TestStatusRulesTest {

    private static OverallStatus of(TestStatus auto, TestStatus manual, boolean retest, CheckStatus... items) {
        return TestStatusRules.overall(auto, manual, retest, List.of(items));
    }

    @Test
    void overallFollowsTheRules() {
        TestStatus passed = TestStatus.PASSED;
        TestStatus none = TestStatus.NOT_TESTED;
        assertThat(of(passed, passed, false)).isEqualTo(FULLY_VERIFIED);
        assertThat(of(passed, none, false)).isEqualTo(MANUAL_PENDING);
        assertThat(of(TestStatus.FAILED, passed, false)).isEqualTo(FAILED);
        assertThat(of(passed, TestStatus.FAILED, false)).isEqualTo(FAILED);
        assertThat(of(passed, passed, false, CheckStatus.FAILED)).isEqualTo(FAILED);
        assertThat(of(passed, TestStatus.FAILED, true)).isEqualTo(FAILED);
        assertThat(of(passed, TestStatus.BLOCKED, true)).isEqualTo(BLOCKED);
        assertThat(of(passed, passed, true)).isEqualTo(RETEST_REQUIRED);
        assertThat(of(TestStatus.PARTIAL, passed, false)).isEqualTo(PARTIAL);
        assertThat(of(passed, passed, false, CheckStatus.PARTIAL)).isEqualTo(PARTIAL);
        assertThat(of(none, passed, false)).isEqualTo(PENDING);
        assertThat(of(none, none, false)).isEqualTo(PENDING);
        assertThat(of(passed, TestStatus.IN_PROGRESS, false)).isEqualTo(PENDING);
    }

    @Test
    void credentialsAreRemovedFromNotes() {
        String note = TestStatusRules.redact(
                "password: hunter22 and Bearer abcdefghijklmnop, eyJhbGciOiJ.eyJzdWIiOiIx.c2ln stays out");
        assertThat(note).doesNotContain("hunter22", "abcdefghijklmnop", "eyJ").contains("stays out");
    }

    @Test
    void prefixedAndQuotedCredentialNamesAreRedactedToo() {
        String note = TestStatusRules.redact("DB_PASSWORD=pw1secret client_secret=pw2secret access_token: pw3secret "
                + "{\"password\": \"pw4 secret\"} SECRET_KEY='pw5secret' postgres://admin:pw6secret@db:5432/app done");
        assertThat(note).doesNotContain("pw1", "pw2", "pw3", "pw4", "pw5", "pw6").contains("@db:5432/app done");
        assertThat(TestStatusRules.redact(note)).isEqualTo(note);
        String plain = "The tokenizer: splits words; see http://localhost:3000/tools";
        assertThat(TestStatusRules.redact(plain)).isEqualTo(plain);
    }
}
