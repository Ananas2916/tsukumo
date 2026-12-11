// "Make me smarter": the free Google key, in thirty seconds and no typing.
//
// The friend taps "Open Google", signs in, presses "Create API key" and
// "Copy", and comes back: when the window gets the focus again Electron's
// main process looks at the clipboard, takes the key only if it's shaped like
// one, saves it in the backend and empties the clipboard (electron/main.js,
// pet:google-key). The page never sees the key. Pasting by hand works too.
// Then the brain chain (backend/llm/chain.py) uses Gemini first, by itself.

import { apiUrl } from '../config.js';
import { el } from '../dom.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';

const KEY = /^\s*(AIza[0-9A-Za-z_-]{35})\s*$/;
const STUDIO = 'https://aistudio.google.com/apikey';

async function post(path, body) {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { ok: response.ok, data: await response.json().catch(() => ({})) };
}

/** Is a Gemini key already saved? (only whether, never the key: it's masked) */
export async function googleConnected() {
  try {
    const data = await (await fetch(apiUrl('/api/brain/chain'))).json();
    return Boolean(data.links?.find((link) => link.id === 'gemini' && link.state !== 'missing'));
  } catch {
    return false;
  }
}

/**
 * The "Connect Google" block.
 * @param {(connected: boolean) => void} [onChange] called when a key is saved and checked
 */
export function googleConnect(onChange) {
  const status = el('p', { class: 'welcome-status', role: 'status' });
  const paste = el('input', {
    class: 'field-input',
    type: 'password',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: t('…or paste the key here'),
  });
  let busy = false;

  const checked = async () => {
    status.textContent = t('Checking it with Google…');
    const { data } = await post('/api/providers/check', { kind: 'llm', provider: 'gemini', options: {} });
    if (data.ok) {
      status.textContent = t("Got it! I'm smarter now");
      onChange?.(true);
    } else {
      status.textContent = t("Hmm, Google didn't take that key. Try copying it again?");
    }
  };

  const fromClipboard = async () => {
    if (busy || !window.companion?.takeGoogleKey) return;
    busy = true;
    try {
      if (await window.companion.takeGoogleKey()) await checked();
    } finally {
      busy = false;
    }
  };

  paste.addEventListener('input', async () => {
    const match = KEY.exec(paste.value);
    if (!match || busy) return;
    busy = true;
    try {
      const { ok } = await post('/api/providers/options', { kind: 'llm', provider: 'gemini', options: { GEMINI_API_KEY: match[1] } });
      paste.value = '';
      if (ok) await checked();
      else status.textContent = t("I couldn't save it, sorry!");
    } finally {
      busy = false;
    }
  });

  // Back from the browser: the key is probably in the clipboard.
  window.addEventListener('focus', fromClipboard);

  return el(
    'div',
    { class: 'google-connect' },
    el(
      'ol',
      { class: 'welcome-tips google-steps' },
      el('li', {}, el('span', {}, t('Tap the button and sign in with Google.'))),
      el('li', {}, el('span', {}, t('Press "Create API key", then "Copy".'))),
      el('li', {}, el('span', {}, t("Come back here: I'll catch it by myself"))),
    ),
    el(
      'a',
      { class: 'btn primary', href: STUDIO, target: '_blank', rel: 'noreferrer' },
      icon('external', 15),
      el('span', {}, t('Open Google')),
    ),
    paste,
    status,
  );
}
