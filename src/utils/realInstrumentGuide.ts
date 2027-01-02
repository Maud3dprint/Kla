import { InstrumentId, LooperNoteEvent } from '../types/music';
import {
  SolvedFretNote,
  solvePlayableKalimbaTines,
  solvePlayableKeyboardHands,
  solvePlayableStepFingering,
} from './fretboardFingering';

export type RealInstrumentView = 'guitar' | 'ukulele' | 'kalimba' | 'piano' | 'bass';

export interface RealInstrumentOption {
  id: RealInstrumentView;
  label: string;
  shortLabel: string;
  tuningHint: string;
}

export const REAL_INSTRUMENT_OPTIONS: RealInstrumentOption[] = [
  { id: 'guitar', label: 'Guitare (6 cordes)', shortLabel: 'Guitare', tuningHint: 'Mi La Ré Sol Si mi' },
  { id: 'ukulele', label: 'Ukulélé (4 cordes)', shortLabel: 'Ukulélé', tuningHint: 'Sol Do Mi La' },
  { id: 'kalimba', label: 'Kalimba (17 lames)', shortLabel: 'Kalimba', tuningHint: '17 lames en Do majeur' },
  { id: 'piano', label: 'Piano (clavier)', shortLabel: 'Piano', tuningHint: '2 octaves Do3 → Do5' },
  { id: 'bass', label: 'Basse (4 cordes)', shortLabel: 'Basse', tuningHint: 'Mi La Ré Sol' },
];

export const REAL_INSTRUMENT_MODE_KEY = 'klasynth_real_instrument_mode_v1';

const PITCH_CLASS_MAP: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  'E#': 5,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FRENCH_NAMES = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export function noteNameToMidi(note: string): number | null {
  const match = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(note.trim());
  if (!match) return null;
  const key = match[1].toUpperCase() + (match[2] || '');
  const pc = PITCH_CLASS_MAP[key];
  if (pc === undefined) return null;
  const octave = parseInt(match[3], 10);
  return (octave + 1) * 12 + pc;
}

export function midiToNoteName(midi: number): string {
  const safe = Math.max(12, Math.min(108, Math.round(midi)));
  const pc = ((safe % 12) + 12) % 12;
  const oct = Math.floor(safe / 12) - 1;
  return `${SHARP_NAMES[pc]}${oct}`;
}

export function midiToFrenchNote(midi: number): string {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return FRENCH_NAMES[pc];
}

export function midiToFrenchWithOctave(midi: number): string {
  const oct = Math.floor(Math.round(midi) / 12) - 1;
  return `${midiToFrenchNote(midi)}${oct}`;
}

