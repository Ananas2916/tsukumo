/**
 * The wardrobe previews in the panel: the flame, in her colour, wearing each
 * accessory. Hand-drawn SVGs (the panel doesn't load three.js); they look
 * like flame/outfits.js without copying it to the millimetre.
 *
 * 64x64 coordinates: tip at (32, 12), bulb centred at (32, 42) with radius 15.
 */

import { palette } from '../flame/palettes.js';

const INK = '#1d1529';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
let uid = 0;

const DROP = 'M32 12C40 22 47 30 47 42A15 15 0 0 1 17 42C17 30 24 22 32 12Z';

/** What is drawn behind (before) and in front of (after) the drop. */
const ART = {
  none: {},
  hachimaki: {
    front: `<path d="M17.4 34.5Q32 30 46.6 34.5L47 39Q32 34.6 17 39Z" fill="#f7f4ff" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="32" cy="35" r="2.3" fill="#e0404a"/>
      <path d="M46 36.2l9.5-4.6 1.1 2.6-9.6 4.3zM46.3 37.8l8.6 1 -.4 2.7-8.5-1.1z" fill="#f7f4ff" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`,
  },
  kitsune: {
    front: `<g transform="translate(42 30) rotate(18) scale(.62)">
      <path d="M0 15C-7 13-12 7-12 1L-11-14-3-6Q0-7 3-6L11-14 12 1C12 7 7 13 0 15Z" fill="#fbf7f2" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M-9.5-10.5-9 -3-4.5-5.5ZM9.5-10.5 9-3 4.5-5.5Z" fill="#d8343f"/>
      <path d="M-7 0q3 2 5 0M7 0q-3 2-5 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <path d="M0-6c1 2 2 3 1 4.5a1.3 1.3 0 0 1-2 0c-1-1.5 0-2.5 1-4.5z" fill="#d8343f"/>
      <ellipse cx="0" cy="9.5" rx="1.6" ry="1.1" fill="${INK}"/></g>`,
  },
  sakura: {
    front: `<g transform="translate(21 30)">${[0, 72, 144, 216, 288]
      .map((a) => `<path transform="rotate(${a})" d="M0-.8C-3.2-2-2.6-6.2-.8-7L0-6 .8-7C2.6-6.2 3.2-2 0-.8Z" fill="#ffc0dc" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>`)
      .join('')}<circle r="1.6" fill="#ff6fa5"/></g>
      <path d="M20.5 32v6" stroke="#d9ad4f" stroke-width=".8"/><circle cx="20.5" cy="38.8" r="1.3" fill="#fff" stroke="${INK}" stroke-width=".7"/><circle cx="20.5" cy="41.8" r="1.6" fill="#ff86bd" stroke="${INK}" stroke-width=".7"/>`,
  },
  lantern: {
    front: `<circle cx="54" cy="41" r="9" fill="#ffb347" opacity=".28"/>
      <path d="M54 30.5v2" stroke="${INK}" stroke-width="1.2"/><path d="M51.3 31.5a2.7 2.7 0 0 1 5.4 0" stroke="${INK}" stroke-width="1.2" fill="none"/>
      <ellipse cx="54" cy="41" rx="6.2" ry="7.6" fill="#e8483c" stroke="${INK}" stroke-width="1.5"/>
      <path d="M48.3 38.3h11.4M48 41h12M48.3 43.7h11.4" stroke="#a52a22" stroke-width=".8"/>
      <rect x="50.5" y="32.6" width="7" height="2.4" rx=".8" fill="#2a1d2e"/><rect x="50.5" y="47" width="7" height="2.4" rx=".8" fill="#2a1d2e"/>`,
  },
  glasses: {
    front: `<g fill="rgba(255,255,255,.15)" stroke="${INK}" stroke-width="3"><circle cx="26.3" cy="42" r="4.6"/><circle cx="37.7" cy="42" r="4.6"/></g>
      <g fill="none" stroke="#d9ad4f" stroke-width="1.6"><circle cx="26.3" cy="42" r="4.6"/><circle cx="37.7" cy="42" r="4.6"/><path d="M30.9 41.4q1.1-1.2 2.2 0"/></g>`,
  },
  scarf: {
    front: (id) => `<clipPath id="sc${id}"><path d="M17.6 47.5Q32 52.5 46.4 47.5L45.2 53Q32 57.5 18.8 53Z"/></clipPath>
      <g clip-path="url(#sc${id})"><rect x="16" y="45" width="32" height="14" fill="#f5ead8"/>${[18, 26, 34, 42].map((x) => `<rect x="${x}" y="45" width="4" height="14" fill="#d9434e"/>`).join('')}</g>
      <path d="M17.6 47.5Q32 52.5 46.4 47.5L45.2 53Q32 57.5 18.8 53Z" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M23 53.5l-1.5 8 4.5.6 1.2-8z" fill="#d9434e" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`,
  },
  kasa: {
    front: `<path d="M8 34.5L32 21.5 56 34.5Q32 39.5 8 34.5Z" fill="#ecc771" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M32 21.5 20 33.4M32 21.5 26 35.8M32 21.5 38 35.8M32 21.5 44 33.4" stroke="#b98a35" stroke-width=".7"/>
      <path d="M27.7 24.4Q32 25.6 36.3 24.4L37.8 25.6Q32 27.2 26.2 25.6Z" fill="#d9434e"/>`,
  },
  witch: {
    front: `<path d="M21 32.5L36 7.5Q39 4 43.5 6.5L40 9.5 43 32.5Z" fill="#5b3fa8" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <ellipse cx="32" cy="33" rx="24" ry="4.4" fill="#4d3494" stroke="${INK}" stroke-width="1.6"/>
      <path d="M21.3 31.2L22.6 27.6Q32 29.5 41.6 27.6L42.4 31.2Q32 33.4 21.3 31.2Z" fill="#f59e2b"/>
      <rect x="29.8" y="28.2" width="4.4" height="3.6" rx=".6" fill="#ffd166" stroke="${INK}" stroke-width=".7"/>`,
  },
  santa: {
    front: `<path d="M18.5 32.5Q22 14 34 10Q47 8 53 17L49 19Q44 14 38 15Q44 22 45.5 32.5Z" fill="#d63846" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <rect x="15.5" y="29.5" width="33" height="7" rx="3.5" fill="#f7f4ef" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="53.5" cy="18.5" r="4.3" fill="#f7f4ef" stroke="${INK}" stroke-width="1.6"/>`,
  },
  party: {
    front: `<path d="M22.5 27.5L32 4 41.5 27.5Q32 30 22.5 27.5Z" fill="#ff7eb6" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M28.6 13.5L35.4 13.5M25.6 21 38.4 21" stroke="#fff" stroke-width="2.6"/>
      <circle cx="32" cy="4.5" r="3" fill="#ffd166" stroke="${INK}" stroke-width="1.3"/>`,
  },
  bowtie: {
    front: `<g fill="#d63846" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
      <path d="M32 50.6C29.4 49.2 26.6 46.4 24.3 47.4Q22.9 50.6 24.3 53.8C26.6 54.8 29.4 52 32 50.6Z"/>
      <path d="M32 50.6C34.6 49.2 37.4 46.4 39.7 47.4Q41.1 50.6 39.7 53.8C37.4 54.8 34.6 52 32 50.6Z"/></g>
      <ellipse cx="32" cy="50.6" rx="1.7" ry="2.1" fill="#b02a3a" stroke="${INK}" stroke-width="1.1"/>`,
  },
  crown: {
    front: `<path d="M19.8 32.4L19.8 27.4 23.2 21.6 26.6 27 32 19.8 37.4 27 40.8 21.6 44.2 27.4 44.2 32.4Q32 34.8 19.8 32.4Z" fill="#f2c14e" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M20 29.2Q32 31.4 44 29.2" stroke="#d9a43a" stroke-width="1" fill="none"/>
      <g stroke="${INK}" stroke-width=".9"><circle cx="23.2" cy="20.8" r="1.5" fill="#f2c14e"/><circle cx="32" cy="19" r="1.6" fill="#f2c14e"/><circle cx="40.8" cy="20.8" r="1.5" fill="#f2c14e"/>
      <circle cx="32" cy="30.6" r="1.8" fill="#e0404a"/><circle cx="24.6" cy="30.2" r="1.2" fill="#5ec8ff"/><circle cx="39.4" cy="30.2" r="1.2" fill="#5ec8ff"/></g>`,
  },
  angel: {
    back: `<g fill="#fdfcff" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
      <path d="M19 41C14 33 8 31 4.5 33.5Q8 35.5 9 37.6Q5.8 39.6 9.3 41.8Q8 44.6 12.8 44Q16 45.4 19 43.4Z"/>
      <path d="M45 41C50 33 56 31 59.5 33.5Q56 35.5 55 37.6Q58.2 39.6 54.7 41.8Q56 44.6 51.2 44Q48 45.4 45 43.4Z"/></g>`,
    front: `<ellipse cx="32" cy="7.5" rx="7.5" ry="4.5" fill="#ffe9a8" opacity=".35"/>
      <ellipse cx="32" cy="7.5" rx="6.4" ry="2.3" fill="none" stroke="${INK}" stroke-width="3.2"/>
      <ellipse cx="32" cy="7.5" rx="6.4" ry="2.3" fill="none" stroke="#ffd166" stroke-width="1.7"/>`,
  },
  devil: {
    back: `<path d="M43 51Q53 56.5 55.5 49.5Q57 45 54.4 40.6" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M43 51Q53 56.5 55.5 49.5Q57 45 54.4 40.6" fill="none" stroke="#c92a3e" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M54 35.4L57.8 40.8 54.3 40.2 50.9 41.2Z" fill="#c92a3e" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`,
    front: `<g fill="#c92a3e" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
      <path d="M24.6 31.2Q21.6 25.4 18.6 21.6Q25.4 23.6 28.6 29.6Z"/><path d="M39.4 31.2Q42.4 25.4 45.4 21.6Q38.6 23.6 35.4 29.6Z"/></g>`,
  },
  headphones: {
    back: `<path d="M15.6 38C15.6 20.5 48.4 20.5 48.4 38" fill="none" stroke="${INK}" stroke-width="4.4"/>
      <path d="M15.6 38C15.6 20.5 48.4 20.5 48.4 38" fill="none" stroke="#2b2533" stroke-width="2.6"/>`,
    front: `<g stroke="${INK}" stroke-width="1.4"><rect x="11.2" y="35" width="7.4" height="13" rx="3.2" fill="#2b2533"/><rect x="45.4" y="35" width="7.4" height="13" rx="3.2" fill="#2b2533"/></g>
      <circle cx="14.9" cy="41.5" r="1.6" fill="#ff7eb6"/><circle cx="49.1" cy="41.5" r="1.6" fill="#ff7eb6"/>`,
  },
  catears: {
    front: `<g stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"><path d="M22.8 31.2L19 17.8 29.8 26Z" fill="#2b2533"/><path d="M41.2 31.2L45 17.8 34.2 26Z" fill="#2b2533"/></g>
      <path d="M23.4 28.4L21.4 21.2 27.2 25.8ZM40.6 28.4L42.6 21.2 36.8 25.8Z" fill="#ff9ec7"/>`,
  },
  tophat: {
    front: `<ellipse cx="32" cy="32.6" rx="19.5" ry="3.4" fill="#262130" stroke="${INK}" stroke-width="1.5"/>
      <path d="M20.2 32.4L20.6 11.4Q32 9.6 43.4 11.4L43.8 32.4Q32 34.6 20.2 32.4Z" fill="#262130" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <ellipse cx="32" cy="11.3" rx="11.4" ry="1.9" fill="#3a3344" stroke="${INK}" stroke-width="1.2"/>
      <path d="M20.3 31.6L20.4 27.6Q32 29.4 43.6 27.6L43.7 31.6Q32 33.6 20.3 31.6Z" fill="#c8324a"/>`,
  },
  chef: {
    front: `<path d="M20.5 33L21 25Q14 23 15.5 16Q18 10.5 24 12.5Q26 6.5 32 6.5Q38 6.5 40 12.5Q46 10.5 48.5 16Q50 23 43 25L43.5 33Q32 35 20.5 33Z" fill="#fdfcff" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M21 27.5Q32 29.5 43 27.5" stroke="#cfcbd9" stroke-width="1" fill="none"/>`,
  },
  pirate: {
    front: `<path d="M22 30Q22 15 32 13Q42 15 42 30Z" fill="#221d2b" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M7 27Q13 34 32 34Q51 34 57 27Q52 31 44 29Q38 25 32 26Q26 25 20 29Q12 31 7 27Z" fill="#221d2b" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M9.5 28.8Q20 33 32 32.6Q44 33 54.5 28.8" stroke="#f2c14e" stroke-width="1.1" fill="none"/>
      <circle cx="32" cy="21" r="2.6" fill="#fdfcff"/><path d="M29.5 25l5-1.5M29.5 23.5l5 1.5" stroke="#fdfcff" stroke-width=".9"/>`,
  },
  beret: {
    front: `<path d="M17 20Q19 11 33 10Q47 10 48 17Q47 22 32 23Q20 23.5 17 20Z" fill="#d63846" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M24 21.6Q32 23.4 41 21.4" stroke="#b02a3a" stroke-width="1.6" fill="none"/>
      <path d="M36 10.2l1.6-3" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><path d="M36 10.2l1.6-3" stroke="#b02a3a" stroke-width="1.1" stroke-linecap="round"/>`,
  },
  flowers: {
    front: `<path d="M18 31Q32 27 46 31" stroke="#5fae5a" stroke-width="1.8" fill="none"/>
      ${[[19, 31, '#ff9ec7'], [25.5, 29.2, '#ffd166'], [32, 28.6, '#fdfcff'], [38.5, 29.2, '#c59bff'], [45, 31, '#ff9ec7']]
        .map(([x, y, c]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle transform="rotate(${a}) translate(0 -2)" r="1.7" fill="${c}" stroke="${INK}" stroke-width=".6"/>`).join('')}<circle r="1.1" fill="#f59e2b"/></g>`)
        .join('')}`,
  },
  graduation: {
    front: `<path d="M22 21L22 30Q32 33 42 30L42 21Z" fill="#221d2b" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M8 17L32 9 56 17 32 25Z" fill="#221d2b" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M32 17L49 21V29" stroke="#f2c14e" stroke-width="1.2" fill="none"/><path d="M47.6 28.5h2.8l-.6 4.5h-1.6z" fill="#f2c14e" stroke="${INK}" stroke-width=".7"/>
      <circle cx="32" cy="17" r="1.4" fill="#f2c14e"/>`,
  },
  bunny: {
    front: `<g stroke="${INK}" stroke-width="1.4"><ellipse cx="25" cy="15" rx="4.4" ry="12" transform="rotate(-12 25 15)" fill="#fdfcff"/><ellipse cx="39" cy="15" rx="4.4" ry="12" transform="rotate(12 39 15)" fill="#fdfcff"/></g>
      <ellipse cx="25" cy="15.5" rx="2.1" ry="8.5" transform="rotate(-12 25 15)" fill="#ff9ec7"/><ellipse cx="39" cy="15.5" rx="2.1" ry="8.5" transform="rotate(12 39 15)" fill="#ff9ec7"/>`,
  },
  cowboy: {
    front: `<path d="M21.5 30L22.5 15Q26 11 30 13.5Q32 15 34 13.5Q38 11 41.5 15L42.5 30Z" fill="#9a6233" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M5 23Q9 33 32 33Q55 33 59 23Q55 28.5 44 28.5Q32 31 20 28.5Q9 28.5 5 23Z" fill="#9a6233" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M22.2 26Q32 28 41.8 26L41.9 28.4Q32 30.4 22.1 28.4Z" fill="#4a2f1a"/>`,
  },
  beanie: {
    front: `<path d="M18 32Q16 13 32 11Q48 13 46 32Z" fill="#3fb6a8" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="16" y="28" width="32" height="7" rx="3" fill="#2f8f84" stroke="${INK}" stroke-width="1.5"/>
      <path d="M20 29v5M24 29v5M28 29v5M32 29v5M36 29v5M40 29v5M44 29v5" stroke="#26776e" stroke-width=".8"/>
      <circle cx="32" cy="9.5" r="4.4" fill="#fdfcff" stroke="${INK}" stroke-width="1.4"/>`,
  },
  reindeer: {
    front: `<g fill="none" stroke-linecap="round"><path d="M24 30Q20 22 16 14M20 22L12 20M18 18L22 11M40 30Q44 22 48 14M44 22L52 20M46 18L42 11" stroke="${INK}" stroke-width="3.6"/>
      <path d="M24 30Q20 22 16 14M20 22L12 20M18 18L22 11M40 30Q44 22 48 14M44 22L52 20M46 18L42 11" stroke="#8a5a33" stroke-width="2"/></g>
      <circle cx="32" cy="47.5" r="2.8" fill="#e0303c" stroke="${INK}" stroke-width="1.1"/><circle cx="31.2" cy="46.6" r=".8" fill="#fff"/>`,
  },
  elf: {
    front: `<path d="M18.5 32.5Q20 14 31 10Q40 8 30 3Q24 1 17 6L20 8Q26 5 29 7Q37 12 45.5 32.5Z" fill="#2f9e57" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <rect x="15.5" y="29" width="33" height="7" rx="2.5" fill="#d63846" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="16.5" cy="6.5" r="3.2" fill="#ffd166" stroke="${INK}" stroke-width="1.3"/>`,
  },
  earmuffs: {
    back: `<path d="M15 40C15 21 49 21 49 40" fill="none" stroke="${INK}" stroke-width="4"/><path d="M15 40C15 21 49 21 49 40" fill="none" stroke="#f7f4ef" stroke-width="2.4"/>`,
    front: `<g stroke="${INK}" stroke-width="1.4"><ellipse cx="14.5" cy="41" rx="5" ry="7" fill="#ff9ec7"/><ellipse cx="49.5" cy="41" rx="5" ry="7" fill="#ff9ec7"/></g>`,
  },
};

