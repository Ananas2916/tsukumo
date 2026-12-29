"""What Windows' accessibility tree says is in a window: names and rectangles.

Most programs (browsers, Office, Settings, Explorer, Electron apps) describe
their buttons, menus and fields to screen readers through UI Automation:
when the brain names a button by its text, the spot is exact and no image
has to leave the PC. Programs that draw everything themselves (Deeds,
games, canvases) expose nothing, and the eye takes over (``eye.py``).

PowerShell reads the tree: .NET's UIAutomationClient ships with Windows,
so there's nothing to install.
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
import subprocess
import sys
import threading
import unicodedata
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)

#: A browser page can hold thousands of elements: past these, the eye does the rest.
MAX_ELEMENTS = 600
TIMEOUT = 6.0
#: Taller than this it's a pane or a page, not the button under the cursor (physical pixels).
NAMED_MAX_HEIGHT = 200

# Before anything else, in both scripts: physical pixels (otherwise Windows mixes
# two scales in the same window), and the providers that describe the classic
# controls (Win32, WinForms): without them a text box or a list is a nameless pane.
_SETUP = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type 'using System.Runtime.InteropServices; public class TsukumoDpi { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }'
[void][TsukumoDpi]::SetProcessDPIAware()
$providers = [System.Reflection.Assembly]::LoadWithPartialName('UIAutomationClientsideProviders')
# Twice on purpose: in PowerShell .NET's first attempt always fails (it looks for the program's own assembly).
foreach ($attempt in 1, 2) {
  try { [System.Windows.Automation.ClientSettings]::RegisterClientSideProviderAssembly($providers.GetName()); break } catch {}
}
"""

# Only what's on screen and has a name (or is a field: many have none). The window's own rectangle comes back
# too: PowerShell may not be DPI-aware, and comparing it with the real one
# (in physical pixels, from Electron) converts every rectangle.
_SCRIPT = _SETUP + r"""
$A = [System.Windows.Automation.AutomationElement]
$root = $A::FromHandle([IntPtr]::new(__HWND__))
$r = $root.Current.BoundingRectangle
$visible = New-Object System.Windows.Automation.PropertyCondition($A::IsOffscreenProperty, $false)
$unnamed = New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, '')
$named = New-Object System.Windows.Automation.NotCondition($unnamed)
$edit = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
$combo = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::ComboBox)
$cond = New-Object System.Windows.Automation.AndCondition($visible, (New-Object System.Windows.Automation.OrCondition($named, $edit, $combo)))
$out = New-Object System.Collections.Generic.List[object]
foreach ($e in $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)) {
  if ($out.Count -ge __MAX__) { break }
  try {
    $c = $e.Current; $b = $c.BoundingRectangle
    if ($b.IsEmpty -or $b.Width -lt 2 -or $b.Height -lt 2) { continue }
    $n = [string]$c.Name; if ($n.Length -gt 120) { $n = $n.Substring(0, 120) }
    $out.Add(@{ n = $n; t = $c.ControlType.ProgrammaticName.Replace('ControlType.', ''); x = [int]$b.X; y = [int]$b.Y; w = [int]$b.Width; h = [int]$b.Height })
  } catch {}
}
$win = $null
if (-not $r.IsEmpty) { $win = @{ x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height } }
@{ window = $win; items = $out.ToArray() } | ConvertTo-Json -Depth 4 -Compress
"""


@dataclass(frozen=True)
class Element:
    name: str
    #: UI Automation's control type: Button, Edit, MenuItem, TabItem, Hyperlink...
    kind: str
    #: Physical screen pixels.
    x: int
    y: int
    width: int
    height: int

    def rect(self) -> dict[str, int]:
        return {"x": self.x, "y": self.y, "width": self.width, "height": self.height}


def _run(hwnd: int) -> str:
    script = _SCRIPT.replace("__HWND__", str(int(hwnd))).replace("__MAX__", str(MAX_ELEMENTS))
    encoded = base64.b64encode(script.encode("utf-16-le")).decode("ascii")
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
        capture_output=True,
        timeout=TIMEOUT,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.decode("utf-8", "replace").strip().splitlines()[-1:] or "PowerShell failed")
    return result.stdout.decode("utf-8", "replace")


def parse(raw: str, window: dict[str, Any]) -> list[Element]:
    """PowerShell's JSON -> elements in physical pixels, using the real ``window`` rectangle."""
    try:
        data = json.loads(raw.lstrip("﻿") or "{}")
    except json.JSONDecodeError:
        return []
    if not isinstance(data, dict):
        return []
    seen = data.get("window") or {}
    items = data.get("items") or []
    if isinstance(items, dict):  # ConvertTo-Json writes a lone element without the list
        items = [items]
    try:
        sx = window["width"] / seen["w"] if seen.get("w") else 1.0
        sy = window["height"] / seen["h"] if seen.get("h") else 1.0
        ox, oy = window["x"] - seen.get("x", window["x"]) * sx, window["y"] - seen.get("y", window["y"]) * sy
    except (KeyError, TypeError, ZeroDivisionError):
        sx = sy = 1.0
        ox = oy = 0.0
    found: list[Element] = []
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("n"), str):
            continue
        try:
            found.append(
                Element(
                    name=item["n"].strip(),
                    kind=str(item.get("t") or ""),
                    x=round(item["x"] * sx + ox),
                    y=round(item["y"] * sy + oy),
                    width=max(1, round(item["w"] * sx)),
                    height=max(1, round(item["h"] * sy)),
                )
            )
        except (KeyError, TypeError, ValueError):
            continue
    return found


