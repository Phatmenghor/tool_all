import io
import json
import os

import pymupdf
import pytest
from fastapi.testclient import TestClient
from PIL import Image

KEY = "k" * 40
os.environ["WORKER_API_KEY"] = KEY

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


def make_pdf(pages=3, text="Hello", table=False) -> bytes:
    doc = pymupdf.open()
    for i in range(pages):
        page = doc.new_page()
        page.insert_text((72, 72), f"{text} page {i + 1}", fontsize=14)
        if table and i == 0:
            for r in range(4):
                for c in range(3):
                    rect = pymupdf.Rect(72 + c * 100, 120 + r * 30, 172 + c * 100, 150 + r * 30)
                    page.draw_rect(rect, color=(0, 0, 0), width=0.7)
                    page.insert_text((rect.x0 + 5, rect.y0 + 20), f"r{r}c{c}", fontsize=10)
    out = doc.tobytes()
    doc.close()
    return out


def make_image(fmt="JPEG", size=(300, 200), color=(200, 30, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, fmt)
    return buf.getvalue()


@pytest.fixture(scope="session")
def client():
    cfg = Settings(api_key=KEY, timeout_seconds=60, max_concurrent_jobs=4, memory_limit_mb=0)
    return TestClient(create_app(cfg))


@pytest.fixture
def call(client):
    def _call(tool, files=(), options=None, limits=None, extra=None, key=KEY):
        data = {"tool": tool, "options": json.dumps(options or {}), "limits": json.dumps(limits or {"maxPages": 100, "maxFileBytes": 20 * 1024 * 1024})}
        multipart = [("files", (n, d, "application/octet-stream")) for n, d in files]
        if extra:
            data["extra_name"] = extra[0]
            multipart.append(("extra", (extra[1], extra[2], "application/octet-stream")))
        return client.post("/v1/process", data=data, files=multipart or None, headers={"X-Worker-Key": key} if key else {})
    return _call


def pdf_page_count(data: bytes) -> int:
    doc = pymupdf.open(stream=data, filetype="pdf")
    n = doc.page_count
    doc.close()
    return n


def pdf_text(data: bytes) -> str:
    doc = pymupdf.open(stream=data, filetype="pdf")
    t = "".join(p.get_text() for p in doc)
    doc.close()
    return t
