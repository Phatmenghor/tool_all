"""Real-input tests for the 14 Data Visualization & Chart Tools: geometry of the drawn SVG, PNG output, statistics and error codes."""
from __future__ import annotations

import io
import json
import re

from PIL import Image

import xcat
from xcat import call, fails, jcall

xcat.install(globals(), "chart", "chart", "cat_charts", "data-visualization-tools", 20, ("chart_common", "chart_tools"), {})


def svg(slug, **opts):
    r = call(slug, **opts)
    assert r.mime == "image/svg+xml" and r.filename.endswith(".svg")
    s = r.data.decode()
    assert s.startswith("<svg") and s.endswith("</svg>")
    return s, r


def rects(s, fill=None):
    out = re.findall(r'<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)" fill="(#[0-9A-Fa-f]{6})"', s)
    return [(float(a), float(b), float(c), float(d), e) for a, b, c, d, e in out if (fill is None or e == fill) and not (float(c) == 12 and float(d) == 12)]


def test_bar_geometry_known():
    s, r = svg("bar-chart-generator", data="A,Sales\nx,10\ny,20\nz,40", width=600, height=400, values=False)
    bars = rects(s, "#2563EB")
    assert len(bars) == 3
    hs = [b[3] for b in sorted(bars)]
    assert abs(hs[1] / hs[0] - 2) < 0.01 and abs(hs[2] / hs[0] - 4) < 0.01
    assert r.meta["categories"] == 3 and "<title>Chart</title>" in s
    st, _ = svg("bar-chart-generator", data="A,s1,s2\nx,1,2\ny,3,4", mode="stacked")
    assert len(rects(st, "#2563EB")) == 2 and len(rects(st, "#F59E0B")) == 2
    h, _ = svg("bar-chart-generator", data="A,v\nx,5\ny,-3", orientation="horizontal")
    assert len(rects(h, "#2563EB")) == 2
    fails("bar-chart-generator", "NEGATIVE_STACK", data="A,s1,s2\nx,1,-2", mode="stacked")
    fails("bar-chart-generator", "INVALID_NUMBER", data="A,v\nx,abc")
    fails("bar-chart-generator", "EMPTY_INPUT", data="   ")


def test_png_output_size():
    r = call("bar-chart-generator", data="A,v\nx,1\ny,2", width=400, height=300, format="png", scale=2)
    im = Image.open(io.BytesIO(r.data))
    assert r.mime == "image/png" and im.size == (800, 600) and im.format == "PNG"
    fails("bar-chart-generator", "PICTURE_TOO_LARGE", data="A,v\nx,1", width=2000, height=1000, format="png", scale=3)


def test_json_and_other_delimiters():
    a, _ = svg("bar-chart-generator", data='[{"k":"a","v":1},{"k":"b","v":2}]')
    b, _ = svg("bar-chart-generator", data="k;v\na;1\nb;2")
    c, _ = svg("bar-chart-generator", data='{"a":1,"b":2}')
    d, _ = svg("bar-chart-generator", data="k\tv\na\t1\nb\t2")
    assert all(len(rects(x, "#2563EB")) == 2 for x in (a, b, c, d))
    fails("bar-chart-generator", "INVALID_JSON", data="[{broken")
    fails("bar-chart-generator", "TOO_MANY_ROWS", data="k,v\n" + "\n".join(f"a{i},{i}" for i in range(600)))


def test_line_area():
    s, r = svg("line-area-chart-generator", data="m,a,b\n1,1,5\n2,3,4\n3,2,6", kind="area", smooth=True)
    assert s.count("<circle") == 6 and r.meta["series"] == 2 and r.meta["highest"] == "6"
    one, _ = svg("line-area-chart-generator", data="m,a\n1,5")
    assert one.count("<circle") == 1


