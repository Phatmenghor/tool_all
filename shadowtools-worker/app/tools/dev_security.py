"""Developer Tools - group 3: hashing, security, keys and generators (10 tools). Randomness always comes from `secrets` / os.urandom."""
from __future__ import annotations

import base64
import hashlib
import hmac
import math
import re
import secrets
import time
import uuid
from datetime import datetime, timezone

from ..errors import ToolError
from ..options import Opts
from .dev_common import MAX_SMALL_CHARS, R, choice, devtool, dump_json, text_in

_HASHES = {"md5": "md5", "sha1": "sha1", "sha224": "sha224", "sha256": "sha256", "sha384": "sha384", "sha512": "sha512",
           "sha3-256": "sha3_256", "sha3-512": "sha3_512", "blake2b": "blake2b", "blake2s": "blake2s"}
_WEAK = {"md5", "sha1"}


def _enc(digest: bytes, how: str, upper: bool = False) -> str:
    s = digest.hex() if how == "hex" else base64.b64encode(digest).decode("ascii")
    return s.upper() if upper and how == "hex" else s


@devtool
def hash_generator(o: Opts) -> R:
    data = text_in(o, label="some text to hash", required=False).encode("utf-8")
    algo = choice(o, "algorithm", ("all", *_HASHES), "sha256")
    how = choice(o, "encoding", ("hex", "base64"), "hex")
    up = o.bool("uppercase", False)
    names = list(_HASHES) if algo == "all" else [algo]
    lines = [f"{n}: {_enc(hashlib.new(_HASHES[n], data).digest(), how, up)}" for n in names] if algo == "all" else [_enc(hashlib.new(_HASHES[algo], data).digest(), how, up)]
    meta = {"bytes": len(data)}
    if algo in _WEAK:
        meta["warning"] = f"{algo.upper()} is not safe for passwords or signatures; use SHA-256 or better."
    return R("\n".join(lines) + "\n", "hash.txt", meta)


@devtool
def hmac_generator(o: Opts) -> R:
    msg = text_in(o, label="a message", required=False).encode("utf-8")
    secret = (o.str("secret", None, required=True, max_len=10_000) or "").encode("utf-8")
    algo = choice(o, "algorithm", ("sha256", "sha1", "sha384", "sha512", "md5"), "sha256")
    how = choice(o, "encoding", ("hex", "base64"), "hex")
    d = hmac.new(secret, msg, algo).digest()
    return R(_enc(d, how, o.bool("uppercase", False)) + "\n", "hmac.txt", {"algorithm": f"HMAC-{algo.upper()}"})


# ----------------------------------------------------------------------------------------------------------------- UUID / ULID
def _uuid7() -> uuid.UUID:
    ms = int(time.time() * 1000) & ((1 << 48) - 1)
    rand_a, rand_b = secrets.randbits(12), secrets.randbits(62)
    v = (ms << 80) | (0x7 << 76) | (rand_a << 64) | (0b10 << 62) | rand_b
    return uuid.UUID(int=v)


_NAMESPACES = {"dns": uuid.NAMESPACE_DNS, "url": uuid.NAMESPACE_URL, "oid": uuid.NAMESPACE_OID, "x500": uuid.NAMESPACE_X500}


@devtool
def uuid_generator(o: Opts) -> R:
    ver = choice(o, "version", ("v4", "v7", "v1", "v3", "v5", "nil"), "v4")
    count = o.int("count", 1, 1, 1000) or 1
    out = []
    if ver in ("v3", "v5"):
        name = o.str("name", None, required=True, max_len=5000) or ""
        ns = _NAMESPACES[choice(o, "namespace", tuple(_NAMESPACES), "dns")]
        u = (uuid.uuid3 if ver == "v3" else uuid.uuid5)(ns, name)
        out = [u] * count
    else:
        for _ in range(count):
            if ver == "v4":
                out.append(uuid.UUID(bytes=secrets.token_bytes(16), version=4))
            elif ver == "v7":
                out.append(_uuid7())
            elif ver == "v1":
                out.append(uuid.uuid1(node=secrets.randbits(48) | (1 << 40)))  # random node: never leaks the machine's MAC address
            else:
                out.append(uuid.UUID(int=0))
    hy, up = o.bool("hyphens", True), o.bool("uppercase", False)
    lines = [(str(u) if hy else u.hex) for u in out]
    lines = [x.upper() for x in lines] if up else lines
    meta = {"count": count, "version": ver}
    if ver in ("v3", "v5"):
        meta["note"] = "v3/v5 are deterministic: the same namespace and name always give the same UUID."
    return R("\n".join(lines) + "\n", "uuids.txt", meta)


_CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def _ulid_encode(n: int, length: int) -> str:
    out = []
    for _ in range(length):
        out.append(_CROCKFORD[n & 31])
        n >>= 5
    return "".join(reversed(out))


@devtool
def ulid_generator(o: Opts) -> R:
    count = o.int("count", 1, 1, 1000) or 1
    ts = o.int("timestamp", None, 0, (1 << 48) - 1)
    ms = ts if ts is not None else int(time.time() * 1000)
    rand = secrets.randbits(80)
    out = []
    for _ in range(count):  # same millisecond -> increment the random part, so a batch is sorted
        out.append(_ulid_encode(ms, 10) + _ulid_encode(rand, 16))
        rand = (rand + 1) & ((1 << 80) - 1)
    if o.bool("lowercase", False):
        out = [u.lower() for u in out]
    return R("\n".join(out) + "\n", "ulids.txt", {"count": count, "timestampMs": ms, "utc": datetime.fromtimestamp(ms / 1000, timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3] + " UTC"})


# ----------------------------------------------------------------------------------------------------------------- passwords
_LOWER, _UPPER, _DIGITS, _SYMBOLS = "abcdefghijklmnopqrstuvwxyz", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "0123456789", "!@#$%^&*()-_=+[]{};:,.?/"
_AMBIG = set("O0oIl1|`'\"")


@devtool
def password_generator(o: Opts) -> R:
    length = o.int("length", 16, 4, 256) or 16
    count = o.int("count", 1, 1, 50) or 1
    pools = []
    for flag, chars, dflt in (("lowercase", _LOWER, True), ("uppercase", _UPPER, True), ("digits", _DIGITS, True), ("symbols", _SYMBOLS, True)):
        if o.bool(flag, dflt):
            pools.append("".join(c for c in chars if not (o.bool("excludeAmbiguous", False) and c in _AMBIG)))
    pools = [p for p in pools if p]
    if not pools:
        raise ToolError("INVALID_OPTION", "Choose at least one kind of character.")
    if length < len(pools):
        raise ToolError("INVALID_OPTION", f"The length must be at least {len(pools)} to include every chosen kind of character.")
    allchars = "".join(pools)
    out = []
    for _ in range(count):
        chars = [secrets.choice(p) for p in pools] + [secrets.choice(allchars) for _ in range(length - len(pools))]
        secrets.SystemRandom().shuffle(chars)
        out.append("".join(chars))
    entropy = round(length * math.log2(len(allchars)), 1)
    return R("\n".join(out) + "\n", "passwords.txt", {"length": length, "entropyBits": entropy, "alphabetSize": len(allchars)})


_COMMON = set("""123456 password 123456789 12345678 12345 1234567 qwerty abc123 111111 password1 123123 iloveyou admin welcome login letmein monkey dragon
master sunshine princess football baseball shadow michael superman 1234 000000 qwerty123 passw0rd trustno1 654321 123321 666666 1q2w3e4r
qazwsx zaq12wsx 1qaz2wsx password123 abc12345 asdfgh asdfghjkl zxcvbnm hello freedom whatever starwars computer 696969 batman soccer jordan
hunter2 changeme secret test1234 qwertyuiop 1234567890 987654321 121212 flower hottie lovely ninja cheese cookie pokemon google master123""".split())


