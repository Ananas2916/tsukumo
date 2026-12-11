/**
 * The automatic brain's links (backend/llm/chain.py), each with its state and,
 * when it isn't set up, a "Log in" that does the setting up:
 *
 * - Gemini: the free key, caught from the clipboard by Electron (google.js);
 * - Antigravity: Google's download page (its app signs in by itself);
 * - Codex: downloaded from OpenAI's GitHub releases and signed in with
 *   ChatGPT in the browser (backend/brain_login.py, POST /api/setup/codex).
 *
 * After a tap the list refreshes itself for three minutes, so the dot turns
 * green once the user is done.
 */

import { apiUrl } from '../config.js';
import { el } from '../dom.js';
import { t, tx } from '../i18n.js';
import { googleConnect } from './google.js';

const PAGES = { antigravity: 'https://antigravity.google/download' };

export function brainLinks(toast) {
  const list = el('ul', { class: 'brain-chain' });
  const google = el('div', { class: 'brain-google hidden' });
  let watch = null;

  const refreshForAWhile = () => {
    clearInterval(watch);
    let left = 36;
    watch = setInterval(() => {
      paint();
      if (--left <= 0) clearInterval(watch);
    }, 5000);
  };

  const logIn = (link) => {
    if (link.id === 'gemini') {
      const button = el('button', { class: 'btn small primary brain-login', type: 'button' }, t('Log in'));
      button.addEventListener('click', () => {
        google.classList.toggle('hidden');
        if (!google.firstChild) google.append(googleConnect(() => paint()));
      });
      return button;
    }
    if (PAGES[link.id]) {
      return el('a', { class: 'btn small primary brain-login', href: PAGES[link.id], target: '_blank', rel: 'noreferrer', onClick: refreshForAWhile }, t('Log in'));
    }
    if (link.id !== 'codex') return el('small', {}, t('not set up'));
    const button = el('button', { class: 'btn small primary brain-login', type: 'button' }, t('Log in'));
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = t('Opening…');
      try {
        const response = await fetch(apiUrl('/api/setup/codex'), { method: 'POST' });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(tx(body.detail) || `HTTP ${response.status}`);
        toast?.(t('Sign in with ChatGPT in the browser'), 'ok');
        refreshForAWhile();
      } catch (error) {
        toast?.(error.message, 'error');
      } finally {
        button.disabled = false;
        button.textContent = t('Log in');
      }
    });
    return button;
  };

  async function paint() {
    const STATE = { ready: t('ready'), resting: t('resting'), missing: t('not set up') };
    try {
      const data = await (await fetch(apiUrl('/api/brain/chain'))).json();
      list.replaceChildren(
        ...(data.links || []).map((link) => {
          const back = link.state === 'resting' && link.until ? new Date(link.until * 1000) : null;
          const when = back ? ` · ${t('back at {time}', { time: back.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) })}` : '';
          const signedOut = link.state === 'missing' || (link.state === 'resting' && link.detail === 'not signed in');
          const end = signedOut ? logIn(link) : el('small', {}, STATE[link.state] + when);
          return el('li', { class: `brain-link ${link.state}` }, el('i'), el('span', {}, tx(link.label)), end);
        }),
      );
    } catch {
      list.replaceChildren();
    }
  }

  paint();
  return { node: el('div', { class: 'brain-links' }, list, google), paint };
}
