import io
import stat
import zipfile

import pytest

from app.errors import ToolError
from app.tools import file_common as fc
from app.validation import Limits

LIMITS = Limits(max_file_bytes=1000, max_pages=10, max_output_bytes=500)


def zip_bytes(entries: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in entries.items():
            z.writestr(name, data)
    return buf.getvalue()


@pytest.mark.parametrize("raw, expected", [
    ("../../etc/passwd", "etc/passwd"),
    ("C:\\Windows\\x.exe", "Windows/x.exe"),
    ("  .hidden..", "hidden"),
    ("Résumé final.pptx", "Resume_final.pptx"),
    ("", "file"),
    ("////", "file"),
])
def test_ascii_name_never_escapes_or_goes_empty(raw, expected):
    name = fc.ascii_name(raw)
    assert "/" not in name and "\\" not in name and ".." not in name and name
    if raw in ("", "////"):
        assert name == expected


def test_ascii_stem_drops_extension_and_directories():
    assert fc.ascii_stem("../slide deck.pptx", "document") == "slide_deck"
    assert fc.ascii_stem(None, "document") == "document"


@pytest.mark.parametrize("raw", ["../x", "a/../../x", "/abs", "C:/x", "a\x00b", "", "./", "a/" * 40 + "b"])
def test_clean_member_path_rejects_unsafe(raw):
    with pytest.raises(ToolError) as e:
        fc.clean_member_path(raw)
    assert e.value.code == "UNSAFE_ARCHIVE" and e.value.status == 422


def test_clean_member_path_normalises_safe_names():
    assert fc.clean_member_path("a//b/./c.txt") == "a/b/c.txt"
    assert fc.clean_member_path("a\\b.txt") == "a/b.txt"


def test_unique_name_is_case_insensitive():
    used: set[str] = set()
    assert [fc.unique_name(n, used) for n in ("a.png", "A.PNG", "a.png")] == ["a.png", "A (2).PNG", "a (3).png"]


def test_need_inputs_checks_count_type_empty_and_size():
    ok = [("a.pptx", b"x" * 10)]
    assert fc.need_inputs(ok, 1, 1, [".pptx"], LIMITS) == ok
    cases = [
        ([], "WRONG_FILE_COUNT", 400),
        ([("a.txt", b"x")], "UNSUPPORTED_TYPE", 415),
        ([("a.pptx", b"")], "EMPTY_FILE", 400),
        ([("a.pptx", b"x" * 1001)], "FILE_TOO_LARGE", 413),
    ]
    for files, code, status in cases:
        with pytest.raises(ToolError) as e:
            fc.need_inputs(files, 1, 1, [".pptx"], LIMITS)
        assert (e.value.code, e.value.status) == (code, status)


def test_result_enforces_output_limit():
    assert fc.result(b"x" * 500, "a.zip", "application/zip", None, LIMITS).meta == {}
    with pytest.raises(ToolError) as e:
        fc.result(b"x" * 501, "a.zip", "application/zip", None, LIMITS)
    assert e.value.code == "RESULT_TOO_LARGE"


def test_open_zip_rejects_non_zip_and_damaged():
    with pytest.raises(ToolError) as e:
        fc.open_zip(b"hello")
    assert e.value.code == "NOT_ZIP"
    with pytest.raises(ToolError) as e:
        fc.open_zip(b"PK\x03\x04garbage")
    assert e.value.code == "ARCHIVE_INVALID"


def test_zip_bomb_and_entry_count_checks():
    bomb = zip_bytes({"big.bin": b"\0" * (20 * 1024 * 1024)})
    with fc.open_zip(bomb) as zf, pytest.raises(ToolError) as e:
        fc.check_zip_headers(zf, len(bomb))
    assert e.value.code == "UNSAFE_ARCHIVE"
    many = zip_bytes({f"f{i}.txt": b"x" for i in range(fc.MAX_ENTRIES + 1)})
    with fc.open_zip(many) as zf, pytest.raises(ToolError) as e:
        fc.check_zip_headers(zf, len(many))
    assert e.value.code == "ARCHIVE_TOO_LARGE"
    small = zip_bytes({"a.txt": b"hello"})
    with fc.open_zip(small) as zf:
        assert len(fc.check_zip_headers(zf, len(small))) == 1


def test_zip_entry_problem_flags_symlinks_devices_and_encryption():
    link = zipfile.ZipInfo("link")
    link.create_system = 3
    link.external_attr = (stat.S_IFLNK | 0o777) << 16
    assert "symbolic link" in fc.zip_entry_problem(link)
    dev = zipfile.ZipInfo("dev")
    dev.create_system = 3
    dev.external_attr = (stat.S_IFCHR | 0o666) << 16
    assert "special file" in fc.zip_entry_problem(dev)
    enc = zipfile.ZipInfo("enc")
    enc.flag_bits = 0x1
    assert "password" in fc.zip_entry_problem(enc)
    assert fc.zip_entry_problem(zipfile.ZipInfo("ok.txt")) is None
    assert fc.zip_entry_problem(zipfile.ZipInfo("../x")) is not None


def test_build_zip_is_deterministic_and_safe():
    members = [fc.Member("slide-001.png", b"a"), fc.Member("slide-002.png", b"b")]
    first, second = fc.build_zip(members), fc.build_zip(members)
    assert first == second
    with zipfile.ZipFile(io.BytesIO(first)) as z:
        assert z.namelist() == ["slide-001.png", "slide-002.png"]
        assert z.testzip() is None
    with pytest.raises(ToolError):
        fc.build_zip([fc.Member("../evil.png", b"x")])