def _human_time(seconds: float) -> str:
    if seconds < 1:
        return "instantly"
    for unit, size in (("year", 31_557_600), ("day", 86_400), ("hour", 3_600), ("minute", 60), ("second", 1)):
        if seconds >= size:
            n = seconds / size
            if unit == "year" and n >= 1e9:
                return "billions of years"
            if unit == "year" and n >= 1e6:
                return f"{n / 1e6:.0f} million years"
            if unit == "year" and n >= 1000:
                return f"{n:,.0f} years"
            return f"{n:.0f} {unit}{'s' if round(n) != 1 else ''}"
    return "instantly"


@devtool
def password_strength_analyzer(o: Opts) -> R:
    pw = o.str("input", None, required=True, max_len=1000) or ""
    pool = 0
    kinds = {"lowercase": bool(re.search(r"[a-z]", pw)), "uppercase": bool(re.search(r"[A-Z]", pw)), "digits": bool(re.search(r"\d", pw)),
             "symbols": bool(re.search(r"[ -/:-@\[-`{-~]", pw)), "other": bool(re.search(r"[^\x00-\x7f]", pw))}
    pool = sum({"lowercase": 26, "uppercase": 26, "digits": 10, "symbols": 33, "other": 100}[k] for k, v in kinds.items() if v) or 1
    raw_bits = len(pw) * math.log2(pool)
    issues: list[str] = []
    penalty = 0.0
    low = pw.lower()
    stripped = re.sub(r"[^a-z0-9]", "", low)
    if low in _COMMON or stripped in _COMMON:
        issues.append("This is one of the most commonly used passwords.")
        penalty = raw_bits
    elif any(c in low for c in _COMMON if len(c) >= 6):
        issues.append("It contains a very common password.")
        penalty += raw_bits * 0.3
    if len(set(pw)) <= max(2, len(pw) // 4) and len(pw) >= 4:
        issues.append("It repeats the same few characters.")
        penalty += raw_bits * 0.4
    runs = _sequence_runs(low)
    if runs:
        issues.append(f"It contains simple sequences such as '{runs}'.")
        penalty += min(raw_bits * 0.25, 4 * len(runs))
    if re.search(r"(.)\1{2,}", pw):
        issues.append("It has the same character three or more times in a row.")
        penalty += 6
    if re.search(r"(?:19|20)\d{2}\s*$", pw):
        issues.append("It ends with a year, which is easy to guess.")
        penalty += 8
    if re.search(r"qwert|asdf|zxcv|1qaz|qazwsx", low):
        issues.append("It follows a keyboard pattern.")
        penalty += 10
    if len(pw) < 12:
        issues.append("Use at least 12 characters (14+ is better).")
    entropy = max(0.0, raw_bits - penalty)
    score = 0 if entropy < 28 else 1 if entropy < 36 else 2 if entropy < 60 else 3 if entropy < 80 else 4
    if low in _COMMON or stripped in _COMMON:
        score = 0
    guesses = 2 ** max(entropy - 1, 0)
    report = {
        "score": score, "rating": ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score], "length": len(pw), "characterTypes": [k for k, v in kinds.items() if v],
        "entropyBits": round(entropy, 1), "estimatedCrackTime": {"onlineThrottled (100 guesses/s)": _human_time(guesses / 100),
                                                               "offlineFastHash (10 billion guesses/s)": _human_time(guesses / 1e10)},
        "issues": issues or ["No obvious weaknesses found."],
        "note": "Analysed locally; the password is not stored or sent anywhere. This is an estimate, not a guarantee."}
    return R(dump_json(report) + "\n", "password-analysis.json", {"score": score})


def _sequence_runs(s: str) -> str:
    for seq in ("abcdefghijklmnopqrstuvwxyz", "0123456789", "zyxwvutsrqponmlkjihgfedcba", "9876543210"):
        for i in range(len(seq) - 3):
            if seq[i:i + 4] in s:
                return seq[i:i + 4]
    return ""


