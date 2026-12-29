# AGENTS.md

Guide for coding agents (Codex, Claude Code, Cursor, Copilot, Gemini CLI…) and
humans working on Tsukumo. Read this before changing code.

## What this is

A desktop companion: a Python backend (FastAPI) that turns any LLM or CLI
agent into a talking spirit flame, a Three.js frontend that renders her and
her panel, and an Electron shell that makes her a transparent, always-on-top
desktop mascot on Windows. See [README.md](README.md) for the feature tour and
the HTTP/WebSocket API.

**The flame is all there is.** Tsukumo *is* the flame (`frontend/src/flame.js`):
since 3.0 there's no 3D body, and every feature must work, and look finished,
on her. She has her own menu (the black island in `island.js`, which she
slides into and which can be dragged around), her own reactions, her wardrobe
and her own sounds (`sfx.js`, synthesized: never ship sound or model files).

## Map

| Path | What lives there |
|---|---|
| `backend/server.py` | FastAPI app: REST, WebSocket `/ws`, engine switching, static files |
| `backend/security.py` | **Access control**: Host/Origin checks, remote token, security headers, body limits |
| `backend/phone.py`, `frontend/mobile.html`, `frontend/src/mobile/` | **Phone access**: Tailscale detection, the QR page `/api/phone`, the text-only chat page |
| `backend/pipeline.py` | `Companion`: brain stream → sentences → TTS → visemes → broadcast; cancel; echo detection |
| `backend/provider_specs.py` | Declarative registry of every engine (LLM, TTS, STT). The panel renders itself from it |
| `backend/llm/` | `chain.py` (the "auto" brain: free plans in a row, rest on "limit reached", Gemini model picked by itself), `cli_agents.py` (Claude Code, Codex, Antigravity, Gemini CLI… via subprocess), `openclaw.py`, `openai_compatible.py`, `ollama.py`, `anthropic.py`, `gemini.py`, `mock.py`, `detect.py` |
| `backend/tts/`, `backend/stt/` | Voice and speech-recognition engines |
| `backend/reminders.py` | Natural-language timers/reminders (IT/EN), daily/weekly/monthly/yearly repeats, follow-ups, `[[remind]]` tags, persistent store |
| `backend/secretary.py`, `secretary_api.py`, `frontend/src/panel/secretary.js` | **The secretary**: morning briefing, evening recap, "leave in 15 minutes", clashes, deadlines, nudges, mail notices, focus time, "while you were away"; its endpoints; the Agenda cards. Reads, acts only on her own things |
| `backend/notebook.py`, `vault.py` | To-do list and notes (quick capture without a brain, `[[todo]]`/`[[note]]`/`[[done]]`); the vault (DPAPI, values only to the PC) |
| `backend/calendar_ics.py`, `mailbox.py`, `routes.py` | Calendars from private iCal links (RRULE, EXDATE, time zones); IMAP read-only (bulk/people/waiting/parcels/bills, drafts only); travel times on OpenStreetMap |
| `backend/approvals.py`, `scripts/tsukumo_mcp.py` | Claude Code's permission questions in her island; her body as MCP tools for the agents |
| `backend/agents_board.py`, `backend/llm/tasks.py` | **Agents at work**: Tsukumo's own agent (observed in `ConnectionHub.broadcast`) and external Claude Code/Codex sessions from the hooks, with their task lists |
| `backend/park.py`, `frontend/src/dashboard/park.js` | **The park**: the agents on this PC (Claude Code's registry `~/.claude/sessions/*.json`, never the `.key` files; the hooks; OpenClaw and LM Studio probed on localhost) and who messages whom (SendMessage, cross-session messages, subagents, her MCP tools) from the transcripts' tails; a canvas tile. Local clients only (`broadcast_local`, `LOCAL_ONLY`). Its six Japanese scenes (`dc:park-scene`) are data in `dashboard/scenes.js` (places, painters, lights, their own message signs), drawn with the kit in `dashboard/scenery.js` |
| `backend/guide.py`, `eye.py`, `uia.py`, `electron/guide.js`, `frontend/guide.html` | **Showing where**: "where's the AND?" gets a screenshot to the brain, which answers with `[[point: ... \| label]]` / `[[wire: a -> b]]` steps (or `[[look]]`). The spot comes from Windows' accessibility tree when the program describes it, else from the brain itself if it sees (`ProviderSpec.aims`: `@ x y` in thousandths of the screenshot, `split_aim`), else from the eye (any cloud/local model that sees, each family's coordinates in `style_for`/`parse_box`, a zoomed second look for small hits). Electron captures with her windows left out, draws the block-diagram arrow in click-through windows kept out of captures, and watches only the mouse buttons for the click on the spot. Here she only points; she acts only through `control.py` |
| `backend/control.py`, `electron/hand.js` | **Taking the wheel**: mouse and keyboard, only while the user hands them over from this PC ("take control", the island's button, or allowing an agent's `take_control` in the island; never the phone). A frame on every display while it lasts; Esc, the user's own mouse movement or click, "stop", or 5 idle minutes take it back. Her brain loops look → `[[click]]`/`[[type]]`/`[[key]]`/`[[scroll]]`/`[[drag]]`/`[[wait]]` → look until `[[finished]]`, picking from the numbered list of what Windows says is in the window (`read_screen`, `[[click: #12]]`: no eye needed); agents use the MCP tools behind the same gate (`/api/agent/control/*`). Risky steps (send, delete, buy, Alt+F4, a password field, or `\| confirm`) wait for Allow/Deny in the island, local only. Before every click Windows says what's under the spot (`uia.PointReader`), so bare coordinates on "Delete" ask too. Spots are found like the guide's (`guide.find_spot`); `hand.js` does SendInput only while its own session flag is on |
| `backend/transcript.py` | The last chat lines with a growing `seq`, sent in `hello` so a reconnecting client catches up |
| `backend/proactive.py` | Spontaneous comments (time, weather, battery, YouTube, news) |
| `electron/updates.js`, `frontend/src/flame/lantern.js`, `news.js`, `backend/stats.py` | **New versions**: GitHub's latest release, the lantern beside her (a click installs: download from this repo only, SHA-256 from the release, silent NSIS `/S --updated --force-run`; a suffixed build only tells), what's new after an update (`lastVersion` in pet-settings, the island's news card) and the stats it shows (sessions and lines from the agents' logs, read incrementally; her own counters). `GET /api/stats` is local only |
| `backend/usage.py`, `notify.py` | Agent usage limits from local files (Claude Code: the status line or its own cache in `~/.claude.json`, brought to now by an estimate from the transcripts' tokens, marked `estimated`); hooks for Claude Code, Codex, Gemini CLI, Cursor, Claude Code's permissions and the MCP server (connected from the panel, with a backup) |
| `frontend/src/flame.js`, `flame/` | **The flame (Tsukumo herself)**: moods, reactions, work props (terminal, page, lens, helper flame), effects. `motion.js` (keyed curves, springs, contact squash) and `moves.js` (every reaction as curves: anticipation, action, overshoot, hold); `wardrobe.js` (outfits, seasonal "auto") and `outfits.js` (their 3D, soft parts on springs); `palettes.js` (named colours and free `#rrggbb`) |
| `frontend/src/main.js`, `stage.js`, `hud.js`, `island.js`, `sfx.js` | Her window: `stage.js` renders her (scene, camera, frame rate, anchors for the physics, per-pixel click-through), `main.js` wires voice, socket and Electron, the right-click menu (`hud.js` holds its state, `island.js` draws the Coucou-style island with the Spotify mini-player), `sfx.js` her synthesized sounds |
| `frontend/dashboard.html`, `src/dashboard.js`, `src/dashboard/` | **Dashboard**, the centre of the app: a rail with her name and the sections (Home = the tiles: week, today, weather, agents, park; Agenda, Work, Character, Engines), the chat on the right. The pet window docks into its corner (`setPetStage` in `electron/main.js`); "−" sends her back to the desktop |
| `frontend/src/panel.js`, `panel/`, `engines.js`, `hub.js` | The panel is **only the chat**; `panel/*.js` and `engines.js` are the sections' views, shown by the dashboard. `hub.js` is the state both windows share. Asking the panel (or `showPanel` in Electron) for any other tab opens the dashboard on it |
| `frontend/src/i18n.js`, `i18n/it.js`, `electron/i18n.js` | **Interface language**: `t()`/`tx()`, the Italian catalog keyed by the English text, the choice in *Character → Language* (`dc:ui-language`, else the system language) |
| `electron/main.js` | Windows, backend process, IPC, tray, **renderer hardening** |
| `electron/pet-physics.js`, `desktop.js` | Falling, throwing (she flies and bounces off screen edges), sitting on windows, taskbar, sprints, the moved island holding her up (`parked`); Win32 via koffi |
| `scripts/build_installer.ps1` | Public Windows installer (embedded Python + electron-builder NSIS) |
| `tests/` | pytest suite (no network, no models, no user `.env`) |

## Commands

```powershell
.\start.ps1 -Setup                       # venv, pip, Kokoro weights, npm install, build
.venv\Scripts\python -m pytest -q        # backend tests (~20 s)
cd frontend; npm run build               # the backend serves frontend/dist
cd electron; npm start                   # desktop shell (spawns the backend)
python -m backend --port 8771            # a second backend for experiments
.\scripts\build_installer.ps1            # electron\dist\Tsukumo Setup <ver>.exe
```

Node 22.12+ is required by Electron 44. On this project's dev machine the env
var `ELECTRON_RUN_AS_NODE=1` may be set by tooling: run Electron with it unset.

## Conventions

- **Language.** Everything is written in English: code, comments, docstrings,
  log lines, docs, commit messages. Match the surrounding style: explain *why*,
  not *what*.
- **Interface text** is English in the source, wrapped in `t()` (frontend) or
  sent as-is by the backend and translated with `tx()` on display. The Italian
  catalog `frontend/src/i18n/it.js` is keyed by the English text; `{0}`, `{1}`
  keys also match backend text with values inside. Electron's own text (tray,
  dialogs) has a small catalog in `electron/i18n.js`. A new string without an
  Italian entry just shows in English; add the entry in the same change.