def test_pie_known():
    s, r = svg("pie-donut-chart-generator", data="a,25\nb,25\nc,50", kind="pie")
    assert r.meta["slices"] == 3 and r.meta["largestSlice"].startswith("c (50.0%)") and "50.0%" in s and s.count("<path") == 3
    full, _ = svg("pie-donut-chart-generator", data="only,10\nnone,0", kind="donut")
    assert "<circle" in full
    fails("pie-donut-chart-generator", "NEGATIVE_VALUE", data="a,-1\nb,2")
    fails("pie-donut-chart-generator", "NO_TOTAL", data="a,0\nb,0")


def test_scatter_trend_known():
    s, r = svg("scatter-bubble-plot-generator", data="x,y\n1,3\n2,5\n3,7\n4,9", trend=True)
    assert abs(r.meta["slope"] - 2) < 1e-9 and abs(r.meta["intercept"] - 1) < 1e-9 and abs(r.meta["rSquared"] - 1) < 1e-9
    b, rb = svg("scatter-bubble-plot-generator", data="x,y,s\n1,1,5\n2,2,50", trend=False)
    radii = sorted(float(x) for x in re.findall(r'<circle[^>]* r="([\d.]+)"', b))
    assert radii[1] > radii[0] * 2 and "slope" not in rb.meta
    fails("scatter-bubble-plot-generator", "NEGATIVE_VALUE", data="x,y,s\n1,1,-5\n2,2,5")


def test_histogram_stats():
    s, r = svg("histogram-distribution-chart", data="1 2 2 3 3 3 4 4 5 10", bins=4)
    assert r.meta["bins"] == 4 and r.meta["mean"] == 3.7 and r.meta["median"] == 3.0 and r.meta["min"] == 1.0 and r.meta["max"] == 10.0
    assert len(rects(s, "#2563EB")) == 4
    fails("histogram-distribution-chart", "NOT_ENOUGH_DATA", data="5")
    fails("histogram-distribution-chart", "INVALID_NUMBER", data="1 2 x")


def test_box_plot_quartiles():
    s, r = svg("box-whisker-plot-generator", data="A,B\n1,10\n2,20\n3,30\n4,40\n5,50\n6,60\n7,70\n100,80")
    assert r.meta["groups"] == 2 and r.meta["outliers"] == 1 and r.meta["firstGroupQ1"] == 2.75 and r.meta["firstGroupMedian"] == 4.5 and r.meta["firstGroupQ3"] == 6.25
    assert r.meta["highestMedian"].startswith("B")
    fails("box-whisker-plot-generator", "NOT_ENOUGH_DATA", data="A\n1")


def test_radar_heatmap_funnel():
    s, r = svg("radar-spider-chart-generator", data="a,p1,p2\nx,1,2\ny,3,2\nz,2,5")
    assert r.meta["axes"] == 3 and r.meta["profiles"] == 2
    fails("radar-spider-chart-generator", "NOT_ENOUGH_DATA", data="a,p1\nx,1\ny,2")
    fails("radar-spider-chart-generator", "NEGATIVE_VALUE", data="a,p1\nx,1\ny,2\nz,-1")
    h, hr = svg("heatmap-matrix-chart-generator", data="r,c1,c2\na,1,2\nb,3,4", colors="viridis")
    assert hr.meta["lowest"] == "1" and hr.meta["highest"] == "4" and "#440154" in h and "#FDE725" in h
    f, fr = svg("funnel-chart-generator", data="a,1000\nb,500\nc,125")
    assert fr.meta["overallConversion"] == "12.50%" and fr.meta["biggestDropOff"].startswith("b to c (-75.0%)") and "-50.0%" in f and "-75.0%" in f
    fails("funnel-chart-generator", "INVALID_FUNNEL", data="a,0\nb,5")


