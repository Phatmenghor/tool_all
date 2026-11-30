"""Runs each job in its own short-lived process so a hung or memory-hungry conversion can be killed (hard timeout)
and can never take the API process down. Inputs/outputs move by value; nothing is shared or written outside a temp dir."""
from __future__ import annotations

import multiprocessing as mp
import queue
import sys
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


def run_isolated(slug, files, extra, options, limits, timeout, memory_limit_mb):
    from .errors import ToolError
    ctx = mp.get_context("spawn")
    q = ctx.Queue(maxsize=1)
    p = ctx.Process(target=_child, args=(q, slug, files, extra, options, limits, memory_limit_mb), daemon=True)
    p.start()
    try:
        kind, payload = q.get(timeout=timeout)
    except queue.Empty:
        p.kill()
        if p.exitcode not in (0, None) or not p.is_alive():
            p.join(2)
        raise ToolError("TIMEOUT", "Processing took too long and was stopped. Try a smaller file or fewer pages.", 504) from None
    finally:
        p.join(5)
        if p.is_alive():
            p.kill()
    if kind == "ok":
        return Result(*payload)
    if kind == "tool_error":
        raise ToolError(*payload)
    raise ToolError("PROCESSING_FAILED", "The file could not be processed. It may be damaged or use unsupported features.", 422)
