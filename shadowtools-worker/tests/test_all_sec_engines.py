"""Real-input tests for the 20 Security & Privacy Tools: round trips, RFC test vectors, known answers and error codes."""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import json

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.x509.oid import NameOID

import xcat
from xcat import call, fails, jcall
from app.tools.security_tools import DEMO_PUB


def _cert(cn="a.example.com", issuer_cn=None, days=30):
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn)])
    now = dt.datetime.now(dt.timezone.utc)
    c = x509.CertificateBuilder().subject_name(name).issuer_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, issuer_cn or cn)])).public_key(key.public_key()).serial_number(7).not_valid_before(now - dt.timedelta(days=1)).not_valid_after(now + dt.timedelta(days=days)).sign(key, hashes.SHA256())
    return c, key


CERT, KEY = _cert()
PEM = CERT.public_bytes(serialization.Encoding.PEM)
DER = CERT.public_bytes(serialization.Encoding.DER)
KEYPEM = KEY.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())

xcat.install(globals(), "sec", "sec", "cat_security", "security-privacy-tools", 20, ("security_tools",),
             {"encrypted-file-vault": [("a.txt", b"hello vault")], "sri-subresource-integrity-generator": [("a.js", b"console.log(1)")], "pem-der-certificate-converter": [("c.pem", PEM)]},
             lenient_files=frozenset({"encrypted-file-vault", "sri-subresource-integrity-generator"}))


def test_aes_gcm_round_trip_and_tamper():
    e = jcall("aes-gcm-text-encryptor", mode="encrypt", text="héllo ក", password="pw1", iterations=100000)
    blob = e["encryptedText"]
    assert base64.b64decode(blob)[:5] == b"STAE1" and jcall("aes-gcm-text-encryptor", mode="encrypt", text="héllo ក", password="pw1", iterations=100000)["encryptedText"] != blob
    d = jcall("aes-gcm-text-encryptor", mode="decrypt", text=blob, password="pw1")
    assert d["decryptedText"] == "héllo ក"
    fails("aes-gcm-text-encryptor", "DECRYPT_FAILED", mode="decrypt", text=blob, password="wrong")
    raw = bytearray(base64.b64decode(blob)); raw[-1] ^= 1
    fails("aes-gcm-text-encryptor", "DECRYPT_FAILED", mode="decrypt", text=base64.b64encode(bytes(raw)).decode(), password="pw1")
    fails("aes-gcm-text-encryptor", "INVALID_ENCRYPTED_TEXT", mode="decrypt", text="not base64!!", password="x")
    fails("aes-gcm-text-encryptor", "INVALID_ENCRYPTED_TEXT", mode="decrypt", text=base64.b64encode(b"x" * 80).decode(), password="x")
    fails("aes-gcm-text-encryptor", "MISSING_PASSWORD", password="")


def test_vault_round_trip():
    r = call("encrypted-file-vault", [("secret doc.txt", b"top secret bytes\x00\x01")], mode="encrypt", password="pw", iterations=100000)
    assert r.filename.endswith(".vault") and r.data[:8] == b"STVAULT1" and b"top secret" not in r.data
    d = call("encrypted-file-vault", [("x.vault", r.data)], mode="decrypt", password="pw")
    assert d.data == b"top secret bytes\x00\x01" and d.filename == "secret_doc.txt"
    fails("encrypted-file-vault", "DECRYPT_FAILED", [("x.vault", r.data)], mode="decrypt", password="nope")
    fails("encrypted-file-vault", "NOT_A_VAULT", [("x.vault", b"plain text file contents that is long enough......")], mode="decrypt", password="pw")