@devtool
def basic_auth_header_generator(o: Opts) -> R:
    user = o.str("username", None, required=True, max_len=1000) or ""
    pw = o.str("password", "", max_len=1000) or ""
    if ":" in user:
        raise ToolError("INVALID_OPTION", "A Basic Auth username cannot contain a colon (:) - the colon separates it from the password (RFC 7617).")
    token = base64.b64encode(f"{user}:{pw}".encode("utf-8")).decode("ascii")
    fmt = choice(o, "format", ("header", "base64", "curl", "fetch"), "header")
    if fmt == "base64":
        out = token
    elif fmt == "curl":
        out = f"curl -H \"Authorization: Basic {token}\" https://example.com/api"
    elif fmt == "fetch":
        out = f"fetch(\"https://example.com/api\", {{\n  headers: {{ Authorization: \"Basic {token}\" }}\n}});"
    else:
        out = f"Authorization: Basic {token}"
    return R(out + "\n", "basic-auth.txt", {"warning": "Basic Auth is only Base64 - always send it over HTTPS."})


# ----------------------------------------------------------------------------------------------------------------- RSA / X.509 / chmod
@devtool
def rsa_keypair_generator(o: Opts) -> R:
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    bits = int(choice(o, "keySize", ("2048", "3072", "4096"), "2048"))
    fmt = choice(o, "privateFormat", ("pkcs8", "pkcs1"), "pkcs8")
    pass_ = o.str("passphrase", None, max_len=1000)
    key = rsa.generate_private_key(public_exponent=65537, key_size=bits)
    enc = serialization.BestAvailableEncryption(pass_.encode("utf-8")) if pass_ else serialization.NoEncryption()
    priv = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8 if fmt == "pkcs8" else serialization.PrivateFormat.TraditionalOpenSSL, enc).decode("ascii")
    pub = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode("ascii")
    der = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    fp = base64.b64encode(hashlib.sha256(der).digest()).decode("ascii").rstrip("=")
    text = f"# Public key (share this)\n{pub}\n# Private key (keep this secret{', encrypted with your passphrase' if pass_ else ''})\n{priv}"
    return R(text, "rsa-keypair.pem", {"bits": bits, "publicKeyFingerprint": "SHA256:" + fp, "privateKeyEncrypted": bool(pass_)})


def _name_dict(name) -> dict:
    out: dict = {}
    for a in name:
        out.setdefault(a.rfc4514_attribute_name, []).append(a.value)
    return {k: v[0] if len(v) == 1 else v for k, v in out.items()}


