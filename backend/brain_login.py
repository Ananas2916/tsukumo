"""Log in to the free agent brains from Marin's Brain card.

Codex: if it isn't on the PC, its official Windows build is downloaded from
OpenAI's own GitHub releases into ``~/.codex/bin`` (where ``find_codex``
looks), then ``codex login`` opens in its own window: the browser shows
ChatGPT's sign-in and the user's own (free) account does the rest.

Antigravity comes only with Google's app, so the card just opens its download
page; once installed and signed in, ``find_antigravity`` sees it by itself.

Both endpoints are local only (``/api/setup/`` in security.LOCAL_ONLY).
"""

from __future__ import annotations

import io
import logging
import os
import subprocess
import zipfile
from pathlib import Path

import httpx

from .llm.cli_agents import find_codex

logger = logging.getLogger(__name__)

RELEASES = "https://api.github.com/repos/openai/codex/releases/latest"
ASSET = "codex-x86_64-pc-windows-msvc.exe.zip"
#: Downloads only from GitHub itself, nowhere a redirect might point to.
ALLOWED_HOSTS = ("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")


def codex_home_bin() -> Path:
    return Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex") / "bin"


def asset_url(release: dict) -> str:
    """The Windows x64 build's download link from a release, checked to be on GitHub."""
    for asset in release.get("assets") or []:
        if asset.get("name") == ASSET:
            url = str(asset.get("browser_download_url") or "")
            if httpx.URL(url).host == "github.com" and url.startswith("https://"):
                return url
    raise RuntimeError("Codex's Windows build isn't in the latest release")


def unpack(data: bytes, target: Path) -> Path:
    """The one .exe inside the zip, written as ``codex.exe``; nothing else is extracted."""
    with zipfile.ZipFile(io.BytesIO(data)) as zipped:
        names = [name for name in zipped.namelist() if name.lower().endswith(".exe") and "/" not in name and "\\" not in name]
        if len(names) != 1:
            raise RuntimeError("Unexpected contents in Codex's download")
        target.mkdir(parents=True, exist_ok=True)
        exe = target / "codex.exe"
        part = exe.with_suffix(".part")
        part.write_bytes(zipped.read(names[0]))
        part.replace(exe)
        return exe


async def install_codex() -> str:
    found = find_codex()
    if found:
        return found
    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as http:
        release = (await http.get(RELEASES, headers={"Accept": "application/vnd.github+json"})).raise_for_status().json()
        response = (await http.get(asset_url(release))).raise_for_status()
        if response.url.host not in ALLOWED_HOSTS:
            raise RuntimeError(f"Codex's download came from {response.url.host}")
    import asyncio

    exe = await asyncio.to_thread(unpack, response.content, codex_home_bin())
    logger.info("Codex downloaded into %s", exe)
    return str(exe)


def open_codex_login(exe: str) -> None:
    """``codex login`` in a window of its own: it opens the browser and waits there."""
    flags = getattr(subprocess, "CREATE_NEW_CONSOLE", 0)
    subprocess.Popen([exe, "login"], creationflags=flags, close_fds=True)