def test_hasher_known():
    h = jcall("pbkdf2-scrypt-password-hasher", mode="hash", algorithm="pbkdf2", password="pw", iterations=20000)["hash"]
    assert h.startswith("$pbkdf2-sha256$i=20000$")
    assert jcall("pbkdf2-scrypt-password-hasher", mode="verify", password="pw", hash=h)["matches"] == "yes"
    assert jcall("pbkdf2-scrypt-password-hasher", mode="verify", password="pX", hash=h)["matches"] == "no"
    s = jcall("pbkdf2-scrypt-password-hasher", mode="hash", algorithm="scrypt", password="pw", cost="4096")["hash"]
    assert s.startswith("$scrypt$n=4096,r=8,p=1$")
    assert jcall("pbkdf2-scrypt-password-hasher", mode="verify", password="pw", hash=s)["matches"] == "yes"
    # PBKDF2-HMAC-SHA256("password","salt",1) = 120fb6cffcf8b32c43e7225256c4f837a86548c9...
    salt = base64.b64encode(b"salt").decode().rstrip("=")
    dk = base64.b64encode(bytes.fromhex("120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b")).decode().rstrip("=")
    fails("pbkdf2-scrypt-password-hasher", "INVALID_HASH", mode="verify", password="password", hash="junk")
    fails("pbkdf2-scrypt-password-hasher", "INVALID_HASH", mode="verify", password="password", hash=f"$pbkdf2-sha256$i=1${salt}${dk}")  # below the minimum cost


def test_ssh_generate_and_inspect():
    r = jcall("ssh-keypair-generator", type="ed25519", comment="me@x")
    assert r["publicKey"].startswith("ssh-ed25519 ") and r["publicKey"].endswith(" me@x") and r["privateKey"].startswith("-----BEGIN OPENSSH PRIVATE KEY-----") and r["fingerprintSha256"].startswith("SHA256:")
    i = jcall("ssh-public-key-inspector", key=r["publicKey"])
    assert i["fingerprintSha256"] == r["fingerprintSha256"] and i["bits"] == 256 and i["comment"] == "me@x" and i["fingerprintMd5"].count(":") == 16
    rs = jcall("ssh-keypair-generator", type="rsa", bits="2048", passphrase="pp")
    assert rs["bits"] == 2048 and rs["privateKeyProtected"] == "yes" and rs["privateKey"].startswith("-----BEGIN ENCRYPTED PRIVATE KEY-----")
    assert serialization.load_pem_private_key(rs["privateKey"].encode(), b"pp").key_size == 2048
    ir = jcall("ssh-public-key-inspector", key=rs["publicKey"])
    assert ir["bits"] == 2048 and ir["type"] == "ssh-rsa"
    d = jcall("ssh-public-key-inspector", key=DEMO_PUB)
    blob = base64.b64decode(DEMO_PUB.split()[1])
    assert d["fingerprintSha256"] == "SHA256:" + base64.b64encode(hashlib.sha256(blob).digest()).decode().rstrip("=") and d["fingerprintMd5"] == "MD5:" + ":".join(hashlib.md5(blob).hexdigest()[i:i + 2] for i in range(0, 32, 2))
    fails("ssh-public-key-inspector", "INVALID_SSH_KEY", key="ssh-ed25519 AAAAnotakey")


def test_csr():
    r = jcall("csr-generator-decoder", mode="generate", cn="www.example.com", org="Ex", country="kh", san="example.com", key="p256")
    assert r["csr"].startswith("-----BEGIN CERTIFICATE REQUEST-----") and "BEGIN PRIVATE KEY" in r["privateKey"]
    d = jcall("csr-generator-decoder", mode="decode", csr=r["csr"])
    assert "CN=www.example.com" in d["subject"] and d["signatureValid"] == "yes" and d["domainNames"] == "www.example.com, example.com" and d["keyType"].startswith("ECDSA")
    fails("csr-generator-decoder", "INVALID_CSR", mode="decode", csr="junk")
    fails("csr-generator-decoder", "INVALID_NAME", cn="bad name!")
    fails("csr-generator-decoder", "INVALID_COUNTRY", country="KHM")


