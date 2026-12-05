#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/cooking-recipe-tools.json (20 tools, en + kh) for Cooking & Recipe Tools (cat_cooking).
The tool declarations (names, Khmer names, descriptions, options, files, output) live next to the engines in shadowtools-worker/app/tools/cook_tools.py,
so the catalog and the engine can never disagree. Run it with the worker virtualenv: python3 gen_cook_catalog.py <destination.json>"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "shadowtools-worker"))
from app.tools import xkit  # noqa: E402  (importing app.tools registers every tool)
from app.tools import cook_tools  # noqa: E402,F401

print("wrote", xkit.dump("cook", "cook", "cat_cooking", sys.argv[1]), "tools to", sys.argv[1])
