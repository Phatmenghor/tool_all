/* Geographic & Location and Network & Infrastructure Data Generators: coordinates, GeoJSON, tracks, IPs, CIDR, MAC, hostnames, HTTP and DNS samples. */
import * as B from "../core/banks";
import { isoDateTime } from "../core/fields";
import { fail, makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { list, records, fieldList, type Body, type RecCfg } from "./build";

const n = (name: string, def: number, min = -1e9, max = 1e9): DgOption => ({ name, type: "number", default: def, min, max });
const rr = (run: Run, i: number, label: string) => run.rng.fork(`${label}${i}`);
const rec = (c: RecCfg): Body => records(c);
const round = (v: number, d = 6) => +v.toFixed(d);
const bbox: DgOption[] = [n("minLat", -90, -90, 90), n("maxLat", 90, -90, 90), n("minLng", -180, -180, 180), n("maxLng", 180, -180, 180)];
const KH_BOX = { minLat: 10.4, maxLat: 14.7, minLng: 102.3, maxLng: 107.6 };
// These reference coordinates use a different city from the IANA zone identifier.
const LOCATION_ANCHOR_NAMES: Partial<Record<string, string>> = {
  VN: "Hanoi",
  CN: "Beijing",
  US: "Washington, DC",
  CA: "Ottawa",
  BR: "Brasília",
  ZA: "Pretoria",
  AE: "Abu Dhabi",
};

function box(run: Run, def = { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 }) {
  const b = {
    minLat: run.o.num("minLat", def.minLat, -90, 90),
    maxLat: run.o.num("maxLat", def.maxLat, -90, 90),
    minLng: run.o.num("minLng", def.minLng, -180, 180),
    maxLng: run.o.num("maxLng", def.maxLng, -180, 180),
  };
  if (b.minLat > b.maxLat || b.minLng > b.maxLng) fail("rangeOrder", { min: b.minLat, max: b.maxLat });
  return b;
}
const pt = (run: Run, b: ReturnType<typeof box>, r = run.rng): [number, number] => [
  round(r.float(b.minLng, b.maxLng)),
  round(r.float(b.minLat, b.maxLat)),
];
const feature = (geometry: unknown, properties: Record<string, unknown> = {}) => ({ type: "Feature", properties, geometry });

function polygon(run: Run, b: ReturnType<typeof box>, r: ReturnType<Run["rng"]["fork"]>, verts = 6): [number, number][] {
  const [cx, cy] = pt(run, b, r);
  const rad = r.float(0.05, 0.5);
  const angles = Array.from({ length: verts }, () => r.float(0, Math.PI * 2)).sort((a, c) => a - c);
  const ring = angles.map(
    (a) => [round(cx + Math.cos(a) * rad * r.float(0.6, 1)), round(cy + Math.sin(a) * rad * r.float(0.6, 1))] as [number, number],
  );
  return [...ring, ring[0]];
}

function track(
  run: Run,
  steps: number,
  start: [number, number],
): { lat: number; lng: number; time: string; speedKmh: number; elevation: number }[] {
  let [lng, lat] = start;
  let heading = run.rng.float(0, 360);
  return Array.from({ length: steps }, (_, i) => {
    const x = rr(run, i, "trk");
    heading += x.float(-25, 25);
    const speed = x.float(20, 60);
    const dist = (speed / 3600) * 10; // km in 10 seconds
    lat += (dist / 111) * Math.cos((heading * Math.PI) / 180);
    lng += (dist / (111 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)))) * Math.sin((heading * Math.PI) / 180);
    return {
      lat: round(lat),
      lng: round(lng),
      time: isoDateTime(run.anchor + i * 10_000),
      speedKmh: round(speed, 1),
      elevation: round(x.float(5, 40), 1),
    };
  });
}

function ipToInt(ip: string): number {
  return ip.split(".").reduce((a, o) => a * 256 + Number(o), 0);
}
function intToIp(v: number): string {
  return [24, 16, 8, 0].map((s) => Math.floor(v / 2 ** s) % 256).join(".");
}

