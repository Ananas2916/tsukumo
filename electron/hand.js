/**
 * Her hand: the mouse and the keyboard, only while you've handed her the
 * wheel (backend/control.py).
 *
 * - `run(op)` does one input the backend asks for: a click, a drag, the
 *   wheel, a key with modifiers, some text. It refuses everything while no
 *   session is on: the backend's word alone isn't enough, the frame must be up.
 * - While a session is on a coloured frame runs along the edges of every
 *   display: four thin windows each (a window as big as the screen would look
 *   like a full-screen app), click-through and kept out of screenshots.
 * - The watch: Esc, or the cursor moving where she didn't put it, or a mouse
 *   button pressed while she isn't clicking, means you've taken it back.
 *   Only the state of Esc and of the buttons is read, and where the cursor is;
 *   nothing is kept. While the island asks you something (`asking`) the watch
 *   rests, so you can click Allow.
 *
 * Coordinates are physical pixels, like the backend's: SetCursorPos in a
 * per-monitor DPI aware process speaks them.
 */

const { BrowserWindow, screen } = require('electron');
const desktop = require('./desktop');

const WATCH_MS = 40;
/** The cursor this far from where she left it: it's yours (physical pixels). */
const MOVED_PX = 6;
/** After one of her inputs the system needs a moment to settle the cursor and the keys. */
const QUIET_MS = 180;
const GLIDE_STEPS = 10;
const GLIDE_MS = 160;
const FRAME_PX = 4;
const FRAME_COLOR = '#b98cffe6';
const MAX_TEXT = 2000;

const VK = { LBUTTON: 0x01, RBUTTON: 0x02, MBUTTON: 0x04, ESCAPE: 0x1b, RETURN: 0x0d, TAB: 0x09 };
const MOUSE = { LEFTDOWN: 0x02, LEFTUP: 0x04, RIGHTDOWN: 0x08, RIGHTUP: 0x10, WHEEL: 0x0800, HWHEEL: 0x1000 };
const KEY = { EXTENDED: 0x01, UP: 0x02, UNICODE: 0x04 };
const WHEEL_DELTA = 120;

const NAMED = {
  ctrl: 0x11, alt: 0x12, shift: 0x10, win: 0x5b,
  enter: 0x0d, tab: 0x09, esc: 0x1b, backspace: 0x08, space: 0x20, capslock: 0x14,
  delete: 0x2e, insert: 0x2d, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, printscreen: 0x2c, menu: 0x5d,
}; // prettier-ignore
/** Keys that need the "extended" flag, or Windows takes them for the numeric keypad's. */
const EXTENDED = new Set(['delete', 'insert', 'home', 'end', 'pageup', 'pagedown', 'up', 'down', 'left', 'right', 'win', 'menu']);
for (let n = 1; n <= 24; n += 1) NAMED[`f${n}`] = 0x6f + n;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const alive = (win) => win && !win.isDestroyed();

/** A key name (as backend/control.py writes them) -> [virtual key, extended]. */
function vkOf(name) {
  if (NAMED[name] !== undefined) return [NAMED[name], EXTENDED.has(name)];
  if (/^[a-z0-9]$/.test(name)) return [name.toUpperCase().charCodeAt(0), false];
  if (name.length === 1) {
    const vk = desktop.vkOfChar(name);
    if (vk > 0) return [vk, false];
  }
  return null;
}

function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= 100000 ? Math.round(number) : null;
}

class Hand {
  /**
   * @param {{onEvent: (event: {action: 'stop' | 'taken'}) => void}} options
   */
  constructor({ onEvent }) {
    this.onEvent = onEvent;
    this.on = false;
    this.asking = false;
    this.acting = 0;
    this.quietUntil = 0;
    this.expected = null;
    this.timer = null;
    this.frames = [];
    this.expires = 0;
    this.idleMs = 0;
  }

  get available() {
    return desktop.available();
  }

  /** She's pressing keys right now (or just did): the push-to-talk watch looks away. */
  busy() {
    return this.on && (this.acting > 0 || Date.now() < this.quietUntil);
  }

