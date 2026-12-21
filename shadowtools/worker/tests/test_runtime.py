import fcntl
import json
import os
import sys
import time
from pathlib import Path

import pytest

from app.errors import ToolError
from app.runner import run_isolated
from app.validation import Limits


def test_unknown_tool_in_child_is_a_structured_failure(caplog):
    with pytest.raises(ToolError) as e:
        run_isolated("not-registered", [], {}, {}, Limits(1000, 10), timeout=30, memory_limit_mb=0)
    assert e.value.code == "PROCESSING_FAILED" and e.value.status == 422
    assert "job not-registered: unexpected exception during run tool" in caplog.text
    assert "Traceback (most recent call last)" in caplog.text
    assert "KeyError" in caplog.text


def test_unexpected_error_traceback_excludes_exception_message(caplog) -> None:
    from _runner_crashers import unexpected_child

    with pytest.raises(ToolError) as error:
        run_isolated(
            "powerpoint-to-images", [], {}, {}, Limits(1000, 10),
            timeout=5, memory_limit_mb=0, _target=unexpected_child,
        )
    assert error.value.code == "PROCESSING_FAILED"
    assert "Traceback (most recent call last)" in caplog.text
    assert "unexpected_child" in caplog.text
    assert "RuntimeError" in caplog.text
    assert "private upload filename" not in caplog.text
    assert "private upload filename" not in error.value.message


def test_runner_timeout_with_real_blocking_tool():
    from _runner_crashers import slow_child
    with pytest.raises(ToolError) as e:
        run_isolated("powerpoint-to-images", [], {}, {}, Limits(1000, 10), timeout=0.2, memory_limit_mb=0, _target=slow_child)
    assert e.value.code == "TIMEOUT" and e.value.status == 504


def test_timeout_kills_descendant_reaps_child_and_removes_workspace(tmp_path) -> None:
    from _runner_crashers import descendant_child

    marker = tmp_path / "job.json"
    with pytest.raises(ToolError) as error:
        run_isolated(
            "powerpoint-to-images", [], {}, {"marker": str(marker)},
            Limits(1000, 10), timeout=2, memory_limit_mb=0,
            _target=descendant_child,
        )
    assert (error.value.code, error.value.status) == ("TIMEOUT", 504)
    state = json.loads(marker.read_text())
    assert state["pid"] == state["group"] == state["session"]
    assert not Path(state["workspace"]).exists()
    with pytest.raises(ChildProcessError):
        os.waitpid(state["pid"], os.WNOHANG)
    with marker.with_suffix(".lock").open("rb") as lock:
        deadline = time.monotonic() + 1
        while True:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    pytest.fail("The descendant still holds the lock after timeout.")
                time.sleep(0.01)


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
