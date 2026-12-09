"""ShadowTools Gemini 50% End-to-End Test & Deep Output Verification Suite (Categories 20-38).

Usage:
  D:\\Development\\tool_all\\shadowtools-worker\\.venv\\Scripts\\python.exe -u D:\\Development\\tool_all\\test-suite\\run_gemini_tests.py
  Optional flags: --only slug1,slug2  --category <slug>  --workers 3  --cached  --worker http://127.0.0.1:8091  --skip-backend-jobs
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import csv
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import warnings
import zipfile
from collections import defaultdict
from pathlib import Path

import docx
import httpx
import openpyxl
import pymupdf
from PIL import Image


class PoliteTransport(httpx.HTTPTransport):
    """Retries HTTP 429 (rate limited): waits for Retry-After (default 5 s), up to 5 minutes per request."""

    def handle_request(self, request):
        deadline = time.time() + 300
        while True:
            resp = super().handle_request(request)
            if resp.status_code != 429 or time.time() > deadline:
                return resp
            resp.read()
            resp.close()
            try:
                wait = float(resp.headers.get("retry-after") or 5)
            except ValueError:
                wait = 5.0
            time.sleep(min(max(wait, 1.0), 30.0))


def polite_client(**kw) -> httpx.Client:
    return httpx.Client(transport=PoliteTransport(), **kw)

sys.path.insert(0, str(Path(__file__).resolve().parent / "lib"))
import negatives as NEG  # noqa: E402

warnings.filterwarnings("ignore")
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

SUITE_DIR = Path(__file__).resolve().parent
ROOT_DIR = SUITE_DIR.parent
FIXTURES_DIR = SUITE_DIR / "fixtures"
OUTPUTS_DIR = SUITE_DIR / "outputs" / "gemini"
REPORTS_DIR = SUITE_DIR / "reports"
CACHE_PATH = SUITE_DIR / "gemini_catalog_cache.json"
FIXES_MD = SUITE_DIR / "lib" / "GEMINI_FIXES.md"

BACKEND_URL = os.environ.get("BACKEND_URL", "http://127.0.0.1:8081")
WORKER_URL = os.environ.get("WORKER_URL", "http://127.0.0.1:8090")


def resolve_worker_key() -> str:
    k = os.environ.get("WORKER_API_KEY", "").strip()
    env_file = ROOT_DIR / ".env"
    if not k and env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("WORKER_API_KEY="):
                k = line.split("=", 1)[1].strip().strip('"').strip("'")
                break
    if not k:
        sys.exit("WORKER_API_KEY is not set (environment or the root .env file).")
    return k


def find_ffprobe() -> str | None:
    return shutil.which("ffprobe")


def run_ffprobe_bytes(data: bytes, ext: str) -> dict | None:
    """Run ffprobe locally if present, otherwise inside the Docker worker container/image."""
    local = find_ffprobe()
    if local:
        with tempfile.NamedTemporaryFile(suffix=ext or ".bin", delete=False) as tf:
            tf.write(data)
            tmp_path = tf.name
        try:
            r = subprocess.run([local, "-v", "error", "-show_format", "-show_streams", "-of", "json", tmp_path], capture_output=True, timeout=20)
            if r.returncode != 0:
                raise RuntimeError(r.stderr.decode("utf-8", "replace")[:140])
            return json.loads(r.stdout.decode("utf-8") or "{}")
        finally:
            try:
                os.remove(tmp_path)
            except OSError:
                pass

    docker = shutil.which("docker")
    if not docker:
        return None
    # Prefer running container tool_all-worker-1; fall back to ephemeral tool_all-worker container
    running = subprocess.run([docker, "ps", "-q", "-f", "name=^/tool_all-worker-1$"], capture_output=True, text=True, timeout=5)
    safe_ext = re.sub(r"[^a-z0-9.]", "", ext or ".bin") or ".bin"
    cmd_sh = f"cat > /tmp/probe_in{safe_ext} && ffprobe -v error -show_format -show_streams -of json /tmp/probe_in{safe_ext}; rc=$?; rm -f /tmp/probe_in{safe_ext}; exit $rc"
    if running.returncode == 0 and running.stdout.strip():
        r = subprocess.run([docker, "exec", "-i", "tool_all-worker-1", "sh", "-c", cmd_sh], input=data, capture_output=True, timeout=30)
    else:
        r = subprocess.run([docker, "run", "--rm", "-i", "--entrypoint", "sh", "tool_all-worker", "-c", cmd_sh], input=data, capture_output=True, timeout=30)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode("utf-8", "replace")[:140])
    return json.loads(r.stdout.decode("utf-8") or "{}")


GEMINI_CATEGORIES = [
    "accounting-invoicing-tools",
    "business-ecommerce-tools",
    "printing-scanning-tools",
    "project-productivity-tools",
    "education-career-forms-tools",
    "location-geography-tools",
    "real-estate-tools",
    "engineering-science-tools",
    "health-fitness-tools",
    "cooking-recipe-tools",
    "audio-tools",
    "video-tools",
    "database-tools",
    "system-admin-tools",
    "api-integration-tools",
    "email-communication-tools",
    "household-daily-life-tools",
    "ai-prompt-utilities",
    "legal-compliance-tools",
]

EXT_FIXTURE_MAP = {
    ".pdf": ["sample.pdf"],
    ".png": ["sample.png", "sample2.png"],
    ".jpg": ["sample.jpg", "sample.png"],
    ".jpeg": ["sample.jpg", "sample2.png"],
    ".webp": ["sample.png", "sample2.png"],
    ".bmp": ["img/sample.bmp", "sample.png"],
    ".csv": ["sample.csv"],
    ".txt": ["sample.txt"],
    ".tsv": ["sample.csv"],
    ".json": ["sample.json"],
    ".geojson": ["sample.geojson"],
    ".gpx": ["sample.gpx"],
    ".kml": ["sample.gpx"],
    ".xml": ["sample.gpx"],
    ".sqlite": ["sample1.sqlite", "sample2.sqlite"],
    ".sqlite3": ["sample1.sqlite", "sample2.sqlite"],
    ".db": ["sample1.sqlite", "sample2.sqlite"],
    ".eml": ["sample.eml"],
    ".jsonl": ["sample.jsonl"],
    ".wav": ["sample.wav", "sample2.wav"],
    ".mp3": ["sample.mp3", "sample2.mp3"],
    ".flac": ["sample.wav", "sample2.wav"],
    ".ogg": ["sample.wav", "sample2.wav"],
    ".m4a": ["sample.mp3", "sample2.mp3"],
    ".aac": ["sample.mp3", "sample2.mp3"],
    ".opus": ["sample.wav", "sample2.wav"],
    ".wma": ["sample.wav", "sample2.wav"],
    ".mp4": ["sample.mp4", "sample2.mp4"],
    ".mov": ["sample.mp4", "sample2.mp4"],
    ".mkv": ["sample.mp4", "sample2.mp4"],
    ".webm": ["sample.mp4", "sample2.mp4"],
    ".avi": ["sample.mp4", "sample2.mp4"],
    ".m4v": ["sample.mp4", "sample2.mp4"],
    ".srt": ["sample.srt"],
    ".html": ["sample.html"],
    ".sql": ["sample.sql"],
    ".log": ["sample.log"],
    ".ics": ["sample.ics"],
}

SLUG_OVERRIDES: dict[str, dict] = {
    "double-entry-journal-validator": {
        "rows": "entry,account,debit,credit\nJE-001,Cash,1000,0\nJE-001,Revenue,0,1000\n"
    },
    "bank-reconciliation-matcher": {
        "statement": "date,description,amount\n2026-12-01,Client Payment,500.00\n2026-12-02,Office Rent,-200.00\n",
        "book": "date,description,amount\n2026-12-01,Client Payment,500.00\n2026-12-02,Office Rent,-200.00\n",
    },
    "accounts-receivable-aging-analyzer": {
        "rows": "invoice,customer,amount,due_date\nINV-101,Acme Co,1200,2026-11-01\nINV-102,Beta Ltd,850,2026-12-01\n"
    },
    "expense-ledger-csv-summarizer": {
        "rows": "date,category,amount,description\n2026-12-01,Software,49.00,Cloud subscription\n2026-12-02,Travel,120.00,Client taxi\n"
    },
    "abc-inventory-classifier": {
        "rows": "sku,unit_cost,annual_qty\nSKU-01,150,200\nSKU-02,20,500\nSKU-03,5,100\n"
    },
    "csv-to-prompt-jsonl-builder": {
        "csv": "question,answer,topic\nWhat is VAT?,Value Added Tax,finance\nHow to save?,Cut fixed costs,budget\n",
        "system_col": "topic",
    },
    "prompt-template-variable-expander": {
        "template": "Write a {{tone}} description for {{product}} in {{words}} words.",
        "data": "product,tone,words\nCoffee Maker,friendly,40\nSmart Watch,professional,50\n",
    },
    "tool-function-calling-schema-validator": {
        "tools": json.dumps([
            {
                "type": "function",
                "function": {
                    "name": "get_weather",
                    "description": "Get weather for a city",
                    "parameters": {
                        "type": "object",
                        "properties": {"city": {"type": "string"}},
                        "required": ["city"],
                    },
                },
            }
        ])
    },
    "structured-output-json-schema-builder": {
        "sample": json.dumps({"name": "Dara", "age": 31, "email": "dara@example.com", "active": True, "tags": ["a", "b"]})
    },
    "chat-transcript-json-markdown-converter": {
        "data": json.dumps({"messages": [{"role": "system", "content": "You are helpful."}, {"role": "user", "content": "Hello!"}, {"role": "assistant", "content": "Hi there!"}]})
    },
    "finetuning-jsonl-validator-counter": {
        "jsonl": json.dumps({"messages": [{"role": "system", "content": "You are concise."}, {"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hello!"}]})
    },
    "cron-expression-explainer-next-runs": {"expression": "*/15 * * * *"},
    "dockerfile-lint-best-practices": {
        "dockerfile": "FROM python:3.14-slim\nWORKDIR /app\nCOPY . .\nUSER 1000\nCMD [\"python\", \"app.py\"]\n"
    },
    "nginx-server-block-generator": {"server_name": "app.example.com", "upstream": "http://127.0.0.1:8080"},
    "systemd-service-timer-generator": {"name": "shadowtools", "exec_start": "/usr/bin/python3 /opt/app.py"},
    "curl-to-code-converter": {
        "curl": "curl -X POST https://api.example.com/v1/orders -H 'Content-Type: application/json' -d '{\"id\":1}'"
    },
    "openapi-path-endpoint-lister": {
        "spec": json.dumps({
            "openapi": "3.0.0",
            "info": {"title": "Orders API", "version": "1.0.0"},
            "paths": {"/orders": {"get": {"summary": "List orders"}, "post": {"summary": "Create order"}}},
        })
    },
    "sql-formatter-pretty-printer": {"sql": "select id, name from users where active=1 order by id desc;"},
    "sql-create-table-generator": {"columns": "id INT PRIMARY KEY, name VARCHAR(100), created_at TIMESTAMP"},
    "sql-to-json-schema-converter": {"sql": "CREATE TABLE users (id INT PRIMARY KEY, email VARCHAR(255) NOT NULL, age INT);"},
    "json-to-sql-insert-generator": {
        "table": "users",
        "data": json.dumps([{"id": 1, "name": "Alice"}, {"id": 2, "name": "Bob"}]),
    },
    "sqlite-readonly-query-runner": {"query": "SELECT id, name, price FROM items ORDER BY id;"},
    "sqlite-table-exporter": {"table": "items"},
    "eml-raw-email-header-inspector": {
        "headers": "From: sender@example.com\nTo: receiver@example.com\nSubject: Test\nAuthentication-Results: spf=pass dkim=pass dmarc=pass\n"
    },
    "bundle-pricing-margin-calculator": {"items": "T-shirt | 25 | 9\nCap | 15 | 5\n"},
    "unit-price-comparator": {"items": "Small jar | 3.50 | 250 | g\nLarge jar | 6.00 | 500 | g\n"},
    "decision-weighted-scoring-matrix": {
        "criteria": "Price | 3\nQuality | 5\nSpeed | 2\n",
        "scores": "option,Price,Quality,Speed\nVendor A,8,9,7\nVendor B,6,8,9\n",
    },
    "checklist-markdown-to-printable-pdf": {"items": "# Before launch\n- [ ] Verify backups\n- [x] Run smoke tests\n"},
    "okr-goal-progress-calculator": {
        "rows": "objective,key_result,start,current,target,weight\nGrow revenue,ARR,100,145,160,50\nImprove reliability,Uptime,99.0,99.7,99.9,50\n"
    },
    "raci-responsibility-matrix-builder": {"matrix": "task,PM,Dev,QA,Client\nDesign,A,R,C,I\nTesting,I,C,R,A\n"},
    "word-bank-matching-worksheet-pdf": {
        "pairs": "Rain | Water falling from clouds\nWind | Moving air\nSun | Star at the center of our solar system\nCloud | Visible water droplets in the sky\n"
    },
    "printable-survey-questionnaire-pdf": {
        "questions": "# About your visit\n[likert] How satisfied are you with our service?\n[yesno] Would you recommend us to a friend?\n"
    },
    "job-application-tracker-csv-builder": {
        "rows": "company,role,applied,stage,follow_up\nAcme Corp,Backend Engineer,2026-12-01,Interview,2026-12-10\nBeta Ltd,Platform Engineer,2026-12-02,Applied,2026-12-12\n"
    },
    "weighted-final-grade-needed-calculator": {
        "grades": "Homework | 90 | 25\nMidterm | 84 | 25\n",
        "final_weight": 50.0,
        "target": 85.0,
    },
    "quiz-exam-randomizer-pdf": {
        "questions": "1. What is the capital of Cambodia?\nA) Phnom Penh\nB) Siem Reap\nC) Battambang\nAnswer: A\n\n2. What is 2 + 2?\nA) 3\nB) 4\nC) 5\nAnswer: B\n"
    },
    "geojson-bounding-box-centroid-extractor": {
        "content": (FIXTURES_DIR / "sample.geojson").read_text(encoding="utf-8")
    },
    "geojson-validator-simplifier": {
        "content": (FIXTURES_DIR / "sample.geojson").read_text(encoding="utf-8")
    },
    "gpx-track-stats-analyzer": {
        "content": (FIXTURES_DIR / "sample.gpx").read_text(encoding="utf-8")
    },
    "gpx-kml-geojson-converter": {
        "content": (FIXTURES_DIR / "sample.geojson").read_text(encoding="utf-8"),
        "to": "kml",
    },
    "gps-polygon-area-perimeter-calculator": {
        "points": "11.5564, 104.9282\n11.5600, 104.9300\n11.5580, 104.9350\n11.5540, 104.9320\n"
    },
    "stoichiometry-limiting-reactant-calculator": {"equation": "2H2 + O2 -> 2H2O", "amounts": "H2 = 4\nO2 = 32\n"},
    "ideal-gas-law-calculator": {"pressure": "1", "volume": "", "moles": "1", "temp": "273.15"},
    "physics-kinematics-projectile-calculator": {"mode": "suvat", "s": "", "u": "0", "v": "", "a": "9.81", "t": "2"},
    "capacitor-series-parallel-reactance-calculator": {"values": "10\n22\n47\n"},
    "sql-insert-to-json-csv-converter": {
        "sql": "INSERT INTO users (id, name, note) VALUES (1, 'Dara', 'it''s ok'), (2, 'Sok', NULL);"
    },
    "json-csv-to-sql-ddl-inserts": {
        "data": "id,name,price,created\n1,Laptop,999.50,2026-12-01\n2,Mouse,25.00,2026-12-02\n"
    },
    "docker-compose-validator-mapper": {
        "compose": "services:\n  web:\n    image: nginx:1.30.6\n    ports:\n      - \"80:80\"\n  api:\n    image: python:3.14-slim\n    depends_on:\n      - web\n"
    },
    "graphql-variables-extractor": {
        "query": "query Search($term: String!, $first: Int = 10, $tags: [String!]) { search(term: $term, first: $first, tags: $tags) { id title } }"
    },
    "sse-event-stream-parser": {
        "stream": "event: message\nid: 1\ndata: {\"status\":\"ok\"}\n\nevent: done\nid: 2\ndata: complete\n\n"
    },
    "grpc-proto-to-json-template": {
        "proto": "syntax = \"proto3\";\nmessage User {\n  string id = 1;\n  string email = 2;\n  bool active = 3;\n}\n",
        "message": "User",
    },
    "json-rpc-request-response-validator": {
        "payload": json.dumps([
            {"jsonrpc": "2.0", "method": "subtract", "params": [42, 23], "id": 1},
            {"jsonrpc": "2.0", "result": 19, "id": 1},
        ])
    },
    "graphql-sdl-to-typescript-converter": {
        "sdl": "type User {\n  id: ID!\n  name: String!\n  age: Int\n}\n"
    },
    "graphql-query-formatter-minifier": {
        "query": "query GetUser($id: ID!, $first: Int = 10) { user(id: $id) { id name email } }"
    },
    "curl-to-multi-language-converter": {
        "curl": "curl -X POST https://api.example.com/users -H 'Content-Type: application/json' -d '{\"name\":\"Dara\"}'"
    },
    "postman-collection-converter": {
        "collection": json.dumps({
            "info": {"name": "Shop API", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
            "item": [{"name": "List items", "request": {"method": "GET", "url": "https://api.example.com/items"}}],
        })
    },
    "mailto-link-builder": {
        "to": "support@example.com",
        "cc": "boss@example.com",
        "bcc": "audit@example.com",
        "subject": "Order #1234 question",
        "body": "Hello support team,",
        "label": "Email support",
    },
    "dkim-dns-record-formatter": {"public_key": (FIXTURES_DIR / "sample_rsa_pub.pem").read_text(encoding="utf-8")},
    "itemized-receipt-tax-tip-splitter": {
        "people": "Ann\nBen\nCy\n",
        "items": "Pizza | 24 | Ann, Ben, Cy\nSalad | 12 | Ann, Ben\n",
    },
    "roommate-chore-rotation-schedule-pdf": {"people": "Dara\nSokha\nVanna\n", "chores": "Kitchen\nLiving Room\nTrash\n"},
    "group-expense-debt-settler": {
        "expenses": "Alice | 90 | Alice, Bob, Carol | Dinner\nBob | 30 | Alice, Bob, Carol | Taxi\n",
        "people": "Alice\nBob\nCarol\n",
    },
    # Media duration-safe overrides matching our 2.5s-3.0s fixtures
    "audio-trimmer-cutter": {"start": "0:00", "end": "0:01.5"},
    "audio-ringtone-maker": {"start": "0:00", "length": 2},
    "audio-split-into-equal-segments": {"mode": "parts", "value": 2},
    "audio-fade-in-out-editor": {"fade_in": 0.5, "fade_out": 0.5},
    "audio-compressor-size-reducer": {"mode": "preset", "preset": "standard"},
    "video-trimmer-cutter": {"start": "0:00", "end": "0:01.5"},
    "video-split-into-equal-segments": {"mode": "parts", "value": 2},
    "video-fade-in-out-editor": {"fade_in": 0.5, "fade_out": 0.5},
    "video-to-gif-converter": {"start": "0:00", "duration": 1.5, "fps": 8, "width": 160},
    "video-frame-thumbnail-extractor": {"mode": "single", "time": "0:01"},
    "video-crop-dimensions": {"x": 10, "y": 10, "width": 160, "height": 120},
    "video-compressor-target-size": {"mode": "quality", "quality": "medium"},
    "video-watermark-text-overlay": {"text": "ShadowTools"},
}

BAD_TEXT_RE = re.compile(
    r"Traceback \(most recent call last\)|\bundefined\b(?!\s*(?:behaviou?r|variable|value|is|reference))|\[object Object\]|TODO: implement",
    re.I,
)


def pick_default_for_option(opt: dict, slug: str) -> object:
    name = (opt.get("name") or "").lower()
    otype = (opt.get("type") or "text").lower()
    default = opt.get("default")
    placeholder = opt.get("placeholder")

    if slug in SLUG_OVERRIDES and opt.get("name") in SLUG_OVERRIDES[slug]:
        return SLUG_OVERRIDES[slug][opt["name"]]

    if default not in (None, ""):
        return default

    example = opt.get("example")
    if example not in (None, ""):
        return example

    if otype in ("select", "radio"):
        choices = opt.get("choices") or opt.get("options") or []
        if choices:
            first = choices[0]
            return first.get("value") if isinstance(first, dict) else first
        return ""

    if otype == "boolean":
        return True

    if otype == "number":
        lo = opt.get("min")
        hi = opt.get("max")
        if lo is not None and hi is not None:
            return round((float(lo) + float(hi)) / 2, 2)
        if lo is not None:
            return lo
        return 10

    if isinstance(placeholder, str) and placeholder.strip():
        ph = placeholder.strip()
        if "leave empty" in ph.lower():
            return ""
        if not (ph.startswith(("{", "[")) and not ph.endswith(("}", "]"))):
            return ph

    if "json" in name:
        return (FIXTURES_DIR / "sample.json").read_text(encoding="utf-8")
    if "csv" in name or "ledger" in name or "journal" in name or "rows" in name:
        return (FIXTURES_DIR / "sample.csv").read_text(encoding="utf-8")
    if "sql" in name or "query" in name:
        return "SELECT id, name, price FROM items WHERE price > 10;"
    if "html" in name:
        return (FIXTURES_DIR / "sample.html").read_text(encoding="utf-8")
    if "email" in name or "recipient" in name or "sender" in name:
        return "team@example.com"
    if "url" in name or "endpoint" in name or "webhook" in name:
        return "https://api.example.com/v1/items?page=1"
    if "ip" in name or "cidr" in name or "subnet" in name:
        return "192.168.10.0/24"
    if "host" in name or "domain" in name:
        return "example.com"
    if "date" in name:
        return "2026-12-08"
    if "time" in name:
        return "09:30"
    if "cron" in name or "schedule" in name:
        return "0 9 * * 1-5"
    if "coord" in name or "geojson" in name:
        return (FIXTURES_DIR / "sample.geojson").read_text(encoding="utf-8")
    if "header" in name:
        return "From: sender@example.com\nTo: receiver@example.com\nSubject: Q4 Update\n"
    if "currency" in name:
        return "USD"
    return "Sample Value"


def build_options(tool: dict) -> dict:
    slug = tool["slug"]
    opts = {}
    for opt in tool["definition"].get("options") or []:
        val = pick_default_for_option(opt, slug)
        if val is not None:
            opts[opt["name"]] = val
    if slug in SLUG_OVERRIDES:
        opts.update(SLUG_OVERRIDES[slug])
    return opts


def pick_files(tool: dict) -> list[tuple[str, bytes]]:
    slug = tool["slug"]
    if slug == "audio-silence-trimmer-splitter":
        return [("sample_silence.wav", (FIXTURES_DIR / "sample_silence.wav").read_bytes())]
    if slug == "video-burn-srt-subtitles":
        return [
            ("sample.mp4", (FIXTURES_DIR / "sample.mp4").read_bytes()),
            ("sample.srt", (FIXTURES_DIR / "sample.srt").read_bytes()),
        ]
    if slug == "video-replace-add-audio-track":
        return [
            ("sample.mp4", (FIXTURES_DIR / "sample.mp4").read_bytes()),
            ("sample.mp3", (FIXTURES_DIR / "sample.mp3").read_bytes()),
        ]
    if slug == "video-image-slideshow-maker":
        return [
            ("sample.png", (FIXTURES_DIR / "sample.png").read_bytes()),
            ("sample2.png", (FIXTURES_DIR / "sample2.png").read_bytes()),
        ]

    fdef = tool["definition"].get("files")
    if not fdef:
        return []
    need = max(int(fdef.get("min") or 0), 0)
    if need == 0:
        return []
    accepts = [a.lower() for a in (fdef.get("accept") or [])]
    chosen: list[str] = []
    for ext in accepts:
        if ext in EXT_FIXTURE_MAP:
            chosen = EXT_FIXTURE_MAP[ext]
            break
    if not chosen:
        chosen = ["sample.txt"]
    result: list[tuple[str, bytes]] = []
    for i in range(need):
        rel = chosen[i % len(chosen)]
        p = FIXTURES_DIR / rel
        result.append((p.name, p.read_bytes()))
    return result


def check_nan_inf(obj) -> bool:
    if isinstance(obj, float):
        return math.isnan(obj) or math.isinf(obj)
    if isinstance(obj, dict):
        return any(check_nan_inf(v) for v in obj.values())
    if isinstance(obj, list):
        return any(check_nan_inf(v) for v in obj)
    return False


def verify_media_header(data: bytes, ext: str) -> str | None:
    if ext == ".wav" and not (data[:4] == b"RIFF" and data[8:12] == b"WAVE"):
        return "Bad WAV RIFF/WAVE header"
    if ext == ".mp3" and not (data[:3] == b"ID3" or (len(data) >= 2 and data[0] == 0xFF and (data[1] & 0xE0) == 0xE0)):
        return "Bad MP3 header"
    if ext in (".mp4", ".mov", ".m4a", ".m4r", ".m4v") and b"ftyp" not in data[:32]:
        return f"Bad {ext} ftyp box"
    if ext == ".flac" and data[:4] != b"fLaC":
        return "Bad FLAC header"
    if ext in (".ogg", ".opus") and data[:4] != b"OggS":
        return f"Bad {ext} OggS header"
    if ext in (".mkv", ".webm") and data[:4] != b"\x1a\x45\xdf\xa3":
        return f"Bad {ext} EBML header"
    if ext == ".avi" and not (data[:4] == b"RIFF" and data[8:12] == b"AVI "):
        return "Bad AVI RIFF header"
    return None


def verify_output(slug: str, category: str, data: bytes, content_type: str, filename: str, opts: dict) -> tuple[bool, str]:
    if not data:
        return False, "Empty response body (0 bytes)"

    ctype = (content_type or "").lower().split(";")[0].strip()
    ext = Path(filename or "").suffix.lower()

    if ext == ".pdf" or ctype == "application/pdf":
        try:
            if data[:5] != b"%PDF-":
                return False, "Missing %PDF- signature"
            doc = pymupdf.open(stream=data, filetype="pdf")
            pages = doc.page_count
            for pg in doc:
                pg.get_text()
            doc.close()
            if pages < 1:
                return False, "PDF has 0 pages"
            return True, f"Valid PDF ({pages}p, {len(data)}B)"
        except Exception as e:
            return False, f"Corrupt PDF: {e}"

    if ext in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg") or ctype.startswith("image/"):
        if ext == ".svg" or "svg" in ctype:
            txt = data.decode("utf-8", errors="replace")
            ok = "<svg" in txt.lower() and not BAD_TEXT_RE.search(txt)
            return ok, f"SVG ({len(data)}B)"
        try:
            img = Image.open(io.BytesIO(data))
            fmt = img.format
            img.verify()
            img2 = Image.open(io.BytesIO(data))
            img2.load()
            w, h = img2.size
            if w <= 0 or h <= 0:
                return False, f"Zero image dimensions: {w}x{h}"
            if slug == "video-to-gif-converter" and not getattr(img2, "is_animated", False) and getattr(img2, "n_frames", 1) < 2:
                return False, f"Expected multi-frame GIF, got n_frames={getattr(img2, 'n_frames', 1)}"
            return True, f"Valid {fmt} ({w}x{h}, {len(data)}B)"
        except Exception as e:
            return False, f"Corrupt image: {e}"

    if ext == ".zip" or ctype == "application/zip":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                bad = zf.testzip()
                if bad is not None:
                    return False, f"Corrupt zip entry: {bad}"
                names = zf.namelist()
                if not names:
                    return False, "Empty ZIP archive"
                if slug in ("audio-split-into-equal-segments", "video-split-into-equal-segments") and len(names) < 2:
                    return False, f"Expected >=2 split parts in ZIP, got {names}"
                return True, f"Valid ZIP ({len(names)} entries, {len(data)}B)"
        except Exception as e:
            return False, f"Invalid ZIP: {e}"

    if ext == ".xlsx" or "spreadsheetml" in ctype:
        try:
            wb = openpyxl.load_workbook(io.BytesIO(data))
            if not wb.sheetnames:
                return False, "XLSX has no sheets"
            return True, f"Valid XLSX ({len(wb.sheetnames)} sheets, {len(data)}B)"
        except Exception as e:
            return False, f"Invalid XLSX: {e}"

    if ext == ".docx" or "wordprocessingml" in ctype:
        try:
            d = docx.Document(io.BytesIO(data))
            return True, f"Valid DOCX ({len(d.paragraphs)} paras, {len(data)}B)"
        except Exception as e:
            return False, f"Invalid DOCX: {e}"

    if ext == ".json" or ctype == "application/json":
        try:
            bad_const = []
            parsed = json.loads(data.decode("utf-8"), parse_constant=lambda c: bad_const.append(c) or 0.0)
            if bad_const:
                return False, f"JSON contains {bad_const[:2]}"
            if parsed in (None, {}, [], ""):
                return False, "Empty JSON object/array"
            if isinstance(parsed, dict) and parsed.get("success") is False:
                return False, f"Error JSON returned: {parsed}"
            if check_nan_inf(parsed):
                return False, "JSON contains NaN/Infinity"
            if isinstance(parsed, dict) and not any(v not in (None, "", [], {}) for v in parsed.values()):
                return False, "Every JSON field is empty/null"
            raw_txt = data.decode("utf-8")
            if BAD_TEXT_RE.search(raw_txt):
                return False, "JSON contains placeholder/error text"
            # Option reflection / domain sanity checks
            if slug == "audio-inspector-ffprobe" and not (parsed.get("duration") or parsed.get("streams") or parsed.get("format")):
                return False, f"audio-inspector missing media fields: {list(parsed.keys())}"
            if slug == "video-metadata-inspector-stripper" and not (parsed.get("format") or parsed.get("video") or parsed.get("streams")):
                return False, f"video-metadata-inspector missing stream/format fields: {list(parsed.keys())}"
            if slug == "double-entry-journal-validator" and parsed.get("valid") not in (True, "yes"):
                return False, f"Expected balanced journal valid=True/yes, got {parsed}"
            if slug == "ideal-gas-law-calculator" and not parsed.get("volumeL"):
                return False, f"ideal-gas-law-calculator missing solved volumeL: {parsed}"
            keys = list(parsed.keys())[:4] if isinstance(parsed, dict) else [f"list[{len(parsed)}]"]
            return True, f"Valid JSON (keys={keys}, {len(data)}B)"
        except Exception as e:
            return False, f"Invalid JSON: {e}"

    if ext in (".mp3", ".wav", ".ogg", ".flac", ".m4a", ".m4r", ".aac", ".opus", ".mp4", ".webm", ".mov", ".mkv", ".avi") or ctype.startswith(("audio/", "video/")):
        hdr_err = verify_media_header(data, ext)
        if hdr_err:
            return False, hdr_err
        try:
            info = run_ffprobe_bytes(data, ext)
        except Exception as e:
            return False, f"ffprobe failed: {e}"
        if info is None:
            return False, "Neither local ffprobe nor Docker ffprobe available for media verification"
        streams = info.get("streams") or []
        dur = float((info.get("format") or {}).get("duration") or 0)
        if dur <= 0:
            for s in streams:
                dur = max(dur, float(s.get("duration") or 0))
        if dur <= 0:
            return False, f"Media duration <= 0 (streams={len(streams)})"
        codecs = [f"{s.get('codec_type')}:{s.get('codec_name')}" for s in streams]
        if category == "audio-tools" or slug == "video-to-audio-extractor":
            if not any(s.get("codec_type") == "audio" for s in streams):
                return False, f"Expected audio stream, got {codecs}"
        elif category == "video-tools":
            v = next((s for s in streams if s.get("codec_type") == "video"), None)
            if not v or int(v.get("width") or 0) <= 0 or int(v.get("height") or 0) <= 0:
                return False, f"Invalid video stream: {codecs}"
            if slug == "video-crop-dimensions" and (int(v.get("width") or 0) != 160 or int(v.get("height") or 0) != 120):
                return False, f"Expected cropped 160x120, got {v.get('width')}x{v.get('height')}"
            if slug == "video-trimmer-cutter" and dur > 2.2:
                return False, f"Expected trimmed duration <=2.2s, got {dur:.2f}s"
            if slug == "video-mute-remove-audio" and any(s.get("codec_type") == "audio" for s in streams):
                return False, "video-mute-remove-audio output still contains an audio stream"
        if slug == "audio-trimmer-cutter" and dur > 2.2:
            return False, f"Expected trimmed audio duration <=2.2s, got {dur:.2f}s"
        return True, f"ffprobe ok (dur={dur:.2f}s, {','.join(codecs)}, {len(data)}B)"

    if ext == ".csv":
        txt = data.decode("utf-8-sig", errors="replace")
        rows = [r for r in csv.reader(io.StringIO(txt)) if r]
        if len(rows) < 2:
            return False, f"CSV has fewer than 2 rows ({len(rows)})"
        if BAD_TEXT_RE.search(txt):
            return False, "CSV contains placeholder/error text"
        return True, f"Valid CSV ({len(rows)}x{len(rows[0])}, {len(data)}B)"

    if ext == ".sql":
        txt = data.decode("utf-8", errors="replace")
        if not txt.strip() or not re.search(r"\b(SELECT|INSERT|CREATE|UPDATE|DELETE|ALTER|WITH)\b", txt, re.I):
            return False, f"SQL missing SQL statement: {txt[:120]}"
        if BAD_TEXT_RE.search(txt):
            return False, "SQL contains placeholder/error text"
        return True, f"Valid SQL ({len(txt.splitlines())} lines, {len(data)}B)"

    try:
        txt = data.decode("utf-8")
        if not txt.strip():
            return False, "Whitespace-only text output"
        if BAD_TEXT_RE.search(txt):
            return False, f"Output contains placeholder/error text"
        if ext in (".xml", ".kml", ".gpx"):
            import lxml.etree as ET
            ET.fromstring(data, ET.XMLParser(resolve_entities=False, no_network=True))
            return True, f"Valid XML ({len(data)}B)"
        if ext == ".geojson":
            gj = json.loads(txt)
            if "type" not in gj:
                return False, "GeoJSON missing 'type'"
            return True, f"Valid GeoJSON ({gj.get('type')}, {len(data)}B)"
        if slug == "nginx-server-block-generator" and "app.example.com" not in txt:
            return False, "nginx config missing requested server_name"
        if slug == "systemd-service-timer-generator" and "/opt/app.py" not in txt:
            return False, "systemd unit missing requested ExecStart"
        if slug == "graphql-sdl-to-typescript-converter" and "interface User" not in txt and "type User" not in txt:
            return False, "TS output missing User type"
        if slug == "mailto-link-builder" and "support@example.com" not in txt:
            return False, "mailto link missing recipient"
        return True, f"Valid text ({len(txt.splitlines())} lines, {len(txt)} chars)"
    except Exception as e:
        return False, f"Non-UTF8 output ({ctype}/{ext}): {e}"


def fetch_all_tools(backend: str, refresh: bool = True) -> list[dict]:
    if CACHE_PATH.exists() and not refresh:
        return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    with polite_client(timeout=20.0) as client:
        tools = []
        for cat in GEMINI_CATEGORIES:
            page = 1
            while True:
                r = client.post(f"{backend}/api/v1/public/tools/all", json={"categorySlug": cat, "pageNo": page, "pageSize": 100})
                r.raise_for_status()
                d = r.json()["data"]
                for it in d["content"]:
                    det = client.get(f"{backend}/api/v1/public/tools/{it['slug']}").json()["data"]
                    tools.append({"category": cat, "slug": it["slug"], "strategy": it.get("strategy"), "definition": det.get("definition") or {}})
                if page * 100 >= d["totalElements"]:
                    break
                page += 1
        CACHE_PATH.write_text(json.dumps(tools, indent=2), encoding="utf-8")
        return tools


class SuiteRunner:
    def __init__(self, backend: str, worker: str, key: str, skip_backend_jobs: bool):
        self.backend = backend
        self.worker = worker
        self.key = key
        self.skip_backend_jobs = skip_backend_jobs
        self.tl = threading.local()

    def client(self) -> httpx.Client:
        if not hasattr(self.tl, "c"):
            self.tl.c = polite_client(timeout=httpx.Timeout(300.0, connect=10.0))
        return self.tl.c

    def run_tool(self, t: dict, health: dict[str, bool]) -> dict:
        """One tool, never raising: a timeout or crash becomes a FAIL record instead of ending the whole run."""
        t0 = time.time()
        try:
            return self._run_tool(t, health)
        except Exception as e:  # noqa: BLE001
            return {"category": t["category"], "slug": t["slug"], "strategy": t.get("strategy"), "status": "FAIL", "http": 0,
                    "detail": f"{type(e).__name__}: {str(e)[:200]}", "seconds": round(time.time() - t0, 2)}

    def http(self, method: str, url: str, **kw) -> httpx.Response:
        """Wait out a service restart (refused/reset connection, or the backend's 503 WORKER_UNAVAILABLE) for up to 3 minutes."""
        deadline = time.time() + 180
        while True:
            try:
                r = self.client().request(method, url, **kw)
                if r.status_code == 503 and b"WORKER_UNAVAILABLE" in r.content[:400] and time.time() < deadline:
                    time.sleep(3)
                    continue
                return r
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout, httpx.ReadError, httpx.RemoteProtocolError, httpx.WriteError):
                self.tl.__dict__.pop("c", None)
                if time.time() > deadline:
                    raise
                time.sleep(3)

    def _run_tool(self, t: dict, health: dict[str, bool]) -> dict:
        cat, slug, strategy = t["category"], t["slug"], t.get("strategy")
        opts = build_options(t)
        upload_files = pick_files(t)
        t0 = time.time()

        if not health.get(slug, False):
            return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL", "http": 503, "detail": "Tool missing or unavailable in worker /health", "seconds": round(time.time() - t0, 2)}

        c = self.client()
        if not self.skip_backend_jobs:
            mp = [("tool", (None, slug)), ("options", (None, json.dumps(opts)))]
            mp += [("files", (fn, fb, "application/octet-stream")) for fn, fb in upload_files]
            r = self.http("POST", f"{self.backend}/api/v1/public/jobs", files=mp)
            if r.status_code not in (200, 201):
                return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL", "http": r.status_code, "detail": f"Backend job failed: {r.text[:250]}", "seconds": round(time.time() - t0, 2)}
            job = r.json().get("data") or {}
            if job.get("status") != "COMPLETED":
                return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL", "http": r.status_code, "detail": f"Job status {job.get('status')}: {job.get('errorCode')} {job.get('errorMessage')}", "seconds": round(time.time() - t0, 2)}
            dl = self.http("GET", f"{self.backend}{job['downloadUrl']}")
            if dl.status_code != 200:
                return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL", "http": dl.status_code, "detail": f"Download failed HTTP {dl.status_code}", "seconds": round(time.time() - t0, 2)}
            if job.get("sizeBytes") and len(dl.content) != job["sizeBytes"]:
                return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL", "http": 200, "detail": f"Size mismatch {len(dl.content)} != {job['sizeBytes']}", "seconds": round(time.time() - t0, 2)}
            raw = dl.content
            out_name = job.get("filename") or f"{slug}.out"
            ctype = job.get("contentType") or dl.headers.get("content-type", "")
        else:
            mp = [("files", (fn, fb, "application/octet-stream")) for fn, fb in upload_files]
            r = c.post(f"{self.worker}/v1/process", data={"tool": slug, "options": json.dumps(opts)}, files=mp or None, headers={"X-Worker-Key": self.key})
            if r.status_code != 200:
                return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL", "http": r.status_code, "detail": r.text[:250], "seconds": round(time.time() - t0, 2)}
            raw = r.content
            out_name = r.headers.get("x-result-filename") or f"{slug}.out"
            ctype = r.headers.get("content-type", "")

        ok, detail = verify_output(slug, cat, raw, ctype, out_name, opts)
        if not ok:
            return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL_OUTPUT", "http": 200, "detail": detail, "seconds": round(time.time() - t0, 2)}

        neg = self.negative(t, opts) or self.negative_options_and_size(t, opts, upload_files)
        if neg:
            return {"category": cat, "slug": slug, "strategy": strategy, "status": "FAIL_NEGATIVE", "http": 200, "detail": neg, "seconds": round(time.time() - t0, 2)}
        detail = f"{detail}; negative checks ok (input, bad options, oversized)"

        return {
            "category": cat, "slug": slug, "strategy": strategy, "status": "PASS",
            "http": 200, "detail": detail, "out_name": out_name, "bytes": raw,
            "seconds": round(time.time() - t0, 2),
        }