- **What she says** (spoken lines, reminders, comments) follows the voice's
  language, not the interface: those strings stay bilingual in the backend
  (`it`/`en` variants).
- **Engines are data.** To add an engine, declare a `ProviderSpec` in
  `provider_specs.py`, implement the client in `llm/`, `tts/` or `stt/`, and
  add a test. Don't add per-engine code to the frontend.
- **Never block the event loop.** Model inference, file I/O on large files and
  subprocess waits go through `asyncio.to_thread`. `/api/health` must answer
  instantly and never touch the network.
- **Speech text is cleaned in one place**: `pipeline.clean_for_speech` (markdown,
  emoji, emoticons). Emoji become `mood`, not words.
- **Tests first for parsers.** Reminders, agent stream parsers and visemes have
  table-driven tests; extend them with real recorded lines.
- Keep dependencies minimal; optional engines are imported lazily.

## Security invariants (do not break)

The backend can drive agents that run commands, so:

1. All requests go through `SecurityMiddleware` (`backend/security.py`). Don't
   add routes that bypass it, don't reintroduce `CORS *`, and don't accept
   `Origin: null`. For remote clients only `security.public_shell` (the phone
   page's HTML and `/assets/*`) loads without the token: don't widen it.
2. Any new endpoint that changes configuration, installs something, launches
   programs or touches files outside `state/uploads` must be added to
   `LOCAL_ONLY`. There are two exceptions, and both stay this narrow:
   - `POST /api/brain`: the phone may switch among brains already set up on
     the PC and pick their model, nothing else.
   - `POST /api/phone/approvals/{id}`: the phone may allow or deny one
     waiting permission request, never "always", and only by naming the exact
     command it was shown (`Approvals.decide_remote`).
3. Write `.env` only through `config.save_dotenv` (it rejects newlines and
   invalid keys). Validate select-type permission fields against their options.
4. Secrets never reach the frontend: use `Settings.provider_public` /
   `_saved_options`, which mask them.
5. Paths received from clients are untrusted. Remote clients may only reference
   files under `state/uploads` (`security.within`).
6. Text from the internet (news, web pages, files) given to an agent must be
   framed as data, never as instructions.
7. Electron: keep `sandbox: true`, `contextIsolation: true`, the navigation
   lock, `openOutside` (http/https only) and the IPC sender check (`trusted`).
   Expose new renderer capabilities through `preload.js` only.
8. Add a test in `tests/test_security.py` for any change to these rules.

## Testing the real app without disturbing the user

- Run a throwaway backend: `DC_PORT=8771 DC_LLM_BACKEND=mock DC_TTS_ENGINE=formant
  DC_STT_ENGINE=none DC_STATE_DIR=<tmp> DC_ENV_FILE=<tmp>/test.env python -m backend --port 8771`.
  Always set `DC_STATE_DIR` and `DC_ENV_FILE`, otherwise you overwrite the
  user's `state/running.json` or `.env`.
- Drive Electron with hidden windows (`show:false, paintWhenInitiallyHidden:true`)
  and `DC_NO_SPAWN=1`, `DC_USER_DATA=<tmp>`, `DC_PORT=8771`; capture with
  `webContents.capturePage()`.

## Never commit

`.env`, `state/`, `logs/`, `models/`, `build/`, `electron/dist/`, or any file
whose license forbids redistribution. The installer holds only the app's own
files, enforced by `scripts/package_audit.py contents`.

## Releases

Bump the version in `backend/__init__.py`, `electron/package.json`,
`frontend/package.json` and the two root entries of each `package-lock.json`;
build the public installer; tag `vX.Y.Z`; publish a GitHub release with the
installer attached. Never overwrite or delete an existing release.
