"""Category 18: Data Visualization & Chart Tools (cat_charts). 14 chart makers on CairoSVG, numpy and the standard library; vector SVG or high-DPI PNG; no network access."""
from __future__ import annotations

import datetime as dt
import math
import statistics

import numpy as np

from . import xkit
from .chart_common import (MAX_PX, PALETTES, Svg, clip, fnum, look_opts, nice_ticks, numbers_from, out_picture, parse_table, series_table, to_num, w_)
from .xkit import area, boolean, err, num, rep, sel, text, tool

CAT = "chart"
xkit.group_limits(CAT, {
    "compare": "Paste up to 500 rows and 12 columns as CSV, tab separated text or JSON. The picture can be at most 2000 x 1500 pixels (PNG up to 4000 pixels). Everything is drawn on our server; nothing is sent elsewhere.",
    "distribution": "Paste up to 500 rows and 12 columns as CSV, tab separated text or JSON, or up to 5,000 numbers. The picture can be at most 2000 x 1500 pixels. Everything is drawn on our server.",
    "special": "Paste a short list of values or rows. The picture can be at most 2000 x 1500 pixels (PNG up to 4000 pixels). Everything is drawn on our server; nothing is sent elsewhere.",
})
SAMPLE = "Month,Sales,Costs\nJan,120,80\nFeb,150,95\nMar,170,100\nApr,160,110\nMay,210,120"


def _svg(p, desc="") -> Svg:
    return Svg(p["width"], p["height"], p["theme"], p["title"].strip(), p["palette"], desc)


def _frame(s: Svg, vals_min, vals_max, names, *, left=None, bottom=40, ylabel=None, horizontal=False, zero=True):
    """Draws the title, the legend and the value grid. Returns plot box (x0,y0,x1,y1) and a function mapping a value to the value axis."""
    top = s.head()
    if len(names) > 1:
        s.legend(names, top + 8)
        top += 26
    lo, hi = (min(0, vals_min) if zero else vals_min), (max(0, vals_max) if zero else vals_max)
    if hi == lo:
        hi = lo + 1
    ticks = nice_ticks(lo, hi, 5)
    lo, hi = min(lo, ticks[0]), max(hi, ticks[-1])
    lw = left or max(w_(fnum(t), 11) for t in ticks) + 16
    x0, x1, y0, y1 = lw + 10, s.w - 20, top + 8, s.h - bottom
    if x1 - x0 < 40 or y1 - y0 < 40:
        raise err("PICTURE_TOO_SMALL", "The picture is too small for this chart. Make it larger.")
    if horizontal:
        f = lambda v: x0 + (v - lo) / (hi - lo) * (x1 - x0)
        for t in ticks:
            s.line(f(t), y0, f(t), y1, s.t["grid"])
            s.text(f(t), y1 + 16, fnum(t), 11, "middle", s.t["muted"])
        s.line(x0, y0, x0, y1, s.t["axis"])
    else:
        f = lambda v: y1 - (v - lo) / (hi - lo) * (y1 - y0)
        for t in ticks:
            s.line(x0, f(t), x1, f(t), s.t["grid"])
            s.text(x0 - 8, f(t) + 4, fnum(t), 11, "end", s.t["muted"])
        s.line(x0, y1, x1, y1, s.t["axis"])
    return (x0, y0, x1, y1), f, (lo, hi)


# ------------------------------------------------------------------ 1
@tool(CAT, "bar-chart-generator", "compare", "Bar Chart Generator", "ឧបករណ៍បង្កើតតារាងរបារ",
      "Make a vertical or horizontal bar chart, grouped or stacked, from pasted CSV or JSON, as a sharp SVG or a PNG picture.",
      "បង្កើតតារាងរបារបញ្ឈរ ឬផ្ដេក ជាក្រុម ឬជង់ពី CSV ឬ JSON ដែលបិទភ្ជាប់ ជា SVG ច្បាស់ ឬរូបភាព PNG។",
      [area("data", "Data (first column = labels, other columns = numbers)", SAMPLE), sel("orientation", "Direction", "vertical", [("vertical", "Vertical"), ("horizontal", "Horizontal")]),
       sel("mode", "Several series", "grouped", [("grouped", "Side by side"), ("stacked", "Stacked")]), boolean("values", "Show the numbers on the bars", True)] + look_opts(800, 500))
def bar_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    n, k = len(cats), len(names)
    stacked = p["mode"] == "stacked" and k > 1
    if stacked and any(v < 0 for row in mat for v in row):
        raise err("NEGATIVE_STACK", "Stacked bars cannot hold negative numbers. Use side by side.")
    totals = [sum(mat[j][i] for j in range(k)) for i in range(n)]
    vmax = max(totals) if stacked else max(max(r) for r in mat)
    vmin = 0 if stacked else min(min(r) for r in mat)
    horiz = p["orientation"] == "horizontal"
    s = _svg(p, f"Bar chart of {', '.join(names)} across {n} categories")
    lab_w = min(160, max(w_(c, 11) for c in cats) + 12)
    if horiz:
        (x0, y0, x1, y1), f, _ = _frame(s, vmin, vmax, names, left=lab_w, bottom=34, horizontal=True)
        band = (y1 - y0) / n
        for i, c in enumerate(cats):
            yc = y0 + band * i
            s.text(x0 - 8, yc + band / 2 + 4, clip(c, 11, lab_w - 8), 11, "end", s.t["muted"])
            bw = band * 0.7 / (1 if stacked else k)
            acc = 0.0
            for j in range(k):
                v = mat[j][i]
                if stacked:
                    s.rect(f(acc), yc + band * 0.15, f(acc + v) - f(acc), bw, s.color(j), 2)
                    acc += v
                else:
                    a, b = sorted((f(0), f(v)))
                    s.rect(a, yc + band * 0.15 + bw * j, b - a, bw * 0.92, s.color(j), 2)
                    if p["values"]:
                        s.text(b + 4 if v >= 0 else a - 4, yc + band * 0.15 + bw * j + bw * 0.62, fnum(v), 10, "start" if v >= 0 else "end", s.t["muted"])
            if stacked and p["values"]:
                s.text(f(acc) + 4, yc + band / 2 + 4, fnum(acc), 10, "start", s.t["muted"])
    else:
        (x0, y0, x1, y1), f, _ = _frame(s, vmin, vmax, names, bottom=44)
        band = (x1 - x0) / n
        rot = band < max(w_(c, 11) for c in cats) + 6
        for i, c in enumerate(cats):
            xc = x0 + band * i
            if rot:
                s.text(xc + band / 2, y1 + 14, clip(c, 11, 70), 11, "end", s.t["muted"], rotate=-35)
            else:
                s.text(xc + band / 2, y1 + 16, clip(c, 11, band - 4), 11, "middle", s.t["muted"])
            bw = band * 0.7 / (1 if stacked else k)
            acc = 0.0
            for j in range(k):
                v = mat[j][i]
                if stacked:
                    s.rect(xc + band * 0.15, f(acc + v), bw, f(acc) - f(acc + v), s.color(j), 2)
                    acc += v
                else:
                    a, b = sorted((f(0), f(v)))
                    s.rect(xc + band * 0.15 + bw * j, a, bw * 0.92, b - a, s.color(j), 2)
                    if p["values"] and bw > 18:
                        s.text(xc + band * 0.15 + bw * j + bw * 0.46, a - 4 if v >= 0 else b + 12, fnum(v), 10, "middle", s.t["muted"])
            if stacked and p["values"] and bw > 18:
                s.text(xc + band / 2, f(acc) - 4, fnum(acc), 10, "middle", s.t["muted"])
    return out_picture(p, s.render(), "bar-chart", limits, {"categories": n, "series": k, "tallestBar": fnum(vmax), "mode": "stacked" if stacked else "grouped"})


# ------------------------------------------------------------------ 2
@tool(CAT, "line-area-chart-generator", "compare", "Line & Area Chart Generator", "ឧបករណ៍បង្កើតតារាងបន្ទាត់ និងតំបន់",
      "Draw a multi-series line or shaded area chart with markers and grid lines from pasted CSV or JSON.",
      "គូរតារាងបន្ទាត់ ឬតំបន់ដែលមានស្រមោលច្រើនស៊េរី ជាមួយសញ្ញា និងបន្ទាត់ក្រឡាចត្រង្គ ពី CSV ឬ JSON ដែលបិទភ្ជាប់។",
      [area("data", "Data (first column = labels, other columns = numbers)", SAMPLE), sel("kind", "Style", "line", [("line", "Lines"), ("area", "Shaded areas")]), boolean("markers", "Show markers", True), boolean("smooth", "Smooth the lines", False)]
      + look_opts(800, 500))
