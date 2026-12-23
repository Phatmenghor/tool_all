/* Reusable worldwide IANA time zones & UTC offsets library powered by Intl, zero external deps. */

export interface WorldTimezoneOption {
  /** IANA zone identifier (e.g. "Asia/Phnom_Penh") or canonical UTC offset (e.g. "+07:00", "UTC"). */
  value: string;
  /** Primary human-readable label. */
  label: string;
  /** Canonical fixed offset ("UTC" or "±HH:MM"). */
  offset: string;
  /** Formatted offset badge (e.g. "UTC+07:00"). */
  offsetLabel: string;
  /** Offset in minutes east of UTC. */
  offsetMinutes: number;
  /** Secondary hint (e.g. "UTC+07:00" in IANA mode or top cities in offset mode). */
  hint?: string;
  /** Lowercased search haystack across names, cities, regions, aliases, and offset formats. */
  searchText: string;
}

const FALLBACK_IANA_ZONES: readonly string[] = [
  "UTC",
  "Pacific/Baker",
  "Pacific/Pago_Pago",
  "Pacific/Honolulu",
  "Pacific/Marquesas",
  "America/Anchorage",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Toronto",
  "America/Halifax",
  "America/St_Johns",
  "America/Sao_Paulo",
  "America/Argentina/Buenos_Aires",
  "Atlantic/South_Georgia",
  "Atlantic/Azores",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Lisbon",
  "Africa/Accra",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Madrid",
  "Africa/Lagos",
  "Europe/Athens",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Europe/Istanbul",
  "Europe/Moscow",
  "Asia/Riyadh",
  "Asia/Tehran",
  "Asia/Dubai",
  "Asia/Kabul",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Colombo",
  "Asia/Kathmandu",
  "Asia/Dhaka",
  "Asia/Yangon",
  "Asia/Phnom_Penh",
  "Asia/Bangkok",
  "Asia/Ho_Chi_Minh",
  "Asia/Jakarta",
  "Asia/Singapore",
  "Asia/Kuala_Lumpur",
  "Asia/Hong_Kong",
  "Asia/Shanghai",
  "Asia/Taipei",
  "Asia/Manila",
  "Australia/Perth",
  "Australia/Eucla",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Australia/Adelaide",
  "Australia/Darwin",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Australia/Lord_Howe",
  "Pacific/Noumea",
  "Pacific/Auckland",
  "Pacific/Fiji",
  "Pacific/Chatham",
  "Pacific/Apia",
  "Pacific/Kiritimati",
];

const REGION_ALIASES: Record<string, string> = {
  UTC: "utc gmt greenwich universal coordinated time",
  "Europe/London": "uk united kingdom britain england gmt",
  "Europe/Paris": "france cet",
  "Europe/Berlin": "germany munich frankfurt cet",
  "Europe/Madrid": "spain barcelona",
  "Europe/Rome": "italy milan",
  "Europe/Zurich": "switzerland geneva",
  "Europe/Amsterdam": "netherlands holland",
  "Europe/Moscow": "russia",
  "America/New_York": "usa united states eastern est edt washington boston miami",
  "America/Chicago": "usa united states central cst cdt dallas austin",
  "America/Denver": "usa united states mountain mst mdt",
  "America/Los_Angeles": "usa united states pacific pst pdt san francisco seattle california",
  "America/Toronto": "canada ottawa montreal",
  "America/Vancouver": "canada british columbia",
  "America/Mexico_City": "mexico",
  "America/Sao_Paulo": "brazil rio",
  "Asia/Phnom_Penh": "cambodia khmer ict",
  "Asia/Bangkok": "thailand ict",
  "Asia/Ho_Chi_Minh": "vietnam saigon hanoi",
  "Asia/Saigon": "vietnam ho chi minh hanoi",
  "Asia/Jakarta": "indonesia wib bali",
  "Asia/Vientiane": "laos",
  "Asia/Singapore": "sg sgt",
  "Asia/Kuala_Lumpur": "malaysia myt",
  "Asia/Shanghai": "china beijing shenzhen cst",
  "Asia/Hong_Kong": "hkt",
  "Asia/Taipei": "taiwan",
  "Asia/Manila": "philippines pht",
  "Asia/Tokyo": "japan osaka jst",
  "Asia/Seoul": "south korea kst",
  "Asia/Kolkata": "india delhi mumbai bangalore chennai ist kolkata calcutta",
  "Asia/Calcutta": "india delhi mumbai bangalore chennai ist kolkata calcutta",
  "Asia/Karachi": "pakistan pkt",
  "Asia/Dhaka": "bangladesh",
  "Asia/Kathmandu": "nepal katmandu",
  "Asia/Katmandu": "nepal kathmandu",
  "Asia/Yangon": "myanmar rangoon",
  "Asia/Rangoon": "myanmar yangon",
  "Asia/Dubai": "uae emirates abu dhabi gst",
  "Asia/Riyadh": "saudi arabia",
  "Asia/Tehran": "iran",
  "Asia/Jerusalem": "israel tel aviv",
  "Australia/Sydney": "australia canberra aest aedt",
  "Australia/Melbourne": "australia aest aedt",
  "Pacific/Auckland": "new zealand wellington nzst",
};

