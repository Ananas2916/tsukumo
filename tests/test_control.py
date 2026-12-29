"""Taking the wheel: the gate, the brain's action tags, risky steps, the loop, the agents."""

import asyncio

import pytest

from backend.approvals import Approvals
from backend.config import Settings
from backend.control import (
    IDLE_S,
    Control,
    ControlError,
    looks_secret,
    make_action,
    parse_keys,
    parse_tags,
    task_of,
    wants_start,
)
from backend.eye import Box
from backend.guide import Glance
from backend.pipeline import Companion
from backend.uia import Element
from helpers import Scripted
from test_guide import FakeEye, Recorder, message, shot


# ---------------------------------------------------------------------------
# Your words
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "text, task",
    [
        ("prendi il comando", ""),
        ("prendi il comando del pc", ""),
        ("Tsukumo, prenditi il controllo del computer per favore", ""),
        ("ti do il comando", ""),
        ("take control", ""),
        ("take the wheel please", ""),
        ("prendi il comando e apri Spotify", "e apri Spotify"),
        ("take control and open the last invoice in Downloads", "and open the last invoice in Downloads"),
    ],
)
def test_handing_over_the_wheel(text, task):
    assert wants_start(text)
    assert task_of(text) == task


@pytest.mark.parametrize("text", ["prendi il pane", "il controllo qualità", "che comando uso per git?", "under control"])
def test_other_sentences_dont(text):
    assert not wants_start(text)


# ---------------------------------------------------------------------------
# Keys, secrets, tags
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "text, keys",
    [
        ("ctrl+s", ["ctrl", "s"]),
        ("Ctrl + Shift + T", ["ctrl", "shift", "t"]),
        ("alt+F4", ["alt", "f4"]),
        ("Enter", ["enter"]),
        ("return", ["enter"]),
        ("cmd+l", ["win", "l"]),
        ("escape", ["esc"]),
        ("ctrl+ctrl+s", None),
        ("s+ctrl", None),
        ("rm -rf", None),
        ("", None),
        ("ctrl+alt+shift+win+x", None),
    ],
)
def test_keys(text, keys):
    assert parse_keys(text) == keys


@pytest.mark.parametrize(
    "text, secret",
    [("Tr0ub4dor&3", True), ("hunter2!X", True), ("hello world", False), ("https://example.com/a1", False), ("ciao", False), ("filippo@mail.it", False)],
)
def test_looks_secret(text, secret):
    assert looks_secret(text) is secret


def test_the_brains_tags():
    plan, rest = parse_tags(
        [
            '[[click: the "File" menu]]',
            "[[type: hello world]]",
            "[[key: ctrl+s]]",
            "[[scroll: down 5 | the file list]]",
            "[[drag: the photo -> the Pictures folder]]",
            "[[wait: 2s]]",
            '[[click: the "Send" button | confirm]]',
            "[[remind {\"in\": 60, \"text\": \"x\"}]]",
            "[[key: sudo rm]]",
        ]
    )
    kinds = [action.kind for action in plan.actions]
    assert kinds == ["click", "type", "key", "scroll", "drag", "wait"]  # at most six
    assert plan.actions[3].amount == 5 and plan.actions[3].text == "down" and plan.actions[3].target == "the file list"
    assert plan.actions[4].to == "the Pictures folder"
    assert rest == ['[[remind {"in": 60, "text": "x"}]]']
    assert len(plan.problems) == 1 and not plan.finished
    plan, _ = parse_tags(['[[click: "Send" | confirm]]', "[[finished]]"])
    assert plan.actions[0].confirm and plan.actions[0].target == '"Send"' and plan.finished


def test_make_action_refuses_nonsense():
    for kind, fields in [("format_disk", {}), ("click", {}), ("type", {"text": ""}), ("type", {"text": "x" * 3000}), ("key", {"keys": "nope nope"}), ("drag", {"target": "a"})]:
        with pytest.raises(ControlError):
            make_action(kind, **fields)


# ---------------------------------------------------------------------------
# The gate
# ---------------------------------------------------------------------------
class FakeApprovals:
    def __init__(self, answer="allow"):
        self.answer = answer
        self.asked = []

    async def ask(self, source, label, tool, data, project="", wait=0, local=False, choices=()):
        self.asked.append((source, data["description"], local, tuple(choices)))
        return self.answer