def line_area_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    n, k = len(cats), len(names)
    s = _svg(p, f"{p['kind']} chart of {', '.join(names)}")
    allv = [v for r in mat for v in r]
    (x0, y0, x1, y1), f, (lo, hi) = _frame(s, min(allv), max(allv), names, bottom=44, zero=p["kind"] == "area")
    xs = [x0 + (x1 - x0) * (0.5 if n == 1 else i / (n - 1)) * (1 if n > 1 else 1) for i in range(n)]
    step = max(1, math.ceil(n / max(2, int((x1 - x0) / (max(w_(c, 11) for c in cats) + 14)))))
    for i, c in enumerate(cats):
        if i % step == 0:
            s.text(xs[i], y1 + 16, clip(c, 11, 90), 11, "middle", s.t["muted"])
    for j in range(k):
        pts = [(xs[i], f(mat[j][i])) for i in range(n)]
        if p["smooth"] and n > 2:
            d = f"M{pts[0][0]:.2f},{pts[0][1]:.2f}"
            for a, b in zip(pts, pts[1:]):
                mx = (a[0] + b[0]) / 2
                d += f" C{mx:.2f},{a[1]:.2f} {mx:.2f},{b[1]:.2f} {b[0]:.2f},{b[1]:.2f}"
        else:
            d = "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in pts)
        if p["kind"] == "area":
            s.path(d + f" L{pts[-1][0]:.2f},{f(max(lo, min(0, hi))):.2f} L{pts[0][0]:.2f},{f(max(lo, min(0, hi))):.2f} Z", s.color(j), opacity=0.25 if k > 1 else 0.35)
        s.path(d, "none", s.color(j), 2.5)
        if p["markers"]:
            for x, y in pts:
                s.circle(x, y, 3.5, s.color(j), s.t["bg"])
    return out_picture(p, s.render(), "line-chart", limits, {"points": n, "series": k, "highest": fnum(max(allv)), "lowest": fnum(min(allv))})


# ------------------------------------------------------------------ 3
def _arc(cx, cy, r0, r1, a0, a1):
    large = 1 if a1 - a0 > math.pi else 0
    p = lambda r, a: (cx + r * math.sin(a), cy - r * math.cos(a))
    x0, y0 = p(r1, a0)
    x1, y1 = p(r1, a1)
    d = f"M{x0:.2f},{y0:.2f} A{r1:.2f},{r1:.2f} 0 {large} 1 {x1:.2f},{y1:.2f}"
    if r0 > 0:
        x2, y2 = p(r0, a1)
        x3, y3 = p(r0, a0)
        return d + f" L{x2:.2f},{y2:.2f} A{r0:.2f},{r0:.2f} 0 {large} 0 {x3:.2f},{y3:.2f} Z"
    return d + f" L{cx:.2f},{cy:.2f} Z"


@tool(CAT, "pie-donut-chart-generator", "compare", "Pie & Donut Chart Generator", "ឧបករណ៍បង្កើតតារាងរង្វង់ និង Donut",
      "Create a pie or donut chart with percentages, a legend and your choice of colours from label and value rows.",
      "បង្កើតតារាងរង្វង់ ឬ donut ជាមួយភាគរយ ពណ៌ពន្យល់ និងពណ៌តាមជម្រើសពីជួរស្លាក និងតម្លៃ។",
      [area("data", "Data (label, value)", "Rent,1200\nFood,450\nTransport,150\nFun,200\nSavings,300"), sel("kind", "Style", "donut", [("pie", "Pie"), ("donut", "Donut")]), boolean("percent", "Show percentages", True)] + look_opts(640, 460))
def pie_donut_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    vals = mat[0]
    if any(v < 0 for v in vals):
        raise err("NEGATIVE_VALUE", "A pie chart cannot show negative values.")
    tot = sum(vals)
    if tot <= 0:
        raise err("NO_TOTAL", "The values add up to zero, so there is nothing to draw.")
    if len(vals) > 24:
        raise err("TOO_MANY_SLICES", "A pie chart can show at most 24 slices.")
    s = _svg(p, f"{p['kind']} chart of {len(vals)} parts")
    top = s.head()
    legend_w = min(280, max(w_(f"{c} (100.0%)", 12) for c in cats) + 44)
    cx, cy = (s.w - legend_w) / 2, top + (s.h - top) / 2
    r = max(20, min((s.w - legend_w) / 2, (s.h - top) / 2) - 18)
    inner = r * 0.55 if p["kind"] == "donut" else 0
    a, rows = 0.0, []
    for i, v in enumerate(vals):
        if v == 0:
            continue
        sweep = v / tot * 2 * math.pi
        if sweep >= 2 * math.pi - 1e-9:
            s.circle(cx, cy, r, s.color(i))
            if inner:
                s.circle(cx, cy, inner, s.t["bg"])
        else:
            s.path(_arc(cx, cy, inner, r, a, a + sweep), s.color(i), s.t["bg"], 1.5, join=True)
        if p["percent"] and sweep > 0.28:
            mid = a + sweep / 2
            rr = (r + inner) / 2 if inner else r * 0.65
            s.text(cx + rr * math.sin(mid), cy - rr * math.cos(mid) + 4, f"{v / tot * 100:.1f}%", 12, "middle", "#FFFFFF", "bold")
        a += sweep
        rows.append((cats[i], v / tot * 100))
    ly = top + 14
    lx = s.w - legend_w + 6
    for i, c in enumerate(cats):
        s.rect(lx, ly - 9, 12, 12, s.color(i), 2)
        s.text(lx + 18, ly + 2, clip(f"{c} ({vals[i] / tot * 100:.1f}%)", 12, legend_w - 30), 12, fill=s.t["muted"])
        ly += 20
    big = max(rows, key=lambda r: r[1])
    return out_picture(p, s.render(), "pie-chart", limits, {"slices": len(rows), "total": fnum(tot), "largestSlice": f"{big[0]} ({big[1]:.1f}%)"})


# ------------------------------------------------------------------ 4
@tool(CAT, "scatter-bubble-plot-generator", "distribution", "Scatter & Bubble Plot Generator", "ឧបករណ៍បង្កើតគ្រោង Scatter និង Bubble",
      "Plot X/Y points as a scatter chart, or add a size column for a bubble plot, with an optional linear trend line and its R squared.",
      "គូរចំណុច X/Y ជា scatter ឬបន្ថែមជួរទំហំសម្រាប់ bubble ជាមួយបន្ទាត់និន្នាការលីនេអ៊ែរ និង R ការ៉េ។",
      [area("data", "Data (x, y and optionally size)", "x,y,size\n1,2.1,10\n2,3.9,20\n3,6.2,15\n4,7.8,30\n5,10.1,25\n6,12.2,12"), boolean("trend", "Draw a linear trend line", True), boolean("labels", "Show the axis names", True)] + look_opts(720, 480))
def scatter_bubble_plot_generator(p, files_in, limits):
    heads, rows = parse_table(p["data"], min_cols=2)
    xs = [to_num(r[0], f" in row {i + 1}") for i, r in enumerate(rows)]
    ys = [to_num(r[1], f" in row {i + 1}") for i, r in enumerate(rows)]
    sizes = [to_num(r[2], f" in row {i + 1}") for i, r in enumerate(rows)] if len(heads) > 2 else None
    if sizes and any(v < 0 for v in sizes):
        raise err("NEGATIVE_VALUE", "Bubble sizes cannot be negative.")
    if len(xs) < 2 and p["trend"]:
        raise err("NOT_ENOUGH_DATA", "A trend line needs at least 2 points.")
    s = _svg(p, f"Scatter plot of {len(xs)} points")
    (x0, y0, x1, y1), fy, _ = _frame(s, min(ys), max(ys), [], bottom=50, zero=False)
    xt = nice_ticks(min(xs), max(xs), 6)
    xlo, xhi = min(xt[0], min(xs)), max(xt[-1], max(xs))
    xhi = xlo + 1 if xhi == xlo else xhi
    fx = lambda v: x0 + (v - xlo) / (xhi - xlo) * (x1 - x0)
    for t in xt:
        if xlo <= t <= xhi:
            s.line(fx(t), y0, fx(t), y1, s.t["grid"])
            s.text(fx(t), y1 + 16, fnum(t), 11, "middle", s.t["muted"])
    if p["labels"]:
        s.text((x0 + x1) / 2, s.h - 8, clip(heads[0], 12, x1 - x0), 12, "middle", s.t["muted"])
        s.text(14, (y0 + y1) / 2, clip(heads[1], 12, y1 - y0), 12, "middle", s.t["muted"], rotate=-90)
    smax = max(sizes) if sizes and max(sizes) > 0 else 1
    for i, (x, y) in enumerate(zip(xs, ys)):
        s.circle(fx(x), fy(y), 5 if not sizes else 4 + 22 * math.sqrt(sizes[i] / smax), s.color(0), s.t["bg"], 0.65 if sizes else 0.9)
    meta = {"points": len(xs)}
    if p["trend"] and len(set(xs)) > 1:
        m, b = np.polyfit(xs, ys, 1)
        pred = [m * x + b for x in xs]
        ss_res = sum((y - q) ** 2 for y, q in zip(ys, pred))
        ss_tot = sum((y - statistics.fmean(ys)) ** 2 for y in ys)
        r2 = 1 - ss_res / ss_tot if ss_tot else 1.0
        s.line(fx(min(xs)), fy(m * min(xs) + b), fx(max(xs)), fy(m * max(xs) + b), s.color(3), 2, "6 4")
        meta.update({"slope": round(float(m), 6), "intercept": round(float(b), 6), "rSquared": round(float(r2), 6)})
    return out_picture(p, s.render(), "scatter-plot" if not sizes else "bubble-plot", limits, meta)


