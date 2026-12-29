import { KeyboardLayout } from '../types/music';

interface KeyLegendPair {
  qwerty: string;
  azerty: string;
}

const KEY_LEGENDS: Record<string, KeyLegendPair> = {
  Tab: { qwerty: 'Tab', azerty: 'Tab' },
  Space: { qwerty: 'Esp', azerty: 'Esp' },
  Enter: { qwerty: 'Entrée', azerty: 'Entrée' },
  Backspace: { qwerty: '⌫', azerty: '⌫' },
  Delete: { qwerty: 'Suppr', azerty: 'Suppr' },
  Escape: { qwerty: 'Échap', azerty: 'Échap' },
  Backquote: { qwerty: '`', azerty: '²' },
  Digit1: { qwerty: '1', azerty: '1' },
  Digit2: { qwerty: '2', azerty: '2' },
  Digit3: { qwerty: '3', azerty: '3' },
  Digit4: { qwerty: '4', azerty: '4' },
  Digit5: { qwerty: '5', azerty: '5' },
  Digit6: { qwerty: '6', azerty: '6' },
  Digit7: { qwerty: '7', azerty: '7' },
  Digit8: { qwerty: '8', azerty: '8' },
  Digit9: { qwerty: '9', azerty: '9' },
  Digit0: { qwerty: '0', azerty: '0' },
  Minus: { qwerty: '-', azerty: ')' },
  Equal: { qwerty: '=', azerty: '=' },
  BracketLeft: { qwerty: '[', azerty: '^' },
  BracketRight: { qwerty: ']', azerty: '$' },
  KeyQ: { qwerty: 'Q', azerty: 'A' },
  KeyW: { qwerty: 'W', azerty: 'Z' },
  KeyE: { qwerty: 'E', azerty: 'E' },
  KeyR: { qwerty: 'R', azerty: 'R' },
  KeyT: { qwerty: 'T', azerty: 'T' },
  KeyY: { qwerty: 'Y', azerty: 'Y' },
  KeyU: { qwerty: 'U', azerty: 'U' },
  KeyI: { qwerty: 'I', azerty: 'I' },
  KeyO: { qwerty: 'O', azerty: 'O' },
  KeyP: { qwerty: 'P', azerty: 'P' },
  KeyA: { qwerty: 'A', azerty: 'Q' },
  KeyS: { qwerty: 'S', azerty: 'S' },
  KeyD: { qwerty: 'D', azerty: 'D' },
  KeyF: { qwerty: 'F', azerty: 'F' },
  KeyG: { qwerty: 'G', azerty: 'G' },
  KeyH: { qwerty: 'H', azerty: 'H' },
  KeyJ: { qwerty: 'J', azerty: 'J' },
  KeyK: { qwerty: 'K', azerty: 'K' },
  KeyL: { qwerty: 'L', azerty: 'L' },
  KeyZ: { qwerty: 'Z', azerty: 'W' },
  KeyX: { qwerty: 'X', azerty: 'X' },
  KeyC: { qwerty: 'C', azerty: 'C' },
  KeyV: { qwerty: 'V', azerty: 'V' },
  KeyB: { qwerty: 'B', azerty: 'B' },
  KeyN: { qwerty: 'N', azerty: 'N' },
  KeyM: { qwerty: 'M', azerty: ',' },
  Comma: { qwerty: ',', azerty: ';' },
  Period: { qwerty: '.', azerty: ':' },
  Semicolon: { qwerty: ';', azerty: 'M' },
  Quote: { qwerty: "'", azerty: 'ù' },
  Slash: { qwerty: '/', azerty: '!' },
  Backslash: { qwerty: '\\', azerty: '*' },
  ArrowLeft: { qwerty: '←', azerty: '←' },
  ArrowRight: { qwerty: '→', azerty: '→' },
  ArrowUp: { qwerty: '↑', azerty: '↑' },
  ArrowDown: { qwerty: '↓', azerty: '↓' },
};

export function getKeyLabel(code: string, layout: KeyboardLayout): string {
  const entry = KEY_LEGENDS[code];
  if (!entry) return code;
  return layout === 'azerty' ? entry.azerty : entry.qwerty;
}

export function isMuteKeyEvent(e: KeyboardEvent, layout: KeyboardLayout): boolean {
  if (e.key && e.key.toLowerCase() === 'm') return true;
  return layout === 'azerty' ? e.code === 'Semicolon' : e.code === 'KeyM';
}

