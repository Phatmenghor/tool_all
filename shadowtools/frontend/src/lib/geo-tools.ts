/* The 20 Location & Geography Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/location-geography-tools.json); this file only classifies slugs. */

export type GeoGroup = "convert" | "measure" | "analyze";

export const GEO_GROUPS: Record<GeoGroup, readonly string[]> = {
  convert: [
    "coordinate-format-converter",
    "gpx-kml-geojson-converter",
    "geojson-validator-simplifier",
    "batch-coordinate-parser-cleaner",
    "geohash-encoder-decoder",
    "dms-batch-coordinate-validator",
  ],
  measure: [
    "geodesic-distance-bearing-calculator",
    "gps-polygon-area-perimeter-calculator",
    "geographic-midpoint-bounding-box",
    "destination-point-bearing-calculator",
    "great-circle-flight-path-points",
    "antipode-point-calculator",
    "map-scale-ground-distance-calculator",
    "elevation-slope-grade-calculator",
    "nautical-knots-distance-eta-calculator",
  ],
  analyze: [
    "gpx-track-stats-analyzer",
    "magnetic-sun-azimuth-solar-noon-helper",
    "country-capital-timezone-lookup",
    "sunrise-sunset-golden-hour-calculator",
    "geojson-bounding-box-centroid-extractor",
  ],
};

const GROUP_BY_SLUG = new Map<string, GeoGroup>(
  (Object.entries(GEO_GROUPS) as [GeoGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const GEO_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function geoGroupOf(slug: string): GeoGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "coordinate-format-converter" -> "coordinateFormatConverter": the key stem used for per-tool extra guide copy (guide.geo.x.<stem>). */
export function geoExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