  // ------------------------------------------------------------ the session
  /** From the backend: `{state: 'on' | 'asking' | 'off', idle}`. */
  setState(message) {
    const state = message?.state;
    if (state === 'off') return this.stop();
    if (state !== 'on' && state !== 'asking') return;
    this.asking = state === 'asking';
    this.idleMs = Math.max(30, Math.min(3600, Number(message.idle) || 300)) * 1000;
    this.expires = Date.now() + this.idleMs;
    if (!this.on) {
      this.on = true;
      // Until her first move you may still click and type (the chat, to tell her
      // the task): only Esc takes it back. From her first move on, your mouse does too.
      this.started = false;
      this.showFrame();
      this.timer = setInterval(() => this.watch(), WATCH_MS);
    }
    // Back from a question: wherever you left the cursor is the new "where she left it".
    this.expected = desktop.cursorPosition();
  }

  stop() {
    this.on = false;
    this.asking = false;
    clearInterval(this.timer);
    this.timer = null;
    this.hideFrame();
  }

  watch() {
    if (!this.on) return;
    // Her own idle clock, in case the backend goes quiet: the frame never outlives a session.
    if (Date.now() > this.expires + 15000) {
      this.stop();
      return;
    }
    if (this.acting || this.asking || Date.now() < this.quietUntil) return;
    let taken = desktop.keyDown(VK.ESCAPE);
    if (!this.started) {
      if (taken) {
        this.stop();
        this.onEvent({ action: 'taken' });
      }
      return;
    }
    if (!taken) taken = desktop.keyDown(VK.LBUTTON) || desktop.keyDown(VK.RBUTTON) || desktop.keyDown(VK.MBUTTON);
    if (!taken && this.expected) {
      const now = desktop.cursorPosition();
      taken = Boolean(now) && Math.hypot(now.x - this.expected.x, now.y - this.expected.y) > MOVED_PX;
    }
    if (taken) {
      this.stop();
      this.onEvent({ action: 'taken' });
    }
  }

  // ------------------------------------------------------------ the frame
  showFrame() {
    this.hideFrame();
    for (const display of screen.getAllDisplays()) {
      const { x, y, width, height } = display.bounds;
      const edges = [
        { x, y, width, height: FRAME_PX },
        { x, y: y + height - FRAME_PX, width, height: FRAME_PX },
        { x, y, width: FRAME_PX, height },
        { x: x + width - FRAME_PX, y, width: FRAME_PX, height },
      ];
      for (const bounds of edges) {
        const win = new BrowserWindow({
          ...bounds,
          frame: false,
          resizable: false,
          movable: false,
          focusable: false,
          skipTaskbar: true,
          hasShadow: false,
          show: false,
          backgroundColor: FRAME_COLOR,
          webPreferences: { sandbox: true, contextIsolation: true, javascript: false },
        });
        win.setIgnoreMouseEvents(true);
        win.setAlwaysOnTop(true, 'screen-saver');
        // Never in her screenshots, nor in anyone's screen share.
        win.setContentProtection(true);
        win.setBounds(bounds);
        win.showInactive();
        this.frames.push(win);
      }
    }
    this.keepOnTop();
  }

  hideFrame() {
    for (const win of this.frames) if (alive(win)) win.destroy();
    this.frames = [];
  }

  windows() {
    return this.frames.filter(alive);
  }

  /** Above the other "always on top" windows too: asking Electron again for what it already is does nothing. */
  keepOnTop() {
    for (const win of this.windows()) desktop.keepOnTop(desktop.handleOf(win));
  }

  // ------------------------------------------------------------ one input
  /** One of the backend's inputs; throws with the reason if it can't. */
  async run(op) {
    this.started = true;
    if (!this.on) throw new Error('no control session');
    if (!this.available) throw new Error('mouse and keyboard unavailable');
    if (this.asking) throw new Error('waiting for the user');
    this.acting += 1;
    try {
      switch (op?.op) {
        case 'click':
          return await this.click(op);
        case 'drag':
          return await this.drag(op);
        case 'scroll':
          return await this.scroll(op);
        case 'key':
          return this.keys(op.keys);
        case 'type':
          return await this.type(op.text);
        default:
          throw new Error(`unknown input: ${op?.op}`);
      }
    } finally {
      this.acting -= 1;
      this.quietUntil = Date.now() + QUIET_MS;
      this.expected = desktop.cursorPosition();
      this.expires = Date.now() + this.idleMs;
    }
  }