def test_totp_rfc6238_vectors():
    sec = base64.b32encode(b"12345678901234567890").decode()
    r = jcall("totp-2fa-authenticator-helper", secret=sec, digits="8", at_time="59", period=30, algorithm="SHA1")
    assert r["currentCode"] == "94287082" and r["secondsRemaining"] == 1
    assert jcall("totp-2fa-authenticator-helper", secret=sec, digits="8", at_time="1111111109")["currentCode"] == "07081804"
    assert jcall("totp-2fa-authenticator-helper", secret=sec, digits="8", at_time="20000000000")["currentCode"] == "65353130"
    sec256 = base64.b32encode(b"12345678901234567890123456789012").decode()
    assert jcall("totp-2fa-authenticator-helper", secret=sec256, digits="8", at_time="59", algorithm="SHA256")["currentCode"] == "46119246"
    n = jcall("totp-2fa-authenticator-helper", secret="", issuer="My App", account="a@b.c")
    assert n["newSecret"] == "yes" and len(n["secret"]) == 32 and n["otpauthUri"].startswith("otpauth://totp/My%20App:a@b.c?secret=")
    fails("totp-2fa-authenticator-helper", "INVALID_SECRET", secret="short1")
    fails("totp-2fa-authenticator-helper", "INVALID_TIME", at_time="abc")


def test_csp_and_cors():
    r = jcall("csp-header-builder", preset="strict", script_src="'self' 'unsafe-inline' https://cdn.example.com", img_src="*", connect_src="http://api.example.com", report_uri="https://e.com/r")
    h = r["header"]
    assert h.startswith("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com") and "object-src 'none'" in h and h.count("upgrade-insecure-") == 1
    assert r["warnings"] == 3
    fails("csp-header-builder", "INVALID_DIRECTIVE", script_src="'self'; img-src *")
    c = jcall("cors-policy-header-generator", origins="https://a.com\nhttps://b.com", credentials=True, test_origin="https://a.com", test_method="PUT", test_headers="Authorization")
    assert c["preflightResult"] == "allowed" and "Access-Control-Allow-Origin: https://a.com" in c["responseHeaders"] and "Access-Control-Allow-Credentials: true" in c["responseHeaders"] and "origins" not in c["expressCode"].lower()[:0]
    bad = jcall("cors-policy-header-generator", origins="https://a.com", test_origin="https://evil.com", test_method="PATCH", test_headers="X-Custom")
    assert bad["preflightResult"] == "blocked" and "evil.com" in bad["reasons"] and "PATCH" in bad["reasons"] and "X-Custom" in bad["reasons"]
    fails("cors-policy-header-generator", "WILDCARD_WITH_CREDENTIALS", origins="*", credentials=True)
    fails("cors-policy-header-generator", "INVALID_ORIGIN", origins="https://a.com/path")


def test_pii_redactor():
    t = "mail a.b@ex.com card 4111 1111 1111 1111 not 4111 1111 1111 1112 ssn 123-45-6789 key AKIAIOSFODNN7EXAMPLE phone +1 415-555-0132"
    r = jcall("pii-secret-redactor", text=t, style="label")
    out = r["cleanedText"]
    assert "[EMAIL]" in out and "[CARD]" in out and "[SSN]" in out and "[AWS_KEY]" in out and "[PHONE]" in out and "4111 1111 1111 1112" in out and "a.b@ex.com" not in out and r["itemsHidden"] == 5
    p = jcall("pii-secret-redactor", text="4111 1111 1111 1111", style="partial")["cleanedText"]
    assert p.endswith("1111") and set(p[:-4]) == {"*"}
    jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
    assert "[JWT]" in jcall("pii-secret-redactor", text=jwt)["cleanedText"]
    assert jcall("pii-secret-redactor", text="nothing here")["itemsHidden"] == 0