def _negative_check(self, t: dict, opts: dict) -> str | None:
    """Every tool must refuse bad input with a structured 4xx: no file when one is required, a disallowed
    file type when the upload is optional, or an unexpected file when the tool takes none. Returns an error or None."""
    if self.skip_backend_jobs:
        return None
    f = t["definition"].get("files")
    if f and int(f.get("min") or 0) > 0:
        files, what = [], "no files"
    elif f:
        files, what = [("not-allowed.exe", b"MZ not an accepted file")], "a disallowed file type"
    else:
        files, what = [("unexpected.txt", b"hello")], "an unexpected file"
    mp = [("tool", (None, t["slug"])), ("options", (None, json.dumps(opts)))]
    mp += [("files", (n, b, "application/octet-stream")) for n, b in files]
    r = self.http("POST", f"{self.backend}/api/v1/public/jobs", files=mp)
    if not (400 <= r.status_code < 500):
        return f"sending {what} should give a 4xx, got HTTP {r.status_code}: {r.text[:160]}"
    try:
        j = r.json()
    except Exception:
        return f"sending {what}: 4xx body is not JSON"
    if j.get("success") is not False or not (j.get("data") or {}).get("errorCode") or not j.get("message"):
        return f"sending {what}: 4xx lacks the standard error envelope: {r.text[:160]}"
    return None