class FakeUnder:
    """uia.PointReader without Windows: names by rectangle (x, y, width, height)."""

    def __init__(self):
        self.names = {}
        self.on = False

    def open(self):
        self.on = True

    def close(self):
        self.on = False

    async def name(self, x, y):
        assert self.on
        return next((name for (left, top, width, height), name in self.names.items() if left <= x < left + width and top <= y < top + height), "")


class Rig:
    def __init__(self, tmp_path, boxes=None, answer="allow", hand_ok=True):
        self.folder = tmp_path / "tsukumo"
        self.path = shot(self.folder, size=(1280, 720))
        self.sent = []
        self.ops = []
        self.said = []
        self.now = 1000.0
        self.hand_ok = hand_ok
        self.eye = FakeEye(boxes or {"the Send button": Box(100, 50, 120, 60), "the search box": Box(10, 10, 30, 20)})
        self.approvals = FakeApprovals(answer)
        self.control = Control(
            self.broadcast,
            self.hand,
            self.glance,
            self.eye,
            self.approvals,
            self.say,
            language=lambda: "it",
            elements=self.elements,
            clock=lambda: self.now,
            settle=0,
            under=FakeUnder(),
        )

    async def broadcast(self, message):
        self.sent.append(message)

    async def hand(self, op):
        self.ops.append(op)
        return {"ok": self.hand_ok, "error": "" if self.hand_ok else "blocked"}

    async def glance(self):
        return Glance.from_message(message(self.path), self.now, self.folder)

    async def say(self, text):
        self.said.append(text)

    async def elements(self, hwnd, window):
        return []


def test_nothing_moves_without_the_wheel(tmp_path):
    rig = Rig(tmp_path)
    with pytest.raises(ControlError):
        asyncio.run(rig.control.act(make_action("key", keys="ctrl+s"), "you"))
    assert rig.ops == []


def test_a_click_lands_on_the_spot(tmp_path):
    rig = Rig(tmp_path)

    async def run():
        await rig.control.start("you")
        return await rig.control.act(make_action("click", target="the search box"), "you")

    done = asyncio.run(run())
    # Box (10, 10)-(30, 20) in a 1280x720 shot of a 2560x1440 display at x=1920: centre doubled and shifted.
    assert rig.ops == [{"op": "click", "x": 1920 + 40, "y": 30, "button": "left", "count": 1}]
    assert done == "Click «the search box»" and rig.approvals.asked == []
    assert rig.sent[0]["type"] == "control" and rig.sent[0]["state"] == "on"


def test_risky_steps_wait_for_your_ok(tmp_path):
    rig = Rig(tmp_path, answer="deny")

    async def run():
        await rig.control.start("you")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("click", target="the Send button"), "you")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("key", keys="alt+f4"), "you")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("type", text="x", confirm=True), "you")

    asyncio.run(run())
    assert rig.ops == []
    # Asked on this PC only, Allow / Deny only; the arrow showed the spot meanwhile.
    assert all(local and choices == ("allow", "deny") for _, _, local, choices in rig.approvals.asked)
    assert [m["state"] for m in rig.sent if m["type"] == "control"] == ["on", "asking", "on", "asking", "on", "asking", "on"]
    assert any(m["type"] == "guide" and m["state"] == "show" for m in rig.sent)


def test_typing_into_a_password_field_asks(tmp_path):
    rig = Rig(tmp_path, boxes={"the Password field": Box(1, 1, 5, 5)})

    async def run():
        await rig.control.start("you")
        await rig.control.act(make_action("click", target="the Password field"), "you")
        await rig.control.act(make_action("type", text="correct horse"), "you")

    asyncio.run(run())
    assert [description for _, description, _, _ in rig.approvals.asked] == ["Type «correct horse»"]
    assert rig.ops[-1] == {"op": "type", "text": "correct horse"}


