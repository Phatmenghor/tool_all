"""ShadowTools worker: one stateless FastAPI service that executes document tools. Internal only: every call must carry the
shared X-Worker-Key, and the backend (not browsers) is the only caller. Nothing is stored; results stream back to the caller."""
from __future__ import annotations

import asyncio
import hmac
import threading
import json
import logging
from contextlib import asynccontextmanager
from functools import partial

from fastapi import Depends, FastAPI, File, Form, Header, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response

from .config import Settings, load_settings
from .errors import ToolError
from .runner import run_isolated
from .tools import NO_FILE_TOOLS, REGISTRY, availability
from .validation import Limits

log = logging.getLogger("shadowtools.worker")


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or load_settings()
    # Limits concurrent conversions. A thread-level semaphore (taken inside the worker thread) stays correct regardless
    # of how many event loops / server workers call in, and never blocks the event loop itself.
    sem = threading.BoundedSemaphore(cfg.max_concurrent_jobs)

    def run_limited(*args):
        with sem:
            return run_isolated(*args)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
        yield

    app = FastAPI(title="ShadowTools Worker", version="1.0.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    def envelope(success: bool, message: str, data=None, status: int = 200) -> JSONResponse:
        return JSONResponse({"success": success, "message": message, "data": data}, status_code=status)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        return envelope(False, "Invalid request", {"errorCode": "VALIDATION_ERROR"}, 422)

    @app.exception_handler(ToolError)
    async def _tool(_: Request, exc: ToolError):
        return envelope(False, exc.message, {"errorCode": exc.code}, exc.status)

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception):
        log.exception("unhandled error")  # details stay in the log, never in the response
        return envelope(False, "Unexpected server error", {"errorCode": "INTERNAL_ERROR"}, 500)

    def require_key(x_worker_key: str | None = Header(default=None)) -> None:
        if not x_worker_key or not hmac.compare_digest(x_worker_key, cfg.api_key):
            raise ToolError("UNAUTHORIZED", "Unauthorized", 401)

    @app.get("/health")
    async def health():
        return envelope(True, "ok", {"status": "UP", "tools": availability()})

    @app.post("/v1/process", dependencies=[Depends(require_key)])
    async def process(tool: str = Form(...), options: str = Form("{}"), limits: str = Form("{}"),
                      files: list[UploadFile] = File(default=[]), extra_name: str | None = Form(None), extra: UploadFile | None = File(None)):
        if tool not in REGISTRY:
            raise ToolError("UNKNOWN_TOOL", "Unknown tool.", 404)
        if not availability()[tool]:
            raise ToolError("CONVERTER_UNAVAILABLE", "This conversion is temporarily unavailable on this server.", 503)
        try:
            opts = json.loads(options or "{}")
            lim_raw = json.loads(limits or "{}")
            assert isinstance(opts, dict) and isinstance(lim_raw, dict)
        except Exception:
            raise ToolError("VALIDATION_ERROR", "options and limits must be JSON objects.", 422) from None
        lim = Limits(
            max_file_bytes=min(int(lim_raw.get("maxFileBytes", 15 * 1024 * 1024)), cfg.hard_max_file_bytes),
            max_pages=min(int(lim_raw.get("maxPages", 50)), cfg.hard_max_pages),
            max_dpi=min(int(lim_raw.get("maxDpi", 150)), cfg.hard_max_dpi),
            max_output_bytes=min(int(lim_raw.get("maxOutputBytes", 100 * 1024 * 1024)), cfg.hard_max_file_bytes),
            max_batch_bytes=max(1, int(lim_raw.get("maxBatchBytes", 500 * 1024 * 1024))))

        async def read(up: UploadFile) -> tuple[str, bytes]:
            data = await up.read(lim.max_file_bytes + 1)  # never buffer more than the limit
            if len(data) > lim.max_file_bytes:
                raise ToolError("FILE_TOO_LARGE", f"File is larger than the {lim.max_file_bytes // (1024 * 1024)} MB limit.", 413)
            return up.filename or "file", data

        loaded = []
        batch_total = 0
        for f in files:
            item = await read(f)
            batch_total += len(item[1])
            if batch_total > lim.max_batch_bytes:
                raise ToolError("BATCH_TOO_LARGE", f"The files together are larger than the {lim.max_batch_bytes // (1024 * 1024)} MB batch limit.", 413)
            loaded.append(item)
        if tool in NO_FILE_TOOLS and loaded:
            raise ToolError("WRONG_FILE_COUNT", "This tool does not take files.")
        extras = {extra_name: await read(extra)} if extra is not None and extra_name else {}
        result = await asyncio.get_running_loop().run_in_executor(
            None, partial(run_limited, tool, loaded, extras, opts, lim, cfg.timeout_seconds * min(max(len(loaded), 1), 5), cfg.memory_limit_mb))
        safe_name = "".join(c for c in result.filename if c.isalnum() or c in "._- ")[:120] or "result"
        return Response(result.data, media_type=result.mime, headers={
            "X-Result-Filename": safe_name, "X-Result-Meta": json.dumps(result.meta, separators=(",", ":"))})

    return app