SuiteRunner.negative = _negative_check


def _negative_options_and_size(self, t: dict, opts: dict, files: list[tuple[str, bytes]]) -> str | None:
    """Bad options through the backend (invalid select choice, out-of-range number, wrong type: each one the tool
    declares, sent alone with valid files) and an upload over the per-file limit straight to the worker (413).
    Returns the first problem, or None."""
    if not self.skip_backend_jobs:
        for label, bad in NEG.bad_option_cases(t["definition"], opts):
            mp = [("tool", (None, t["slug"])), ("options", (None, json.dumps(bad)))]
            mp += [("files", (n, b, "application/octet-stream")) for n, b in files]
            fail = NEG.structured_4xx(self.http("POST", f"{self.backend}/api/v1/public/jobs", files=mp), f"bad option ({label})")
            if fail:
                return fail
    if files:
        mp = [("files", (n, b, "application/octet-stream")) for n, b in files]
        r = self.http("POST", f"{self.worker}/v1/process", data={"tool": t["slug"], "options": json.dumps(opts), "limits": NEG.oversize_limits(files)},
                      files=mp, headers={"X-Worker-Key": self.key})
        fail = NEG.structured_4xx(r, "oversized upload to the worker")
        if fail:
            return fail
        if r.status_code != 413:
            return f"oversized upload to the worker: expected HTTP 413, got {r.status_code} {NEG.error_code(r)}"
    return None