def test_esc_takes_it_back_and_idle_ends_it(tmp_path):
    rig = Rig(tmp_path)

    async def run():
        await rig.control.start("you")
        await rig.control.shell_event("taken")
        assert not rig.control.active
        await rig.control.start("you")
        rig.now += IDLE_S + 1
        with pytest.raises(ControlError):
            await rig.control.act(make_action("key", keys="enter"), "you")

    asyncio.run(run())
    assert rig.said == ["Hai ripreso il comando."]
    assert rig.sent[1] == {"type": "control", "state": "off", "active": False, "reason": "taken"}


def test_spot_not_found_and_hand_failures_are_errors(tmp_path):
    rig = Rig(tmp_path, hand_ok=False)

    async def run():
        await rig.control.start("you")
        with pytest.raises(ControlError, match="isn't on the screen"):
            await rig.control.act(make_action("click", target="a unicorn"), "you")
        with pytest.raises(ControlError, match="blocked"):
            await rig.control.act(make_action("key", keys="enter"), "you")

    asyncio.run(run())


# ---------------------------------------------------------------------------
# Agents (MCP)
# ---------------------------------------------------------------------------
def test_an_agent_asks_then_acts_with_coordinates(tmp_path):
    rig = Rig(tmp_path)

    async def run():
        with pytest.raises(ControlError, match="take_control"):
            await rig.control.look("claude-code")
        assert await rig.control.request("claude-code", "Claude Code", "fill in the form")
        look = await rig.control.look("claude-code")
        assert look["width"] == 1280 and look["image"]
        await rig.control.act(make_action("click", point=(640, 360)), "claude-code")
        # Someone else can't use it meanwhile.
        with pytest.raises(ControlError, match="Claude Code has control"):
            await rig.control.act(make_action("key", keys="enter"), "codex")

    asyncio.run(run())
    assert rig.approvals.asked[0][1] == "Use your mouse and keyboard: fill in the form"
    # The middle of the 1280x720 look = the middle of the 2560x1440 display at x=1920.
    assert rig.ops == [{"op": "click", "x": 1920 + 1280, "y": 720, "button": "left", "count": 1}]


def test_an_agent_refused(tmp_path):
    rig = Rig(tmp_path, answer=None)
    assert asyncio.run(rig.control.request("codex", "Codex", "")) is False
    assert not rig.control.active


def test_local_approvals_stay_on_the_pc():
    sent, local = [], []

    async def everyone(message):
        sent.append(message)

    async def here(message):
        local.append(message)

    approvals = Approvals(everyone, here)

    async def run():
        task = asyncio.ensure_future(approvals.ask("tsukumo", "Tsukumo", "control", {"description": "Click"}, local=True, choices=("allow", "deny")))
        await asyncio.sleep(0)
        item = approvals.public()[0]
        assert approvals.public(remote=True) == []
        assert approvals.decide_remote(item["id"], "allow", item["summary"]) == "mismatch"
        assert not approvals.decide(item["id"], "always")
        assert approvals.decide(item["id"], "allow")
        return await task

    assert asyncio.run(run()) == "allow"
    assert sent == [] and [m["event"] for m in local] == ["ask", "closed"]


# ---------------------------------------------------------------------------
# Her brain's loop
# ---------------------------------------------------------------------------
def companion_with_control(tmp_path, pieces, boxes=None):
    rig = Rig(tmp_path, boxes)
    companion = Companion(Settings.from_env())
    companion.llm = Scripted(pieces)
    companion.control = rig.control
    captures = []

    async def capture(text, guide=False, again=False):
        captures.append((text, guide, again))
        return True

    companion.screen_capture = capture
    return companion, rig, captures


def test_take_control_alone_is_answered_without_the_brain(tmp_path):
    companion, rig, captures = companion_with_control(tmp_path, ["no"])
    emit = Recorder()
    asyncio.run(companion.chat("prendi il comando", emit))
    assert rig.control.active and companion.llm.messages is None and captures == []
    assert emit.of("reply")[0]["text"].startswith("Ok, ho il comando")
    # "Stop" gives it back, without the brain either.
    asyncio.run(companion.chat("basta", Recorder()))
    assert not rig.control.active and companion.llm.messages is None


