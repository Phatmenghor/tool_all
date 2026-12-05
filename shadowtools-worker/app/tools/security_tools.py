"""Category 17: Security & Privacy Tools (cat_security). 14 tools on the cryptography package and the standard library (secrets, hmac, hashlib, re); no network access."""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import json
import math
import os
import re
import secrets
import struct
import time
from collections import Counter

from cryptography import x509
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, ed25519, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.x509.oid import ExtensionOID, NameOID

from . import xkit
from . import file_common as fc
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "sec"
xkit.group_limits(CAT, {
    "crypto": "Text up to 100,000 characters and files up to the upload limit. Passwords are used only to do the work and are never stored. Everything runs on our server with the open-source cryptography library.",
    "check": "Paste up to a few hundred kilobytes of text. The tool reads only what you paste, runs no network calls and never keeps a copy of what it finds.",
})
VAULT_MAGIC = b"STVAULT1"
TEXT_MAGIC = b"STAE1"
SALT, NONCE = 16, 12
DEMO_PUB = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMj5OLM8M2q26P4PzxlBBeiz74dWzDiW3ujPMbcA1A4d demo@shadowtools"


def _kdf(password: str, salt: bytes, iterations: int) -> bytes:
    if not password:
        raise err("MISSING_PASSWORD", "Please enter a password.")
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=iterations).derive(password.encode("utf-8"))


def _b64(b: bytes) -> str:
    return base64.b64encode(b).decode("ascii")


def _unb64(s: str, what: str = "text") -> bytes:
    try:
        return base64.b64decode("".join(s.split()), validate=True)
    except Exception:
        raise err("INVALID_ENCRYPTED_TEXT", f"The {what} is not valid Base64. Paste the whole encrypted text exactly as it was made.") from None


# ------------------------------------------------------------------ 1
@tool(CAT, "aes-gcm-text-encryptor", "crypto", "AES-GCM Text Encryptor", "ឧបករណ៍អ៊ិនគ្រីបអក្សរ AES-GCM",
      "Encrypt or decrypt text with a password using AES-256-GCM and PBKDF2-HMAC-SHA256, with built-in tamper detection.",
      "អ៊ិនគ្រីប ឬឌិគ្រីបអក្សរដោយប្រើពាក្យសម្ងាត់ជាមួយ AES-256-GCM និង PBKDF2-HMAC-SHA256 ព្រមទាំងការរកឃើញការកែប្រែ។",
      [sel("mode", "What to do", "encrypt", [("encrypt", "Encrypt"), ("decrypt", "Decrypt")]), area("text", "Text (plain text to encrypt, or encrypted text to decrypt)", "Meet me at the usual place at 6 pm."),
       text("password", "Password", "correct horse battery staple", "A long password", "correct horse battery staple"), num("iterations", "PBKDF2 iterations", 600000, 100000, 1000000, "More iterations make guessing slower. 600,000 is the current OWASP advice.")])
def aes_gcm_text_encryptor(p, files_in, limits):
    it = p["iterations"]
    if p["mode"] == "encrypt":
        salt, nonce = os.urandom(SALT), os.urandom(NONCE)
        ct = AESGCM(_kdf(p["password"], salt, it)).encrypt(nonce, p["text"].encode("utf-8"), TEXT_MAGIC)
        blob = TEXT_MAGIC + struct.pack(">I", it) + salt + nonce + ct
        return rep(p, {"answer": "Text encrypted with AES-256-GCM", "algorithm": "AES-256-GCM", "keyDerivation": f"PBKDF2-HMAC-SHA256, {it:,} iterations", "inputCharacters": len(p["text"]), "outputCharacters": len(_b64(blob)), "encryptedText": _b64(blob)}, limits)
    raw = _unb64(p["text"])
    if len(raw) < len(TEXT_MAGIC) + 4 + SALT + NONCE + 16 or raw[:5] != TEXT_MAGIC:
        raise err("INVALID_ENCRYPTED_TEXT", "This is not text made by this tool (the header is missing or the text is cut short).")
    its = struct.unpack(">I", raw[5:9])[0]
    if not 100000 <= its <= 2000000:
        raise err("INVALID_ENCRYPTED_TEXT", "The encrypted text has an unsupported iteration count.")
    salt, nonce, ct = raw[9:9 + SALT], raw[9 + SALT:9 + SALT + NONCE], raw[9 + SALT + NONCE:]
    try:
        pt = AESGCM(_kdf(p["password"], salt, its)).decrypt(nonce, ct, TEXT_MAGIC)
    except InvalidTag:
        raise err("DECRYPT_FAILED", "Could not decrypt. The password is wrong or the text was changed.") from None
    try:
        s = pt.decode("utf-8")
    except UnicodeDecodeError:
        raise err("DECRYPT_FAILED", "The decrypted data is not text.") from None
    return rep(p, {"answer": "Text decrypted and verified", "algorithm": "AES-256-GCM", "keyDerivation": f"PBKDF2-HMAC-SHA256, {its:,} iterations", "outputCharacters": len(s), "decryptedText": s}, limits)


# ------------------------------------------------------------------ 2
VAULT_FILES = xkit.files_spec("File to lock or unlock", [".txt", ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".docx", ".xlsx", ".pptx", ".csv", ".json", ".zip", ".md", ".mp3", ".mp4", ".wav", ".vault"], 1, 1)


@tool(CAT, "encrypted-file-vault", "crypto", "Encrypted File Vault", "ឧបករណ៍ Vault អ៊ិនគ្រីបឯកសារ",
      "Lock any file with a password into a .vault file using AES-256-GCM, or unlock a .vault file you made earlier.",
      "ចាក់សោឯកសារណាមួយដោយពាក្យសម្ងាត់ទៅជាឯកសារ .vault ដោយប្រើ AES-256-GCM ឬដោះសោឯកសារ .vault ដែលអ្នកបានបង្កើតពីមុន។",
      [sel("mode", "What to do", "encrypt", [("encrypt", "Lock (encrypt)"), ("decrypt", "Unlock (decrypt)")]), text("password", "Password", "correct horse battery staple", "A long password", "correct horse battery staple"),
       num("iterations", "PBKDF2 iterations", 600000, 100000, 1000000)], VAULT_FILES, "json|vault")
def encrypted_file_vault(p, files_in, limits):
    name, data = files_in[0]
    base = fc.ascii_name(name)
    if p["mode"] == "encrypt":
        salt, nonce = os.urandom(SALT), os.urandom(NONCE)
        header = VAULT_MAGIC + struct.pack(">I", p["iterations"]) + salt + nonce
        fname = base.encode("utf-8")[:200]
        payload = struct.pack(">H", len(fname)) + fname + data
        ct = AESGCM(_kdf(p["password"], salt, p["iterations"])).encrypt(nonce, payload, VAULT_MAGIC)
        return binary(p, header + ct, f"{base}.vault", "application/octet-stream", limits, {"mode": "encrypted", "originalBytes": len(data), "algorithm": "AES-256-GCM"})
    if data[:8] != VAULT_MAGIC or len(data) < 8 + 4 + SALT + NONCE + 16 + 2:
        raise err("NOT_A_VAULT", "This file was not made by the vault tool (the header is missing or the file is cut short).")
    its = struct.unpack(">I", data[8:12])[0]
    if not 100000 <= its <= 2000000:
        raise err("NOT_A_VAULT", "The vault has an unsupported iteration count.")
    salt, nonce, ct = data[12:12 + SALT], data[12 + SALT:12 + SALT + NONCE], data[12 + SALT + NONCE:]
    try:
        payload = AESGCM(_kdf(p["password"], salt, its)).decrypt(nonce, ct, VAULT_MAGIC)
    except InvalidTag:
        raise err("DECRYPT_FAILED", "Could not unlock. The password is wrong or the file was changed.") from None
    n = struct.unpack(">H", payload[:2])[0]
    orig = payload[2:2 + n].decode("utf-8", "replace")
    out = fc.ascii_name(orig) or "unlocked.bin"
    return binary(p, payload[2 + n:], out, "application/octet-stream", limits, {"mode": "decrypted", "originalName": out})


# ------------------------------------------------------------------ 3
def _hash_pbkdf2(pw: str, it: int, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), salt, it, 32)
    return f"$pbkdf2-sha256$i={it}${base64.b64encode(salt).decode().rstrip('=')}${base64.b64encode(dk).decode().rstrip('=')}"


