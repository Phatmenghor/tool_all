"""Import audit: every third-party module imported anywhere under app/ must be provided by a pinned requirement."""
from __future__ import annotations

import ast
import pathlib
import re
import sys

APP = pathlib.Path(__file__).resolve().parent.parent / "app"
REQ = pathlib.Path(__file__).resolve().parent.parent / "requirements.txt"

# import name -> distribution that provides it
DIST = {"PIL": "pillow", "bs4": "beautifulsoup4", "cv2": "opencv-python-headless", "docx": "python-docx", "pptx": "python-pptx",
        "fitz": "pymupdf", "pymupdf": "pymupdf", "fontTools": "fonttools", "yaml": "pyyaml", "zxingcpp": "zxing-cpp",
        "barcode": "python-barcode", "markdown_it": "markdown-it-py", "tomli_w": "tomli-w", "pillow_heif": "pillow-heif",
        "pyhanko": "pyhanko", "pyhanko_certvalidator": "pyhanko-certvalidator", "pdfminer": "pdfminer.six", "dotenv": "python-dotenv"}


def _norm(n: str) -> str:
    return re.sub(r"[-_.]+", "-", n).lower()


def _required() -> set[str]:
    return {_norm(re.split(r"[=<>~!\[ ]", line.strip(), 1)[0]) for line in REQ.read_text().splitlines() if line.strip() and not line.startswith("#")}


def _imports() -> dict[str, str]:
    found: dict[str, str] = {}
    for f in APP.rglob("*.py"):
        for n in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
            if isinstance(n, ast.Import):
                names = [a.name for a in n.names]
            elif isinstance(n, ast.ImportFrom) and n.level == 0 and n.module:
                names = [n.module]
            else:
                continue
            for m in names:
                found.setdefault(m.split(".")[0], f.name)
    return found


def test_every_third_party_import_is_pinned():
    req = _required()
    missing = {m: f for m, f in _imports().items() if m not in sys.stdlib_module_names and m != "app" and _norm(DIST.get(m, m)) not in req}
    assert not missing, f"imported but not in requirements.txt: {missing}"


def test_ocr_and_pdf_runtime_packages_are_pinned():
    # ocr.py runs `python -m ocrmypdf`; pdfplumber is imported lazily by the table / compare tools
    req = _required()
    for pkg in ("ocrmypdf", "pdfplumber", "pikepdf", "img2pdf", "pdfminer-six"):
        assert pkg in req, pkg