def test_the_phone_can_never_hand_it_over(tmp_path):
    companion, rig, captures = companion_with_control(tmp_path, ["ok"])
    emit = Recorder()
    asyncio.run(companion.chat("prendi il comando", emit, silent=True, remote=True))
    assert not rig.control.active and "solo dal PC" in emit.of("reply")[0]["text"]
    asyncio.run(companion.chat("prendi il comando e apri Spotify", Recorder(), silent=True, remote=True))
    assert not rig.control.active


def test_a_task_looks_acts_and_looks_again(tmp_path):
    companion, rig, captures = companion_with_control(tmp_path, ["Cerco. [[click: the search box]] [[type: spotify]] [[key: enter]]"])
    asyncio.run(companion.chat("prendi il comando e apri Spotify", Recorder()))
    # Handed over, then the screen first.
    assert rig.control.active and captures == [("prendi il comando e apri Spotify", True, False)]
    emit = Recorder()

    async def back():
        await companion.chat("prendi il comando e apri Spotify", emit, files=[str(rig.path)], screen=True, glance=message(rig.path))

    asyncio.run(back())
    system = companion.llm.messages[1].content
    assert "[[click:" in system and "Task:" in system
    assert [op["op"] for op in rig.ops] == ["click", "type", "key"]
    assert "[[" not in emit.of("reply")[0]["text"]
    # Not finished: a fresh look, already in the chat.
    assert captures[-1][1:] == (True, True) and captures[-1][0].startswith("(Continue the task")
    # [[finished]] ends the loop.
    companion.llm = Scripted(["Fatto, Spotify è aperto. [[finished]]"])
    asyncio.run(companion.chat(captures[-1][0], Recorder(), files=[str(rig.path)], screen=True, glance=message(rig.path), again=True))
    assert len(captures) == 2 and rig.control.active


def test_coordinates_need_no_new_screenshot_but_the_buttons_name_still_counts(tmp_path):
    rig = Rig(tmp_path, answer="deny")
    shots = []
    glance = rig.control.glance

    async def counted():
        shots.append(1)
        return await glance()

    # The 1280x720 look is the 2560x1440 display at x=1920.
    rig.control.under.names = {(2100, 80, 100, 40): "Elimina tutto", (2100, 200, 100, 40): "Password"}
    rig.control.glance = counted

    async def run():
        await rig.control.start("codex", "Codex")
        await rig.control.look("codex")
        assert await rig.control.act(make_action("click", point=(600, 600)), "codex")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("click", point=(115, 50)), "codex")
        await rig.control.act(make_action("click", point=(115, 110)), "codex")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("type", text="correct horse"), "codex")

    asyncio.run(run())
    assert len(shots) == 1
    assert [description for _, description, _, _ in rig.approvals.asked] == ["Click «Elimina tutto»", "Type «correct horse»"]
    assert [(op["op"], op["x"]) for op in rig.ops] == [("click", 1920 + 1200), ("click", 1920 + 230)]


def test_a_vague_description_doesnt_hide_a_risky_button(tmp_path):
    rig = Rig(tmp_path, boxes={"the red button": Box(100, 50, 120, 60)}, answer="deny")
    rig.control.under.names = {(2100, 80, 100, 60): "Delete account"}

    async def run():
        await rig.control.start("you")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("click", target="the red button"), "you")
        await rig.control.stop()

    asyncio.run(run())
    assert rig.ops == [] and not rig.control.under.on


def test_coordinates_on_a_stuck_program_ask_you(tmp_path):
    rig = Rig(tmp_path, answer="deny")

    async def stuck(x, y):
        return None

    rig.control.under.name = stuck

    async def run():
        await rig.control.start("codex", "Codex")
        await rig.control.look("codex")
        with pytest.raises(ControlError, match="refused"):
            await rig.control.act(make_action("click", point=(10, 10)), "codex")
        await rig.control.act(make_action("click", target="the search box"), "codex")

    asyncio.run(run())
    assert len(rig.ops) == 1


