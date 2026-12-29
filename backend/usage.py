"""How much you've used the agents: Claude Code, Codex, Antigravity.

For whoever works with agents the real question is "how much do I have left
before the limit?". Here we read only what the agents already write on the
PC: no network, no credentials.

* **Codex** writes the plan's limits in the session logs
  (``~/.codex/sessions/**/rollout-*.jsonl``, ``token_count`` events with
  ``rate_limits``): percentage used, the window's length, when it resets.
* **Claude Code** passes the plan's limits only to the status line command
  (``statusLine`` in ``~/.claude/settings.json``). The
  ``scripts/tsukumo_statusline.py`` script, connected from the panel, saves
  them in ``state/claude_limits.json``. Today's tokens are counted from the
  transcripts (``~/.claude/projects/**/*.jsonl``).
  From VS Code the status line doesn't exist, but Claude Code keeps the last
  limits it asked for in ``~/.claude.json`` (``cachedUsageUtilization``: only
  that entry is used). The newer of the two readings wins.
* Those readings can be hours old. What you used since is **estimated**
  (``project_limits``): the tokens in the transcripts up to the reading say
  how many make one percent, the ones after it are added on top.
* **Antigravity** doesn't save its usage on the PC: we only know when you
  used it.

Logs can weigh hundreds of MB: for every file we remember how far the
reading got, and the next round reads only the new lines. The functions here
block (they read files): the server calls them in a thread.
"""

from __future__ import annotations

import json
import logging
import math
import os
import re
import threading
import time
from bisect import bisect_left
from collections.abc import Callable, Iterable
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

#: The file Claude Code's status line writes (see tsukumo_statusline.py).
CLAUDE_LIMITS_FILE = "claude_limits.json"

#: Claude Code's limit windows, as the status line calls them.
CLAUDE_WINDOWS = {"five_hour": 300, "seven_day": 10080, "seven_day_opus": 10080, "seven_day_sonnet": 10080}

#: How far back the tokens are kept for the estimate: the weekly window, and a day of margin.
METER_DAYS = 8
#: Below this a reading is too small (and too rounded) to say how much one percent is.
MIN_CALIBRATION = 2.0
#: An estimate never says "used up": only Claude Code can (the auto brain rests on 100%).
MAX_ESTIMATE = 99.0

#: How long a reading stays good before reading the files again.
CACHE_SECONDS = 15.0

#: How many Codex logs to look at, from the most recent, to find the limits.
CODEX_FILES_FOR_LIMITS = 6
#: Of every log only the tail is looked at: the limits are in the last event.
TAIL_BYTES = 256 * 1024

_TIMESTAMP = re.compile(rb'"timestamp"\s*:\s*"([^"]+)"')


# ---------------------------------------------------------------------------
# Today's tokens, from the JSONL logs
# ---------------------------------------------------------------------------
UsageOf = Callable[[dict[str, Any], Path], "tuple[str | None, int] | None"]