/** The decorations (EXTRAS), drawn over the face and under the outfit (a hat's brim covers the bow). */
const EXTRA_ART = {
  whiskers: `<g stroke="${INK}" stroke-width=".8" stroke-linecap="round" fill="none">
      <path d="M24.5 46.6L15.6 45M24.5 47.9L15 48.1M24.5 49.2L16 51.3M39.5 46.6L48.4 45M39.5 47.9L49 48.1M39.5 49.2L48 51.3"/></g>
      <g fill="#fff2f7" stroke="${INK}" stroke-width=".8"><ellipse cx="30.1" cy="48" rx="2.6" ry="2"/><ellipse cx="33.9" cy="48" rx="2.6" ry="2"/></g>
      <ellipse cx="32" cy="46.1" rx="1.5" ry="1" fill="#ff7fa6" stroke="${INK}" stroke-width=".6"/>`,
  bow: `<g transform="translate(43.2 37.6) rotate(-22)" fill="#ff5c8f" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round">
      <path d="M-.6 1.2-3 6.2-1 5.6.2 6.6ZM.6 1.2 3 6.2 1 5.6-.2 6.6Z"/>
      <path d="M0 0C-2.6-3-6.6-4.8-8.2-2.8Q-9.2 0-8.2 2.8C-6.6 4.8-2.6 3 0 0Z"/><path d="M0 0C2.6-3 6.6-4.8 8.2-2.8Q9.2 0 8.2 2.8C6.6 4.8 2.6 3 0 0Z"/>
      <ellipse rx="1.9" ry="2.2" fill="#e0447a"/></g>`,
};