def test_her_brain_picks_from_the_numbered_list(tmp_path):
    rig = Rig(tmp_path, boxes={}, answer="deny")
    rig.eye.client = lambda: None

    async def elements(hwnd, window):
        return [
            Element("Orders", "Pane", 2000, 100, 1200, 900),
            Element("Delete all", "Button", 2400, 120, 100, 40),
            Element("Filter", "Button", 2200, 120, 100, 40),
            Element("", "Edit", 2020, 120, 100, 40),
        ]

    rig.control.elements = elements

    async def run():
        control = rig.control
        await control.start("you", task="filter")
        seen = await rig.glance()
        control.note_seen(seen)
        await control.read_screen()
        [note] = control.notes(seen)
        assert '#1 Edit "" (no name; 6% across, 4% down the window)' in note and '#2 Button "Filter"' in note and "Pane" not in note
        assert await control.act(make_action("click", target="#1"), "you") == "Click «the Edit field»"
        assert await control.act(make_action("click", target="#2 Filter"), "you") == 'Click «"Filter"»'
        with pytest.raises(ControlError, match="refused"):
            await control.act(make_action("click", target="#3"), "you")
        with pytest.raises(ControlError, match="isn't in the list"):
            await control.act(make_action("click", target="#9"), "you")
        # No eye, but there's a list: the brain gets another try instead of giving up.
        with pytest.raises(ControlError, match="#number"):
            await control.act(make_action("click", target="the box on the left"), "you")

    asyncio.run(run())
    assert [(op["x"], op["y"]) for op in rig.ops] == [(2070, 140), (2250, 140)]


def test_an_empty_field_isnt_emptying_something(tmp_path):
    control = Rig(tmp_path).control
    assert not control.risky(make_action("click", target="the empty search text box"))
    assert control.risky(make_action("click", target="Empty the recycle bin"))


def test_a_reply_that_forgets_the_tags_is_asked_again_a_question_isnt(tmp_path):
    rig = Rig(tmp_path)

    async def run():
        control = rig.control
        await control.start("you", task="pick December")
        nothing = parse_tags([])[0]
        assert not await control.run(nothing, said="Which month?")
        assert await control.run(nothing, said="I pick December.")
        assert "NOTHING HAPPENED" in control.notes(None)[0]
        assert await control.run(nothing, said="I pick December.")
        assert not await control.run(nothing, said="I pick December.")  # it doesn't get it: over to you
        assert await control.run(parse_tags(["[[key: enter]]"])[0], said="")
        assert await control.run(nothing, said="Going on.")

    asyncio.run(run())


def test_the_last_actions_run_even_with_finished_beside_them(tmp_path):
    rig = Rig(tmp_path)

    async def run():
        await rig.control.start("you", task="save")
        assert await rig.control.run(parse_tags(["[[key: enter]]", "[[finished]]"])[0], said="Saved.")
        assert not await rig.control.run(parse_tags(["[[finished]]"])[0], said="All done.")

    asyncio.run(run())
    assert rig.ops == [{"op": "key", "keys": ["enter"]}]


def test_a_brain_that_sees_needs_no_eye(tmp_path):
    rig = Rig(tmp_path, boxes={}, answer="deny")
    rig.eye.client = lambda: None
    tag = "[[click: the AND gate icon @ 100 50]]"

    async def run():
        control = rig.control
        await control.start("you", task="an AND")
        control.note_seen(await rig.glance())
        with pytest.raises(ControlError, match="no eye"):  # a brain that can't aim: its numbers mean nothing
            await control.act(parse_tags([tag])[0].actions[0], "you")
        control.aims = lambda: True
        assert "thousandths" in control.notes(await rig.glance())[0]
        assert await control.act(parse_tags([tag])[0].actions[0], "you") == "Click «the AND gate icon»"
        await control.act(parse_tags(["[[drag: the AND @ 100 50 -> the sheet @ 500, 500]]"])[0].actions[0], "you")
        with pytest.raises(ControlError, match="refused"):
            await control.act(make_action("click", target="the Delete icon @ 100 50"), "you")

    asyncio.run(run())
    # Thousandths of the 2560x1440 display at x=1920.
    assert rig.ops[0] == {"op": "click", "x": 2176, "y": 72, "button": "left", "count": 1}
    assert rig.ops[1] == {"op": "drag", "x": 2176, "y": 72, "x2": 3200, "y2": 720}
