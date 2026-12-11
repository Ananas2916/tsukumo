/**
 * The festive season: from 1 December to 6 January snow falls on her black
 * island and in the dashboard, and a little snow sits on the island's top
 * edge. Only CSS and a few spans: no images, nothing to ship, and the flakes
 * never take a click (pointer-events: none).
 */

import './snow.css';

/** Is `date` in the festive season (1 Dec – 6 Jan, local calendar)? */
export function isFestive(date = new Date()) {
  const month = date.getMonth() + 1;
  return month === 12 || (month === 1 && date.getDate() <= 6);
}

/**
 * Falling snow inside `container` (which gets `position: relative` if static).
 * @param {HTMLElement} container
 * @param {{count?: number, cap?: boolean, fixed?: boolean}} [options]
 *   `cap`: a snowy rim on the container's top edge; `fixed`: over the whole window.
 * @returns {() => void} removes it
 */
export function addSnow(container, { count = 18, cap = false, fixed = false } = {}) {
  const layer = document.createElement('div');
  layer.className = `snow${fixed ? ' snow-fixed' : ''}`;
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i += 1) {
    const flake = document.createElement('i');
    const size = 2 + Math.random() * 3.5;
    flake.style.left = `${Math.random() * 100}%`;
    flake.style.width = flake.style.height = `${size.toFixed(1)}px`;
    flake.style.opacity = (0.45 + Math.random() * 0.5).toFixed(2);
    flake.style.animationDuration = `${(fixed ? 9 : 4) + Math.random() * (fixed ? 9 : 4)}s, ${2.5 + Math.random() * 2.5}s`;
    flake.style.animationDelay = `${-Math.random() * 14}s, ${-Math.random() * 4}s`;
    layer.append(flake);
  }
  if (!fixed && getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.append(layer);
  let rim = null;
  if (cap) {
    rim = document.createElement('div');
    rim.className = 'snow-cap';
    rim.setAttribute('aria-hidden', 'true');
    container.append(rim);
  }
  return () => {
    layer.remove();
    rim?.remove();
  };
}
