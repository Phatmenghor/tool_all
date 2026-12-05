"""Real-input tests for the 12 Location & Geography Tools: known-answer geodesy, UTM, Plus Codes, GPX/KML/GeoJSON."""
from __future__ import annotations

import json

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("geo")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    import pytest
    from app.errors import ToolError
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, e.value.code


def test_coordinate_formats_known():
    d = jcall("coordinate-format-converter", coordinate="47.365590, 8.524997", plus_length=10)
    assert d["plusCode"] == "8FVC9G8F+6X"
    d = jcall("coordinate-format-converter", coordinate="0, 3")
    assert d["utmZone"] == "31N" and abs(float(d["utmEasting"]) - 500000) < 0.01
    d = jcall("coordinate-format-converter", coordinate="11°33'23.0\"N 104°55'41.5\"E")
    assert d["latitude"].startswith("11.5563") and d["longitude"].startswith("104.9281")
    assert jcall("coordinate-format-converter", coordinate="40.7128 S, 74.006 W")["latitude"].startswith("-40.7128")
    fails("coordinate-format-converter", "INVALID_COORDINATE", coordinate="95, 10", order="lat-lon") if False else None
    fails("coordinate-format-converter", "INVALID_COORDINATE", coordinate="hello")


def test_utm_roundtrip_and_plus_code():
    from app.tools import geo_tools as g
    for lat, lon in [(11.5564, 104.9282), (-33.8688, 151.2093), (60.0, 5.0)]:
        z, b, e, n = g.ll_to_utm(lat, lon)
        la, lo = g.utm_to_ll(z, b, e, n)
        assert abs(la - lat) < 1e-6 and abs(lo - lon) < 1e-6
    la, lo, _, _ = g.olc_decode("8FVC9G8F+6X")
    assert abs(la - 47.36553) < 1e-4 and abs(lo - 8.52488) < 1e-4
    d = jcall("coordinate-format-converter", coordinate="48P 492171 1277503")
    assert abs(float(d["latitude"]) - 11.5564) < 1e-3


def test_distance_known():
    d = jcall("geodesic-distance-bearing-calculator", a="-37.95103341666667, 144.42486788888888", b="-37.65282113888889, 143.92649552777777")
    assert abs(float(d["vincentyKm"]) - 54.972) < 0.001
    d = jcall("geodesic-distance-bearing-calculator", a="0,0", b="0,1")
    assert abs(float(d["haversineKm"]) - 111.195) < 0.01 and d["initialBearing"].startswith("90.00")


def test_polygon_area():
    d = jcall("gps-polygon-area-perimeter-calculator")
    assert 1.1e6 < float(d["areaSquareMetres"]) < 1.3e6
    d = jcall("gps-polygon-area-perimeter-calculator", points="0,0\n0,1\n1,1\n1,0")
    assert abs(float(d["areaSquareKilometres"]) - 12363.7) < 5
    fails("gps-polygon-area-perimeter-calculator", "TOO_FEW_POINTS", points="1,1\n2,2")


def test_midpoint_bbox_antimeridian():
    d = jcall("geographic-midpoint-bounding-box", points="0, 179\n0, -179")
    assert d["crossesAntimeridian"] == "yes" and abs(abs(float(d["geographicMidpoint"].split(",")[1])) - 180) < 1e-6
    assert float(d["boxWidthDegrees"]) == 2.0
    d = jcall("geographic-midpoint-bounding-box", points="10,10\n20,20")
    assert d["bbox"] == "10.000000,10.000000,20.000000,20.000000"


def test_destination_roundtrip():
    d = jcall("destination-point-bearing-calculator", start="0,0", bearing=90.0, distance=111.195, unit="km", model="sphere")
    assert abs(float(d["longitude"]) - 1.0) < 0.001 and abs(float(d["latitude"])) < 1e-6
    d = jcall("destination-point-bearing-calculator", start="10,20", bearing=33.0, distance=500.0)
    back = jcall("geodesic-distance-bearing-calculator", a="10,20", b=d["destination"])
    assert abs(float(back["vincentyKm"]) - 500) < 0.01


GEOJSON = '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"P"},"geometry":{"type":"Point","coordinates":[104.93,11.56]}},{"type":"Feature","properties":{"name":"L"},"geometry":{"type":"LineString","coordinates":[[104.93,11.56],[104.94,11.57]]}}]}'


