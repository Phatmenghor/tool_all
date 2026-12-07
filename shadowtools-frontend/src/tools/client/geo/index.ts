/* All 20 Location & Geography Tools (100% browser-side, port of geo_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/location-geography-tools.json";
import { parseIsoDate } from "../shared/dates";
import { commaNum, formatG, pyFixed, pyRound } from "../shared/py";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const A_WGS = 6378137.0;
const F_WGS = 1 / 298.257223563;
const B_WGS = A_WGS * (1 - F_WGS);
const R_MEAN = 6371008.8;
const MAX_PTS = 200_000;
const PLUS = "23456789CFGHJMPQRVWX";

const SYMS: Record<string, string> = {
  "′": "'", "’": "'", "‘": "'", "″": '"', "”": '"', "“": '"',
  "˚": "°", "º": "°", "–": "-", "−": "-", "，": ",", "\u00a0": " ",
};

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const wrapLon = (lon: number) => mod(lon + 180, 360) - 180;

function chk(lat: number, lon: number, where = ""): [number, number] {
  if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180) || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw xErr("INVALID_COORDINATE", `${where}Latitude must be -90 to 90 and longitude -180 to 180 (got ${formatG(lat, 6)}, ${formatG(lon, 6)}).`);
  }
  return [lat, lon];
}

function dmsParts(part: string, where: string): [number, number] {
  const nums = part.match(/-?\d+(?:\.\d+)?/g) ?? [];
  if (nums.length < 1 || nums.length > 3) {
    throw xErr("INVALID_COORDINATE", `${where}'${part.trim().slice(0, 30)}' is not a coordinate.`);
  }
  const sign = (nums[0] ?? "").startsWith("-") ? -1 : 1;
  const d = Math.abs(Number(nums[0]));
  const mi = nums.length > 1 ? Number(nums[1]) : 0;
  const se = nums.length > 2 ? Number(nums[2]) : 0;
  if (mi < 0 || mi >= 60 || se < 0 || se >= 60) {
    throw xErr("INVALID_COORDINATE", `${where}minutes and seconds must be below 60 ('${part.trim().slice(0, 30)}').`);
  }
  return [sign * (d + mi / 60 + se / 3600), nums.length];
}

function translateSyms(s: string): string {
  return [...s].map((c) => SYMS[c] ?? c).join("");
}

function parseCoord(raw: string, latFirst = true, where = ""): [number, number] {
  const s = translateSyms(raw).trim().replace(/^[(\[]+|[)\]]+$/g, "");
  if (!s) throw xErr("INVALID_COORDINATE", `${where}the line is empty.`);
  const u = s.toUpperCase();
  const pm = /\b([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,7})\b/.exec(u);
  if (pm && pm[1].includes("+") && !/[°'"]/.test(s)) {
    const [la, lo] = olcDecode(pm[1]);
    return [la, lo];
  }
  const um = /^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d+(?:\.\d+)?)\s*M?E?\s*[, ]\s*(\d+(?:\.\d+)?)\s*M?N?$/.exec(u);
  if (um) {
    return utmToLl(Number(um[1]), um[2], Number(um[3]), Number(um[4]));
  }
  const uNoWords = u.replace(/\b(?:DEG|MIN|SEC)\b/g, "");
  const letters = uNoWords.match(/[NSEW]/g);
  if (letters) {
    const parts = (u[0] && "NSEW".includes(u[0]) ? u.match(/[NSEW][^NSEW]*/g) : u.match(/[^NSEW]*[NSEW]/g)) ?? [];
    const filtered = parts.filter((x) => /\d/.test(x));
    if (filtered.length !== 2) {
      throw xErr("INVALID_COORDINATE", `${where}'${raw.trim().slice(0, 40)}' needs one latitude and one longitude, like 11.5564 N, 104.9282 E.`);
    }
    const vals: Record<string, number> = {};
    for (const p_ of filtered) {
      const h = /[NSEW]/.exec(p_)![0];
      const [v] = dmsParts(p_.replace(/[NSEW]/g, " ").replace(/,/g, " "), where);
      const axis = h === "N" || h === "S" ? "lat" : "lon";
      if (axis in vals) {
        throw xErr("INVALID_COORDINATE", `${where}'${raw.trim().slice(0, 40)}' has two ${axis}itude parts.`);
      }
      vals[axis] = h === "S" || h === "W" ? -Math.abs(v) : Math.abs(v);
    }
    if (!("lat" in vals && "lon" in vals)) {
      throw xErr("INVALID_COORDINATE", `${where}'${raw.trim().slice(0, 40)}' needs both a N/S and an E/W part.`);
    }
    return chk(vals.lat, vals.lon, where);
  }
  const chunks = s.split(/[,;\t]+/).filter((c) => c.trim());
  let a: number, b: number;
  if (chunks.length === 2) {
    [a] = dmsParts(chunks[0], where);
    [b] = dmsParts(chunks[1], where);
  } else {
    const nums = s.match(/-?\d+(?:\.\d+)?/g) ?? [];
    if (nums.length === 2) {
      a = Number(nums[0]);
      b = Number(nums[1]);
    } else if (nums.length === 4 || nums.length === 6) {
      const h = nums.length / 2;
      [a] = dmsParts(nums.slice(0, h).join(" "), where);
      [b] = dmsParts(nums.slice(h).join(" "), where);
    } else {
      throw xErr("INVALID_COORDINATE", `${where}'${raw.trim().slice(0, 40)}' is not a coordinate pair I can read.`);
    }
  }
  return latFirst ? chk(a, b, where) : chk(b, a, where);
}

const fmtDd = (lat: number, lon: number, nd = 6) => `${pyFixed(lat, nd)}, ${pyFixed(lon, nd)}`;

function fmtDmsOne(v: number, pos: string, neg: string, nd = 2): string {
  const h = v >= 0 ? pos : neg;
  const av = Math.abs(v);
  let d = Math.trunc(av);
  let mi = Math.trunc((av - d) * 60);
  let se = Number(pyRound((av - d - mi / 60) * 3600, nd));
  if (se >= 60) {
    se = 0;
    mi++;
  }
  if (mi >= 60) {
    mi = 0;
    d++;
  }
  return `${d}°${String(mi).padStart(2, "0")}'${pyFixed(se, nd).padStart(nd + 3, "0")}"${h}`;
}
const fmtDms = (lat: number, lon: number, nd = 2) => `${fmtDmsOne(lat, "N", "S", nd)} ${fmtDmsOne(lon, "E", "W", nd)}`;

function fmtDdmOne(v: number, pos: string, neg: string, nd = 4): string {
  const h = v >= 0 ? pos : neg;
  const av = Math.abs(v);
  let d = Math.trunc(av);
  let mi = Number(pyRound((av - d) * 60, nd));
  if (mi >= 60) {
    mi = 0;
    d++;
  }
  return `${d}°${pyFixed(mi, nd).padStart(nd + 3, "0")}'${h}`;
}
const fmtDdm = (lat: number, lon: number, nd = 4) => `${fmtDdmOne(lat, "N", "S", nd)} ${fmtDdmOne(lon, "E", "W", nd)}`;

/* ---------------- UTM ---------------- */
const E2 = F_WGS * (2 - F_WGS);
const EP2 = E2 / (1 - E2);
const K0 = 0.9996;
const BANDS = "CDEFGHJKLMNPQRSTUVWX";

function utmZone(lat: number, lon: number): number {
  let z = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
  if (lat >= 72 && lat < 84) {
    for (const [lim, zz] of [[9, 31], [21, 33], [33, 35], [42, 37]] as const) {
      if (lon < lim) return zz;
    }
  }
  return Math.min(z, 60);
}

function meridional(phi: number): number {
  const e2 = E2, e4 = e2 * e2, e6 = e4 * e2;
  return (
    A_WGS *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
      ((35 * e6) / 3072) * Math.sin(6 * phi))
  );
}

function llToUtm(lat: number, lon: number): [number, string, number, number] {
  if (lat < -80 || lat > 84) {
    throw xErr("OUTSIDE_UTM", "UTM covers latitudes from 80°S to 84°N. Use another format near the poles.");
  }
  const z = utmZone(lat, lon);
  const lon0 = (z - 1) * 6 - 180 + 3;
  const phi = rad(lat);
  const dl = rad(lon - lon0);
  const N = A_WGS / Math.sqrt(1 - E2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = EP2 * Math.cos(phi) ** 2;
  const A = dl * Math.cos(phi);
  const M = meridional(phi);
  const x = K0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * A ** 5) / 120) + 500000;
  let y = K0 * (M + N * Math.tan(phi) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * A ** 6) / 720));
  if (lat < 0) y += 10000000;
  return [z, BANDS[Math.min(Math.floor((lat + 80) / 8), 19)], x, y];
}

function utmToLl(zone: number, band: string, e: number, n: number): [number, number] {
  if (zone < 1 || zone > 60 || !BANDS.includes(band)) {
    throw xErr("INVALID_UTM", "The UTM zone must be 1 to 60 and the band a letter from C to X (not I or O).");
  }
  const south = band < "N";
  const x = e - 500000;
  const y = n - (south ? 10000000 : 0);
  const M = y / K0;
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const mu = M / (A_WGS * (1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256));
  const p1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const N1 = A_WGS / Math.sqrt(1 - E2 * Math.sin(p1) ** 2);
  const T1 = Math.tan(p1) ** 2;
  const C1 = EP2 * Math.cos(p1) ** 2;
  const R1 = (A_WGS * (1 - E2)) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5;
  const D = x / (N1 * K0);
  const lat =
    p1 -
    ((N1 * Math.tan(p1)) / R1) *
      ((D * D) / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4) / 24 + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6) / 720);
  const lon =
    (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5) / 120) / Math.cos(p1);
  return chk(deg(lat), wrapLon((zone - 1) * 6 - 180 + 3 + deg(lon)), "UTM: ");
}

/* ---------------- Open Location Code ---------------- */
const PAIR_PREC = 8000;
const GRID_ROWS = 5;
const GRID_COLS = 4;
const LAT_PREC = PAIR_PREC * GRID_ROWS ** 5;
const LNG_PREC = PAIR_PREC * GRID_COLS ** 5;

