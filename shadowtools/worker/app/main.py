"""ShadowTools worker: one stateless FastAPI service that executes document tools. Internal only: every call must carry the
shared X-Worker-Key, and the backend (not browsers) is the only caller. Nothing is stored; results stream back to the caller.
Image/file results are returned to the backend, which alone publishes them (the worker holds no storage credentials)."""
from __future__ import annotations

import asyncio
import hmac
import json
import logging
import threading
from contextlib import asynccontextmanager
from functools import partial
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response

from .config import MB, Settings, load_settings
from .errors import ToolError
from .runner import run_isolated
from .tools import REGISTRY, availability
from .tools import file_common as fc
from .validation import Limits, limits_from_request, parse_json_object

log = logging.getLogger("shadowtools.worker")

MAX_RESULT_NAME = 120
LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"


def envelope(success: bool, message: str, data: Any = None, status: int = 200) -> JSONResponse:
    """The JSON shape every non-file response uses: {success, message, data}."""
    return JSONResponse({"success": success, "message": message, "data": data}, status_code=status)


async def read_upload(up: UploadFile, limits: Limits) -> tuple[str, bytes]:
    """Read one upload, never buffering more than the per-file limit."""
    data = await up.read(limits.max_file_bytes + 1)
    if len(data) > limits.max_file_bytes:
        raise ToolError("FILE_TOO_LARGE", f"File is larger than the {limits.max_file_bytes // MB} MB limit.", 413)
    return up.filename or "file", data


def register_error_handlers(app: FastAPI) -> None:
    """Map every failure to the envelope; details stay in the log, never in the response."""

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        return envelope(False, "Invalid request", {"errorCode": "VALIDATION_ERROR"}, 422)

    @app.exception_handler(ToolError)
    async def _tool(_: Request, exc: ToolError):
        return envelope(False, exc.message, {"errorCode": exc.code}, exc.status)

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception):
        log.exception("unhandled error")
        return envelope(False, "Unexpected server error", {"errorCode": "INTERNAL_ERROR"}, 500)


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or load_settings()
    # Limits concurrent conversions. A thread-level semaphore (taken inside the worker thread) stays correct regardless
    # of how many event loops / server workers call in, and never blocks the event loop itself.
    sem = threading.BoundedSemaphore(cfg.max_concurrent_jobs)

    def run_limited(*args):
        with sem:
            return run_isolated(*args)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        logging.basicConfig(level=logging.INFO, format=LOG_FORMAT)
        yield

    app = FastAPI(title="ShadowTools Worker", version="1.0.0", lifespan=lifespan,
                  docs_url=None, redoc_url=None, openapi_url=None)
    register_error_handlers(app)

    def require_key(x_worker_key: str | None = Header(default=None)) -> None:
        """Constant-time comparison of the shared key."""
        if not x_worker_key or not hmac.compare_digest(x_worker_key.encode(), cfg.api_key.encode()):
            raise ToolError("UNAUTHORIZED", "Unauthorized", 401)

    @app.get("/health")
    async def health():
        return envelope(True, "ok", {"status": "UP", "tools": availability()})

    @app.post("/v1/process", dependencies=[Depends(require_key)])
    async def process(tool: str = Form(...), options: str = Form("{}"), limits: str = Form("{}"),
                      files: list[UploadFile] = File(default=[]), extra_name: str | None = Form(None),
                      extra: UploadFile | None = File(None)):
        if tool not in REGISTRY:
            raise ToolError("UNKNOWN_TOOL", "Unknown tool.", 404)
        if not availability()[tool]:
            raise ToolError("CONVERTER_UNAVAILABLE", "This conversion is temporarily unavailable on this server.", 503)
        opts = parse_json_object(options)
        lim = limits_from_request(parse_json_object(limits), cfg)

        if len(files) != 1:
            raise ToolError("WRONG_FILE_COUNT", "Upload 1 PowerPoint presentation(s).")
        loaded = [await read_upload(files[0], lim)]
        if len(loaded[0][1]) > lim.max_batch_bytes:
            raise ToolError("BATCH_TOO_LARGE", "The file exceeds the batch limit.", 413)
        extras = {extra_name: await read_upload(extra, lim)} if extra is not None and extra_name else {}

        result = await asyncio.get_running_loop().run_in_executor(
            None, partial(run_limited, tool, loaded, extras, opts, lim, cfg.timeout_seconds, cfg.memory_limit_mb))
        return Response(result.data, media_type=result.mime, headers={
            "X-Result-Filename": fc.ascii_name(result.filename, "result", MAX_RESULT_NAME),
            "X-Result-Meta": json.dumps(result.meta, separators=(",", ":")),
            "X-Content-Type-Options": "nosniff"})

    return app