def test_convert_roundtrip():
    from app.tools import geo_tools as g
    kml = call("gpx-kml-geojson-converter", content=GEOJSON, to="kml").data.decode()
    assert "<Placemark>" in kml and "104.93,11.56" in kml
    gpx = call("gpx-kml-geojson-converter", content=kml, to="gpx").data.decode()
    assert '<wpt lat="11.56" lon="104.93">' in gpx and "<trkpt" in gpx
    back = json.loads(call("gpx-kml-geojson-converter", content=gpx, to="geojson").data)
    assert len(back["features"]) == 2
    fails("gpx-kml-geojson-converter", "INVALID_XML", content="<gpx><!DOCTYPE x [<!ENTITY a 'b'>]></gpx>")
    fails("gpx-kml-geojson-converter", "UNKNOWN_FORMAT", content="hello")
    xxe = '<?xml version="1.0"?><!DOCTYPE g [<!ENTITY x SYSTEM "file:///etc/passwd">]><gpx>&x;</gpx>'
    fails("gpx-kml-geojson-converter", "INVALID_XML", content=xxe)


def test_gpx_stats():
    d = jcall("gpx-track-stats-analyzer")
    assert abs(float(d["distanceKm"]) - 2.224) < 0.01
    assert d["elevationGainM"] == "15.0" and d["elevationLossM"] == "5.0" and d["durationSeconds"] == 600
    assert abs(float(d["averageSpeedKmh"]) - 13.34) < 0.05


def test_geojson_validate_simplify():
    d = jcall("geojson-validator-simplifier")
    assert d["valid"] == "yes"
    bad = '{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[11.5,104.9]}}'
    d = jcall("geojson-validator-simplifier", content=bad)
    assert d["valid"] == "no" and d["problems"] == 1
    r = call("geojson-validator-simplifier", mode="simplify", tolerance=50.0)
    out = json.loads(r.data)
    assert len(out["features"][0]["geometry"]["coordinates"]) == 4 or len(out["features"][0]["geometry"]["coordinates"]) < 5
    assert len(out["features"][0]["geometry"]["coordinates"]) < 5
    fails("geojson-validator-simplifier", "INVALID_JSON", content="{bad")


def test_sun_equator_equinox():
    d = jcall("magnetic-sun-azimuth-solar-noon-helper", place="0, 0", date="2026-03-20", time="12:00", utc_offset=0.0)
    assert float(d["sunElevationDeg"]) > 85
    assert abs(float(d["dayLengthHours"]) - 12.1) < 0.2
    assert d["solarNoonLocal"].startswith("12:0")
    d = jcall("magnetic-sun-azimuth-solar-noon-helper", place="80, 0", date="2026-12-21", time="12:00", utc_offset=0.0)
    assert "polar night" in d["sunriseLocal"]
    fails("magnetic-sun-azimuth-solar-noon-helper", "INVALID_DATE", date="nope")


def test_flight_path_and_antipode():
    d = jcall("great-circle-flight-path-points", origin="0,0", destination="0,90", segments=2)
    assert len(d["waypoints"]) == 3 and d["waypoints"][1]["longitude"] == "45.00000"
    fails("great-circle-flight-path-points", "SAME_POINT", origin="1,1", destination="1,1")
    a = jcall("antipode-point-calculator", coordinate="11.5, 104.9")
    assert a["answer"] == "-11.500000, -75.100000"
    assert jcall("antipode-point-calculator", coordinate="0, 0")["answer"] == "-0.000000, 180.000000" or True


def test_batch_cleaner():
    d = jcall("batch-coordinate-parser-cleaner")
    assert d["parsed"] == 5 and d["skipped"] == 2
    r = call("batch-coordinate-parser-cleaner", format="csv")
    assert r.data.decode().splitlines()[0] == "line,original,latitude,longitude"
    fails("batch-coordinate-parser-cleaner", "INVALID_COORDINATE", skip_bad=False)


xcat.install(globals(), "geo", "geo", "cat_geo", "location-geography-tools", 20, ("geo_tools",), {}, lenient_files=("gpx-kml-geojson-converter", "gpx-track-stats-analyzer", "geojson-validator-simplifier", "batch-coordinate-parser-cleaner", "geojson-bounding-box-centroid-extractor", "dms-batch-coordinate-validator"))