const FEATURED_OFFSET_CITIES: Record<string, readonly string[]> = {
  UTC: ["London", "Dublin", "Lisbon", "Reykjavik", "Accra"],
  "-12:00": ["Baker Island"],
  "-11:00": ["Pago Pago", "Niue", "Midway"],
  "-10:00": ["Honolulu", "Tahiti"],
  "-09:30": ["Marquesas Islands"],
  "-09:00": ["Anchorage", "Gambier"],
  "-08:00": ["Los Angeles", "Vancouver", "Tijuana"],
  "-07:00": ["Denver", "Phoenix", "Edmonton"],
  "-06:00": ["Chicago", "Mexico City", "Winnipeg"],
  "-05:00": ["New York", "Toronto", "Bogota", "Lima"],
  "-04:00": ["Santiago", "Halifax", "Caracas", "San Juan"],
  "-03:30": ["St. John's (Newfoundland)"],
  "-03:00": ["Sao Paulo", "Buenos Aires", "Montevideo"],
  "-02:00": ["South Georgia", "Fernando de Noronha"],
  "-01:00": ["Azores", "Cape Verde"],
  "+01:00": ["Paris", "Berlin", "Madrid", "Rome", "Lagos"],
  "+02:00": ["Cairo", "Athens", "Johannesburg", "Jerusalem"],
  "+03:00": ["Istanbul", "Riyadh", "Moscow", "Nairobi"],
  "+03:30": ["Tehran"],
  "+04:00": ["Dubai", "Baku", "Tbilisi"],
  "+04:30": ["Kabul"],
  "+05:00": ["Karachi", "Tashkent", "Maldives"],
  "+05:30": ["Mumbai", "New Delhi", "Colombo"],
  "+05:45": ["Kathmandu"],
  "+06:00": ["Dhaka", "Almaty", "Bishkek"],
  "+06:30": ["Yangon", "Cocos Islands"],
  "+07:00": ["Phnom Penh", "Bangkok", "Jakarta", "Ho Chi Minh"],
  "+08:00": ["Singapore", "Hong Kong", "Beijing", "Perth", "Manila"],
  "+08:45": ["Eucla"],
  "+09:00": ["Tokyo", "Seoul", "Pyongyang"],
  "+09:30": ["Adelaide", "Darwin"],
  "+10:00": ["Sydney", "Melbourne", "Brisbane", "Vladivostok"],
  "+10:30": ["Lord Howe Island"],
  "+11:00": ["Noumea", "Honiara", "Magadan"],
  "+12:00": ["Auckland", "Fiji", "Kamchatka"],
  "+12:45": ["Chatham Islands"],
  "+13:00": ["Apia", "Nuku'alofa"],
  "+13:45": ["Chatham Islands (DST)"],
  "+14:00": ["Kiritimati (Line Islands)"],
};

export function formatOffsetMinutes(mins: number): { offset: string; offsetLabel: string } {
  const rounded = Math.trunc(mins);
  if (rounded === 0) return { offset: "UTC", offsetLabel: "UTC+00:00" };
  const sign = rounded >= 0 ? "+" : "-";
  const abs = Math.abs(rounded);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  const offset = `${sign}${hh}:${mm}`;
  return { offset, offsetLabel: `UTC${offset}` };
}