class DailyTally:
    """Today's tokens of a group of JSONL logs, reading only the new lines at every round.

    ``usage_of(line, file)`` returns ``(key, tokens)`` or None; the key avoids
    counting the same reply twice (Claude Code writes a line for every block of
    a message, each with the same count). ``marker`` is a piece of text the
    useful lines must contain: the others aren't even decoded.
    """

    def __init__(self, files: Callable[[], Iterable[Path]], usage_of: UsageOf, marker: bytes) -> None:
        self._files = files
        self._usage_of = usage_of
        self._marker = marker
        self._day: date | None = None
        self._offsets: dict[Path, int] = {}
        self._seen: set[str] = set()
        self.tokens = 0
        self.messages = 0
        #: When a log was last written (epoch), even days ago.
        self.last_at: float | None = None

    def refresh(self, now: datetime) -> None:
        day = now.date()
        if day != self._day:
            self._day = day
            self._offsets.clear()
            self._seen.clear()
            self.tokens = 0
            self.messages = 0
        midnight = datetime.combine(day, datetime.min.time()).astimezone()
        since = midnight.timestamp()
        # The logs write the time in UTC ("2026-09-30T17:43:18.274Z"): a string comparison.
        cutoff = midnight.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S").encode()
        for path in self._files():
            try:
                stat = path.stat()
            except OSError:
                continue
            self.last_at = max(self.last_at or 0.0, stat.st_mtime)
            if stat.st_mtime < since:
                continue
            offset = self._offsets.get(path, 0)
            if stat.st_size < offset:  # rewritten from scratch
                offset = 0
            if stat.st_size == offset:
                continue
            self._offsets[path] = self._read(path, offset, cutoff)

    def _read(self, path: Path, offset: int, cutoff: bytes) -> int:
        try:
            with path.open("rb") as handle:
                handle.seek(offset)
                for raw in handle:
                    if not raw.endswith(b"\n"):
                        break  # a line halfway: it's read again in full at the next round
                    offset += len(raw)
                    if self._marker not in raw:
                        continue
                    stamp = _TIMESTAMP.search(raw)
                    if stamp is None or stamp.group(1) < cutoff:
                        continue
                    self._count(raw, path, cutoff)
        except OSError as exc:
            logger.debug("Log %s unreadable: %s", path, exc)
        return offset

    def _count(self, raw: bytes, path: Path, cutoff: bytes) -> None:
        try:
            entry = json.loads(raw)
        except ValueError:
            return
        if not isinstance(entry, dict) or str(entry.get("timestamp") or "").encode() < cutoff:
            return
        found = self._usage_of(entry, path)
        if not found:
            return
        key, tokens = found
        if key is not None:
            if key in self._seen:
                return
            self._seen.add(key)
        self.tokens += tokens
        self.messages += 1


def _int(value: Any) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def claude_usage_of(entry: dict[str, Any], path: Path) -> tuple[str | None, int] | None:
    """A Claude reply: new tokens (input, cache written, output; not the cache reads)."""
    if entry.get("type") != "assistant":
        return None
    message = entry.get("message")
    if not isinstance(message, dict):
        return None
    usage = message.get("usage")
    if not isinstance(usage, dict):
        return None
    tokens = sum(_int(usage.get(name)) for name in ("input_tokens", "cache_creation_input_tokens", "output_tokens"))
    if tokens <= 0:
        return None
    message_id = message.get("id")
    key = f"{message_id}:{entry.get('requestId')}" if message_id else None
    return key, tokens


def codex_usage_of(entry: dict[str, Any], path: Path) -> tuple[str | None, int] | None:
    """A call to Codex's model: non-cached input plus output."""
    payload = entry.get("payload")
    if not isinstance(payload, dict) or payload.get("type") != "token_count":
        return None
    info = payload.get("info")
    if not isinstance(info, dict):
        return None
    last = info.get("last_token_usage")
    if not isinstance(last, dict):
        return None
    tokens = _int(last.get("input_tokens")) - _int(last.get("cached_input_tokens")) + _int(last.get("output_tokens"))
    if tokens <= 0:
        return None
    # The same count repeated (Codex sometimes sends two identical events): the total doesn't grow.
    total = (info.get("total_token_usage") or {}).get("total_tokens")
    return (f"{path.name}:{total}" if total is not None else None), tokens


# ---------------------------------------------------------------------------
# The plan's limits
# ---------------------------------------------------------------------------
def _limit(limit_id: str, used: Any, resets_at: Any, window_minutes: int | None, now: float) -> dict[str, Any] | None:
    try:
        percent = float(used)
    except (TypeError, ValueError):
        return None
    try:
        reset = float(resets_at) if resets_at is not None else None
    except (TypeError, ValueError):
        reset = None
    if reset is not None and reset <= now:
        # The window has already reset: the reading is old, but the count isn't.
        percent, reset = 0.0, None
    return {
        "id": limit_id,
        "used": max(0.0, min(100.0, round(percent, 1))),
        "resetsAt": reset,
        "windowMinutes": window_minutes,
    }


