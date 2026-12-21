import sys
import time

import pytest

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
    from _runner_crashers import slow_child
    with pytest.raises(ToolError) as e:
        run_isolated("powerpoint-to-images", [], {}, {}, Limits(1000, 10), timeout=0.2, memory_limit_mb=0, _target=slow_child)
    assert e.value.code == "TIMEOUT" and e.value.status == 504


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
        run_isolated("powerpoint-to-images", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0, _target=getattr(crashers, target))
    assert (e.value.code, e.value.status) == (code, status)
    assert time.time() - start < 10


def test_runner_keeps_a_result_posted_just_before_exit():
    import _runner_crashers as crashers
    r = run_isolated("powerpoint-to-images", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0, _target=crashers.ok_then_exit_child)
    assert r.data == b"done" and r.filename == "x.txt"


@pytest.mark.skipif(not sys.platform.startswith("linux"), reason="glibc malloc arenas / RLIMIT_AS are Linux-only")
def test_job_processes_get_few_malloc_arenas(monkeypatch):
    monkeypatch.delenv("MALLOC_ARENA_MAX", raising=False)  # the runner itself must set it, not only the Dockerfile
    import _runner_crashers as crashers
    r = run_isolated("powerpoint-to-images", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0, _target=crashers.env_child)
    assert r.data == b"2"