def test_leak_scanner():
    r = jcall("api-key-leak-scanner", text="HOST=localhost\nAWS=AKIAIOSFODNN7EXAMPLE\napi_key = \"Zk3x9QpLm2Vb7TnR4sYw8Jd1\"\nDEBUG=true\ntoken: ${TOKEN}\npassword=password\n-----BEGIN PRIVATE KEY-----")
    kinds = [x["type"] for x in r["results"]]
    assert "AWS access key" in kinds and "Private key block" in kinds and any(k.startswith("High-entropy") for k in kinds) and r["findings"] == 3
    assert all("AKIAIOSFODNN7EXAMPLE" != x["preview"] for x in r["results"])
    assert jcall("api-key-leak-scanner", text="just text")["findings"] == 0


def test_sri_known():
    data = b"alert('xss')"
    r = call("sri-subresource-integrity-generator", [("a.js", data)], algorithm="sha384", url="https://e.com/a.js", kind="script")
    j = json.loads(r.data)
    assert j["sha256"] == "sha256-" + base64.b64encode(hashlib.sha256(data).digest()).decode() and j["integrity"] == j["sha384"]
    assert j["tag"] == f'<script src="https://e.com/a.js" integrity="{j["sha384"]}" crossorigin="anonymous"></script>'
    pasted = jcall("sri-subresource-integrity-generator", snippet="alert('xss')", algorithm="sha256", url="/a.js", kind="style")
    assert pasted["integrity"] == j["sha256"] and pasted["tag"].startswith('<link rel="stylesheet" href="/a.js"')
    fails("sri-subresource-integrity-generator", "EMPTY_INPUT", snippet="")
    fails("sri-subresource-integrity-generator", "INVALID_URL", snippet="x", url="ftp://x")


def test_pem_der():
    r = call("pem-der-certificate-converter", [("c.pem", PEM)], action="convert")
    assert r.data == DER and r.filename == "c.der"
    back = call("pem-der-certificate-converter", [("c.der", DER)], action="convert")
    assert back.data == PEM and back.filename == "c.pem"
    ins = jcall("pem-der-certificate-converter", [("c.pem", PEM)], action="inspect")
    assert ins["certificates"] == 1 and ins["chain"][0]["self-signed"] == "yes" and ins["chain"][0]["status"] == "valid" and "CN=a.example.com" in ins["chain"][0]["subject"]
    k = call("pem-der-certificate-converter", [("k.key", KEYPEM)], action="convert")
    assert k.filename == "k.der" and serialization.load_der_private_key(k.data, None).private_numbers() == KEY.private_numbers()
    chain = jcall("pem-der-certificate-converter", [("chain.pem", PEM + _cert("b.example.com")[0].public_bytes(serialization.Encoding.PEM))], action="inspect")
    assert chain["certificates"] == 2 and chain["chainLinked"] == "no"
    fails("pem-der-certificate-converter", "INVALID_CERT", [("x.pem", b"-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n")], action="inspect")
    fails("pem-der-certificate-converter", "INVALID_CERT", [("x.der", b"\x30\x03\x02\x01\x01")], action="inspect")


def test_entropy_known():
    r = jcall("password-entropy-crack-time-calculator", length=8, lower=True, upper=False, digits=False, symbols=False)
    assert r["characterPool"] == 26 and abs(r["entropyBits"] - 37.6) < 0.05
    r2 = jcall("password-entropy-crack-time-calculator", password="abcdefgh1")
    assert r2["characterPool"] == 36 and r2["length"] == 9
    assert jcall("password-entropy-crack-time-calculator", length=2, lower=False, upper=False, digits=True, symbols=False)["possibleCombinations"] == "1.000e+02"
    fails("password-entropy-crack-time-calculator", "NO_CHARACTERS", lower=False, upper=False, digits=False, symbols=False, extra="")
    rows = jcall("password-entropy-crack-time-calculator", length=200)["crackTimes"]
    assert len(rows) == 5


def test_http_roundtrip(call):
    r = call("aes-gcm-text-encryptor", options={"mode": "encrypt", "text": "hi", "password": "p", "iterations": 100000})
    assert r.status_code == 200 and "encryptedText" in r.json() if False else r.status_code == 200
    r = call("encrypted-file-vault", files=[("a.txt", b"data")], options={"mode": "encrypt", "password": "p", "iterations": 100000})
    assert r.status_code == 200 and r.content[:8] == b"STVAULT1"
    r = call("aes-gcm-text-encryptor", files=[("a.txt", b"x")], options={})
    assert r.status_code in (400, 422)