# ------------------------------------------------------------------ 5
@tool(CAT, "histogram-distribution-chart", "distribution", "Histogram & Distribution Chart", "ឧបករណ៍បង្កើត Histogram និងការចែកចាយ",
      "Draw a histogram with an automatic or custom number of bins and mark the mean and median.",
      "គូរ histogram ដែលមានចំនួន bin ស្វ័យប្រវត្តិ ឬផ្ទាល់ខ្លួន ហើយសម្គាល់មធ្យម និងមេដ្យាន។",
      [area("data", "Numbers (separated by commas, spaces or new lines)", "2 3 3 4 4 4 5 5 5 5 6 6 6 7 7 8 9 12"), num("bins", "Number of bins (0 = automatic)", 0, 0, 100), boolean("markers", "Mark the mean and median", True)] + look_opts(720, 460))
def histogram_distribution_chart(p, files_in, limits):
    vals = numbers_from(p["data"], "numbers", 2)
    arr = np.array(vals, dtype=float)
    counts, edges = np.histogram(arr, bins=p["bins"] if p["bins"] else "auto")
    if len(counts) > 100:
        counts, edges = np.histogram(arr, bins=100)
    s = _svg(p, f"Histogram of {len(vals)} numbers")
    (x0, y0, x1, y1), fy, _ = _frame(s, 0, float(counts.max()), [], bottom=44)
    lo, hi = float(edges[0]), float(edges[-1])
    fx = lambda v: x0 + (v - lo) / (hi - lo) * (x1 - x0)
    for i, c in enumerate(counts):
        s.rect(fx(edges[i]) + 0.5, fy(c), max(1, fx(edges[i + 1]) - fx(edges[i]) - 1), fy(0) - fy(c), s.color(0))
    for t in nice_ticks(lo, hi, 6):
        if lo <= t <= hi:
            s.text(fx(t), y1 + 16, fnum(t), 11, "middle", s.t["muted"])
    mean, med = float(arr.mean()), float(np.median(arr))
    if p["markers"]:
        s.line(fx(mean), y0, fx(mean), y1, s.color(3), 2, "6 4")
        s.line(fx(med), y0, fx(med), y1, s.color(2), 2, "2 3")
        s.legend([f"Mean {fnum(mean)}", f"Median {fnum(med)}"], s.h - 8, x0=x0, colors=[s.color(3), s.color(2)])
    return out_picture(p, s.render(), "histogram", limits, {"values": len(vals), "bins": int(len(counts)), "mean": round(mean, 6), "median": round(med, 6), "min": float(arr.min()), "max": float(arr.max()), "stdDev": round(float(arr.std(ddof=1)), 6)})


# ------------------------------------------------------------------ 6
@tool(CAT, "box-whisker-plot-generator", "distribution", "Box & Whisker Plot Generator", "ឧបករណ៍បង្កើត Box Plot",
      "Draw box plots with minimum, Q1, median, Q3, maximum and outliers across several groups from columns of numbers.",
      "គូរ box plot ដែលមានអប្បបរមា Q1 មេដ្យាន Q3 អតិបរមា និងតម្លៃខុសប្រក្រតីឆ្លងកាត់ក្រុមជាច្រើនពីជួរលេខ។",
      [area("data", "Data (each column is a group, with a header row)", "Team A,Team B,Team C\n12,20,15\n14,22,18\n15,25,19\n18,27,21\n19,30,22\n21,31,40\n25,33,24"), boolean("outliers", "Show outliers", True)] + look_opts(720, 480))
def box_whisker_plot_generator(p, files_in, limits):
    heads, rows = parse_table(p["data"], header=True, min_cols=1)
    groups = []
    for j, h in enumerate(heads):
        col = [to_num(r[j], f" in column '{h}'") for r in rows if str(r[j]).strip() != ""]
        if len(col) < 2:
            raise err("NOT_ENOUGH_DATA", f"Group '{h}' needs at least 2 numbers.")
        groups.append((h, np.array(col)))
    stats = []
    for h, a in groups:
        q1, med, q3 = (float(x) for x in np.percentile(a, [25, 50, 75]))
        iqr = q3 - q1
        inside = a[(a >= q1 - 1.5 * iqr) & (a <= q3 + 1.5 * iqr)]
        stats.append({"group": h, "min": float(inside.min()), "q1": q1, "median": med, "q3": q3, "max": float(inside.max()), "outliers": [float(v) for v in a if v < q1 - 1.5 * iqr or v > q3 + 1.5 * iqr]})
    s = _svg(p, f"Box plots of {len(groups)} groups")
    allv = [v for _, a in groups for v in a] if p["outliers"] else [st[k] for st in stats for k in ("min", "max")]
    (x0, y0, x1, y1), f, _ = _frame(s, min(allv), max(allv), [], bottom=40, zero=False)
    band = (x1 - x0) / len(stats)
    for i, st in enumerate(stats):
        cx, bw = x0 + band * (i + 0.5), min(60, band * 0.5)
        c = s.color(i)
        s.line(cx, f(st["max"]), cx, f(st["min"]), s.t["fg"], 1.5)
        for v in (st["min"], st["max"]):
            s.line(cx - bw / 4, f(v), cx + bw / 4, f(v), s.t["fg"], 1.5)
        s.rect(cx - bw / 2, f(st["q3"]), bw, max(1, f(st["q1"]) - f(st["q3"])), c, 3, opacity=0.8)
        s.line(cx - bw / 2, f(st["median"]), cx + bw / 2, f(st["median"]), s.t["bg"], 3)
        if p["outliers"]:
            for v in st["outliers"]:
                s.circle(cx, f(v), 3.5, "none", c)
        s.text(cx, y1 + 18, clip(st["group"], 12, band - 6), 12, "middle", s.t["muted"])
    best = max(stats, key=lambda x: x["median"])
    return out_picture(p, s.render(), "box-plot", limits, {"groups": len(stats), "highestMedian": f"{best['group']} ({best['median']:g})", "outliers": sum(len(x["outliers"]) for x in stats),
                                                        "firstGroupQ1": stats[0]["q1"], "firstGroupMedian": stats[0]["median"], "firstGroupQ3": stats[0]["q3"]})


# ------------------------------------------------------------------ 7
@tool(CAT, "radar-spider-chart-generator", "compare", "Radar & Spider Chart Generator", "ឧបករណ៍បង្កើតតារាង Radar",
      "Compare 1 to 5 profiles on 3 or more axes with a polygon radar chart, with optional fill and your own maximum.",
      "ប្រៀបធៀបទម្រង់ ១ ដល់ ៥ លើអ័ក្ស ៣ ឬច្រើនដោយតារាង radar ពហុកោណ ជាមួយការបំពេញ និងអតិបរមាផ្ទាល់ខ្លួន។",
      [area("data", "Data (first column = axis names, other columns = profiles)", "Axis,Alice,Bob\nSpeed,8,6\nPower,6,9\nSkill,9,7\nStamina,7,5\nTeamwork,5,8"), num("max_value", "Highest value (0 = automatic)", 0, 0, 1000000), boolean("fill", "Fill the shapes", True)] + look_opts(560, 520))
def radar_spider_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    if len(cats) < 3:
        raise err("NOT_ENOUGH_DATA", "A radar chart needs at least 3 axes (rows).")
    if len(cats) > 16 or len(names) > 5:
        raise err("TOO_MUCH_DATA", "A radar chart can show at most 16 axes and 5 profiles.")
    if any(v < 0 for r in mat for v in r):
        raise err("NEGATIVE_VALUE", "A radar chart cannot show negative values.")
    mx = p["max_value"] or max(max(r) for r in mat) or 1
    ticks = nice_ticks(0, mx, 4)
    mx = ticks[-1] if not p["max_value"] else mx
    s = _svg(p, f"Radar chart of {len(names)} profiles on {len(cats)} axes")
    top = s.head()
    if len(names) > 1:
        s.legend(names, top + 8)
        top += 22
    cx, cy = s.w / 2, top + (s.h - top) / 2
    R = max(30, min(s.w / 2 - 80, (s.h - top) / 2 - 28))
    n = len(cats)
    pt = lambda i, v: (cx + R * v / mx * math.sin(2 * math.pi * i / n), cy - R * v / mx * math.cos(2 * math.pi * i / n))
    for t in ticks[1:]:
        s.path("M" + " L".join(f"{pt(i, t)[0]:.2f},{pt(i, t)[1]:.2f}" for i in range(n)) + " Z", "none", s.t["grid"], 1)
    for i, c in enumerate(cats):
        x, y = pt(i, mx)
        s.line(cx, cy, x, y, s.t["grid"])
        lx, ly = pt(i, mx * 1.1)
        s.text(lx, ly + 4, clip(c, 12, 90), 12, "middle" if abs(lx - cx) < 8 else ("start" if lx > cx else "end"), s.t["muted"])
    for j in range(len(names)):
        d = "M" + " L".join(f"{pt(i, mat[j][i])[0]:.2f},{pt(i, mat[j][i])[1]:.2f}" for i in range(n)) + " Z"
        if p["fill"]:
            s.path(d, s.color(j), opacity=0.2)
        s.path(d, "none", s.color(j), 2.5)
        for i in range(n):
            s.circle(*pt(i, mat[j][i]), 3.5, s.color(j))
    return out_picture(p, s.render(), "radar-chart", limits, {"axes": n, "profiles": len(names), "scaleMaximum": fnum(mx)})


