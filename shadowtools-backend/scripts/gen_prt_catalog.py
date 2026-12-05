#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/printing-scanning-tools.json (20 tools, en + kh) for Printing & Scanning Tools (cat_print).
The tool declarations (names, Khmer names, descriptions, options, files, output) live next to the engines in shadowtools-worker/app/tools/print_tools.py,
so the catalog and the engine can never disagree. Run it with the worker virtualenv: python3 gen_prt_catalog.py <destination.json>"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "shadowtools-worker"))
from app.tools import xkit  # noqa: E402  (importing app.tools registers every tool)
from app.tools import print_tools  # noqa: E402,F401

print("wrote", xkit.dump("print", "prt", "cat_print", sys.argv[1]), "tools to", sys.argv[1])