@devtool
def x509_certificate_decoder(o: Opts) -> R:
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import dsa, ec, ed448, ed25519, rsa
    text = text_in(o, max_len=200_000, label="a PEM certificate").strip()
    if "PRIVATE KEY" in text:
        raise ToolError("PRIVATE_KEY", "This looks like a private key. Never paste a private key into a website - paste the certificate (BEGIN CERTIFICATE) instead.")
    blocks = re.findall(r"-----BEGIN CERTIFICATE-----(.*?)-----END CERTIFICATE-----", text, re.S)
    ders: list[bytes] = []
    if blocks:
        for b in blocks[:10]:
            body = re.sub(r"\s+", "", b)
            try:
                ders.append(base64.b64decode(body, validate=True))
            except Exception:
                raise ToolError("INVALID_PEM", "The certificate body is not valid Base64.") from None
    elif "-----BEGIN" in text:
        raise ToolError("INVALID_PEM", "Expected a '-----BEGIN CERTIFICATE-----' block (and a matching END line).")
    else:
        try:
            ders.append(base64.b64decode(re.sub(r"\s+", "", text), validate=True))
        except Exception:
            raise ToolError("INVALID_PEM", "Paste a PEM certificate that starts with -----BEGIN CERTIFICATE-----.") from None
    now = datetime.now(timezone.utc)
    certs = []
    for der in ders:
        try:
            c = x509.load_der_x509_certificate(der)
        except Exception:
            raise ToolError("INVALID_PEM", "Could not read the certificate - the data is not a valid X.509 certificate.") from None
        pk = c.public_key()
        if isinstance(pk, rsa.RSAPublicKey):
            pki = {"type": "RSA", "bits": pk.key_size, "exponent": pk.public_numbers().e}
        elif isinstance(pk, ec.EllipticCurvePublicKey):
            pki = {"type": "EC", "curve": pk.curve.name, "bits": pk.key_size}
        elif isinstance(pk, ed25519.Ed25519PublicKey):
            pki = {"type": "Ed25519"}
        elif isinstance(pk, ed448.Ed448PublicKey):
            pki = {"type": "Ed448"}
        elif isinstance(pk, dsa.DSAPublicKey):
            pki = {"type": "DSA", "bits": pk.key_size}
        else:
            pki = {"type": type(pk).__name__}
        nb = getattr(c, "not_valid_before_utc", None) or c.not_valid_before.replace(tzinfo=timezone.utc)
        na = getattr(c, "not_valid_after_utc", None) or c.not_valid_after.replace(tzinfo=timezone.utc)
        ext: dict = {}
        for e in c.extensions:
            n = e.oid._name or e.oid.dotted_string
            v = e.value
            try:
                if isinstance(v, x509.SubjectAlternativeName):
                    ext[n] = {"dns": v.get_values_for_type(x509.DNSName), "ip": [str(i) for i in v.get_values_for_type(x509.IPAddress)],
                              "email": v.get_values_for_type(x509.RFC822Name)}
                elif isinstance(v, x509.BasicConstraints):
                    ext[n] = {"ca": v.ca, "pathLength": v.path_length}
                elif isinstance(v, x509.KeyUsage):
                    ext[n] = [k for k in ("digital_signature", "content_commitment", "key_encipherment", "data_encipherment", "key_agreement", "key_cert_sign", "crl_sign") if getattr(v, k)]
                elif isinstance(v, x509.ExtendedKeyUsage):
                    ext[n] = [u._name or u.dotted_string for u in v]
                elif isinstance(v, (x509.SubjectKeyIdentifier,)):
                    ext[n] = v.digest.hex(":")
                elif isinstance(v, x509.AuthorityKeyIdentifier):
                    ext[n] = (v.key_identifier or b"").hex(":")
                else:
                    ext[n] = "present" + (" (critical)" if e.critical else "")
            except Exception:
                ext[n] = "present"
        certs.append({
            "subject": c.subject.rfc4514_string(), "subjectFields": _name_dict(c.subject), "issuer": c.issuer.rfc4514_string(), "issuerFields": _name_dict(c.issuer),
            "selfSigned": c.subject == c.issuer, "version": c.version.name, "serialNumber": format(c.serial_number, "x"),
            "notBefore": nb.strftime("%Y-%m-%d %H:%M:%S UTC"), "notAfter": na.strftime("%Y-%m-%d %H:%M:%S UTC"), "expired": now > na, "notYetValid": now < nb,
            "daysRemaining": (na - now).days, "signatureAlgorithm": c.signature_algorithm_oid._name or c.signature_algorithm_oid.dotted_string,
            "publicKey": pki, "extensions": ext,
            "fingerprints": {"sha256": c.fingerprint(hashes.SHA256()).hex(":"), "sha1": c.fingerprint(hashes.SHA1()).hex(":")}})
    out = certs[0] if len(certs) == 1 else {"certificateCount": len(certs), "certificates": certs}
    return R(dump_json(out) + "\n", "certificate.json", {"certificates": len(certs)})


_PERM_NAMES = ("read", "write", "execute")


def _from_symbolic(s: str) -> int:
    if len(s) == 10:
        s = s[1:]
    if not re.fullmatch(r"[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]", s):
        raise ValueError
    mode = 0
    for i, ch in enumerate(s):
        if ch in "rwxsStT":
            mode |= 1 << (8 - i) if ch in "rwxst" else 0
    if s[2] in "sS":
        mode |= 0o4000
    if s[5] in "sS":
        mode |= 0o2000
    if s[8] in "tT":
        mode |= 0o1000
    return mode