# ------------------------------------------------------------------ 8
_SCALES = {"blue": ["#EFF6FF", "#93C5FD", "#1D4ED8", "#1E3A8A"], "red": ["#FEF2F2", "#FCA5A5", "#DC2626", "#7F1D1D"], "green": ["#F0FDF4", "#86EFAC", "#16A34A", "#14532D"],
           "viridis": ["#440154", "#3B528B", "#21908C", "#5DC863", "#FDE725"], "diverging": ["#2563EB", "#BFDBFE", "#F3F4F6", "#FCA5A5", "#DC2626"]}


def _lerp_color(stops, t):
    t = min(1, max(0, t))
    x = t * (len(stops) - 1)
    i = min(int(x), len(stops) - 2)
    a, b = stops[i], stops[i + 1]
    f = x - i
    ca, cb = [int(a[k:k + 2], 16) for k in (1, 3, 5)], [int(b[k:k + 2], 16) for k in (1, 3, 5)]
    return "#%02X%02X%02X" % tuple(round(ca[k] + (cb[k] - ca[k]) * f) for k in range(3))


def _lum(hexc):
    r, g, b = (int(hexc[k:k + 2], 16) for k in (1, 3, 5))
    return 0.299 * r + 0.587 * g + 0.114 * b


@tool(CAT, "heatmap-matrix-chart-generator", "distribution", "Heatmap Matrix Chart Generator", "ឧបករណ៍បង្កើត Heatmap",
      "Turn a table of numbers into a heatmap with a colour scale, row and column labels and the value in every cell.",
      "បម្លែងតារាងលេខទៅជា heatmap ជាមួយមាត្រដ្ឋានពណ៌ ស្លាកជួរដេក និងជួរឈរ និងតម្លៃក្នុងក្រឡានីមួយៗ។",
      [area("data", "Matrix (header row, first column = row names)", "Day,Morning,Noon,Evening\nMon,12,30,45\nTue,15,28,50\nWed,20,35,40\nThu,8,25,60\nFri,30,40,70"), sel("colors", "Colour scale", "blue", [(k, k.capitalize()) for k in _SCALES]),
       boolean("cells", "Write the number in each cell", True)] + look_opts(720, 480))
def heatmap_matrix_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"], "matrix")
    if len(cats) * len(names) > 2500:
        raise err("TOO_MUCH_DATA", "The matrix has more than 2,500 cells.")
    allv = [v for r in mat for v in r]
    lo, hi = min(allv), max(allv)
    stops = _SCALES[p["colors"]]
    s = _svg(p, f"Heatmap with {len(cats)} rows and {len(names)} columns")
    top = s.head() + 22
    lab_w = min(150, max(w_(c, 11) for c in cats) + 14)
    x0, y0, x1, y1 = lab_w + 8, top, s.w - 70, s.h - 14
    cw, ch = (x1 - x0) / len(names), (y1 - y0) / len(cats)
    if cw < 8 or ch < 6:
        raise err("PICTURE_TOO_SMALL", "The picture is too small for this many cells. Make it larger.")
    for j, n in enumerate(names):
        s.text(x0 + cw * (j + 0.5), y0 - 8, clip(n, 11, cw - 2), 11, "middle", s.t["muted"])
    for i, c in enumerate(cats):
        s.text(x0 - 8, y0 + ch * (i + 0.5) + 4, clip(c, 11, lab_w - 6), 11, "end", s.t["muted"])
        for j in range(len(names)):
            v = mat[j][i]
            col = _lerp_color(stops, (v - lo) / (hi - lo) if hi > lo else 0.5)
            s.rect(x0 + cw * j, y0 + ch * i, cw - 1, ch - 1, col)
            if p["cells"] and cw > 28 and ch > 14:
                s.text(x0 + cw * (j + 0.5), y0 + ch * (i + 0.5) + 4, fnum(v), 11, "middle", "#FFFFFF" if _lum(col) < 140 else "#111827")
    for k in range(40):
        s.rect(s.w - 52, y0 + (y1 - y0) * (1 - (k + 1) / 40), 14, (y1 - y0) / 40 + 0.5, _lerp_color(stops, k / 39))
    s.text(s.w - 34, y0 + 8, fnum(hi), 11, fill=s.t["muted"])
    s.text(s.w - 34, y1, fnum(lo), 11, fill=s.t["muted"])
    return out_picture(p, s.render(), "heatmap", limits, {"rows": len(cats), "columns": len(names), "lowest": fnum(lo), "highest": fnum(hi)})


# ------------------------------------------------------------------ 9
@tool(CAT, "funnel-chart-generator", "special", "Funnel Chart Generator", "ឧបករណ៍បង្កើតតារាង Funnel",
      "Draw a conversion funnel from stage names and counts, with the step-to-step drop-off percentage between stages.",
      "គូរ funnel បម្លែងពីឈ្មោះដំណាក់កាល និងចំនួន ជាមួយភាគរយធ្លាក់ចុះរវាងដំណាក់កាលនីមួយៗ។",
      [area("data", "Stages (name, count), from the top of the funnel", "Visitors,10000\nSign-ups,2400\nTrials,900\nPaying,310"), boolean("dropoff", "Show drop-off between stages", True)] + look_opts(640, 460))
def funnel_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    vals = mat[0]
    if len(vals) < 2 or any(v < 0 for v in vals) or vals[0] <= 0:
        raise err("INVALID_FUNNEL", "A funnel needs at least 2 stages, no negative numbers and a first stage above zero.")
    if len(vals) > 12:
        raise err("TOO_MANY_STAGES", "A funnel can show at most 12 stages.")
    s = _svg(p, f"Funnel with {len(vals)} stages")
    top = s.head()
    area_h, W = s.h - top - 12, s.w - 40
    bh = area_h / len(vals)
    cx = s.w / 2
    rows, worst = [], (0.0, "")
    for i, v in enumerate(vals):
        w1 = max(72, W * 0.62 * v / vals[0])
        w2 = max(72, W * 0.62 * (vals[i + 1] if i + 1 < len(vals) else v) / vals[0])
        y = top + bh * i
        s.path(f"M{cx - w1 / 2:.2f},{y:.2f} L{cx + w1 / 2:.2f},{y:.2f} L{cx + w2 / 2:.2f},{y + bh - 3:.2f} L{cx - w2 / 2:.2f},{y + bh - 3:.2f} Z", s.color(i))
        s.text(cx, y + bh / 2 + 2, f"{fnum(v)}", 14, "middle", "#FFFFFF", "bold")
        s.text(40 if False else 20, y + bh / 2 + 4, clip(cats[i], 12, (W - W * 0.62) / 2 + 40), 12, "start", s.t["fg"])
        if i:
            drop = (1 - v / vals[i - 1]) * 100 if vals[i - 1] else 0
            rows.append(drop)
            if drop > worst[0]:
                worst = (drop, f"{cats[i - 1]} to {cats[i]}")
            if p["dropoff"]:
                s.text(s.w - 20, y - 2, f"-{drop:.1f}%", 12, "end", s.color(3), "bold")
    return out_picture(p, s.render(), "funnel-chart", limits, {"stages": len(vals), "overallConversion": f"{vals[-1] / vals[0] * 100:.2f}%", "biggestDropOff": f"{worst[1]} (-{worst[0]:.1f}%)", "firstStep": f"{cats[0]} to {cats[1]}: -{rows[0]:.1f}%"})


# ------------------------------------------------------------------ 10
@tool(CAT, "gauge-kpi-meter-generator", "special", "Gauge & KPI Meter Generator", "ឧបករណ៍បង្កើត Gauge KPI",
      "Draw a semi-circular KPI gauge with coloured threshold zones, a needle and an optional target mark.",
      "គូរ gauge KPI ពាក់កណ្តាលរង្វង់ជាមួយតំបន់ដែនកំណត់ពណ៌ ម្ជុល និងសញ្ញាគោលដៅ។",
      [num("value", "Value", 72, -1000000000, 1000000000), num("minimum", "Lowest value", 0, -1000000000, 1000000000), num("maximum", "Highest value", 100, -1000000000, 1000000000), text("target", "Target (empty = none)", "85", "85", "85"),
       num("warn", "Amber zone starts at (% of range)", 50, 0, 100), num("good", "Green zone starts at (% of range)", 80, 0, 100), text("label", "Label", "Customer satisfaction", "Label", "Customer satisfaction"), text("unit", "Unit", "%", "%", "%")] + look_opts(560, 340))
