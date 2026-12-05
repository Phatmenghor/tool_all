"""QR & Barcode Tools - 1D barcode generators (6): barcode-generator, ean13-barcode-generator, upca-barcode-generator, code128-barcode-generator,
isbn-barcode-generator, bulk-barcode-generator.

EAN-13, UPC-A and ISBN accept the digits without the check digit (it is added and reported) or the full code (the check digit is verified).
A wrong length, a letter in a numeric code or a bad check digit is a clear 422 error (INVALID_BARCODE / INVALID_CHECKSUM)."""
from __future__ import annotations

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import file_tabular as ft
from . import qr_common as q


def _no_files(files) -> None:
    if files:
        raise ToolError("WRONG_FILE_COUNT", "This tool does not take files.")


def _one(files, options, limits, kind: str):
    _no_files(files)
    o = Opts(options)
    code = q.build_code(kind, o.str("value", "", required=False) or "")
    return q.barcode_file(code, o, limits)


def barcode_generator(files, extra, options, limits):
    _no_files(files)
    o = Opts(options)
    kind = o.str("type", "code128", choices=q.KINDS) or "code128"
    code = q.build_code(kind, o.str("value", "") or "")
    return q.barcode_file(code, o, limits)


def ean13_barcode_generator(files, extra, options, limits):
    return _one(files, options, limits, "ean13")


def upca_barcode_generator(files, extra, options, limits):
    return _one(files, options, limits, "upca")


def code128_barcode_generator(files, extra, options, limits):
    return _one(files, options, limits, "code128")


def isbn_barcode_generator(files, extra, options, limits):
    _no_files(files)
    o = Opts(options)
    raw = (o.str("value", "") or "").replace("-", "").replace(" ", "")
    kind = "isbn10" if len(raw) in (9, 10) else "isbn13"
    code = q.build_code(kind, raw)
    return q.barcode_file(code, o, limits, name=f"isbn-{fc.ascii_stem(code.text, 'isbn')}")


def bulk_barcode_generator(files, extra, options, limits):
    _no_files(files)
    o = Opts(options)
    kind = o.str("type", "code128", choices=q.KINDS) or "code128"
    fmt = o.str("format", "png", choices=("png", "svg")) or "png"
    items = q.lines_in(o, "values", label="barcode value", max_line=120)
    prefix = fc.ascii_stem(o.str("prefix", "barcode", max_len=40) or "barcode", "barcode")
    members, used, rows = [], set(), [["number", "file", "value", "barcode"]]
    for i, raw in enumerate(items, 1):
        try:
            code = q.build_code(kind, raw)
            res = q.barcode_file(code, o, limits, fmt=fmt, name="x")
        except ToolError as e:
            raise ToolError(e.code, f"Line {i} ({raw[:30]}): {e.message}", e.status) from None
        name = fc.unique_name(f"{prefix}-{i:03d}-{fc.ascii_stem(code.text[:30], 'code')}.{fmt}", used)
        members.append(fc.Member(name, res.data))
        rows.append([str(i), name, raw, code.text])
    members.append(fc.Member("list.csv", ft.to_csv_text(rows, ",", protect=True).encode("utf-8-sig")))
    return fc.result(fc.build_zip(members), "barcodes.zip", "application/zip", {"files": len(items), "type": kind, "format": fmt}, limits)