function shortOffsetVariants(offset: string, offsetMinutes: number): string[] {
  if (offsetMinutes === 0) return ["utc", "gmt", "+0", "-0", "00:00", "+00:00", "utc+0", "utc+00:00"];
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const variants = [offset.toLowerCase(), `utc${offset.toLowerCase()}`, `gmt${offset.toLowerCase()}`];
  if (m === 0) {
    variants.push(`${sign}${h}`, `utc${sign}${h}`, `gmt${sign}${h}`);
  } else {
    variants.push(`${sign}${h}:${String(m).padStart(2, "0")}`, `utc${sign}${h}:${String(m).padStart(2, "0")}`);
  }
  return variants;
}

/** Computes the current UTC offset of an IANA time zone using Intl. */
export function offsetForIana(iana: string, date: Date = new Date()): { offset: string; offsetLabel: string; offsetMinutes: number } {
  if (!iana || iana.toUpperCase() === "UTC" || iana.toUpperCase() === "ETC/UTC" || iana.toUpperCase() === "ETC/GMT") {
    return { offset: "UTC", offsetLabel: "UTC+00:00", offsetMinutes: 0 };
  }
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: iana, timeZoneName: "shortOffset" }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
    if (!tzPart || tzPart === "GMT" || tzPart === "UTC") {
      return { offset: "UTC", offsetLabel: "UTC+00:00", offsetMinutes: 0 };
    }
    const m = /(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?/i.exec(tzPart);
    if (m) {
      const sign = m[1] === "-" ? -1 : 1;
      const mins = sign * (Number(m[2]) * 60 + Number(m[3] || 0));
      return { ...formatOffsetMinutes(mins), offsetMinutes: mins };
    }
  } catch {
    // Unknown timezone falls through to UTC
  }
  return { offset: "UTC", offsetLabel: "UTC+00:00", offsetMinutes: 0 };
}

/** Detects the user's current browser IANA timezone and UTC offset. */
export function detectBrowserTimezone(date: Date = new Date()): { iana: string; offset: string; offsetLabel: string } {
  let iana = "UTC";
  try {
    iana = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    iana = "UTC";
  }
  const offsetMinutes = -date.getTimezoneOffset();
  const { offset, offsetLabel } = formatOffsetMinutes(offsetMinutes);
  return { iana, offset, offsetLabel };
}

function prettyZoneLabel(iana: string): string {
  if (iana === "UTC") return "UTC";
  return iana.replace(/_/g, " ");
}

function zoneCityName(iana: string): string {
  if (iana === "UTC") return "UTC";
  const parts = iana.split("/");
  return parts[parts.length - 1].replace(/_/g, " ");
}

let cachedWorldTimezones: WorldTimezoneOption[] | null = null;
let cachedUtcOffsets: WorldTimezoneOption[] | null = null;