def test_gauge_gantt_sparkline_kpi():
    g, gr = svg("gauge-kpi-meter-generator", value=72, minimum=0, maximum=100, target="85")
    assert gr.meta["percentOfRange"] == "72.0%" and gr.meta["zone"] == "amber" and gr.meta["vsTarget"] == "-13" and "Target 85" in g
    assert call("gauge-kpi-meter-generator", value=95).data and svg("gauge-kpi-meter-generator", value=95)[1].meta["zone"] == "green"
    fails("gauge-kpi-meter-generator", "INVALID_RANGE", minimum=10, maximum=10)
    fails("gauge-kpi-meter-generator", "INVALID_ZONES", warn=80, good=80)
    t, tr = svg("gantt-timeline-chart-generator", data="A,2026-01-01,2026-01-10,done\nB,2026-01-05,2026-01-31,blocked")
    assert tr.meta["tasks"] == 2 and tr.meta["spanDays"] == 31 and tr.meta["done"] == 1 and "#EF4444" in t
    fails("gantt-timeline-chart-generator", "INVALID_DATES", data="A,2026-02-01,2026-01-10,done")
    fails("gantt-timeline-chart-generator", "INVALID_DATE", data="A,2026-13-01,2026-01-10,done")
    fails("gantt-timeline-chart-generator", "INVALID_STATUS", data="A,2026-01-01,2026-01-10,maybe")
    sp, sr = svg("sparkline-svg-generator", data="s: 1 2 3\nt: 3 2 1", kind="line")
    assert sr.meta["rows"] == 2 and sp.count("<path") == 2
    wl, _ = svg("sparkline-svg-generator", data="1 -1 1 1 -1", kind="winloss", names=False)
    assert len(rects(wl, "#EF4444")) == 2
    fails("sparkline-svg-generator", "INVALID_COLOR", color="blue")
    k, kr = svg("kpi-summary-card-generator", label="Revenue", value="$10", change="-5", lower_is_better=True)
    assert kr.meta["direction"] == "improving" and "#10B981" in k and "▼" in k
    assert svg("kpi-summary-card-generator", change="-5")[1].meta["direction"] == "worsening"
    fails("kpi-summary-card-generator", "INVALID_COLOR", accent="red")


def test_quick_recommender():
    r = jcall("csv-quick-chart-recommender", data="date,sales\n2026-01-01,5\n2026-01-02,7", result="report")
    assert r["recommendedChart"] == "line" and r["numberSummary"][0]["mean"] == 6.0 and r["rows"] == 2
    assert jcall("csv-quick-chart-recommender", data="cat,v\na,1\nb,2\nc,3", result="report")["recommendedChart"] == "pie"
    assert jcall("csv-quick-chart-recommender", data="cat,v\n" + "\n".join(f"c{i},{i}" for i in range(10)), result="report")["recommendedChart"] == "bar"
    assert jcall("csv-quick-chart-recommender", data="x,y\n1,2\n2,3\n3,5", result="report")["recommendedChart"] == "scatter"
    assert jcall("csv-quick-chart-recommender", data="v\n1\n2\n3\n4", result="report")["recommendedChart"] == "histogram"
    pic = call("csv-quick-chart-recommender", data="cat,v\na,1\nb,2", result="chart", format="svg")
    assert pic.mime == "image/svg+xml" and pic.meta["recommendedChart"] == "pie"
    fails("csv-quick-chart-recommender", "NO_NUMBER_COLUMNS", data="a,b\nx,y\nz,w")