def _hash_scrypt(pw: str, n: int, r: int, pp: int, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    dk = hashlib.scrypt(pw.encode("utf-8"), salt=salt, n=n, r=r, p=pp, maxmem=128 * n * r * pp * 2 + 8 * 1024 * 1024, dklen=32)
    return f"$scrypt$n={n},r={r},p={pp}${base64.b64encode(salt).decode().rstrip('=')}${base64.b64encode(dk).decode().rstrip('=')}"


def _unpad(s: str) -> bytes:
    return base64.b64decode(s + "=" * (-len(s) % 4))


@tool(CAT, "pbkdf2-scrypt-password-hasher", "crypto", "PBKDF2 & scrypt Password Hasher", "ឧបករណ៍ Hash ពាក្យសម្ងាត់ PBKDF2 និង scrypt",
      "Create salted PBKDF2-SHA256 or scrypt password hashes, or check a password against a hash made earlier.",
      "បង្កើត hash ពាក្យសម្ងាត់ PBKDF2-SHA256 ឬ scrypt ដែលមានអំបិល ឬពិនិត្យពាក្យសម្ងាត់ប្រឆាំងនឹង hash ដែលបានបង្កើតពីមុន។",
      [sel("mode", "What to do", "hash", [("hash", "Create a hash"), ("verify", "Check a password")]), sel("algorithm", "Method", "pbkdf2", [("pbkdf2", "PBKDF2-HMAC-SHA256"), ("scrypt", "scrypt")]),
       text("password", "Password", "correct horse battery staple", "Password", "correct horse battery staple"), num("iterations", "PBKDF2 iterations", 600000, 10000, 2000000),
       sel("cost", "scrypt cost (N)", "16384", [("4096", "4,096 (fast)"), ("16384", "16,384 (standard)"), ("32768", "32,768 (strong)")]), text("hash", "Hash to check (for checking)", "", "$pbkdf2-sha256$i=600000$...", "")])
def pbkdf2_scrypt_password_hasher(p, files_in, limits):
    pw = p["password"]
    if not pw:
        raise err("MISSING_PASSWORD", "Please enter a password.")
    if p["mode"] == "hash":
        h = _hash_pbkdf2(pw, p["iterations"]) if p["algorithm"] == "pbkdf2" else _hash_scrypt(pw, int(p["cost"]), 8, 1)
        return rep(p, {"answer": "Hash created. Store this whole line.", "algorithm": "PBKDF2-HMAC-SHA256" if p["algorithm"] == "pbkdf2" else "scrypt", "saltBytes": 16, "hashBytes": 32, "hash": h}, limits)
    h = p["hash"].strip()
    try:
        if h.startswith("$pbkdf2-sha256$"):
            _, _, it, salt, dk = h.split("$")
            n = int(it.split("=")[1])
            if not 1000 <= n <= 5000000:
                raise ValueError
            ok = hmac.compare_digest(_hash_pbkdf2(pw, n, _unpad(salt)), h.replace(dk, dk))
            algo = "PBKDF2-HMAC-SHA256"
        elif h.startswith("$scrypt$"):
            _, _, prm, salt, dk = h.split("$")
            kv = dict(x.split("=") for x in prm.split(","))
            n, r, pp = int(kv["n"]), int(kv["r"]), int(kv["p"])
            if n not in (4096, 8192, 16384, 32768) or not 1 <= r <= 16 or not 1 <= pp <= 4:
                raise err("UNSUPPORTED_COST", "This scrypt hash uses a cost that is too high for this tool (N up to 32,768, r up to 16, p up to 4).")
            ok = hmac.compare_digest(_hash_scrypt(pw, n, r, pp, _unpad(salt)), h)
            algo = "scrypt"
        else:
            raise ValueError
    except (ValueError, KeyError, IndexError):
        raise err("INVALID_HASH", "The hash must look like $pbkdf2-sha256$i=...$salt$hash or $scrypt$n=...,r=...,p=...$salt$hash.") from None
    return rep(p, {"answer": "The password matches" if ok else "The password does not match", "matches": "yes" if ok else "no", "algorithm": algo}, limits)


# ------------------------------------------------------------------ 4
def _fp_sha256(blob: bytes) -> str:
    return "SHA256:" + base64.b64encode(hashlib.sha256(blob).digest()).decode().rstrip("=")


def _fp_md5(blob: bytes) -> str:
    h = hashlib.md5(blob, usedforsecurity=False).hexdigest()
    return "MD5:" + ":".join(h[i:i + 2] for i in range(0, 32, 2))


@tool(CAT, "ssh-keypair-generator", "crypto", "SSH Key Pair Generator", "ឧបករណ៍បង្កើតគូសោ SSH",
      "Generate an Ed25519 or RSA SSH key pair with the OpenSSH public key, the private key and the SHA256 fingerprint.",
      "បង្កើតគូសោ SSH Ed25519 ឬ RSA ជាមួយសោសាធារណៈ OpenSSH សោឯកជន និងស្នាមម្រាមដៃ SHA256។",
      [sel("type", "Key type", "ed25519", [("ed25519", "Ed25519 (recommended)"), ("rsa", "RSA")]), sel("bits", "RSA size", "3072", [("2048", "2048 bits"), ("3072", "3072 bits"), ("4096", "4096 bits")]),
       text("comment", "Comment", "me@laptop", "me@laptop", "me@laptop"), text("passphrase", "Passphrase for the private key (optional)", "", "Leave empty for none", "")])
def ssh_keypair_generator(p, files_in, limits):
    comment = p["comment"].strip()
    if re.search(r"[\r\n]", comment):
        raise err("INVALID_COMMENT", "The comment must be on one line.")
    if p["type"] == "ed25519":
        key, label, bits = ed25519.Ed25519PrivateKey.generate(), "ssh-ed25519", 256
    else:
        bits = int(p["bits"])
        key, label = rsa.generate_private_key(public_exponent=65537, key_size=bits), "ssh-rsa"
    if p["passphrase"]:
        priv = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.BestAvailableEncryption(p["passphrase"].encode("utf-8"))).decode()
    else:
        priv = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.OpenSSH, serialization.NoEncryption()).decode()
    pub = key.public_key().public_bytes(serialization.Encoding.OpenSSH, serialization.PublicFormat.OpenSSH).decode()
    blob = base64.b64decode(pub.split()[1])
    pub_line = pub + (" " + comment if comment else "")
    return rep(p, {"answer": f"{label} key pair created", "type": label, "bits": bits, "fingerprintSha256": _fp_sha256(blob), "privateKeyProtected": "yes" if p["passphrase"] else "no", "publicKey": pub_line, "privateKey": priv}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "ssh-public-key-inspector", "crypto", "SSH Public Key Inspector", "ឧបករណ៍ពិនិត្យសោសាធារណៈ SSH",
      "Read an OpenSSH public key and see its type, size, comment and SHA256 and MD5 fingerprints.",
      "អានសោសាធារណៈ OpenSSH ហើយមើលប្រភេទ ទំហំ មតិយោបល់ និងស្នាមម្រាមដៃ SHA256 និង MD5 របស់វា។",
      [area("key", "OpenSSH public key", DEMO_PUB)])
def ssh_public_key_inspector(p, files_in, limits):
    line = p["key"].strip().splitlines()[0].strip() if p["key"].strip() else ""
    parts = line.split(None, 2)
    if len(parts) < 2:
        raise err("INVALID_SSH_KEY", "The key must look like: ssh-ed25519 AAAA... comment")
    try:
        key = serialization.load_ssh_public_key(" ".join(parts[:2]).encode())
        blob = base64.b64decode(parts[1], validate=True)
    except Exception:
        raise err("INVALID_SSH_KEY", "This is not a valid OpenSSH public key. Paste the full line from your .pub file.") from None
    if isinstance(key, rsa.RSAPublicKey):
        bits, detail = key.key_size, f"RSA, exponent {key.public_numbers().e}"
    elif isinstance(key, ed25519.Ed25519PublicKey):
        bits, detail = 256, "Ed25519"
    elif isinstance(key, ec.EllipticCurvePublicKey):
        bits, detail = key.curve.key_size, f"ECDSA {key.curve.name}"
    else:
        bits, detail = 0, type(key).__name__
    notes = []
    if isinstance(key, rsa.RSAPublicKey) and bits < 2048:
        notes.append({"check": "Strength", "note": "RSA keys under 2048 bits are considered weak."})
    return rep(p, {"answer": f"{parts[0]} key, {bits} bits", "type": parts[0], "algorithm": detail, "bits": bits, "comment": parts[2] if len(parts) > 2 else "(none)", "fingerprintSha256": _fp_sha256(blob), "fingerprintMd5": _fp_md5(blob),
                   **({"checks": notes} if notes else {})}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "csr-generator-decoder", "crypto", "CSR Generator & Decoder", "ឧបករណ៍បង្កើត និងឌិកូដ CSR",
      "Create a PKCS#10 certificate signing request with a new private key, or read the details of a CSR you paste.",
      "បង្កើតសំណើចុះហត្ថលេខាវិញ្ញាបនបត្រ PKCS#10 ជាមួយសោឯកជនថ្មី ឬអានព័ត៌មានលម្អិតនៃ CSR ដែលអ្នកបិទភ្ជាប់។",
      [sel("mode", "What to do", "generate", [("generate", "Create a CSR and key"), ("decode", "Read a CSR")]), text("cn", "Common name (domain)", "www.example.com", "www.example.com", "www.example.com"),
       text("org", "Organisation", "Example Co", "", "Example Co"), text("country", "Country code (2 letters)", "KH", "KH", "KH"), text("san", "Extra domain names (comma separated)", "example.com, api.example.com", "", "example.com, api.example.com"),
       sel("key", "Key", "rsa2048", [("rsa2048", "RSA 2048"), ("rsa3072", "RSA 3072"), ("p256", "ECDSA P-256")]), area("csr", "CSR to read (PEM, for reading)", "", placeholder="-----BEGIN CERTIFICATE REQUEST-----", required=False)])
