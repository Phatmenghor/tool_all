"""PDF forms (fill, flatten) and signature verification engines."""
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


def flatten_pdf_forms(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.bake(annots=False, widgets=True)
    out = save_pdf(doc, garbage=4)
    n = doc.page_count
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_flat_form.pdf", limits, {"pages": n})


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


