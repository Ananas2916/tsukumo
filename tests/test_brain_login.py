"""The Brain card's "Log in": Codex downloaded only from GitHub, only its .exe unpacked."""

from __future__ import annotations

import io
import zipfile

import pytest

from backend import brain_login
from backend.security import local_only


def _zip(**files: bytes) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as zipped:
        for name, data in files.items():
            zipped.writestr(name, data)
    return buffer.getvalue()


def test_the_windows_build_is_picked_from_github_only():
    good = "https://github.com/openai/codex/releases/download/rust-v1/" + brain_login.ASSET
    release = {"assets": [{"name": "codex-aarch64-pc-windows-msvc.exe.zip", "browser_download_url": "https://github.com/x"}, {"name": brain_login.ASSET, "browser_download_url": good}]}
    assert brain_login.asset_url(release) == good
    with pytest.raises(RuntimeError):
        brain_login.asset_url({"assets": [{"name": brain_login.ASSET, "browser_download_url": "https://evil.example/codex.zip"}]})
    with pytest.raises(RuntimeError):
        brain_login.asset_url({"assets": []})


def test_only_the_one_exe_is_unpacked(tmp_path):
    exe = brain_login.unpack(_zip(**{"codex-x86_64-pc-windows-msvc.exe": b"MZ"}), tmp_path)
    assert exe.name == "codex.exe" and exe.read_bytes() == b"MZ"
    with pytest.raises(RuntimeError):
        brain_login.unpack(_zip(**{"../evil.exe": b"x"}), tmp_path / "b")
    with pytest.raises(RuntimeError):
        brain_login.unpack(_zip(**{"a.exe": b"x", "b.exe": b"y"}), tmp_path / "c")


def test_logging_in_is_from_this_pc_only():
    assert local_only("POST", "/api/setup/codex")
