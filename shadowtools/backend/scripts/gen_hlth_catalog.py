#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/health-fitness-tools.json (20 tools, en + kh) for Health & Fitness Tools (cat_health).
The tool declarations (names, Khmer names, descriptions, options, files, output) live next to the engines in shadowtools-worker/app/tools/hlth_tools.py,
so the catalog and the engine can never disagree. Run it with the worker virtualenv: python3 gen_hlth_catalog.py <destination.json>"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "shadowtools-worker"))
from app.tools import xkit  # noqa: E402  (importing app.tools registers every tool)
from app.tools import hlth_tools  # noqa: E402,F401

print("wrote", xkit.dump("hlth", "hlth", "cat_health", sys.argv[1]), "tools to", sys.argv[1])
