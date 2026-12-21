"""Child-process targets for tests/test_runtime.py (spawn imports them by module path in the child)."""
import os
import signal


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
    import time
    time.sleep(30)