def _apply_clause(mode: int, clause: str) -> int:
    m = re.fullmatch(r"([ugoa]*)([=+-])([rwxXst]*)", clause)
    if not m:
        raise ValueError
    who, op, perms = m.groups()
    who = who or "a"
    whos = "ugo" if "a" in who else who
    bits = 0
    shifts = {"u": 6, "g": 3, "o": 0}
    for w in whos:
        v = (4 if "r" in perms else 0) | (2 if "w" in perms else 0) | (1 if "x" in perms or "X" in perms else 0)
        bits |= v << shifts[w]
    if "s" in perms:
        bits |= (0o4000 if "u" in whos else 0) | (0o2000 if "g" in whos else 0)
    if "t" in perms:
        bits |= 0o1000
    clear = 0
    for w in whos:
        clear |= 7 << shifts[w]
    if op == "=":
        return (mode & ~clear) | bits
    return mode | bits if op == "+" else mode & ~bits


def _sym(mode: int) -> str:
    out = []
    for i, shift in enumerate((6, 3, 0)):
        v = (mode >> shift) & 7
        r, w, x = "r" if v & 4 else "-", "w" if v & 2 else "-", "x" if v & 1 else "-"
        special = (mode & 0o4000, mode & 0o2000, mode & 0o1000)[i]
        if special:
            x = ("s" if v & 1 else "S") if i < 2 else ("t" if v & 1 else "T")
        out.append(r + w + x)
    return "".join(out)


@devtool
def chmod_calculator(o: Opts) -> R:
    text = text_in(o, max_len=500, label="a permission such as 755 or rwxr-xr-x").strip()
    try:
        if re.fullmatch(r"[0-7]{3,4}", text):
            mode = int(text, 8)
        elif re.fullmatch(r"[-dlbcps]?[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]", text):
            mode = _from_symbolic(text)
        else:
            mode = 0
            for clause in text.replace(" ", "").split(","):
                mode = _apply_clause(mode, clause)
    except ValueError:
        raise ToolError("INVALID_MODE", "Enter an octal mode like 755 or 4755, a symbolic mode like rwxr-xr-x, or clauses like u=rwx,g=rx,o=rx.") from None
    parts = {}
    sentences = []
    for label, shift in (("owner", 6), ("group", 3), ("others", 0)):
        v = (mode >> shift) & 7
        parts[label] = {n: bool(v & b) for n, b in zip(_PERM_NAMES, (4, 2, 1))}
        can = [n for n, b in zip(_PERM_NAMES, (4, 2, 1)) if v & b]
        sentences.append(f"{label.capitalize()} can {', '.join(can) if can else 'do nothing'}")
    octal = f"{mode & 0o7777:04o}"
    short = octal[1:] if octal[0] == "0" else octal
    report = {"octal": octal, "octalShort": short, "symbolic": _sym(mode), "lsStyle": "-" + _sym(mode), "permissions": parts,
              "special": {"setuid": bool(mode & 0o4000), "setgid": bool(mode & 0o2000), "sticky": bool(mode & 0o1000)},
              "summary": sentences, "commands": {"numeric": f"chmod {short} file", "symbolic": f"chmod u={_sym(mode)[0:3].replace('-', '')},g={_sym(mode)[3:6].replace('-', '')},o={_sym(mode)[6:9].replace('-', '')} file"}}
    warns = []
    if mode & 0o002:
        warns.append("Everyone can write to this - rarely a good idea.")
    if mode & 0o4000:
        warns.append("Set-UID runs the file as its owner; use with great care.")
    if warns:
        report["warnings"] = warns
    return R(dump_json(report) + "\n", "chmod.json", {"octal": octal, "symbolic": _sym(mode)})
