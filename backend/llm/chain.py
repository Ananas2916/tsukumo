"""Her brain on autopilot: several free brains in a row, switched by themselves.

The friend who uses Marin knows nothing about models, credits or plans. With a
single brain two things used to break her, and only by hand could they be
fixed: the free credit running out (a weekly or monthly limit), and a provider
retiring the model she was set to. Here neither needs anyone:

* **The chain.** Gemini's API (a free key), Antigravity and Codex (free plans,
  used when they're installed and signed in) and last her own built-in brain,
  which always works, offline. When one answers "limit reached" it rests,
  longer each time it's still tired (5 minutes, 10, 20... up to a day), and the
  next one answers the same turn. The rests are saved, so a restart doesn't go
  knocking on an empty plan again.
* **Models by themselves.** She never stores a model name. For Gemini she asks
  Google which models exist and takes the newest stable *flash* (the free one),
  again every day and at once when Google says the model is gone. The agents
  run with no model at all: their own program picks its current default, and
  updates it with itself.
* **The router.** Small talk, thanks and "remind me" go to her own brain: it's
  instant, free, and the reminders are its strong point. Questions that need
  knowledge or reasoning go to the cloud first. When the rules can't tell, her
  own brain is asked, in one word, which kind of question it is.
* **Games.** While a full-screen game runs, her own brain is unloaded (see
  ``gamemode.py``) and isn't used unless every cloud brain is resting.

Only before the first word can a brain hand over to the next one: once a reply
has started an error stays an error, or two half sentences would get glued.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import re
import time
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

from .base import LLMClient, Message, describe_error, last_user_message, last_user_text

logger = logging.getLogger(__name__)

#: The default order: the clever ones first, her own brain as the safety net.
DEFAULT_ORDER = ("gemini", "antigravity", "codex", "lite")
LABELS = {
    "gemini": "Google Gemini",
    "antigravity": "Antigravity",
    "codex": "Codex",
    "lite": "her own brain",
}

#: First rest after "limit reached", doubled at every new refusal, up to a day.
FIRST_REST = 5 * 60
LONGEST_REST = 24 * 3600
#: A brain that answered something else (down, signed out, broken) rests a little.
OTHER_REST = 3 * 60
#: A server that's busy for a moment (5xx, overloaded): a short breath, no strike.
BUSY_REST = 60
#: Not signed in or a wrong key: it won't fix itself in minutes.
AUTH_REST = 6 * 3600
#: A server that's busy for a moment (5xx, overloaded): a short breath, no strike.
BUSY_REST = 60
#: Not signed in or a wrong key: it won't fix itself in minutes.
AUTH_REST = 6 * 3600
#: How often the newest Gemini model is looked up again.
MODEL_CHECK_EVERY = 24 * 3600

_LIMIT = re.compile(
    r"\b429\b|quota|rate.?limit|resource.?exhausted|usage limit|limit (?:reached|exceeded)|"
    r"too many requests|out of credits?|no (?:more )?credits?|hit your .{0,20}limit|"
    r"upgrade to|try again (?:in|at)\b|exhausted",
    re.IGNORECASE,
)
#: Only a *model* that's missing counts: a 404 on a wrong address is not a retired model.
_GONE = re.compile(
    r"models?/?[\w.-]*.{0,60}(?:not[ _]found|is not supported|does not exist|unavailable|retired|deprecated|"
    r"decommission|no longer (?:available|supported))|unknown model|invalid model",
    re.IGNORECASE,
)
_BUSY = re.compile(
    r"\b(?:500|502|503|504|529)\b|overloaded|unavailable|temporar|try again later|timed? ?out|"
    r"internal (?:server )?error|bad gateway",
    re.IGNORECASE,
)
_AUTH = re.compile(
    r"\b40[13]\b|unauthori[sz]ed|forbidden|invalid.{0,20}(?:api.?)?key|api.?key.{0,30}(?:invalid|not valid|missing)|"
    r"permission.?denied|not (?:logged|signed) in|log ?in (?:first|again|required)|sign ?in|authenticat",
    re.IGNORECASE,
)
#: "limit: 0": the model exists but the free plan doesn't include it.
_NOT_FREE = re.compile(r"limit:\s*0\b|free.?tier.{0,60}\b0\b", re.IGNORECASE)


def classify_error(text: str) -> str:
    """``limit``, ``gone`` (the model doesn't exist any more), ``auth``, ``busy`` or ``other``.

    The words that say "quota" win over the status code: a 429 or a 503 that
    talks about quota is a limit, a bare 503 is a busy server for a moment.
    """
    if _LIMIT.search(text):
        return "limit"
    if _AUTH.search(text):
        return "auth"
    if _GONE.search(text):
        return "gone"
    if _BUSY.search(text):
        return "busy"
    return "other"


# ---------------------------------------------------------------------------
# Gemini: the newest free model, asked to Google
# ---------------------------------------------------------------------------
def _version(text: str) -> tuple[int, ...]:
    """"3.10" after "3.9": numbers, not decimals."""
    return tuple(int(part) for part in text.split("."))


def _version(text: str) -> tuple[int, ...]:
    """"3.10" after "3.9": numbers, not decimals."""
    return tuple(int(part) for part in text.split("."))


_FLASH = re.compile(r"gemini-(\d+(?:\.\d+)?)-flash(-preview(?:-[\w.-]+)?)?")
_VERSION = re.compile(r"gemini-(\d+(?:\.\d+)?)")
#: Models that exist but aren't for chatting.
_NOT_CHAT = re.compile(r"image|tts|live|audio|embed|robotics|computer|vision|thinking-exp|aqa|learnlm", re.IGNORECASE)


def pick_gemini_models(models: list[dict[str, Any]]) -> list[str]:
    """Best first: the newest stable flash, then previews, then any newer chat model.

    Flash is the family the free plan covers well. A stable one is preferred to
    a newer preview, because previews come and go and have tighter limits.
    ``gemini-flash-latest`` (Google's own alias) and the other chat models are
    the fallback for the day the names change shape.
    """
    chat = [
        str(m.get("name", "")).split("/")[-1]
        for m in models
        if "generateContent" in (m.get("supportedGenerationMethods") or ["generateContent"])
    ]
    chat = [name for name in chat if name.startswith("gemini") and not _NOT_CHAT.search(name)]
    flash: list[tuple[int, tuple[int, ...], str]] = []
    for name in chat:
        match = _FLASH.fullmatch(name)
        if match:
            flash.append((0 if match.group(2) else 1, _version(match.group(1)), name))
    ranked = [name for *_, name in sorted(flash, reverse=True)]
    if "gemini-flash-latest" in chat:
        ranked.append("gemini-flash-latest")
    others: list[tuple[tuple[int, ...], str]] = []
    for name in chat:
        if name in ranked or "lite" in name or "pro" in name:
            continue
        match = _VERSION.match(name)
        others.append((_version(match.group(1)) if match else (0,), name))
    ranked += [name for _, name in sorted(others, reverse=True)]
    return ranked


async def list_gemini_models(api_key: str, base_url: str, http: httpx.AsyncClient | None = None) -> list[str]:
    own = http is None
    http = http or httpx.AsyncClient(timeout=10.0)
    try:
        response = await http.get(
            f"{base_url.rstrip('/')}/models", params={"pageSize": 1000}, headers={"x-goog-api-key": api_key}
        )
        response.raise_for_status()
        return pick_gemini_models(response.json().get("models") or [])
    finally:
        if own:
            await http.aclose()


# ---------------------------------------------------------------------------
# The router
# ---------------------------------------------------------------------------
_EASY = re.compile(
    r"^\s*(?:hi|hey|hello|yo|hiya|good (?:morning|night|evening|afternoon)|thanks?|thank you|ty|ok(?:ay)?|"
    r"cool|nice|lol|haha+|love you|bye|see you|good ?night|how are you|what'?s up|sup|i'?m (?:back|home|tired|bored|sad|happy)|"
    # Italian
    r"cia+o+|ehi|hey|salve|buon(?:giorno|asera|anotte|pomeriggio)|notte|grazie|ok|va bene|bene|perfetto|"
    r"figo|bello|ahah+|haha+|ti voglio bene|ti amo|a dopo|a domani|ci vediamo|come (?:stai|va)|tutto bene|"
    r"sono (?:tornat[oa]|a casa|stanc[oa]|annoiat[oa]|triste|felice|content[oa]))\b",
    re.IGNORECASE,
)
_ACTION = re.compile(
    r"\b(?:remind me|reminder|don'?t let me forget|add .{1,40} to (?:the|my) (?:list|to-?do)|to-?do|"
    r"take a note|note that|write down|remember that|tomorrow at|tonight at|in \d+ (?:minutes?|hours?)|"
    # Italian
    r"ricordami|promemoria|non farmi dimenticare|aggiungi .{1,40} alla (?:lista|to-?do)|prendi (?:nota|un appunto)|"
    r"segna(?:ti)? che|scrivi(?:ti)? che|domani alle|stasera alle|tra \d+ (?:minuti|ore)|fra \d+ (?:minuti|ore))\b",
    re.IGNORECASE,
)
_HARD = re.compile(
    r"\b(?:explain|why|how (?:do|does|did|can|could|would|to|many|much)|what (?:is|are|was|were|does)|"
    r"who (?:is|was|are|won)|when (?:is|was|did)|where (?:is|was)|which|code|program|script|bug|error|"
    r"translate|summar|write (?:me )?(?:a|an|the)|essay|homework|calculate|solve|compare|difference|"
    r"recipe|advice|should i|help me|fix|install|news|latest|history|meaning|define|math|"
    # Italian
    r"spiega(?:mi)?|perch[eé]|come (?:si|faccio|posso|funziona|mai|fa|fanno)|cos'?[eè]|cosa (?:sono|significa|vuol dire)|"
    r"chi (?:[eè]|era|sono|ha vinto)|quando (?:[eè]|era|ha|hanno)|dove (?:[eè]|si trova)|quale|quali|quant[oiae]|"
    r"codice|programma|errore|traduci|riassum|scrivi(?:mi)? (?:un|una|il|la)|tema|compiti|calcola|risolvi|"
    r"confronta|differenza|ricetta|consiglio|consigli|dovrei|aiutami|sistema|installa|notizie|ultim[oie]|"
    r"storia|significato|definizione|matematica|esercizio|esame)\b|[=+*/^]\s*\d",
    re.IGNORECASE,
)


def route_by_rules(text: str) -> str | None:
    """``easy``, ``hard`` or ``None`` when the words alone can't tell."""
    words = text.split()
    if not words:
        return "easy"
    if _ACTION.search(text):
        return "easy"
    if _HARD.search(text) or len(words) > 25:
        return "hard"
    if _EASY.search(text):
        return "easy"
    # The rest (short or not) goes to her own brain's EASY/HARD judgement: a
    # short line isn't small talk by itself ("spiegami la fotosintesi").
    return None


CLASSIFY_PROMPT = (
    "Sort the user's message. Answer with one word only: EASY if it is small talk, a feeling, a greeting "
    "or a joke; HARD if it needs facts, knowledge, advice or reasoning."
)


# ---------------------------------------------------------------------------
# The chain
# ---------------------------------------------------------------------------
@dataclass
class _Rest:
    until: float = 0.0
    strikes: int = 0
    why: str = ""


@dataclass
class _Memory:
    """What survives a restart: who's resting, and Gemini's chosen model."""

    path: Path | None
    rests: dict[str, _Rest] = field(default_factory=dict)
    gemini_models: list[str] = field(default_factory=list)
    gemini_checked: float = 0.0
    gemini_key: str = ""

    def load(self) -> None:
        if not self.path or not self.path.is_file():
            return
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            self.rests = {k: _Rest(**v) for k, v in (data.get("rests") or {}).items()}
            self.gemini_models = list(data.get("gemini_models") or [])
            self.gemini_checked = float(data.get("gemini_checked") or 0)
            self.gemini_key = str(data.get("gemini_key_tail") or "")
        except Exception as exc:  # a broken file only costs a fresh start
            logger.info("Brain chain memory unreadable (%s): starting fresh", exc)

    def save(self) -> None:
        if not self.path:
            return
        data = {
            "rests": {k: vars(v) for k, v in self.rests.items()},
            "gemini_models": self.gemini_models,
            "gemini_checked": self.gemini_checked,
            # Only the end of the key: enough to notice it changed, useless to anyone else.
            "gemini_key_tail": self.gemini_key,
        }
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(json.dumps(data, indent=1), encoding="utf-8")
        except OSError as exc:
            logger.info("Brain chain memory not saved: %s", exc)


Factory = Callable[[str, dict[str, object]], LLMClient]


class BrainChain(LLMClient):
    """Gemini → Antigravity → Codex → her own brain, by itself."""

    name = "auto"
    label = "Marin"
    stateful = False

    def __init__(
        self,
        make: Factory,
        options: Callable[[str], dict[str, Any]],
        order: tuple[str, ...] = DEFAULT_ORDER,
        small_talk: str = "local",
        state_path: Path | None = None,
        available: Callable[[str], str | None] | None = None,
        gaming: Callable[[], bool] = lambda: False,
        local_ready: Callable[[], bool] = lambda: True,
        local: str | None = "lite",
        label: Callable[[str], str] = lambda link: LABELS.get(link, link),
    ) -> None:
        self._make = make
        self._options = options
        #: The brain on this PC that takes small talk and is the last resort
        #: (Marin's built-in one); ``None`` where there's none (Tsukumo).
        self.local = local
        self._label = label
        self.order = tuple(dict.fromkeys(order)) or DEFAULT_ORDER
        if local and local not in self.order:
            self.order += (local,)
        self.small_talk = small_talk
        self._available = available or (lambda link: None)
        self._gaming = gaming
        self._local_ready = local_ready
        self._clients: dict[str, LLMClient] = {}
        self._memory = _Memory(state_path)
        self._memory.load()
        self._lock = asyncio.Lock()
        #: Who answered last, for the panel.
        self.current = ""
        self.last_route = ""

    # ------------------------------------------------------------ links
    def _gemini_key(self) -> str:
        return str(self._options("gemini").get("GEMINI_API_KEY") or "").strip()

    def missing(self, link: str) -> str | None:
        """Why a link can't be used at all right now, or ``None``."""
        if link == "gemini":
            return None if self._gemini_key() else "no key yet"
        if link == self.local:
            return None
        return self._available(link)

    def resting(self, link: str, now: float | None = None) -> bool:
        rest = self._memory.rests.get(link)
        return rest is not None and rest.until > (now or time.time())

    async def _gemini_model(self, refresh: bool = False) -> str:
        key = self._gemini_key()
        memory = self._memory
        tail = key[-6:]
        stale = time.time() - memory.gemini_checked > MODEL_CHECK_EVERY
        if refresh or stale or not memory.gemini_models or memory.gemini_key != tail:
            base = str(self._options("gemini").get("GEMINI_BASE_URL") or "https://generativelanguage.googleapis.com/v1beta")
            try:
                found = await list_gemini_models(key, base)
            except Exception as exc:
                logger.info("Gemini's model list unavailable (%s): keeping %s", describe_error(exc), memory.gemini_models[:1])
                found = []
            if found:
                if found[:1] != memory.gemini_models[:1]:
                    logger.info("Gemini model chosen by itself: %s", found[0])
                memory.gemini_models = found
                memory.gemini_checked = time.time()
                memory.gemini_key = tail
                memory.save()
        return memory.gemini_models[0] if memory.gemini_models else "gemini-flash-latest"

    def _drop_gemini_model(self, model: str) -> bool:
        """That model is gone or not free: the next one on the list, if any."""
        models = self._memory.gemini_models
        if model in models:
            models.remove(model)
            self._memory.save()
        return bool(models)

    async def _client(self, link: str) -> LLMClient:
        if link == "gemini":
            model = await self._gemini_model()
            client = self._clients.get(link)
            if client is None or getattr(client, "model", "") != model or getattr(client, "_key_tail", "") != self._gemini_key()[-6:]:
                if client is not None:
                    await client.close()
                client = await asyncio.to_thread(self._make, "gemini", {"GEMINI_MODEL": model})
                client._key_tail = self._gemini_key()[-6:]  # type: ignore[attr-defined]
                self._clients[link] = client
            return client
        if link not in self._clients:
            # The agents with no model: their own program picks the current one,
            # so a retired model never strands her.
            overrides: dict[str, object] = {f"{link.upper()}_MODEL": ""} if link in ("codex", "antigravity", "claude_code") else {}
            self._clients[link] = await asyncio.to_thread(self._make, link, overrides)
        return self._clients[link]

    def _rest(self, link: str, kind: str, error: str) -> None:
        rest = self._memory.rests.setdefault(link, _Rest())
        if kind == "limit":
            rest.strikes += 1
            span = min(LONGEST_REST, FIRST_REST * 2 ** (rest.strikes - 1))
        elif kind == "auth":
            span = AUTH_REST
        elif kind == "busy":
            span = BUSY_REST
        else:
            span = OTHER_REST
        rest.until = time.time() + span
        rest.why = {"limit": "limit", "auth": "not signed in"}.get(kind) or error[:160]
        self._memory.save()
        logger.info("%s rests for %d min (%s)", self._label(link), span // 60, rest.why)

    def _rested(self, link: str) -> None:
        if link in self._memory.rests:
            del self._memory.rests[link]
            self._memory.save()

    # ----------------------------------------------------------- routing
    async def _classify(self, text: str) -> str:
        """Her own brain says EASY or HARD; in doubt, the cloud."""
        if not self.local or not self._local_ready() or self._gaming():
            return "hard"
        try:
            client = await self._client(self.local)
            inner = getattr(client, "inner", None)
            if inner is None:
                return "hard"
            builtin = getattr(client, "builtin", None)
            if builtin is not None:
                inner.base_url = builtin.base_url  # the port changes when she's woken after a game
            word = ""

            async def ask() -> None:
                nonlocal word
                gen = inner.stream([Message("system", CLASSIFY_PROMPT), Message("user", text[:600])])
                async with contextlib.aclosing(gen):
                    async for piece in gen:
                        word += piece
                        if len(word) > 12:
                            break

            await asyncio.wait_for(ask(), timeout=3.0)
            return "easy" if "EASY" in word.upper() else "hard"
        except Exception:
            return "hard"

    async def plan(self, messages: list[Message]) -> list[str]:
        """The links to try for this turn, in order."""
        now = time.time()
        # Finding the agents' programs touches the disk: off the event loop.
        missing = await asyncio.to_thread(lambda: {link: self.missing(link) for link in self.order})
        usable = [link for link in self.order if not missing[link] and not self.resting(link, now)]
        cloud = [link for link in usable if link != self.local]
        tail = [self.local] if self.local else []
        last = last_user_message(messages)
        if last is not None and last.images:
            route = "hard"  # her own brain can't see pictures
        else:
            text = last_user_text(messages)
            route = route_by_rules(text) or ("hard" if not cloud else await self._classify(text))
        self.last_route = route
        if not self.local:
            # No brain of her own: everything usable in order, and if all are
            # resting, all of them anyway (one may have woken up early).
            return cloud or [link for link in self.order if not missing[link]]
        if self._gaming():
            # While a game runs her own brain is the last resort, never the first.
            return cloud + tail
        if route == "easy" and self.small_talk == "local":
            return tail + cloud
        return cloud + tail

    # ------------------------------------------------------------ stream
    async def stream(self, messages: list[Message]) -> AsyncIterator[str]:
        errors: list[str] = []
        #: What her own brain would say while it's not ready ("still downloading"):
        #: said only if no other brain answers.
        excuse = ""
        for link in await self.plan(messages):
            tries = 3 if link == "gemini" else 1
            while tries:
                tries -= 1
                produced = False
                try:
                    client = await self._client(link)
                    async for piece in client.stream(messages):
                        produced = True
                        yield piece
                    self.current = link
                    self._rested(link)
                    return
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    if produced:
                        raise
                    excuse = excuse or str(getattr(exc, "say", "") or "")
                    text = describe_error(exc)
                    kind = classify_error(text)
                    if link == "gemini" and (kind == "gone" or (kind == "limit" and _NOT_FREE.search(text))):
                        model = getattr(self._clients.get("gemini"), "model", "")
                        logger.info("Gemini %s is %s: trying the next model", model, "gone" if kind == "gone" else "not free")
                        if self._drop_gemini_model(model) or await self._gemini_model(refresh=True) != model:
                            continue
                    if link != self.local:
                        self._rest(link, kind, text)
                    errors.append(f"{self._label(link)}: {text}")
                    break
        if excuse:
            yield excuse
            return
        if excuse:
            yield excuse
            return
        raise RuntimeError("No brain answered. " + " | ".join(errors))

    # ------------------------------------------------------------ status
    def links(self) -> list[dict[str, Any]]:
        now = time.time()
        rows = []
        for link in self.order:
            rest = self._memory.rests.get(link)
            missing = self.missing(link)
            state = "missing" if missing else "resting" if self.resting(link, now) else "ready"
            rows.append({
                "id": link,
                "label": self._label(link),
                "state": state,
                "detail": missing or (rest.why if state == "resting" and rest else ""),
                "until": rest.until if state == "resting" and rest else None,
            })
        return rows

    async def health(self) -> dict[str, Any]:
        """Never touches the network: what she knows of each link."""
        rows = self.links()
        ready = [row["label"] for row in rows if row["state"] == "ready"]
        lite = self._clients.get(self.local) if self.local else None
        lite_health = await lite.health() if lite is not None else {"ok": True}
        model = self._memory.gemini_models[0] if self._memory.gemini_models else ""
        hint = None
        if rows[0]["id"] == "gemini" and rows[0]["state"] == "missing":
            hint = "Connect Google in Character for a smarter Marin (free)."
        return {
            "backend": self.name,
            "ok": bool(lite_health.get("ok", True)) or len(ready) > 1,
            "degraded": bool(lite_health.get("degraded")),
            "model": ", ".join(ready) or "her own brain",
            "geminiModel": model,
            "current": self._label(self.current) if self.current else "",
            "chain": rows,
            "error": lite_health.get("error"),
            "hint": hint or lite_health.get("hint"),
        }

    async def reset(self) -> None:
        for client in self._clients.values():
            with contextlib.suppress(Exception):
                await client.reset()

    async def close(self) -> None:
        for client in self._clients.values():
            with contextlib.suppress(Exception):
                await client.close()
        self._clients.clear()
