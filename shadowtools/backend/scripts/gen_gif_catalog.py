#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/gif-animation-tools.json (20 tools, en + kh) for GIF & Animation Tools (cat_gif).
The tool declarations (names, Khmer names, descriptions, options, files, output) live next to the engines in shadowtools-worker/app/tools/gif_tools.py,
so the catalog and the engine can never disagree. Run it with the worker virtualenv: python3 gen_gif_catalog.py <destination.json>"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "shadowtools-worker"))
from app.tools import xkit  # noqa: E402  (importing app.tools registers every tool)
from app.tools import gif_common, gif_tools  # noqa: E402,F401

print("wrote", xkit.dump("gif", "gif", "cat_gif", sys.argv[1]), "tools to", sys.argv[1])