def claude_limits(path: Path, now: float) -> tuple[list[dict[str, Any]], float | None, str | None]:
    """The limits saved by the status line: (limits, when, model)."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return [], None, None
    if not isinstance(data, dict):
        return [], None, None
    windows = data.get("rate_limits")
    limits: list[dict[str, Any]] = []
    if isinstance(windows, dict):
        for name, window in windows.items():
            if not isinstance(window, dict):
                continue
            item = _limit(name, window.get("used_percentage"), window.get("resets_at"), CLAUDE_WINDOWS.get(name), now)
            if item:
                limits.append(item)
    limits.sort(key=lambda item: item["windowMinutes"] or 0)
    at = data.get("at")
    return limits, float(at) if isinstance(at, (int, float)) else None, data.get("model")


def claude_cached_limits(path: Path) -> tuple[list[dict[str, Any]], float | None]:
    """The limits Claude Code last asked for, from its own ``~/.claude.json``: (limits, when)."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        cached = data["cachedUsageUtilization"]
        at = float(cached["fetchedAtMs"]) / 1000
        windows = cached["utilization"]
    except (OSError, ValueError, KeyError, TypeError):
        return [], None
    limits = []
    for name, minutes in CLAUDE_WINDOWS.items():
        window = windows.get(name) if isinstance(windows, dict) else None
        if not isinstance(window, dict):
            continue
        used = window.get("utilization_precise")
        item = _limit(name, window.get("utilization") if used is None else used, _iso_epoch(window.get("resets_at")), minutes, 0.0)
        if item:
            limits.append(item)
    return limits, at


class TokenMeter:
    """Claude's last days, reply by reply, in input-token equivalents: what a limit's percentage is made of.

    A cached token weighs a tenth, a written one 1.25 or 2 (five minutes or an
    hour), an output one 5: the proportions of the API's prices. Only the new
    lines are read at every round.
    """

    def __init__(self, files: Callable[[], Iterable[Path]]) -> None:
        self._files = files
        self._offsets: dict[Path, int] = {}
        #: message id -> (when, weight): a reply is written on several lines, the last one counts.
        self._replies: dict[str, tuple[float, float]] = {}
        self._times: list[float] = []
        self._sums: list[float] = [0.0]

    def refresh(self, now: float) -> None:
        since = now - METER_DAYS * 86400
        changed = False
        for path in self._files():
            try:
                stat = path.stat()
                offset = self._offsets.get(path, 0)
                if stat.st_mtime < since or stat.st_size == offset:
                    continue
                with path.open("rb") as handle:
                    handle.seek(offset if offset < stat.st_size else 0)
                    offset = handle.tell()
                    for raw in handle:
                        if not raw.endswith(b"\n"):
                            break
                        offset += len(raw)
                        if b'"usage"' in raw and b'"assistant"' in raw:
                            changed = self._add(raw, since) or changed
                self._offsets[path] = offset
            except OSError as exc:
                logger.debug("Log %s unreadable: %s", path, exc)
        if changed:
            self._replies = {key: reply for key, reply in self._replies.items() if reply[0] >= since}
            ordered = sorted(self._replies.values())
            self._times = [when for when, _ in ordered]
            self._sums = [0.0]
            for _, weight in ordered:
                self._sums.append(self._sums[-1] + weight)

    def _add(self, raw: bytes, since: float) -> bool:
        try:
            entry = json.loads(raw)
        except ValueError:
            return False
        message = entry.get("message") if isinstance(entry, dict) and entry.get("type") == "assistant" else None
        usage = message.get("usage") if isinstance(message, dict) else None
        when = _iso_epoch(entry.get("timestamp")) if isinstance(usage, dict) else None
        if when is None or when < since or not message.get("id"):
            return False
        written = _int(usage.get("cache_creation_input_tokens"))
        detail = usage.get("cache_creation")
        hour = min(written, _int(detail.get("ephemeral_1h_input_tokens"))) if isinstance(detail, dict) else 0
        weight = (
            _int(usage.get("input_tokens"))
            + 1.25 * (written - hour)
            + 2 * hour
            + 0.1 * _int(usage.get("cache_read_input_tokens"))
            + 5 * _int(usage.get("output_tokens"))
        )
        self._replies[str(message["id"])] = (when, weight)
        return True

    def between(self, start: float, end: float) -> float:
        return self._sums[bisect_left(self._times, end)] - self._sums[bisect_left(self._times, start)]

    def first_after(self, start: float) -> float | None:
        index = bisect_left(self._times, start)
        return self._times[index] if index < len(self._times) else None


