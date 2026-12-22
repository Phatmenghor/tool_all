"""Locate LibreOffice for conversion and health checks."""

from __future__ import annotations

import os
import shutil


def soffice_path() -> str | None:
    found = shutil.which("soffice") or shutil.which("libreoffice")
    if found:
        return found
    mac_app = "/Applications/LibreOffice.app/Contents/MacOS/soffice"
    return mac_app if os.path.isfile(mac_app) and os.access(mac_app, os.X_OK) else None
