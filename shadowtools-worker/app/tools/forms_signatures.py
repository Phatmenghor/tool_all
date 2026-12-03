"""PDF Forms & PDF Signatures engines."""
from __future__ import annotations

from datetime import datetime, timezone
import io
import json
import os
from pathlib import Path

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, pdf_result, save_pdf, stem


def _add_text_widget(page: pymupdf.Page, name: str, rect: pymupdf.Rect, value: str = "") -> None:
    w = pymupdf.Widget()
    w.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
    w.field_name = name
    w.rect = rect
    w.field_value = value
    w.text_fontsize = 11
    w.border_color = (0.2, 0.2, 0.2)
    w.fill_color = (0.97, 0.98, 1.0)
    page.add_widget(w)


def create_pdf_forms(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    fields_raw = o.str("fields", "full_name,email,date", max_len=2000)
    names = [f.strip() for f in fields_raw.split(",") if f.strip()][:30]
    if not names:
        raise ToolError("MISSING_OPTION", "Provide at least one form field name.")
    if files:
        doc = pdf_in(files, limits)
        base = stem(files[0][0])
    else:
        doc = pymupdf.open()
        doc.new_page(width=595, height=842)
        base = "form"
    page = doc[0]
    y = 60
    for name in names:
        if y + 40 > page.rect.height - 40:
            page = doc.new_page(width=595, height=842)
            y = 60
        page.insert_text(pymupdf.Point(50, y), name.replace("_", " ").title() + ":", fontsize=11)
        _add_text_widget(page, name, pymupdf.Rect(50, y + 6, 480, y + 30))
        y += 48
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{base}_form.pdf", limits, {"fields": len(names)})


def pdf_form_builder(files, extra, options, limits): return create_pdf_forms(files, extra, options, limits)


def pdf_form_templates(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    tpl = o.str("template", "contact", choices=("contact", "feedback", "registration"))
    fields_map = {
        "contact": "full_name,email,phone,company,message",
        "feedback": "reviewer_name,rating,comments,date",
        "registration": "first_name,last_name,email,organization,role,date",
    }
    return create_pdf_forms(files, extra, {"fields": fields_map[tpl]}, limits)


def extract_pdf_form_fields(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    fields = []
    for pno in range(doc.page_count):
        for w in doc[pno].widgets() or []:
            fields.append({
                "page": pno + 1,
                "name": w.field_name,
                "type": w.field_type_string,
                "value": w.field_value,
                "rect": [round(v, 2) for v in w.rect],
            })
    doc.close()
    return Result(json.dumps({"count": len(fields), "fields": fields}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_form_fields.json", "application/json", {"count": len(fields)})


def fill_pdf_forms(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    values_raw = o.str("values", required=True, max_len=50_000)
    try:
        values = json.loads(values_raw)
        if not isinstance(values, dict):
            raise ValueError()
    except Exception:
        raise ToolError("INVALID_VALUES", "Form values must be a JSON object mapping field_name -> value.") from None
    doc = pdf_in(files, limits)
    filled = 0
    for pno in range(doc.page_count):
        for w in doc[pno].widgets() or []:
            if w.field_name in values:
                w.field_value = str(values[w.field_name])
                w.update()
                filled += 1
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_filled.pdf", limits, {"filled": filled})


def auto_fill_pdf_forms(files, extra, options, limits): return fill_pdf_forms(files, extra, options, limits)
def import_pdf_form_data(files, extra, options, limits): return fill_pdf_forms(files, extra, options, limits)


def edit_pdf_form_fields(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    rename_raw = o.str("rename", "{}", max_len=20_000)
    try:
        renames = json.loads(rename_raw) if rename_raw.strip() else {}
    except Exception:
        raise ToolError("INVALID_JSON", "Rename map must be valid JSON.") from None
    doc = pdf_in(files, limits)
    updated = 0
    for pno in range(doc.page_count):
        for w in doc[pno].widgets() or []:
            if w.field_name in renames:
                w.field_name = str(renames[w.field_name])
                w.update()
                updated += 1
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_edited_form.pdf", limits, {"updated": updated})


def flatten_pdf_forms(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.bake(annots=False, widgets=True)
    out = save_pdf(doc, garbage=4)
    n = doc.page_count
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_flat_form.pdf", limits, {"pages": n})


def validate_pdf_form_fields(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    total = 0
    empty = []
    for pno in range(doc.page_count):
        for w in doc[pno].widgets() or []:
            total += 1
            if not str(w.field_value or "").strip():
                empty.append({"page": pno + 1, "name": w.field_name})
    doc.close()
    report = {"total_fields": total, "empty_fields": len(empty), "valid": total > 0 and len(empty) == 0, "missing": empty}
    return Result(json.dumps(report, indent=2).encode("utf-8"), f"{stem(files[0][0])}_form_validation.json", "application/json", report)


def _add_sig_field(page: pymupdf.Page, name: str, rect: pymupdf.Rect) -> None:
    w = pymupdf.Widget()
    w.field_type = pymupdf.PDF_WIDGET_TYPE_SIGNATURE
    w.field_name = name
    w.rect = rect
    w.border_color = (0.15, 0.35, 0.75)
    w.fill_color = (0.94, 0.96, 1.0)
    page.add_widget(w)


def request_electronic_signature(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    signer = o.str("signer_name", "Signer 1", max_len=80)
    doc = pdf_in(files, limits)
    pno = (o.int("page", 1, 1, doc.page_count) or 1) - 1
    page = doc[pno]
    r = page.rect
    rect = pymupdf.Rect(r.width * 0.6, r.height * 0.8, r.width * 0.92, r.height * 0.88)
    _add_sig_field(page, f"sig_{signer.replace(' ', '_')}", rect)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_sig_request.pdf", limits, {"signer": signer})


def signature_placement_tool(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pno = (o.int("page", 1, 1, doc.page_count) or 1) - 1
    x = (o.num("x", 60, 0, 90) or 60) / 100
    y = (o.num("y", 80, 0, 90) or 80) / 100
    w = (o.num("width", 30, 5, 90) or 30) / 100
    h = (o.num("height", 8, 3, 40) or 8) / 100
    page = doc[pno]
    r = page.rect
    rect = pymupdf.Rect(r.width * x, r.height * y, min(r.width, r.width * (x + w)), min(r.height, r.height * (y + h)))
    _add_sig_field(page, o.str("field_name", "signature_1", max_len=60), rect)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_sig_placed.pdf", limits)


def add_multiple_signature_fields(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    count = o.int("count", 2, 1, 6) or 2
    doc = pdf_in(files, limits)
    page = doc[-1]
    r = page.rect
    for i in range(count):
        y = 0.72 - (i * 0.11)
        if y < 0.05:
            break
        rect = pymupdf.Rect(r.width * 0.6, r.height * y, r.width * 0.92, r.height * (y + 0.08))
        _add_sig_field(page, f"signature_{i + 1}", rect)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_multi_sig.pdf", limits, {"fields": count})


def add_digital_certificate(files, extra, options, limits: Limits) -> Result:
    return request_electronic_signature(files, extra, options, limits)


def _parse_pem_certs(pem_bytes: bytes):
    from asn1crypto import pem as asn1_pem, x509 as asn1_x509

    certs = []
    for _type_name, _headers, der_bytes in asn1_pem.unarmor(pem_bytes, multiple=True):
        certs.append(asn1_x509.Certificate.load(der_bytes))
    return certs


def _load_trust_roots(options: dict | None = None):
    o = Opts(options)
    inline_pem = o.str("trust_store_pem", "")
    if isinstance(inline_pem, str) and inline_pem:
        try:
            roots = _parse_pem_certs(inline_pem.encode("utf-8"))
            return roots, "request_pem" if roots else "none"
        except Exception as e:
            raise ToolError("INVALID_TRUST_STORE", f"Invalid trust_store_pem: {e}")

    env_path = os.environ.get("PDF_TRUST_STORE_PEM", "").strip()
    if env_path:
        p = Path(env_path)
        roots = []
        if p.is_file():
            roots.extend(_parse_pem_certs(p.read_bytes()))
        elif p.is_dir():
            for child in sorted(p.iterdir()):
                if child.is_file() and child.suffix.lower() in (".pem", ".crt", ".cer"):
                    roots.extend(_parse_pem_certs(child.read_bytes()))
        return roots, "env_pem" if roots else "none"

    if os.environ.get("PDF_USE_SYSTEM_TRUST_STORE", "false").lower() == "true":
        import certifi

        roots = _parse_pem_certs(Path(certifi.where()).read_bytes())
        return roots, "system_certifi" if roots else "none"

    return [], "none"


def verify_pdf_signature(files, extra, options, limits: Limits) -> Result:
    from pyhanko.pdf_utils.reader import PdfFileReader
    from pyhanko.sign.validation import validate_pdf_signature
    from pyhanko_certvalidator import ValidationContext

    need_files(files, 1, 1, [".pdf"], limits)
    data = files[0][1]
    doc = open_pdf(data, limits, allow_encrypted=True)
    sig_fields = []
    for pno in range(doc.page_count):
        for w in doc[pno].widgets() or []:
            if w.field_type == pymupdf.PDF_WIDGET_TYPE_SIGNATURE:
                sig_fields.append({"page": pno + 1, "name": w.field_name, "signed": bool(w.is_signed)})
    has_byterange = b"/ByteRange" in data and b"/Contents" in data
    doc.close()

    trust_roots, trust_source = _load_trust_roots(options)
    trust_configured = len(trust_roots) > 0
    revocation_enabled = os.environ.get("PDF_ALLOW_REVOCATION_CHECK", "false").lower() == "true"

    signatures = []
    any_integrity_valid = False
    all_integrity_valid = False
    all_trusted = False

    try:
        reader = PdfFileReader(io.BytesIO(data), strict=False)
        embedded = list(reader.embedded_signatures)
    except Exception as e:
        embedded = []
        if has_byterange:
            signatures.append({"error": f"Failed to parse embedded PDF signatures: {e}", "integrity_valid": False, "certificate_trusted": False})

    now = datetime.now(timezone.utc)
    if embedded:
        all_integrity_valid = True
        all_trusted = trust_configured
        for idx, sig in enumerate(embedded, 1):
            entry = {"index": idx, "field_name": sig.field_name}
            try:
                vc = ValidationContext(
                    trust_roots=trust_roots if trust_configured else [],
                    allow_fetching=revocation_enabled,
                    revocation_mode="hard-fail" if revocation_enabled else "soft-fail",
                )
                status = validate_pdf_signature(sig, signer_validation_context=vc)
                cert = status.signing_cert
                not_before = cert.not_valid_before if cert else None
                not_after = cert.not_valid_after if cert else None
                expired = bool(not_after and now > not_after)
                not_yet_valid = bool(not_before and now < not_before)
                integrity_ok = bool(status.intact and status.valid)
                trusted_ok = bool(trust_configured and status.trusted and not expired and not not_yet_valid and not status.revoked)

                entry.update({
                    "integrity_valid": integrity_ok,
                    "intact": bool(status.intact),
                    "cryptographic_signature_valid": bool(status.valid),
                    "certificate_trusted": trusted_ok,
                    "certificate_expired": expired,
                    "certificate_not_yet_valid": not_yet_valid,
                    "revocation_checked": revocation_enabled,
                    "revoked": bool(status.revoked) if revocation_enabled else None,
                    "subject": cert.subject.human_friendly if cert else None,
                    "issuer": cert.issuer.human_friendly if cert else None,
                    "serial_number": str(cert.serial_number) if cert else None,
                    "valid_from": not_before.isoformat() if not_before else None,
                    "valid_to": not_after.isoformat() if not_after else None,
                    "summary": status.summary(),
                })
                if integrity_ok:
                    any_integrity_valid = True
                else:
                    all_integrity_valid = False
                if not trusted_ok:
                    all_trusted = False
            except Exception as e:
                entry.update({
                    "integrity_valid": False,
                    "certificate_trusted": False,
                    "error": str(e),
                })
                all_integrity_valid = False
                all_trusted = False
            signatures.append(entry)

    if not embedded:
        note = "No embedded cryptographic PKCS#7/CMS signatures found."
    elif not trust_configured:
        note = "PKCS#7/CMS signature integrity verified, but no CA trust store is configured (PDF_TRUST_STORE_PEM / PDF_USE_SYSTEM_TRUST_STORE). Certificate trust cannot be established."
    elif all_integrity_valid and all_trusted:
        note = "PKCS#7/CMS signature integrity and X.509 certificate trust chain verified."
    else:
        note = "One or more signatures failed integrity, expiration, or CA trust-chain validation."

    report = {
        "signature_fields_count": len(sig_fields),
        "signature_fields": sig_fields,
        "pkcs7_byterange_present": has_byterange,
        "embedded_signatures_count": len(embedded),
        "signatures": signatures,
        "integrity_valid": bool(embedded) and all_integrity_valid,
        "any_integrity_valid": any_integrity_valid,
        "certificate_trusted": bool(embedded) and trust_configured and all_trusted,
        "trust_store_configured": trust_configured,
        "trust_store_source": trust_source,
        "revocation_checked": revocation_enabled,
        "cryptographically_verified": bool(embedded) and all_integrity_valid,
        "note": note,
    }
    return Result(json.dumps(report, indent=2).encode("utf-8"), f"{stem(files[0][0])}_signature_check.json", "application/json", report)


def validate_digital_certificate(files, extra, options, limits): return verify_pdf_signature(files, extra, options, limits)
def verify_document_signature_integrity(files, extra, options, limits): return verify_pdf_signature(files, extra, options, limits)