/**
 * The SVG of a flame in `color` (a name or "#rrggbb") wearing `outfit` (one
 * of OUTFITS or 'none') and the decorations `extras`. `badge`: an "A" dot
 * for "automatic".
 */
export function outfitPreview(outfit, color, { badge = false, extras = [] } = {}) {
  const colors = palette(color);
  const id = (uid += 1);
  const art = ART[outfit] ?? ART.none;
  const draw = (part) => (typeof part === 'function' ? part(id) : (part ?? ''));
  const decorations = (Array.isArray(extras) ? extras : []).map((extra) => EXTRA_ART[extra] ?? '').join('');
  return `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <defs><linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(colors.high)}"/><stop offset="1" stop-color="${hex(colors.low)}"/></linearGradient></defs>
    ${draw(art.back)}
    <path d="${DROP}" fill="url(#g${id})" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="26.3" cy="42" rx="2.1" ry="2.9" fill="${INK}"/><ellipse cx="37.7" cy="42" rx="2.1" ry="2.9" fill="${INK}"/>
    <circle cx="27" cy="40.8" r=".8" fill="#fff"/><circle cx="38.4" cy="40.8" r=".8" fill="#fff"/>
    ${decorations}
    ${draw(art.front)}
    ${badge ? `<circle cx="54" cy="54" r="7" fill="${hex(colors.accent)}" stroke="${INK}" stroke-width="1.4"/><text x="54" y="57.6" text-anchor="middle" font-size="9.5" font-weight="800" fill="${INK}" font-family="system-ui,Segoe UI,sans-serif">A</text>` : ''}
  </svg>`;
}