def gauge_kpi_meter_generator(p, files_in, limits):
    lo, hi, v = p["minimum"], p["maximum"], p["value"]
    if hi <= lo:
        raise err("INVALID_RANGE", "The highest value must be above the lowest value.")
    if p["warn"] >= p["good"]:
        raise err("INVALID_ZONES", "The green zone must start after the amber zone.")
    tgt = None
    if p["target"].strip():
        tgt = to_num(p["target"])
    s = _svg(p, f"Gauge showing {v} on a scale of {lo} to {hi}")
    top = s.head()
    cx = s.w / 2
    R = max(40, min(s.w / 2 - 80, s.h - top - 100))
    cy = top + R + 14
    frac = lambda x: min(1, max(0, (x - lo) / (hi - lo)))
    ang = lambda fr: -math.pi / 2 + fr * math.pi
    zones = [(0, p["warn"] / 100, "#EF4444"), (p["warn"] / 100, p["good"] / 100, "#F59E0B"), (p["good"] / 100, 1, "#10B981")]
    for a, b, c in zones:
        s.path(_arc(cx, cy, R * 0.68, R, ang(a), ang(b)), c, s.t["bg"], 1.5)
    fr = frac(v)
    nx, ny = cx + R * 0.86 * math.sin(ang(fr)), cy - R * 0.86 * math.cos(ang(fr))
    s.line(cx, cy, nx, ny, s.t["fg"], 4)
    s.circle(cx, cy, 9, s.t["fg"])
    if tgt is not None:
        tf = frac(tgt)
        s.line(cx + R * 0.62 * math.sin(ang(tf)), cy - R * 0.62 * math.cos(ang(tf)), cx + R * 1.06 * math.sin(ang(tf)), cy - R * 1.06 * math.cos(ang(tf)), s.t["fg"], 3)
        s.text(cx + R * 1.12 * math.sin(ang(tf)), cy - R * 1.12 * math.cos(ang(tf)) + 4, f"Target {fnum(tgt)}", 11, "start" if tf > 0.5 else "end", s.t["muted"])
    s.text(cx - R * 0.84, cy + 18, fnum(lo), 11, "middle", s.t["muted"])
    s.text(cx + R * 0.84, cy + 18, fnum(hi), 11, "middle", s.t["muted"])
    unit = p["unit"].strip()
    s.text(cx, cy + 42, f"{fnum(v)}{unit}", 26, "middle", weight="bold")
    if p["label"].strip():
        s.text(cx, min(cy + 66, s.h - 6), clip(p["label"].strip(), 13, s.w - 30), 13, "middle", s.t["muted"])
    zone = "green" if fr * 100 >= p["good"] else "amber" if fr * 100 >= p["warn"] else "red"
    return out_picture(p, s.render(), "gauge", limits, {"value": fnum(v), "percentOfRange": f"{fr * 100:.1f}%", "zone": zone, **({"vsTarget": f"{(v - tgt):+g}"} if tgt is not None else {})})


# ------------------------------------------------------------------ 11
_STATUS = {"planned": "#9CA3AF", "in-progress": "#2563EB", "done": "#10B981", "blocked": "#EF4444"}


@tool(CAT, "gantt-timeline-chart-generator", "special", "Gantt Timeline Chart Generator", "ឧបករណ៍បង្កើតតារាង Gantt",
      "Draw a Gantt chart from tasks with start and end dates and a status colour for planned, in progress, done or blocked work.",
      "គូរតារាង Gantt ពីកិច្ចការដែលមានកាលបរិច្ឆេទចាប់ផ្តើម និងបញ្ចប់ និងពណ៌ស្ថានភាពសម្រាប់ការងារគ្រោងទុក កំពុងធ្វើ រួចរាល់ ឬជាប់គាំង។",
      [area("data", "Tasks (task, start, end, status)", "Research,2026-01-05,2026-01-16,done\nDesign,2026-01-12,2026-02-02,in-progress\nBuild,2026-02-01,2026-03-13,planned\nLaunch,2026-03-16,2026-03-20,blocked"), boolean("grid", "Show week lines", True)] + look_opts(860, 420))
def gantt_timeline_chart_generator(p, files_in, limits):
    heads, rows = parse_table(p["data"], header=False if "," in p["data"].splitlines()[0] and not p["data"].lower().startswith("task") else None, min_cols=3)
    tasks = []
    for i, r in enumerate(rows):
        try:
            a, b = dt.date.fromisoformat(str(r[1]).strip()), dt.date.fromisoformat(str(r[2]).strip())
        except ValueError:
            raise err("INVALID_DATE", f"Row {i + 1}: the dates must be real dates like 2026-01-31.") from None
        if b < a:
            raise err("INVALID_DATES", f"Row {i + 1} ('{str(r[0])[:30]}') ends before it starts.")
        st = str(r[3]).strip().lower().replace(" ", "-") if len(r) > 3 and str(r[3]).strip() else "planned"
        if st not in _STATUS:
            raise err("INVALID_STATUS", f"Row {i + 1}: the status '{st}' must be one of planned, in-progress, done, blocked.")
        tasks.append((str(r[0]).strip() or f"Task {i + 1}", a, b, st))
    if len(tasks) > 40:
        raise err("TOO_MANY_TASKS", "A Gantt chart can show at most 40 tasks.")
    t0, t1 = min(t[1] for t in tasks), max(t[2] for t in tasks) + dt.timedelta(days=1)
    span = (t1 - t0).days
    s = _svg(p, f"Gantt chart of {len(tasks)} tasks from {t0} to {t1}")
    top = s.head() + 22
    lab_w = min(180, max(w_(t[0], 12) for t in tasks) + 16)
    x0, x1, y1 = lab_w + 10, s.w - 20, s.h - 36
    rh = (y1 - top) / len(tasks)
    fx = lambda d: x0 + (d - t0).days / span * (x1 - x0)
    d = t0 - dt.timedelta(days=t0.weekday())
    step = 7 if span <= 120 else 30
    while d <= t1:
        if d >= t0 and p["grid"]:
            s.line(fx(d), top, fx(d), y1, s.t["grid"])
        if d >= t0:
            s.text(fx(d) + 3, top - 6, d.strftime("%d %b"), 10, "start", s.t["muted"])
        d += dt.timedelta(days=step)
    for i, (n, a, b, st) in enumerate(tasks):
        y = top + rh * i
        s.text(x0 - 8, y + rh / 2 + 4, clip(n, 12, lab_w - 6), 12, "end")
        s.rect(fx(a), y + rh * 0.2, max(3, fx(b + dt.timedelta(days=1)) - fx(a)), rh * 0.6, _STATUS[st], 4)
    lx = x0
    for k, c in _STATUS.items():
        s.rect(lx, s.h - 22, 12, 12, c, 2)
        s.text(lx + 17, s.h - 12, k, 11, fill=s.t["muted"])
        lx += w_(k, 11) + 38
    return out_picture(p, s.render(), "gantt-chart", limits, {"tasks": len(tasks), "start": str(t0), "end": str(t1 - dt.timedelta(days=1)), "spanDays": span, "done": sum(1 for t in tasks if t[3] == "done")})


# ------------------------------------------------------------------ 12
@tool(CAT, "sparkline-svg-generator", "special", "Sparkline SVG Generator", "ឧបករណ៍បង្កើត Sparkline SVG",
      "Make tiny inline sparklines (line, bar or win/loss) for one or several rows of numbers, ready to drop into a page or report.",
      "បង្កើត sparkline តូចៗ (បន្ទាត់ របារ ឬឈ្នះ/ចាញ់) សម្រាប់ជួរលេខមួយ ឬច្រើន ត្រៀមដាក់ក្នុងទំព័រ ឬរបាយការណ៍។",
      [area("data", "Numbers (one row per sparkline, optional 'name: ' at the start)", "Sales: 5 8 6 9 12 10 14\nVisits: 30 28 35 33 40 38 45"), sel("kind", "Style", "line", [("line", "Line"), ("bar", "Bars"), ("winloss", "Win / loss")]),
       text("color", "Colour", "#2563EB", "#2563EB", "#2563EB"), boolean("dot", "Mark the last value", True), boolean("names", "Show names and last values", True), num("width", "Width (px)", 240, 60, 1200), num("height", "Height of each row (px)", 36, 16, 200),
       sel("theme", "Theme", "light", [("light", "Light"), ("dark", "Dark")]), sel("format", "Picture type", "svg", [("svg", "SVG"), ("png", "PNG")]), num("scale", "PNG sharpness (1 to 3)", 2, 1, 3), text("title", "Title", "", "Weekly sales", "")])
