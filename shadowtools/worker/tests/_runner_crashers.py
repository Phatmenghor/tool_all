"""Child-process targets for tests/test_runtime.py (spawn imports them by module path in the child)."""
import json
import os
import signal
import subprocess
import sys
import tempfile
import time
from multiprocessing.queues import Queue
from pathlib import Path


def segfault_child(q, *args):
    os.kill(os.getpid(), signal.SIGSEGV)


def sigkill_child(q, *args):
    os.kill(os.getpid(), signal.SIGKILL)


def exit_child(q, *args):
    os._exit(3)


def ok_then_exit_child(q, *args):
    q.put(("ok", (b"done", "x.txt", "text/plain", {})))


def env_child(q, *args):
    q.put(("ok", (os.environ.get("MALLOC_ARENA_MAX", "").encode(), "env.txt", "text/plain", {})))


def slow_child(q, *args):
    time.sleep(30)


def descendant_child(
    q: Queue, slug: str, files: list, extra: dict, options: dict, *args: object,
) -> None:
    """Start a descendant that holds a lock until the process group is killed."""
    marker = Path(options["marker"])
    workspace = Path(tempfile.gettempdir())
    (workspace / "profile").mkdir()
    code = (
        "import fcntl, sys, time\n"
        "with open(sys.argv[1], 'w') as lock:\n"
        "    fcntl.flock(lock, fcntl.LOCK_EX)\n"
        "    print('ready', flush=True)\n"
        "    time.sleep(30)\n"
    )
    with subprocess.Popen(
        [sys.executable, "-c", code, str(marker.with_suffix(".lock"))],
        stdout=subprocess.PIPE,
    ) as descendant:
        assert descendant.stdout is not None
        assert descendant.stdout.readline() == b"ready\n"
        marker.write_text(json.dumps({
            "pid": os.getpid(),
            "group": os.getpgrp(),
            "session": os.getsid(0),
            "workspace": str(workspace),
        }))
        descendant.wait()


def unexpected_child(q: Queue, *args: object) -> None:
    """Raise an unexpected exception whose message must stay private."""
    detail = "private upload filename"
    raise RuntimeError(detail)