/** Returns every supported world IANA timezone (with UTC), sorted by UTC offset then label. */
export function getWorldTimezones(): WorldTimezoneOption[] {
  if (cachedWorldTimezones) return cachedWorldTimezones;

  const supported =
    typeof Intl !== "undefined" && typeof (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf === "function"
      ? (Intl as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf("timeZone")
      : [];

  const uniqueIds = Array.from(new Set(["UTC", ...(supported.length > 0 ? supported : FALLBACK_IANA_ZONES)]));
  const now = new Date();

  const items: WorldTimezoneOption[] = uniqueIds.map((iana) => {
    const { offset, offsetLabel, offsetMinutes } = offsetForIana(iana, now);
    const label = prettyZoneLabel(iana);
    const city = zoneCityName(iana);
    const alias = REGION_ALIASES[iana] ?? "";
    const variants = shortOffsetVariants(offset, offsetMinutes).join(" ");
    const searchText = `${iana} ${label} ${city} ${alias} ${variants}`.toLowerCase();

    return {
      value: iana,
      label,
      offset,
      offsetLabel,
      offsetMinutes,
      hint: offsetLabel,
      searchText,
    };
  });

  items.sort((a, b) => {
    if (a.value === "UTC" && b.value !== "UTC") return -1;
    if (b.value === "UTC" && a.value !== "UTC") return 1;
    if (a.offsetMinutes !== b.offsetMinutes) return a.offsetMinutes - b.offsetMinutes;
    return a.label.localeCompare(b.label);
  });

  cachedWorldTimezones = items;
  return cachedWorldTimezones;
}

/** Returns every world UTC offset (UTC, -12:00..+14:00, including half/quarter-hour zones) aggregated with world cities. */
export function getUtcOffsetOptions(): WorldTimezoneOption[] {
  if (cachedUtcOffsets) return cachedUtcOffsets;

  const zones = getWorldTimezones();
  const byOffset = new Map<string, { offsetMinutes: number; offsetLabel: string; cities: Set<string>; searchTokens: Set<string> }>();

  const ensureBucket = (offset: string, offsetLabel: string, offsetMinutes: number) => {
    let bucket = byOffset.get(offset);
    if (!bucket) {
      bucket = {
        offsetMinutes,
        offsetLabel,
        cities: new Set<string>(),
        searchTokens: new Set<string>(shortOffsetVariants(offset, offsetMinutes)),
      };
      byOffset.set(offset, bucket);
    }
    return bucket;
  };

  // Seed all standard global UTC offsets (including fractional ones like +05:30, +05:45, -03:30, etc.)
  for (const [offset, cities] of Object.entries(FEATURED_OFFSET_CITIES)) {
    let mins = 0;
    if (offset !== "UTC") {
      const m = /^([+-])(\d{2}):(\d{2})$/.exec(offset);
      if (m) mins = (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
    }
    const { offsetLabel } = formatOffsetMinutes(mins);
    const bucket = ensureBucket(offset, offsetLabel, mins);
    for (const c of cities) {
      bucket.cities.add(c);
      bucket.searchTokens.add(c.toLowerCase());
    }
  }

  // Merge all world IANA zones so every city on earth finds its UTC offset
  for (const z of zones) {
    const bucket = ensureBucket(z.offset, z.offsetLabel, z.offsetMinutes);
    const city = zoneCityName(z.value);
    if (city && city !== "UTC" && !city.startsWith("GMT")) {
      bucket.cities.add(city);
    }
    bucket.searchTokens.add(z.searchText);
  }

  const options: WorldTimezoneOption[] = [];
  for (const [offset, bucket] of byOffset.entries()) {
    const featured = FEATURED_OFFSET_CITIES[offset] ?? [];
    const previewList = featured.length > 0 ? featured : Array.from(bucket.cities).slice(0, 4);
    const hint = previewList.join(", ");
    const label = offset === "UTC" ? "UTC+00:00 (UTC)" : bucket.offsetLabel;
    const searchText = `${label} ${offset} ${Array.from(bucket.searchTokens).join(" ")}`.toLowerCase();

    options.push({
      value: offset,
      label,
      offset,
      offsetLabel: bucket.offsetLabel,
      offsetMinutes: bucket.offsetMinutes,
      hint: hint || undefined,
      searchText,
    });
  }

  options.sort((a, b) => {
    if (a.value === "UTC" && b.value !== "UTC") return -1;
    if (b.value === "UTC" && a.value !== "UTC") return 1;
    return a.offsetMinutes - b.offsetMinutes;
  });

  cachedUtcOffsets = options;
  return cachedUtcOffsets;
}

/** Formats the current 24-hour clock time (HH:MM) for a fixed UTC offset in minutes. */
export function formatCurrentTimeForOffset(offsetMinutes: number, now: Date = new Date()): string {
  const shiftedMs = now.getTime() + offsetMinutes * 60_000;
  const d = new Date(shiftedMs);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** Filters timezone or UTC offset options by a free-text query across cities, regions, aliases, and offsets. */
export function filterTimezoneOptions(options: readonly WorldTimezoneOption[], query: string): WorldTimezoneOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...options];
  const terms = q.split(/\s+/).filter(Boolean);
  return options.filter((o) =>
    terms.every((t) => o.searchText.includes(t) || o.label.toLowerCase().includes(t) || o.value.toLowerCase().includes(t)),
  );
}
