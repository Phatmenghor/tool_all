#!/usr/bin/env python3
"""
pdf_recover.py — OFFLINE password recovery for a PDF **you own**.

This is a LOCAL developer/admin utility. It is deliberately NOT part of the
website: it is not in the tool catalog, not exposed by the worker's HTTP API,
and nothing in the app imports it. Keep it that way. Running a password-guessing
service for the public would be password cracking on other people's files —
illegal in many places and a fast way to get the whole site taken down.

Use it only to recover a password you set and forgot, on a file you own.

It tries passwords you describe (a digit range, a wordlist, or a small charset)
and stops the instant one opens the file. It never uploads anything.

Honest expectations — it only finds weak / half-remembered passwords:
    4–6 digit PIN ............... seconds–minutes
    8 digit number .............. minutes–hours
    word in your wordlist ....... instant (if it's in the list)
    10+ random mixed chars ...... effectively never (that's the point of AES)

Examples (run inside the worker container, which already has pikepdf):

    docker compose exec -T worker python /repo/scripts/pdf/pdf_recover.py \
        /repo/testing/pdfs/unlock-pdf-password-88889999.pdf --digits 8

    docker compose exec -T worker python /repo/scripts/pdf/pdf_recover.py \
        /repo/my-file.pdf --min-digits 4 --max-digits 6

    docker compose exec -T worker python /repo/scripts/pdf/pdf_recover.py \
        /repo/my-file.pdf --wordlist /repo/my-guesses.txt

    # last resort, all 1–4 char lowercase+digits (shows the time blow-up):
    docker compose exec -T worker python /repo/scripts/pdf/pdf_recover.py \
        /repo/my-file.pdf --charset lower+digits --max-length 4

(`docker compose` mounts the repo at /repo for the worker; adjust the path if
yours differs. Or run with any local Python that has `pikepdf` installed.)
"""
from __future__ import annotations

import argparse
import itertools
import string
import sys
import time
from typing import Iterable, Iterator

try:
    import pikepdf  # fast: qpdf C++ under the hood
except ImportError:  # pragma: no cover - environment guard
    sys.exit("pikepdf is required. Run this inside the worker container, or `pip install pikepdf`.")


CHARSETS = {
    "digits": string.digits,
    "lower": string.ascii_lowercase,
    "upper": string.ascii_uppercase,
    "alpha": string.ascii_letters,
    "lower+digits": string.ascii_lowercase + string.digits,
    "alnum": string.ascii_letters + string.digits,
    "alnum+symbols": string.ascii_letters + string.digits + "!@#$%^&*()-_=+.,?",
}


def is_encrypted(path: str) -> bool:
    try:
        with pikepdf.open(path):
            return False  # opened with no password → not password-protected
    except pikepdf.PasswordError:
        return True


def opens_with(path: str, password: str) -> bool:
    try:
        with pikepdf.open(path, password=password):
            return True
    except pikepdf.PasswordError:
        return False


def digit_candidates(min_d: int, max_d: int) -> Iterator[str]:
    for width in range(min_d, max_d + 1):
        for n in range(10**width):
            yield str(n).zfill(width)


def charset_candidates(charset: str, min_len: int, max_len: int) -> Iterator[str]:
    for length in range(min_len, max_len + 1):
        for combo in itertools.product(charset, repeat=length):
            yield "".join(combo)


def wordlist_candidates(path: str) -> Iterator[str]:
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            pw = line.rstrip("\n").rstrip("\r")
            if pw:
                yield pw


def count_hint(min_d: int, max_d: int) -> int:
    return sum(10**w for w in range(min_d, max_d + 1))


def run(path: str, candidates: Iterable[str], total: int | None) -> str | None:
    start = time.time()
    tried = 0
    for pw in candidates:
        if opens_with(path, pw):
            elapsed = time.time() - start
            print(f"\n✔ FOUND after {tried + 1:,} tries in {elapsed:.1f}s")
            print(f"  Password: {pw}")
            return pw
        tried += 1
        if tried % 2000 == 0:
            elapsed = time.time() - start
            rate = tried / elapsed if elapsed else 0
            msg = f"  …tried {tried:,}"
            if total:
                eta = (total - tried) / rate if rate else 0
                msg += f" / {total:,}  ({rate:,.0f}/s, ETA {eta/60:.1f} min)"
            else:
                msg += f"  ({rate:,.0f}/s)"
            print(msg, end="\r", flush=True)
    print(f"\n✘ Not found after {tried:,} tries.")
    return None


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Offline password recovery for a PDF you own (local use only, not a web feature).",
        epilog="You must own the file or have permission to unlock it.",
    )
    p.add_argument("pdf", help="Path to the locked PDF you own.")
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("--digits", type=int, metavar="N", help="Try all N-digit numbers (e.g. 8 → 00000000–99999999).")
    g.add_argument("--wordlist", metavar="FILE", help="Try each line of this file as a password.")
    g.add_argument("--charset", choices=sorted(CHARSETS), help="Brute force over a character set (use with --max-length).")
    p.add_argument("--min-digits", type=int, help="Low end of a digit-length range (use with --max-digits).")
    p.add_argument("--max-digits", type=int, help="High end of a digit-length range.")
    p.add_argument("--min-length", type=int, default=1, help="Min length for --charset (default 1).")
    p.add_argument("--max-length", type=int, help="Max length for --charset (required with --charset).")
    p.add_argument("--i-own-this-file", action="store_true",
                   help="Confirm you own the file / may unlock it. Required for brute-force modes.")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if not is_encrypted(args.pdf):
        print("This PDF already opens without a password — nothing to recover.")
        return 0

    # Decide the candidate stream
    if args.wordlist:
        candidates: Iterable[str] = wordlist_candidates(args.wordlist)
        total = None
        mode = f"wordlist {args.wordlist!r}"
    elif args.charset:
        if args.max_length is None:
            print("--charset needs --max-length."); return 2
        if not args.i_own_this_file:
            print("Brute-force needs --i-own-this-file to confirm the file is yours."); return 2
        cs = CHARSETS[args.charset]
        candidates = charset_candidates(cs, args.min_length, args.max_length)
        total = sum(len(cs) ** n for n in range(args.min_length, args.max_length + 1))
        mode = f"charset {args.charset!r} length {args.min_length}–{args.max_length}"
    else:  # digits
        if args.min_digits or args.max_digits:
            lo = args.min_digits or args.digits
            hi = args.max_digits or args.digits
        else:
            lo = hi = args.digits
        if not args.i_own_this_file:
            print("Digit brute-force needs --i-own-this-file to confirm the file is yours."); return 2
        candidates = digit_candidates(lo, hi)
        total = count_hint(lo, hi)
        mode = f"digits length {lo}–{hi}"

    print(f"File: {args.pdf}")
    print(f"Mode: {mode}" + (f"  (~{total:,} candidates)" if total else ""))
    if total and total > 5_000_000:
        print("⚠ That's a very large search — it may take a long time or never finish.")
    print("Working… (Ctrl+C to stop)\n")

    try:
        found = run(args.pdf, candidates, total)
    except KeyboardInterrupt:
        print("\nStopped."); return 130

    if found is None:
        print("\nThe password was not in the range you tried. If it was a strong,")
        print("random password, it cannot realistically be recovered.")
        return 1
    print("\nNow unlock it for real with the Unlock PDF tool (or qpdf) using that password.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