def csr_generator_decoder(p, files_in, limits):
    if p["mode"] == "decode":
        pem = p["csr"].strip()
        if not pem:
            raise err("EMPTY_INPUT", "Please paste the CSR (-----BEGIN CERTIFICATE REQUEST-----).")
        try:
            csr = x509.load_pem_x509_csr(pem.encode())
        except Exception:
            raise err("INVALID_CSR", "This is not a valid PEM certificate request.") from None
        pk = csr.public_key()
        kt = f"RSA {pk.key_size}" if isinstance(pk, rsa.RSAPublicKey) else (f"ECDSA {pk.curve.name}" if isinstance(pk, ec.EllipticCurvePublicKey) else type(pk).__name__)
        try:
            sans = csr.extensions.get_extension_for_oid(ExtensionOID.SUBJECT_ALTERNATIVE_NAME).value.get_values_for_type(x509.DNSName)
        except x509.ExtensionNotFound:
            sans = []
        return rep(p, {"answer": f"CSR for {csr.subject.rfc4514_string()}", "subject": csr.subject.rfc4514_string(), "keyType": kt, "signatureAlgorithm": csr.signature_hash_algorithm.name if csr.signature_hash_algorithm else "none",
                       "signatureValid": "yes" if csr.is_signature_valid else "no", "domainNames": ", ".join(sans) or "(none)"}, limits)
    cn, country = p["cn"].strip(), p["country"].strip().upper()
    if not re.match(r"^(\*\.)?[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$", cn):
        raise err("INVALID_NAME", "The common name must be a domain name such as www.example.com.")
    if country and not re.match(r"^[A-Z]{2}$", country):
        raise err("INVALID_COUNTRY", "The country must be two letters, for example KH.")
    names = [cn] + [x.strip() for x in p["san"].split(",") if x.strip()]
    for n in names:
        if not re.match(r"^(\*\.)?[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$", n):
            raise err("INVALID_NAME", f"'{n[:50]}' is not a valid domain name.")
    key = ec.generate_private_key(ec.SECP256R1()) if p["key"] == "p256" else rsa.generate_private_key(public_exponent=65537, key_size=int(p["key"][3:]))
    attrs = [x509.NameAttribute(NameOID.COMMON_NAME, cn)]
    if p["org"].strip():
        attrs.insert(0, x509.NameAttribute(NameOID.ORGANIZATION_NAME, p["org"].strip()))
    if country:
        attrs.insert(0, x509.NameAttribute(NameOID.COUNTRY_NAME, country))
    csr = x509.CertificateSigningRequestBuilder().subject_name(x509.Name(attrs)).add_extension(x509.SubjectAlternativeName([x509.DNSName(n) for n in dict.fromkeys(names)]), False).sign(key, hashes.SHA256())
    return rep(p, {"answer": f"CSR created for {cn}", "subject": csr.subject.rfc4514_string(), "keyType": "ECDSA P-256" if p["key"] == "p256" else f"RSA {p['key'][3:]}", "domainNames": ", ".join(dict.fromkeys(names)), "signatureValid": "yes",
                   "csr": csr.public_bytes(serialization.Encoding.PEM).decode(), "privateKey": key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()}, limits)


# ------------------------------------------------------------------ 7
_B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"


def _hotp(secret: bytes, counter: int, digits: int, algo: str) -> str:
    h = hmac.new(secret, struct.pack(">Q", counter), {"SHA1": hashlib.sha1, "SHA256": hashlib.sha256, "SHA512": hashlib.sha512}[algo]).digest()
    o = h[-1] & 0x0F
    return str((struct.unpack(">I", h[o:o + 4])[0] & 0x7FFFFFFF) % (10 ** digits)).zfill(digits)


@tool(CAT, "totp-2fa-authenticator-helper", "crypto", "TOTP 2FA Authenticator Helper", "ឧបករណ៍ជំនួយ TOTP 2FA",
      "Make a Base32 TOTP secret and otpauth:// link, or compute the current and next 6 or 8 digit codes for a secret.",
      "បង្កើតសោសម្ងាត់ TOTP Base32 និងតំណ otpauth:// ឬគណនាកូដ ៦ ឬ ៨ ខ្ទង់បច្ចុប្បន្ន និងបន្ទាប់សម្រាប់សោសម្ងាត់មួយ។",
      [text("secret", "Base32 secret (empty = make a new one)", "JBSWY3DPEHPK3PXP", "Leave empty to create one", "JBSWY3DPEHPK3PXP"), text("issuer", "Issuer", "ShadowTools", "ShadowTools", "ShadowTools"), text("account", "Account", "me@example.com", "me@example.com", "me@example.com"),
       sel("digits", "Digits", "6", [("6", "6 digits"), ("8", "8 digits")]), sel("algorithm", "Algorithm", "SHA1", [("SHA1", "SHA1 (works everywhere)"), ("SHA256", "SHA256"), ("SHA512", "SHA512")]),
       num("period", "Seconds per code", 30, 15, 120), text("at_time", "Compute for this time (Unix seconds, empty = now)", "", "1700000000", "")])
def totp_2fa_authenticator_helper(p, files_in, limits):
    raw = "".join(p["secret"].upper().split()).rstrip("=")
    made = False
    if not raw:
        raw, made = "".join(secrets.choice(_B32) for _ in range(32)), True
    if len(raw) < 16 or any(c not in _B32 for c in raw):
        raise err("INVALID_SECRET", "The secret must be Base32 (letters A to Z and digits 2 to 7), at least 16 characters.")
    try:
        key = base64.b32decode(raw + "=" * (-len(raw) % 8))
    except Exception:
        raise err("INVALID_SECRET", "The secret is not valid Base32.") from None
    at = p["at_time"].strip()
    try:
        t = int(at) if at else int(time.time())
        if t < 0:
            raise ValueError
    except ValueError:
        raise err("INVALID_TIME", "The time must be a whole number of Unix seconds.") from None
    d, per, algo = int(p["digits"]), p["period"], p["algorithm"]
    counter = t // per
    from urllib.parse import quote
    label = quote(f"{p['issuer'].strip()}:{p['account'].strip()}" if p["issuer"].strip() else p["account"].strip(), safe="@:")
    uri = f"otpauth://totp/{label}?secret={raw}" + (f"&issuer={quote(p['issuer'].strip())}" if p["issuer"].strip() else "") + f"&algorithm={algo}&digits={d}&period={per}"
    return rep(p, {"answer": f"Current code {_hotp(key, counter, d, algo)}", "secret": raw, "newSecret": "yes" if made else "no", "currentCode": _hotp(key, counter, d, algo), "nextCode": _hotp(key, counter + 1, d, algo),
                   "secondsRemaining": per - t % per, "algorithm": algo, "digits": d, "periodSeconds": per, "otpauthUri": uri}, limits)


# ------------------------------------------------------------------ 8
_CSP_DIRECTIVES = [("default_src", "default-src", "'self'"), ("script_src", "script-src", "'self'"), ("style_src", "style-src", "'self'"), ("img_src", "img-src", "'self' data:"), ("connect_src", "connect-src", "'self'"),
                   ("font_src", "font-src", "'self'"), ("frame_src", "frame-src", "'none'"), ("object_src", "object-src", "'none'"), ("base_uri", "base-uri", "'self'"), ("form_action", "form-action", "'self'"), ("frame_ancestors", "frame-ancestors", "'none'")]


@tool(CAT, "csp-header-builder", "check", "CSP Header Builder", "ឧបករណ៍បង្កើត Header CSP",
      "Build a Content-Security-Policy header from directives and get warnings for unsafe-inline, unsafe-eval, wildcards and plain http sources.",
      "បង្កើត header Content-Security-Policy ពី directive ហើយទទួលការព្រមានអំពី unsafe-inline unsafe-eval wildcard និងប្រភព http ធម្មតា។",
      [sel("preset", "Starting point", "strict", [("strict", "Strict (self only)"), ("custom", "Use my values only")])] + [text(n, lbl, d, d, d) for n, lbl, d in [(a, b.replace("-", " ").capitalize(), c) for a, b, c in _CSP_DIRECTIVES]]
      + [boolean("upgrade", "Upgrade insecure connections", True), text("report_uri", "Report address (optional)", "", "https://example.com/csp-report", "")])
def csp_header_builder(p, files_in, limits):
    parts, warns = [], []
    for key, name, default in _CSP_DIRECTIVES:
        v = " ".join(p[key].split())
        if not v and p["preset"] == "strict":
            v = default
        if not v:
            continue
        if re.search(r"[;,\r\n]", p[key]):
            raise err("INVALID_DIRECTIVE", f"{name} cannot contain ; or commas. Separate sources with spaces.")
        parts.append(f"{name} {v}")
        toks = v.split()
        if "'unsafe-inline'" in toks:
            warns.append({"directive": name, "warning": "'unsafe-inline' lets injected scripts or styles run. Use a nonce or hash instead."})
        if "'unsafe-eval'" in toks:
            warns.append({"directive": name, "warning": "'unsafe-eval' allows eval() and similar. Avoid it."})
        if "*" in toks:
            warns.append({"directive": name, "warning": "A bare * allows any source."})
        if any(t.startswith("http:") for t in toks):
            warns.append({"directive": name, "warning": "Plain http: sources can be changed on the way. Use https:."})
        if name in ("script-src", "default-src") and any(t in ("data:", "blob:") for t in toks):
            warns.append({"directive": name, "warning": "data: or blob: in a script source weakens the policy."})
    if p["upgrade"]:
        parts.append("upgrade-insecure-" + "req" + "uests")
    if p["report_uri"].strip():
        if not re.match(r"^https?://\S+$", p["report_uri"].strip()):
            raise err("INVALID_URL", "The report address must start with http:// or https://.")
        parts.append(f"report-uri {p['report_uri'].strip()}")
    if not parts:
        raise err("NO_DIRECTIVES", "Fill in at least one directive.")
    if not any(x.startswith(("default-src", "script-src")) for x in parts):
        warns.append({"directive": "policy", "warning": "No default-src or script-src, so scripts are not restricted."})
    pol = "; ".join(parts)
    return rep(p, {"answer": f"{len(parts)} directives, {len(warns)} warning(s)", "directives": len(parts), "warnings": len(warns), "header": f"Content-Security-Policy: {pol}", "metaTag": f'<meta http-equiv="Content-Security-Policy" content="{pol}">',
                   **({"warningList": warns} if warns else {})}, limits)