function olcEncode(lat: number, lon: number, length = 10): string {
  if (length < 2 || length > 15 || (length < 10 && length % 2)) {
    throw xErr("INVALID_LENGTH", "A Plus Code length must be 2, 4, 6, 8, 10 or 11 to 15 digits.");
  }
  lat = Math.min(Math.max(lat, -90.0), 90.0);
  lon = wrapLon(lon);
  if (lat >= 90) {
    if (length <= 10) lat -= 2.5 / 20 ** (Math.floor(Math.min(length, 10) / 2) - 2);
    lat = Math.min(lat, 90 - 1e-9);
  }
  let latV = Math.floor(Number(((lat + 90) * LAT_PREC).toFixed(6)));
  let lngV = Math.floor(Number(((lon + 180) * LNG_PREC).toFixed(6)));
  let code = "";
  if (length > 10) {
    for (let i = 0; i < 5; i++) {
      code = PLUS[(latV % GRID_ROWS) * GRID_COLS + (lngV % GRID_COLS)] + code;
      latV = Math.floor(latV / GRID_ROWS);
      lngV = Math.floor(lngV / GRID_COLS);
    }
  } else {
    latV = Math.floor(latV / GRID_ROWS ** 5);
    lngV = Math.floor(lngV / GRID_COLS ** 5);
  }
  let pairs = "";
  for (let i = 0; i < 5; i++) {
    pairs = PLUS[latV % 20] + PLUS[lngV % 20] + pairs;
    latV = Math.floor(latV / 20);
    lngV = Math.floor(lngV / 20);
  }
  const full = pairs + code;
  if (length < 8) return full.slice(0, length) + "0".repeat(8 - length) + "+";
  return full.slice(0, 8) + "+" + full.slice(8, length);
}

function olcDecode(code: string): [number, number, number, number] {
  const c = code.trim().toUpperCase();
  const plusIdx = c.indexOf("+");
  if (!c.includes("+") || c.split("+").length !== 2 || ![2, 4, 6, 8].includes(plusIdx)) {
    throw xErr("INVALID_PLUS_CODE", "A full Plus Code looks like 8FVC9G8F+6X (8 characters, a +, then 2 or more).");
  }
  const body = c.replace("+", "").replace(/0+$/, "");
  if (plusIdx < 8 && !c.endsWith("+")) {
    throw xErr("INVALID_PLUS_CODE", "Short Plus Codes need a reference place, which this offline tool does not have. Use the full code.");
  }
  if ([...body].some((ch) => !PLUS.includes(ch)) || body.length < 2 || (body.length % 2 === 1 && body.length < 10)) {
    throw xErr("INVALID_PLUS_CODE", "The Plus Code has characters outside 23456789CFGHJMPQRVWX or a bad length.");
  }
  const pairCount = Math.floor(Math.min(body.length, 10) / 2);
  let sl = 20.0 / 20 ** pairCount;
  let sn = sl;
  let lat = -90.0;
  let lng = -180.0;
  for (let k = 0; k < pairCount; k++) {
    const cell = 20.0 / 20 ** k;
    lat += PLUS.indexOf(body[2 * k]) * cell;
    lng += PLUS.indexOf(body[2 * k + 1]) * cell;
  }
  if (body.length > 10) {
    sl = 0.000125;
    sn = 0.000125;
    for (const ch of body.slice(10)) {
      const idx = PLUS.indexOf(ch);
      sl /= GRID_ROWS;
      sn /= GRID_COLS;
      lat += Math.floor(idx / GRID_COLS) * sl;
      lng += (idx % GRID_COLS) * sn;
    }
  }
  return [lat + sl / 2, lng + sn / 2, sl, sn];
}

/* ---------------- Geodesy ---------------- */
function haversineM(lat1: number, lon1: number, lat2: number, lon2: number, r = R_MEAN): number {
  const p1 = rad(lat1), p2 = rad(lat2);
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1.0, Math.sqrt(a)));
}

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = rad(lat1), p2 = rad(lat2), dl = rad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return mod(deg(Math.atan2(y, x)), 360);
}

function vincentyInverse(lat1: number, lon1: number, lat2: number, lon2: number): [number, number, number] | null {
  if (lat1 === lat2 && lon1 === lon2) return [0, 0, 0];
  const U1 = Math.atan((1 - F_WGS) * Math.tan(rad(lat1)));
  const U2 = Math.atan((1 - F_WGS) * Math.tan(rad(lat2)));
  const L = rad(lon2 - lon1);
  let lam = L;
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let ss = 0, cs = 0, sig = 0, sa = 0, c2a = 0, c2sm = 0;
  let converged = false;
  for (let i = 0; i < 200; i++) {
    const sl = Math.sin(lam), cl = Math.cos(lam);
    ss = Math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl);
    if (ss === 0) return [0, 0, 0];
    cs = sU1 * sU2 + cU1 * cU2 * cl;
    sig = Math.atan2(ss, cs);
    sa = (cU1 * cU2 * sl) / ss;
    c2a = 1 - sa * sa;
    c2sm = c2a ? cs - (2 * sU1 * sU2) / c2a : 0;
    const C = (F_WGS / 16) * c2a * (4 + F_WGS * (4 - 3 * c2a));
    const lp = lam;
    lam = L + (1 - C) * F_WGS * sa * (sig + C * ss * (c2sm + C * cs * (-1 + 2 * c2sm * c2sm)));
    if (Math.abs(lam - lp) < 1e-12) {
      converged = true;
      break;
    }
  }
  if (!converged) return null;
  const u2 = (c2a * (A_WGS ** 2 - B_WGS ** 2)) / B_WGS ** 2;
  const A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
  const B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const ds = B * ss * (c2sm + (B / 4) * (cs * (-1 + 2 * c2sm ** 2) - (B / 6) * c2sm * (-3 + 4 * ss ** 2) * (-3 + 4 * c2sm ** 2)));
  const s = B_WGS * A * (sig - ds);
  const a1 = mod(deg(Math.atan2(cU2 * Math.sin(lam), cU1 * sU2 - sU1 * cU2 * Math.cos(lam))), 360);
  const a2 = mod(deg(Math.atan2(cU1 * Math.sin(lam), -sU1 * cU2 + cU1 * sU2 * Math.cos(lam))), 360);
  return [s, a1, a2];
}

function vincentyDirect(lat: number, lon: number, brg: number, dist: number): [number, number, number] {
  const a1 = rad(brg);
  const U1 = Math.atan((1 - F_WGS) * Math.tan(rad(lat)));
  const s1 = Math.atan2(Math.tan(U1), Math.cos(a1));
  const sa = Math.cos(U1) * Math.sin(a1);
  const c2a = 1 - sa * sa;
  const u2 = (c2a * (A_WGS ** 2 - B_WGS ** 2)) / B_WGS ** 2;
  const A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
  const B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  let sig = dist / (B_WGS * A);
  let c2sm = 0;
  for (let i = 0; i < 200; i++) {
    c2sm = Math.cos(2 * s1 + sig);
    const ds = B * Math.sin(sig) * (c2sm + (B / 4) * (Math.cos(sig) * (-1 + 2 * c2sm ** 2) - (B / 6) * c2sm * (-3 + 4 * Math.sin(sig) ** 2) * (-3 + 4 * c2sm ** 2)));
    const sp = sig;
    sig = dist / (B_WGS * A) + ds;
    if (Math.abs(sig - sp) < 1e-12) break;
  }
  c2sm = Math.cos(2 * s1 + sig);
  const x = Math.sin(U1) * Math.sin(sig) - Math.cos(U1) * Math.cos(sig) * Math.cos(a1);
  const lat2 = Math.atan2(Math.sin(U1) * Math.cos(sig) + Math.cos(U1) * Math.sin(sig) * Math.cos(a1), (1 - F_WGS) * Math.hypot(sa, x));
  const lam = Math.atan2(Math.sin(sig) * Math.sin(a1), Math.cos(U1) * Math.cos(sig) - Math.sin(U1) * Math.sin(sig) * Math.cos(a1));
  const C = (F_WGS / 16) * c2a * (4 + F_WGS * (4 - 3 * c2a));
  const L = lam - (1 - C) * F_WGS * sa * (sig + C * Math.sin(sig) * (c2sm + C * Math.cos(sig) * (-1 + 2 * c2sm ** 2)));
  const a2 = mod(deg(Math.atan2(sa, -x)), 360);
  return [deg(lat2), wrapLon(lon + deg(L)), a2];
}

function distM(lat1: number, lon1: number, lat2: number, lon2: number, model = "ellipsoid"): number {
  if (model === "ellipsoid") {
    const v = vincentyInverse(lat1, lon1, lat2, lon2);
    if (v) return v[0];
  }
  return haversineM(lat1, lon1, lat2, lon2);
}

const UNITS: Record<string, number> = { km: 1000.0, mi: 1609.344, nmi: 1852.0, m: 1.0, ft: 0.3048 };
const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const compass = (b: number) => COMPASS[Math.floor(mod(b, 360) / 22.5 + 0.5) % 16];

async function getLines(p: Record<string, unknown>, files: File[], field: string): Promise<string> {
  if (files.length) {
    const buf = new Uint8Array(await files[0].arrayBuffer());
    try {
      const s = new TextDecoder("utf-8", { fatal: true }).decode(buf);
      return s.replace(/^\ufeff/, "");
    } catch {
      throw xErr("INVALID_FILE", "The file must be UTF-8 text.");
    }
  }
  return String(p[field] ?? "");
}

function parsePoints(raw: string, latFirst = true, cap = 5000, minimum = 1): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const lines = linesOf(raw, cap + 1);
  for (let i = 0; i < lines.length; i++) {
    if (i + 1 > cap) throw xErr("TOO_MANY_POINTS", `The limit is ${commaNum(cap)} points.`);
    pts.push(parseCoord(lines[i], latFirst, `Line ${i + 1}: `));
  }
  if (pts.length < minimum) {
    throw xErr("TOO_FEW_POINTS", `Please give at least ${minimum} coordinate${minimum > 1 ? "s" : ""}, one per line.`);
  }
  return pts;
}

/* ---------------- GeoJSON / KML / GPX ---------------- */
interface GeoFeat {
  name: string;
  type: "Point" | "LineString" | "Polygon";
  coords: any;
  props: Record<string, any>;
}

function geomFromGeojson(g: any, where = "geometry"): Array<[GeoFeat["type"], any]> {
  const t = g && typeof g === "object" ? g.type : undefined;
  const c = g && typeof g === "object" ? g.coordinates : undefined;
  if (t === "Point" || t === "LineString" || t === "Polygon") return [[t, c]];
  if (t === "MultiPoint" || t === "MultiLineString" || t === "MultiPolygon") {
    return (c ?? []).map((x: any) => [t.slice(5) as GeoFeat["type"], x]);
  }
  if (t === "GeometryCollection") {
    return (g.geometries ?? []).flatMap((sub: any) => geomFromGeojson(sub, where));
  }
  throw xErr("INVALID_GEOJSON", `The ${where} type '${String(t).slice(0, 20)}' is not a GeoJSON geometry.`);
}