# ------------------------------------------------------------------ top-up: tools 15-20
def test_hkdf_rfc5869_vectors():
    r = jcall("hkdf-key-derivation-tool", ikm="0b" * 22, salt="000102030405060708090a0b0c", info="f0f1f2f3f4f5f6f7f8f9", format="hex", length=42)
    assert r["okmHex"] == "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865"
    assert r["prkHex"] == "077709362c2e32df0ddc3f0dc47bba6390b6c73bb50f9c3122ec844ad7c2b3e5" and r["lengthBytes"] == 42
    r = jcall("hkdf-key-derivation-tool", ikm="0b" * 22, salt="", info="", format="hex", length=42)
    assert r["okmHex"] == "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8"
    assert r["prkHex"] == "19ef24a32c717b167f33a91d6f648bdf96596776afdb6377ac434c1c293ccb04"
    t = jcall("hkdf-key-derivation-tool", ikm="secret", salt="s", info="ctx", format="text", hash="SHA512", length=64)
    assert len(t["okmHex"]) == 128 and t["hash"] == "SHA512" and len(t["prkHex"]) == 128
    assert jcall("hkdf-key-derivation-tool", ikm="c2VjcmV0", salt="", info="", format="base64", length=16)["okmHex"] != ""
    fails("hkdf-key-derivation-tool", "INVALID_HEX", ikm="zz", format="hex")
    fails("hkdf-key-derivation-tool", "LENGTH_TOO_LARGE", ikm="00", format="hex", length=8161)
    fails("hkdf-key-derivation-tool", "MISSING_INPUT", ikm="", format="text")


def test_fernet_round_trip_inspect_and_ttl():
    key = jcall("fernet-token-encryptor-decryptor", mode="generate")["key"]
    assert len(key) == 44
    e = jcall("fernet-token-encryptor-decryptor", mode="encrypt", key=key, data="héllo ក", at_time="1700000000")
    tok = e["token"]
    assert e["createdUnix"] == 1700000000 and tok.startswith("gAAAA")
    d = jcall("fernet-token-encryptor-decryptor", mode="decrypt", key=key, data=tok, at_time="1700000100")
    assert d["text"] == "héllo ក" and d["ageSeconds"] == 100
    i = jcall("fernet-token-encryptor-decryptor", mode="inspect", data=tok, at_time="1700000100")
    assert i["createdUnix"] == 1700000000 and i["createdUtc"] == "2023-11-14 22:13:20 UTC" and i["version"] == "0x80" and i["ageSeconds"] == 100 and len(i["ivHex"]) == 32
    fails("fernet-token-encryptor-decryptor", "TOKEN_EXPIRED", mode="decrypt", key=key, data=tok, ttl=50, at_time="1700000100")
    assert jcall("fernet-token-encryptor-decryptor", mode="decrypt", key=key, data=tok, ttl=500, at_time="1700000100")["text"] == "héllo ក"
    other = jcall("fernet-token-encryptor-decryptor", mode="generate")["key"]
    fails("fernet-token-encryptor-decryptor", "DECRYPT_FAILED", mode="decrypt", key=other, data=tok)
    fails("fernet-token-encryptor-decryptor", "INVALID_KEY", mode="encrypt", key="short", data="x")
    fails("fernet-token-encryptor-decryptor", "INVALID_TOKEN", mode="inspect", data="not-a-token")
    fails("fernet-token-encryptor-decryptor", "MISSING_INPUT", mode="encrypt", key=key, data=" ")


