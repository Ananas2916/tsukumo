<p align="center"><img src="docs/flame.png" width="112" alt="Tsukumo's spirit flame"></p>

# Tsukumo

**Give your AI agent a face.** Tsukumo is a little spirit flame that lives on
your desktop and becomes the face and voice of whatever brain you plug in:
Claude Code, Codex, Gemini CLI, OpenClaw, Antigravity, a local model in LM
Studio or Ollama, or a cloud API. She talks with lip-synced local
text-to-speech, listens when you speak, works alongside your agents (a tiny
terminal when they write, a page when they read) and taps you on the shoulder
when they finish. Dress her up from a wardrobe of seventeen accessories, let
her dance to your Spotify, and hear her little sounds as she lives on your
desk.

> *In Japanese folklore, **tsukumogami** are objects that come alive after a
> hundred years. Tsukumo does the same to your desk, without the wait.*

[![Latest release](https://img.shields.io/github/v/release/Ananas2916/tsukumo?label=download&color=a58bff)](https://github.com/Ananas2916/tsukumo/releases/latest)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4)
![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-3776ab)
![Runs offline](https://img.shields.io/badge/runs-offline%20by%20default-2ea44f)

![Tsukumo on the desktop: the chat panel, and the flame with her island menu open while Claude Code works](docs/screenshots/hero.png)

**Download (Windows 10/11):** grab the latest `Tsukumo Setup <version>.exe`
from [Releases](https://github.com/Ananas2916/tsukumo/releases/latest). No
Python or Node needed. The installer is not code-signed, so SmartScreen asks
once: *More info → Run anyway*.

---

## At a glance

| | |
|---|---|
| **What** | Desktop companion: a spirit flame + voice + ears, driven by any LLM or agent |
| **Brains** | 28 engines: 18 agents (Claude Code, Codex, Gemini CLI, OpenClaw, Antigravity, Cursor CLI, GitHub Copilot CLI, OpenCode, Qwen Code, Amp, Goose, Crush, Factory Droid, Continue CLI, Kiro CLI, Cline, Hermes Agent, any CLI command), 2 local servers (LM Studio / any OpenAI-compatible server, Ollama), 8 cloud brains (Claude, Gemini, Groq, OpenRouter, DeepSeek, Mistral, Together, GPT4Free) |
| **Voices** | 11 engines: Kokoro (default, local), Kokoro-FastAPI, Piper, Chatterbox (voice cloning), Windows voices, ElevenLabs, OpenAI, Azure, Google Cloud, Cartesia, Edge |
| **Ears** | Faster-Whisper or NVIDIA Parakeet (local), whisper.cpp server, Whisper API, browser speech recognition |
| **Privacy** | Everything runs locally by default. Cloud engines are an explicit choice in the panel, never a default |
| **Stack** | Python 3.10+ (FastAPI, ONNX Runtime) · Three.js · Electron 44 |
| **Interfaces** | WebSocket `ws://127.0.0.1:8770/ws` · REST `http://127.0.0.1:8770/api/*` · OpenAPI docs at `/docs` |
| **Platforms** | Windows 10/11 (full desktop mascot); macOS/Linux run the backend and the browser UI |
| **License** | AGPL-3.0 |

The interface is in English and Italian (*Character → Language*, or it follows
your system). Replies, reminders, voice lines and spontaneous comments work in
both languages too, and the reply language follows the chosen voice. Adding
another language is a great first contribution: see
[Contributing](#contributing).

---

## Contents

1. [Why Tsukumo](#why-tsukumo)
2. [Install](#install)
3. [Choosing a brain](#choosing-a-brain)
4. [Voices and listening](#voices-and-listening)
5. [The desktop mascot](#the-desktop-mascot)
6. [The dashboard](#the-dashboard)
7. [The assistant: reminders, comments, notifications](#the-assistant-reminders-comments-notifications)
8. [The secretary: your list, calendars and mail](#the-secretary-your-list-calendars-and-mail)
9. [On your phone](#on-your-phone)
10. [Security](#security)
11. [For AI agents and integrators](#for-ai-agents-and-integrators)
12. [Configuration](#configuration)
13. [How the lip-sync works](#how-the-lip-sync-works)
14. [Project layout](#project-layout)
15. [Troubleshooting](#troubleshooting)
16. [Contributing](#contributing)
17. [License](#license)

---

## Why Tsukumo

- **One body, any brain.** Agents keep their own memory, tools and personality;
  Tsukumo only adds a voice, a face and the rules of speech (language, no
  markdown read aloud). Switch from Claude Code to a local Ollama model from the
  panel and she stays the same character, with the same name and memories.
- **She tells you what the agent is doing.** While an agent works, its tool
  calls become readable steps ("reads main.js", "runs git status") in a
  speech bubble, and the flame holds what it's doing: a tiny terminal when it
  writes, a page when it reads, a magnifier when it searches.
- **She watches your agents for you.** Claude Code and Codex running in your own
  terminal or VS Code ping her when they finish or need permission. If you're
  elsewhere she knocks on the screen and says it; if you're already looking at
  the editor, a bubble is enough.
- **Usage limits at a glance.** Claude Code and Codex plan limits and today's
  tokens, read from local files only. No network, no credentials.
- **Starts speaking before the model finishes.** Replies are streamed sentence
  by sentence (the first sentence even from its first comma) into the voice
  and the lip-sync.
- **Your day at a glance.** A [dashboard](#the-dashboard) with the week, today,
  the weather and every agent at work, with her docked in its corner.
- **Offline by default.** Kokoro TTS, Faster-Whisper and a local model give you
  a fully offline companion.

---

## Install

### Windows installer

Download `Tsukumo Setup <version>.exe` from
[Releases](https://github.com/Ananas2916/tsukumo/releases/latest) and run it.
It installs per-user, with no admin rights. It bundles an embedded Python with
all dependencies, the backend, the UI and Kokoro (int8). Tsukumo herself is
all geometry: nothing else to download. Settings, state and logs live in
`%APPDATA%\Tsukumo`, so updates never touch them.

When a new version is published here, Tsukumo tells you with a Windows
notification, and a paper lantern appears beside her with 新 ("new") and the
version written on it. Click the lantern and she jumps inside: it lights up
while the installer downloads from this repository's release, is checked
against the SHA-256 GitHub publishes for it, and installs silently; then she
comes back out of the lantern. Right after an update her menu island shows
what's new and what you've done together: agent sessions and the lines the
agents wrote (read from Claude Code's and Codex's logs on your PC), the words
you dictated, your messages, reminders and ticked to-dos. Nothing of it
leaves your PC. She asks GitHub which release is the latest shortly after
startup, then twice a day; untick *Tell me about new versions* in her
notification area menu to stop asking. A build with a version suffix (your
own) only tells you: the public installer would replace it.

On first launch the panel opens a six-step welcome:

1. how she works;
2. her colour, which changes on the desktop while you pick it;
3. your name;
4. the brain, picked from those found on your PC;
5. **"Set everything up for me"**, which does the one-click setup: local
   speech recognition (Faster-Whisper, about 300 MB, on your PC), notifications
   from Claude Code and Codex, and the Claude Code limits status line. Every
   item says what it touches and can be undone;
6. a hello.

### From source

| Requirement | Version | Notes |
|---|---|---|
| Python | 3.10+ | tested on 3.11 |
| Node.js | 22.12+ | for the UI build and the Electron shell |
| Disk | ~800 MB | Kokoro weights + ONNX Runtime + node_modules |

```powershell
# Windows
.\start.ps1 -Setup      # venv + pip + Kokoro weights + npm install + build
.\start.ps1 -Electron   # desktop mascot (starts the backend for you)
.\start.ps1             # or: backend + browser UI on http://127.0.0.1:8770
.\start.ps1 -Shortcut   # desktop shortcut, no terminal window
```

```bash
# macOS / Linux
./start.sh --setup
./start.sh
```

`espeak-ng` does not need a separate install: `kokoro-onnx` ships
`espeakng-loader`. Kokoro weights can also be fetched by hand with
`python scripts/download_models.py [--variant fp16|int8]` (resumable).

**Build the installer:** `.\scripts\build_installer.ps1` produces
`electron\dist\Tsukumo Setup <version>.exe`. It ships `LICENSE` plus
`THIRD-PARTY-NOTICES.txt`, and `scripts/package_audit.py` stops the build if
anything but the app's own files got in (settings, state, personal files).

---

## Choosing a brain

Pick it in the panel under **Engines → Brain**. Every engine has a card with
cost, requirements and fields, plus a **Check** button that tests the
configuration *before* switching to it. Choices are saved to `.env`.

**Auto-detect on first run.** Shortly after start, the backend looks for brains
already on your PC: CLI agents by finding their executable (without running
it), and OpenClaw, Ollama and LM Studio with a one-second HTTP probe. If
`DC_LLM_BACKEND` is not set, it uses the first one found and saves it. An
explicit choice is never overridden. `DC_DETECT_ENGINES=0` turns detection off.

### Agents

An agent keeps its own memory and tools. Tsukumo sends only your latest
message (plus the speech rules) and reads the answer aloud. The conversation
persists across messages and restarts (`state/*_session.json`); **New** in the
chat resets it. Internal reasoning ("thinking") is always discarded, never
spoken.

| Agent | How it connects |
|---|---|
| **Claude Code** | `claude -p` with your existing login. By default it may only search the web and read files |
| **Codex** | `codex exec`, `read-only` sandbox by default. Falls back to the VS Code extension's binary if `codex` is not on PATH |
| **Antigravity, Gemini CLI, Cursor CLI, Copilot CLI, OpenCode, Qwen Code, Amp, Goose, Crush, Factory Droid, Continue CLI, Kiro CLI, Cline** | their headless CLI modes, with conservative permissions by default |
| **OpenClaw** | your local Gateway over WebSocket: same agent, same memory, same tools |
| **Hermes Agent** | its OpenAI-compatible API server (`API_SERVER_ENABLED=true`, port 8642) |
| **Any CLI agent** | `DC_AGENT_COMMAND`, where `{prompt}` becomes the message; otherwise the message goes to stdin |

> **Agent permissions matter.** Agents start in a prudent mode: read-only, or
> asking before acting. If you switch one to "approve everything", then anyone
> who can talk to Tsukumo, and any text you ask her to read, can make it run
> commands on your PC. See [Security](#security).

**OpenClaw tip:** use a dedicated `companion` agent that shares `main`'s
workspace (same personality and memory files) but with a minimal tool profile.
A full tool profile adds thousands of tokens to every "hi", which is tens of
seconds on a small local model.

```json5
// ~/.openclaw/openclaw.json
{ agents: { entries: { companion: {
  workspace: "C:\\Users\\<you>\\.openclaw\\workspace",
  thinkingDefault: "off",
  tools: { profile: "minimal", alsoAllow: ["group:web", "group:memory", "cron"] },
} } } }
```

### Local models

```env
# Ollama
DC_LLM_BACKEND=ollama
DC_OLLAMA_MODEL=llama3.2

# LM Studio, llama.cpp server, vLLM, text-generation-webui...
DC_LLM_BACKEND=openai
DC_OPENAI_BASE_URL=http://127.0.0.1:1234/v1
DC_OPENAI_MODEL=auto     # the first model the server has loaded
```

### Cloud APIs

Claude, Gemini, Groq, OpenRouter, DeepSeek, Mistral and Together: paste the key
in the panel, press **Check**, then **Use this**. If switching fails, the
backend restores the previous engine and tells you why.

**GPT4Free** needs no key: it reaches public chat sites (ChatGPT, Gemini...)
the way a browser would, through a local [gpt4free](https://github.com/xtekky/gpt4free)
server. It is unofficial, the working models change often, and your messages
pass through third-party sites, so keep personal data out of it.

```powershell
pip install -U "g4f[api]"
g4f api --bind 127.0.0.1:1337 --no-gui   # without --bind it listens on the whole network
```

Then pick **GPT4Free** in the panel. The default model is `gemini-2.5-flash`;
`gpt-4o-mini` and `gpt-4o` also worked when tested (g4f 8.6.5). Avoid `auto`: it
goes through g4f.dev's credit-based service and fails after a minute.

If the brain does not answer, the chat shows an error card with the reason and
a button to the Engines tab. The offline responder (`DC_LLM_BACKEND=mock`) is
there to test voice and animations.

---

## Voices and listening

| `DC_TTS_ENGINE` | What it is | Cost |
|---|---|---|
| `kokoro` | kokoro-onnx in-process | **default**, free, local |
| `kokoro_http` | a running [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) server | free |
| `piper` | very light local voices | free |
| `chatterbox` | high quality, **voice cloning** from a short clip (NVIDIA GPU recommended) | free, local |
| `system` | Windows voices (SAPI) | free |
| `elevenlabs` | with per-character timestamps for exact lip-sync | free tier, then paid |
| `openai_tts` | `gpt-4o-mini-tts` or any `/v1/audio/speech` server | paid |
| `azure` | Azure Speech | 500k chars/month free |
| `google_tts` | Google Cloud TTS | monthly free quota |
| `cartesia` | Cartesia Sonic, very low latency | free tier, then paid |
| `edge` | Microsoft Edge voices, no key (unofficial) | free |

**The voice decides the language.** An English voice reading Italian sounds
wrong, so replies follow the voice: Kokoro voice names start with the language
(`a`/`b` English, `i` Italian, `f` French, `e` Spanish, `j` Japanese, `p`
Portuguese, `z` Chinese). Multilingual voices (ElevenLabs, OpenAI, Azure
Multilingual) reply in the language you write in. If no voice was chosen,
Tsukumo starts with one in your Windows display language.

**Listening.** Push-to-talk (hold the right `Ctrl` anywhere on Windows, or
toggle with the global `Ctrl+Space`), always-on with voice activity
detection, or wake word. While you talk she takes your voice in: its
spectrum ripples her outline and its embers fly into her, and with Parakeet
your words appear in her bubble as you say them. She can be interrupted by
talking over her: the mic stays "guarded" while she speaks, and the backend
drops transcripts that are her own voice echoing back.

**Speech recognition on your PC.** Faster-Whisper is the default.
`parakeet` (NVIDIA Parakeet TDT 0.6B v3 through ONNX) is the fast one: about
half a second for a sentence on the CPU, punctuation included, in 25 European
languages, and it leaves the GPU to the voice. It detects the language by
itself, so a lone "yes" can come out wrong; whole sentences are fine. The
model (~670 MB) downloads the first time you use it.

---

## The desktop mascot

On Windows her window is transparent, frameless and always on top, with
**per-pixel click-through**: clicks pass through everywhere except where she
is actually drawn. The physics live in `electron/pet-physics.js`, and
other windows are read through Win32 via [koffi](https://koffi.dev).

| | |
|---|---|
| **Pick her up** | by the bulb; she wobbles as you carry her (shake her hard and she gets dizzy) |
| **Throw** | flick her and she flies with a trail, tumbles, bounces off the screen edges and lands |
| **Gravity** | drop her mid-air and she falls and lands with a squash |
| **Windows** | drop her on a window and she sits on its edge and rides along when you move it |
| **Taskbar** | she rests on it, and once in a while sprints along it at full speed |
| **Touch** | a click on her tip is a pat; lower down it's a different surprise each time (a squish, heart eyes, sunglasses, a song, a speechless "...", a startled "!"); three quick clicks make her dizzy, five pokes and she pouts; rest the cursor on her and she sends little hearts |
| **Work** | while the agent works, she holds what it's doing: a tiny terminal when it writes or runs commands, a page when it reads or plans, a magnifier when it searches, a little helper flame when it delegates |
| **Done** | when an agent finishes she celebrates (a jump with a spin and sparkles); when it needs you, she bounces with a "!" |
| **Sleep** | drowsy after 2 idle minutes, asleep after 5 (with a sleep bubble that pops when you're back); wakes up and greets you |
| **Idle** | she stretches, hops, spins or flickers in a gust once in a while; under the cursor she widens her eyes |
| **Gaze** | follows your cursor anywhere on screen |
| **Sounds** | little sounds of her own, in the spirit of Coucou's: the menu opening and closing, a tink when the cursor arrives, pats and pokes, dizziness, a whoosh when thrown, a job done, a question, an error, a file eaten. Synthesized, never over her voice; volume in *Character → Behaviour*, quiet while her voice is off or you're in a meeting |
| **Music** | dances on the beat when Spotify plays (tempo detected from the actual audio), with a small player in her menu |
| **Files** | drag a file over her and she opens her mouth; drop it and she eats it, then hands it to the brain |
| **Ghost mode** | clicks pass through everything, her included |

**Controls:** right-click her to open her menu, a black **island** (in the
spirit of [Coucou](https://github.com/Louis-CFM/coucou)'s notch) that grows
out of her while she slides into its card: chat, dashboard and character on
the top left, voice, mic and engines on the top right; in the card the brain
and what it is doing step by step (done, in progress), plus the agent limit
closest to running out; below, the wardrobe, dancing and a small Spotify
player (previous, play/pause, next) while Spotify is open, and quit. Grab the
island's black to move it anywhere on the screen: she rides in it, and drops
from there when it closes. Double-click opens the chat, scrolling resizes her,
`Esc` closes or interrupts. Emoji in replies are never read aloud: they
become her expression.

### The spirit flame

Tsukumo *is* the flame: a small teardrop with eyes that sits on the taskbar,
reacts to everything above, and once in a while sprints along it at full
speed. Pick her colour in *Character → Look*: lilac, will-o'-wisp blue,
jade, ember, sakura, moon or any colour you like. Her **wardrobe** has
seventeen things to wear: a bow tie, a crown, an angel's halo and wings, a
little devil's horns and tail, headphones, cat ears, a top hat, and things
that suit a tsukumogami: a hachimaki headband, a kitsune festival mask, a
sakura hairpin, a chochin lantern floating beside her, round glasses, a
scarf, and pointed hats that bend with her tip (straw, witch, Santa, party).
Soft parts swing on springs: the wings flap, the devil's tail wags, the cat
ears twitch. *Automatic* dresses her for the season. Change it from the panel
or from the *Wardrobe* pill in her island, and watch it drop onto her head.

![Her wardrobe: bow tie, crown, angel, little devil, headphones, cat ears, top hat, witch hat, kitsune mask, sakura hairpin](docs/screenshots/wardrobe.png)

Every move has anticipation, a quick action, an overshoot and a hold; any
landing squashes her by how fast she came down, and her tip trails behind.
Thrown, she tumbles and rights herself on the way down.

![The flame at work and at rest: a tiny terminal while the agent writes, a page while it reads, celebrating a finished task, heart eyes, asleep](docs/screenshots/flame.png)

While she speaks, her mouth opens with the volume of her voice and takes the
shape of the vowel: round on "o" and "u", wide on "i" and "e".

---

## The dashboard

Open it from her island or the tray icon: the centre of the app, with her
docked in its corner above the chat (no menu there: the dashboard has its own
controls). On the left, under her name and what she's doing, the sections:
**Home** with the tiles below, then **Agenda**, **Work**, **Character** and
**Engines**. Every setting lives here; the panel beside her
on the desktop is only the chat, and asking it (or her menu, or the tray) for
a section opens the dashboard on it.

- **Week and Today**: your reminders and timers, laid out by day.
- **Weather**: now and the next days, from [Open-Meteo](https://open-meteo.com)
  (no key), for the city set in Character or your approximate location.
- **Agents at work**: Tsukumo's own agent and the Claude Code and Codex sessions
  running in your terminals, with their task lists, from the same hooks that
  notify you.
- **The park**: every agent online on this PC hanging out in a Japanese scene
  you pick from the tile's title: a shrine, a zen garden, a summer festival, a
  hot spring under Mount Fuji, a country station or a Tokyo alley. The light
  follows the hour and the scenery the season (blossom, fireflies, red leaves,
  snow). Claude Code sessions (read from Claude Code's own list of running
  sessions), Codex, OpenClaw's lobster in the scene's water, LM Studio's stall
  with the model it serves, and Tsukumo floating at the heart of it. Who works
  runs around with a laptop, who's idle sits down and dozes (or soaks, at the
  hot spring), who waits for you jumps and waves; when one session messages
  another it walks over, says what about, and a paper crane flies; some scenes
  add their own sign (the bamboo knocks, a firework goes up, the train goes
  by). Only who, to whom and a one-line label are
  read from the transcripts, never the messages, and none of it reaches the
  phone. `DC_PARK=0` turns it off.
- **Chat**: the same conversation as the panel, always on the right.

"−" closes it and sends her back to the desktop; *Open at startup* makes it the
first thing you see.

![The dashboard: week, today, weather, agents at work and the chat, with the flame in her corner](docs/screenshots/dashboard.png)

---

## The assistant: reminders, comments, notifications

- **Timers, reminders, alarms, scheduled actions.** Ask naturally, in chat or
  by voice: "set a 5 minute timer", "remind me to call Marco in half an hour",
  "every day at 1pm remind me to have lunch", "wake me up at 6:30 am". English
  and Italian requests are parsed locally, with no brain needed. Anything else
  goes through the brain, which answers with a hidden `[[remind {...}]]` tag; a
  `"do"` tag becomes an **action** that is sent back to the brain at the right
  time ("in an hour, check whether the build passed"). Missed reminders are
  told when the PC wakes up (up to 12 hours late). Daily reminders keep the
  wall-clock time across daylight-saving changes.
- **Context.** Every 5 s the shell tells the backend how long you've been idle,
  whether the screen is locked and which window is in front: coding, watching
  YouTube, gaming, in a meeting. It is used to stay quiet at the right moments,
  and it never leaves the PC. A heartbeat (when the cursor last moved or another
  window came to the front) catches the PCs where a controller or a driver keeps
  Windows' idle time at zero: still for 20 minutes means away, whatever Windows
  says. Tell her "I'm not at the PC" or "stop with the breaks" and the brain
  answers with `[[away]]` or `[[quiet: breaks 2h]]`.
- **Spontaneous comments**: late at night, after two hours without a break,
  weather, low battery, the YouTube video you're watching, a news headline or a
  curiosity. Never in fullscreen, games or meetings, never while she's already
  talking, and at least 8 minutes apart. You can hand the chatter to a cheaper
  separate model (for example free OpenRouter models) so an agent's quota is
  never spent on small talk.
- **Memory and persona.** Her name and character are set once and shared by
  every brain. "Remember that I work in Python", "what do you remember about
  me?", "forget that…". Stored in `state/memory.json`, visible and deletable in
  the panel.
- **Files and screen.** Drag a file onto her; say "look at my screen" for a
  screenshot of the current display, taken only when you ask.
- **Show me where.** Ask "where's the 2-input AND?", "where do I connect this
  wire?" or "how do I change the password?" and she draws a block-diagram
  arrow from herself to the spot, in any program. Several steps come one at a
  time: a click on the spot (or "done") moves on, "back" and "stop" too. She
  looks at the screen only for questions like these (*Character → Show me
  where* turns it off), and here she only points.
  The brain says *what* to show; buttons, menus and fields that Windows can
  describe are found exactly from its accessibility tree, everything else
  (a circuit's pins, a canvas, a game) by the brain itself if it's Claude Code,
  Codex or Antigravity, which see the screenshot anyway. Other brains use the
  *eye*: any cloud or local model that sees images, chosen in the same card.
- **Take control, on your command.** Say "take control and open the last
  invoice in Downloads" (or press *Take control* in the island) and she uses
  the mouse and the keyboard herself: she looks, acts a few steps, looks again,
  until it's done. Only you can hand it over, only from this PC (never from the
  phone); a coloured frame runs round the screen while she has it, and **Esc,
  moving the mouse or "stop" takes it back at once**. Steps that can't be
  undone (send, delete, buy, close without saving, a password field) wait for
  your Allow in the island: before every click she asks Windows what's under the
  cursor, so a "Delete" is a "Delete" however the brain called it. Your agents
  can ask for control too (MCP `take_control`): you allow or deny it in the
  island. Expect 10-15 seconds per step with an agent as the brain.
- **Agent notifications.** One click adds `Stop`/`Notification` hooks to
  `~/.claude/settings.json` and a `notify` line to `~/.codex/config.toml`,
  backing up both files first.
- **Usage limits.** Codex limits come from its session logs. Claude Code limits
  come from a status-line script (Pro/Max, in the terminal) or, from VS Code,
  from the last reading Claude Code keeps on disk; what you used since is
  estimated from its logs and marked "≈". Antigravity doesn't
  write its limits to disk. She warns you at 80% and 95%. Ask her "how much
  Claude usage is left?".
- **More agents, and their permissions.** Gemini CLI (`~/.gemini/settings.json`)
  and Cursor (`~/.cursor/hooks.json`) connect like Claude Code and Codex. Claude
  Code's permission questions can also appear in her island (Allow / Always /
  Deny); with no click it asks in its own window as always, and the phone can
  never approve.

## The secretary: your list, calendars and mail

Tsukumo stays the face of your agent, not a second agent: she **reads** your
calendars and your mail and acts only on her own things (lists, reminders, a
draft in Drafts). She never sends, books or pays; that's the agent's job, with
its own connectors.

- **To-do list and notes.** "Segnati che devo chiamare il dentista", "to-do: pay
  the gas bill", "cosa ho da fare?", "fatto il pane", "prendi nota: la chiave
  del garage è nel secondo cassetto", "dove avevo messo la chiave del garage?".
  Understood without a brain; the brain adds `[[todo {...}]]`, `[[note: ...]]`,
  `[[done: ...]]` (study plans, steps before a deadline). Items without a time
  come up in a free moment; deadlines two days and one day before.
- **Repeating reminders.** "Ogni lunedì alle 9...", "every month on the 5th...",
  "ogni anno il 12 marzo ricordami del compleanno di Marco". Follow-ups: "if
  Marco doesn't answer by Friday, remind me" is skipped if he writes back.
- **Calendars, read only.** Paste the private iCal link of Google Calendar,
  Outlook or any calendar: events, recurrences, exceptions and time zones are
  read without OAuth. "Cosa ho domani?", "quando sono libero domani?"; clashes
  are pointed out once.
- **"Leave in 15 minutes".** With your home address and how you travel (car,
  bike, on foot via OpenStreetMap; public transport as a margin), she tells you
  when to leave for an event that has a place.
- **Mail, read only (IMAP).** With an app password: who wrote, mails waiting for
  an answer for days, parcels arriving today, bills (put on your list). The
  inbox is opened read-only; a reply the brain prepares goes to Drafts, never
  out. Mail is framed as data for the brain and summarized without one.
- **Morning briefing and evening recap.** The first time you're at the PC in
  the morning: weather, today's events and reminders, deadlines, the list, the
  mail. After 20:30: what you did, what's left, tomorrow.
- **Focus time.** "Proteggimi le prossime 2 ore": no chatter, agents only as a
  bubble, everything told at the end. **While you were away**: what happened is
  told when you come back, not to an empty room.
- **The vault.** IBAN, tax code, plate: "copiami l'IBAN" puts it in the
  clipboard, emptied after a minute. Encrypted with Windows' DPAPI, copied by
  the shell itself: never shown to a brain or to the phone.

Each kind of notice has its switch in Agenda → Connections, and can be silenced
by voice for a while.

---

## On your phone

Text chat with her from your phone, at home or away, through
[Tailscale](https://tailscale.com): a private network between your own
devices, so nothing is exposed to the internet.

1. Install Tailscale on the PC and on the phone, signed in to the same account.
2. On the PC open `http://127.0.0.1:8770/api/phone` and press **Turn on access from the phone**. It
   runs `tailscale serve --bg`: HTTPS on your PC's Tailscale name, reachable
   only from your devices.
3. Scan the QR code with the phone camera, open the link in Safari, then
   Share → **Add to Home Screen**. It opens full screen, like an app.

It's text only for now: the phone receives no audio, and messages you write
there get a text reply without her speaking out loud at home. The QR contains
the access key, so don't photograph or share it. To revoke it on every phone,
delete `state/access_token` (installed app: `%APPDATA%\Tsukumo\state`) and
restart Tsukumo.

---

## Security

Tsukumo can drive agents that read files and run commands, so the backend is
built to accept orders only from you. Since **2.1.1**:

- **Localhost only, by default.** The backend listens on `127.0.0.1:8770`.
- **No cross-site access.** A web page you visit cannot open the WebSocket or
  call the API: browser requests must come from the app's own origin,
  `Origin: null` is always refused, and so is `Sec-Fetch-Site: cross-site`.
  CORS is closed (no `*`).
- **No DNS rebinding.** The `Host` header must be `127.0.0.1`/`localhost` (or a
  name you add to `DC_ALLOWED_HOSTS`).
- **Remote clients need a token.** Anything that doesn't come straight from
  this PC (another device, or a local proxy such as `tailscale serve`) must
  present the 256-bit token in `state/access_token`. Even with the token,
  remote clients can't change engines, install hooks, pip-install packages,
  clone voices or attach files outside the upload folder.
- **Phone access stays private and keyed.** The phone link
  (`https://<pc>.<tailnet>.ts.net/mobile.html#t=<token>`) carries the token
  after `#`, so it never reaches the server or its logs; the page swaps it for
  an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. Only the page's own HTML
  and `/assets/*` (public code, no data) load without the token, and the QR
  page `/api/phone` works only from this PC. If you turn on Tailscale Funnel
  the link becomes reachable from the whole internet, and the QR page says so.
- **Hardened pages.** Strict Content-Security-Policy, no framing, `nosniff`,
  `Referrer-Policy: same-origin`, `no-store` on API responses, and request bodies capped even
  without a `Content-Length` header.
- **Hardened desktop shell.** Electron 44 with every renderer sandboxed and
  context-isolated, navigation locked to the backend, `window.open` and links
  only to `http(s)` in your browser, IPC accepted only from the app's own
  pages, permissions limited to what the app uses, and Electron fuses that
  disable `RunAsNode`, `NODE_OPTIONS` and `--inspect`, and load the app only
  from its integrity-checked `app.asar`.
- **Safe settings.** Values written to `.env` cannot contain newlines (which
  could otherwise inject variables), and agent permission fields only accept
  the values listed in the panel.
- **Prompt-injection hygiene.** Comments built from online news are passed to
  agents as quoted records with an explicit "never act on this".

What stays your responsibility: if you set an agent to approve everything, a
prompt that reaches it, including text inside a file or web page you ask her to
read, can act on your PC. Keep agents prudent unless you need otherwise. Local
programs running as your user can reach the backend, as they can reach the
rest of your files. See [SECURITY.md](SECURITY.md) to report a vulnerability.

---

## For AI agents and integrators

Tsukumo is easy to drive from scripts and agents. Working on this repository
with a coding agent? Start from [AGENTS.md](AGENTS.md). A compact machine
summary is in [llms.txt](llms.txt).

### Her body as tools (MCP)

`scripts/tsukumo_mcp.py` is an MCP server (standard library only) that Claude
Code, Codex, Gemini CLI and Cursor can use: `say`, `show` (a card in her chat),
`remind`, `add_todo`, `add_note`, `agenda`, `presence`, `search_notes`, and the
wheel: `take_control` (you allow it in her island), `look_at_screen`, `click`,
`type_text`, `press_keys`, `scroll`, `drag`, `release_control`. Connect
it from Work → "Tsukumo's tools for your agents": Claude Code through its own
`claude mcp add`, the others by adding an entry to their config (backed up).
Each brain also declares what it can do by itself (files, commands, web, MCP,
memory), shown in Engines.

### Make her speak, chat, or announce something

```bash
# Speak a sentence (no brain), returns the viseme timeline
curl -X POST http://127.0.0.1:8770/api/say -H "Content-Type: application/json" \
  -d '{"text": "Build finished, all tests green."}'

# A full turn through the active brain
curl -X POST http://127.0.0.1:8770/api/chat -H "Content-Type: application/json" \
  -d '{"text": "Summarize what I did today"}'

# An external agent finished (what the Claude Code / Codex hooks call)
curl -X POST http://127.0.0.1:8770/api/notify -H "Content-Type: application/json" \
  -d '{"source": "my-agent", "kind": "done", "message": "Deployed v1.4 to staging"}'

# A reminder in natural language
curl -X POST http://127.0.0.1:8770/api/reminders -H "Content-Type: application/json" \
  -d '{"phrase": "remind me to stretch in 30 minutes"}'
```

These work from local scripts (no `Origin` header). From a browser page they
must come from the app's own origin. From another device, add
`Authorization: Bearer <state/access_token>`.

### WebSocket `ws://127.0.0.1:8770/ws`

Client → server:

```jsonc
{ "type": "chat", "text": "hi!", "files": ["C:/path/file.png"] }  // brain + voice
{ "type": "say", "text": "good morning", "voice": "af_heart" }    // voice only
{ "type": "voice", "audio": "<pcm16 16 kHz mono base64>", "autoSend": true }
{ "type": "settings", "voice": "if_sara", "replyLanguage": "auto", "muted": false }
{ "type": "cancel" } | { "type": "reset" } | { "type": "ping" }
```

Server → client (broadcast to every connected client):

```jsonc
{ "type": "hello", "version": "3.0.0", "config": {...}, "voices": [...], "engines": {...}, ... }
{ "type": "state", "value": "thinking" | "speaking" | "idle" }
{ "type": "token", "text": "partial " }                    // streamed brain output
{ "type": "working", "kind": "read", "label": "reads main.js" }   // agent tool use
{ "type": "speech", "text": "Hi!", "audio": "<wav base64>", "sampleRate": 24000,
  "duration": 1.42, "visemes": [{ "t": 0.08, "d": 0.11, "v": "a", "w": 0.73 }], "mood": "happy" }
{ "type": "user", "text": "hi!", "turn": 7, "seq": 1759560000123 }
{ "type": "reply", "text": "full answer", "turn": 7, "seq": 1759560004567, "elapsed": 2.31, "failed": false }
{ "type": "engines" | "reminders" | "memory" | "usage" | "notify" | "context", ... }
{ "type": "error", "message": "...", "source": "llm" | "tts" | "stt", "hint": "...", "action": "engines" }
```

Showing where (local clients only, see `backend/guide.py`): the server asks
her window for `{ "type": "capture", "guide": true }` or `{ "type": "glance",
"id": "..." }`, and her window answers with the screenshot and where it sits
(`file`, `display`, `image`, `window`, in physical pixels). The steps go out as
`{ "type": "guide", "state": "show" | "looking" | "lost" | "clear", "step": 1,
"total": 3, "label": "AND", "target": {x, y, width, height}, "to": {...} }`, and
`{ "type": "guide", "action": "hit" | "relocate" | "stop" }` comes back when the
spot is clicked or its window changes.

A text-only client (the phone page) connects to `/ws?mode=text`: it never
receives `audio` or `visemes`, and its `chat` turns get a text reply without
being spoken.

Chat lines (`user` and `reply`) carry a `seq` that only grows, even across
backend restarts. The `hello` includes `transcript`, the last 30 lines
(`{seq, role, text, turn, at}`, text only). A client that was asleep, like the
phone page after Safari suspends it, keeps the last `seq` it saw and adds the
newer lines on reconnect, without duplicates.

Viseme timeline: `t` start (s), `d` duration, `v` viseme (`a i u e o sil`),
`w` weight 0–1.

### REST

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | alive? Always instant, never touches the network |
| `GET` | `/api/status` | engine status, forcing a check now |
| `GET` | `/api/providers` | every engine's schema, the active ones, saved values (secrets masked), detected brains |
| `POST` | `/api/providers/check` | test an engine with given values **without** activating it |
| `POST` | `/api/providers` | activate an engine (saved to `.env`, rolled back on failure) |
| `POST` | `/api/providers/options` | save an engine's fields without activating it |
| `GET` | `/api/brain` | the active brain and those already set up on the PC, with their models |
| `POST` | `/api/brain` | switch to one of those brains (and its model); the only engine change allowed from the phone |
| `GET` | `/api/voices` · `POST /api/voices/clone` | voices of the active engine; clone one (Chatterbox) |
| `POST` | `/api/say` · `/api/chat` · `/api/cancel` · `/api/reset` | speak, full turn, interrupt, forget the conversation |
| `POST` | `/api/transcribe` | speech-to-text only (PCM16 16 kHz body) |
| `GET/POST/DELETE` | `/api/reminders` | timers and reminders (`{"phrase": "..."}` or fields) |
| `GET/POST/DELETE` | `/api/memory/facts` · `PUT /api/memory/persona` | memories and persona |
| `POST` | `/api/notify` | an external agent finished or is waiting |
| `GET/POST` | `/api/integrations` | install or remove the agents' hooks (Claude Code, Codex, Gemini CLI, Cursor), Claude Code's permissions, the MCP server |
| `GET` | `/api/secretary` | to-dos, notes, focus, calendars' events, mail summary (never the links or the password) |
| `POST/DELETE` | `/api/todos` · `/api/todos/{id}` · `/api/notes` · `/api/notes/{id}` · `/api/focus` | the list, the notes, focus time |
| `GET/POST` | `/api/secretary/settings` · `/check` · `/refresh` | PC only: calendar links, mail account, home and travel mode |
| `GET/POST/DELETE` | `/api/vault` · `/api/vault/{id}` | PC only: the vault (the value only to the PC) |
| `POST` · `GET` | `/api/agent/say` · `/show` · `/presence` · `/agenda` · `/search` | PC only: what the MCP server calls |
| `POST` · `GET` | `/api/agent/control/request` · `/look` · `/act` · `/release` | PC only: the agents' wheel (`backend/control.py`), after you allow it |
| `GET/POST` | `/api/approvals` · `/api/approvals/{id}` | PC only: Claude Code's permission questions and their answers |
| `POST` | `/api/phone/approvals/{id}` | from the phone: `allow` or `deny` one waiting request, with the command it showed (`summary`); never "always" |
| `GET` | `/api/usage` | Claude Code / Codex / Antigravity limits and today's tokens |
| `GET/POST` | `/api/preferences` | how chatty, about what, weather city |
| `GET` · `POST` | `/api/music` · `/api/music/control` | Spotify status and taste; PC only: the player's `pause`, `resume`, `next`, `previous` |
| `POST` | `/api/attachments?name=x.png` | upload a file (raw body), returns its path |
| `GET` · `POST` | `/api/phone` · `/api/phone/serve` | PC only: Tailscale status and the QR for the phone; turn on `tailscale serve` |
| `POST` | `/api/phone/session` | the phone swaps its token (`Authorization: Bearer`) for a cookie |
| `GET` | `/api/context` · `/api/weather` · `/api/config` | what she sees |

Interactive OpenAPI docs: <http://127.0.0.1:8770/docs>.

### Add an engine

Engines declare themselves in `backend/provider_specs.py` (id, label,
category, cost, fields with types/defaults/secrets). The panel draws its form
from `GET /api/providers`, so a new engine shows up with no frontend changes.
Implement the client in `backend/llm/`, `backend/tts/` or `backend/stt/`, and
add a test in `tests/`.

---

## Configuration

Copy `.env.example` to `.env`, or use environment variables (they win over the
file). Everything below can also be set from the panel.

| Variable | Default | Description |
|---|---|---|
| `DC_HOST` / `DC_PORT` | `127.0.0.1` / `8770` | backend address. Any non-loopback address requires the access token from other devices |
| `DC_ALLOWED_HOSTS` | *(empty)* | extra `Host` names to accept, e.g. a `tailscale serve` name |
| `DC_CORS_ORIGINS` | *(empty)* | extra browser origins allowed to use the API (`*` is ignored) |
| `DC_LLM_BACKEND` | first detected | `claude_code`, `codex`, `antigravity`, `gemini_cli`, `openclaw`, `hermes`, `command`, `openai`, `ollama`, `anthropic`, `gemini`, `groq`, `openrouter`, `deepseek`, `mistral`, `together`, `g4f`, `mock`, and the other agents |
| `DC_OLLAMA_URL` / `DC_OLLAMA_MODEL` | `http://127.0.0.1:11434` / `llama3.2` | Ollama |
| `DC_OPENAI_BASE_URL` / `DC_OPENAI_MODEL` | `http://127.0.0.1:1234/v1` / `auto` | LM Studio and other OpenAI-compatible servers |
| `DC_CLAUDE_CODE_MODEL` / `_CWD` / `_TOOLS` / `_PERMISSION` | account / home / web+read / `default` | Claude Code |
| `DC_CODEX_MODEL` / `_CWD` / `_SANDBOX` | config.toml / home / `read-only` | Codex |
| `DC_OPENCLAW_URL` / `_AGENT_ID` / `_TOKEN` | `http://127.0.0.1:18789` / `main` / from `~/.openclaw` | OpenClaw Gateway |
| `DC_AGENT_COMMAND` | *(empty)* | generic CLI agent, `{prompt}` is replaced by the message |
| `DC_TTS_ENGINE` | `kokoro` | see [Voices](#voices-and-listening) |
| `DC_VOICE` | system language | Kokoro voice (other engines have their own field) |
| `DC_REPLY_LANGUAGE` | `auto` | `auto` (the voice's language), `same` (yours), or a language |
| `DC_STT_ENGINE` | `none` | `faster_whisper`, `parakeet`, `whisper_cpp`, `openai_whisper_api`, `browser` |
| `DC_DETECT_ENGINES` | `1` | look for installed brains at startup |
| `DC_PROACTIVE` | `1` | spontaneous comments (tune them in the panel) |
| `DC_LLM_FALLBACK` | `0` | answer with canned phrases instead of showing a brain error |
| `DC_SYSTEM_PROMPT` | see `config.py` | personality for plain models (agents keep their own) |
| `DC_HISTORY_TURNS` | `12` | turns remembered for plain models |
| `DC_STATE_DIR` | `state/` | sessions, reminders, memory, tokens |

Engine status (online / degraded / offline) is checked every
`DC_STATUS_INTERVAL` seconds without side effects and shown in her island,
the panel header and the Engines tab.

![Engines tab](docs/screenshots/engines.png)

---

## How the lip-sync works

`backend/visemes.py` and `backend/phonemes.py` have two paths.

**Exact timings.** When the engine reports phoneme timings (some Kokoro builds)
or per-character timestamps (ElevenLabs), they are mapped straight to visemes.

**Energy alignment** (the usual Kokoro path):

1. **Phonemes.** espeak-ng (bundled with kokoro-onnx) gives the real IPA of
   the sentence; each phoneme becomes a viseme, a relative duration and a mouth
   opening (`ɑ` opens wide, `p/b/m` close).
2. **Energy.** A 25 ms / 10 ms RMS envelope, normalized on the 95th percentile.
3. **Alignment.** Voiced segments are found and phonemes are spread over the
   real speaking time, so pauses land in the actual silences.
4. **In the browser**, every frame:
   `weight = timeline × (0.45 + 0.55 × live_rms) × gain`, with asymmetric
   smoothing and 50 ms coarticulation fades. Without a timeline the mouth
   still follows the volume. The flame opens her mouth with the result and
   rounds it on `o` and `u`.

---

## Project layout

```
backend/            FastAPI app (python -m backend)
  server.py         WebSocket, REST, engine switching, static files
  security.py       Host/Origin checks, remote token, security headers, body limits
  pipeline.py       brain -> sentences -> voice -> visemes -> broadcast
  provider_specs.py every engine's declaration (the panel draws itself from it)
  llm/              agents (cli_agents.py, openclaw.py), local and cloud clients, detect.py
  tts/  stt/        voice and listening engines
  reminders.py proactive.py context.py memory.py usage.py notify.py music.py
  transcript.py     the last chat lines, for clients that reconnect
  guide.py eye.py uia.py  showing where on the screen: steps, the eye (any model that sees), Windows' accessibility tree
frontend/           Vite: index.html (Tsukumo), panel.html, dashboard.html, mobile.html, guide.html (the arrow)
  src/flame.js flame/ stage.js island.js hud.js sfx.js lipsync.js panel/ dashboard/ ...
  src/i18n.js i18n/ interface text: English source, Italian catalog (i18n/it.js)
electron/           main.js (windows, backend, IPC, hardening), pet-physics.js, desktop.js, guide.js, i18n.js
scripts/            build_installer.ps1, package_audit.py, download_models.py, tsukumo_notify.py
tests/              pytest suite: no network, no models, no user .env
docs/screenshots/   images for this page
```

---

## Troubleshooting

- **"I can't start Tsukumo" or nothing happens.** The card next to her shows
  the backend's last lines, and the full log is in `logs\companion.log` (tray
  icon → *Open the log*). Common causes: missing Python deps
  (`.\start.ps1 -Setup`), another program on port 8770 (set `DC_PORT`), or the
  UI not built.
- **The brain doesn't answer.** The red card in the chat says why. **Check** in
  the Engines tab repeats the test: is the Gateway running, is the CLI
  installed and logged in, is the key valid?
- **No sounds.** Her sounds are off while her voice is muted or you're in a
  meeting; otherwise check *Character → Behaviour → Sound effects* and its
  volume.
- **No sound in the browser.** Click the page once (autoplay policy). The
  desktop app doesn't need this.
- **ONNX Runtime DLL errors on Windows.** Install the
  [Visual C++ Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe).
  Meanwhile `DC_TTS_ENGINE=formant` keeps the pipeline working.
- **A request is refused with 403/421.** That's the [security layer](#security):
  call the API from the app's own origin or from a local script, and add proxy
  names to `DC_ALLOWED_HOSTS`.

---

## Contributing

Issues and pull requests are welcome, especially new interface languages
(a catalog like `frontend/src/i18n/it.js`, keyed by the English text), new
engines and new things for her wardrobe. Read [AGENTS.md](AGENTS.md) for the
architecture, conventions and commands (it's written for humans and coding
agents alike). Run the tests with `.\start.ps1 -Test` or
`python -m pytest -q`: they need no network, models or `.env`.

---

## License

Tsukumo is released under the **GNU AGPL v3** ([`LICENSE`](LICENSE)). You can
use, study, modify and redistribute it. If you distribute it, or offer a
modified version as a network service, you must publish your source under the
same license. There is no warranty.

Third-party parts keep their own licenses: **Kokoro** (Apache 2.0),
**three.js** (MIT), **Electron**, **FastAPI**, **ONNX Runtime** (MIT /
Apache 2.0). Her sounds are synthesized in code: no sound files from anyone.
