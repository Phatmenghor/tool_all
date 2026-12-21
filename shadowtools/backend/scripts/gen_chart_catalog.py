#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/data-visualization-tools.json (20 tools, en + kh) for Data Visualization & Chart Tools (cat_charts).
The tool declarations (names, Khmer names, descriptions, options, files, output) live next to the engines in shadowtools-worker/app/tools/chart_tools.py,
so the catalog and the engine can never disagree. Run it with the worker virtualenv: python3 gen_chart_catalog.py <destination.json>"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "shadowtools-worker"))
from app.tools import xkit  # noqa: E402  (importing app.tools registers every tool)
from app.tools import chart_common, chart_tools  # noqa: E402,F401

print("wrote", xkit.dump("chart", "chart", "cat_charts", sys.argv[1]), "tools to", sys.argv[1])