# What's under a point: asked before every click of hers, so the process stays
# up (starting PowerShell takes a second, the question a few milliseconds). An
# icon or a label inside a button often has no name: the parents are asked too.
_POINT_SCRIPT = _SETUP + r"""
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $name = ''
  try {
    $x, $y = $line.Split(' ')
    $e = [System.Windows.Automation.AutomationElement]::FromPoint((New-Object System.Windows.Point([double]$x, [double]$y)))
    for ($up = 0; $up -lt 4 -and $null -ne $e; $up++) {
      $c = $e.Current
      if ($c.BoundingRectangle.Height -gt __HEIGHT__) { break }
      if ($c.Name) { $name = $c.Name; break }
      $e = $walker.GetParent($e)
    }
  } catch {}
  if ($name.Length -gt 120) { $name = $name.Substring(0, 120) }
  [Console]::Out.WriteLine((@{ n = $name } | ConvertTo-Json -Compress))
}
"""
POINT_TIMEOUT = 3.0


class PointReader:
    """The name of whatever is under a point (physical pixels); open only while someone has the wheel."""

    def __init__(self) -> None:
        self._process: subprocess.Popen[bytes] | None = None
        self._lock = threading.Lock()

    def open(self) -> None:
        if sys.platform != "win32" or (self._process is not None and self._process.poll() is None):
            return
        script = _POINT_SCRIPT.replace("__HEIGHT__", str(NAMED_MAX_HEIGHT))
        encoded = base64.b64encode(script.encode("utf-16-le")).decode("ascii")
        try:
            self._process = subprocess.Popen(
                ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except OSError as exc:
            logger.debug("Point reader: %s", exc)

    def close(self) -> None:
        process, self._process = self._process, None
        if process is not None and process.poll() is None:
            process.kill()

    async def name(self, x: int, y: int) -> str | None:
        """"" if the program doesn't say; None if it didn't answer in time."""
        try:
            return await asyncio.wait_for(asyncio.to_thread(self._ask, x, y), POINT_TIMEOUT)
        except (asyncio.TimeoutError, OSError, ValueError) as exc:
            logger.debug("Point reader: %s", exc)
            # A late answer would be taken for the next question's: start over.
            self.close()
            return None

    def _ask(self, x: int, y: int) -> str:
        with self._lock:
            self.open()
            process = self._process
            if process is None or process.stdin is None or process.stdout is None:
                return ""
            process.stdin.write(f"{int(x)} {int(y)}\n".encode("ascii"))
            process.stdin.flush()
            line = process.stdout.readline().decode("utf-8", "replace").lstrip("\ufeff")
            return str(json.loads(line).get("n") or "").strip() if line.strip() else ""


async def elements(hwnd: int | None, window: dict[str, Any] | None) -> list[Element]:
    """The named, visible elements of a window; empty where Windows can't say (or off Windows)."""
    if not hwnd or not window or sys.platform != "win32":
        return []
    try:
        raw = await asyncio.to_thread(_run, hwnd)
    except (OSError, subprocess.SubprocessError, RuntimeError) as exc:
        logger.info("Accessibility tree unavailable: %s", exc)
        return []
    return parse(raw, window)


# ---------------------------------------------------------------------------
# Matching what the brain described
# ---------------------------------------------------------------------------
# Only double quotes and guillemets: in Italian a single one is an apostrophe ("l'AND").
_QUOTED = re.compile(r"[\"“”«»]([^\"“”«»]{1,80})[\"“”«»]")
#: Words in the description that say which kind of control it is.
_KIND_WORDS = {
    "Button": ("button", "pulsante", "bottone", "tasto", "icona", "icon"),
    "Edit": ("field", "campo", "casella", "box", "input", "search bar", "barra di ricerca"),
    "MenuItem": ("menu", "voce"),
    "TabItem": ("tab", "scheda"),
    "Hyperlink": ("link", "collegamento"),
    "CheckBox": ("checkbox", "check box", "spunta"),
    "ComboBox": ("dropdown", "drop-down", "a tendina"),
    "ListItem": ("item", "elemento"),
}


def _norm(text: str) -> str:
    """Comparable text: no case, no accelerators (&File), no ellipses or edge punctuation."""
    text = unicodedata.normalize("NFKC", text or "").replace("&", "").replace("…", "").replace("...", "")
    return " ".join(text.casefold().split()).strip(" .:;,-")


#: `the box to the left of "Filter"`: the quoted name is only a landmark, not the thing meant.
_LANDMARK = re.compile(
    r"\b(?:left|right|next|above|below|under|beneath|beside|near|before|after|between|"
    r"sinistra|destra|accanto|sopra|sotto|vicino|fianco|prima|dopo)\b[^\"“”«»]{0,25}$",
    re.IGNORECASE,
)


def match(description: str, found: list[Element]) -> Element | None:
    """The element the description names by its text, in quotes; None if unsure.

    Only exact names or names starting with the quoted text count: anything
    vaguer goes to the eye, which sees the screenshot.
    """
    description = description or ""
    quoted = [_norm(found.group(1)) for found in _QUOTED.finditer(description) if not _LANDMARK.search(description[: found.start()])]
    quoted = [text for text in quoted if text]
    if not quoted or not found:
        return None
    lowered = description.lower()
    kinds = {kind for kind, words in _KIND_WORDS.items() if any(word in lowered for word in words)}
    best: Element | None = None
    best_key: tuple[float, float] | None = None
    for element in found:
        name = _norm(element.name)
        if not name:
            continue
        score = 0.0
        for text in quoted:
            if name == text:
                score = max(score, 3.0)
            elif len(text) >= 3 and name.startswith(text):
                score = max(score, 2.0)
        if score < 2.0:
            continue
        if element.kind in kinds:
            score += 0.5
        # On a tie the smaller one: the button, not the toolbar that bears its name.
        key = (score, -element.width * element.height)
        if best_key is None or key > best_key:
            best, best_key = element, key
    return best