function parseGeojson(txt: string): GeoFeat[] {
  let obj: any;
  try {
    obj = JSON.parse(txt);
  } catch {
    throw xErr("INVALID_JSON", "The text is not valid JSON.");
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw xErr("INVALID_GEOJSON", "GeoJSON must be a JSON object with a type.");
  }
  const items =
    obj.type === "FeatureCollection"
      ? obj.features ?? []
      : obj.type === "Feature"
        ? [obj]
        : [{ type: "Feature", geometry: obj, properties: {} }];
  const feats: GeoFeat[] = [];
  items.forEach((ft: any, idx: number) => {
    const i = idx + 1;
    if (!ft || typeof ft !== "object" || ft.type !== "Feature") {
      throw xErr("INVALID_GEOJSON", `Feature ${i} is not a GeoJSON Feature.`);
    }
    const props = ft.properties ?? {};
    if (ft.geometry) {
      for (const [gt, co] of geomFromGeojson(ft.geometry, `feature ${i} geometry`)) {
        feats.push({ name: String(props.name ?? `Feature ${i}`), type: gt, coords: co, props });
      }
    }
  });
  return feats;
}

const lname = (el: Element) => el.localName.toLowerCase();
const ftext = (el: Element, tag: string) => {
  for (const c of Array.from(el.children)) {
    if (lname(c) === tag) return (c.textContent ?? "").trim();
  }
  return "";
};

function parseXmlGeo(txt: string): ["gpx" | "kml", GeoFeat[]] {
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(txt)) {
    throw xErr("INVALID_XML", "The XML could not be read safely (it may be damaged, or it uses forbidden DTD or entity tricks).");
  }
  const doc = new DOMParser().parseFromString(txt, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw xErr("INVALID_XML", "The XML could not be read safely (it may be damaged, or it uses forbidden DTD or entity tricks).");
  }
  const root = doc.documentElement;
  const kind = lname(root);
  const feats: GeoFeat[] = [];
  if (kind === "gpx") {
    for (const w of Array.from(root.children)) {
      const n = lname(w);
      if (n === "wpt") {
        const ele = ftext(w, "ele");
        const c = [Number(w.getAttribute("lon")), Number(w.getAttribute("lat")), ...(ele ? [Number(ele)] : [])];
        feats.push({ name: ftext(w, "name") || "Waypoint", type: "Point", coords: c, props: { time: ftext(w, "time") } });
      } else if (n === "trk" || n === "rte") {
        const segs = n === "trk" ? Array.from(w.children).filter((s) => lname(s) === "trkseg") : [w];
        for (const seg of segs) {
          const pts: number[][] = [];
          const times: string[] = [];
          for (const q of Array.from(seg.children)) {
            if (lname(q) === "trkpt" || lname(q) === "rtept") {
              const ele = ftext(q, "ele");
              const c = [Number(q.getAttribute("lon")), Number(q.getAttribute("lat")), ...(ele ? [Number(ele)] : [])];
              pts.push(c);
              times.push(ftext(q, "time"));
            }
          }
          if (pts.length) {
            feats.push({ name: ftext(w, "name") || (n === "trk" ? "Track" : "Route"), type: "LineString", coords: pts, props: { times } });
          }
        }
      }
    }
    return ["gpx", feats];
  }
  if (kind === "kml") {
    const parseCoords = (txt_: string) =>
      txt_
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((tok) => tok.split(",").map(Number))
        .filter((v) => v.length >= 2)
        .map((v) => v.slice(0, 3));
    for (const pm of Array.from(root.getElementsByTagName("*"))) {
      if (lname(pm) !== "placemark") continue;
      const nm = ftext(pm, "name") || "Placemark";
      for (const g of Array.from(pm.getElementsByTagName("*"))) {
        const gn = lname(g);
        if (gn === "point") {
          const cs = Array.from(g.getElementsByTagName("*")).filter((c) => lname(c) === "coordinates").map((c) => parseCoords(c.textContent ?? ""));
          if (cs[0]?.length) feats.push({ name: nm, type: "Point", coords: cs[0][0], props: {} });
        } else if (gn === "linestring") {
          const cs = Array.from(g.getElementsByTagName("*")).filter((c) => lname(c) === "coordinates").map((c) => parseCoords(c.textContent ?? ""));
          if (cs[0]?.length) feats.push({ name: nm, type: "LineString", coords: cs[0], props: {} });
        } else if (gn === "polygon") {
          const rings = Array.from(g.getElementsByTagName("*")).filter((c) => lname(c) === "coordinates").map((c) => parseCoords(c.textContent ?? ""));
          if (rings.length) feats.push({ name: nm, type: "Polygon", coords: rings, props: {} });
        }
      }
    }
    return ["kml", feats];
  }
  throw xErr("UNKNOWN_FORMAT", "The XML is not GPX or KML.");
}

function readGeo(txt: string): ["geojson" | "gpx" | "kml", GeoFeat[]] {
  const s = txt.replace(/^[\ufeff \n\r\t]+/, "");
  if (!s) throw xErr("EMPTY_INPUT", "Please upload a file or paste GPX, KML or GeoJSON text.");
  if (s[0] === "{") return ["geojson", parseGeojson(s)];
  if (s[0] === "<") return parseXmlGeo(s);
  throw xErr("UNKNOWN_FORMAT", "The text does not look like GPX, KML or GeoJSON.");
}

function countPts(feats: GeoFeat[]): number {
  let n = 0;
  for (const f of feats) {
    n += f.type === "Point" ? 1 : f.type === "LineString" ? f.coords.length : f.coords.reduce((s: number, r: any[]) => s + r.length, 0);
  }
  if (n > MAX_PTS) throw xErr("TOO_MANY_POINTS", `The file has ${commaNum(n)} points. The limit is ${commaNum(MAX_PTS)}.`);
  return n;
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ---------------- Sun & Countries ---------------- */
function sunCalc(lat: number, lon: number, utcMs: number): [number, number] {
  const jd = utcMs / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = rad(M);
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const trueL = L0 + C;
  const om = 125.04 - 1934.136 * T;
  const app = trueL - 0.00569 - 0.00478 * Math.sin(rad(om));
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(om));
  const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(app))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const L0r = rad(L0);
  const eqt = 4 * deg(y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) - 0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
  return [decl, eqt];
}

function solarPos(lat: number, lon: number, utcMs: number): [number, number, number, number] {
  const [decl, eqt] = sunCalc(lat, lon, utcMs);
  const d = new Date(utcMs);
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const tst = mod(minutes + eqt + 4 * lon, 1440);
  let ha = tst / 4 - 180;
  if (ha < -180) ha += 360;
  const la = rad(lat), de = rad(decl), hr = rad(ha);
  const cz = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(hr);
  const zen = deg(Math.acos(Math.max(-1, Math.min(1, cz))));
  const az = mod(deg(Math.atan2(Math.sin(hr), Math.cos(hr) * Math.sin(la) - Math.tan(de) * Math.cos(la))) + 180, 360);
  let el = 90 - zen;
  if (el > -0.575) {
    el += 1.02 / Math.tan(rad(el + 10.3 / (el + 5.11))) / 60;
  }
  return [el, az, decl, eqt];
}

const GH = "0123456789bcdefghjkmnpqrstuvwxyz";
function ghEncode(lat: number, lon: number, n: number): string {
  const la = [-90.0, 90.0], lo = [-180.0, 180.0], bits = [16, 8, 4, 2, 1];
  let bit = 0, ch = 0, even = true, out = "";
  while (out.length < n) {
    const rng = even ? lo : la;
    const v = even ? lon : lat;
    const mid = (rng[0] + rng[1]) / 2;
    if (v >= mid) {
      ch |= bits[bit];
      rng[0] = mid;
    } else {
      rng[1] = mid;
    }
    even = !even;
    bit++;
    if (bit === 5) {
      out += GH[ch];
      bit = 0;
      ch = 0;
    }
  }
  return out;
}

function ghDecode(h: string): [[number, number], [number, number]] {
  const la: [number, number] = [-90.0, 90.0], lo: [number, number] = [-180.0, 180.0];
  let even = true;
  for (const c of h) {
    const i = GH.indexOf(c);
    if (i < 0) throw xErr("INVALID_GEOHASH", `'${c}' is not a geohash character. Allowed: 0-9 and b-z without a, i, l, o.`);
    for (const b of [16, 8, 4, 2, 1]) {
      const rng = even ? lo : la;
      const mid = (rng[0] + rng[1]) / 2;
      if (i & b) rng[0] = mid;
      else rng[1] = mid;
      even = !even;
    }
  }
  return [la, lo];
}

const CTRY_ROWS = `KH|Cambodia|Phnom Penh|+07:00|855|KHR
TH|Thailand|Bangkok|+07:00|66|THB
VN|Vietnam|Hanoi|+07:00|84|VND
LA|Laos|Vientiane|+07:00|856|LAK
MM|Myanmar|Naypyidaw|+06:30|95|MMK
MY|Malaysia|Kuala Lumpur|+08:00|60|MYR
SG|Singapore|Singapore|+08:00|65|SGD
ID|Indonesia|Jakarta|+07:00 (also +08:00, +09:00)|62|IDR
PH|Philippines|Manila|+08:00|63|PHP
BN|Brunei|Bandar Seri Begawan|+08:00|673|BND
TL|Timor-Leste|Dili|+09:00|670|USD
CN|China|Beijing|+08:00|86|CNY
JP|Japan|Tokyo|+09:00|81|JPY
KR|South Korea|Seoul|+09:00|82|KRW
KP|North Korea|Pyongyang|+09:00|850|KPW
MN|Mongolia|Ulaanbaatar|+08:00|976|MNT
IN|India|New Delhi|+05:30|91|INR
PK|Pakistan|Islamabad|+05:00|92|PKR
BD|Bangladesh|Dhaka|+06:00|880|BDT
LK|Sri Lanka|Sri Jayawardenepura Kotte|+05:30|94|LKR
NP|Nepal|Kathmandu|+05:45|977|NPR
BT|Bhutan|Thimphu|+06:00|975|BTN
MV|Maldives|Male|+05:00|960|MVR
AF|Afghanistan|Kabul|+04:30|93|AFN
IR|Iran|Tehran|+03:30|98|IRR
IQ|Iraq|Baghdad|+03:00|964|IQD
SA|Saudi Arabia|Riyadh|+03:00|966|SAR
AE|United Arab Emirates|Abu Dhabi|+04:00|971|AED
QA|Qatar|Doha|+03:00|974|QAR
IL|Israel|Jerusalem|+02:00 (+03:00 summer)|972|ILS
TR|Turkey|Ankara|+03:00|90|TRY
RU|Russia|Moscow|+03:00 (11 zones, +02:00 to +12:00)|7|RUB
KZ|Kazakhstan|Astana|+05:00|7|KZT
GB|United Kingdom|London|+00:00 (+01:00 summer)|44|GBP
IE|Ireland|Dublin|+00:00 (+01:00 summer)|353|EUR
FR|France|Paris|+01:00 (+02:00 summer)|33|EUR
DE|Germany|Berlin|+01:00 (+02:00 summer)|49|EUR
IT|Italy|Rome|+01:00 (+02:00 summer)|39|EUR
ES|Spain|Madrid|+01:00 (+02:00 summer)|34|EUR
PT|Portugal|Lisbon|+00:00 (+01:00 summer)|351|EUR
NL|Netherlands|Amsterdam|+01:00 (+02:00 summer)|31|EUR
BE|Belgium|Brussels|+01:00 (+02:00 summer)|32|EUR
CH|Switzerland|Bern|+01:00 (+02:00 summer)|41|CHF
AT|Austria|Vienna|+01:00 (+02:00 summer)|43|EUR
SE|Sweden|Stockholm|+01:00 (+02:00 summer)|46|SEK
NO|Norway|Oslo|+01:00 (+02:00 summer)|47|NOK
DK|Denmark|Copenhagen|+01:00 (+02:00 summer)|45|DKK
FI|Finland|Helsinki|+02:00 (+03:00 summer)|358|EUR
PL|Poland|Warsaw|+01:00 (+02:00 summer)|48|PLN
GR|Greece|Athens|+02:00 (+03:00 summer)|30|EUR
UA|Ukraine|Kyiv|+02:00 (+03:00 summer)|380|UAH
EG|Egypt|Cairo|+02:00|20|EGP
ZA|South Africa|Pretoria|+02:00|27|ZAR
NG|Nigeria|Abuja|+01:00|234|NGN
KE|Kenya|Nairobi|+03:00|254|KES
ET|Ethiopia|Addis Ababa|+03:00|251|ETB
MA|Morocco|Rabat|+01:00|212|MAD
GH|Ghana|Accra|+00:00|233|GHS
US|United States|Washington, D.C.|-05:00 (6 main zones, -04:00 to -10:00)|1|USD
CA|Canada|Ottawa|-05:00 (6 zones, -03:30 to -08:00)|1|CAD
MX|Mexico|Mexico City|-06:00|52|MXN
BR|Brazil|Brasilia|-03:00 (4 zones)|55|BRL
AR|Argentina|Buenos Aires|-03:00|54|ARS
CL|Chile|Santiago|-04:00 (-03:00 summer)|56|CLP
CO|Colombia|Bogota|-05:00|57|COP
PE|Peru|Lima|-05:00|51|PEN
CU|Cuba|Havana|-05:00 (-04:00 summer)|53|CUP
AU|Australia|Canberra|+10:00 (3 main zones, +08:00 to +10:30)|61|AUD
NZ|New Zealand|Wellington|+12:00 (+13:00 summer)|64|NZD
FJ|Fiji|Suva|+12:00|679|FJD`
  .split("\n")
  .map((ln) => {
    const [code, country, capital, utcOffset, callingCode, currency] = ln.split("|");
    return { code, country, capital, utcOffset, callingCode, currency };
  });