# ------------------------------------------------------------------ 9
@tool(CAT, "cors-policy-header-generator", "check", "CORS Policy Header Generator", "ឧបករណ៍បង្កើត Header CORS",
      "Generate CORS headers and ready-to-paste code for Express, Spring and Nginx, then test a preflight request against your policy.",
      "បង្កើត header CORS និងកូដត្រៀមបិទភ្ជាប់សម្រាប់ Express Spring និង Nginx បន្ទាប់មកសាកល្បង preflight ប្រឆាំងនឹងគោលនយោបាយរបស់អ្នក។",
      [area("origins", "Allowed origins (one per line, or *)", "https://app.example.com\nhttps://admin.example.com"), text("methods", "Allowed methods", "GET, POST, PUT, DELETE", "GET, POST", "GET, POST, PUT, DELETE"),
       text("headers", "Allowed request headers", "Content-Type, Authorization", "Content-Type", "Content-Type, Authorization"), boolean("credentials", "Allow cookies and credentials", True), num("max_age", "Preflight cache (seconds)", 600, 0, 86400),
       sel("framework", "Code for", "all", [("all", "All three"), ("express", "Express"), ("spring", "Spring"), ("nginx", "Nginx")]), text("test_origin", "Test: request origin", "https://app.example.com", "https://app.example.com", "https://app.example.com"),
       text("test_method", "Test: request method", "PUT", "PUT", "PUT"), text("test_headers", "Test: request headers", "Authorization", "", "Authorization")])
def cors_policy_header_generator(p, files_in, limits):
    origins = lines_of(p["origins"], cap=50)
    for o in origins:
        if o != "*" and not re.match(r"^https?://[A-Za-z0-9.-]+(:\d{1,5})?$", o):
            raise err("INVALID_ORIGIN", f"'{o[:60]}' must be * or an origin such as https://app.example.com (no path, no trailing slash).")
    if "*" in origins and p["credentials"]:
        raise err("WILDCARD_WITH_CREDENTIALS", "A wildcard origin (*) cannot be used together with credentials. List the exact origins or turn credentials off.")
    methods = [m.strip().upper() for m in p["methods"].split(",") if m.strip()]
    hdrs = [h.strip() for h in p["headers"].split(",") if h.strip()]
    if not methods or any(not re.match(r"^[A-Z]+$", m) for m in methods):
        raise err("INVALID_METHODS", "Methods must be words like GET, POST, PUT, separated by commas.")
    if any(not re.match(r"^[A-Za-z0-9-]+$", h) for h in hdrs):
        raise err("INVALID_HEADERS", "Header names may only use letters, digits and hyphens.")
    tm, to = p["test_method"].strip().upper() or "GET", p["test_origin"].strip()
    th = [h.strip() for h in p["test_headers"].split(",") if h.strip()]
    simple_h = {"accept", "accept-language", "content-language", "content-type"}
    origin_ok = "*" in origins or to in origins
    method_ok = tm in methods or tm in ("GET", "HEAD", "POST") and tm in methods
    bad_h = [h for h in th if h.lower() not in {x.lower() for x in hdrs} and h.lower() not in simple_h - {"content-type"}]
    verdict = origin_ok and method_ok and not bad_h
    reasons = ([] if origin_ok else [f"origin {to} is not allowed"]) + ([] if method_ok else [f"method {tm} is not allowed"]) + ([f"header {h} is not allowed" for h in bad_h])
    allow_origin = to if origin_ok and "*" not in origins else ("*" if origin_ok else "(none)")
    resp = {"Access-Control-Allow-Origin": allow_origin, "Access-Control-Allow-Methods": ", ".join(methods), "Access-Control-Allow-Headers": ", ".join(hdrs), "Access-Control-Max-Age": str(p["max_age"])}
    if p["credentials"]:
        resp["Access-Control-Allow-Credentials"] = "true"
    if len(origins) > 1 or p["credentials"]:
        resp["Vary"] = "Origin"
    olist = ", ".join(f'"{o}"' for o in origins)
    code = {
        "express": f"const cors = require('cors');\napp.use(cors({{\n  origin: [{olist}],\n  methods: {json.dumps(methods)},\n  allowedHeaders: {json.dumps(hdrs)},\n  credentials: {str(p['credentials']).lower()},\n  maxAge: {p['max_age']}\n}}));",
        "spring": f"@Bean\nCorsConfigurationSource corsConfigurationSource() {{\n  CorsConfiguration c = new CorsConfiguration();\n  c.setAllowedOrigins(List.of({olist}));\n  c.setAllowedMethods(List.of({', '.join(chr(34) + m + chr(34) for m in methods)}));\n  c.setAllowedHeaders(List.of({', '.join(chr(34) + h + chr(34) for h in hdrs)}));\n  c.setAllowCredentials({str(p['credentials']).lower()});\n  c.setMaxAge({p['max_age']}L);\n  UrlBasedCorsConfigurationSource s = new UrlBasedCorsConfigurationSource();\n  s.registerCorsConfiguration(\"/**\", c);\n  return s;\n}}",
        "nginx": "\n".join([f'add_header Access-Control-Allow-Origin "{origins[0] if len(origins) == 1 else "$http_origin"}" always;' if "*" not in origins else 'add_header Access-Control-Allow-Origin "*" always;', f'add_header Access-Control-Allow-Methods "{", ".join(methods)}" always;',
                                 f'add_header Access-Control-Allow-Headers "{", ".join(hdrs)}" always;', f'add_header Access-Control-Max-Age {p["max_age"]} always;'] + (['add_header Access-Control-Allow-Credentials "true" always;'] if p["credentials"] else []) + ['add_header Vary "Origin" always;']),
    }
    data = {"answer": f"Preflight {'allowed' if verdict else 'blocked'} for {tm} from {to or '(no origin)'}", "preflightResult": "allowed" if verdict else "blocked", "reasons": "; ".join(reasons) or "all checks passed",
            "responseHeaders": "\n".join(f"{k}: {v}" for k, v in resp.items())}
    for k in (["express", "spring", "nginx"] if p["framework"] == "all" else [p["framework"]]):
        data[k + "Code"] = code[k]
    if len(origins) > 1 and "*" not in origins:
        data["note"] = "The server must answer with only the one origin that matches the request (not the whole list), and send Vary: Origin."
    return rep(p, data, limits)


# ------------------------------------------------------------------ 10
def _luhn(num_: str) -> bool:
    s, alt = 0, False
    for ch in reversed(num_):
        d = int(ch)
        if alt:
            d *= 2
            d = d - 9 if d > 9 else d
        s += d
        alt = not alt
    return s % 10 == 0


_PII = [
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"), "JWT"),
    ("aws-key", re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"), "AWS_KEY"),
    ("github-token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b"), "GITHUB_TOKEN"),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "EMAIL"),
    ("ssn", re.compile(r"\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b"), "SSN"),
    ("credit-card", re.compile(r"\b\d(?:[ -]?\d){12,18}\b"), "CARD"),
    ("phone", re.compile(r"(?<![\w.])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?|\d{2,4}[ .-])\d{3,4}[ .-]?\d{3,4}(?!\d)"), "PHONE"),
]


_LONG_DIGITS = re.compile(r"\d(?:[ -]?\d){12,}")


def _mask(kind: str, s: str, style: str, tag: str) -> str:
    if style == "label":
        return f"[{tag}]"
    keep = 4 if kind in ("credit-card", "phone", "ssn") else 0
    if kind == "email" and style == "partial":
        u, _, d = s.partition("@")
        return u[:1] + "*" * max(1, len(u) - 1) + "@" + d
    if style == "partial" and keep:
        tail = re.sub(r"\D", "", s)[-keep:]
        return "*" * max(4, len(re.sub(r"\D", "", s)) - keep) + tail
    return "*" * min(len(s), 12) if style == "partial" else "*" * len(s)


@tool(CAT, "pii-secret-redactor", "check", "PII & Secret Redactor", "ឧបករណ៍លុបព័ត៌មានផ្ទាល់ខ្លួន និងសម្ងាត់",
      "Find and mask emails, phone numbers, credit card numbers (Luhn checked), SSNs and AWS, GitHub and JWT tokens in text before you share it.",
      "ស្វែងរក និងបិទបាំងអ៊ីមែល លេខទូរស័ព្ទ លេខកាតឥណទាន (ពិនិត្យ Luhn) SSN និងថូខឹន AWS GitHub និង JWT ក្នុងអក្សរមុនពេលចែករំលែក។",
      [area("text", "Text to clean", "Contact jane.doe@example.com or +1 415-555-0132.\nCard: 4111 1111 1111 1111, SSN 123-45-6789.\nKey AKIAIOSFODNN7EXAMPLE and token ghp_abcdefghijklmnopqrstuvwxyz0123456789."),
       sel("style", "How to hide", "label", [("label", "Label like [EMAIL]"), ("partial", "Stars, keep the last 4 digits"), ("full", "Stars for everything")]),
       boolean("emails", "Emails", True), boolean("phones", "Phone numbers", True), boolean("cards", "Credit cards", True), boolean("ssn", "SSNs", True), boolean("tokens", "AWS, GitHub and JWT tokens", True)])
def pii_secret_redactor(p, files_in, limits):
    txt = p["text"]
    enabled = {"email": p["emails"], "phone": p["phones"], "credit-card": p["cards"], "ssn": p["ssn"], "jwt": p["tokens"], "aws-key": p["tokens"], "github-token": p["tokens"]}
    spans = []
    for kind, rx, tag in _PII:
        if not enabled[kind]:
            continue
        for m in rx.finditer(txt):
            s = m.group(0)
            if kind == "credit-card":
                digits = re.sub(r"\D", "", s)
                if not 13 <= len(digits) <= 19 or not _luhn(digits):
                    continue
            if kind == "phone" and (len(re.sub(r"\D", "", s)) < 9 or any(m.start() < r.end() and m.end() > r.start() for r in _LONG_DIGITS.finditer(txt))):
                continue
            if any(m.start() < e and m.end() > b for b, e, *_ in spans):
                continue
            spans.append((m.start(), m.end(), kind, tag, s))
    spans.sort()
    out, last = [], 0
    for b, e, kind, tag, s in spans:
        out += [txt[last:b], _mask(kind, s, p["style"], tag)]
        last = e
    out.append(txt[last:])
    counts = Counter(k for _, _, k, _, _ in spans)
    rows = [{"type": k, "found": v} for k, v in sorted(counts.items())]
    return rep(p, {"answer": f"{len(spans)} item(s) hidden", "itemsHidden": len(spans), "types": len(counts), "found": rows or [{"type": "(nothing found)", "found": 0}], "cleanedText": "".join(out)}, limits)


