/**
 * Simple or advanced interface. Someone who just installed Tsukumo sees what
 * they need (Home, Agenda, Character with her brain's "Log in"); Work,
 * Engines and the expert cards appear with *Character → More → Advanced
 * settings*. Whoever already used Tsukumo before this choice existed keeps
 * everything, as it was.
 */

import { readSetting, writeSetting } from './dom.js';

export const ADVANCED = 'dc:advanced';

export function isAdvanced() {
  const saved = readSetting(ADVANCED, null);
  if (saved !== null) return Boolean(saved);
  // Decided once, at the first look: an earlier install (already introduced)
  // keeps everything; a new one starts simple, and stays so after the welcome.
  const earlier = readSetting('dc:onboarded', false) === true;
  writeSetting(ADVANCED, earlier);
  return earlier;
}

export function setAdvanced(value) {
  writeSetting(ADVANCED, Boolean(value));
}
