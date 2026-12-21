"""Runs each job in its own short-lived process so a hung or memory-hungry conversion can be killed (hard timeout)
and can never take the API process down. Inputs/outputs move by value; nothing is shared or written outside a temp dir."""
from __future__ import annotations

import logging
import multiprocessing as mp
import os
import queue
import signal
import sys
import tempfile
import time
import traceback
from collections.abc import Callable
from dataclasses import dataclass, field
from multiprocessing.queues import Queue
from multiprocessing.process import BaseProcess
from typing import Any

from .errors import ToolError
from .validation import Limits

log = logging.getLogger("shadowtools.worker.runner")

POLL_SECONDS = 0.25          # how often the parent checks that the child is still alive
LATE_RESULT_SECONDS = 1.0    # grace for a result posted just before the child exited
MALLOC_ARENAS = "2"          # bounds the virtual address space glibc reserves per spawned child

_MEMORY_ERROR = ("RESOURCE_LIMIT", "The file needs more memory than is allowed.", 413)
_FAILED_ERROR = ("PROCESSING_FAILED", "The file could not be processed. It may be damaged or use unsupported features.", 422)
_TIMEOUT_ERROR = ("TIMEOUT", "Processing took too long and was stopped. Try a smaller file or fewer pages.", 504)


@dataclass
class Result:
    """A finished job: the bytes plus the metadata the caller needs to return them."""

    data: bytes
    filename: str
    mime: str
    meta: dict = field(default_factory=dict)


Uploads = list[tuple[str, bytes]]
Extras = dict[str, tuple[str, bytes]]
Options = dict[str, Any]
JobTarget = Callable[[Queue, str, Uploads, Extras, Options, Limits, int], None]


def _child(
    q: Queue,
    slug: str,
    files: Uploads,
    extra: Extras,
    options: Options,
    limits: Limits,
    memory_limit_mb: int,
) -> None:
    """Run the tool and post its result over the job queue."""
    stage = "setup"
    try:
        if sys.platform.startswith("linux") and memory_limit_mb:
            import resource
            cap = memory_limit_mb * 1024 * 1024
            resource.setrlimit(resource.RLIMIT_AS, (cap, cap))
        from .tools import REGISTRY  # imported here: spawn starts a fresh interpreter
        stage = "run tool"
        res = REGISTRY[slug].fn(files, extra, options, limits)
        stage = "publish result"
        q.put(("ok", (res.data, res.filename, res.mime, res.meta)))
    except ToolError as e:
        q.put(("tool_error", (e.code, e.message, e.status)))
    except MemoryError:
        q.put(("tool_error", _MEMORY_ERROR))
    except Exception as exc:
        _report_crash(q, stage, exc)


def _report_crash(q: Queue, stage: str, exc: Exception) -> None:
    """Send stack frames and the exception type without messages or locals."""
    frames = "".join(
        f'  File "{frame.f_code.co_filename}", line {line}, '
        f'in {frame.f_code.co_name}\n'
        for frame, line in traceback.walk_tb(exc.__traceback__)
    )
    q.put(("crash", (stage, frames, type(exc).__name__)))


def _session_child(
    target: JobTarget,
    workspace: str,
    q: Queue,
    slug: str,
    files: Uploads,
    extra: Extras,
    options: Options,
    limits: Limits,
    memory_limit_mb: int,
) -> None:
    """Isolate the job and its descendants before running any tool code."""
    try:
        os.setsid()
        tempfile.tempdir = workspace
        os.environ["TMPDIR"] = workspace
        target(q, slug, files, extra, options, limits, memory_limit_mb)
    except Exception as exc:
        _report_crash(q, "job process", exc)


def _kill_group(p: BaseProcess) -> None:
    """Kill the session's process group and handle a timeout during spawn."""
    pid = p.pid
    assert pid is not None
    try:
        os.killpg(pid, signal.SIGKILL)
    except ProcessLookupError:
        # The child may still be starting and could create its group now.
        p.kill()
        try:
            os.killpg(pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


def _death_reason(exitcode: int | None) -> str:
    """Human-readable reason for a child that ended without a result (for the log only)."""
    if exitcode is not None and exitcode < 0:
        try:
            return f"killed by {signal.Signals(-exitcode).name}"
        except ValueError:
            return f"killed by signal {-exitcode}"
    return f"exit code {exitcode}"


def _wait_for_message(
    q: Queue, p: BaseProcess, slug: str, timeout: float,
) -> tuple[str, Any]:
    """Wait for a message, a child exit, or the job deadline."""
    deadline = time.monotonic() + timeout
    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ToolError(*_TIMEOUT_ERROR)
        try:
            return q.get(timeout=min(POLL_SECONDS, remaining))
        except queue.Empty:
            if p.is_alive():
                continue
        # the child is gone: a result it posted just before exiting may still be in the pipe
        try:
            return q.get(timeout=LATE_RESULT_SECONDS)
        except queue.Empty:
            log.error("job %s: worker process died without a result (%s)", slug, _death_reason(p.exitcode))
            if p.exitcode == -signal.SIGKILL:  # the usual signature of the kernel / cgroup OOM killer
                raise ToolError(*_MEMORY_ERROR) from None
            raise ToolError(*_FAILED_ERROR) from None


def run_isolated(
    slug: str,
    files: Uploads,
    extra: Extras,
    options: Options,
    limits: Limits,
    timeout: float,
    memory_limit_mb: int,
    _target: JobTarget | None = None,
) -> Result:
    """Run a job in a fresh session with a parent-owned temporary workspace."""
    if sys.platform.startswith("linux"):
        os.environ.setdefault("MALLOC_ARENA_MAX", MALLOC_ARENAS)
    ctx = mp.get_context("spawn")
    with tempfile.TemporaryDirectory(prefix="st_job_") as workspace:
        q = ctx.Queue(maxsize=1)
        p = ctx.Process(
            target=_session_child,
            args=(
                _target or _child, workspace, q, slug, files, extra, options,
                limits, memory_limit_mb,
            ),
            daemon=True,
        )
        try:
            p.start()
            try:
                kind, payload = _wait_for_message(q, p, slug, timeout)
            finally:
                _kill_group(p)
                p.join()
                p.close()
        finally:
            q.close()
    if kind == "ok":
        return Result(*payload)
    if kind == "tool_error":
        raise ToolError(*payload)
    stage, frames, exc_type = payload
    log.error(
        "job %s: unexpected exception during %s\n"
        "Traceback (most recent call last):\n%s%s",
        slug, stage, frames, exc_type,
    )
    raise ToolError(*_FAILED_ERROR)
