/* The 26 Random & Generator Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/random-generator-tools.json); this file only classifies slugs. */

export type RandomGroup = "tokens" | "identities" | "games" | "qa";

export const RANDOM_GROUPS: Record<RandomGroup, readonly string[]> = {
  /* IDs, tokens, keys and passphrases */
  tokens: [
    "guid-generator",
    "nanoid-generator",
    "api-key-secret-generator",
    "passphrase-generator",
    "pin-code-generator",
    "mac-address-generator",
  ],
  /* Names, people, handles and identities (all synthetic) */
  identities: [
    "username-generator",
    "random-name-generator",
    "fake-profile-generator",
    "random-email-address-generator",
    "random-company-brand-name-generator",
    "random-address-generator",
  ],
  /* Games, draws, teams and decisions */
  games: [
    "dice-roller",
    "coin-flip-simulator",
    "lottery-number-generator",
    "playing-card-shuffler-drawer",
    "random-team-generator",
    "spin-wheel-decision-maker",
    "bingo-card-generator",
  ],
  /* Colours, network, strings and QA seeds */
  qa: [
    "random-color-generator",
    "random-ip-address-generator",
    "random-date-time-generator",
    "random-string-generator",
    "random-word-generator",
    "random-hex-bytes-generator",
    "weighted-random-selector",
  ],
};

const GROUP_BY_SLUG = new Map<string, RandomGroup>(
  (Object.entries(RANDOM_GROUPS) as [RandomGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const RANDOM_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function randomGroupOf(slug: string): RandomGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "guid-generator" -> "guidGenerator": the key stem used for per-tool extra guide copy (guide.random.x.<stem>). */
export function randomExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
