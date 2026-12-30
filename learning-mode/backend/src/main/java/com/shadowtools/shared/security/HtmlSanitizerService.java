package com.shadowtools.shared.security;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Cleaner;
import org.jsoup.safety.Safelist;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Real DOM-based allow-list HTML sanitizer backed by jsoup Safelist (1.18.3), run on BOTH save and
 * render. Supports full TipTap rich-text output: headings, lists, tables, code, callouts, links,
 * images and allow-listed video iframes.
 *
 * <ul>
 *   <li>{@code class} keeps ONLY the theme-safe {@code rt-*} tokens below; every other class is
 *       stripped.
 *   <li>{@code style} survives only on p / h2 / h3 / h4 / span / div / li / td / th and only for a
 *       handful of safe declarations (text-align, font-size, font-family, font-weight, color,
 *       background-color) with strictly validated values.
 * </ul>
 */
@Service
public class HtmlSanitizerService {

    private static final Set<String> ALLOWED_IFRAME_PREFIXES =
            Set.of(
                    "https://www.youtube.com/embed/",
                    "https://www.youtube-nocookie.com/embed/",
                    "https://player.vimeo.com/video/");

    /** Theme-safe utility classes the rendered page styles (see globals.css .rt-content). */
    static final Set<String> ALLOWED_CLASSES =
            Set.of(
                    "rt-callout",
                    "rt-callout-info",
                    "rt-callout-tip",
                    "rt-callout-warn",
                    "rt-text-primary",
                    "rt-text-success",
                    "rt-text-warning",
                    "rt-text-danger",
                    "rt-text-muted",
                    "rt-size-sm",
                    "rt-size-base",
                    "rt-size-lg",
                    "rt-size-xl",
                    "rt-font-sans",
                    "rt-font-serif",
                    "rt-font-mono",
                    "rt-align-left",
                    "rt-align-center",
                    "rt-align-right",
                    "rt-align-justify",
                    "rt-steps");

    private static final Set<String> STYLE_TAGS =
            Set.of("p", "h2", "h3", "h4", "span", "div", "li", "td", "th");
    private static final Set<String> FONT_FAMILIES =
            Set.of(
                    "inherit",
                    "sans-serif",
                    "serif",
                    "monospace",
                    "inter",
                    "kantumruy pro",
                    "noto sans khmer");
    private static final Set<String> FONT_WEIGHTS =
            Set.of("400", "500", "600", "700", "normal", "bold");
    private static final Set<String> ALIGNS = Set.of("left", "center", "right", "justify");

    private static final Pattern SIZE = Pattern.compile("^(\\d{1,2}(?:\\.\\d{1,3})?)(px|rem|em)$");
    private static final Pattern HEX = Pattern.compile("^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$");
    private static final Pattern RGB =
            Pattern.compile(
                    "^rgba?\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*(?:,\\s*(?:0|1|0?\\.\\d+)\\s*)?\\)$");
    private static final Pattern HSL =
            Pattern.compile(
                    "^hsla?\\(\\s*\\d{1,3}(?:deg)?\\s*,\\s*\\d{1,3}%\\s*,\\s*\\d{1,3}%\\s*(?:,\\s*(?:0|1|0?\\.\\d+)\\s*)?\\)$");
    private static final Pattern VAR = Pattern.compile("^var\\(\\s*--[a-zA-Z0-9_-]{1,40}\\s*\\)$");

    private static final Safelist ALLOW_LIST =
            Safelist.relaxed()
                    .removeTags("img")
                    .addTags(
                            "img",
                            "hr",
                            "s",
                            "del",
                            "mark",
                            "section",
                            "article",
                            "figure",
                            "figcaption",
                            "iframe")
                    .addAttributes("img", "src", "alt", "title", "width", "height", "loading")
                    .addAttributes("a", "href", "title", "target")
                    .addAttributes("td", "colspan", "rowspan")
                    .addAttributes("th", "colspan", "rowspan")
                    .addAttributes(
                            "iframe",
                            "src",
                            "title",
                            "width",
                            "height",
                            "allowfullscreen",
                            "loading")
                    // class + style are allowed by jsoup and then strictly filtered below
                    .addAttributes(":all", "class", "style")
                    .addProtocols("a", "href", "http", "https", "mailto")
                    .addProtocols("img", "src", "http", "https")
                    .addProtocols("iframe", "src", "https");