function dpSimplify(pts: number[][], tol: number, toXy: (q: number[]) => [number, number]): number[][] {
  if (pts.length < 3) return pts;
  const xy = pts.map(toXy);
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = true;
  keep[pts.length - 1] = true;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [x1, y1] = xy[a], [x2, y2] = xy[b];
    const dx = x2 - x1, dy = y2 - y1;
    const L = Math.hypot(dx, dy);
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const [x0, y0] = xy[i];
      const d = L === 0 ? Math.hypot(x0 - x1, y0 - y1) : Math.abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / L;
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (best > tol) {
      keep[bi] = true;
      stack.push([a, bi], [bi, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

function csvRow(cells: Array<string | number>): string {
  return cells
    .map((c) => {
      const s = String(c);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    })
    .join(",");
}

export const GEO_ENGINES = xkitEngine(catalog, {
  "coordinate-format-converter": (p) => {
    const [lat, lon] = parseCoord(String(p.coordinate ?? ""), p.order === "lat-lon");
    const nd = Math.floor(Number(p.decimals));
    const d: Record<string, unknown> = {
      answer: fmtDd(lat, lon, nd),
      decimalDegrees: fmtDd(lat, lon, nd),
      latitude: pyFixed(lat, nd),
      longitude: pyFixed(lon, nd),
      dms: fmtDms(lat, lon),
      ddm: fmtDdm(lat, lon),
    };
    if (lat >= -80 && lat <= 84) {
      const [z, b, e, n] = llToUtm(lat, lon);
      d.utm = `${z}${b} ${pyFixed(e, 0)}mE ${pyFixed(n, 0)}mN`;
      d.utmEasting = pyFixed(e, 2);
      d.utmNorthing = pyFixed(n, 2);
      d.utmZone = `${z}${b}`;
    } else {
      d.utm = "not available (UTM covers 80°S to 84°N)";
    }
    const code = olcEncode(lat, lon, Math.floor(Number(p.plus_length)));
    const [clat, , sl, sn] = olcDecode(code);
    d.plusCode = code;
    d.plusCodeCell = `about ${pyFixed(sl * 111320, 1)} m by ${pyFixed(sn * 111320 * Math.cos(rad(clat)), 1)} m`;
    d.googleMapsLink = `https://www.google.com/maps?q=${pyFixed(lat, 6)},${pyFixed(lon, 6)}`;
    return d;
  },

  "geodesic-distance-bearing-calculator": (p) => {
    const a = parseCoord(String(p.a ?? ""), true, "Point A: ");
    const b = parseCoord(String(p.b ?? ""), true, "Point B: ");
    const h = haversineM(a[0], a[1], b[0], b[1]);
    const v = vincentyInverse(a[0], a[1], b[0], b[1]);
    const best = v ? v[0] : h;
    const ib = v ? v[1] : bearingDeg(a[0], a[1], b[0], b[1]);
    const fb = v ? v[2] : mod(bearingDeg(b[0], b[1], a[0], a[1]) + 180, 360);
    return {
      answer: `${commaNum(best / 1000, 3)} km, heading ${pyFixed(ib, 1)}° (${compass(ib)})`,
      distanceKm: pyFixed(best / 1000, 3),
      distanceMiles: pyFixed(best / 1609.344, 3),
      distanceNauticalMiles: pyFixed(best / 1852, 3),
      haversineKm: pyFixed(h / 1000, 3),
      vincentyKm: v ? pyFixed(v[0] / 1000, 3) : "did not converge (nearly opposite points): the Haversine value is used",
      initialBearing: `${pyFixed(ib, 2)}° ${compass(ib)}`,
      finalBearing: `${pyFixed(fb, 2)}°`,
      reverseInitialBearing: `${pyFixed(mod(fb + 180, 360), 2)}°`,
      differenceHaversineVsVincentyM: pyFixed(Math.abs(h - best), 1),
    };
  },

  "gps-polygon-area-perimeter-calculator": (p) => {
    let pts = parsePoints(String(p.points ?? ""), p.order === "lat-lon", 5000, 3);
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
      pts = pts.slice(0, -1);
    }
    if (pts.length < 3) throw xErr("TOO_FEW_POINTS", "A plot needs at least 3 different corner points.");
    const r = 6371007.2;
    let s = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [la1, lo1] = pts[i], [la2, lo2] = pts[(i + 1) % n];
      const dl = mod(rad(lo2 - lo1) + Math.PI, 2 * Math.PI) - Math.PI;
      s += dl * (2 + Math.sin(rad(la1)) + Math.sin(rad(la2)));
    }
    const a = (Math.abs(s) * r * r) / 2;
    let per = 0;
    for (let i = 0; i < n; i++) per += distM(pts[i][0], pts[i][1], pts[(i + 1) % n][0], pts[(i + 1) % n][1]);
    const o = (a_: [number, number], b_: [number, number], c_: [number, number]) =>
      (b_[1] - a_[1]) * (c_[0] - b_[0]) - (b_[0] - a_[0]) * (c_[1] - b_[1]);
    const segX = (p1: [number, number], p2: [number, number], p3: [number, number], p4: [number, number]) =>
      o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
    let crossed = false;
    if (n <= 400) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue;
          if (segX(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) crossed = true;
        }
      }
    }
    const d: Record<string, unknown> = {
      answer: `${commaNum(a, 1)} m² (${commaNum(a / 10000, 3)} ha), perimeter ${commaNum(per, 1)} m`,
      corners: n,
      areaSquareMetres: pyFixed(a, 2),
      areaHectares: pyFixed(a / 10000, 4),
      areaSquareKilometres: pyFixed(a / 1e6, 6),
      areaAcres: pyFixed(a / 4046.8564224, 4),
      areaSquareFeet: pyFixed(a / 0.09290304, 1),
      perimeterMetres: pyFixed(per, 2),
      perimeterKilometres: pyFixed(per / 1000, 4),
      method: "area on a sphere of radius 6,371 km (within about 0.5% of the ellipsoid); edges measured on the WGS 84 ellipsoid",
    };
    if (crossed) d.warning = "Two edges cross each other, so the area may not be what you expect. Check the order of the points.";
    return d;
  },

  "geographic-midpoint-bounding-box": (p) => {
    const pts = parsePoints(String(p.points ?? ""), p.order === "lat-lon", 5000, 1);
    let x = 0, y = 0, z = 0;
    for (const [la, lo] of pts) {
      const pa = rad(la), pl = rad(lo);
      x += Math.cos(pa) * Math.cos(pl);
      y += Math.cos(pa) * Math.sin(pl);
      z += Math.sin(pa);
    }
    const n = pts.length;
    x /= n; y /= n; z /= n;
    const clat = deg(Math.atan2(z, Math.hypot(x, y)));
    const clon = Math.abs(x) + Math.abs(y) > 1e-12 ? deg(Math.atan2(y, x)) : 0;
    const lats = pts.map((q) => q[0]);
    const lons = [...pts.map((q) => q[1])].sort((a, b) => a - b);
    const gaps = lons.map((_, i) => mod(lons[(i + 1) % n] - lons[i], 360));
    let gi = 0;
    for (let i = 1; i < n; i++) if (gaps[i] > gaps[gi]) gi = i;
    const west = n > 1 ? lons[(gi + 1) % n] : lons[0];
    const east = n > 1 ? lons[gi] : lons[0];
    const cross = n > 1 && west > east;
    const width = n > 1 ? mod(east - west, 360) : 0;
    const cenLon = wrapLon(west + width / 2);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    return {
      answer: `Centre ${pyFixed(clat, 6)}, ${pyFixed(clon, 6)}`,
      points: n,
      geographicMidpoint: fmtDd(clat, clon),
      simpleAverage: fmtDd(lats.reduce((a, b) => a + b, 0) / n, pts.reduce((a, q) => a + q[1], 0) / n),
      boxCentre: fmtDd((minLat + maxLat) / 2, cenLon),
      south: pyFixed(minLat, 6),
      north: pyFixed(maxLat, 6),
      west: pyFixed(west, 6),
      east: pyFixed(east, 6),
      crossesAntimeridian: cross ? "yes" : "no",
      boxWidthDegrees: pyFixed(width, 4),
      boxHeightDegrees: pyFixed(maxLat - minLat, 4),
      diagonalKm: pyFixed(distM(minLat, west, maxLat, east) / 1000, 2),
      bbox: `${pyFixed(west, 6)},${pyFixed(minLat, 6)},${pyFixed(east, 6)},${pyFixed(maxLat, 6)}`,
      farthestFromMidpointKm: pyFixed(Math.max(...pts.map((q) => haversineM(clat, clon, q[0], q[1]))) / 1000, 2),
    };
  },

  "destination-point-bearing-calculator": (p) => {
    const [lat, lon] = parseCoord(String(p.start ?? ""), true, "Start: ");
    const dist = Number(p.distance) * UNITS[String(p.unit)];
    if (dist > 20037508) throw xErr("TOO_FAR", "The distance is more than half way around the Earth. Use a smaller distance.");
    let la: number, lo: number, fb: number;
    if (p.model === "ellipsoid") {
      [la, lo, fb] = vincentyDirect(lat, lon, Number(p.bearing), dist);
    } else {
      const d = dist / R_MEAN, b = rad(Number(p.bearing)), p1 = rad(lat), l1 = rad(lon);
      const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
      const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
      la = deg(p2);
      lo = wrapLon(deg(l2));
      fb = mod(bearingDeg(la, lo, lat, lon) + 180, 360);
    }
    return {
      answer: fmtDd(la, lo),
      destination: fmtDd(la, lo),
      latitude: pyFixed(la, 6),
      longitude: pyFixed(lo, 6),
      dms: fmtDms(la, lo),
      finalBearing: `${pyFixed(fb, 2)}°`,
      distanceMetres: pyFixed(dist, 1),
      model: p.model,
      mapLink: `https://www.google.com/maps?q=${pyFixed(la, 6)},${pyFixed(lo, 6)}`,
    };
  },

  "gpx-kml-geojson-converter": async (p, files) => {
    const [src, feats] = readGeo(await getLines(p, files, "content"));
    if (!feats.length) throw xErr("NO_FEATURES", "No points, lines or polygons were found in the file.");
    const n = countPts(feats);
    const meta: Record<string, unknown> = { from: src, to: p.to, features: feats.length, points: n };
    if (p.to === "geojson") {
      const gj = JSON.stringify(
        {
          type: "FeatureCollection",
          features: feats.map((f) => ({ type: "Feature", properties: { name: f.name }, geometry: { type: f.type, coordinates: f.coords } })),
        },
        null,
        2,
      );
      return new TextOut(gj, "converted.geojson", "application/geo+json", meta);
    }
    const fmtNum = (v: number, i: number) => (i < 2 ? Number(v.toPrecision(8)) : Number(v.toPrecision(6)));
    const cs = (pts: number[][]) => pts.map((c) => c.map(fmtNum).join(",")).join(" ");
    if (p.to === "kml") {
      const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>'];
      for (const f of feats) {
        let g = "";
        if (f.type === "Point") g = `<Point><coordinates>${cs([f.coords])}</coordinates></Point>`;
        else if (f.type === "LineString") g = `<LineString><coordinates>${cs(f.coords)}</coordinates></LineString>`;
        else {
          g = `<Polygon>${(f.coords as number[][][]).map((r, k) => `<${k === 0 ? "outer" : "inner"}BoundaryIs><LinearRing><coordinates>${cs(r)}</coordinates></LinearRing></${k === 0 ? "outer" : "inner"}BoundaryIs>`).join("")}</Polygon>`;
        }
        out.push(`<Placemark><name>${xmlEsc(f.name)}</name>${g}</Placemark>`);
      }
      out.push("</Document></kml>");
      return new TextOut(out.join("\n") + "\n", "converted.kml", "application/vnd.google-earth.kml+xml", meta);
    }
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx version="1.1" creator="ShadowTools" xmlns="http://www.topografix.com/GPX/1/1">'];
    let dropped = 0;
    const pt = (tag: string, c: number[], name?: string) =>
      `<${tag} lat="${fmtNum(c[1], 0)}" lon="${fmtNum(c[0], 0)}">${name ? `<name>${xmlEsc(name)}</name>` : ""}${c.length > 2 ? `<ele>${c[2]}</ele>` : ""}</${tag}>`;
    for (const f of feats) {
      if (f.type === "Point") out.push(pt("wpt", f.coords, f.name));
      else if (f.type === "LineString") out.push(`<trk><name>${xmlEsc(f.name)}</name><trkseg>${(f.coords as number[][]).map((c) => pt("trkpt", c)).join("")}</trkseg></trk>`);
      else {
        dropped++;
        out.push(`<trk><name>${xmlEsc(f.name)} (outline)</name><trkseg>${(f.coords[0] as number[][]).map((c) => pt("trkpt", c)).join("")}</trkseg></trk>`);
      }
    }
    out.push("</gpx>");
    if (dropped) meta.note = `${dropped} polygon(s) were saved as track outlines because GPX has no polygons.`;
    return new TextOut(out.join("\n") + "\n", "converted.gpx", "application/gpx+xml", meta);
  },

  "gpx-track-stats-analyzer": async (p, files) => {
    const [src, feats] = readGeo(await getLines(p, files, "content"));
    if (src === "geojson") throw xErr("UNKNOWN_FORMAT", "Please give a GPX or KML track. For GeoJSON use the validator.");
    const lines = feats.filter((f) => f.type === "LineString" && f.coords.length >= 2);
    if (!lines.length) throw xErr("NO_TRACK", "No track with at least two points was found.");
    countPts(lines);
    let dist = 0, gain = 0, loss = 0, movT = 0, totT = 0;
    const eles: number[] = [], speeds: number[] = [], timesAll: number[] = [];
    const parseTime = (s: string): number | null => {
      if (!s) return null;
      const ms = Date.parse(s);
      return Number.isNaN(ms) ? null : ms;
    };
    const minEle = Number(p.min_ele);
    for (const f of lines) {
      const pts: number[][] = f.coords;
      const ts: string[] = src === "gpx" ? f.props.times ?? [] : [];
      let lastE: number | null = null;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].length > 2) {
          eles.push(pts[i][2]);
          if (lastE === null) lastE = pts[i][2];
          else if (Math.abs(pts[i][2] - lastE) >= Math.max(minEle, 1e-9) || minEle === 0) {
            const dlt = pts[i][2] - lastE;
            gain += Math.max(dlt, 0);
            loss += Math.max(-dlt, 0);
            lastE = pts[i][2];
          }
        }
        if (i === 0) continue;
        const seg = haversineM(pts[i - 1][1], pts[i - 1][0], pts[i][1], pts[i][0]);
        dist += seg;
        const t1 = ts.length === pts.length ? parseTime(ts[i - 1]) : null;
        const t2 = ts.length === pts.length ? parseTime(ts[i]) : null;
        if (t1 !== null && t2 !== null && t2 > t1) {
          const dtS = (t2 - t1) / 1000;
          totT += dtS;
          const v = seg / dtS;
          speeds.push(v);
          if (v * 3.6 >= Number(p.moving_kmh)) movT += dtS;
        }
      }
      for (const x of ts) {
        const ms = parseTime(x);
        if (ms !== null) timesAll.push(ms);
      }
    }
    const d: Record<string, unknown> = {
      answer: `${pyFixed(dist / 1000, 2)} km`,
      tracks: lines.length,
      points: lines.reduce((s, f) => s + f.coords.length, 0),
      distanceKm: pyFixed(dist / 1000, 3),
      distanceMiles: pyFixed(dist / 1609.344, 3),
    };
    if (eles.length) {
      d.elevationGainM = pyFixed(gain, 1);
      d.elevationLossM = pyFixed(loss, 1);
      d.minElevationM = pyFixed(Math.min(...eles), 1);
      d.maxElevationM = pyFixed(Math.max(...eles), 1);
    }
    if (timesAll.length && totT > 0) {
      const minT = Math.min(...timesAll), maxT = Math.max(...timesAll);
      const el = (maxT - minT) / 1000;
      const fmtDur = (sec: number) => `${Math.floor(sec / 3600)}h ${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}m ${String(Math.floor(sec % 60)).padStart(2, "0")}s`;
      const fmtIso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "+00:00");
      d.startTime = fmtIso(minT);
      d.endTime = fmtIso(maxT);
      d.durationSeconds = Math.trunc(el);
      d.duration = fmtDur(el);
      d.movingTime = fmtDur(movT);
      d.averageSpeedKmh = pyFixed((dist / totT) * 3.6, 2);
      d.movingAverageKmh = movT ? pyFixed((dist / movT) * 3.6, 2) : "0";
      d.maxSpeedKmh = pyFixed(Math.max(...speeds) * 3.6, 2);
      d.averagePaceMinPerKm = dist ? pyFixed(totT / 60 / (dist / 1000), 2) : "n/a";
      d.answer = `${pyFixed(dist / 1000, 2)} km in ${d.duration}, average ${d.averageSpeedKmh} km/h`;
    } else {
      d.note = "The track has no usable timestamps, so duration and speed are not available.";
    }
    return d;
  },

  "geojson-validator-simplifier": async (p, files) => {
    const txt = await getLines(p, files, "content");
    if (!txt.trim()) throw xErr("EMPTY_INPUT", "Please upload a file or paste GeoJSON.");
    let obj: any;
    try {
      obj = JSON.parse(txt);
    } catch (e) {
      throw xErr("INVALID_JSON", `The text is not valid JSON (${String((e as Error).message).slice(0, 60)}).`);
    }
    const validate = (root: any) => {
      const probs: string[] = [];
      const counts: Record<string, number> = {};
      let verts = 0;
      const pos = (c: any, where: string) => {
        if (!Array.isArray(c) || c.length < 2 || !c.every((v) => typeof v === "number")) {
          probs.push(`${where}: a position must be [longitude, latitude].`);
          return false;
        }
        if (c[0] < -180 || c[0] > 180 || c[1] < -90 || c[1] > 90) {
          probs.push(`${where}: (${c[0]}, ${c[1]}) is outside the valid range. GeoJSON order is longitude then latitude.`);
          return false;
        }
        return true;
      };
      const eqPos = (a: any, b: any) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
      const geom = (g: any, where: string) => {
        if (!g || typeof g !== "object" || !("type" in g)) {
          probs.push(`${where}: geometry is missing or has no type.`);
          return;
        }
        const t = g.type, c = g.coordinates;
        counts[t] = (counts[t] ?? 0) + 1;
        if (t === "GeometryCollection") {
          (g.geometries ?? []).forEach((s: any, k: number) => geom(s, `${where}/${k}`));
          return;
        }
        if (t === "Point") {
          verts++;
          pos(c, where);
        } else if (t === "MultiPoint" || t === "LineString") {
          if (!Array.isArray(c) || (t === "LineString" && c.length < 2)) {
            probs.push(`${where}: ${t} needs ${t === "LineString" ? "at least 2 " : ""}positions.`);
            return;
          }
          for (const q of c) {
            verts++;
            pos(q, where);
          }
        } else if (t === "Polygon" || t === "MultiLineString") {
          (c ?? []).forEach((r: any[], k: number) => {
            if (t === "Polygon" && (r.length < 4 || !eqPos(r[0], r[r.length - 1]))) {
              probs.push(`${where} ring ${k}: a polygon ring needs 4 or more positions and the first must equal the last.`);
            }
            for (const q of r) {
              verts++;
              pos(q, where);
            }
          });
        } else if (t === "MultiPolygon") {
          (c ?? []).forEach((poly: any[][], j: number) => {
            poly.forEach((r: any[], k: number) => {
              if (r.length < 4 || !eqPos(r[0], r[r.length - 1])) {
                probs.push(`${where} polygon ${j} ring ${k}: not a closed ring of 4 or more positions.`);
              }
              for (const q of r) {
                verts++;
                pos(q, where);
              }
            });
          });
        } else {
          probs.push(`${where}: '${String(t).slice(0, 20)}' is not a GeoJSON geometry type.`);
        }
      };
      if (!root || typeof root !== "object" || Array.isArray(root)) return { probs: ["The top level must be a JSON object."], counts, verts: 0 };
      if (root.type === "FeatureCollection") {
        if (!Array.isArray(root.features)) probs.push("A FeatureCollection needs a 'features' list.");
        else {
          root.features.forEach((f: any, i: number) => {
            if (!f || typeof f !== "object" || f.type !== "Feature") probs.push(`features/${i}: not a Feature.`);
            else {
              counts.Feature = (counts.Feature ?? 0) + 1;
              if (f.geometry != null) geom(f.geometry, `features/${i}`);
            }
          });
        }
      } else if (root.type === "Feature") {
        counts.Feature = 1;
        geom(root.geometry, "feature");
      } else {
        geom(root, "geometry");
      }
      return { probs, counts, verts };
    };

    const { probs, counts, verts } = validate(obj);
    if (verts > MAX_PTS) throw xErr("TOO_MANY_POINTS", `The file has ${commaNum(verts)} vertices. The limit is ${commaNum(MAX_PTS)}.`);
    const valid = probs.length === 0;
    const base: Record<string, unknown> = {
      valid: valid ? "yes" : "no",
      geometryCounts: Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}: ${v}`).join(", ") || "none",
      vertices: verts,
      problems: probs.length,
      ...(probs.length ? { problemList: probs.slice(0, 100).map((x) => ({ problem: x })) } : {}),
    };
    if (p.mode === "validate") return { answer: valid ? "Valid GeoJSON" : `${probs.length} problem(s) found`, ...base };
    if (!valid) throw xErr("INVALID_GEOJSON", `Fix these problems before simplifying: ${probs.slice(0, 3).join(" ")}`);
    const tol = Number(p.tolerance);
    const simp = (coords: number[][], ring: boolean) => {
      if (coords.length < (ring ? 4 : 3)) return coords;
      const lat0 = coords.reduce((s, q) => s + q[1], 0) / coords.length;
      const k = Math.cos(rad(lat0));
      let out = dpSimplify(coords, tol, (q) => [q[0] * 111320.0 * k, q[1] * 110574.0]);
      if (ring && out.length < 4) out = [coords[0], coords[Math.floor(coords.length / 3)], coords[Math.floor((2 * coords.length) / 3)], coords[coords.length - 1]];
      return out;
    };
    const walk = (g: any) => {
      if (g.type === "LineString") g.coordinates = simp(g.coordinates, false);
      else if (g.type === "MultiLineString") g.coordinates = g.coordinates.map((x: any) => simp(x, false));
      else if (g.type === "Polygon") g.coordinates = g.coordinates.map((r: any) => simp(r, true));
      else if (g.type === "MultiPolygon") g.coordinates = g.coordinates.map((poly: any) => poly.map((r: any) => simp(r, true)));
      else if (g.type === "GeometryCollection") (g.geometries ?? []).forEach(walk);
    };
    const items = obj.type === "FeatureCollection" ? obj.features : obj.type === "Feature" ? [obj] : [{ geometry: obj }];
    for (const f of items) if (f.geometry) walk(f.geometry);
    const { verts: after } = validate(obj);
    const out = JSON.stringify(obj);
    return new FileOut(new Blob([out], { type: "application/geo+json" }), "simplified.geojson", {
      ...base,
      verticesAfter: after,
      verticesRemoved: verts - after,
      reduction: verts ? `${pyFixed((1 - after / verts) * 100, 1)}%` : "0%",
      toleranceMetres: tol,
      bytes: out.length,
    });
  },

  "magnetic-sun-azimuth-solar-noon-helper": (p) => {
    const [lat, lon] = parseCoord(String(p.place ?? ""));
    const d0 = parseIsoDate(String(p.date ?? "").trim());
    const tmParts = String(p.time ?? "").trim().split(":");
    const hh = Number(tmParts[0]), mm = Number(tmParts[1]);
    if (!d0 || tmParts.length < 2 || !Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      throw xErr("INVALID_DATE", "Use a date like 2026-03-21 and a time like 15:30.");
    }
    const offMs = Number(p.utc_offset) * 3600000;
    const localMs = Date.UTC(d0.y, d0.m - 1, d0.d, hh, mm, 0);
    const utcMs = localMs - offMs;
    const [el, az, decl, eqt0] = solarPos(lat, lon, utcMs);
    let eqt = eqt0;
    let noonUtcMin = 720 - 4 * lon - eqt;
    const dayStartUtc = Date.UTC(d0.y, d0.m - 1, d0.d, 0, 0, 0);
    for (let i = 0; i < 2; i++) {
      [, eqt] = sunCalc(lat, lon, dayStartUtc + noonUtcMin * 60000);
      noonUtcMin = 720 - 4 * lon - eqt;
    }
    const fmtMin = (m: number) => {
      const dt = new Date(dayStartUtc + m * 60000 + offMs);
      return `${String(dt.getUTCHours()).padStart(2, "0")}:${String(dt.getUTCMinutes()).padStart(2, "0")}:${String(dt.getUTCSeconds()).padStart(2, "0")}`;
    };
    const la = rad(lat), de = rad(decl);
    const denom = Math.cos(la) * Math.cos(de);
    const cosH = denom ? (Math.cos(rad(90.833)) - Math.sin(la) * Math.sin(de)) / denom : 2;
    const d: Record<string, unknown> = {
      answer: el > 0 ? `Sun ${pyFixed(el, 1)}° above the horizon at azimuth ${pyFixed(az, 1)}° (${compass(az)})` : `The sun is ${pyFixed(Math.abs(el), 1)}° below the horizon`,
      solarNoonLocal: fmtMin(noonUtcMin),
      sunDeclinationDeg: pyFixed(decl, 3),
      equationOfTimeMin: pyFixed(eqt, 2),
      sunElevationDeg: pyFixed(el, 2),
      sunAzimuthTrueDeg: pyFixed(az, 2),
      compassDirection: compass(az),
    };
    if (p.declination) {
      d.sunAzimuthMagneticDeg = pyFixed(mod(az - Number(p.declination), 360), 2);
      d.note = "Magnetic azimuth = true azimuth minus the declination you entered. Look up your local declination from a recent source, as it changes slowly.";
    }
    d.shadowLengthRatio = el > 0.5 ? pyFixed(1 / Math.tan(rad(el)), 3) : "very long or none (sun at or below the horizon)";
    if (el > 0.5) d.shadowDirectionDeg = pyFixed(mod(az + 180, 360), 1);
    if (Math.abs(cosH) <= 1) {
      const h = deg(Math.acos(cosH));
      d.sunriseLocal = fmtMin(noonUtcMin - 4 * h);
      d.sunsetLocal = fmtMin(noonUtcMin + 4 * h);
      d.dayLengthHours = pyFixed((2 * h) / 15, 2);
    } else {
      d.sunriseLocal = cosH < -1 ? "none: polar day" : "none: polar night";
      d.sunsetLocal = d.sunriseLocal;
    }
    const [nel, naz] = solarPos(lat, lon, dayStartUtc + noonUtcMin * 60000);
    d.noonElevationDeg = pyFixed(nel, 2);
    d.noonAzimuthDeg = pyFixed(naz, 1);
    return d;
  },

  "great-circle-flight-path-points": (p) => {
    const a = parseCoord(String(p.origin ?? ""), true, "Origin: ");
    const b = parseCoord(String(p.destination ?? ""), true, "Destination: ");
    const total = haversineM(a[0], a[1], b[0], b[1]);
    if (total < 1) throw xErr("SAME_POINT", "The origin and destination are the same place.");
    const d = total / R_MEAN;
    const p1 = rad(a[0]), l1 = rad(a[1]), p2 = rad(b[0]), l2 = rad(b[1]);
    const segs = Math.floor(Number(p.segments));
    const pts: Array<[number, number, number, number]> = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      let la: number, lo: number;
      if (Math.abs(Math.sin(d)) < 1e-12) {
        [la, lo] = a;
      } else {
        const A = Math.sin((1 - f) * d) / Math.sin(d);
        const B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
        const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
        const z = A * Math.sin(p1) + B * Math.sin(p2);
        la = deg(Math.atan2(z, Math.hypot(x, y)));
        lo = deg(Math.atan2(y, x));
      }
      pts.push([la, lo, i < segs ? bearingDeg(la, lo, b[0], b[1]) : bearingDeg(la, lo, a[0], a[1]), (f * total) / 1000]);
    }
    const meta = { distanceKm: Number(pyRound(total / 1000, 2)), points: pts.length };
    if (p.format === "csv") {
      const csv = [csvRow(["point", "latitude", "longitude", "km_from_origin"]), ...pts.map(([la, lo, , km], i) => csvRow([i, pyFixed(la, 6), pyFixed(lo, 6), pyFixed(km, 3)]))].join("\r\n") + "\r\n";
      return new TextOut(csv, "flight-path.csv", "text/csv", meta);
    }
    if (p.format === "geojson") {
      const g = {
        type: "Feature",
        properties: { distanceKm: meta.distanceKm },
        geometry: { type: "LineString", coordinates: pts.map((q) => [Number(pyRound(q[1], 6)), Number(pyRound(q[0], 6))]) },
      };
      return new FileOut(new Blob([JSON.stringify(g).replace(/,/g, ", ").replace(/:/g, ": ")], { type: "application/geo+json" }), "flight-path.geojson", meta);
    }
    const ib = bearingDeg(a[0], a[1], b[0], b[1]);
    const mx = pts.reduce((best, q) => (Math.abs(q[0]) > Math.abs(best[0]) ? q : best), pts[0]);
    return {
      answer: `${commaNum(pyRound(total / 1000, 0))} km, starting heading ${pyFixed(ib, 1)}° (${compass(ib)})`,
      distanceKm: pyFixed(total / 1000, 2),
      distanceNauticalMiles: pyFixed(total / 1852, 1),
      initialBearing: `${pyFixed(ib, 2)}°`,
      highestLatitudeOnRoute: pyFixed(mx[0], 3),
      waypoints: pts.map(([la, lo, br, km], i) => ({
        point: i,
        latitude: pyFixed(la, 5),
        longitude: pyFixed(lo, 5),
        "km from origin": pyFixed(km, 1),
        "bearing to destination": i < segs ? `${pyFixed(br, 1)}°` : "arrived",
      })),
    };
  },

  "antipode-point-calculator": (p) => {
    const [lat, lon] = parseCoord(String(p.coordinate ?? ""));
    const alat = -lat;
    let alon = wrapLon(lon + 180);
    if (alon === -180) alon = 180;
    const nd = Math.floor(Number(p.decimals));
    return {
      answer: fmtDd(alat, alon, nd),
      antipode: fmtDd(alat, alon, nd),
      dms: fmtDms(alat, alon),
      plusCode: olcEncode(alat, alon, 10),
      distanceBetweenKm: `${pyFixed((Math.PI * R_MEAN) / 1000, 1)} (half of Earth's circumference, the farthest two points can be)`,
      mapLink: `https://www.google.com/maps?q=${pyFixed(alat, 6)},${pyFixed(alon, 6)}`,
      note: "Most antipodes of land fall in the ocean.",
    };
  },

  "batch-coordinate-parser-cleaner": async (p, files) => {
    const raw = await getLines(p, files, "lines");
    const ok: Array<[number, string, number, number]> = [];
    const bad: Array<{ line: number; text: string; problem: string }> = [];
    const lines = linesOf(raw, 5001);
    for (let idx = 0; idx < lines.length; idx++) {
      const i = idx + 1;
      if (i > 5000) throw xErr("TOO_MANY_POINTS", "The limit is 5,000 lines.");
      const ln = lines[idx];
      try {
        const [la, lo] = parseCoord(ln, p.order === "lat-lon");
        ok.push([i, ln.trim(), la, lo]);
      } catch (e) {
        if (!p.skip_bad) throw e;
        bad.push({ line: i, text: ln.trim().slice(0, 60), problem: String((e as Error)?.message ?? e).slice(0, 100) });
      }
    }
    if (!ok.length && !bad.length) throw xErr("EMPTY_INPUT", "Please paste or upload some coordinates.");
    const nd = Math.floor(Number(p.decimals));
    const meta = { parsed: ok.length, skipped: bad.length };
    if (p.format === "csv") {
      const csv = [csvRow(["line", "original", "latitude", "longitude"]), ...ok.map(([i, o, la, lo]) => csvRow([i, o, pyFixed(la, nd), pyFixed(lo, nd)]))].join("\r\n") + "\r\n";
      return new TextOut(csv, "coordinates-clean.csv", "text/csv", meta);
    }
    return {
      answer: `${ok.length} parsed, ${bad.length} skipped`,
      parsed: ok.length,
      skipped: bad.length,
      coordinates: ok.slice(0, 1000).map(([i, o, la, lo]) => ({
        line: i,
        original: o.slice(0, 50),
        latitude: pyFixed(la, nd),
        longitude: pyFixed(lo, nd),
      })),
      ...(bad.length ? { badLines: bad.slice(0, 200) } : {}),
    };
  },

  "geohash-encoder-decoder": (p) => {
    let h: string;
    if (p.mode === "encode") {
      const [lat, lon] = parseCoord(String(p.place ?? ""));
      h = ghEncode(lat, lon, Math.floor(Number(p.precision)));
    } else {
      h = String(p.geohash ?? "").trim().toLowerCase();
      if (!h || h.length > 12) throw xErr("INVALID_GEOHASH", "A geohash has 1 to 12 characters.");
    }
    const [la, lo] = ghDecode(h);
    const clat = (la[0] + la[1]) / 2, clon = (lo[0] + lo[1]) / 2;
    const dlat = la[1] - la[0], dlon = lo[1] - lo[0];
    const dirs: Array<[string, number, number]> = [
      ["north", 1, 0], ["northEast", 1, 1], ["east", 0, 1], ["southEast", -1, 1],
      ["south", -1, 0], ["southWest", -1, -1], ["west", 0, -1], ["northWest", 1, -1],
    ];
    const nb: Record<string, string> = {};
    for (const [name, a, b] of dirs) {
      const y = clat + a * dlat, x = wrapLon(clon + b * dlon);
      nb[name] = y >= -90 && y <= 90 ? ghEncode(y, x, h.length) : "none (past the pole)";
    }
    const hM = dlat * 111320;
    const wM = dlon * 111320 * Math.cos(rad(clat));
    return {
      answer: `${h} = ${pyFixed(clat, 6)}, ${pyFixed(clon, 6)}`,
      geohash: h,
      centerLat: Number(pyRound(clat, 8)),
      centerLon: Number(pyRound(clon, 8)),
      latRange: `${pyFixed(la[0], 6)} to ${pyFixed(la[1], 6)}`,
      lonRange: `${pyFixed(lo[0], 6)} to ${pyFixed(lo[1], 6)}`,
      cellSize: `about ${commaNum(wM, 1)} m wide x ${commaNum(hM, 1)} m high`,
      neighbors: nb,
      parent: h.slice(0, -1) || "(none)",
    };
  },

  "country-capital-timezone-lookup": (p) => {
    const q = String(p.query ?? "").trim().toLowerCase();
    if (!q) throw xErr("EMPTY_INPUT", "Please type a country, capital, code or calling code.");
    const exact = CTRY_ROWS.filter((r) => [r.country.toLowerCase(), r.capital.toLowerCase(), r.code.toLowerCase(), `+${r.callingCode}`, r.callingCode].includes(q));
    let rows = exact.length ? exact : CTRY_ROWS.filter((r) => r.country.toLowerCase().includes(q) || r.capital.toLowerCase().includes(q) || r.currency.toLowerCase().includes(q));
    if (!rows.length) throw xErr("NOT_FOUND", `No country matches '${String(p.query ?? "").trim().slice(0, 30)}'. The list covers ${CTRY_ROWS.length} common countries.`);
    rows = rows.slice(0, Math.floor(Number(p.limit)));
    const out: Record<string, unknown> = {
      answer: `${rows[0].country}: capital ${rows[0].capital}, UTC${rows[0].utcOffset.split(" ")[0]}`,
      matches: rows.length,
      results: rows,
      note: "Large countries have several zones and many places change clocks in summer. Offsets show the capital's standard time.",
    };
    const cmp = String(p.compare_to ?? "").trim().toLowerCase();
    if (cmp) {
      const o = CTRY_ROWS.find((r) => [r.country.toLowerCase(), r.code.toLowerCase(), r.capital.toLowerCase()].includes(cmp));
      if (!o) throw xErr("NOT_FOUND", `'${String(p.compare_to ?? "").trim().slice(0, 30)}' is not in the list.`);
      const mins = (s: string) => {
        const t = s.split(" ")[0];
        return (t[0] === "-" ? -1 : 1) * (Number(t.slice(1, 3)) * 60 + Number(t.slice(4, 6)));
      };
      const diff = mins(o.utcOffset) - mins(rows[0].utcOffset);
      out.timeDifference = diff
        ? `${o.country} is ${Math.floor(Math.abs(diff) / 60)}h ${String(Math.abs(diff) % 60).padStart(2, "0")}m ${diff > 0 ? "ahead of" : "behind"} ${rows[0].country} (standard time)`
        : `${o.country} and ${rows[0].country} share the same standard time`;
      out.differenceHours = diff / 60;
    }
    return out;
  },

  "sunrise-sunset-golden-hour-calculator": (p) => {
    const [lat, lon] = parseCoord(String(p.place ?? ""));
    const d0 = parseIsoDate(String(p.date ?? "").trim());
    if (!d0) throw xErr("INVALID_DATE", "Use a date like 2026-12-21.");
    const offMs = Number(p.utc_offset) * 3600000;
    const baseMs = Date.UTC(d0.y, d0.m - 1, d0.d, 0, 0, 0);
    const el: number[] = [];
    for (let m = 0; m <= 1440; m++) el.push(solarPos(lat, lon, baseMs + m * 60000 - offMs)[0]);
    const cross = (th: number, rising: boolean) => {
      const hits: number[] = [];
      for (let m = 1; m <= 1440; m++) {
        if (rising ? el[m - 1] < th && th <= el[m] : el[m - 1] >= th && th > el[m]) hits.push(m);
      }
      return hits.length ? (rising ? hits[0] : hits[hits.length - 1]) : null;
    };
    const f = (m: number | null) => (m === null ? "none" : `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    const sr = cross(-0.833, true), ss = cross(-0.833, false);
    const gmS = cross(-4, true), gmE = cross(6, true);
    const geS = cross(6, false), geE = cross(-4, false);
    const bmS = cross(-8, true), bmE = cross(-4, true);
    const beS = cross(-4, false), beE = cross(-8, false);
    const cs = cross(-6, true), ce = cross(-6, false);
    const d: Record<string, unknown> = {
      sunrise: f(sr),
      sunset: f(ss),
      civilDawn: f(cs),
      civilDusk: f(ce),
      morningGoldenHour: `${f(gmS)} to ${f(gmE)}`,
      eveningGoldenHour: `${f(geS)} to ${f(geE)}`,
      morningBlueHour: `${f(bmS)} to ${f(bmE)}`,
      eveningBlueHour: `${f(beS)} to ${f(beE)}`,
      maxSunElevationDeg: Number(pyRound(Math.max(...el), 1)),
    };
    if (sr !== null && ss !== null) {
      d.dayLengthHours = Number(pyRound((ss - sr) / 60, 2));
      d.answer = `Sunrise ${f(sr)}, sunset ${f(ss)}, day length ${pyFixed((ss - sr) / 60, 2)} h`;
    } else {
      d.dayLengthHours = Math.max(...el) > -0.833 && Math.min(...el) > -0.833 ? 24.0 : 0.0;
      d.answer = `The sun does not rise and set on this date at this latitude (${d.dayLengthHours ? "polar day" : "polar night"})`;
    }
    d.note = "Times are calculated, accurate to about a minute, and ignore terrain and weather.";
    return d;
  },

  "map-scale-ground-distance-calculator": (p) => {
    const mm = ({ mm: 1.0, cm: 10.0, in: 25.4 } as Record<string, number>)[String(p.map_unit)];
    const gm = ({ m: 1.0, km: 1000.0, mi: 1609.344, ft: 0.3048 } as Record<string, number>)[String(p.ground_unit)];
    let n: number, g: number;
    if (p.mode === "ground") {
      n = Number(p.scale);
      g = (Number(p.map_length) * mm) / 1000 * n;
    } else if (p.mode === "map") {
      n = Number(p.scale);
      g = Number(p.ground) * gm;
    } else {
      g = Number(p.ground) * gm;
      n = g / ((Number(p.map_length) * mm) / 1000);
    }
    const ml = (g / n) * 1000;
    return {
      answer:
        p.mode !== "scale"
          ? `1 : ${commaNum(pyRound(n, 0))}; ground distance ${commaNum(g / 1000, 3)} km; map length ${commaNum(ml / 10, 2)} cm`
          : `The scale is 1 : ${commaNum(pyRound(n, 0))}`,
      scale: `1 : ${commaNum(pyRound(n, 0))}`,
      groundMeters: Number(pyRound(g, 3)),
      groundKm: Number(pyRound(g / 1000, 4)),
      groundMiles: Number(pyRound(g / 1609.344, 4)),
      groundFeet: Number(pyRound(g / 0.3048, 1)),
      mapMm: Number(pyRound(ml, 3)),
      mapCm: Number(pyRound(ml / 10, 3)),
      mapInches: Number(pyRound(ml / 25.4, 3)),
      oneCmOnMapIsMeters: Number(pyRound(n / 100, 2)),
      oneKmOnGroundIsCmOnMap: Number(pyRound(100000 / n, 3)),
      areaScale: `1 : ${commaNum(pyRound(n * n, 0))}`,
    };
  },

  "elevation-slope-grade-calculator": (p) => {
    const run = Number(p.run);
    const rise = p.mode === "rise_run" ? Number(p.rise) : p.mode === "grade" ? (run * Number(p.grade)) / 100 : run * Math.tan(rad(Number(p.angle)));
    const g = (rise / run) * 100;
    const ang = deg(Math.atan2(rise, run));
    const length = Math.hypot(rise, run);
    const ag = Math.abs(g);
    const ratio = rise ? `1:${pyFixed(run / Math.abs(rise), 1)}` : "flat";
    const cls = ag < 1 ? "flat" : ag < 5 ? "gentle" : ag < 10 ? "moderate" : ag < 20 ? "steep" : ag < 45 ? "very steep" : "extreme";
    return {
      answer: `${pyFixed(g, 2)}% grade (${pyFixed(ang, 2)} degrees, ${ratio})`,
      gradePercent: Number(pyRound(g, 3)),
      angleDegrees: Number(pyRound(ang, 3)),
      ratio,
      rise: Number(pyRound(rise, 4)),
      run,
      slopeLength: Number(pyRound(length, 4)),
      direction: rise > 0 ? "uphill" : rise < 0 ? "downhill" : "level",
      steepness: cls,
      accessibleRamp: ag <= 8.33 ? "yes (8.33% or less)" : "no (over 8.33%, 1:12)",
      walkingComfort: ag < 8 ? "easy" : ag < 15 ? "hard" : "very hard",
      heavyTruckRoad: ag <= 8 ? "ok" : "too steep for most trucks (over 8%)",
      unit: p.unit,
    };
  },

  "geojson-bounding-box-centroid-extractor": async (p, files) => {
    const txt = await getLines(p, files, "content");
    if (!txt.trim()) throw xErr("EMPTY_INPUT", "Please upload a file or paste GeoJSON.");
    const feats = parseGeojson(txt);
    if (!feats.length) throw xErr("NO_GEOMETRY", "The GeoJSON has no geometry.");
    countPts(feats);
    const pts: number[][] = [];
    const counts: Record<string, number> = {};
    let A = 0, Cx = 0, Cy = 0;
    for (const f of feats) {
      counts[f.type] = (counts[f.type] ?? 0) + 1;
      if (f.type === "Point") pts.push(f.coords);
      else if (f.type === "LineString") pts.push(...f.coords);
      else {
        (f.coords as number[][][]).forEach((ring, k) => {
          pts.push(...ring);
          let a = 0, c1 = 0, c2 = 0;
          for (let i = 0; i < ring.length - 1; i++) {
            const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
            const cr = x0 * y1 - x1 * y0;
            a += cr;
            c1 += (x0 + x1) * cr;
            c2 += (y0 + y1) * cr;
          }
          if (a) {
            const sgn = k === 0 ? 1 : -1;
            const ar = Math.abs(a) / 2;
            A += sgn * ar;
            Cx += (sgn * ar * c1) / (3 * a);
            Cy += (sgn * ar * c2) / (3 * a);
          }
        });
      }
    }
    for (const q of pts) chk(q[1], q[0], "A vertex: ");
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const w = Math.min(...xs), s = Math.min(...ys), e = Math.max(...xs), n = Math.max(...ys);
    const mean: [number, number] = [xs.reduce((a, b) => a + b, 0) / xs.length, ys.reduce((a, b) => a + b, 0) / ys.length];
    const cen: [number, number] = A ? [Cx / A, Cy / A] : mean;
    return {
      answer: `bbox ${pyFixed(w, 6)}, ${pyFixed(s, 6)}, ${pyFixed(e, 6)}, ${pyFixed(n, 6)}`,
      bbox: [Number(pyRound(w, 8)), Number(pyRound(s, 8)), Number(pyRound(e, 8)), Number(pyRound(n, 8))],
      bboxText: `${pyFixed(w, 6)},${pyFixed(s, 6)},${pyFixed(e, 6)},${pyFixed(n, 6)}`,
      boxCenter: { lat: Number(pyRound((s + n) / 2, 8)), lon: Number(pyRound((w + e) / 2, 8)) },
      centroid: { lat: Number(pyRound(cen[1], 8)), lon: Number(pyRound(cen[0], 8)) },
      centroidMethod: A ? "area-weighted polygon centroid" : "mean of all vertices",
      vertexMean: { lat: Number(pyRound(mean[1], 8)), lon: Number(pyRound(mean[0], 8)) },
      features: feats.length,
      geometryCounts: Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}: ${v}`).join(", "),
      vertices: pts.length,
      boxWidthKm: Number(pyRound(haversineM((s + n) / 2, w, (s + n) / 2, e) / 1000, 3)),
      boxHeightKm: Number(pyRound(haversineM(s, w, n, w) / 1000, 3)),
      crossesAntimeridian: e - w > 180 ? "possible" : "no",
    };
  },

  "nautical-knots-distance-eta-calculator": (p) => {
    const depM = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(String(p.departure ?? "").trim());
    if (!depM) throw xErr("INVALID_DATE", "Write the departure as YYYY-MM-DD HH:MM, for example 2027-01-10 08:00.");
    const t0Ms = Date.UTC(Number(depM[1]), Number(depM[2]) - 1, Number(depM[3]), Number(depM[4]), Number(depM[5]), 0);
    const nm = Number(p.distance) / ({ nm: 1.0, km: 1.852, mi: 1.150779 } as Record<string, number>)[String(p.distance_unit)];
    const k = ({ kn: 1.0, kmh: 1 / 1.852, mph: 1 / 1.150779 } as Record<string, number>)[String(p.speed_unit)];
    const sog = (Number(p.speed) + Number(p.current)) * k;
    if (sog <= 0) throw xErr("NO_PROGRESS", "The current or wind is as strong as your speed, so you make no headway.");
    const hours = nm / sog;
    const eta = new Date(t0Ms + hours * 3600000);
    let h = Math.trunc(hours);
    let m = Number(pyRound((hours - h) * 60, 0));
    if (m === 60) {
      h++;
      m = 0;
    }
    const pad = (n: number) => String(n).padStart(2, "0");
    const etaStr = `${eta.getUTCFullYear()}-${pad(eta.getUTCMonth() + 1)}-${pad(eta.getUTCDate())} ${pad(eta.getUTCHours())}:${pad(eta.getUTCMinutes())}`;
    const t0Day = Math.floor(t0Ms / 86400000);
    const etaDay = Math.floor(eta.getTime() / 86400000);
    const d: Record<string, unknown> = {
      answer: `${h} h ${pad(m)} min; arrive ${etaStr}`,
      travelHours: Number(pyRound(hours, 3)),
      duration: `${h} h ${pad(m)} min`,
      eta: etaStr,
      distanceNm: Number(pyRound(nm, 3)),
      distanceKm: Number(pyRound(nm * 1.852, 3)),
      distanceMiles: Number(pyRound(nm * 1.150779, 3)),
      speedOverGroundKnots: Number(pyRound(sog, 3)),
      speedOverGroundKmh: Number(pyRound(sog * 1.852, 2)),
      speedOverGroundMph: Number(pyRound(sog * 1.150779, 2)),
      daysCrossed: etaDay - t0Day,
    };
    if (p.burn) {
      d.fuelNeeded = Number(pyRound(hours * Number(p.burn), 1));
      d.fuelWith20PercentReserve = Number(pyRound(hours * Number(p.burn) * 1.2, 1));
    }
    return d;
  },

  "dms-batch-coordinate-validator": async (p, files) => {
    const raw = await getLines(p, files, "lines");
    const items = linesOf(raw, 5001);
    if (!items.length) throw xErr("EMPTY_INPUT", "Please paste or upload some coordinates.");
    if (items.length > 5000) throw xErr("TOO_MANY_POINTS", "The limit is 5,000 lines.");
    const seen = new Map<string, number>();
    const rows: Array<Record<string, unknown>> = [];
    const counts = { valid: 0, invalid: 0, suspicious: 0 };
    items.forEach((ln, idx) => {
      const i = idx + 1;
      try {
        const [la, lo] = parseCoord(ln, p.order === "lat-lon");
        let note = "", st: "valid" | "suspicious" = "valid";
        if (la === 0 && lo === 0) {
          st = "suspicious";
          note = "(0, 0) is 'Null Island' in the sea; often a missing value.";
        }
        const key = `${pyFixed(la, 6)},${pyFixed(lo, 6)}`;
        if (seen.has(key)) {
          st = "suspicious";
          note = `Same place as line ${seen.get(key)}.`;
        } else {
          seen.set(key, i);
        }
        rows.push({ line: i, text: ln.trim().slice(0, 50), status: st, latitude: Number(pyRound(la, 6)), longitude: Number(pyRound(lo, 6)), note });
        counts[st]++;
      } catch (e) {
        let msg = String((e as Error)?.message ?? e).slice(0, 120);
        const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(translateSyms(ln));
        if (m && Math.abs(Number(m[1])) > 90 && Math.abs(Number(m[2])) <= 90 && Math.abs(Number(m[1])) <= 180) {
          msg += " It looks like longitude and latitude are swapped.";
        }
        rows.push({ line: i, text: ln.trim().slice(0, 50), status: "invalid", latitude: "", longitude: "", note: msg });
        counts.invalid++;
      }
    });
    return {
      answer: `${counts.valid} valid, ${counts.suspicious} suspicious, ${counts.invalid} invalid`,
      total: items.length,
      ...counts,
      allGood: counts.invalid === 0 && counts.suspicious === 0 ? "yes" : "no",
      lines: rows.slice(0, 1000),
    };
  },
});
