package com.shadowtools.shared.security;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Cleaner;
import org.jsoup.safety.Safelist;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * Real DOM-based allow-list HTML sanitizer backed by jsoup Safelist (1.18.3).
 * Only listed elements, attributes, and http/https URL schemes are retained.
 */
@Service
public class HtmlSanitizerService {

    private static final Set<String> ALLOWED_IFRAME_PREFIXES = Set.of(
            "https://www.youtube.com/embed/",
            "https://www.youtube-nocookie.com/embed/",
            "https://player.vimeo.com/video/"
    );

    private static final Safelist ALLOW_LIST = Safelist.relaxed()
            .removeTags("img")
            .addTags("img", "section", "article", "figure", "figcaption", "iframe")
            .addAttributes("img", "src", "alt", "title", "width", "height", "loading")
            .addAttributes("a", "href", "title", "target")
            .addAttributes("iframe", "src", "title", "width", "height", "allowfullscreen", "loading")
            .addProtocols("a", "href", "http", "https")
            .addProtocols("img", "src", "http", "https")
            .addProtocols("iframe", "src", "https")
            .removeAttributes(":all", "style");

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

        clean.outputSettings().prettyPrint(false);
        return clean.body().html();
    }
}