    /** Removes HTML elements and attributes disallowed in rich content. */
    public String sanitize(String rawHtml) {
        if (rawHtml == null || rawHtml.isBlank()) {
            return rawHtml;
        }
        Document dirty = Jsoup.parseBodyFragment(rawHtml);
        Document clean = new Cleaner(ALLOW_LIST).clean(dirty);

        for (Element iframe : clean.select("iframe")) {
            String src = iframe.attr("src").trim();
            boolean allowed = ALLOWED_IFRAME_PREFIXES.stream().anyMatch(src::startsWith);
            if (!allowed) {
                iframe.remove();
            } else {
                iframe.attr("loading", "lazy");
                iframe.attr("referrerpolicy", "no-referrer");
            }
        }

        for (Element link : clean.select("a")) {
            link.attr("rel", "noopener noreferrer");
        }

        for (Element el : clean.getAllElements()) {
            filterClasses(el);
            filterStyle(el);
        }

        clean.outputSettings().prettyPrint(false);
        return clean.body().html();
    }

    private static void filterClasses(Element el) {
        if (!el.hasAttr("class")) return;
        List<String> keep = new ArrayList<>();
        for (String c : el.classNames()) {
            if (ALLOWED_CLASSES.contains(c)) keep.add(c);
        }
        if (keep.isEmpty()) el.removeAttr("class");
        else el.attr("class", String.join(" ", keep));
    }

    private static void filterStyle(Element el) {
        if (!el.hasAttr("style")) return;
        if (!STYLE_TAGS.contains(el.tagName())) {
            el.removeAttr("style");
            return;
        }
        List<String> kept = new ArrayList<>();
        for (String decl : el.attr("style").split(";")) {
            int colon = decl.indexOf(':');
            if (colon <= 0) continue;
            String prop = decl.substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String value = decl.substring(colon + 1).trim();
            String safe = safeDeclaration(prop, value);
            if (safe != null) kept.add(prop + ": " + safe);
        }
        if (kept.isEmpty()) el.removeAttr("style");
        else el.attr("style", String.join("; ", kept));
    }

    /** Returns the validated value, or null when the declaration is not allowed. */
    static String safeDeclaration(String prop, String rawValue) {
        String value = rawValue.trim();
        if (value.isEmpty() || value.length() > 120) return null;
        String lower = value.toLowerCase(Locale.ROOT);
        switch (prop) {
            case "text-align":
                return ALIGNS.contains(lower) ? lower : null;
            case "font-weight":
                return FONT_WEIGHTS.contains(lower) ? lower : null;
            case "font-size":
                {
                    var m = SIZE.matcher(lower);
                    if (!m.matches()) return null;
                    double n = Double.parseDouble(m.group(1));
                    String unit = m.group(2);
                    boolean ok =
                            "px".equals(unit) ? (n >= 10 && n <= 36) : (n >= 0.75 && n <= 2.25);
                    return ok ? n % 1 == 0 ? (long) n + unit : n + unit : null;
                }
            case "font-family":
                {
                    List<String> parts = new ArrayList<>();
                    for (String f : value.split(",")) {
                        String name = f.trim().replace("\"", "").replace("'", "").trim();
                        if (!FONT_FAMILIES.contains(name.toLowerCase(Locale.ROOT))) return null;
                        parts.add(name.contains(" ") ? "'" + name + "'" : name);
                    }
                    return parts.isEmpty() ? null : String.join(", ", parts);
                }
            case "color":
            case "background-color":
                return HEX.matcher(value).matches()
                                || RGB.matcher(lower).matches()
                                || HSL.matcher(lower).matches()
                                || VAR.matcher(value).matches()
                        ? value
                        : null;
            default:
                return null;
        }
    }
}
