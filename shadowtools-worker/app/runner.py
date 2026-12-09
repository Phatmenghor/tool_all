"""Runs each job in its own short-lived process so a hung or memory-hungry conversion can be killed (hard timeout)
and can never take the API process down. Inputs/outputs move by value; nothing is shared or written outside a temp dir."""
from __future__ import annotations

import logging
import multiprocessing as mp
import os
import queue
import signal
import sys
import time
from dataclasses import dataclass, field


@dataclass
class Result:
    data: bytes
    filename: str
    mime: str
    meta: dict = field(default_factory=dict)


def _child(q, slug, files, extra, options, limits, memory_limit_mb):
    try:
        if sys.platform.startswith("linux") and memory_limit_mb:
            import resource
            cap = memory_limit_mb * 1024 * 1024
            resource.setrlimit(resource.RLIMIT_AS, (cap, cap))
        from .errors import ToolError
        from .tools import REGISTRY
        try:
            res = REGISTRY[slug].fn(files, extra, options, limits)
            q.put(("ok", (res.data, res.filename, res.mime, res.meta)))
        except ToolError as e:
            q.put(("tool_error", (e.code, e.message, e.status)))
    except MemoryError:
        q.put(("tool_error", ("RESOURCE_LIMIT", "The file needs more memory than is allowed.", 413)))
    except Exception:  # never leak internals: the parent logs a generic failure
        q.put(("crash", None))


log = logging.getLogger("shadowtools.worker.runner")


def _death_reason(exitcode: int | None) -> str:
    if exitcode is not None and exitcode < 0:
        try:
            return f"killed by {signal.Signals(-exitcode).name}"
        except ValueError:
            return f"killed by signal {-exitcode}"
    return f"exit code {exitcode}"


def run_isolated(slug, files, extra, options, limits, timeout, memory_limit_mb, _target=None):
    """Run one job in a fresh process. The parent watches the child while it waits: a child that dies without
    posting a result (native crash such as SIGSEGV/SIGILL, or the kernel OOM killer) is reported at once as a
    structured error instead of being mistaken for a 120 s TIMEOUT."""
    from .errors import ToolError
    if sys.platform.startswith("linux"):
        # glibc gives every thread its own malloc arena and reserves up to 64 MB of *address space* for each. Thread
        # pools in native libs (onnxruntime under PyMuPDF 2.x's table/layout model) then blow through the RLIMIT_AS
        # cap set in the child, and onnxruntime deadlocks creating its session instead of failing (seen as a 120 s
        # TIMEOUT on pdf-to-excel / pdf-to-markdown). Few arenas keep virtual size close to real use, so the memory
        # cap stays as strict as before. glibc reads this at start-up, so it has to be in the spawned child's env.
        os.environ.setdefault("MALLOC_ARENA_MAX", "2")
        # Native thread pools (onnxruntime, OpenMP/BLAS) size themselves by CPU count, and every pool thread reserves
        # its own stack + arena address space. On an 8-CPU host that alone pushed pdf-to-markdown / pdf-to-excel past
        # the 2 GB RLIMIT_AS (onnxruntime std::bad_alloc -> 422), while a 4-CPU host passed. One job = one process,
        # and many jobs run side by side, so each child uses a single native thread: same result, a memory need that
        # no longer depends on the host's core count, and the cap stays strict.
        for var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
            os.environ.setdefault(var, "1")
    ctx = mp.get_context("spawn")
    q = ctx.Queue(maxsize=1)
    p = ctx.Process(target=_target or _child, args=(q, slug, files, extra, options, limits, memory_limit_mb), daemon=True)
    p.start()
    deadline = time.monotonic() + timeout
    try:
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                p.kill()
                p.join(2)
                raise ToolError("TIMEOUT", "Processing took too long and was stopped. Try a smaller file or fewer pages.", 504)
            try:
                kind, payload = q.get(timeout=min(0.25, remaining))
                break
            except queue.Empty:
                if p.is_alive():
                    continue
                # the child is gone: a result it posted just before exiting may still be in the pipe
                try:
                    kind, payload = q.get(timeout=1.0)
                    break
                except queue.Empty:
                    reason = _death_reason(p.exitcode)
                    log.error("job %s: worker process died without a result (%s)", slug, reason)
                    if p.exitcode == -signal.SIGKILL:  # the usual signature of the kernel / cgroup OOM killer
                        raise ToolError("RESOURCE_LIMIT", "The file needs more memory than is allowed.", 413) from None
                    raise ToolError("PROCESSING_FAILED", "The file could not be processed. It may be damaged or use unsupported features.", 422) from None
    finally:
        p.join(5)
        if p.is_alive():
            p.kill()
    if kind == "ok":
        return Result(*payload)
    if kind == "tool_error":
        raise ToolError(*payload)
    raise ToolError("PROCESSING_FAILED", "The file could not be processed. It may be damaged or use unsupported features.", 422)
