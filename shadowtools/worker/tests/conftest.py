import io
import json
import os

from pptx import Presentation
import pytest
from fastapi.testclient import TestClient


KEY = "k" * 40
os.environ["WORKER_API_KEY"] = KEY

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


def make_deck():
    deck = Presentation()
    deck.slides.add_slide(deck.slide_layouts[6])
    output = io.BytesIO()
    deck.save(output)
    return output.getvalue()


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