def project_limits(limits: list[dict[str, Any]], at: float, now: float, meter: TokenMeter) -> list[dict[str, Any]]:
    """The limits read at ``at``, brought to now with the tokens used since (``estimated`` marks them)."""
    result = []
    for item in limits:
        reset, minutes = item["resetsAt"], item["windowMinutes"]
        if reset is None or not minutes:
            result.append(item)
            continue
        length = minutes * 60
        weight = meter.between(reset - length, at)
        per_percent = weight / item["used"] if item["used"] >= MIN_CALIBRATION else 0.0
        if per_percent <= 0:
            result.extend(_refresh([item], now))
            continue
        base, start = item["used"], at
        if reset <= now:
            # A new window: the weekly ones follow one another, the 5-hour one opens at the first message.
            base, start = 0.0, reset
            if length >= 86400:
                start = reset + (now - reset) // length * length
            else:
                first = meter.first_after(reset)
                while first is not None and first + length <= now:
                    first = meter.first_after(first + length)
                if first is None or first > now:
                    result.extend(_refresh([item], now))
                    continue
                start = first
            reset = start + length
        added = meter.between(start, now) / per_percent
        if base == item["used"] and added < 0.05:
            result.append(item)
            continue
        used = max(base, min(MAX_ESTIMATE, base + added))
        result.append({**item, "used": round(used, 1), "resetsAt": reset, "estimated": True})
    return result


def _iso_epoch(text: Any) -> float | None:
    if not isinstance(text, str):
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def codex_rate_limits(entry: dict[str, Any], now: float) -> tuple[list[dict[str, Any]], str | None] | None:
    """From a Codex ``token_count`` event: (limits, plan), or None if it doesn't carry them."""
    payload = entry.get("payload")
    if not isinstance(payload, dict) or payload.get("type") != "token_count":
        return None
    limits = payload.get("rate_limits")
    if not isinstance(limits, dict):
        return None
    at = _iso_epoch(entry.get("timestamp")) or now
    result: list[dict[str, Any]] = []
    for name in ("primary", "secondary"):
        window = limits.get(name)
        if not isinstance(window, dict):
            continue
        resets = window.get("resets_at")
        # Old versions of Codex said "in how many seconds", not "when".
        if resets is None and window.get("resets_in_seconds") is not None:
            resets = at + _int(window.get("resets_in_seconds"))
        minutes = window.get("window_minutes")
        item = _limit(name, window.get("used_percent"), resets, _int(minutes) or None, now)
        if item:
            result.append(item)
    if not result:
        return None
    result.sort(key=lambda item: item["windowMinutes"] or 0)
    plan = limits.get("plan_type")
    return result, plan if isinstance(plan, str) else None


def _tail_lines(path: Path, size: int = TAIL_BYTES) -> list[bytes]:
    try:
        with path.open("rb") as handle:
            handle.seek(0, os.SEEK_END)
            end = handle.tell()
            handle.seek(max(0, end - size))
            data = handle.read()
    except OSError:
        return []
    lines = data.split(b"\n")
    return lines[1:] if end > size else lines  # the first line is halfway


# ---------------------------------------------------------------------------
# The agents
# ---------------------------------------------------------------------------
def _jsonl_under(root: Path, pattern: str) -> Callable[[], list[Path]]:
    def files() -> list[Path]:
        if not root.is_dir():
            return []
        return [path for path in root.rglob(pattern) if path.is_file()]

    return files