  point(x, y) {
    const px = finite(x);
    const py = finite(y);
    if (px === null || py === null) throw new Error('bad coordinates');
    const inside = screen.getAllDisplays().some((display) => {
      const b = screen.dipToScreenRect(null, display.bounds);
      return px >= b.x && px < b.x + b.width && py >= b.y && py < b.y + b.height;
    });
    if (!inside) throw new Error('outside the screens');
    return { x: px, y: py };
  }

  /** The cursor slides there instead of jumping: you see where she's going. */
  async glide(to) {
    const from = desktop.cursorPosition() ?? to;
    for (let step = 1; step <= GLIDE_STEPS; step += 1) {
      const t = step / GLIDE_STEPS;
      const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      desktop.setCursor(from.x + (to.x - from.x) * ease, from.y + (to.y - from.y) * ease);
      await sleep(GLIDE_MS / GLIDE_STEPS);
    }
    desktop.setCursor(to.x, to.y);
  }

  async click(op) {
    const to = this.point(op.x, op.y);
    const right = op.button === 'right';
    const count = op.count === 2 ? 2 : 1;
    await this.glide(to);
    for (let n = 0; n < count; n += 1) {
      desktop.mouseEvent(right ? MOUSE.RIGHTDOWN : MOUSE.LEFTDOWN);
      await sleep(30);
      desktop.mouseEvent(right ? MOUSE.RIGHTUP : MOUSE.LEFTUP);
      if (count === 2) await sleep(60);
    }
    return true;
  }

  async drag(op) {
    const from = this.point(op.x, op.y);
    const to = this.point(op.x2, op.y2);
    await this.glide(from);
    desktop.mouseEvent(MOUSE.LEFTDOWN);
    try {
      await sleep(80);
      await this.glide(to);
      await sleep(80);
    } finally {
      desktop.mouseEvent(MOUSE.LEFTUP);
    }
    return true;
  }

  async scroll(op) {
    if (op.x !== undefined && op.y !== undefined) await this.glide(this.point(op.x, op.y));
    const dy = Math.max(-30, Math.min(30, finite(op.dy) ?? 0));
    const dx = Math.max(-30, Math.min(30, finite(op.dx) ?? 0));
    // The wheel: positive is up/right for Windows, "down" for us is positive dy.
    for (let n = 0; n < Math.abs(dy); n += 1) {
      desktop.mouseEvent(MOUSE.WHEEL, dy > 0 ? -WHEEL_DELTA : WHEEL_DELTA);
      await sleep(25);
    }
    for (let n = 0; n < Math.abs(dx); n += 1) {
      desktop.mouseEvent(MOUSE.HWHEEL, dx > 0 ? WHEEL_DELTA : -WHEEL_DELTA);
      await sleep(25);
    }
    return true;
  }

  keys(names) {
    if (!Array.isArray(names) || !names.length || names.length > 4) throw new Error('bad keys');
    const keys = names.map((name) => {
      const found = vkOf(String(name).toLowerCase());
      if (!found) throw new Error(`unknown key: ${name}`);
      return found;
    });
    for (const [vk, extended] of keys) desktop.keyEvent(vk, 0, extended ? KEY.EXTENDED : 0);
    for (const [vk, extended] of [...keys].reverse()) desktop.keyEvent(vk, 0, KEY.UP | (extended ? KEY.EXTENDED : 0));
    return true;
  }

  async type(text) {
    if (typeof text !== 'string' || !text || text.length > MAX_TEXT) throw new Error('bad text');
    for (const char of text.replace(/\r\n?/g, '\n')) {
      if (!this.on) throw new Error('control was taken back');
      if (char === '\n' || char === '\t') {
        const vk = char === '\n' ? VK.RETURN : VK.TAB;
        desktop.keyEvent(vk, 0, 0);
        desktop.keyEvent(vk, 0, KEY.UP);
      } else {
        // Any character, whatever the keyboard layout: one UTF-16 unit at a time.
        for (let i = 0; i < char.length; i += 1) {
          const unit = char.charCodeAt(i);
          desktop.keyEvent(0, unit, KEY.UNICODE);
          desktop.keyEvent(0, unit, KEY.UNICODE | KEY.UP);
        }
      }
      await sleep(8);
    }
    return true;
  }
}

module.exports = { Hand, vkOf };