def test_http(call):
    r = call("pie-donut-chart-generator", options={"data": "a,1\nb,2", "format": "svg"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg+xml") and r.content.startswith(b"<svg")
    r = call("csv-quick-chart-recommender", options={"data": "a,b\nx,y", "result": "report"})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "NO_NUMBER_COLUMNS"


# ------------------------------------------------------------------ top-up: tools 15-20
def test_waterfall_known_totals():
    s, r = svg("waterfall-chart-generator", data="Start,100\nA,50\nB,-30", values=True)
    assert r.meta["end"] == "120" and r.meta["totalIncrease"] == "50" and r.meta["totalDecrease"] == "-30" and r.meta["netChange"] == "20"
    assert len(rects(s, "#10B981")) == 1 and len(rects(s, "#EF4444")) == 1 and len(rects(s, "#2563EB")) == 2
    s2, _ = svg("waterfall-chart-generator", data="Start,100\nA,50", total=False)
    assert len(rects(s2, "#2563EB")) == 1
    fails("waterfall-chart-generator", "NOT_ENOUGH_DATA", data="Start,100")
    fails("waterfall-chart-generator", "INVALID_NUMBER", data="a,1\nb,x")


def test_treemap_areas_proportional():
    s, r = svg("treemap-chart-generator", data="a,60\nb,30\nc,10", width=600, height=400)
    areas = sorted((w * h for x, y, w, h, c in rects(s) if c in ("#2563EB", "#F59E0B", "#10B981")), reverse=True)
    assert len(areas) == 3 and abs(areas[0] / areas[1] - 2) < 0.05 and abs(areas[1] / areas[2] - 3) < 0.1
    assert r.meta["items"] == 3 and r.meta["largest"].startswith("a (60.0%)")
    fails("treemap-chart-generator", "NEGATIVE_VALUE", data="a,5\nb,-1")
    fails("treemap-chart-generator", "NOT_ENOUGH_DATA", data="a,0")


def test_stacked_area_100():
    s, r = svg("stacked-area-100-chart-generator", data="Y,A,B\n1,50,50\n2,75,25")
    assert "<path" in s and "biggestGainer" in r.meta and r.meta["biggestGainer"].startswith("A (50.0% to 75.0%)")
    fails("stacked-area-100-chart-generator", "NEGATIVE_STACK", data="Y,A,B\n1,5,-1\n2,1,1")
    fails("stacked-area-100-chart-generator", "ZERO_TOTAL", data="Y,A,B\n1,0,0\n2,1,1")
    fails("stacked-area-100-chart-generator", "NOT_ENOUGH_DATA", data="Y,A,B\n1,1,1")


def test_candlestick_colors_and_validation():
    s, r = svg("candlestick-ohlc-chart-generator", data="d,o,h,l,c\n1,10,15,9,14\n2,14,16,8,9")
    assert r.meta["risingCandles"] == 1 and r.meta["fallingCandles"] == 1 and r.meta["periodChange"] == "-10.00%"
    assert r.meta["highest"] == "16" and r.meta["lowest"] == "8" and '#10B981' in s and '#EF4444' in s
    fails("candlestick-ohlc-chart-generator", "INVALID_OHLC", data="d,o,h,l,c\n1,10,9,8,9")
    fails("candlestick-ohlc-chart-generator", "NOT_ENOUGH_DATA", data="d,o,h\n1,2,3")


def test_lollipop_sort_and_style():
    s, r = svg("dot-plot-lollipop-chart-generator", data="a,3\nb,9\nc,5", sort="desc")
    assert s.index(">b<") < s.index(">c<") < s.index(">a<") and r.meta["highest"] == "b (9)" and r.meta["average"] == "5.67"
    d, _ = svg("dot-plot-lollipop-chart-generator", data="a,3\nb,9", style="dot", sort="none")
    assert d.count("<circle") == 2 and s.count("<line") > d.count("<line")


def test_word_cloud_frequency():
    s, r = svg("word-cloud-frequency-svg-generator", data="apple apple apple banana banana cherry the the the")
    assert r.meta["topWord"] == "apple (3)" and r.meta["uniqueWords"] == 3 and r.meta["totalWords"] == 6
    assert r.meta["frequencyTable"].splitlines()[1] == "2. banana - 2" and ">apple<" in s
    a, _ = svg("word-cloud-frequency-svg-generator", data="the the cat", stopwords=False)
    assert ">the<" in a
    fails("word-cloud-frequency-svg-generator", "NO_WORDS", data="a b c", min_length=3)
    fails("word-cloud-frequency-svg-generator", "EMPTY_INPUT", data=" ")