class UsageService:
    """Reads the three agents' usage; ``snapshot()`` blocks and keeps a short cache."""

    def __init__(
        self,
        state_dir: Path,
        *,
        home: Path | None = None,
        codex_home: Path | None = None,
        clock: Callable[[], float] = time.time,
        linked: Callable[[], bool] | None = None,
    ) -> None:
        home = home or Path.home()
        self.state_dir = state_dir
        self.claude_root = home / ".claude" / "projects"
        self.claude_state = home / ".claude.json"
        codex = codex_home or Path(os.environ.get("CODEX_HOME") or home / ".codex")
        self.codex_root = codex / "sessions"
        self.antigravity_root = home / ".gemini" / "antigravity"
        self.clock = clock
        #: Is Claude Code's status line connected (see notify.py)?
        self.linked = linked or (lambda: False)
        self._claude = DailyTally(_jsonl_under(self.claude_root, "*.jsonl"), claude_usage_of, b'"usage"')
        self._meter = TokenMeter(_jsonl_under(self.claude_root, "*.jsonl"))
        self._codex = DailyTally(_jsonl_under(self.codex_root, "rollout-*.jsonl"), codex_usage_of, b'"token_count"')
        #: ((file, mtime), ((limits, plan), when)): the last log read isn't read again.
        self._codex_limits: tuple[tuple[str, float], tuple[tuple[list[dict[str, Any]], str | None], float]] | None = None
        self._lock = threading.Lock()
        self._cached: dict[str, Any] | None = None
        self._cached_at = 0.0

    @property
    def latest(self) -> dict[str, Any] | None:
        """The last reading, without touching the files."""
        return self._cached

    def snapshot(self, force: bool = False) -> dict[str, Any]:
        with self._lock:
            now = self.clock()
            if not force and self._cached is not None and now - self._cached_at < CACHE_SECONDS:
                return self._cached
            moment = datetime.fromtimestamp(now)
            agents = [self._claude_code(moment, now), self._codex_usage(moment, now), self._antigravity()]
            self._cached = {"at": now, "agents": [agent for agent in agents if agent["installed"]]}
            self._cached_at = now
            return self._cached

    # ------------------------------------------------------------------
    def _claude_code(self, moment: datetime, now: float) -> dict[str, Any]:
        installed = self.claude_root.parent.is_dir()
        # Read as they were written (now=0: nothing has reset yet), then brought to now.
        limits, at, _model = claude_limits(self.state_dir / CLAUDE_LIMITS_FILE, 0.0)
        cached, cached_at = claude_cached_limits(self.claude_state)
        if cached and (not limits or (cached_at or 0) > (at or 0)):
            limits, at = cached, cached_at
        if limits and at:
            self._meter.refresh(now)
            limits = project_limits(limits, at, now, self._meter)
        else:
            limits = _refresh(limits, now)
        linked = self.linked()
        if installed:
            self._claude.refresh(moment)
        note = None
        if not limits:
            # Neither the status line (it exists only in the terminal) nor Claude Code's own cache.
            note = (
                "For the plan's limits connect the status line (below): Claude Code sends them in the terminal, with Pro or Max."
                if not linked
                else "Connected: the limits arrive when you use Claude Code in the terminal, with a Pro or Max plan (not from the VS Code extension)."
            )
        return {
            "id": "claude_code",
            "label": "Claude Code",
            "installed": installed,
            "limits": limits,
            "limitsAt": at,
            "plan": None,
            "today": {"tokens": self._claude.tokens, "messages": self._claude.messages} if installed else None,
            "lastUsed": self._claude.last_at,
            "link": "claude_usage",
            "linked": linked,
            "note": note,
        }

    def _codex_usage(self, moment: datetime, now: float) -> dict[str, Any]:
        installed = self.codex_root.parent.is_dir()
        limits: list[dict[str, Any]] = []
        plan = None
        at = None
        if installed:
            self._codex.refresh(moment)
            found = self._codex_latest_limits(now)
            if found:
                (limits, plan), at = found
        return {
            "id": "codex",
            "label": "Codex",
            "installed": installed,
            "limits": limits,
            "limitsAt": at,
            "plan": plan,
            "today": {"tokens": self._codex.tokens, "messages": self._codex.messages} if installed else None,
            "lastUsed": self._codex.last_at,
            "note": None if limits else "Codex writes the limits after a session's first reply.",
        }

    def _codex_latest_limits(self, now: float) -> tuple[tuple[list[dict[str, Any]], str | None], float] | None:
        files = []
        for path in _jsonl_under(self.codex_root, "rollout-*.jsonl")():
            try:
                files.append((path.stat().st_mtime, path))
            except OSError:
                continue
        files.sort(reverse=True)
        for mtime, path in files[:CODEX_FILES_FOR_LIMITS]:
            key = (str(path), mtime)
            if self._codex_limits and self._codex_limits[0] == key:
                (limits, plan), at = self._codex_limits[1]
                # Recomputed on the current time: a window may have reset in the meantime.
                return (_refresh(limits, now), plan), at
            for raw in reversed(_tail_lines(path)):
                if b'"rate_limits"' not in raw:
                    continue
                try:
                    entry = json.loads(raw)
                except ValueError:
                    continue
                found = codex_rate_limits(entry, now) if isinstance(entry, dict) else None
                if found:
                    at = _iso_epoch(entry.get("timestamp")) or mtime
                    self._codex_limits = (key, (found, at))
                    return found, at
        return None

    def _antigravity(self) -> dict[str, Any]:
        root = self.antigravity_root
        installed = root.is_dir()
        last = None
        if installed:
            for candidate in (root / "cli.log", root / "log", root / "conversations"):
                try:
                    last = max(last or 0.0, candidate.stat().st_mtime)
                except OSError:
                    continue
        return {
            "id": "antigravity",
            "label": "Antigravity",
            "installed": installed,
            "limits": [],
            "limitsAt": None,
            "plan": None,
            "today": None,
            "lastUsed": last,
            "note": "Antigravity doesn't write its usage on the PC: you see the models' quotas in its app.",
        }


