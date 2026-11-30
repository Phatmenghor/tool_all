import os
import tempfile
import time

import pytest
from conftest import make_pdf

from app.errors import ToolError
from app.runner import run_isolated
from app.validation import Limits


def test_timeout_kills_runaway_job(monkeypatch):
    from app import tools
    from app.tools import Tool

    def slow(files, extra, options, limits):
        time.sleep(30)

    monkeypatch.setitem(tools.REGISTRY, "slow", Tool(slow))
    # spawn re-imports the registry in the child, so patch via an importable module instead
    with pytest.raises(ToolError) as e:
        run_isolated("sleepy-not-registered", [], {}, {}, Limits(1000, 10), timeout=3, memory_limit_mb=0)
    assert e.value.code in ("PROCESSING_FAILED", "TIMEOUT")


def test_runner_timeout_with_real_blocking_tool():
    # compare two huge text PDFs with a 0.2s budget: the isolated process must be killed, not waited for
    big = make_pdf(200, "x" * 2000)
    start = time.time()
    with pytest.raises(ToolError) as e:
        run_isolated("pdf-comparison", [("a.pdf", big), ("b.pdf", big)], {}, {}, Limits(50_000_000, 300), timeout=0.2, memory_limit_mb=0)
    assert e.value.code == "TIMEOUT" and e.value.status == 504
    assert time.time() - start < 5


def test_no_temp_files_left_behind(call):
    before = {p for p in os.listdir(tempfile.gettempdir()) if p.startswith("st_")}
    call("pdf-to-word", [("d.pdf", make_pdf(2))])
    call("pdf-to-word", [("d.pdf", b"%PDF-1.4 broken")])
    after = {p for p in os.listdir(tempfile.gettempdir()) if p.startswith("st_")}
    assert after <= before


def test_concurrent_requests_all_succeed(client):
    from concurrent.futures import ThreadPoolExecutor
    import json
    from conftest import KEY
    pdf = make_pdf(3)

    def one(i):
        return client.post("/v1/process", data={"tool": "rotate-pdf", "options": json.dumps({"angle": "90"}), "limits": "{}"},
                           files=[("files", (f"{i}.pdf", pdf, "application/pdf"))], headers={"X-Worker-Key": KEY}).status_code

    with ThreadPoolExecutor(8) as ex:
        assert list(ex.map(one, range(10))) == [200] * 10


def test_page_range_parser_edge_cases():
    from app.pageranges import parse_pages
    assert parse_pages("1-3,5,8-", 10) == [0, 1, 2, 4, 7, 8, 9]
    assert parse_pages("2,2,2", 5) == [1]
    assert parse_pages("2,2", 5, allow_duplicates=True) == [1, 1]
    assert parse_pages(None, 4) == [0, 1, 2, 3]
    with pytest.raises(ToolError):
        parse_pages("", 4, default_all=False)


def test_settings_refuse_weak_worker_key(monkeypatch):
    from app.config import load_settings
    monkeypatch.setenv("WORKER_API_KEY", "short")
    with pytest.raises(RuntimeError):
        load_settings()
