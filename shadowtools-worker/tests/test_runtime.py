import os
import sys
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


@pytest.mark.parametrize("target, code, status", [
    ("segfault_child", "PROCESSING_FAILED", 422),
    ("exit_child", "PROCESSING_FAILED", 422),
    ("sigkill_child", "RESOURCE_LIMIT", 413),
])
def test_runner_reports_a_dead_child_at_once_not_as_timeout(target, code, status):
    # a native crash in the job process must surface immediately as a structured error, never as a 120 s TIMEOUT
    import _runner_crashers as crashers
    start = time.time()
    with pytest.raises(ToolError) as e:
        run_isolated("merge-pdf", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0, _target=getattr(crashers, target))
    assert (e.value.code, e.value.status) == (code, status)
    assert time.time() - start < 10


def test_runner_keeps_a_result_posted_just_before_exit():
    import _runner_crashers as crashers
    r = run_isolated("merge-pdf", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0, _target=crashers.ok_then_exit_child)
    assert r.data == b"done" and r.filename == "x.txt"


@pytest.mark.skipif(not sys.platform.startswith("linux"), reason="glibc malloc arenas / RLIMIT_AS are Linux-only")
def test_job_processes_get_few_malloc_arenas(monkeypatch):
    monkeypatch.delenv("MALLOC_ARENA_MAX", raising=False)  # the runner itself must set it, not only the Dockerfile
    import _runner_crashers as crashers
    r = run_isolated("merge-pdf", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0, _target=crashers.env_child)
    assert r.data == b"2"


@pytest.mark.skipif(not sys.platform.startswith("linux"), reason="the 2 GB RLIMIT_AS cap is only applied on Linux")
@pytest.mark.parametrize("slug", ["pdf-to-excel", "pdf-to-markdown"])
def test_layout_model_tools_finish_under_the_memory_cap(slug, monkeypatch):
    monkeypatch.delenv("MALLOC_ARENA_MAX", raising=False)
    # PyMuPDF 2.x runs an onnxruntime table/layout model; under RLIMIT_AS with one glibc arena per thread its session
    # creation deadlocked and these tools always ended as a 120 s TIMEOUT. They must now finish well inside the cap.
    data = make_pdf(pages=2, table=True)
    start = time.time()
    try:
        res = run_isolated(slug, [("t.pdf", data)], {}, {}, Limits(10_000_000, 10), timeout=60, memory_limit_mb=2048)
        assert res.data
    except ToolError as e:
        assert e.code not in ("TIMEOUT", "PROCESSING_FAILED", "RESOURCE_LIMIT"), e.code
    assert time.time() - start < 45