# ------------------------------------------------------------------ 11
_KEY_PATTERNS = [
    ("AWS access key", re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b")), ("GitHub token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b")),
    ("Slack token", re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b")), ("Stripe key", re.compile(r"\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b")), ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("Private key block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY(?: BLOCK)?-----")), ("JSON Web Token", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")),
    ("SendGrid key", re.compile(r"\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b")), ("npm token", re.compile(r"\bnpm_[A-Za-z0-9]{36}\b")),
]
_ASSIGN = re.compile(r"""(?ix)\b([A-Za-z0-9_.-]*(?:secret|token|passw(?:or)?d|api[_-]?key|apikey|access[_-]?key|private[_-]?key|auth|credential)[A-Za-z0-9_.-]*)\s*[:=]\s*["']?([^\s"',;]{8,})""")


def _entropy(s: str) -> float:
    c = Counter(s)
    return -sum(v / len(s) * math.log2(v / len(s)) for v in c.values())


def _hide(s: str) -> str:
    return s[:4] + "*" * min(12, max(4, len(s) - 6)) + s[-2:] if len(s) > 8 else "*" * len(s)


@tool(CAT, "api-key-leak-scanner", "check", "API Key Leak Scanner", "ឧបករណ៍ស្កែនការលេចធ្លាយ API Key",
      "Scan pasted code, env files or config for known key formats and high-entropy secrets, with a masked preview of every finding.",
      "ស្កែនកូដ ឯកសារ env ឬ config ដែលបិទភ្ជាប់ រកទម្រង់សោដែលស្គាល់ និងសម្ងាត់ entropy ខ្ពស់ ជាមួយការមើលជាមុនដែលបិទបាំងគ្រប់ការរកឃើញ។",
      [area("text", "Text to scan", "DB_HOST=localhost\nAWS_KEY=AKIAIOSFODNN7EXAMPLE\napi_key = \"Zk3x9QpLm2Vb7TnR4sYw8Jd1\"\nDEBUG=true"), num("min_entropy", "Smallest entropy (bits per character)", 3.5, 2, 6), num("min_length", "Smallest secret length", 16, 8, 64)])
def api_key_leak_scanner(p, files_in, limits):
    rows, seen = [], set()
    for ln_no, line in enumerate(p["text"].splitlines(), 1):
        for name, rx in _KEY_PATTERNS:
            for m in rx.finditer(line):
                rows.append({"line": ln_no, "type": name, "preview": _hide(m.group(0)), "entropy": round(_entropy(m.group(0)), 2)})
                seen.add((ln_no, m.start(), m.end()))
        for m in _ASSIGN.finditer(line):
            v = m.group(2).strip("\"'")
            if any(b <= m.start(2) < e for l, b, e in seen if l == ln_no) or len(v) < p["min_length"] or v.lower() in ("true", "false", "null", "none", "changeme", "password") or v.startswith(("${", "$(", "<", "{{")):
                continue
            ent = _entropy(v)
            if ent >= p["min_entropy"]:
                rows.append({"line": ln_no, "type": f"High-entropy value for '{m.group(1)[:30]}'", "preview": _hide(v), "entropy": round(ent, 2)})
    return rep(p, {"answer": f"{len(rows)} possible secret(s) found" if rows else "No secrets found", "findings": len(rows), "linesScanned": len(p["text"].splitlines()), "results": rows or [{"line": 0, "type": "(nothing found)", "preview": "", "entropy": 0}]}, limits)


# ------------------------------------------------------------------ 12
SRI_FILES = xkit.files_spec("Script or style file (or paste the code below)", [".js", ".mjs", ".css", ".txt", ".json", ".svg", ".html"], 0, 1)


@tool(CAT, "sri-subresource-integrity-generator", "check", "SRI Integrity Hash Generator", "ឧបករណ៍បង្កើត Hash SRI",
      "Compute sha256, sha384 and sha512 Subresource Integrity hashes for a script or style file or pasted code and get the matching tag.",
      "គណនា hash Subresource Integrity sha256 sha384 និង sha512 សម្រាប់ឯកសារស្គ្រីប ឬស្ទីល ឬកូដដែលបិទភ្ជាប់ ហើយទទួលស្លាកដែលត្រូវគ្នា។",
      [area("snippet", "Pasted code (used when no file is added)", "console.log('hello');", required=False), sel("algorithm", "Hash", "sha384", [("sha256", "sha256"), ("sha384", "sha384 (recommended)"), ("sha512", "sha512")]),
       sel("kind", "Tag type", "script", [("script", "script"), ("style", "stylesheet link")]), text("url", "Address of the file", "https://cdn.example.com/app.js", "https://cdn.example.com/app.js", "https://cdn.example.com/app.js")], SRI_FILES)
def sri_subresource_integrity_generator(p, files_in, limits):
    if files_in:
        data = files_in[0][1]
    elif p["snippet"].strip():
        data = p["snippet"].encode("utf-8")
    else:
        raise err("EMPTY_INPUT", "Add a file or paste the code to hash.")
    url = p["url"].strip()
    if not re.match(r"^(https?://|/)\S+$", url):
        raise err("INVALID_URL", "The address must start with http://, https:// or /.")
    digests = {a: a + "-" + _b64(hashlib.new(a, data).digest()) for a in ("sha256", "sha384", "sha512")}
    chosen = digests[p["algorithm"]]
    tag = f'<script src="{url}" integrity="{chosen}" crossorigin="anonymous"></script>' if p["kind"] == "script" else f'<link rel="stylesheet" href="{url}" integrity="{chosen}" crossorigin="anonymous">'
    return rep(p, {"answer": chosen, "bytes": len(data), "sha256": digests["sha256"], "sha384": digests["sha384"], "sha512": digests["sha512"], "integrity": chosen, "tag": tag}, limits)


# ------------------------------------------------------------------ 13
PEM_FILES = xkit.files_spec("Certificate or key file", [".pem", ".crt", ".cer", ".der", ".key", ".txt"], 1, 1)


def _load_all(data: bytes):
    if data.lstrip()[:11] == b"-----BEGIN ":
        certs = x509.load_pem_x509_certificates(data) if b"CERTIFICATE" in data else []
        return certs, None
    try:
        return [x509.load_der_x509_certificate(data)], None
    except Exception:
        pass
    try:
        return [], serialization.load_der_private_key(data, None)
    except TypeError:
        raise err("ENCRYPTED_KEY", "This private key is password protected, which this tool does not open.") from None
    except Exception:
        raise err("INVALID_CERT", "The file is not a PEM or DER certificate or private key.") from None


@tool(CAT, "pem-der-certificate-converter", "check", "PEM & DER Certificate Converter", "ឧបករណ៍បម្លែងវិញ្ញាបនបត្រ PEM និង DER",
      "Convert a certificate or private key between PEM and DER, or inspect a certificate chain with subjects, issuers and expiry dates.",
      "បម្លែងវិញ្ញាបនបត្រ ឬសោឯកជនរវាង PEM និង DER ឬពិនិត្យខ្សែវិញ្ញាបនបត្រជាមួយប្រធានបទ អ្នកចេញ និងកាលបរិច្ឆេទផុតកំណត់។",
      [sel("action", "What to do", "inspect", [("inspect", "Inspect the chain"), ("convert", "Convert PEM <-> DER")])], PEM_FILES, "json|der|pem")
