package com.shadowtools.shared.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class HtmlSanitizerServiceTest {

    private final HtmlSanitizerService sanitizer = new HtmlSanitizerService();

    @Test
    void keepsTipTapHtmlAndAllowListedClasses() {
        String out =
                sanitizer.sanitize(
                        "<h2>Title</h2><p class=\"rt-callout"
                            + " rt-callout-tip\">Tip</p><ul><li>a</li></ul><table><tbody><tr><td"
                            + " colspan=\"2\">x</td></tr></tbody></table><hr><mark>m</mark><s>s</s>");
        assertThat(out)
                .contains("<h2>Title</h2>")
                .contains("class=\"rt-callout rt-callout-tip\"")
                .contains("<li>a</li>")
                .contains("colspan=\"2\"")
                .contains("<hr>")
                .contains("<mark>m</mark>")
                .contains("<s>s</s>");
    }

    @Test
    void stripsUnknownClassesAndKeepsOnlyRtTokens() {
        String out =
                sanitizer.sanitize(
                        "<p class=\"evil rt-text-danger fixed\">x</p><div"
                                + " class=\"hacked\">y</div>");
        assertThat(out)
                .contains("class=\"rt-text-danger\"")
                .doesNotContain("evil")
                .doesNotContain("fixed")
                .doesNotContain("hacked");
    }

    @Test
    void keepsSafeInlineStyleOnly() {
        String out =
                sanitizer.sanitize(
                        "<p style=\"text-align: center; font-size: 18px; color: #112233; position:"
                                + " fixed; background: url(x); z-index: 9\">x</p>");
        assertThat(out)
                .contains("text-align: center")
                .contains("font-size: 18px")
                .contains("color: #112233")
                .doesNotContain("position")
                .doesNotContain("url(")
                .doesNotContain("z-index")
                .doesNotContain("background:");
    }

    @Test
    void rejectsOutOfRangeAndDangerousStyleValues() {
        assertThat(sanitizer.sanitize("<p style=\"font-size: 80px\">x</p>"))
                .doesNotContain("style");
        assertThat(sanitizer.sanitize("<p style=\"color: expression(alert(1))\">x</p>"))
                .doesNotContain("style");
        assertThat(sanitizer.sanitize("<span style=\"font-family: Papyrus\">x</span>"))
                .doesNotContain("style");
        assertThat(
                        sanitizer.sanitize(
                                "<span style=\"font-family: 'Noto Sans Khmer', serif; color:"
                                        + " var(--primary)\">x</span>"))
                .contains("font-family: 'Noto Sans Khmer', serif")
                .contains("color: var(--primary)");
        assertThat(sanitizer.sanitize("<a style=\"color:#fff\" href=\"https://a.test\">x</a>"))
                .doesNotContain("style"); // style is not allowed on <a>
    }

    @Test
    void stripsScriptsHandlersAndJavascriptUrls() {
        String out =
                sanitizer.sanitize(
                        "<p onclick=\"x()\">a</p><script>alert(1)</script><img"
                                + " src=\"https://a.test/i.png\" onerror=\"x()\"><a"
                                + " href=\"javascript:alert(1)\">l</a>");
        assertThat(out)
                .doesNotContain("script")
                .doesNotContain("onclick")
                .doesNotContain("onerror")
                .doesNotContain("javascript:");
        assertThat(out).contains("<p>a</p>");
    }

    @Test
    void onlyAllowListedIframesSurvive() {
        assertThat(
                        sanitizer.sanitize(
                                "<iframe src=\"https://www.youtube.com/embed/abc\"></iframe>"))
                .contains("youtube.com/embed/abc");
        assertThat(sanitizer.sanitize("<iframe src=\"https://evil.test/x\"></iframe>"))
                .doesNotContain("iframe");
    }

    @Test
    void nullAndBlankPassThrough() {
        assertThat(sanitizer.sanitize(null)).isNull();
        assertThat(sanitizer.sanitize("  ")).isEqualTo("  ");
    }
}
