"""Protect (AES-256) and Unlock (requires the correct password + an authorisation attestation; never cracks)."""
from __future__ import annotations

import io
import secrets

from pypdf import PdfReader, PdfWriter
from pypdf.constants import UserAccessPermissions as P

from ..errors import ToolError
from ..options import Opts
from ..validation import Limits, check_upload, open_pdf
from ._common import need_files, pdf_in, pdf_result, stem


def protect(files, extra, options, limits: Limits):
    o = Opts(options)
    pw = o.str("password", required=True, max_len=128) or ""
    if len(pw) < 6:
        raise ToolError("WEAK_PASSWORD", "Use a password of at least 6 characters.")
    doc = pdf_in(files, limits)
    doc.close()
    perms = P(0)
    if o.bool("allow_print", True):
        perms |= P.PRINT | P.PRINT_TO_REPRESENTATION
    if o.bool("allow_copy", False):
        perms |= P.EXTRACT | P.EXTRACT_TEXT_AND_GRAPHICS
    reader = PdfReader(io.BytesIO(files[0][1]))
    w = PdfWriter(clone_from=reader)
    w.encrypt(user_password=pw, owner_password=secrets.token_urlsafe(24), permissions_flag=perms, algorithm="AES-256")
    out = io.BytesIO()
    w.write(out)
    return pdf_result(out.getvalue(), f"{stem(files[0][0])}_protected.pdf", limits, {"encryption": "AES-256"})


def unlock(files, extra, options, limits: Limits):
    o = Opts(options)
    if not o.bool("authorized", False):
        raise ToolError("AUTHORIZATION_REQUIRED", "Confirm that you own this file or have permission to unlock it.", 403)
    pw = o.str("password", required=True, max_len=128) or ""
    need_files(files, 1, 1, [".pdf"], limits)
    data = files[0][1]
    reader = PdfReader(io.BytesIO(data))
    if not reader.is_encrypted:
        raise ToolError("NOT_ENCRYPTED", "This PDF is not password protected.")
    if reader.decrypt(pw) == 0:
        raise ToolError("WRONG_PASSWORD", "That password is not correct.", 403)
    w = PdfWriter(clone_from=reader)
    out = io.BytesIO()
    w.write(out)
    result = out.getvalue()
    open_pdf(result, limits).close()  # validates page limit / integrity of the output
    return pdf_result(result, f"{stem(files[0][0])}_unlocked.pdf", limits)