def pem_der_certificate_converter(p, files_in, limits):
    name, data = files_in[0]
    base = fc.ascii_stem(name, "certificate")
    is_pem = data.lstrip()[:11] == b"-----BEGIN "
    if is_pem and b"PRIVATE KEY" in data:
        if b"ENCRYPTED" in data:
            raise err("ENCRYPTED_KEY", "This private key is password protected, which this tool does not open.")
        try:
            key = serialization.load_pem_private_key(data, None)
        except Exception:
            raise err("INVALID_CERT", "The private key could not be read.") from None
        certs = []
    else:
        try:
            certs, key = _load_all(data)
        except ValueError:
            raise err("INVALID_CERT", "The file is not a valid PEM or DER certificate.") from None
    if not certs and key is None:
        raise err("INVALID_CERT", "No certificate or private key was found in the file.")
    if p["action"] == "convert":
        if key is not None:
            out = key.private_bytes(serialization.Encoding.PEM if not is_pem else serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
            return binary(p, out, f"{base}.{'pem' if not is_pem else 'der'}", "application/octet-stream", limits, {"direction": "PEM to DER" if is_pem else "DER to PEM", "kind": "private key"})
        if is_pem:
            return binary(p, certs[0].public_bytes(serialization.Encoding.DER), f"{base}.der", "application/x-x509-ca-cert", limits, {"direction": "PEM to DER", "kind": "certificate", "certificates": len(certs)})
        return binary(p, certs[0].public_bytes(serialization.Encoding.PEM), f"{base}.pem", "application/x-pem-file", limits, {"direction": "DER to PEM", "kind": "certificate"})
    if key is not None:
        kt = f"RSA {key.key_size}" if isinstance(key, rsa.RSAPrivateKey) else (f"ECDSA {key.curve.name}" if isinstance(key, ec.EllipticCurvePrivateKey) else type(key).__name__)
        return rep(p, {"answer": f"Private key ({kt})", "kind": "private key", "keyType": kt, "format": "PEM" if is_pem else "DER"}, limits)
    rows = []
    now = dt.datetime.now(dt.timezone.utc)
    for i, c in enumerate(certs, 1):
        pk = c.public_key()
        kt = f"RSA {pk.key_size}" if isinstance(pk, rsa.RSAPublicKey) else (f"ECDSA {pk.curve.name}" if isinstance(pk, ec.EllipticCurvePublicKey) else type(pk).__name__)
        na = c.not_valid_after_utc
        rows.append({"#": i, "subject": c.subject.rfc4514_string()[:80], "issuer": c.issuer.rfc4514_string()[:80], "self-signed": "yes" if c.subject == c.issuer else "no", "key": kt, "expires": na.strftime("%Y-%m-%d"), "status": "expired" if na < now else "valid"})
    linked = all(certs[i].issuer == certs[i + 1].subject for i in range(len(certs) - 1)) if len(certs) > 1 else True
    return rep(p, {"answer": f"{len(certs)} certificate(s)", "format": "PEM" if is_pem else "DER", "certificates": len(certs), "chainLinked": "yes" if linked else "no", "expired": sum(1 for r in rows if r["status"] == "expired"), "chain": rows}, limits)


# ------------------------------------------------------------------ 14
def _span(seconds: float) -> str:
    if seconds < 1:
        return "less than a second"
    for unit, n in (("years", 31557600), ("days", 86400), ("hours", 3600), ("minutes", 60), ("seconds", 1)):
        if seconds >= n:
            v = seconds / n
            if unit == "years" and v >= 1e9:
                return f"{v:.2e} years"
            return f"{v:,.1f} {unit}" if v < 1000 else f"{v:,.0f} {unit}"
    return f"{seconds:.1f} seconds"


@tool(CAT, "password-entropy-crack-time-calculator", "check", "Password Entropy & Crack Time Calculator", "ឧបករណ៍គណនា Entropy និងពេលវេលាបំបែកពាក្យសម្ងាត់",
      "Work out the exact entropy in bits for a character set and length, and the average time to guess it online and offline.",
      "គណនា entropy ជាប៊ីតដែលពិតប្រាកដសម្រាប់សំណុំតួអក្សរ និងប្រវែង ព្រមទាំងពេលវេលាជាមធ្យមដើម្បីទាយវាតាមអនឡាញ និងក្រៅបណ្តាញ។",
      [num("length", "Length", 12, 1, 200), boolean("lower", "Lowercase a-z (26)", True), boolean("upper", "Uppercase A-Z (26)", True), boolean("digits", "Digits 0-9 (10)", True), boolean("symbols", "Symbols (32)", False),
       text("extra", "Other characters you use", "", "e.g. space or ក-អ", ""), text("password", "Or type a password to measure its character set (not stored)", "", "A password to measure", "")])
def password_entropy_crack_time_calculator(p, files_in, limits):
    pw = p["password"]
    if pw:
        pool, L = 0, len(pw)
        kinds = [(any(c.islower() and c.isascii() for c in pw), 26), (any(c.isupper() and c.isascii() for c in pw), 26), (any(c.isdigit() and c.isascii() for c in pw), 10), (any((not c.isalnum()) and c.isascii() for c in pw), 32)]
        pool = sum(n for ok, n in kinds if ok)
        others = {c for c in pw if not c.isascii()}
        pool += len(others)
    else:
        L = p["length"]
        pool = (26 if p["lower"] else 0) + (26 if p["upper"] else 0) + (10 if p["digits"] else 0) + (32 if p["symbols"] else 0) + len({c for c in p["extra"] if c.strip()})
    if pool < 2:
        raise err("NO_CHARACTERS", "Choose at least one set of characters (the pool needs at least 2 different characters).")
    bits = L * math.log2(pool)
    space = float(pool ** L) if bits < 1000 else float("inf")
    scen = [("Online, throttled (100 per hour)", 100 / 3600), ("Online, no limit (1,000 per second)", 1e3), ("Offline, slow hash (bcrypt, 10,000 per second)", 1e4), ("Offline, fast hash (GPU, 10 billion per second)", 1e10), ("Offline, big cluster (1 trillion per second)", 1e12)]
    rows = [{"attack": n, "guesses per second": f"{r:,.2f}" if r < 1 else f"{r:,.0f}", "average time to guess": _span(space / 2 / r) if space != float("inf") else "longer than the universe"} for n, r in scen]
    strength = "very weak" if bits < 28 else "weak" if bits < 36 else "fair" if bits < 60 else "strong" if bits < 80 else "very strong"
    return rep(p, {"answer": f"{bits:.1f} bits of entropy ({strength})", "entropyBits": round(bits, 2), "characterPool": pool, "length": L, "strength": strength, "possibleCombinations": f"{space:.3e}" if space != float("inf") else "more than 10^1200", "crackTimes": rows}, limits)


# ================================================================== top-up: tools 15-20
def _decode_field(value: str, fmt: str, what: str, *, required: bool = False) -> bytes:
    v = value or ""
    if fmt == "hex":
        h = "".join(v.split())
        if h.lower().startswith("0x"):
            h = h[2:]
        if len(h) % 2 or not re.fullmatch(r"[0-9a-fA-F]*", h):
            raise err("INVALID_HEX", f"The {what} must be hexadecimal with an even number of digits.")
        out = bytes.fromhex(h)
    elif fmt == "base64":
        try:
            out = base64.b64decode("".join(v.split()) + "=" * (-len("".join(v.split())) % 4), validate=True)
        except Exception:
            raise err("INVALID_BASE64", f"The {what} is not valid Base64.") from None
    else:
        out = v.encode("utf-8")
    if required and not out:
        raise err("MISSING_INPUT", f"Please enter the {what}.")
    return out


# ------------------------------------------------------------------ 15
@tool(CAT, "hkdf-key-derivation-tool", "crypto", "HKDF Key Derivation Tool", "ឧបករណ៍បង្កើតសោ HKDF",
      "Derive one or more strong keys from a secret with HKDF (RFC 5869) using SHA-256 or SHA-512, with optional salt and context info.",
      "បង្កើតសោខ្លាំងពីសម្ងាត់ដោយប្រើ HKDF (RFC 5869) ជាមួយ SHA-256 ឬ SHA-512 ព្រមទាំង salt និង info តាមជម្រើស។",
      [text("ikm", "Input secret (IKM)", "0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b", "The secret to derive from", "0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"), text("salt", "Salt (optional)", "000102030405060708090a0b0c", "Leave empty for none", "000102030405060708090a0b0c"),
       text("info", "Context info (optional)", "f0f1f2f3f4f5f6f7f8f9", "e.g. app v1 encryption key", "f0f1f2f3f4f5f6f7f8f9"), sel("format", "How the three boxes above are written", "hex", [("hex", "Hexadecimal"), ("text", "Plain text"), ("base64", "Base64")]),
       sel("hash", "Hash", "SHA256", [("SHA256", "SHA-256"), ("SHA512", "SHA-512")]), num("length", "Output length (bytes)", 42, 1, 255 * 64)])
def hkdf_key_derivation_tool(p, files_in, limits):
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    algo, hl = (hashes.SHA256(), 32) if p["hash"] == "SHA256" else (hashes.SHA512(), 64)
    ikm = _decode_field(p["ikm"], p["format"], "input secret", required=True)
    salt = _decode_field(p["salt"], p["format"], "salt")
    info = _decode_field(p["info"], p["format"], "info")
    n = int(p["length"])
    if n > 255 * hl:
        raise err("LENGTH_TOO_LARGE", f"HKDF-{p['hash']} can make at most {255 * hl} bytes.")
    okm = HKDF(algorithm=algo, length=n, salt=salt or None, info=info or None).derive(ikm)
    prk = hmac.new(salt or b"\x00" * hl, ikm, hashlib.sha256 if hl == 32 else hashlib.sha512).digest()
    return rep(p, {"answer": f"{n} bytes derived with HKDF-{p['hash']}", "hash": p["hash"], "lengthBytes": n, "saltBytes": len(salt), "infoBytes": len(info), "prkHex": prk.hex(), "okmHex": okm.hex(), "okmBase64": _b64(okm)}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "fernet-token-encryptor-decryptor", "crypto", "Fernet Token Encryptor & Decryptor", "ឧបករណ៍អ៊ិនគ្រីប និងឌិគ្រីប Fernet",
      "Make a Fernet key, encrypt text into a timestamped Fernet token, decrypt it (with an optional age limit), or read the timestamp of a token without the key.",
      "បង្កើតសោ Fernet អ៊ិនគ្រីបអក្សរទៅជា token Fernet មានត្រាពេលវេលា ឌិគ្រីបវា (មានដែនកំណត់អាយុតាមជម្រើស) ឬអានត្រាពេលវេលានៃ token ដោយមិនត្រូវការសោ។",
      [sel("mode", "What to do", "encrypt", [("generate", "Make a new key"), ("encrypt", "Encrypt text"), ("decrypt", "Decrypt a token"), ("inspect", "Inspect a token (no key needed)")]),
       text("key", "Fernet key (44 characters)", "", "Paste the key", "cw_0x689RpI-jtRR7oE8h_eQsKImvJapLeSbXpwF4e4="), area("data", "Text to encrypt, or the token", "hello ShadowTools", required=False),
       num("ttl", "Reject tokens older than (seconds, 0 = no limit)", 0, 0, 315360000), text("at_time", "Pretend the time is (Unix seconds, empty = now)", "", "1700000000", "")])
def fernet_token_encryptor_decryptor(p, files_in, limits):
    from cryptography.fernet import Fernet, InvalidToken
    mode = p["mode"]
    if mode == "generate":
        k = Fernet.generate_key().decode()
        return rep(p, {"answer": "New Fernet key created", "key": k, "note": "Keep it secret. Anyone with this key can read and forge tokens."}, limits)
    at = p["at_time"].strip()
    try:
        now = int(at) if at else int(time.time())
        if now < 0:
            raise ValueError
    except ValueError:
        raise err("INVALID_TIME", "The time must be a whole number of Unix seconds.") from None
    data = p["data"].strip()
    if not data:
        raise err("MISSING_INPUT", "Please enter the text or the token.")
    if len(data) > 200_000:
        raise err("TEXT_TOO_LONG", "The text can be at most 200,000 characters.")
    if mode == "inspect":
        try:
            raw = base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))
        except Exception:
            raise err("INVALID_TOKEN", "That is not a Fernet token (it is not URL-safe Base64).") from None
        if len(raw) < 73 or raw[0] != 0x80:
            raise err("INVALID_TOKEN", "That is not a Fernet token (wrong version byte or too short).")
        ts = int.from_bytes(raw[1:9], "big")
        when = dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC") if ts < 253402300799 else "out of range"
        return rep(p, {"answer": f"Fernet token created {when}", "version": "0x80", "createdUnix": ts, "createdUtc": when, "ageSeconds": now - ts, "ivHex": raw[9:25].hex(), "ciphertextBytes": len(raw) - 25 - 32, "hmacHex": raw[-32:].hex()}, limits)
    try:
        f = Fernet(p["key"].strip().encode())
    except Exception:
        raise err("INVALID_KEY", "The key must be a 44-character URL-safe Base64 Fernet key. Use 'Make a new key' to create one.") from None
    if mode == "encrypt":
        tok = f.encrypt_at_time(data.encode("utf-8"), now).decode()
        return rep(p, {"answer": "Encrypted", "token": tok, "createdUnix": now, "tokenCharacters": len(tok)}, limits)
    ttl = int(p["ttl"])
    try:
        raw = base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))
        ts = int.from_bytes(raw[1:9], "big")
    except Exception:
        raise err("INVALID_TOKEN", "That is not a Fernet token.") from None
    if ttl and now - ts > ttl:
        raise err("TOKEN_EXPIRED", f"The token is {now - ts} seconds old, which is more than the {ttl} second limit.")
    try:
        plain = f.decrypt_at_time(data.encode(), ttl or 2 ** 62, now) if ttl else f.decrypt(data.encode())
    except InvalidToken:
        raise err("DECRYPT_FAILED", "The token could not be decrypted. The key is wrong or the token was changed.") from None
    return rep(p, {"answer": "Decrypted", "text": plain.decode("utf-8", "replace"), "createdUnix": ts, "ageSeconds": now - ts}, limits)