def sparkline_svg_generator(p, files_in, limits):
    import re
    col = p["color"].strip()
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", col):
        raise err("INVALID_COLOR", "The colour must look like #2563EB.")
    series = []
    for i, ln in enumerate(xkit.lines_of(p["data"], cap=40)):
        name, _, rest = ln.partition(":") if ":" in ln else ("", "", ln)
        series.append((name.strip() or f"Row {i + 1}", numbers_from(rest, "numbers", 2)))
    name_w = 110 if p["names"] else 0
    val_w = 54 if p["names"] else 0
    h_total = p["height"] * len(series) + 8 + (24 if p["title"].strip() else 0)
    q = {"width": p["width"] + name_w + val_w + 12, "height": h_total, "theme": p["theme"], "title": p["title"], "palette": "default", "scale": p["scale"], "format": p["format"]}
    if q["width"] * p["scale"] > MAX_PX or h_total * p["scale"] > MAX_PX:
        raise err("PICTURE_TOO_LARGE", "The picture would be too large. Lower the size or the sharpness.")
    s = Svg(q["width"], h_total, p["theme"], p["title"].strip())
    oy = 20 if s.title else 0
    if s.title:
        s.text(6, 15, clip(s.title, 13, q["width"] - 12), 13, weight="bold")
    for r, (name, vals) in enumerate(series):
        y0, h = oy + 4 + r * p["height"], p["height"]
        x0, w = 6 + name_w, p["width"]
        lo, hi = min(vals), max(vals)
        if hi == lo:
            hi = lo + 1
        fy = lambda v: y0 + h - 4 - (v - lo) / (hi - lo) * (h - 8)
        n = len(vals)
        if p["names"]:
            s.text(6, y0 + h / 2 + 4, clip(name, 12, name_w - 8), 12, fill=s.t["muted"])
            s.text(x0 + w + 6, y0 + h / 2 + 4, fnum(vals[-1]), 12, "start", weight="bold")
        if p["kind"] == "line":
            pts = [(x0 + w * (i / (n - 1)), fy(v)) for i, v in enumerate(vals)]
            s.path("M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in pts), "none", col, 1.8)
            if p["dot"]:
                s.circle(pts[-1][0], pts[-1][1], 3, col)
        elif p["kind"] == "bar":
            bw = w / n
            base = fy(max(lo, min(0, hi)))
            for i, v in enumerate(vals):
                a, b = sorted((base, fy(v)))
                s.rect(x0 + bw * i + 0.5, a, max(1, bw - 1.5), max(1, b - a), col if not (p["dot"] and i == n - 1) else "#EF4444")
        else:
            bw = w / n
            for i, v in enumerate(vals):
                up = v >= 0
                s.rect(x0 + bw * i + 0.5, y0 + h / 2 - (h / 2 - 4 if up else 0), max(1, bw - 1.5), h / 2 - 4, col if up else "#EF4444")
    return out_picture(q, s.render(), "sparkline", limits, {"rows": len(series), "points": len(series[0][1]), "kind": p["kind"]})


# ------------------------------------------------------------------ 13
@tool(CAT, "kpi-summary-card-generator", "special", "KPI Summary Card Generator", "ឧបករណ៍បង្កើតកាត KPI",
      "Create a clean metric card with a big number, a coloured change badge and an optional mini trend, as SVG or PNG.",
      "បង្កើតកាតមេទ្រិកស្អាតជាមួយលេខធំ ផ្លាកការផ្លាស់ប្តូរមានពណ៌ និងនិន្នាការតូចតាមជម្រើស ជា SVG ឬ PNG។",
      [text("label", "Metric name", "Monthly revenue", "Metric", "Monthly revenue"), text("value", "Value", "$48,200", "$48,200", "$48,200"), text("change", "Change (number, for example 12.5 or -3)", "12.5", "12.5", "12.5"),
       text("change_label", "Change note", "vs last month", "vs last month", "vs last month"), boolean("lower_is_better", "A lower number is better", False), text("trend", "Mini trend numbers (optional)", "30 34 33 39 42 48", "", "30 34 33 39 42 48"),
       text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB")] + look_opts(360, 200))
def kpi_summary_card_generator(p, files_in, limits):
    import re
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", p["accent"].strip()):
        raise err("INVALID_COLOR", "The accent colour must look like #2563EB.")
    if not p["value"].strip() or not p["label"].strip():
        raise err("EMPTY_INPUT", "Please fill in the metric name and the value.")
    ch = to_num(p["change"]) if p["change"].strip() else None
    s = _svg(p, f"{p['label']}: {p['value']}")
    s.rect(0.5, 0.5, s.w - 1, s.h - 1, s.t["bg"], 14, s.t["grid"])
    s.rect(0, 14, 5, s.h - 28, p["accent"].strip(), 2)
    s.text(24, 40, clip(p["label"].strip(), 14, s.w - 48), 14, fill=s.t["muted"])
    s.text(24, 40 + (s.h - 70) * 0.5 + 12, clip(p["value"].strip(), 40, s.w - 48), min(44, max(20, s.h / 4.4)), weight="bold")
    good = None
    if ch is not None:
        good = (ch >= 0) != p["lower_is_better"]
        c = "#10B981" if good else "#EF4444"
        if ch == 0:
            c = "#6B7280"
        txt = f"{'▲' if ch > 0 else '▼' if ch < 0 else '■'} {abs(ch):g}%"
        bw = w_(txt, 13) + 18
        by = s.h - 46
        s.rect(24, by, bw, 26, c, 13, opacity=0.18)
        s.text(24 + bw / 2, by + 18, txt, 13, "middle", c, "bold")
        if p["change_label"].strip():
            s.text(24 + bw + 8, by + 18, clip(p["change_label"].strip(), 12, s.w - bw - 48), 12, fill=s.t["muted"])
    if p["trend"].strip():
        vals = numbers_from(p["trend"], "trend numbers", 2)
        lo, hi = min(vals), max(vals)
        hi = lo + 1 if hi == lo else hi
        tw, th, tx, ty = min(120, s.w * 0.35), 38, s.w - min(120, s.w * 0.35) - 20, 24
        pts = [(tx + tw * i / (len(vals) - 1), ty + th - (v - lo) / (hi - lo) * th) for i, v in enumerate(vals)]
        s.path("M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in pts), "none", p["accent"].strip(), 2)
        s.circle(*pts[-1], 3, p["accent"].strip())
    return out_picture(p, s.render(), "kpi-card", limits, {"metric": p["label"].strip(), "value": p["value"].strip(), **({"change": f"{ch:+g}%", "direction": "improving" if good else "worsening"} if ch is not None else {})})


# ------------------------------------------------------------------ 14
def _col_kind(vals):
    from .chart_common import _is_num
    filled = [v for v in vals if str(v).strip() != ""]
    if not filled:
        return "empty"
    if all(_is_num(v) for v in filled):
        return "number"
    try:
        for v in filled:
            dt.date.fromisoformat(str(v).strip()[:10])
        return "date"
    except ValueError:
        return "text"


@tool(CAT, "csv-quick-chart-recommender", "special", "CSV Quick Chart Recommender", "ឧបករណ៍ណែនាំតារាងរហ័សពី CSV",
      "Look at the columns of pasted CSV or JSON, pick the best chart type, draw it and show summary statistics for every number column.",
      "មើលជួរឈរនៃ CSV ឬ JSON ដែលបិទភ្ជាប់ ជ្រើសប្រភេទតារាងល្អបំផុត គូរវា ហើយបង្ហាញស្ថិតិសង្ខេបសម្រាប់ជួរលេខនីមួយៗ។",
      [area("data", "Data (CSV or JSON with a header row)", SAMPLE), sel("result", "Give me", "chart", [("chart", "The chart"), ("report", "The report only")])] + look_opts(760, 480), None, "json|svg|png")
def csv_quick_chart_recommender(p, files_in, limits):
    heads, rows = parse_table(p["data"], header=True, min_cols=1)
    kinds = [_col_kind([r[j] for r in rows]) for j in range(len(heads))]
    nums = [j for j, k in enumerate(kinds) if k == "number"]
    text_cols = [j for j, k in enumerate(kinds) if k == "text"]
    date_cols = [j for j, k in enumerate(kinds) if k == "date"]
    stats = []
    for j in nums:
        a = np.array([to_num(r[j]) for r in rows if str(r[j]).strip() != ""])
        stats.append({"column": heads[j], "count": int(a.size), "min": float(a.min()), "max": float(a.max()), "mean": round(float(a.mean()), 4), "median": float(np.median(a)), "std dev": round(float(a.std(ddof=1)), 4) if a.size > 1 else 0.0})
    if not nums:
        raise err("NO_NUMBER_COLUMNS", "No column of numbers was found, so there is nothing to chart.")
    def table(cols):
        return "\n".join([",".join(['"' + heads[c].replace('"', "") + '"' for c in cols])] + [",".join('"' + str(r[c]).replace('"', "") + '"' for c in cols) for r in rows])
    if (date_cols or text_cols) and len(rows) >= 2:
        lead = date_cols[0] if date_cols else text_cols[0]
        cols = [lead] + nums[:4]
        if date_cols:
            kind, why = "line", f"'{heads[lead]}' holds dates, so a line chart shows the trend over time."
        elif len(nums) == 1 and len(rows) <= 6 and all(to_num(r[nums[0]]) >= 0 for r in rows) and sum(to_num(r[nums[0]]) for r in rows) > 0:
            kind, why = "pie", f"One number column over {len(rows)} categories that add up to a whole: a pie chart shows the shares."
        else:
            kind, why = "bar", f"'{heads[lead]}' holds categories, so a bar chart compares '{heads[nums[0]]}' across them."
        sub = dict(p, data=table(cols))
    elif len(nums) >= 2:
        kind, why = "scatter", f"{len(nums)} number columns and no labels: a scatter plot shows how '{heads[nums[0]]}' and '{heads[nums[1]]}' relate."
        sub = dict(p, data=table(nums[:2]), trend=True, labels=True)
    else:
        kind, why = "histogram", f"A single number column: a histogram shows how the values are spread."
        sub = dict(p, data="\n".join(str(r[nums[0]]) for r in rows), bins=0, markers=True)
    sub.setdefault("kind", "donut")
    sub.update({"orientation": "vertical", "mode": "grouped", "values": True, "markers": True, "smooth": False, "percent": True, "format": "svg" if p["result"] == "report" or p["format"] == "svg" else "png"})
    if kind == "line":
        sub["kind"] = "line"
    if kind == "bar" or kind == "line" or kind == "pie" or kind == "scatter" or kind == "histogram":
        sub["format"] = p["format"] if p["result"] == "chart" else "svg"
    fn = {"bar": bar_chart_generator, "line": line_area_chart_generator, "pie": pie_donut_chart_generator, "scatter": scatter_bubble_plot_generator, "histogram": histogram_distribution_chart}[kind]
    sp = xkit.Params(sub)
    sp.slug = "csv-quick-chart-recommender"
    res = fn(sp, [], limits)
    col_rows = [{"column": heads[j], "type": kinds[j], "filled": sum(1 for r in rows if str(r[j]).strip() != "")} for j in range(len(heads))]
    if p["result"] == "report":
        return rep(p, {"answer": f"Best chart: {kind}", "recommendedChart": kind, "reason": why, "rows": len(rows), "columns": len(heads), "columnTypes": col_rows, "numberSummary": stats}, limits)
    res.meta = {**(res.meta or {}), "recommendedChart": kind, "reason": why, "rows": len(rows), "columns": len(heads)}
    return res


# ================================================================== top-up: tools 15-20
@tool(CAT, "waterfall-chart-generator", "compare", "Waterfall Chart Generator", "ឧបករណ៍បង្កើតតារាង Waterfall",
      "Show how a starting value rises and falls step by step to an end total, with green gains, red losses and a closing total bar.",
      "បង្ហាញពីរបៀបដែលតម្លៃចាប់ផ្តើមឡើងចុះជាជំហានៗរហូតដល់ចំនួនសរុប ជាមួយកើនបៃតង ថយក្រហម និងរបារសរុបបិទ។",
      [area("data", "Steps (label, change). The first row is the starting value.", "Start,1000\nSales,450\nRefunds,-120\nCosts,-300\nTax,-80"), boolean("total", "Add a closing total bar", True), boolean("values", "Show the numbers", True)] + look_opts(800, 500))
def waterfall_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    vals = mat[0]
    if len(vals) < 2:
        raise err("NOT_ENOUGH_DATA", "A waterfall needs a start row and at least one change.")
    if len(vals) > 40:
        raise err("TOO_MANY_STEPS", "A waterfall can show at most 40 steps.")
    run, bars = 0.0, []
    for i, v in enumerate(vals):
        if i == 0:
            bars.append((cats[i], 0.0, v, "start"))
            run = v
        else:
            bars.append((cats[i], run, run + v, "up" if v >= 0 else "down"))
            run += v
    if p["total"]:
        bars.append(("Total", 0.0, run, "total"))
    lo = min(min(b[1], b[2]) for b in bars)
    hi = max(max(b[1], b[2]) for b in bars)
    s = _svg(p, f"Waterfall from {fnum(vals[0])} to {fnum(run)}")
    (x0, y0, x1, y1), f, _ = _frame(s, lo, hi, [], bottom=46)
    n = len(bars)
    band = (x1 - x0) / n
    bw = band * 0.64
    cols = {"start": s.color(0), "total": s.color(0), "up": "#10B981", "down": "#EF4444"}
    for i, (lab, a, b, kind) in enumerate(bars):
        xa = x0 + band * i + (band - bw) / 2
        ya, yb = f(max(a, b)), f(min(a, b))
        s.rect(xa, ya, bw, max(1.0, yb - ya), cols[kind], 2)
        if i + 1 < n:
            s.line(xa + bw, f(b), xa + band, f(b), s.t["axis"], 1, "3 3")
        if p["values"]:
            d = b - a if kind in ("up", "down") else b
            s.text(xa + bw / 2, (ya - 5) if d >= 0 else (yb + 14), ("+" if kind == "up" else "") + fnum(d), 11, "middle", s.t["fg"])
        s.text(xa + bw / 2, y1 + 16, clip(lab, 11, band - 4), 11, "middle", s.t["muted"])
    ups = sum(v for v in vals[1:] if v > 0)
    downs = sum(v for v in vals[1:] if v < 0)
    return out_picture(p, s.render(), "waterfall-chart", limits, {"start": fnum(vals[0]), "end": fnum(run), "totalIncrease": fnum(ups), "totalDecrease": fnum(downs), "netChange": fnum(run - vals[0]), "steps": len(vals) - 1})


def _squarify(items, x, y, w, h):
    """items: list of (area, idx) sorted descending, areas sum to w*h. Returns rects idx -> (x,y,w,h)."""
    out, rest = {}, list(items)

    def worst(row, side):
        s = sum(a for a, _ in row)
        return max(max(side * side * a / (s * s), s * s / (side * side * a)) for a, _ in row)
    while rest:
        side = min(w, h)
        row = [rest.pop(0)]
        while rest and worst(row + [rest[0]], side) <= worst(row, side):
            row.append(rest.pop(0))
        tot = sum(a for a, _ in row)
        if w >= h:
            cw = tot / h
            yy = y
            for a, i in row:
                out[i] = (x, yy, cw, a / cw)
                yy += a / cw
            x += cw
            w -= cw
        else:
            rh = tot / w
            xx = x
            for a, i in row:
                out[i] = (xx, y, a / rh, rh)
                xx += a / rh
            y += rh
            h -= rh
    return out


@tool(CAT, "treemap-chart-generator", "distribution", "Treemap Chart Generator", "ឧបករណ៍បង្កើតតារាង Treemap",
      "Turn a list of names and sizes into a treemap where each rectangle's area shows its share of the whole.",
      "បំលែងបញ្ជីឈ្មោះ និងទំហំ ទៅជា treemap ដែលក្រឡាផ្ទៃនីមួយៗបង្ហាញចំណែករបស់វា។",
      [area("data", "Items (name, size)", "Rent,1200\nFood,450\nTransport,180\nFun,220\nSavings,300\nOther,90"), boolean("percent", "Show the percentage", True)] + look_opts(800, 500))
def treemap_chart_generator(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    vals = mat[0]
    if any(v < 0 for v in vals):
        raise err("NEGATIVE_VALUE", "A treemap cannot show negative sizes.")
    keep = sorted([(v, c) for v, c in zip(vals, cats) if v > 0], reverse=True)
    if not keep:
        raise err("NOT_ENOUGH_DATA", "Give at least one size above zero.")
    total = sum(v for v, _ in keep)
    s = _svg(p, f"Treemap of {len(keep)} items")
    top = s.head()
    X, Y, W, H = 10, top, s.w - 20, s.h - top - 10
    if W < 60 or H < 60:
        raise err("PICTURE_TOO_SMALL", "The picture is too small for this chart. Make it larger.")
    rects = _squarify([(v / total * W * H, i) for i, (v, _) in enumerate(keep)], X, Y, W, H)
    for i, (v, c) in enumerate(keep):
        x, y, w, h = rects[i]
        s.rect(x, y, w, h, s.color(i), 0, s.t["bg"])
        if w > 46 and h > 30:
            s.text(x + 6, y + 18, clip(c, 13, w - 12), 13, "start", "#FFFFFF", "bold")
            s.text(x + 6, y + 34, fnum(v) + (f"  ({v / total * 100:.1f}%)" if p["percent"] else ""), 11, "start", "#FFFFFF")
    return out_picture(p, s.render(), "treemap-chart", limits, {"items": len(keep), "total": fnum(total), "largest": f"{keep[0][1]} ({keep[0][0] / total * 100:.1f}%)", "skippedZero": len(vals) - len(keep)})


@tool(CAT, "stacked-area-100-chart-generator", "compare", "100% Stacked Area Chart Generator", "ឧបករណ៍បង្កើតតារាងតំបន់ជង់ ១០០%",
      "Show how the share of each series changes over time: every column of numbers is scaled so the stack always adds to 100%.",
      "បង្ហាញពីរបៀបដែលចំណែកនៃស៊េរីនីមួយៗប្រែប្រួលតាមពេលវេលា៖ ជួរលេខត្រូវបានកែតម្រូវឱ្យបូកបាន ១០០% ជានិច្ច។",
      [area("data", "Data (first column = labels, other columns = numbers)", "Year,Mobile,Desktop,Tablet\n2020,40,50,10\n2021,48,43,9\n2022,55,37,8\n2023,61,32,7")] + look_opts(800, 500))
def stacked_area_100(p, files_in, limits):
    cats, names, mat = series_table(p["data"], need_series=2)
    n, k = len(cats), len(names)
    if n < 2:
        raise err("NOT_ENOUGH_DATA", "Give at least 2 rows to draw an area.")
    if any(v < 0 for r in mat for v in r):
        raise err("NEGATIVE_STACK", "A 100% stack cannot hold negative numbers.")
    tot = [sum(mat[j][i] for j in range(k)) for i in range(n)]
    if any(t == 0 for t in tot):
        raise err("ZERO_TOTAL", "Every row needs a total above zero.")
    s = _svg(p, f"100% stacked area of {', '.join(names)}")
    (x0, y0, x1, y1), f, _ = _frame(s, 0, 100, names, bottom=44)
    xs = [x0 + (x1 - x0) * i / (n - 1) for i in range(n)]
    step = max(1, math.ceil(n / max(2, int((x1 - x0) / (max(w_(c, 11) for c in cats) + 14)))))
    for i, c in enumerate(cats):
        if i % step == 0:
            s.text(xs[i], y1 + 16, clip(c, 11, 90), 11, "middle", s.t["muted"])
    base = [0.0] * n
    for j in range(k):
        up = [base[i] + mat[j][i] / tot[i] * 100 for i in range(n)]
        d = "M" + " L".join(f"{xs[i]:.2f},{f(up[i]):.2f}" for i in range(n)) + " L" + " L".join(f"{xs[i]:.2f},{f(base[i]):.2f}" for i in range(n - 1, -1, -1)) + " Z"
        s.path(d, s.color(j), opacity=0.9)
        base = up
    first, last = [mat[j][0] / tot[0] * 100 for j in range(k)], [mat[j][-1] / tot[-1] * 100 for j in range(k)]
    g = max(range(k), key=lambda j: last[j] - first[j])
    return out_picture(p, s.render(), "stacked-area-100", limits, {"points": n, "series": k, "biggestGainer": f"{names[g]} ({first[g]:.1f}% to {last[g]:.1f}%)"})


@tool(CAT, "candlestick-ohlc-chart-generator", "special", "Candlestick OHLC Chart Generator", "ឧបករណ៍បង្កើតតារាង Candlestick",
      "Draw a candlestick chart from date, open, high, low and close rows, with green rising and red falling candles.",
      "គូរតារាង candlestick ពីជួរកាលបរិច្ឆេទ បើក ខ្ពស់ ទាប និងបិទ ដោយទៀនបៃតងឡើង និងក្រហមធ្លាក់។",
      [area("data", "Rows: date, open, high, low, close", "Date,Open,High,Low,Close\nMon,100,108,98,105\nTue,105,110,101,103\nWed,103,106,95,97\nThu,97,104,96,103\nFri,103,112,102,110")] + look_opts(800, 500))
def candlestick_ohlc(p, files_in, limits):
    heads, rows = parse_table(p["data"], min_cols=5, label="price rows")
    cats, ohlc = [], []
    for i, r in enumerate(rows):
        o, h, l, c = (to_num(r[j], f" in row {i + 1}") for j in range(1, 5))
        if h < max(o, c, l) or l > min(o, c, h):
            raise err("INVALID_OHLC", f"Row {i + 1}: High must be the highest and Low the lowest of the four prices.")
        cats.append(str(r[0]).strip() or str(i + 1))
        ohlc.append((o, h, l, c))
    n = len(ohlc)
    s = _svg(p, f"Candlestick chart with {n} candles")
    (x0, y0, x1, y1), f, _ = _frame(s, min(x[2] for x in ohlc), max(x[1] for x in ohlc), [], bottom=44, zero=False)
    band = (x1 - x0) / n
    bw = max(2.0, min(band * 0.7, 40))
    step = max(1, math.ceil(n / max(2, int((x1 - x0) / (max(w_(c, 11) for c in cats) + 14)))))
    up_n = 0
    for i, (o, h, l, c) in enumerate(ohlc):
        cx = x0 + band * (i + 0.5)
        col = "#10B981" if c >= o else "#EF4444"
        up_n += c >= o
        s.line(cx, f(h), cx, f(l), col, 1.5)
        s.rect(cx - bw / 2, f(max(o, c)), bw, max(1.5, abs(f(o) - f(c))), col)
        if i % step == 0:
            s.text(cx, y1 + 16, clip(cats[i], 11, 90), 11, "middle", s.t["muted"])
    return out_picture(p, s.render(), "candlestick-chart", limits, {"candles": n, "risingCandles": up_n, "fallingCandles": n - up_n, "periodChange": f"{(ohlc[-1][3] - ohlc[0][0]) / ohlc[0][0] * 100:.2f}%" if ohlc[0][0] else "n/a", "highest": fnum(max(x[1] for x in ohlc)), "lowest": fnum(min(x[2] for x in ohlc))})


@tool(CAT, "dot-plot-lollipop-chart-generator", "compare", "Dot Plot & Lollipop Chart Generator", "ឧបករណ៍បង្កើតតារាង Dot Plot និង Lollipop",
      "Draw a clean lollipop or dot plot to compare values across categories, sorted if you like.",
      "គូរតារាង lollipop ឬ dot plot ស្អាតៗ ដើម្បីប្រៀបធៀបតម្លៃរវាងប្រភេទ ដោយអាចតម្រៀបបាន។",
      [area("data", "Data (label, value)", "Cambodia,17.4\nThailand,71.8\nVietnam,100.3\nLaos,7.6\nMalaysia,34.3"),
       sel("style", "Style", "lollipop", [("lollipop", "Lollipop (line + dot)"), ("dot", "Dot only")]), sel("sort", "Order", "desc", [("none", "As typed"), ("desc", "Largest first"), ("asc", "Smallest first")])] + look_opts(640, 460))
def dot_plot_lollipop(p, files_in, limits):
    cats, names, mat = series_table(p["data"])
    pairs = list(zip(cats, mat[0]))
    if p["sort"] != "none":
        pairs.sort(key=lambda t: t[1], reverse=p["sort"] == "desc")
    n = len(pairs)
    lab_w = min(170, max(w_(c, 12) for c, _ in pairs) + 14)
    s = _svg(p, f"Lollipop chart of {n} categories")
    vmin, vmax = min(v for _, v in pairs), max(v for _, v in pairs)
    (x0, y0, x1, y1), f, (lo, hi) = _frame(s, vmin, vmax, [], left=lab_w, bottom=34, horizontal=True)
    band = (y1 - y0) / n
    zero = f(max(lo, min(0, hi)))
    for i, (c, v) in enumerate(pairs):
        cy = y0 + band * (i + 0.5)
        s.text(x0 - 8, cy + 4, clip(c, 12, lab_w - 8), 12, "end", s.t["muted"])
        if p["style"] == "lollipop":
            s.line(zero, cy, f(v), cy, s.color(0), 2)
        s.circle(f(v), cy, min(8, max(4, band * 0.28)), s.color(0))
        s.text(f(v) + (12 if v >= 0 else -12), cy + 4, fnum(v), 11, "start" if v >= 0 else "end", s.t["fg"])
    top = max(pairs, key=lambda t: t[1])
    return out_picture(p, s.render(), "lollipop-chart", limits, {"categories": n, "highest": f"{top[0]} ({fnum(top[1])})", "lowest": f"{min(pairs, key=lambda t: t[1])[0]}", "average": fnum(sum(v for _, v in pairs) / n)})


_STOP = set("a an and are as at be but by for from has have he her his i in is it its me my not of on or our she that the their them they this to was we were what when which who will with you your".split())


@tool(CAT, "word-cloud-frequency-svg-generator", "special", "Word Cloud & Frequency SVG Generator", "ឧបករណ៍បង្កើត Word Cloud",
      "Paste any text and get a word cloud where common words are bigger, plus a ranked word-frequency table.",
      "បិទភ្ជាប់អត្ថបទណាមួយ ហើយទទួលបាន word cloud ដែលពាក្យញឹកញាប់ធំជាង ព្រមទាំងតារាងប្រេកង់ពាក្យ។",
      [area("data", "Text", "Shadow tools make everyday work simple. Simple tools, fast tools, free tools. Work smarter with tools that just work."),
       num("max_words", "Most words to show", 40, 5, 100), num("min_length", "Shortest word", 3, 1, 10), boolean("stopwords", "Skip common English words (the, and, of...)", True)] + look_opts(800, 500))
def word_cloud(p, files_in, limits):
    import re
    raw = p["data"].strip()
    if not raw:
        raise err("EMPTY_INPUT", "Please paste some text.")
    if len(raw) > 200_000:
        raise err("TEXT_TOO_LONG", "The text is too long (the limit is 200,000 characters).")
    words = [w.lower() for w in re.findall(r"[^\W\d_][\w'’]*", raw, re.UNICODE)]
    words = [w.strip("'’") for w in words]
    words = [w for w in words if len(w) >= p["min_length"] and not (p["stopwords"] and w in _STOP)]
    if not words:
        raise err("NO_WORDS", "No words are left after filtering. Lower the shortest word length or untick the common-words filter.")
    freq: dict[str, int] = {}
    for w in words:
        freq[w] = freq.get(w, 0) + 1
    top = sorted(freq.items(), key=lambda t: (-t[1], t[0]))[:p["max_words"]]
    s = _svg(p, f"Word cloud of {len(top)} words")
    t0 = s.head()
    cx, cy = s.w / 2, (t0 + s.h) / 2
    mx, mn = top[0][1], top[-1][1]
    big = min(s.w, s.h) / 7
    placed, shown = [], 0
    for i, (w, c) in enumerate(top):
        size = 12 + (big - 12) * ((c - mn) / (mx - mn) if mx > mn else 0.5) ** 0.8 if mx > mn else big * 0.6
        tw, th = w_(w, size), size * 1.05
        ok = False
        for k in range(1500):
            ang, rad = k * 0.35, 2.2 * k ** 0.5 * (size / 14 + 1) * 1.6
            x, y = cx + rad * math.cos(ang) * 1.6 - tw / 2, cy + rad * math.sin(ang)
            if x < 6 or x + tw > s.w - 6 or y - th < t0 or y + th * 0.25 > s.h - 6:
                continue
            if all(x + tw < a or x > a + aw or y - th > b + bh * 0.25 or y + th * 0.25 < b - bh for a, b, aw, bh in placed):
                placed.append((x, y, tw, th))
                s.text(x, y, w, round(size, 1), "start", s.color(i), "bold")
                ok = True
                break
        shown += ok
    table = "\n".join(f"{i + 1}. {w} - {c}" for i, (w, c) in enumerate(top))
    r = out_picture(p, s.render(), "word-cloud", limits, {"totalWords": len(words), "uniqueWords": len(freq), "wordsShown": shown, "topWord": f"{top[0][0]} ({top[0][1]})", "frequencyTable": table})
    return r
