/* The 20 Social Media Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/social-media-tools.json); this file only classifies slugs. */

export type SocGroup = "image" | "text" | "calc";

const SOC_GROUPS: Record<SocGroup, readonly string[]> = {
  image: [
    "social-post-image-resizer",
    "social-carousel-image-splitter",
    "instagram-grid-splitter",
    "youtube-thumbnail-safe-zone-previewer",
    "link-in-bio-static-html-generator",
    "og-social-share-preview-card-maker",
    "social-poll-question-card-maker",
    "tiktok-reel-safe-zone-overlay",
  ],
  text: [
    "social-bio-caption-formatter",
    "social-character-truncation-checker",
    "hashtag-cleaner-grouper",
    "social-thread-splitter",
    "youtube-chapter-timestamp-formatter",
    "social-handle-availability-formatter",
    "podcast-episode-show-notes-formatter",
    "youtube-title-description-previewer",
    "linkedin-post-hook-formatter",
    "whatsapp-telegram-link-generator",
    "social-content-calendar-csv-generator",
  ],
  calc: ["social-engagement-rate-calculator"],
};

const GROUP_BY_SLUG = new Map<string, SocGroup>(
  (Object.entries(SOC_GROUPS) as [SocGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export function socGroupOf(slug: string): SocGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
