"""Validate Office containers and convert them with a private LibreOffice profile."""
from __future__ import annotations
import io
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from ..errors import ToolError
from ..validation import Limits
from . import file_common as fc
from .office import soffice_path
ODT_MIME = "application/vnd.oasis.opendocument.text"
SOFFICE_TIMEOUT_S = 90
MAX_SOFFICE_OUT = 200 * 1024 * 1024
OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet"
ODP_MIME = "application/vnd.oasis.opendocument.presentation"
ODF_MIME = {"odt": ODT_MIME, "ods": ODS_MIME, "odp": ODP_MIME}
KIND_PART = {"docx": "word/document.xml", "xlsx": "xl/workbook.xml", "pptx": "ppt/presentation.xml", "odt": "content.xml", "ods": "content.xml", "odp": "content.xml"}
KIND_LABEL = {"docx": "Word document (.docx)", "xlsx": "Excel workbook (.xlsx)", "pptx": "PowerPoint presentation (.pptx)", "odt": "OpenDocument text (.odt)",
              "ods": "OpenDocument spreadsheet (.ods)", "odp": "OpenDocument presentation (.odp)"}
_DOCTYPE = re.compile(rb"<!\s*(DOCTYPE|ENTITY)", re.I)
_XMLISH = (".xml", ".rels")
def open_office_zip(data: bytes, kind: str) -> zipfile.ZipFile:
    """Validate an Office container and return the opened ZipFile (caller closes it). Raises ToolError for anything unsafe."""
    label = KIND_LABEL[kind]
    if data[:8] == OLE_MAGIC:
        raise ToolError("LEGACY_OR_ENCRYPTED", f"This is an old Office file or a password-protected one, not a plain {label}. Open it in Office, remove the password and save it as a new file first.", 415)
    if not fc.is_zip(data):
        raise ToolError("NOT_OFFICE_FILE", f"This file is not a valid {label}. It may be damaged or have the wrong extension.", 415)
    zf = fc.open_zip(data)
    try:
        infos = fc.check_zip_headers(zf, len(data))
        names = set()
        for info in infos:
            problem = fc.zip_entry_problem(info)
            if problem:
                raise ToolError("UNSAFE_ARCHIVE", problem, 422)
            names.add(info.filename)
        if KIND_PART[kind] not in names:
            raise ToolError("NOT_OFFICE_FILE", f"This ZIP is not a {label}.", 415)
        if kind in ODF_MIME:
            if "mimetype" not in names or zf.read("mimetype")[:100].strip() != ODF_MIME[kind].encode():
                raise ToolError("NOT_OFFICE_FILE", f"This ZIP is not a {label}.", 415)
        if any(n.lower().endswith("vbaproject.bin") for n in names):
            raise ToolError("MACROS_NOT_SUPPORTED", "Documents with macros are not accepted. Save a copy without macros and try again.", 422)
        for info in infos:
            if info.filename.lower().endswith(_XMLISH) and info.file_size:
                with zf.open(info) as fp:
                    head = fp.read(4096)
                if _DOCTYPE.search(head):
                    raise ToolError("UNSAFE_DOCUMENT", "This file contains an XML entity or DOCTYPE declaration, which real Office files never do. It was refused for your safety.", 422)
        return zf
    except BaseException:
        zf.close()
        raise


def check_office(data: bytes, kind: str) -> None:
    open_office_zip(data, kind).close()


def stem_of(name: str, default: str = "document") -> str:
    return fc.ascii_stem(name, default)


def run_soffice(data: bytes, in_ext: str, target: str, *, convert_filter: str | None = None, limits: Limits | None = None) -> bytes:
    """Convert one document with headless LibreOffice in a private profile. `target` is the output extension (docx, odt, pdf ...)."""
    exe = soffice_path()
    if not exe:
        raise ToolError("CONVERTER_UNAVAILABLE", "This conversion is temporarily unavailable on this server.", 503)
    with tempfile.TemporaryDirectory(prefix="st_office_") as tmp:
        src = os.path.join(tmp, f"input{in_ext}")
        with open(src, "wb") as fh:
            fh.write(data)
        out_dir = os.path.join(tmp, "out")
        os.mkdir(out_dir)
        profile = os.path.join(tmp, "profile")  # dedicated, throw-away user profile: nothing is shared between jobs or users
        spec = f"{target}:{convert_filter}" if convert_filter else target
        cmd = [exe, f"-env:UserInstallation=file://{profile}", "--headless", "--norestore", "--nolockcheck", "--nodefault", "--nologo", "--convert-to", spec, "--outdir", out_dir, src]
        try:
            subprocess.run(cmd, cwd=tmp, timeout=SOFFICE_TIMEOUT_S, check=True, capture_output=True, env={"HOME": tmp, "PATH": os.environ.get("PATH", ""), "LANG": "C.UTF-8"})
        except subprocess.TimeoutExpired:
            raise ToolError("TIMEOUT", "The conversion took too long and was stopped.", 504) from None
        except (subprocess.CalledProcessError, OSError):
            raise ToolError("CONVERSION_FAILED", "The document could not be converted. It may be damaged or password protected.", 422) from None
        out = os.path.join(out_dir, f"input.{target}")
        if not os.path.isfile(out):
            raise ToolError("CONVERSION_FAILED", "The document could not be converted.", 422)
        if os.path.getsize(out) > MAX_SOFFICE_OUT:
            raise ToolError("RESULT_TOO_LARGE", "The converted document is larger than allowed.", 413)
        with open(out, "rb") as fh:
            result = fh.read()
        shutil.rmtree(profile, ignore_errors=True)
    if not result:
        raise ToolError("CONVERSION_FAILED", "The document could not be converted.", 422)
    return result


_FETCH_SCHEME = re.compile(r"^\s*(https?:|ftp:|file:|//|\\\\)", re.I)
def strip_external_refs(data: bytes, kind: str) -> bytes:
    """Before LibreOffice opens a document: drop references that would make it read something outside the file (linked pictures, linked
    objects, external workbooks, templates on a network share). Hyperlinks are kept: they are never fetched during a conversion."""
    from lxml import etree
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False)
    zf = open_office_zip(data, kind)
    out = io.BytesIO()
    changed = 0
    try:
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                blob = zf.read(info.filename)
                lower = info.filename.lower()
                try:
                    if kind in ODF_MIME and lower in ("content.xml", "styles.xml"):
                        root = etree.fromstring(blob, parser)
                        xl = "{http://www.w3.org/1999/xlink}href"
                        for el in root.iter():
                            href = el.get(xl)
                            if href and _FETCH_SCHEME.match(href) and not str(el.tag).endswith("}a"):
                                el.set(xl, "")
                                changed += 1
                        blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8")
                    elif kind not in ODF_MIME and lower.endswith(".rels"):
                        root = etree.fromstring(blob, parser)
                        for rel in list(root):
                            if rel.get("TargetMode") == "External" and not str(rel.get("Type", "")).endswith("/hyperlink"):
                                root.remove(rel)
                                changed += 1
                        blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
                except etree.XMLSyntaxError:
                    raise ToolError("UNSAFE_DOCUMENT", "A part of this document is not valid XML, so it was not converted.", 422) from None
                zi = zipfile.ZipInfo(info.filename, (1980, 1, 1, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_STORED if info.filename == "mimetype" else zipfile.ZIP_DEFLATED
                dst.writestr(zi, blob)
    finally:
        zf.close()
    return out.getvalue()