export const geoTools: Record<string, Body> = {
  "latitude-generator": list({
    extra: [n("min", -90, -90, 90), n("max", 90, -90, 90), n("decimals", 6, 0, 10)],
    what: ["latitudes", "រយៈទទឹង"],
    gen: (run) => round(run.rng.float(run.o.num("min", -90), run.o.num("max", 90)), run.o.int("decimals", 6, 0, 10)),
    related: ["longitude-generator", "geographic-coordinate-generator", "random-location-generator"],
    refs: ["geojson"],
    samples: [
      { count: 4, seed: "demo" },
      { count: 4, seed: "cambodia", min: 10.4, max: 14.7, decimals: 4, format: "json" },
    ],
    name: "latitudes",
  }),
  "longitude-generator": list({
    extra: [n("min", -180, -180, 180), n("max", 180, -180, 180), n("decimals", 6, 0, 10)],
    what: ["longitudes", "រយៈបណ្តោយ"],
    gen: (run) => round(run.rng.float(run.o.num("min", -180), run.o.num("max", 180)), run.o.int("decimals", 6, 0, 10)),
    related: ["latitude-generator", "geographic-coordinate-generator", "random-location-generator"],
    refs: ["geojson"],
    samples: [
      { count: 4, seed: "demo" },
      { count: 4, seed: "cambodia", min: 102.3, max: 107.6, decimals: 4, format: "json" },
    ],
    name: "longitudes",
  }),
  "geographic-coordinate-generator": {
    ...rec({
      fields: "lat:latitude",
      fixed: true,
      what: ["latitude and longitude pairs", "គូរយៈទទឹង និងរយៈបណ្តោយ"],
      related: ["latitude-generator", "geographic-point-generator", "gps-track-generator"],
      extra: bbox,
      refs: ["geojson"],
      name: "coordinates",
      post: (rows, run) => {
        const b = box(run);
        return rows.map((_, i) => {
          const [lng, lat] = pt(run, b, rr(run, i, "co"));
          return {
            lat,
            lng,
            dms: `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "W"}`,
          };
        });
      },
    }),
  },
  "random-location-generator": rec({
    fields: "name:city,country,timezone",
    fixed: true,
    what: ["randomly selected reference locations with coordinates", "ទីតាំងយោងដែលជ្រើសដោយចៃដន្យជាមួយកូអរដោណេ"],
    related: ["geographic-coordinate-generator", "random-city-generator", "cambodia-location-generator"],
    refs: ["geojson"],
    name: "locations",
    post: (rows, run) =>
      rows.map((_, i) => {
        const x = rr(run, i, "loc");
        const c = x.pick(B.COUNTRIES);
        return {
          name: LOCATION_ANCHOR_NAMES[c.iso2] ?? c.tz.slice(c.tz.lastIndexOf("/") + 1).replaceAll("_", " "),
          country: run.loc === "kh" ? c.kh : c.name,
          iso2: c.iso2,
          lat: c.lat,
          lng: c.lng,
          timezone: c.tz,
        };
      }),
  }),
  "random-country-generator": rec({
    fields: "country,countryIso2,countryIso3,countryCode",
    what: ["random countries", "ប្រទេសចៃដន្យ"],
    related: ["country-generator", "country-iso-code-generator", "random-continent-generator"],
    refs: ["iso3166"],
    name: "countries",
  }),
  "random-city-generator": fieldList("city", {
    what: ["random cities", "ទីក្រុងចៃដន្យ"],
    related: ["city-generator", "random-location-generator", "random-country-generator"],
    name: "cities",
  }),
  "random-continent-generator": fieldList("continent", {
    what: ["random continents", "ទ្វីបចៃដន្យ"],
    related: ["random-country-generator", "random-region-generator", "random-location-generator"],
    name: "continents",
  }),
  "random-region-generator": rec({
    fields: "region,country,continent",
    what: ["random world regions", "តំបន់ពិភពលោកចៃដន្យ"],
    related: ["random-country-generator", "random-continent-generator", "random-time-zone-generator"],
    name: "regions",
  }),
  "country-iso-code-generator": rec({
    fields: "country,iso2:countryIso2,iso3:countryIso3,currency:countryCurrency",
    what: ["country ISO codes", "កូដ ISO ប្រទេស"],
    related: ["country-calling-code-generator", "random-country-generator", "currency-code-generator"],
    refs: ["iso3166"],
    name: "iso-codes",
  }),
  "country-calling-code-generator": rec({
    fields: "country,callingCode:countryCode,iso2:countryIso2",
    what: ["country calling codes", "កូដហៅប្រទេស"],
    related: ["country-code-generator", "international-phone-number-generator", "country-iso-code-generator"],
    refs: ["iso3166"],
    name: "calling-codes",
  }),
  "cambodia-location-generator": rec({
    fields: "province,district,commune,village",
    locale: "kh",
    what: ["Cambodian locations with coordinates", "ទីតាំងកម្ពុជាជាមួយកូអរដោណេ"],
    related: ["cambodia-address-generator", "province-generator", "geographic-coordinate-generator"],
    refs: ["geojson"],
    name: "cambodia-locations",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "kh");
        return { ...r, lat: round(x.float(KH_BOX.minLat, KH_BOX.maxLat), 5), lng: round(x.float(KH_BOX.minLng, KH_BOX.maxLng), 5) };
      }),
  }),
  "geojson-generator": {
    options: [
      n("count", 5, 1, 5000),
      { name: "seed", type: "text", default: "" },
      sel("geometry", ["Point", "LineString", "Polygon", "mixed"], "mixed"),
      ...bbox,
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    samples: [
      { count: 3, seed: "demo", geometry: "Point" },
      { count: 3, seed: "mix", geometry: "mixed", minLat: 10.4, maxLat: 14.7, minLng: 102.3, maxLng: 107.6, locale: "kh" },
    ],
    related: ["geographic-point-generator", "geographic-polygon-generator", "geographic-dataset-generator"],
    refs: ["geojson"],
    what: ["GeoJSON feature collections", "ការប្រមូលលក្ខណៈ GeoJSON"],
    run: (o) => {
      const run = startRun(o, { count: 5, format: "json" });
      const b = box(run);
      const kind = o.str("geometry", "mixed");
      const feats = Array.from({ length: run.count }, (_, i) => {
        const x = rr(run, i, "gj");
        const g = kind === "mixed" ? x.pick(["Point", "LineString", "Polygon"]) : kind;
        const props = makeRows({ ...run, count: 1, rng: x }, "id:seq(1),population:int(1000;5000000)")[0];
        // Coordinates are random inside the box, so the feature gets a neutral name instead of a real city it may not lie in.
        props.name = `Site ${i + 1}`;
        const geometry =
          g === "Point"
            ? { type: "Point", coordinates: pt(run, b, x) }
            : g === "LineString"
              ? { type: "LineString", coordinates: Array.from({ length: x.int(2, 6) }, () => pt(run, b, x)) }
              : { type: "Polygon", coordinates: [polygon(run, b, x)] };
        return feature(geometry, { ...props, id: i + 1 });
      });
      return text(
        JSON.stringify({ type: "FeatureCollection", features: feats }, null, 2),
        "features.geojson",
        { seed: run.seed, features: feats.length },
        "application/geo+json",
      );
    },
  },
  "geographic-point-generator": {
    options: [
      n("count", 5, 1, 5000),
      { name: "seed", type: "text", default: "" },
      ...bbox,
      sel("format", ["geojson", "json", "wkt", "csv"], "geojson"),
    ],
    samples: [
      { count: 3, seed: "demo", format: "geojson" },
      { count: 3, seed: "wkt", format: "wkt", minLat: 10.4, maxLat: 14.7, minLng: 102.3, maxLng: 107.6 },
    ],
    related: ["geographic-line-generator", "geojson-generator", "geographic-coordinate-generator"],
    refs: ["geojson"],
    what: ["geographic points", "ចំណុចភូមិសាស្ត្រ"],
    run: (o) => {
      const run = startRun(o, { count: 5, format: "geojson" });
      const b = box(run);
      const pts = Array.from({ length: run.count }, (_, i) => pt(run, b, rr(run, i, "p")));
      if (run.format === "wkt") return text(pts.map(([x, y]) => `POINT (${x} ${y})`).join("\n"), "points.wkt", { seed: run.seed });
      if (run.format === "csv")
        return text("lat,lng\n" + pts.map(([x, y]) => `${y},${x}`).join("\n"), "points.csv", { seed: run.seed }, "text/csv");
      if (run.format === "json")
        return text(
          JSON.stringify(
            pts.map(([lng, lat]) => ({ lat, lng })),
            null,
            2,
          ),
          "points.json",
          { seed: run.seed },
          "application/json",
        );
      return text(
        JSON.stringify(
          { type: "FeatureCollection", features: pts.map((c, i) => feature({ type: "Point", coordinates: c }, { id: i + 1 })) },
          null,
          2,
        ),
        "points.geojson",
        { seed: run.seed },
        "application/geo+json",
      );
    },
  },
  "geographic-line-generator": {
    options: [
      n("count", 3, 1, 2000),
      { name: "seed", type: "text", default: "" },
      n("vertices", 4, 2, 100),
      ...bbox,
      sel("format", ["geojson", "wkt"], "geojson"),
    ],
    samples: [
      { count: 2, seed: "demo", vertices: 3, format: "geojson" },
      { count: 2, seed: "wkt", vertices: 4, format: "wkt" },
    ],
    related: ["geographic-point-generator", "geographic-polygon-generator", "gps-track-generator"],
    refs: ["geojson"],
    what: ["geographic lines", "បន្ទាត់ភូមិសាស្ត្រ"],
    run: (o) => {
      const run = startRun(o, { count: 3, format: "geojson" });
      const b = box(run);
      const lines = Array.from({ length: run.count }, (_, i) => {
        const x = rr(run, i, "l");
        return Array.from({ length: o.int("vertices", 4, 2, 100) }, () => pt(run, b, x));
      });
      if (run.format === "wkt")
        return text(lines.map((l) => `LINESTRING (${l.map(([x, y]) => `${x} ${y}`).join(", ")})`).join("\n"), "lines.wkt", {
          seed: run.seed,
        });
      return text(
        JSON.stringify(
          { type: "FeatureCollection", features: lines.map((l, i) => feature({ type: "LineString", coordinates: l }, { id: i + 1 })) },
          null,
          2,
        ),
        "lines.geojson",
        { seed: run.seed },
        "application/geo+json",
      );
    },
  },
  "geographic-polygon-generator": {
    options: [
      n("count", 3, 1, 2000),
      { name: "seed", type: "text", default: "" },
      n("vertices", 6, 3, 60),
      ...bbox,
      sel("format", ["geojson", "wkt"], "geojson"),
    ],
    samples: [
      { count: 2, seed: "demo", vertices: 5, format: "geojson" },
      { count: 2, seed: "wkt", vertices: 6, format: "wkt" },
    ],
    related: ["geographic-line-generator", "geojson-generator", "geographic-dataset-generator"],
    refs: ["geojson"],
    what: ["geographic polygons", "ពហុកោណភូមិសាស្ត្រ"],
    run: (o) => {
      const run = startRun(o, { count: 3, format: "geojson" });
      const b = box(run);
      const polys = Array.from({ length: run.count }, (_, i) => polygon(run, b, rr(run, i, "pg"), o.int("vertices", 6, 3, 60)));
      if (run.format === "wkt")
        return text(polys.map((p) => `POLYGON ((${p.map(([x, y]) => `${x} ${y}`).join(", ")}))`).join("\n"), "polygons.wkt", {
          seed: run.seed,
        });
      return text(
        JSON.stringify(
          { type: "FeatureCollection", features: polys.map((p, i) => feature({ type: "Polygon", coordinates: [p] }, { id: i + 1 })) },
          null,
          2,
        ),
        "polygons.geojson",
        { seed: run.seed },
        "application/geo+json",
      );
    },
  },
  "gps-track-generator": {
    options: [
      n("points", 30, 2, 20000),
      { name: "seed", type: "text", default: "" },
      n("startLat", 11.5564, -90, 90),
      n("startLng", 104.9282, -180, 180),
      sel("format", ["json", "csv", "gpx", "geojson"], "json"),
    ],
    samples: [
      { points: 5, seed: "demo", startLat: 11.5564, startLng: 104.9282, format: "json" },
      { points: 5, seed: "gpx", startLat: 13.3633, startLng: 103.8564, format: "gpx" },
    ],
    related: ["geographic-line-generator", "geographic-dataset-generator", "geojson-generator"],
    refs: ["geojson"],
    what: ["GPS tracks (one fix every 10 seconds)", "ផ្លូវ GPS (ទីតាំងមួយរៀងរាល់ ១០ វិនាទី)"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const t = track(run, o.int("points", 30, 2, 20000), [o.num("startLng", 104.9282), o.num("startLat", 11.5564)]);
      if (run.format === "csv")
        return text(
          "time,lat,lng,speedKmh,elevation\n" + t.map((p) => `${p.time},${p.lat},${p.lng},${p.speedKmh},${p.elevation}`).join("\n"),
          "track.csv",
          { seed: run.seed },
          "text/csv",
        );
      if (run.format === "gpx")
        return text(
          `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="data-generators" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk><name>Synthetic track</name><trkseg>\n${t.map((p) => `    <trkpt lat="${p.lat}" lon="${p.lng}"><ele>${p.elevation}</ele><time>${p.time}</time></trkpt>`).join("\n")}\n  </trkseg></trk>\n</gpx>`,
          "track.gpx",
          { seed: run.seed, points: t.length },
          "application/gpx+xml",
        );
      if (run.format === "geojson")
        return text(
          JSON.stringify(feature({ type: "LineString", coordinates: t.map((p) => [p.lng, p.lat]) }, { name: "Synthetic track" }), null, 2),
          "track.geojson",
          { seed: run.seed },
          "application/geo+json",
        );
      return text(JSON.stringify(t, null, 2), "track.json", { seed: run.seed, points: t.length }, "application/json");
    },
  },
  "geographic-dataset-generator": {
    options: [
      n("places", 10, 1, 5000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("format", ["json", "geojson"], "json"),
    ],
    samples: [
      { places: 4, seed: "demo", format: "json" },
      { places: 3, seed: "khmer", locale: "kh", format: "geojson" },
    ],
    related: ["geojson-generator", "random-location-generator", "cambodia-location-generator"],
    refs: ["geojson"],
    what: ["geographic datasets", "សំណុំទិន្នន័យភូមិសាស្ត្រ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const rows = Array.from({ length: o.int("places", 10, 1, 5000) }, (_, i) => {
        const x = rr(run, i, "gd");
        const c = x.pick(B.COUNTRIES);
        const nm = makeRows({ ...run, count: 1, rng: x }, "n:city")[0].n;
        return {
          id: i + 1,
          name: nm,
          country: run.loc === "kh" ? c.kh : c.name,
          iso2: c.iso2,
          continent: c.continent,
          timezone: c.tz,
          lat: round(c.lat + x.float(-2, 2), 4),
          lng: round(c.lng + x.float(-2, 2), 4),
          population: x.int(1000, 9_000_000),
        };
      });
      if (run.format === "geojson")
        return text(
          JSON.stringify(
            {
              type: "FeatureCollection",
              features: rows.map((r) =>
                feature(
                  { type: "Point", coordinates: [r.lng, r.lat] },
                  { id: r.id, name: r.name, country: r.country, population: r.population },
                ),
              ),
            },
            null,
            2,
          ),
          "places.geojson",
          { seed: run.seed },
          "application/geo+json",
        );
      return text(JSON.stringify(rows, null, 2), "places.json", { seed: run.seed, places: rows.length }, "application/json");
    },
  },

  // ---- network
  "ipv4-address-generator": fieldList("ipv4", {
    noLocale: true,
    what: ["IPv4 addresses", "អាសយដ្ឋាន IPv4"],
    related: ["private-ip-address-generator", "documentation-ip-address-generator", "cidr-test-data-generator"],
    name: "ipv4",
    refs: ["rfc5737"],
  }),
  "ipv6-address-generator": fieldList("ipv6", {
    noLocale: true,
    what: ["IPv6 addresses", "អាសយដ្ឋាន IPv6"],
    related: ["ipv4-address-generator", "documentation-ip-address-generator", "mac-address-generator"],
    name: "ipv6",
    refs: ["rfc3849"],
  }),
  "private-ip-address-generator": fieldList("privateIp", {
    what: ["private IPv4 addresses (RFC 1918)", "អាសយដ្ឋាន IPv4 ឯកជន (RFC 1918)"],
    related: ["ipv4-address-generator", "subnet-test-data-generator", "documentation-ip-address-generator"],
    name: "private-ips",
    refs: ["rfc5737"],
  }),
  "documentation-ip-address-generator": list({
    extra: [sel("family", ["ipv4", "ipv6"], "ipv4")],
    what: ["documentation IP addresses (never routable)", "អាសយដ្ឋាន IP សម្រាប់ឯកសារ (មិនដែលរូតបាន)"],
    gen: () => "",
    finish: (_v, run) => makeRows(run, run.o.str("family", "ipv4") === "ipv6" ? "v:docIpv6" : "v:docIp").map((r) => r.v),
    related: ["ipv4-address-generator", "ipv6-address-generator", "private-ip-address-generator"],
    refs: ["rfc5737", "rfc3849"],
    samples: [
      { count: 4, seed: "demo", family: "ipv4" },
      { count: 4, seed: "v6", family: "ipv6", format: "json" },
    ],
    name: "documentation-ips",
  }),
  "subnet-test-data-generator": rec({
    fields: "network:privateIp",
    what: ["subnet details", "ព័ត៌មានលម្អិតបណ្តាញរង"],
    related: ["cidr-test-data-generator", "private-ip-address-generator", "network-device-test-data-generator"],
    refs: ["rfc5737"],
    name: "subnets",
    post: (rows, run) =>
      rows.map((_, i) => {
        const x = rr(run, i, "sn");
        const prefix = x.int(16, 30);
        const base = Math.floor(ipToInt(`10.${x.int(0, 255)}.${x.int(0, 255)}.0`) / 2 ** (32 - prefix)) * 2 ** (32 - prefix);
        const size = 2 ** (32 - prefix);
        return {
          cidr: `${intToIp(base)}/${prefix}`,
          netmask: intToIp(2 ** 32 - size),
          network: intToIp(base),
          broadcast: intToIp(base + size - 1),
          firstHost: intToIp(base + 1),
          lastHost: intToIp(base + size - 2),
          usableHosts: size - 2,
        };
      }),
  }),
  "cidr-test-data-generator": list({
    extra: [sel("range", ["private", "documentation", "any"], "private"), n("minPrefix", 16, 8, 32), n("maxPrefix", 28, 8, 32)],
    what: ["CIDR blocks", "ប្លុក CIDR"],
    gen: (run) => {
      const lo = run.o.int("minPrefix", 16, 8, 32);
      const p = run.rng.int(lo, Math.max(lo, run.o.int("maxPrefix", 28, 8, 32)));
      const kind = run.o.str("range", "private");
      const raw =
        kind === "documentation"
          ? `${run.rng.pick(["192.0.2", "198.51.100", "203.0.113"])}.0`
          : kind === "any"
            ? `${run.rng.int(1, 223)}.${run.rng.int(0, 255)}.${run.rng.int(0, 255)}.0`
            : `10.${run.rng.int(0, 255)}.${run.rng.int(0, 255)}.0`;
      const size = 2 ** (32 - p);
      return `${intToIp(Math.floor(ipToInt(raw) / size) * size)}/${p}`;
    },
    related: ["subnet-test-data-generator", "private-ip-address-generator", "ipv4-address-generator"],
    refs: ["rfc5737"],
    samples: [
      { count: 4, seed: "demo", range: "private" },
      { count: 4, seed: "doc", range: "documentation", minPrefix: 24, maxPrefix: 28, format: "json" },
    ],
    name: "cidrs",
  }),
  "mac-address-generator": list({
    extra: [sel("separator", [":", "-", ".", "none"], ":"), { name: "uppercase", type: "boolean", default: false }],
    what: ["MAC addresses (locally administered)", "អាសយដ្ឋាន MAC (គ្រប់គ្រងក្នុងតំបន់)"],
    gen: () => "",
    finish: (_v, run) =>
      makeRows(run, "v:mac").map((r) => {
        let m = String(r.v);
        const sep = run.o.str("separator", ":");
        if (sep === "-") m = m.replaceAll(":", "-");
        else if (sep === ".") m = m.replaceAll(":", "").replace(/(.{4})(.{4})(.{4})/, "$1.$2.$3");
        else if (sep === "none") m = m.replaceAll(":", "");
        return run.o.bool("uppercase", false) ? m.toUpperCase() : m;
      }),
    related: ["ipv6-address-generator", "network-device-test-data-generator", "hostname-generator"],
    refs: ["rfc5737"],
    samples: [
      { count: 4, seed: "demo", separator: ":" },
      { count: 4, seed: "cisco", separator: ".", uppercase: false, format: "json" },
    ],
    name: "macs",
  }),
  "port-number-generator": list({
    extra: [sel("range", ["registered", "well-known", "dynamic", "any"], "registered")],
    what: ["port numbers", "លេខច្រក"],
    gen: (run) => {
      const r = run.o.str("range", "registered");
      return r === "well-known"
        ? run.rng.int(1, 1023)
        : r === "dynamic"
          ? run.rng.int(49152, 65535)
          : r === "any"
            ? run.rng.int(1, 65535)
            : run.rng.int(1024, 49151);
    },
    related: ["hostname-generator", "url-generator", "server-inventory-generator"],
    refs: ["http"],
    samples: [
      { count: 5, seed: "demo", range: "registered" },
      { count: 5, seed: "wk", range: "well-known", format: "json" },
    ],
    name: "ports",
  }),
  "hostname-generator": fieldList("hostname", {
    what: ["hostnames", "ឈ្មោះម៉ាស៊ីន"],
    related: ["server-name-generator", "domain-name-generator", "server-inventory-generator"],
    name: "hostnames",
    refs: ["rfc2606"],
  }),
  "server-name-generator": list({
    extra: [sel("scheme", ["role-number", "planet", "location-role"], "role-number")],
    what: ["server names", "ឈ្មោះម៉ាស៊ីនមេ"],
    gen: (run) => {
      const s = run.o.str("scheme", "role-number");
      return s === "planet"
        ? run.rng.pick(["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "ceres", "pluto"]) +
            run.rng.int(1, 9)
        : s === "location-role"
          ? `${run.rng.pick(["pnh", "rep", "sgn", "sin", "bkk"])}-${run.rng.pick(["web", "db", "app", "cache"])}-${String(run.rng.int(1, 99)).padStart(2, "0")}`
          : `${run.rng.pick(["web", "api", "db", "cache", "worker", "queue"])}-${String(run.rng.int(1, 99)).padStart(2, "0")}`;
    },
    related: ["hostname-generator", "server-inventory-generator", "infrastructure-dataset-generator"],
    refs: ["rfc2606"],
    samples: [
      { count: 4, seed: "demo", scheme: "role-number" },
      { count: 4, seed: "loc", scheme: "location-role", format: "json" },
    ],
    name: "server-names",
  }),
  "domain-name-generator": fieldList("domain", {
    what: ["domain names (reserved test TLDs)", "ឈ្មោះដូមេន (TLD សាកល្បងដែលបានបម្រុង)"],
    related: ["subdomain-generator", "url-generator", "random-domain-name-generator"],
    name: "domains",
    refs: ["rfc2606"],
  }),
  "subdomain-generator": fieldList("subdomain", {
    what: ["subdomains", "ដូមេនរង"],
    related: ["domain-name-generator", "hostname-generator", "url-generator"],
    name: "subdomains",
    refs: ["rfc2606"],
  }),
  "url-generator": fieldList("url", {
    what: ["URLs on reserved test domains", "URL លើដូមេនសាកល្បងដែលបានបម្រុង"],
    related: ["uri-generator", "domain-name-generator", "random-url-generator"],
    name: "urls",
    refs: ["rfc2606"],
  }),
  "uri-generator": list({
    extra: [sel("scheme", ["https", "ftp", "mailto", "urn", "tel", "mixed"], "mixed")],
    what: ["URIs", "URI"],
    gen: () => "",
    finish: (_v, run) =>
      makeRows(run, "d:domain,s:slug,e:email,p:phone").map((r, i) => {
        const s =
          run.o.str("scheme", "mixed") === "mixed"
            ? run.rng.fork(`u${i}`).pick(["https", "ftp", "mailto", "urn", "tel"])
            : run.o.str("scheme", "mixed");
        return s === "https"
          ? `https://${r.d}/${r.s}?id=${i + 1}#top`
          : s === "ftp"
            ? `ftp://${r.d}/files/${r.s}.csv`
            : s === "mailto"
              ? `mailto:${r.e}?subject=${r.s}`
              : s === "urn"
                ? `urn:example:${r.s}`
                : `tel:${String(r.p).replaceAll(" ", "")}`;
      }),
    related: ["url-generator", "random-url-generator", "domain-name-generator"],
    refs: ["rfc2606"],
    samples: [
      { count: 4, seed: "demo", scheme: "mixed" },
      { count: 3, seed: "https", scheme: "https", format: "json" },
    ],
    name: "uris",
  }),
  "user-agent-generator": fieldList("userAgent", {
    what: ["User-Agent strings", "ខ្សែ User-Agent"],
    related: ["http-header-generator", "http-request-test-data-generator", "application-log-generator"],
    name: "user-agents",
    refs: ["http"],
  }),
  "http-request-test-data-generator": rec({
    fields: "method:httpMethod,path:httpPath,host:domain,userAgent,ip:docIp",
    what: ["HTTP requests", "សំណើ HTTP"],
    related: ["http-response-test-data-generator", "http-header-generator", "api-request-data-generator"],
    refs: ["http"],
    name: "http-requests",
    post: (rows, run) =>
      rows.map((r, i) => ({
        method: r.method,
        url: `https://${r.host}${r.path}`,
        headers: { Host: r.host, "User-Agent": r.userAgent, Accept: "application/json", "X-Forwarded-For": r.ip },
        body: r.method === "GET" || r.method === "DELETE" ? null : { id: rr(run, i, "b").int(1, 999) },
      })),
  }),
  "http-response-test-data-generator": rec({
    fields: "status:httpStatus",
    what: ["HTTP responses", "ការឆ្លើយតប HTTP"],
    related: ["http-request-test-data-generator", "api-response-data-generator", "http-status-code-generator"],
    refs: ["http"],
    name: "http-responses",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "rs");
        const code = Number(r.status);
        const reason = B.HTTP_STATUS.find((s) => s[0] === code)?.[1];
        // RFC 9110: 1xx, 204 and 304 carry no content; Date is an IMF-fixdate.
        const body = code < 200 || code === 204 || code === 304 ? null : code >= 400 ? { error: reason } : { ok: true, id: x.int(1, 999) };
        const content = body && {
          "Content-Type": "application/json",
          "Content-Length": new TextEncoder().encode(JSON.stringify(body)).length,
        };
        const location = code >= 300 && code < 400 && code !== 304 ? { Location: `https://example.test/items/${x.int(1, 999)}` } : {};
        return {
          status: code,
          reason,
          headers: { ...content, ...location, Date: new Date(run.anchor).toUTCString() },
          body,
        };
      }),
  }),
  "dns-record-test-data-generator": rec({
    fields: "name:subdomain",
    what: ["DNS records", "កំណត់ត្រា DNS"],
    related: ["domain-name-generator", "subdomain-generator", "infrastructure-dataset-generator"],
    refs: ["rfc2606"],
    name: "dns-records",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "dns");
        const type = x.pick(["A", "AAAA", "CNAME", "MX", "TXT", "NS"]);
        const dom = String(r.name).split(".").slice(-2).join(".");
        const value =
          type === "A"
            ? `192.0.2.${x.int(1, 254)}`
            : type === "AAAA"
              ? `2001:db8::${x.int(1, 9999).toString(16)}`
              : type === "CNAME"
                ? `edge.${dom}`
                : type === "MX"
                  ? `${x.pick([10, 20, 30])} mail.${dom}`
                  : type === "TXT"
                    ? `"v=spf1 include:_spf.${dom} -all"`
                    : `ns${x.int(1, 4)}.${dom}`;
        return { name: r.name, type, ttl: x.pick([60, 300, 3600, 86400]), value };
      }),
  }),
  "network-device-test-data-generator": rec({
    fields: "deviceId:seq(1),hostname,ip:privateIp,mac,port:port",
    what: ["network devices", "ឧបករណ៍បណ្តាញ"],
    related: ["server-inventory-generator", "mac-address-generator", "network-traffic-test-data-generator"],
    name: "network-devices",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "nd");
        return {
          ...r,
          type: x.pick(["router", "switch", "access-point", "firewall", "load-balancer"]),
          vendor: x.pick(["ExampleNet", "DemoSwitch", "TestWave"]),
          status: x.pick(["up", "up", "up", "down", "degraded"]),
          uptimeDays: x.int(0, 900),
        };
      }),
  }),
  "network-traffic-test-data-generator": rec({
    fields: "srcIp:privateIp,dstIp:docIp,srcPort:port",
    count: 20,
    what: ["network flow records", "កំណត់ត្រាលំហូរបណ្តាញ"],
    related: ["network-usage-data-generator", "network-device-test-data-generator", "http-request-test-data-generator"],
    name: "network-traffic",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "nt");
        return {
          time: isoDateTime(run.anchor - x.int(0, 3600) * 1000),
          ...r,
          dstPort: x.pick([80, 443, 53, 22, 8080]),
          protocol: x.pick(["TCP", "TCP", "UDP"]),
          bytes: x.int(60, 1_500_000),
          packets: x.int(1, 2000),
        };
      }),
  }),
  "server-inventory-generator": rec({
    fields: "serverId:seq(1),hostname,ip:privateIp,location:city",
    what: ["server inventories", "សារពើភ័ណ្ឌម៉ាស៊ីនមេ"],
    related: ["infrastructure-dataset-generator", "server-name-generator", "network-device-test-data-generator"],
    name: "servers",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "sv");
        return {
          ...r,
          os: x.pick(["Ubuntu 24.04", "Debian 12", "Rocky 9", "Windows Server 2022"]),
          cpuCores: x.pick([2, 4, 8, 16, 32]),
          ramGb: x.pick([4, 8, 16, 32, 64, 128]),
          diskGb: x.pick([50, 100, 250, 500, 1000]),
          role: x.pick(["web", "db", "cache", "worker", "proxy"]),
          environment: x.pick(["prod", "staging", "dev"]),
        };
      }),
  }),
  "infrastructure-dataset-generator": {
    options: [
      n("servers", 10, 1, 5000),
      n("devices", 5, 0, 5000),
      n("dnsRecords", 10, 0, 5000),
      { name: "seed", type: "text", default: "" },
    ],
    samples: [
      { servers: 3, devices: 2, dnsRecords: 4, seed: "demo" },
      { servers: 4, devices: 3, dnsRecords: 5, seed: "big" },
    ],
    related: ["server-inventory-generator", "network-device-test-data-generator", "dns-record-test-data-generator"],
    refs: ["rfc5737"],
    what: ["an infrastructure dataset", "សំណុំទិន្នន័យហេដ្ឋារចនាសម្ព័ន្ធ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      return text(
        JSON.stringify(
          {
            servers: makeRows({ ...run, count: o.int("servers", 10, 1, 5000) }, "serverId:seq(1),hostname,ip:privateIp,location:city"),
            devices: makeRows(
              { ...run, count: o.int("devices", 5, 0, 5000), rng: run.rng.fork("d") },
              "deviceId:seq(1),hostname,ip:privateIp,mac",
            ),
            dns: makeRows({ ...run, count: o.int("dnsRecords", 10, 0, 5000), rng: run.rng.fork("n") }, "name:subdomain,ip:docIp"),
          },
          null,
          2,
        ),
        "infrastructure.json",
        { seed: run.seed },
        "application/json",
      );
    },
  },
};
