"""The automatic brain: switching by itself on limits, models by themselves, the router."""

from __future__ import annotations

import asyncio

import pytest

from backend.llm.base import LLMClient, Message
from backend.llm.chain import BrainChain, classify_error, pick_gemini_models, route_by_rules


class Fake(LLMClient):
    def __init__(self, name: str, replies: list, model: str = "") -> None:
        self.name = name
        self.model = model
        self.replies = replies
        self.calls = 0

    async def stream(self, messages):
        self.calls += 1
        reply = self.replies.pop(0) if self.replies else "ok"
        if isinstance(reply, Exception):
            raise reply
        yield reply

    async def health(self):
        return {"ok": True}

    async def close(self):
        pass


def chain(tmp_path, clients, key="AIzaKEY", models=("gemini-9.0-flash",), **kw):
    def make(provider, overrides):
        client = clients[provider]
        if provider == "gemini":
            client.model = str(overrides.get("GEMINI_MODEL"))
        return client

    brain = BrainChain(
        make=make,
        options=lambda p: {"GEMINI_API_KEY": key} if p == "gemini" else {},
        state_path=tmp_path / "chain.json",
        available=lambda link: None if link in clients else "not installed",
        **kw,
    )
    brain._memory.gemini_models = list(models)
    brain._memory.gemini_key = key[-6:]
    brain._memory.gemini_checked = 1e12  # no network in tests
    return brain


async def run(brain, text="explain how rainbows form"):
    return "".join([piece async for piece in brain.stream([Message("user", text)])])


def test_errors_are_sorted():
    assert classify_error("Gemini answered 429: RESOURCE_EXHAUSTED quota") == "limit"
    assert classify_error("Codex: You've hit your usage limit. Upgrade to Plus") == "limit"
    assert classify_error("Gemini answered 404: models/gemini-3.8-flash is not found") == "gone"
    assert classify_error("Unreachable: the service is off") == "other"


def test_newest_stable_flash_first():
    models = [
        {"name": "models/gemini-2.5-flash", "supportedGenerationMethods": ["generateContent"]},
        {"name": "models/gemini-4.0-flash-preview-05-20", "supportedGenerationMethods": ["generateContent"]},
        {"name": "models/gemini-3.5-flash", "supportedGenerationMethods": ["generateContent"]},
        {"name": "models/gemini-3.5-flash-image", "supportedGenerationMethods": ["generateContent"]},
        {"name": "models/gemini-3.5-pro", "supportedGenerationMethods": ["generateContent"]},
        {"name": "models/text-embedding-004", "supportedGenerationMethods": ["embedContent"]},
        {"name": "models/gemini-flash-latest", "supportedGenerationMethods": ["generateContent"]},
    ]
    ranked = pick_gemini_models(models)
    assert ranked[:3] == ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-4.0-flash-preview-05-20"]
    assert "gemini-3.5-flash-image" not in ranked and "gemini-3.5-pro" not in ranked


def test_names_of_a_new_shape_still_work():
    ranked = pick_gemini_models([{"name": "models/gemini-4-hydrogen"}, {"name": "models/gemini-3-hydrogen"}])
    assert ranked[0] == "gemini-4-hydrogen"


@pytest.mark.parametrize(
    "text, route",
    [
        ("hi!", "easy"),
        ("thanks, you're the best", "easy"),
        ("remind me to drink water in 20 minutes", "easy"),
        ("why is the sky blue?", "hard"),
        ("who won the 2022 world cup?", "hard"),
        ("help me fix my homework", "hard"),
    ],
)
def test_router_rules(text, route):
    assert route_by_rules(text) == route


def test_limit_moves_to_the_next_and_rests(tmp_path):
    gemini = Fake("gemini", [RuntimeError("Gemini answered 429: quota exceeded")])
    codex = Fake("codex", ["from codex"])
    lite = Fake("lite", [])
    brain = chain(tmp_path, {"gemini": gemini, "codex": codex, "lite": lite})
    assert asyncio.run(run(brain)) == "from codex"
    assert brain.resting("gemini") and brain.current == "codex"
    # Next turn Gemini isn't even asked.
    assert asyncio.run(run(brain)) == "ok" and gemini.calls == 1
    # The rest survives a restart.
    again = chain(tmp_path, {"gemini": gemini, "codex": codex, "lite": lite})
    again._memory.load()
    assert again.resting("gemini")