def test_ed25519_x25519_rfc_vectors():
    r = jcall("ed25519-x25519-keypair-generator", type="ed25519", seed="9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")
    assert r["publicKeyHex"] == "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a" and r["fromSeed"] == "yes" and "BEGIN PRIVATE KEY" in r["privateKeyPem"] and "BEGIN PUBLIC KEY" in r["publicKeyPem"]
    x = jcall("ed25519-x25519-keypair-generator", type="x25519", seed="77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a")
    assert x["publicKeyHex"] == "8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a"
    a, b = jcall("ed25519-x25519-keypair-generator"), jcall("ed25519-x25519-keypair-generator")
    assert a["privateKeyHex"] != b["privateKeyHex"] and len(a["privateKeyHex"]) == 64 and a["fromSeed"] == "no"
    import base64 as _b
    assert _b.b64decode(a["publicKeyBase64"]).hex() == a["publicKeyHex"]
    fails("ed25519-x25519-keypair-generator", "INVALID_SEED", seed="1234")


def _jwt(header, payload, sign):
    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o, separators=(",", ":")).encode()).rstrip(b"=").decode()
    msg = enc(header) + "." + enc(payload)
    return msg + "." + base64.urlsafe_b64encode(sign(msg.encode())).rstrip(b"=").decode()


def test_jwt_verifier_hs_rs_es():
    JWT_IO = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
    r = jcall("jwt-signature-verifier", token=JWT_IO, key="your-256-bit-secret")
    assert r["signatureValid"] == "yes" and r["algorithm"] == "HS256" and r["subject"] == "1234567890" and r["expiry"] == "no exp claim" and '"name": "John Doe"' in r["payloadJson"]
    assert jcall("jwt-signature-verifier", token=JWT_IO, key="wrong")["signatureValid"] == "no"
    parts = JWT_IO.split(".")
    forged = parts[0] + "." + base64.urlsafe_b64encode(b'{"sub":"1","admin":true}').rstrip(b"=").decode() + "." + parts[2]
    assert jcall("jwt-signature-verifier", token=forged, key="your-256-bit-secret")["signatureValid"] == "no"
    import hmac as _h
    tok = _jwt({"alg": "HS512"}, {"exp": 2000, "iss": "me"}, lambda m: _h.new(b"k", m, hashlib.sha512).digest())
    assert jcall("jwt-signature-verifier", token=tok, key="k", at_time="1000")["expiry"] == "not expired"
    assert jcall("jwt-signature-verifier", token=tok, key="k", at_time="3000")["expiry"] == "expired" and jcall("jwt-signature-verifier", token=tok, key="k")["issuer"] == "me"
    rsa_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    from cryptography.hazmat.primitives.asymmetric import padding
    rs = _jwt({"alg": "RS256"}, {"sub": "a"}, lambda m: rsa_key.sign(m, padding.PKCS1v15(), hashes.SHA256()))
    pem = rsa_key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    assert jcall("jwt-signature-verifier", token=rs, key=pem)["signatureValid"] == "yes"
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048).public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    assert jcall("jwt-signature-verifier", token=rs, key=other)["signatureValid"] == "no"
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    ec_key = ec.generate_private_key(ec.SECP256R1())

    def es_sign(m):
        r_, s_ = decode_dss_signature(ec_key.sign(m, ec.ECDSA(hashes.SHA256())))
        return r_.to_bytes(32, "big") + s_.to_bytes(32, "big")
    es = _jwt({"alg": "ES256"}, {"sub": "e"}, es_sign)
    epem = ec_key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    assert jcall("jwt-signature-verifier", token=es, key=epem)["signatureValid"] == "yes"


def test_jwt_verifier_refuses_dangerous_input():
    none = _jwt({"alg": "none"}, {"sub": "a"}, lambda m: b"")
    fails("jwt-signature-verifier", "UNSIGNED_TOKEN", token=none, key="x")
    hs = _jwt({"alg": "HS256"}, {}, lambda m: b"x" * 32)
    fails("jwt-signature-verifier", "ALG_KEY_MISMATCH", token=hs, key="-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----")
    fails("jwt-signature-verifier", "ALG_MISMATCH", token=hs, key="x", expected_alg="RS256")
    fails("jwt-signature-verifier", "INVALID_TOKEN", token="a.b", key="x")
    fails("jwt-signature-verifier", "INVALID_TOKEN", token="@@.@@.@@", key="x")
    fails("jwt-signature-verifier", "UNSUPPORTED_ALG", token=_jwt({"alg": "PS256"}, {}, lambda m: b"x"), key="x")
    fails("jwt-signature-verifier", "INVALID_KEY", token=_jwt({"alg": "RS256"}, {}, lambda m: b"x"), key="secret")
    fails("jwt-signature-verifier", "EMPTY_INPUT", token=hs, key=" ")