export function isBlackMidiKey(midi: number): boolean {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function getDefaultRealInstrumentView(instId: InstrumentId): RealInstrumentView {
  if (instId === 'guitar' || instId === 'guitar_nylon' || instId === 'guitar_electric') {
    return 'guitar';
  }
  if (instId === 'ukulele') return 'ukulele';
  if (instId === 'kalimba') return 'kalimba';
  if (instId === 'synth_bass' || instId === 'cello') return 'bass';
  return 'piano';
}

export interface FretboardStringDef {
  /** 1-based physical string number (1 = thinnest / highest string) */
  stringNumber: number;
  letter: string;
  french: string;
  openMidi: number;
  thicknessPx: number;
}

export interface FretboardSpec {
  id: 'guitar' | 'ukulele' | 'bass';
  title: string;
  fretCount: number;
  inlayFrets: number[];
  doubleInlayFrets: number[];
  /** Displayed top-to-bottom: index 0 = string 1 (highest/thinnest) */
  strings: FretboardStringDef[];
}

export const FRETBOARD_SPECS: Record<'guitar' | 'ukulele' | 'bass', FretboardSpec> = {
  guitar: {
    id: 'guitar',
    title: 'Manche Guitare 6 cordes',
    fretCount: 12,
    inlayFrets: [3, 5, 7, 9],
    doubleInlayFrets: [12],
    strings: [
      { stringNumber: 1, letter: 'e', french: 'Mi', openMidi: 64, thicknessPx: 1.2 },
      { stringNumber: 2, letter: 'B', french: 'Si', openMidi: 59, thicknessPx: 1.5 },
      { stringNumber: 3, letter: 'G', french: 'Sol', openMidi: 55, thicknessPx: 1.8 },
      { stringNumber: 4, letter: 'D', french: 'Ré', openMidi: 50, thicknessPx: 2.2 },
      { stringNumber: 5, letter: 'A', french: 'La', openMidi: 45, thicknessPx: 2.6 },
      { stringNumber: 6, letter: 'E', french: 'Mi', openMidi: 40, thicknessPx: 3.1 },
    ],
  },
  ukulele: {
    id: 'ukulele',
    title: 'Manche Ukulélé 4 cordes',
    fretCount: 12,
    inlayFrets: [3, 5, 7, 10],
    doubleInlayFrets: [12],
    strings: [
      { stringNumber: 1, letter: 'A', french: 'La', openMidi: 69, thicknessPx: 1.5 },
      { stringNumber: 2, letter: 'E', french: 'Mi', openMidi: 64, thicknessPx: 1.9 },
      { stringNumber: 3, letter: 'C', french: 'Do', openMidi: 60, thicknessPx: 2.3 },
      { stringNumber: 4, letter: 'G', french: 'Sol', openMidi: 67, thicknessPx: 1.7 },
    ],
  },
  bass: {
    id: 'bass',
    title: 'Manche Basse 4 cordes',
    fretCount: 12,
    inlayFrets: [3, 5, 7, 9],
    doubleInlayFrets: [12],
    strings: [
      { stringNumber: 1, letter: 'G', french: 'Sol', openMidi: 43, thicknessPx: 2.1 },
      { stringNumber: 2, letter: 'D', french: 'Ré', openMidi: 38, thicknessPx: 2.6 },
      { stringNumber: 3, letter: 'A', french: 'La', openMidi: 33, thicknessPx: 3.2 },
      { stringNumber: 4, letter: 'E', french: 'Mi', openMidi: 28, thicknessPx: 3.8 },
    ],
  },
};

/** Authentic open/easy Guitar chord shapes ordered LOW-to-HIGH [E6, A5, D4, G3, B2, e1] */
const GUITAR_CHORD_SHAPES: Record<string, number[]> = {
  C: [-1, 3, 2, 0, 1, 0],
  Cm: [-1, 3, 5, 5, 4, 3],
  Cmaj7: [-1, 3, 2, 0, 0, 0],
  C7: [-1, 3, 2, 3, 1, 0],
  'C#m': [-1, 4, 6, 6, 5, 4],
  Db: [-1, 4, 3, 1, 2, 1],
  D: [-1, -1, 0, 2, 3, 2],
  Dm: [-1, -1, 0, 2, 3, 1],
  D7: [-1, -1, 0, 2, 1, 2],
  Dm7: [-1, -1, 0, 2, 1, 1],
  Eb: [-1, -1, 1, 3, 4, 3],
  'D#': [-1, -1, 1, 3, 4, 3],
  E: [0, 2, 2, 1, 0, 0],
  Em: [0, 2, 2, 0, 0, 0],
  E7: [0, 2, 0, 1, 0, 0],
  Em7: [0, 2, 0, 0, 0, 0],
  F: [1, 3, 3, 2, 1, 1],
  Fm: [1, 3, 3, 1, 1, 1],
  Fmaj7: [-1, -1, 3, 2, 1, 0],
  'F#': [2, 4, 4, 3, 2, 2],
  'F#m': [2, 4, 4, 2, 2, 2],
  G: [3, 2, 0, 0, 0, 3],
  Gm: [3, 5, 5, 3, 3, 3],
  G7: [3, 2, 0, 0, 0, 1],
  'G#m': [4, 6, 6, 4, 4, 4],
  Ab: [4, 6, 6, 5, 4, 4],
  A: [-1, 0, 2, 2, 2, 0],
  Am: [-1, 0, 2, 2, 1, 0],
  A7: [-1, 0, 2, 0, 2, 0],
  Am7: [-1, 0, 2, 0, 1, 0],
  Bb: [-1, 1, 3, 3, 3, 1],
  'A#': [-1, 1, 3, 3, 3, 1],
  B: [-1, 2, 4, 4, 4, 2],
  Bm: [-1, 2, 4, 4, 3, 2],
  B7: [-1, 2, 1, 2, 0, 2],
  Bdim: [-1, 2, 3, 4, 3, -1],
};

/** Authentic Ukulele chord shapes ordered [G4, C3, E2, A1] */
const UKULELE_CHORD_SHAPES: Record<string, number[]> = {
  C: [0, 0, 0, 3],
  Cm: [0, 3, 3, 3],
  Cmaj7: [0, 0, 0, 2],
  C7: [0, 0, 0, 1],
  'C#m': [1, 1, 0, 4],
  Db: [1, 1, 1, 4],
  D: [2, 2, 2, 0],
  Dm: [2, 2, 1, 0],
  D7: [2, 2, 2, 3],
  Dm7: [2, 2, 1, 3],
  Eb: [0, 3, 3, 1],
  'D#': [0, 3, 3, 1],
  E: [4, 4, 4, 2],
  Em: [0, 4, 3, 2],
  E7: [1, 2, 0, 2],
  Em7: [0, 2, 0, 2],
  F: [2, 0, 1, 0],
  Fm: [1, 0, 1, 3],
  Fmaj7: [2, 4, 1, 3],
  'F#': [3, 1, 2, 1],
  'F#m': [2, 1, 2, 0],
  G: [0, 2, 3, 2],
  Gm: [0, 2, 3, 1],
  G7: [0, 2, 1, 2],
  'G#m': [4, 3, 4, 2],
  Ab: [5, 3, 4, 3],
  A: [2, 1, 0, 0],
  Am: [2, 0, 0, 0],
  A7: [0, 1, 0, 0],
  Am7: [0, 0, 0, 0],
  Bb: [3, 2, 1, 1],
  'A#': [3, 2, 1, 1],
  B: [4, 3, 2, 2],
  Bm: [4, 2, 2, 2],
  B7: [2, 3, 2, 2],
  Bdim: [1, 2, 1, 2],
};

export interface KalimbaTineDef {
  index: number;
  midi: number;
  noteName: string;
  tineLabel: string;
  frenchNote: string;
  /** Physical thumb side on a real 17-key kalimba: G (gauche), C (centre), D (droite) */
  side: 'G' | 'C' | 'D';
  /** Visual tine length percentage (longest in center) */
  lengthPct: number;
  /** Standard engraved dark marker tines for visual orientation */
  isMarked: boolean;
}

/** Real physical left-to-right layout of a standard 17-key C-Major Kalimba */
export const KALIMBA_17_TINES: KalimbaTineDef[] = [
  { index: 0, midi: 86, noteName: 'D6', tineLabel: '2°°', frenchNote: 'Ré', side: 'G', lengthPct: 54, isMarked: false },
  { index: 1, midi: 83, noteName: 'B5', tineLabel: '7°', frenchNote: 'Si', side: 'G', lengthPct: 59, isMarked: true },
  { index: 2, midi: 79, noteName: 'G5', tineLabel: '5°', frenchNote: 'Sol', side: 'G', lengthPct: 65, isMarked: false },
  { index: 3, midi: 76, noteName: 'E5', tineLabel: '3°', frenchNote: 'Mi', side: 'G', lengthPct: 71, isMarked: true },
  { index: 4, midi: 72, noteName: 'C5', tineLabel: '1°', frenchNote: 'Do', side: 'G', lengthPct: 77, isMarked: false },
  { index: 5, midi: 69, noteName: 'A4', tineLabel: '6', frenchNote: 'La', side: 'G', lengthPct: 83, isMarked: true },
  { index: 6, midi: 65, noteName: 'F4', tineLabel: '4', frenchNote: 'Fa', side: 'G', lengthPct: 89, isMarked: false },
  { index: 7, midi: 62, noteName: 'D4', tineLabel: '2', frenchNote: 'Ré', side: 'G', lengthPct: 95, isMarked: false },
  { index: 8, midi: 60, noteName: 'C4', tineLabel: '1', frenchNote: 'Do', side: 'C', lengthPct: 100, isMarked: true },
  { index: 9, midi: 64, noteName: 'E4', tineLabel: '3', frenchNote: 'Mi', side: 'D', lengthPct: 95, isMarked: false },
  { index: 10, midi: 67, noteName: 'G4', tineLabel: '5', frenchNote: 'Sol', side: 'D', lengthPct: 89, isMarked: true },
  { index: 11, midi: 71, noteName: 'B4', tineLabel: '7', frenchNote: 'Si', side: 'D', lengthPct: 83, isMarked: false },
  { index: 12, midi: 74, noteName: 'D5', tineLabel: '2°', frenchNote: 'Ré', side: 'D', lengthPct: 77, isMarked: true },
  { index: 13, midi: 77, noteName: 'F5', tineLabel: '4°', frenchNote: 'Fa', side: 'D', lengthPct: 71, isMarked: false },
  { index: 14, midi: 81, noteName: 'A5', tineLabel: '6°', frenchNote: 'La', side: 'D', lengthPct: 65, isMarked: true },
  { index: 15, midi: 84, noteName: 'C6', tineLabel: '1°°', frenchNote: 'Do', side: 'D', lengthPct: 59, isMarked: false },
  { index: 16, midi: 88, noteName: 'E6', tineLabel: '3°°', frenchNote: 'Mi', side: 'D', lengthPct: 54, isMarked: false },
];

export interface FretPosition {
  /** Top-to-bottom display string index (0 = string 1 / highest) */
  stringIndex: number;
  stringNumber: number;
  stringLetter: string;
  fret: number;
  midi: number;
  frenchNote: string;
}

/** Find the easiest playable string & fret for a single note on Guitar, Ukulele, or Bass */
export function findBestFretForNote(
  noteName: string,
  board: 'guitar' | 'ukulele' | 'bass',
  usedStrings?: Set<number>
): FretPosition | null {
  const rawMidi = noteNameToMidi(noteName);
  if (rawMidi === null) return null;
  const spec = FRETBOARD_SPECS[board];
  const minOpen = Math.min(...spec.strings.map((s) => s.openMidi));
  const rawMaxPlayable = Math.max(...spec.strings.map((s) => s.openMidi)) + spec.fretCount;
  const maxPlayable = board === 'ukulele' ? Math.min(rawMaxPlayable, 73) : rawMaxPlayable;

  let midi = rawMidi;
  while (midi < minOpen) midi += 12;
  while (midi > maxPlayable) midi -= 12;

  let best: (FretPosition & { score: number }) | null = null;
  for (let stringIndex = 0; stringIndex < spec.strings.length; stringIndex++) {
    const str = spec.strings[stringIndex];
    if (usedStrings?.has(stringIndex)) continue;
    const fret = midi - str.openMidi;
    if (fret < 0 || fret > spec.fretCount) continue;
    // Prefer open strings and first-position frets (0..5) for beginners
    const score = fret === 0 ? 0 : fret <= 4 ? fret + 0.4 : fret * 1.35 + stringIndex * 0.08;
    if (!best || score < best.score) {
      best = {
        stringIndex,
        stringNumber: str.stringNumber,
        stringLetter: str.letter,
        fret,
        midi,
        frenchNote: midiToFrenchNote(midi),
        score,
      };
    }
  }

  if (!best) return null;
  return {
    stringIndex: best.stringIndex,
    stringNumber: best.stringNumber,
    stringLetter: best.stringLetter,
    fret: best.fret,
    midi: best.midi,
    frenchNote: best.frenchNote,
  };
}

/** Resolve all fretboard positions for either a named chord or a set of MIDI notes */
export function resolveFretboardPositions(
  board: 'guitar' | 'ukulele' | 'bass',
  notes: string[],
  chordSymbol?: string | null
): { positions: FretPosition[]; mutedStringIndices: number[]; shapeCode: string | null } {
  const spec = FRETBOARD_SPECS[board];

  // Use authentic chord voicing diagram when a named chord is active on Guitar or Ukulele
  if (chordSymbol && (board === 'guitar' || board === 'ukulele')) {
    const clean = chordSymbol.trim();
    const dict = board === 'guitar' ? GUITAR_CHORD_SHAPES : UKULELE_CHORD_SHAPES;
    const baseKey = dict[clean]
      ? clean
      : dict[clean.replace(/maj7|7|sus2|sus4|add9/g, '')]
        ? clean.replace(/maj7|7|sus2|sus4|add9/g, '')
        : null;

    if (baseKey) {
      const lowToHigh = dict[baseKey];
      const positions: FretPosition[] = [];
      const mutedStringIndices: number[] = [];
      // spec.strings is high-to-low (index 0 = string 1), while dict is low-to-high
      const len = spec.strings.length;
      lowToHigh.forEach((fret, lowIdx) => {
        const displayIdx = len - 1 - lowIdx;
        const str = spec.strings[displayIdx];
        if (!str) return;
        if (fret < 0) {
          mutedStringIndices.push(displayIdx);
        } else {
          const midi = str.openMidi + fret;
          positions.push({
            stringIndex: displayIdx,
            stringNumber: str.stringNumber,
            stringLetter: str.letter,
            fret,
            midi,
            frenchNote: midiToFrenchNote(midi),
          });
        }
      });
      const shapeCode = lowToHigh.map((f) => (f < 0 ? 'x' : String(f))).join('');
      return { positions, mutedStringIndices, shapeCode };
    }
  }

  // Joint ergonomic solver: guarantees realistic finger span (max 3–4 frets, bass 2–3 frets)
  const midis = Array.from(new Set(notes))
    .map(noteNameToMidi)
    .filter((m): m is number => m !== null);

  const solved = solvePlayableStepFingering(midis, {
    openStrings: spec.strings.map((s) => s.openMidi),
    maxFret: spec.fretCount,
    instrumentKind: board,
  });

  const positions: FretPosition[] = solved.map((pos) => {
    const str = spec.strings[pos.stringIndex];
    return {
      stringIndex: pos.stringIndex,
      stringNumber: str.stringNumber,
      stringLetter: str.letter,
      fret: pos.fret,
      midi: pos.midi,
      frenchNote: midiToFrenchNote(pos.midi),
    };
  });

  return { positions, mutedStringIndices: [], shapeCode: null };
}

/** Extract chord symbol from an arpeggio event fullLabel (e.g. "A4 · Arpège Am" -> "Am") */
export function extractArpeggioChordSymbol(fullLabel?: string | null): string | null {
  if (!fullLabel) return null;
  const match = fullLabel.match(/Arp[eè]ge\s+([A-G][#b]?m?(?:maj7|7|dim|sus[24]|add9)?)/i);
  return match ? match[1].trim() : null;
}

/** Look up chord diagram frets in physical low-to-high string order (G-C-E-A for ukulele, E-A-D-G-B-e for guitar) */
function getChordShapeStrings(
  board: 'guitar' | 'ukulele',
  chordSymbol: string
): Array<SolvedFretNote & { pitchClass: number }> | null {
  const clean = chordSymbol.trim();
  if (!clean) return null;
  const dict = board === 'guitar' ? GUITAR_CHORD_SHAPES : UKULELE_CHORD_SHAPES;
  const stripped = clean.replace(/maj7|7|sus2|sus4|add9/g, '');
  const baseKey = dict[clean] ? clean : dict[stripped] ? stripped : null;
  if (!baseKey) return null;

  const spec = FRETBOARD_SPECS[board];
  const lowToHigh = dict[baseKey];
  const len = spec.strings.length;
  const out: Array<SolvedFretNote & { pitchClass: number }> = [];

  lowToHigh.forEach((fret, lowIdx) => {
    if (fret < 0) return;
    const displayIdx = len - 1 - lowIdx;
    const str = spec.strings[displayIdx];
    if (!str) return;
    const midi = str.openMidi + fret;
    out.push({
      stringIndex: displayIdx,
      fret,
      midi,
      octaveAdjusted: false,
      pitchClass: ((midi % 12) + 12) % 12,
    });
  });

  return out.length > 0 ? out : null;
}

export interface ArpeggioChordTracker {
  lastChord: string | null;
  pcCursor: Record<number, number>;
}

/**
 * Resolve exact fretboard string & fret positions from the chord diagram whenever a step
 * plays a named chord or an arpeggio of a named chord on Guitar or Ukulele.
 * Guarantees that the fret numbers in tablature / GP5 match the exact chord numbers (e.g. Am = 2-0-0-0, C = 0-0-0-3, G = 0-2-3-2).
 */
export function resolveChordGuidedStepFingering(
  board: 'guitar' | 'ukulele',
  stepEvents: LooperNoteEvent[],
  tracker: ArpeggioChordTracker
): SolvedFretNote[] | null {
  if (stepEvents.length !== 1) return null;
  const ev = stepEvents[0];

  // 1. Strummed chord event -> use exact chord diagram shape when pitch classes agree
  if (ev.type === 'chord') {
    const shapeStrings = getChordShapeStrings(board, ev.label);
    if (!shapeStrings) return null;

    const shapePcs = new Set(shapeStrings.map((s) => s.pitchClass));
    const eventMidis = ev.notes
      .map(noteNameToMidi)
      .filter((m): m is number => m !== null);
    if (eventMidis.length === 0) return null;

    const allCompatible = eventMidis.every((m) => shapePcs.has(((m % 12) + 12) % 12));
    if (!allCompatible) return null;

    tracker.lastChord = ev.label;
    tracker.pcCursor = {};
    return shapeStrings
      .map(({ stringIndex, fret, midi, octaveAdjusted }) => ({
        stringIndex,
        fret,
        midi,
        octaveAdjusted,
      }))
      .sort((a, b) => a.stringIndex - b.stringIndex);
  }

  // 2. Arpeggio / 2-string pinch note event ("... · Arpège Am") -> pluck the exact string(s) & fret(s) from the chord shape!
  if (ev.type === 'note' && ev.notes.length >= 1) {
    const arpChord = extractArpeggioChordSymbol(ev.fullLabel);
    if (!arpChord) return null;

    const shapeStrings = getChordShapeStrings(board, arpChord);
    if (!shapeStrings) return null;

    if (tracker.lastChord !== arpChord) {
      tracker.lastChord = arpChord;
      tracker.pcCursor = {};
    }

    const usedStrings = new Set<number>();
    const solved: SolvedFretNote[] = [];

    for (const rawNote of ev.notes) {
      const noteMidi = noteNameToMidi(rawNote);
      if (noteMidi === null) continue;
      const pc = ((noteMidi % 12) + 12) % 12;
      const matches = shapeStrings.filter(
        (s) => s.pitchClass === pc && !usedStrings.has(s.stringIndex)
      );
      if (matches.length === 0) continue;

      const idx = tracker.pcCursor[pc] ?? 0;
      const chosen = matches[idx % matches.length];
      tracker.pcCursor[pc] = (idx + 1) % matches.length;
      usedStrings.add(chosen.stringIndex);

      solved.push({
        stringIndex: chosen.stringIndex,
        fret: chosen.fret,
        midi: chosen.midi,
        octaveAdjusted: chosen.midi !== noteMidi,
      });
    }

    return solved.length > 0 ? solved.sort((a, b) => a.stringIndex - b.stringIndex) : null;
  }

  return null;
}

/** Find matching 17-key kalimba tine for a given note */
export function findKalimbaTineForNote(noteName: string): {
  tine: KalimbaTineDef;
  isSharpApprox: boolean;
} | null {
  const raw = noteNameToMidi(noteName);
  if (raw === null) return null;
  let midi = raw;
  while (midi < 60) midi += 12;
  while (midi > 88) midi -= 12;

  const exact = KALIMBA_17_TINES.find((t) => t.midi === midi);
  if (exact) return { tine: exact, isSharpApprox: false };

  const nearest = KALIMBA_17_TINES.find((t) => t.midi === midi - 1) ?? KALIMBA_17_TINES[8];
  return { tine: nearest, isSharpApprox: true };
}

/** Resolve physically playable 2-thumb Kalimba tines for simultaneous notes */
export function resolvePlayableKalimbaNotes(
  notes: string[]
): Array<{ tine: KalimbaTineDef; isSharpApprox: boolean }> {
  const candidates = notes
    .map((n) => findKalimbaTineForNote(n))
    .filter((f): f is NonNullable<typeof f> => f !== null)
    .map((f) => ({
      index: f.tine.index,
      midi: f.tine.midi,
      side: f.tine.side,
      tine: f.tine,
      isSharpApprox: f.isSharpApprox,
    }));

  return solvePlayableKalimbaTines(candidates).map(({ tine, isSharpApprox }) => ({
    tine,
    isSharpApprox,
  }));
}

/** Resolve playable 2-hand piano MIDI notes (max 1 octave span per hand) mapped to C3..C5 */
export function resolvePlayablePianoMidis(notes: string[]): number[] {
  const raw = notes
    .map((n) => noteNameToMidi(n))
    .filter((m): m is number => m !== null);
  const { allPlayable } = solvePlayableKeyboardHands(raw, 12);
  return Array.from(new Set(allPlayable.map((m) => normalizeMidiToPianoRange(m)))).sort(
    (a, b) => a - b
  );
}

/** Compact fingering cue shown directly on each Melody key in PerformanceKeyboardDeck */
export function getMelodyKeyGuideBadge(
  noteName: string,
  view: RealInstrumentView
): { compact: string; tooltip: string } {
  if (view === 'guitar' || view === 'ukulele' || view === 'bass') {
    const pos = findBestFretForNote(noteName, view);
    if (!pos) return { compact: noteName, tooltip: noteName };
    const fretText = pos.fret === 0 ? 'vide' : `c.${pos.fret}`;
    return {
      compact: `C${pos.stringNumber}·${fretText}`,
      tooltip: `Corde ${pos.stringNumber} (${pos.stringLetter}) · ${pos.fret === 0 ? 'corde à vide (0)' : `case ${pos.fret}`}`,
    };
  }

  if (view === 'kalimba') {
    const found = findKalimbaTineForNote(noteName);
    if (!found) return { compact: noteName, tooltip: noteName };
    const { tine, isSharpApprox } = found;
    const sharp = isSharpApprox ? '#' : '';
    const thumb = tine.side === 'C' ? 'Mil.' : tine.side;
    return {
      compact: `L.${tine.tineLabel}${sharp} (${thumb})`,
      tooltip: `Kalimba lame ${tine.tineLabel}${sharp} · ${tine.side === 'G' ? 'pouce gauche' : tine.side === 'D' ? 'pouce droit' : 'lame centrale'}`,
    };
  }

  // Piano
  const midi = noteNameToMidi(noteName);
  if (midi === null) return { compact: noteName, tooltip: noteName };
  const colorLabel = isBlackMidiKey(midi) ? 'Noire' : 'Blanche';
  return {
    compact: `${colorLabel} · ${midiToFrenchWithOctave(midi)}`,
    tooltip: `Touche ${colorLabel.toLowerCase()} ${midiToFrenchWithOctave(midi)}`,
  };
}

/** Compact fingering cue shown directly on each Chord key in PerformanceKeyboardDeck */
export function getChordKeyGuideBadge(
  chordSymbol: string,
  chordNotes: string[],
  view: RealInstrumentView
): { compact: string; tooltip: string } {
  if (view === 'guitar' || view === 'ukulele') {
    const resolved = resolveFretboardPositions(view, chordNotes, chordSymbol);
    if (resolved.shapeCode) {
      return {
        compact: resolved.shapeCode,
        tooltip: `Position ${view === 'guitar' ? 'guitare' : 'ukulélé'} : ${resolved.shapeCode.split('').join('-')}`,
      };
    }
    const first = resolved.positions[0];
    return first
      ? { compact: `C${first.stringNumber}·c.${first.fret}`, tooltip: `Corde ${first.stringNumber} case ${first.fret}` }
      : { compact: chordSymbol, tooltip: chordSymbol };
  }

  if (view === 'bass') {
    const rootNote = chordNotes[0];
    if (!rootNote) return { compact: chordSymbol, tooltip: chordSymbol };
    return getMelodyKeyGuideBadge(rootNote, 'bass');
  }

  if (view === 'kalimba') {
    const tines = chordNotes
      .slice(0, 3)
      .map((n) => findKalimbaTineForNote(n)?.tine.tineLabel)
      .filter((t): t is string => Boolean(t));
    const unique = Array.from(new Set(tines));
    return {
      compact: unique.length > 0 ? `L.${unique.join('·')}` : chordSymbol,
      tooltip: `Glissé sur les lames Kalimba : ${unique.join(', ')}`,
    };
  }

  // Piano: show French triad notes
  const names = Array.from(
    new Set(
      chordNotes
        .slice(0, 3)
        .map((n) => {
          const m = noteNameToMidi(n);
          return m !== null ? midiToFrenchNote(m) : '';
        })
        .filter(Boolean)
    )
  );
  return {
    compact: names.join('·') || chordSymbol,
    tooltip: `Accord piano : ${names.join(' + ')}`,
  };
}

/** Normalize a list of note names to MIDI pitches in the visible 2-octave piano range (C3..C5, 48..72) */
export function normalizeMidiToPianoRange(midi: number): number {
  let m = Math.round(midi);
  while (m < 48) m += 12;
  while (m > 72) m -= 12;
  return m;
}
