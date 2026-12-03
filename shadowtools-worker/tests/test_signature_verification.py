"""Tests for PKCS#7 / CMS and X.509 PDF signature verification."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import io
import json
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
import fitz
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign import signers
from pyhanko.sign.fields import SigFieldSpec, append_signature_field
import pytest

from app.tools.forms_signatures import verify_pdf_signature
from app.validation import Limits

LIMITS = Limits(max_file_bytes=20 * 1024 * 1024, max_pages=50)


def _blank_pdf() -> bytes:
    doc = fitz.open()
    p = doc.new_page()
    p.insert_text((72, 90), "Signed contract test")
    b = doc.tobytes()
    doc.close()
    return b


def _gen_ca_and_signer(tmp_path: Path, expired: bool = False):
    now = datetime.now(timezone.utc)
    ca_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    ca_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "ShadowTools Test Root CA")])
    ca_cert = (
        x509.CertificateBuilder()
        .subject_name(ca_name)
        .issuer_name(ca_name)
        .public_key(ca_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=30))
        .not_valid_after(now + timedelta(days=365))
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(digital_signature=False, content_commitment=False, key_encipherment=False, data_encipherment=False, key_agreement=False, key_cert_sign=True, crl_sign=True, encipher_only=False, decipher_only=False),
            critical=True,
        )
        .sign(ca_key, hashes.SHA256())
    )

    signer_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    signer_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Sokha Signer")])
    not_before = now - timedelta(days=20)
    not_after = (now - timedelta(days=1)) if expired else (now + timedelta(days=90))
    signer_cert = (
        x509.CertificateBuilder()
        .subject_name(signer_name)
        .issuer_name(ca_name)
        .public_key(signer_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(not_before)
        .not_valid_after(not_after)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(digital_signature=True, content_commitment=True, key_encipherment=False, data_encipherment=False, key_agreement=False, key_cert_sign=False, crl_sign=False, encipher_only=False, decipher_only=False),
            critical=True,
        )
        .sign(ca_key, hashes.SHA256())
    )

    ca_pem = ca_cert.public_bytes(serialization.Encoding.PEM)
    signer_pem = signer_cert.public_bytes(serialization.Encoding.PEM)
    key_pem = signer_key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())

    ca_path = tmp_path / "ca.pem"
    signer_path = tmp_path / "signer.pem"
    key_path = tmp_path / "signer.key"
    ca_path.write_bytes(ca_pem)
    signer_path.write_bytes(signer_pem)
    key_path.write_bytes(key_pem)
    return ca_path, ca_pem, signer_path, key_path


def _sign_pdf(signer_path: Path, key_path: Path, ca_path: Path) -> bytes:
    signer = signers.SimpleSigner.load(str(key_path), str(signer_path), ca_chain_files=(str(ca_path),))
    w = IncrementalPdfFileWriter(io.BytesIO(_blank_pdf()), strict=False)
    append_signature_field(w, SigFieldSpec(sig_field_name="Sig1"))
    out = signers.sign_pdf(w, signers.PdfSignatureMetadata(field_name="Sig1"), signer=signer)
    return out.getvalue()


def test_unsigned_pdf_reports_not_verified():
    res = verify_pdf_signature([("unsigned.pdf", _blank_pdf())], None, {}, LIMITS)
    rep = json.loads(res.data)
    assert rep["embedded_signatures_count"] == 0
    assert rep["integrity_valid"] is False
    assert rep["certificate_trusted"] is False
    assert rep["cryptographically_verified"] is False


def test_valid_signed_pdf_with_matching_trust_store(tmp_path: Path, monkeypatch):
    ca_path, _ca_pem, signer_path, key_path = _gen_ca_and_signer(tmp_path, expired=False)
    signed = _sign_pdf(signer_path, key_path, ca_path)
    monkeypatch.setenv("PDF_TRUST_STORE_PEM", str(ca_path))

    res = verify_pdf_signature([("signed.pdf", signed)], None, {}, LIMITS)
    rep = json.loads(res.data)
    assert rep["embedded_signatures_count"] == 1
    assert rep["integrity_valid"] is True
    assert rep["certificate_trusted"] is True
    assert rep["trust_store_configured"] is True
    assert rep["signatures"][0]["certificate_expired"] is False


def test_valid_signed_pdf_without_trust_store_is_untrusted(tmp_path: Path, monkeypatch):
    ca_path, _ca_pem, signer_path, key_path = _gen_ca_and_signer(tmp_path, expired=False)
    signed = _sign_pdf(signer_path, key_path, ca_path)
    monkeypatch.delenv("PDF_TRUST_STORE_PEM", raising=False)
    monkeypatch.setenv("PDF_USE_SYSTEM_TRUST_STORE", "false")

    res = verify_pdf_signature([("signed.pdf", signed)], None, {}, LIMITS)
    rep = json.loads(res.data)
    assert rep["integrity_valid"] is True
    assert rep["certificate_trusted"] is False
    assert rep["trust_store_configured"] is False


def test_expired_certificate_is_flagged_and_not_trusted(tmp_path: Path, monkeypatch):
    ca_path, _ca_pem, signer_path, key_path = _gen_ca_and_signer(tmp_path, expired=True)
    signed = _sign_pdf(signer_path, key_path, ca_path)
    monkeypatch.setenv("PDF_TRUST_STORE_PEM", str(ca_path))

    res = verify_pdf_signature([("expired.pdf", signed)], None, {}, LIMITS)
    rep = json.loads(res.data)
    assert rep["embedded_signatures_count"] == 1
    assert rep["signatures"][0]["certificate_expired"] is True
    assert rep["certificate_trusted"] is False


def test_tampered_signed_pdf_fails_integrity(tmp_path: Path, monkeypatch):
    ca_path, _ca_pem, signer_path, key_path = _gen_ca_and_signer(tmp_path, expired=False)
    signed = bytearray(_sign_pdf(signer_path, key_path, ca_path))
    idx = signed.find(b"stream\n")
    assert idx != -1
    pos = idx + 10
    signed[pos] ^= 0xFF
    monkeypatch.setenv("PDF_TRUST_STORE_PEM", str(ca_path))

    res = verify_pdf_signature([("tampered.pdf", bytes(signed))], None, {}, LIMITS)
    rep = json.loads(res.data)
    assert rep["embedded_signatures_count"] == 1
    assert rep["integrity_valid"] is False
    assert rep["certificate_trusted"] is False