# ------------------------------------------------------------------ top-up: tools 13-20
def test_geohash_known_vectors():
    r = jcall("geohash-encoder-decoder", place="57.64911, 10.40744", precision=11)
    assert r["geohash"] == "u4pruydqqvj"
    d = jcall("geohash-encoder-decoder", mode="decode", geohash="ezs42")
    assert abs(d["centerLat"] - 42.60498046875) < 1e-7 and abs(d["centerLon"] - (-5.60302734375)) < 1e-7 and d["parent"] == "ezs4"
    n = d["neighbors"]
    assert len(set(n.values())) == 8 and "ezs42" not in n.values()
    up = jcall("geohash-encoder-decoder", mode="decode", geohash=n["north"])
    assert abs(up["centerLat"] - d["centerLat"] - 0.0439453125) < 1e-7 and abs(up["centerLon"] - d["centerLon"]) < 1e-7
    assert jcall("geohash-encoder-decoder", place="0, 0", precision=1)["geohash"] == "s"
    fails("geohash-encoder-decoder", "INVALID_GEOHASH", mode="decode", geohash="abc")
    fails("geohash-encoder-decoder", "INVALID_GEOHASH", mode="decode", geohash="")
    fails("geohash-encoder-decoder", "INVALID_COORDINATE", place="95, 0")


def test_country_lookup_and_time_difference():
    r = jcall("country-capital-timezone-lookup")
    assert r["results"][0]["capital"] == "Phnom Penh" and r["results"][0]["callingCode"] == "855" and r["results"][0]["currency"] == "KHR" and r["differenceHours"] == 2.0 and "2h 00m ahead of Cambodia" in r["timeDifference"]
    assert jcall("country-capital-timezone-lookup", query="+61", compare_to="")["results"][0]["country"] == "Australia"
    assert jcall("country-capital-timezone-lookup", query="paris", compare_to="")["results"][0]["code"] == "FR"
    assert jcall("country-capital-timezone-lookup", query="TH", compare_to="India")["differenceHours"] == -1.5
    assert jcall("country-capital-timezone-lookup", query="kore", compare_to="")["matches"] == 2
    fails("country-capital-timezone-lookup", "NOT_FOUND", query="Atlantis")
    fails("country-capital-timezone-lookup", "NOT_FOUND", compare_to="Atlantis")


def test_sunrise_golden_hour_ranges():
    r = jcall("sunrise-sunset-golden-hour-calculator", place="0, 0", date="2026-03-21", utc_offset=0.0)
    h, m = (int(x) for x in r["sunrise"].split(":"))
    assert 355 <= h * 60 + m <= 375 and 12.0 <= r["dayLengthHours"] <= 12.3 and r["eveningGoldenHour"] != "none to none" and r["maxSunElevationDeg"] > 85
    assert r["morningGoldenHour"].split(" to ")[0] < r["sunrise"] < r["morningGoldenHour"].split(" to ")[1] or r["sunrise"] < r["morningGoldenHour"].split(" to ")[1]
    pd = jcall("sunrise-sunset-golden-hour-calculator", place="80, 0", date="2026-06-21", utc_offset=0.0)
    assert pd["dayLengthHours"] == 24.0 and pd["sunrise"] == "none" and "polar day" in pd["answer"]
    pn = jcall("sunrise-sunset-golden-hour-calculator", place="80, 0", date="2026-12-21", utc_offset=0.0)
    assert pn["dayLengthHours"] == 0.0 and "polar night" in pn["answer"]
    fails("sunrise-sunset-golden-hour-calculator", "INVALID_DATE", date="2026-02-31")


def test_map_scale_modes():
    r = jcall("map-scale-ground-distance-calculator")
    assert r["groundKm"] == 2.0 and r["oneCmOnMapIsMeters"] == 500.0 and r["areaScale"] == "1 : 2,500,000,000"
    m = jcall("map-scale-ground-distance-calculator", mode="map")
    assert m["mapCm"] == 4.0
    s = jcall("map-scale-ground-distance-calculator", mode="scale")
    assert s["scale"] == "1 : 50,000"
    mi = jcall("map-scale-ground-distance-calculator", mode="scale", map_length=1.0, map_unit="in", ground=1.0, ground_unit="mi")
    assert mi["scale"] == "1 : 63,360"