def _refresh(limits: list[dict[str, Any]], now: float) -> list[dict[str, Any]]:
    result = []
    for item in limits:
        if item["resetsAt"] is not None and item["resetsAt"] <= now:
            item = {**item, "used": 0.0, "resetsAt": None}
        result.append(item)
    return result


def tightest(snapshot: dict[str, Any] | None, prefer: str | None = None) -> dict[str, Any] | None:
    """The limit closest to running out, for the HUD's ring: ``{agent, label, limit}``.

    With ``prefer`` (the active brain, if it's one of these agents) its own wins.
    """
    best = None
    for agent in (snapshot or {}).get("agents", []):
        for limit in agent.get("limits", []):
            score = limit["used"] + (1000 if agent["id"] == prefer else 0)
            if best is None or score > best[0]:
                best = (score, {"agent": agent["id"], "label": agent["label"], "limit": limit})
    return best[1] if best else None


# ---------------------------------------------------------------------------
# In words
# ---------------------------------------------------------------------------
WINDOW_WORDS = {
    "it": {300: "delle cinque ore", 10080: "settimanale", 43200: "mensile"},
    "en": {300: "5-hour", 10080: "weekly", 43200: "monthly"},
}


def full_until(snapshot: dict[str, Any] | None, agent_id: str, now: float | None = None) -> float | None:
    """When the agent's fullest limit resets, if one is used up (100%) right now; else None."""
    now = time.time() if now is None else now
    for agent in (snapshot or {}).get("agents") or []:
        if agent.get("id") != agent_id:
            continue
        ends = [
            float(limit["resetsAt"])
            for limit in agent.get("limits") or []
            if float(limit.get("used") or 0) >= 100 and limit.get("resetsAt") and float(limit["resetsAt"]) > now
        ]
        return max(ends) if ends else None
    return None


def window_words(minutes: int | None, lang: str) -> str:
    table = WINDOW_WORDS["it" if lang == "it" else "en"]
    if minutes in table:
        return table[minutes]
    if not minutes:
        return "del piano" if lang == "it" else "plan"
    if minutes < 1440:
        hours = round(minutes / 60)
        return f"delle {hours} ore" if lang == "it" else f"{hours}-hour"
    days = round(minutes / 1440)
    return f"di {days} giorni" if lang == "it" else f"{days}-day"


def when_words(resets_at: float | None, now: float, lang: str) -> str:
    """ "at 6:40 pm", "tomorrow at 9:10", "in 5 days" (and their Italian)."""
    if resets_at is None:
        return "presto" if lang == "it" else "soon"
    moment = datetime.fromtimestamp(resets_at)
    today = datetime.fromtimestamp(now).date()
    if lang == "it":
        clock = f"{moment.hour}:{moment.minute:02d}"
        if moment.date() == today:
            return f"alle {clock}"
        if moment.date() == today + timedelta(days=1):
            return f"domani alle {clock}"
        return f"tra {math.ceil((resets_at - now) / 86400)} giorni"
    clock = moment.strftime("%I:%M %p").lstrip("0").lower()
    if moment.date() == today:
        return f"at {clock}"
    if moment.date() == today + timedelta(days=1):
        return f"tomorrow at {clock}"
    return f"in {math.ceil((resets_at - now) / 86400)} days"