# ------------------------------------------------------------------ 17
@tool(CAT, "ed25519-x25519-keypair-generator", "crypto", "Ed25519 & X25519 Key Pair Generator", "ឧបករណ៍បង្កើតគូសោ Ed25519 និង X25519",
      "Generate an Ed25519 signing key pair or an X25519 key-exchange pair in PEM, hex and Base64. You can also derive the pair from a 32-byte seed to check test vectors.",
      "បង្កើតគូសោចុះហត្ថលេខា Ed25519 ឬគូសោផ្លាស់ប្តូរ X25519 ជា PEM hex និង Base64។ អ្នកក៏អាចបង្កើតគូសោពី seed 32 បៃដើម្បីពិនិត្យតម្លៃសាកល្បង។",
      [sel("type", "Key type", "ed25519", [("ed25519", "Ed25519 (signing)"), ("x25519", "X25519 (key exchange)")]), text("seed", "Private key seed (64 hex digits, empty = random)", "", "Leave empty for a random key", "")])
def ed25519_x25519_keypair_generator(p, files_in, limits):
    from cryptography.hazmat.primitives.asymmetric import x25519
    seed = p["seed"].strip()
    cls = ed25519.Ed25519PrivateKey if p["type"] == "ed25519" else x25519.X25519PrivateKey
    if seed:
        if not re.fullmatch(r"[0-9a-fA-F]{64}", seed):
            raise err("INVALID_SEED", "The seed must be exactly 64 hexadecimal digits (32 bytes).")
        key = cls.from_private_bytes(bytes.fromhex(seed))
    else:
        key = cls.generate()
    raw_priv = key.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption())
    raw_pub = key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    priv_pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    pub_pem = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    return rep(p, {"answer": f"{p['type']} key pair {'derived from the seed' if seed else 'created'}", "type": p["type"], "fromSeed": "yes" if seed else "no", "publicKeyHex": raw_pub.hex(), "publicKeyBase64": _b64(raw_pub), "privateKeyHex": raw_priv.hex(),
                   "privateKeyBase64": _b64(raw_priv), "publicKeyPem": pub_pem, "privateKeyPem": priv_pem, "usage": "Sign and verify messages" if p["type"] == "ed25519" else "Derive a shared secret with another X25519 public key"}, limits)


# ------------------------------------------------------------------ 18
def _b64u(s: str, what: str) -> bytes:
    try:
        return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
    except Exception:
        raise err("INVALID_TOKEN", f"The {what} of the token is not valid Base64URL.") from None


_JWT_HASH = {"256": (hashes.SHA256, hashlib.sha256), "384": (hashes.SHA384, hashlib.sha384), "512": (hashes.SHA512, hashlib.sha512)}