SuiteRunner.negative_options_and_size = _negative_options_and_size


def run_negative_checks(backend: str, worker: str, key: str, tools: list[dict], health: dict[str, bool], skip_backend_jobs: bool) -> tuple[list[dict], int]:
    """Suite-level negative checks. Returns (failures, number of checks run)."""
    failures = []
    count = 0
    if not skip_backend_jobs:
        # 0. a real upload over the backend's public per-file limit -> structured 413 (never 500, never accepted)
        with polite_client(timeout=120.0) as big:
            try:
                label, fail = NEG.backend_oversize_check(big.request, backend, [t for t in tools if health.get(t["slug"], False)])
            except Exception as e:  # noqa: BLE001
                label, fail = "backend oversized upload", f"{type(e).__name__}: {e}"
        count += 1
        if fail:
            failures.append({"slug": "(suite)", "check": "oversized-backend", "http": 0, "detail": fail})
        else:
            print(f"suite negative ok: {label}", flush=True)
    with polite_client(timeout=30.0) as c:
        # 1. Missing required files -> clean 4xx through backend (if enabled) + worker
        file_req = [t for t in tools if (t["definition"].get("files") or {}).get("min", 0) > 0 and health.get(t["slug"], False)]
        # Test a representative sample across categories (including audio/video/printing/database/email)
        seen_cats = set()
        sample_neg = []
        for t in file_req:
            if t["category"] not in seen_cats or len(sample_neg) < 20:
                seen_cats.add(t["category"])
                sample_neg.append(t)
        sample_neg = sample_neg[:25]

        for t in sample_neg:
            slug = t["slug"]
            target_url = f"{worker}/v1/process" if skip_backend_jobs else f"{backend}/api/v1/public/jobs"
            if skip_backend_jobs:
                r = c.post(target_url, data={"tool": slug, "options": "{}"}, headers={"X-Worker-Key": key})
            else:
                r = c.post(target_url, files=[("tool", (None, slug)), ("options", (None, "{}"))])
            count += 1
            if not (400 <= r.status_code < 500):
                failures.append({"slug": slug, "check": "missing-file", "http": r.status_code, "detail": r.text[:200]})
            else:
                try:
                    j = r.json()
                    if j.get("success") is not False or not (j.get("data") or {}).get("errorCode"):
                        failures.append({"slug": slug, "check": "missing-file-shape", "http": r.status_code, "detail": r.text[:200]})
                except Exception:
                    failures.append({"slug": slug, "check": "missing-file-json", "http": r.status_code, "detail": r.text[:200]})

        # 2. Corrupt binary upload directly to worker for binary media/sqlite/image/eml tools
        binary_tools = []
        for cat in ("audio-tools", "video-tools", "printing-scanning-tools", "database-tools", "email-communication-tools"):
            for t in tools:
                if t["category"] == cat and (t["definition"].get("files") or {}).get("min", 0) > 0 and health.get(t["slug"], False):
                    binary_tools.append(t)
                    break
        for t in binary_tools:
            acc = (t["definition"]["files"].get("accept") or [".bin"])[0]
            need = max(int(t["definition"]["files"].get("min") or 1), 1)
            garbage = b"\x00\xffCORRUPT_INVALID_PAYLOAD\xfe\xfa" * 16
            mp = [("files", (f"bad{i}{acc}", garbage, "application/octet-stream")) for i in range(need)]
            r = c.post(f"{worker}/v1/process", data={"tool": t["slug"], "options": "{}"}, files=mp, headers={"X-Worker-Key": key})
            count += 1
            if not (400 <= r.status_code < 500):
                failures.append({"slug": t["slug"], "check": "corrupt-binary", "http": r.status_code, "detail": r.text[:200]})

        # 3. Unknown tool slug -> 404 on worker & backend
        unk_w = c.post(f"{worker}/v1/process", data={"tool": "nonexistent-gemini-xyz", "options": "{}"}, headers={"X-Worker-Key": key})
        count += 1
        if unk_w.status_code != 404:
            failures.append({"slug": "nonexistent-gemini-xyz", "check": "unknown-worker", "http": unk_w.status_code, "detail": unk_w.text[:160]})
        if not skip_backend_jobs:
            unk_b = c.post(f"{backend}/api/v1/public/jobs", files=[("tool", (None, "nonexistent-gemini-xyz")), ("options", (None, "{}"))])
            count += 1
            if not (400 <= unk_b.status_code < 500):
                failures.append({"slug": "nonexistent-gemini-xyz", "check": "unknown-backend", "http": unk_b.status_code, "detail": unk_b.text[:160]})

    return failures, count