def tokens_words(tokens: int, lang: str) -> str:
    if lang == "it":
        if tokens < 1000:
            return f"{tokens} token"
        if tokens < 1_000_000:
            return f"{round(tokens / 1000)} mila token"
        millions = f"{tokens / 1_000_000:.1f}".replace(".", ",").replace(",0", "")
        return f"{millions} milioni di token" if millions != "1" else "un milione di token"
    if tokens < 1000:
        return f"{tokens} tokens"
    if tokens < 1_000_000:
        return f"{round(tokens / 1000)} thousand tokens"
    return f"{tokens / 1_000_000:.1f} million tokens".replace(".0 ", " ")


_ASK = re.compile(
    r"(quant[oaie]\s+(?:mi\s+|ti\s+|ci\s+)?(?:resta|rimane|rimangono|restano|manca)"
    r"|quant[oaie]\s+(?:ho|hai|abbiamo)\s+(?:usato|consumato)"
    r"|a che punto|limit[ei]|consum[io]|how much|usage|limits?|quota)",
    re.IGNORECASE,
)
_WHO = {
    "claude_code": re.compile(r"\bclaude\b", re.IGNORECASE),
    "codex": re.compile(r"\bcodex\b", re.IGNORECASE),
    "antigravity": re.compile(r"\b(antigravity|agy)\b", re.IGNORECASE),
}
_ANY_AGENT = re.compile(r"\b(agent[ie]?|agents?)\b", re.IGNORECASE)


def wants_usage(prompt: str) -> list[str] | None:
    """Asking about usage? The agents named ([] = all), or None if this isn't the question."""
    if not _ASK.search(prompt):
        return None
    named = [agent for agent, pattern in _WHO.items() if pattern.search(prompt)]
    if named:
        return named
    return [] if _ANY_AGENT.search(prompt) else None


def describe(snapshot: dict[str, Any] | None, lang: str, only: list[str] | None = None, now: float | None = None) -> str:
    """The spoken answer: limits, when they reset, today's tokens."""
    now = now if now is not None else time.time()
    it = lang == "it"
    agents = [agent for agent in (snapshot or {}).get("agents", []) if not only or agent["id"] in only]
    if not agents:
        if only:
            return "Non trovo quell'agente su questo PC." if it else "I can't find that agent on this PC."
        return "Non trovo agenti di cui leggere i consumi." if it else "I can't find any agent usage to read."
    parts = []
    for agent in agents:
        name = agent["label"]
        limits = agent.get("limits") or []
        today = agent.get("today") or {}
        if limits:
            bits = []
            for limit in limits:
                window = window_words(limit.get("windowMinutes"), lang)
                used = round(limit["used"])
                if it:
                    bit = f"{'circa ' if limit.get('estimated') else ''}{used} per cento del limite {window}"
                    if limit.get("resetsAt"):
                        bit += f", che si azzera {when_words(limit['resetsAt'], now, lang)}"
                else:
                    bit = f"{'about ' if limit.get('estimated') else ''}{used} percent of the {window} limit"
                    if limit.get("resetsAt"):
                        bit += f", resetting {when_words(limit['resetsAt'], now, lang)}"
                bits.append(bit)
            parts.append(f"{name}: " + ("; ".join(bits)) + ".")
        elif agent["id"] == "antigravity":
            parts.append(
                "Antigravity non scrive i consumi sul PC: le quote le vedi nella sua app."
                if it
                else "Antigravity doesn't write its usage to disk: check the quotas in its app."
            )
        elif agent["id"] == "claude_code" and not agent.get("linked"):
            parts.append(
                "Dei limiti di Claude Code non so niente finché non colleghi la barra di stato, nella scheda Lavoro."
                if it
                else "I don't know Claude Code's limits until you link the status line, in the Work tab."
            )
        if today.get("tokens"):
            words = tokens_words(int(today["tokens"]), lang)
            parts.append(f"Oggi {name} ha lavorato {words}." if it else f"Today {name} processed {words}.")
    return " ".join(parts)