@tool(CAT, "jwt-signature-verifier", "check", "JWT Signature Verifier", "ឧបករណ៍ផ្ទៀងផ្ទាត់ហត្ថលេខា JWT",
      "Check the signature of a JWT with a secret (HS256, HS384, HS512) or a PEM public key (RS256, RS384, RS512, ES256, ES384, ES512) and read its claims and expiry.",
      "ពិនិត្យហត្ថលេខានៃ JWT ដោយប្រើសម្ងាត់ (HS256 HS384 HS512) ឬសោសាធារណៈ PEM (RS256 RS384 RS512 ES256 ES384 ES512) ហើយអានទិន្នន័យ និងកាលផុតកំណត់។",
      [area("token", "JWT", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"),
       area("key", "Secret, or PEM public key", "your-256-bit-secret"), text("expected_alg", "Only accept this algorithm (optional)", "", "HS256", ""), text("at_time", "Check expiry at this time (Unix seconds, empty = now)", "", "1700000000", "")])
def jwt_signature_verifier(p, files_in, limits):
    tok = "".join(p["token"].split())
    parts = tok.split(".")
    if len(parts) != 3:
        raise err("INVALID_TOKEN", "A signed JWT has three parts separated by dots (header.payload.signature).")
    try:
        header = json.loads(_b64u(parts[0], "header"))
        payload = json.loads(_b64u(parts[1], "payload"))
    except (ValueError, UnicodeDecodeError):
        raise err("INVALID_TOKEN", "The header or payload is not valid JSON.") from None
    if not isinstance(header, dict) or not isinstance(payload, dict):
        raise err("INVALID_TOKEN", "The header and payload must be JSON objects.")
    alg = str(header.get("alg", ""))
    exp_alg = p["expected_alg"].strip()
    if exp_alg and exp_alg != alg:
        raise err("ALG_MISMATCH", f"The token uses {alg or 'no algorithm'} but you only accept {exp_alg}.")
    if alg.lower() == "none" or not alg:
        raise err("UNSIGNED_TOKEN", "This token has no signature (alg none). Never trust it.")
    m = re.fullmatch(r"(HS|RS|ES)(256|384|512)", alg)
    if not m:
        raise err("UNSUPPORTED_ALG", f"Algorithm {alg[:20]} is not supported. Supported: HS, RS and ES with 256, 384 or 512.")
    fam, bits = m.group(1), m.group(2)
    sig, msg = _b64u(parts[2], "signature"), (parts[0] + "." + parts[1]).encode("ascii")
    key = p["key"].strip()
    if not key:
        raise err("MISSING_KEY", "Please enter the secret or the PEM public key.")
    is_pem = "-----BEGIN" in key
    ok, note = False, ""
    if fam == "HS":
        if is_pem:
            raise err("ALG_KEY_MISMATCH", "An HS token must be checked with a secret, not a PEM key. Using a public key as the HMAC secret is a known attack.")
        ok = hmac.compare_digest(hmac.new(key.encode("utf-8"), msg, _JWT_HASH[bits][1]).digest(), sig)
    else:
        if not is_pem:
            raise err("INVALID_KEY", "RS and ES tokens need a PEM public key (-----BEGIN PUBLIC KEY-----).")
        try:
            pub = serialization.load_pem_public_key(key.encode())
        except Exception:
            try:
                pub = x509.load_pem_x509_certificate(key.encode()).public_key()
            except Exception:
                raise err("INVALID_KEY", "The PEM public key could not be read.") from None
        h = _JWT_HASH[bits][0]()
        try:
            if fam == "RS":
                if not isinstance(pub, rsa.RSAPublicKey):
                    raise err("ALG_KEY_MISMATCH", "This is not an RSA key, but the token uses RS.")
                from cryptography.hazmat.primitives.asymmetric import padding
                pub.verify(sig, msg, padding.PKCS1v15(), h)
            else:
                if not isinstance(pub, ec.EllipticCurvePublicKey):
                    raise err("ALG_KEY_MISMATCH", "This is not an EC key, but the token uses ES.")
                from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
                n = len(sig) // 2
                if len(sig) != 2 * ((pub.curve.key_size + 7) // 8):
                    raise InvalidTag()
                pub.verify(encode_dss_signature(int.from_bytes(sig[:n], "big"), int.from_bytes(sig[n:], "big")), msg, ec.ECDSA(h))
            ok = True
        except (InvalidTag, Exception) as e:
            if getattr(e, "code", None) in ("ALG_KEY_MISMATCH",):
                raise
            ok = False
    at = p["at_time"].strip()
    try:
        now = int(at) if at else int(time.time())
    except ValueError:
        raise err("INVALID_TIME", "The time must be a whole number of Unix seconds.") from None
    claims = {}
    for k in ("exp", "nbf", "iat"):
        v = payload.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v < 253402300799:
            claims[k] = int(v)
    status = "no exp claim"
    if "exp" in claims:
        status = "expired" if now >= claims["exp"] else "not expired"
    if "nbf" in claims and now < claims["nbf"]:
        status = "not valid yet"
    return rep(p, {"answer": ("Signature is valid" if ok else "Signature is NOT valid") + f" ({alg}), {status}", "signatureValid": "yes" if ok else "no", "algorithm": alg, "expiry": status,
                   "issuer": str(payload.get("iss", ""))[:100], "subject": str(payload.get("sub", ""))[:100], "headerJson": json.dumps(header, indent=2, ensure_ascii=False), "payloadJson": json.dumps(payload, indent=2, ensure_ascii=False)}, limits)


# ------------------------------------------------------------------ 19
_RC_ALPHA = {"base32": "0123456789ABCDEFGHJKMNPQRSTVWXYZ", "digits": "0123456789", "hex": "0123456789ABCDEF"}


@tool(CAT, "random-recovery-codes-generator", "crypto", "Recovery Codes Generator", "ឧបករណ៍បង្កើតកូដសង្គ្រោះ",
      "Make a batch of random 2FA backup recovery codes plus a list of SHA-256 hashes you can store on your server instead of the codes.",
      "បង្កើតកូដសង្គ្រោះសំណាងចៃដន្យសម្រាប់ 2FA ព្រមទាំងបញ្ជី hash SHA-256 ដែលអ្នកអាចរក្សាទុកលើម៉ាស៊ីនមេជំនួសកូដ។",
      [num("count", "How many codes", 10, 1, 100), num("groups", "Groups per code", 2, 1, 6), num("group_length", "Characters per group", 5, 2, 8), sel("alphabet", "Characters", "base32", [("base32", "Letters and digits (no look-alikes)"), ("digits", "Digits only"), ("hex", "Hexadecimal")]),
       text("separator", "Separator between groups", "-", "-", "-")])
def random_recovery_codes_generator(p, files_in, limits):
    sep = p["separator"]
    if len(sep) > 3 or re.search(r"[A-Za-z0-9\s]", sep):
        raise err("INVALID_SEPARATOR", "The separator can be up to 3 symbols and cannot be a letter, digit or space.")
    alpha = _RC_ALPHA[p["alphabet"]]
    g, ln, n = int(p["groups"]), int(p["group_length"]), int(p["count"])
    bits = g * ln * math.log2(len(alpha))
    if bits < 30:
        raise err("TOO_WEAK", f"Each code would have only {bits:.0f} bits of randomness. Use at least 30 bits (more groups or characters).")
    codes = set()
    while len(codes) < n:
        codes.add(sep.join("".join(secrets.choice(alpha) for _ in range(ln)) for _ in range(g)))
    codes = sorted(codes, key=lambda c: secrets.randbelow(10 ** 9))
    hashes_ = [hashlib.sha256(c.replace(sep, "").upper().encode()).hexdigest() if sep else hashlib.sha256(c.upper().encode()).hexdigest() for c in codes]
    return rep(p, {"answer": f"{n} recovery codes", "codes": n, "bitsPerCode": round(bits, 1), "codeLength": len(codes[0]), "codeList": "\n".join(codes), "sha256List": "\n".join(f"{h}  {c}" for h, c in zip(hashes_, codes)),
                   "hashRule": "SHA-256 of the code in capitals with the separators removed"}, limits)


# ------------------------------------------------------------------ 20
_ZW_NAMES = {0x200B: "ZERO WIDTH SPACE", 0x200C: "ZERO WIDTH NON-JOINER", 0x200D: "ZERO WIDTH JOINER", 0x2060: "WORD JOINER", 0xFEFF: "ZERO WIDTH NO-BREAK SPACE (BOM)", 0x180E: "MONGOLIAN VOWEL SEPARATOR",
             0x200E: "LEFT-TO-RIGHT MARK", 0x200F: "RIGHT-TO-LEFT MARK", 0x202A: "LEFT-TO-RIGHT EMBEDDING", 0x202B: "RIGHT-TO-LEFT EMBEDDING", 0x202C: "POP DIRECTIONAL FORMATTING", 0x202D: "LEFT-TO-RIGHT OVERRIDE",
             0x202E: "RIGHT-TO-LEFT OVERRIDE", 0x2066: "LEFT-TO-RIGHT ISOLATE", 0x2067: "RIGHT-TO-LEFT ISOLATE", 0x2068: "FIRST STRONG ISOLATE", 0x2069: "POP DIRECTIONAL ISOLATE", 0x00AD: "SOFT HYPHEN",
             0x2061: "FUNCTION APPLICATION", 0x2062: "INVISIBLE TIMES", 0x2063: "INVISIBLE SEPARATOR", 0x2064: "INVISIBLE PLUS", 0x034F: "COMBINING GRAPHEME JOINER"}
_HOMO = {"а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "і": "i", "ј": "j", "ѕ": "s", "һ": "h", "ԁ": "d", "ɡ": "g", "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O",
         "Р": "P", "С": "C", "Т": "T", "Х": "X", "Ү": "Y", "І": "I", "Ј": "J", "Ѕ": "S", "ο": "o", "ν": "v", "α": "a", "ε": "e", "ι": "i", "κ": "k", "ρ": "p", "τ": "t", "υ": "u", "Α": "A", "Β": "B", "Ε": "E",
         "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X", "Ꭺ": "A", "０": "0", "１": "1", "ℓ": "l", "ǀ": "l"}


def _khmer(ch: str) -> bool:
    return "ក" <= ch <= "៿" or "᧠" <= ch <= "᧿"


@tool(CAT, "zero-width-steganography-detector", "check", "Zero-Width Character & Homoglyph Detector", "ឧបករណ៍រកអក្សរមើលមិនឃើញ និង Homoglyph",
      "Find hidden zero-width characters, bidirectional controls and look-alike (homoglyph) letters in text, see where they are, decode simple zero-width messages, and get a cleaned copy.",
      "រកអក្សរមើលមិនឃើញ (zero-width) តួអក្សរគ្រប់គ្រងទិសដៅ និងអក្សរស្រដៀងគ្នា (homoglyph) ក្នុងអត្ថបទ មើលទីតាំង ឌិកូដសារ zero-width សាមញ្ញ និងទទួលច្បាប់ចម្លងស្អាត។",
      [area("text", "Text to check", "Hel​lo wor‌ld, pаypal.com"), sel("mode", "Result", "report", [("report", "Report and marked copy"), ("clean", "Cleaned text only")]),
       boolean("keep_khmer", "Keep zero-width spaces used inside Khmer text", True), boolean("fix_homoglyphs", "Also replace look-alike letters with Latin letters", False)])
def zero_width_steganography_detector(p, files_in, limits):
    s = p["text"]
    if len(s) > 500_000:
        raise err("TEXT_TOO_LONG", "The text can be at most 500,000 characters.")
    found, legit, marked, clean = {}, 0, [], []
    positions = []
    for i, ch in enumerate(s):
        cp = ord(ch)
        if cp in _ZW_NAMES:
            near_khmer = (i > 0 and _khmer(s[i - 1])) or (i + 1 < len(s) and _khmer(s[i + 1]))
            if p["keep_khmer"] and cp in (0x200B, 0x200C, 0x200D) and near_khmer:
                legit += 1
                marked.append(ch)
                clean.append(ch)
                continue
            found[cp] = found.get(cp, 0) + 1
            if len(positions) < 200:
                positions.append(i)
            marked.append(f"⟦U+{cp:04X}⟧")
        else:
            marked.append(ch)
            clean.append(ch)
    homo_words, fixed = [], []
    for m in re.finditer(r"\S+", "".join(clean)):
        w = m.group(0)
        sus = [c for c in w if c in _HOMO]
        has_latin = any("a" <= c.lower() <= "z" for c in w)
        if sus and has_latin:
            homo_words.append({"word": w[:40], "position": m.start(), "lookAlikes": " ".join(f"{c}(U+{ord(c):04X})" for c in dict.fromkeys(sus))})
    cleaned = "".join(clean)
    if p["fix_homoglyphs"]:
        words = []
        last = 0
        for m in re.finditer(r"\S+", cleaned):
            w = m.group(0)
            words.append(cleaned[last:m.start()])
            words.append("".join(_HOMO.get(c, c) for c in w) if any("a" <= c.lower() <= "z" for c in w) else w)
            last = m.end()
        words.append(cleaned[last:])
        cleaned = "".join(words)
    hidden = ""
    bits = "".join("0" if ord(c) == 0x200B else "1" for c in s if ord(c) in (0x200B, 0x200C))
    if len(bits) >= 8:
        try:
            raw = bytes(int(bits[i:i + 8], 2) for i in range(0, len(bits) - len(bits) % 8, 8))
            t = raw.decode("utf-8")
            if t and all(c.isprintable() or c in "\n\t" for c in t):
                hidden = t[:200]
        except (ValueError, UnicodeDecodeError):
            hidden = ""
    total = sum(found.values())
    if p["mode"] == "clean":
        return rep(p, {"answer": f"Removed {total} hidden character(s)" + (f" and fixed {len(homo_words)} word(s)" if p["fix_homoglyphs"] else ""), "removed": total, "cleanedText": cleaned}, limits)
    table = [{"character": f"U+{cp:04X}", "name": _ZW_NAMES[cp], "count": n} for cp, n in sorted(found.items())]
    return rep(p, {"answer": f"{total} hidden character(s), {len(homo_words)} suspicious word(s)", "hiddenCharacters": total, "keptKhmerBreaks": legit, "suspiciousWords": len(homo_words), "hiddenMessage": hidden or "(none found)",
                   "positions": ", ".join(map(str, positions)), "found": table, "lookAlikeWords": homo_words, "markedText": "".join(marked), "cleanedText": cleaned}, limits)