def write_report(results: list[dict], neg_failures: list[dict], neg_count: int, elapsed: float, backend: str, worker: str, via_backend: bool) -> Path:
    by = {}
    for cat in GEMINI_CATEGORIES:
        by[cat] = {"total": 0, "PASS": 0, "FAIL": 0, "client": 0, "server": 0}
    for r in results:
        c = by[r["category"]]
        c["total"] += 1
        c["PASS" if r["status"] == "PASS" else "FAIL"] += 1
        c["client" if r.get("strategy") == "CLIENT_SIDE" else "server"] += 1

    tot_n = len(results)
    tot_p = sum(1 for r in results if r["status"] == "PASS")
    tot_f = tot_n - tot_p
    fixes_txt = FIXES_MD.read_text(encoding="utf-8").strip() if FIXES_MD.exists() else "_No engine fixes needed._"

    lines = [
        "# Gemini Verification Report — Categories 20–38",
        "",
        f"Generated by `test-suite/run_gemini_tests.py` on {time.strftime('%Y-%m-%d %H:%M:%S')} in {elapsed:.1f}s.",
        f"- Backend catalog + jobs: `{backend}` ({'enabled' if via_backend else 'catalog only'})",
        f"- Worker endpoint: `{worker}`",
        f"- Probe tool (`ffprobe`): `{find_ffprobe() or ('docker:tool_all-worker' if shutil.which('docker') else 'none')}`",
        "",
        "## Summary",
        "",
        "| Total Tools | Passed | Failed | Negative Checks Passed |",
        "|---:|---:|---:|---:|",
        f"| {tot_n} | {tot_p} | {tot_f} | {neg_count - len(neg_failures)} / {neg_count} |",
        "",
        "## Per-Category Results",
        "",
        "| # | Category | Tools | Client | Server | Passed | Failed |",
        "|---:|---|---:|---:|---:|---:|---:|",
    ]
    for idx, cat in enumerate(GEMINI_CATEGORIES, 20):
        c = by[cat]
        lines.append(f"| {idx} | `{cat}` | {c['total']} | {c['client']} | {c['server']} | {c['PASS']} | {c['FAIL']} |")

    lines += ["", "## Fixes Applied & Proof", "", fixes_txt, "", "## Negative Error Checks", "",
              "Per tool (part of every PASS): missing / disallowed / unexpected input and bad options through the backend "
              "(an invalid select choice, an out-of-range number and a wrong option type, each the tool declares), plus an upload "
              "over the per-file limit straight to the worker (413). Each must return a structured 4xx, never a 500.", "",
              "Suite-level (counted below): a real upload over the backend's public per-file limit, missing files on a sample, "
              "corrupt binaries straight to the worker, and an unknown tool on worker and backend.", ""]
    if neg_failures:
        for nf in neg_failures:
            lines.append(f"- FAIL `{nf['slug']}` ({nf['check']}): HTTP {nf['http']} {nf['detail']}")
    else:
        lines.append(f"All {neg_count} negative & corrupt-input checks returned clean structured 4xx responses (zero 500s).")

    lines += ["", "## Failures", ""]
    fails = [r for r in results if r["status"] != "PASS"]
    if fails:
        for f in fails:
            lines.append(f"- `{f['category']}/{f['slug']}` (HTTP {f.get('http')}): {f.get('detail')}")
    else:
        lines.append("None.")

    lines += ["", "## Audio & Video Verification Proof (`ffprobe` / Header / Media Checks)", "", "| Tool | Category | Output | Verification Proof |", "|---|---|---|---|"]
    for r in sorted(results, key=lambda x: (GEMINI_CATEGORIES.index(x["category"]), x["slug"])):
        if r["category"] in ("audio-tools", "video-tools"):
            lines.append(f"| `{r['slug']}` | `{r['category']}` | `{r.get('out_name', '')}` | {r.get('detail', '').replace('|', '/')} |")

    lines += ["", "## Sample Saved Outputs (`test-suite/outputs/gemini/`)", ""]
    for p in sorted(OUTPUTS_DIR.rglob("*")):
        if p.is_file():
            lines.append(f"- `{p.relative_to(SUITE_DIR).as_posix()}` ({p.stat().st_size} B)")

    out_path = REPORTS_DIR / "gemini_report.md"
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return out_path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--category", default="")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--cached", action="store_true")
    ap.add_argument("--backend", default=BACKEND_URL)
    ap.add_argument("--worker", default=WORKER_URL)
    ap.add_argument("--skip-backend-jobs", action="store_true")
    ap.add_argument("--no-report", action="store_true")
    args = ap.parse_args()

    t0 = time.time()
    key = resolve_worker_key()
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    health = httpx.get(f"{args.worker}/health", timeout=20.0).json()["data"]["tools"]
    tools = fetch_all_tools(args.backend, refresh=not args.cached)
    if args.category:
        cats = set(args.category.split(","))
        tools = [t for t in tools if t["category"] in cats]
    if args.only:
        only = set(args.only.split(","))
        tools = [t for t in tools if t["slug"] in only]

    print(f"Loaded {len(tools)} tools across {len({t['category'] for t in tools})} categories (worker={args.worker}, backend_jobs={not args.skip_backend_jobs}).", flush=True)

    runner = SuiteRunner(args.backend, args.worker, key, args.skip_backend_jobs)
    results = []
    saved_per_cat: dict[str, int] = defaultdict(int)

    with cf.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for idx, rec in enumerate(pool.map(lambda t: runner.run_tool(t, health), tools), 1):
            content = rec.pop("bytes", None)
            out_name = rec.get("out_name") or f"{rec['slug']}.out"
            if rec["status"] == "PASS" and saved_per_cat[rec["category"]] < 2 and content is not None:
                cat_dir = OUTPUTS_DIR / rec["category"]
                cat_dir.mkdir(parents=True, exist_ok=True)
                (cat_dir / out_name).write_bytes(content)
                saved_per_cat[rec["category"]] += 1
            if rec["status"] != "PASS":
                print(f"[{rec['status']}] {rec['category']}/{rec['slug']}: http={rec.get('http')} {rec.get('detail', '')[:200]}", flush=True)
            results.append(rec)
            if idx % 25 == 0 or idx == len(tools):
                p_cnt = sum(1 for r in results if r["status"] == "PASS")
                f_cnt = idx - p_cnt
                print(f"Progress: {idx}/{len(tools)} (PASS={p_cnt}, FAIL={f_cnt})", flush=True)

    neg_failures, neg_count = run_negative_checks(args.backend, args.worker, key, tools, health, args.skip_backend_jobs)
    for nf in neg_failures:
        print(f"[NEG_FAIL] {nf['slug']} ({nf['check']}): HTTP {nf['http']} {nf['detail'][:200]}", flush=True)
    elapsed = time.time() - t0

    if not args.no_report and not args.only and not args.category:
        (REPORTS_DIR / "gemini_results.json").write_text(json.dumps({"elapsed_s": round(elapsed, 2), "results": results, "negative_failures": neg_failures}, indent=2), encoding="utf-8")
        rp = write_report(results, neg_failures, neg_count, elapsed, args.backend, args.worker, not args.skip_backend_jobs)
        print(f"Report written: {rp}", flush=True)

    fails = sum(1 for r in results if r["status"] != "PASS")
    print(f"SUMMARY: total={len(results)} PASS={len(results) - fails} FAIL={fails} NEG_FAILS={len(neg_failures)} elapsed={elapsed:.1f}s", flush=True)
    return 0 if fails == 0 and not neg_failures else 1


if __name__ == "__main__":
    sys.exit(main())