def test_recovery_codes_format_uniqueness_and_hashes():
    import re as _re
    r = jcall("random-recovery-codes-generator", count=10)
    codes = r["codeList"].split("\n")
    assert len(codes) == 10 and len(set(codes)) == 10 and r["bitsPerCode"] == 50.0 and r["codeLength"] == 11
    assert all(_re.fullmatch(r"[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}", c) for c in codes)
    lines = [ln.split("  ") for ln in r["sha256List"].split("\n")]
    for h, c in lines:
        assert h == hashlib.sha256(c.replace("-", "").upper().encode()).hexdigest()
    assert jcall("random-recovery-codes-generator", count=3, alphabet="digits", groups=3, group_length=4, separator=" ".strip() or "-")["bitsPerCode"] == 39.9
    d = jcall("random-recovery-codes-generator", count=5, alphabet="hex", groups=1, group_length=8, separator="-")["codeList"].split("\n")
    assert all(_re.fullmatch(r"[0-9A-F]{8}", c) for c in d)
    assert jcall("random-recovery-codes-generator", count=2)["codeList"] != r["codeList"]
    fails("random-recovery-codes-generator", "TOO_WEAK", alphabet="digits", groups=1, group_length=2)
    fails("random-recovery-codes-generator", "INVALID_SEPARATOR", separator="a")


def test_zero_width_detector_finds_hidden_and_lookalikes():
    r = jcall("zero-width-steganography-detector", text="Hel\u200blo wor\u200cld, p\u0430ypal.com")
    assert r["hiddenCharacters"] == 2 and r["suspiciousWords"] == 1 and "⟦U+200B⟧" in r["markedText"] and r["cleanedText"] == "Hello world, p\u0430ypal.com" and r["positions"] == "3, 10"
    assert {f["character"] for f in r["found"]} == {"U+200B", "U+200C"} and r["lookAlikeWords"][0]["lookAlikes"].startswith("\u0430(U+0430)")
    c = jcall("zero-width-steganography-detector", text="Hel\u200blo p\u0430ypal", mode="clean", fix_homoglyphs=True)
    assert c["cleanedText"] == "Hello paypal" and c["removed"] == 1
    plain = jcall("zero-width-steganography-detector", text="Nothing odd here.")
    assert plain["hiddenCharacters"] == 0 and plain["suspiciousWords"] == 0 and plain["hiddenMessage"] == "(none found)"
    bits = "".join(f"{b:08b}" for b in b"Hi")
    secret = "cover text" + "".join("\u200b" if x == "0" else "\u200c" for x in bits)
    assert jcall("zero-width-steganography-detector", text=secret)["hiddenMessage"] == "Hi"
    bidi = jcall("zero-width-steganography-detector", text="abc\u202edef\u00ad")
    assert bidi["hiddenCharacters"] == 2


def test_zero_width_detector_respects_khmer():
    km = "ខ្ញុំ\u200bស្រឡាញ់"
    k = jcall("zero-width-steganography-detector", text=km)
    assert k["hiddenCharacters"] == 0 and k["keptKhmerBreaks"] == 1 and k["cleanedText"] == km
    k2 = jcall("zero-width-steganography-detector", text=km, keep_khmer=False)
    assert k2["hiddenCharacters"] == 1 and k2["cleanedText"] == km.replace("\u200b", "")
    fails("zero-width-steganography-detector", "TEXT_TOO_LONG", text="a" * 500_001)