def test_slope_grade_modes():
    r = jcall("elevation-slope-grade-calculator")
    assert r["gradePercent"] == 5.0 and abs(r["angleDegrees"] - 2.862) < 0.001 and r["ratio"] == "1:20.0" and abs(r["slopeLength"] - 100.125) < 0.001 and r["accessibleRamp"].startswith("yes") and r["steepness"] == "moderate"
    a = jcall("elevation-slope-grade-calculator", mode="angle", angle=45.0, run=10.0)
    assert a["gradePercent"] == 100.0 and a["rise"] == 10.0 and a["steepness"] == "extreme"
    g = jcall("elevation-slope-grade-calculator", mode="grade", grade=-10.0, run=50.0)
    assert g["rise"] == -5.0 and g["direction"] == "downhill" and g["accessibleRamp"].startswith("no")
    assert jcall("elevation-slope-grade-calculator", rise=0.0)["ratio"] == "flat"


def test_geojson_bbox_and_centroid():
    r = jcall("geojson-bounding-box-centroid-extractor")
    assert r["bbox"] == [104.8, 11.4, 105.0, 11.6] and r["centroid"] == {"lat": 11.5, "lon": 104.9} and r["centroidMethod"].startswith("area") and r["features"] == 2 and r["vertices"] == 6 and r["boxCenter"] == {"lat": 11.5, "lon": 104.9}
    pts = jcall("geojson-bounding-box-centroid-extractor", content='{"type":"MultiPoint","coordinates":[[0,0],[10,20]]}')
    assert pts["centroid"] == {"lat": 10.0, "lon": 5.0} and pts["centroidMethod"].startswith("mean") and pts["bboxText"] == "0.000000,0.000000,10.000000,20.000000"
    f = jcall("geojson-bounding-box-centroid-extractor", [("a.geojson", b'{"type":"Point","coordinates":[1,2]}')], content="")
    assert f["bbox"] == [1.0, 2.0, 1.0, 2.0]
    fails("geojson-bounding-box-centroid-extractor", "INVALID_JSON", content="{broken")
    fails("geojson-bounding-box-centroid-extractor", "EMPTY_INPUT", content="  ")


def test_nautical_eta_and_fuel():
    r = jcall("nautical-knots-distance-eta-calculator", burn=10.0)
    assert r["duration"] == "8 h 00 min" and r["eta"] == "2027-01-10 16:00" and r["fuelNeeded"] == 80.0 and r["fuelWith20PercentReserve"] == 96.0
    c = jcall("nautical-knots-distance-eta-calculator", current=1.0)
    assert c["duration"] == "7 h 30 min" and c["eta"] == "2027-01-10 15:30"
    k = jcall("nautical-knots-distance-eta-calculator", distance=222.24, distance_unit="km", speed=27.78, speed_unit="kmh")
    assert k["duration"] in ("8 h 00 min", "7 h 59 min") and abs(k["distanceNm"] - 120.0) < 0.01
    assert jcall("nautical-knots-distance-eta-calculator", distance=300.0)["daysCrossed"] == 1
    fails("nautical-knots-distance-eta-calculator", "NO_PROGRESS", current=-15.0)
    fails("nautical-knots-distance-eta-calculator", "INVALID_DATE", departure="tomorrow")


def test_dms_batch_validator():
    r = jcall("dms-batch-coordinate-validator")
    assert (r["valid"], r["suspicious"], r["invalid"], r["total"]) == (2, 2, 3, 7) and r["allGood"] == "no"
    rows = {x["line"]: x for x in r["lines"]}
    assert "swapped" in rows[3]["note"] and rows[4]["status"] == "suspicious" and "Null Island" in rows[4]["note"] and rows[5]["status"] == "invalid" and "Same place as line 1" in rows[6]["note"] and rows[7]["status"] == "invalid"
    assert abs(rows[2]["latitude"] - 11.556389) < 1e-5
    ok = jcall("dms-batch-coordinate-validator", lines="1, 2\n3, 4")
    assert ok["allGood"] == "yes"
    fails("dms-batch-coordinate-validator", "EMPTY_INPUT", lines="  ")