def test_rests_grow_and_reset_after_success(tmp_path):
    brain = chain(tmp_path, {"lite": Fake("lite", [])})
    brain._rest("codex", "limit", "")
    first = brain._memory.rests["codex"].until
    brain._rest("codex", "limit", "")
    assert brain._memory.rests["codex"].until > first
    brain._rested("codex")
    assert not brain.resting("codex")


def test_a_retired_model_is_replaced_by_itself(tmp_path):
    gemini = Fake("gemini", [RuntimeError("Gemini answered 404: models/gemini-3.8-flash is not found"), "hydrogen here"])
    brain = chain(
        tmp_path,
        {"gemini": gemini, "lite": Fake("lite", [])},
        models=("gemini-3.8-flash", "gemini-4-hydrogen"),
    )
    assert asyncio.run(run(brain)) == "hydrogen here"
    assert gemini.model == "gemini-4-hydrogen"
    assert not brain.resting("gemini")


def test_no_key_no_gemini(tmp_path):
    lite = Fake("lite", ["mine"])
    brain = chain(tmp_path, {"gemini": Fake("gemini", []), "lite": lite}, key="")
    assert asyncio.run(run(brain)) == "mine"


def test_small_talk_goes_to_her_own_brain(tmp_path):
    gemini, lite = Fake("gemini", []), Fake("lite", ["hehe"])
    brain = chain(tmp_path, {"gemini": gemini, "lite": lite})
    assert asyncio.run(run(brain, "hi!")) == "hehe" and gemini.calls == 0


def test_while_gaming_her_own_brain_is_last(tmp_path):
    gemini, lite = Fake("gemini", ["cloud"]), Fake("lite", [])
    brain = chain(tmp_path, {"gemini": gemini, "lite": lite}, gaming=lambda: True)
    assert asyncio.run(run(brain, "hi!")) == "cloud" and lite.calls == 0


def test_without_a_brain_of_her_own(tmp_path):
    """Tsukumo's variant: no built-in brain, so no small-talk routing and no safety net."""
    gemini = Fake("gemini", [RuntimeError("Gemini answered 429: quota")])
    claude = Fake("claude_code", ["from claude"])
    brain = chain(tmp_path, {"gemini": gemini, "claude_code": claude}, local=None, order=("gemini", "claude_code"))
    assert asyncio.run(run(brain, "hi!")) == "from claude"
    # Everything resting: she still tries rather than staying silent.
    brain._rest("claude_code", "limit", "")
    assert asyncio.run(run(brain, "hi!")) == "ok"


@pytest.mark.parametrize(
    "text, kind",
    [
        ("Gemini answered 429: quota exceeded", "limit"),
        ("Gemini answered 503: RESOURCE_EXHAUSTED, quota", "limit"),
        ("Gemini answered 503: the model is overloaded, try again later", "busy"),
        ("Gemini answered 404: models/gemini-3.8-flash is not found", "gone"),
        ("Gemini answered 404: endpoint not found", "other"),
        ("Gemini answered 401: API key not valid", "auth"),
        ("Antigravity: please sign in first", "auth"),
    ],
)
def test_errors_by_kind(text, kind):
    assert classify_error(text) == kind


def test_gemini_versions_as_numbers():
    ranked = pick_gemini_models([{"name": "models/gemini-3.9-flash"}, {"name": "models/gemini-3.10-flash"}])
    assert ranked[0] == "gemini-3.10-flash"


def test_a_used_up_codex_limit_is_seen_before_trying():
    from backend.usage import full_until

    snap = {"agents": [{"id": "codex", "limits": [
        {"id": "primary", "used": 100.0, "resetsAt": 2000.0},
        {"id": "secondary", "used": 40.0, "resetsAt": 9000.0},
    ]}]}
    assert full_until(snap, "codex", now=1000.0) == 2000.0
    assert full_until(snap, "codex", now=2500.0) is None
    assert full_until(snap, "claude", now=1000.0) is None
