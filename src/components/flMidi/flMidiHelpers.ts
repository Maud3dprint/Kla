import {
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  TECHNO_PADS,
} from '../../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  InstrumentId,
  LooperNoteEvent,
  ScaleDefinition,
} from '../../types/music';

export const FL_STEPS = Array.from({ length: 16 }, (_, i) => i);

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

const FRENCH_NOTE_MAP: Record<string, string> = {
  C: 'Do',
  'C#': 'Do#',
  D: 'Ré',
  'D#': 'Mib',
  E: 'Mi',
  F: 'Fa',
  'F#': 'Fa#',
  G: 'Sol',
  'G#': 'Sol#',
  A: 'La',
  'A#': 'Sib',
  B: 'Si',
};

const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export interface ChromaticRow {
  rowKey: string;
  midi: number;
  note: string;
  pitchClass: number;
  octave: number;
  isBlack: boolean;
  frenchName: string;
  isC: boolean;
}

/** Parse 'C#4' / 'Bb3' / 'E2' to MIDI number (C4 = 60). Returns null if invalid. */
export function noteToMidi(note: string): number | null {
  const match = note.trim().match(/^([A-Ga-g])([#b]?)(-?\d+)$/);
  if (!match) return null;
  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const octave = parseInt(match[3], 10);
  const baseMap: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  let pc = baseMap[letter];
  if (pc === undefined) return null;
  if (accidental === '#') pc += 1;
  if (accidental === 'b') pc -= 1;
  return (octave + 1) * 12 + pc;
}

/** MIDI number (C4 = 60) -> 'C4' */
export function midiToNoteName(midi: number): string {
  const clamped = Math.max(24, Math.min(96, Math.round(midi)));
  const pc = ((clamped % 12) + 12) % 12;
  const octave = Math.floor(clamped / 12) - 1;
  return `${NOTE_NAMES_SHARP[pc]}${octave}`;
}

export function midiToFrenchLabel(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const sharp = NOTE_NAMES_SHARP[pc];
  return FRENCH_NOTE_MAP[sharp] ?? sharp;
}

export function noteToFrenchShort(note: string): string {
  const midi = noteToMidi(note);
  if (midi === null) return note;
  return midiToFrenchLabel(midi);
}

/** Full chromatic rows from C6 (84) down to C2 (36) = 49 keys (classic FL Studio Piano Roll range) */
export const CHROMATIC_ROWS: ChromaticRow[] = Array.from({ length: 49 }, (_, i) => {
  const midi = 84 - i; // C6 down to C2
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const note = `${NOTE_NAMES_SHARP[pc]}${octave}`;
  return {
    rowKey: note,
    midi,
    note,
    pitchClass: pc,
    octave,
    isBlack: BLACK_PITCH_CLASSES.has(pc),
    frenchName: FRENCH_NOTE_MAP[NOTE_NAMES_SHARP[pc]] ?? NOTE_NAMES_SHARP[pc],
    isC: pc === 0,
  };
});

/** Extract the set of pitch classes (0..11) belonging to the active scale */
export function getScalePitchClasses(scale: ScaleDefinition): Set<number> {
  const pcs = new Set<number>();
  for (const m of scale.melody) {
    const midi = noteToMidi(m.note);
    if (midi !== null) pcs.add(((midi % 12) + 12) % 12);
  }
  return pcs;
}

export function getScaleRootPitchClass(scale: ScaleDefinition): number {
  const first = scale.melody[0];
  if (!first) return 0;
  const midi = noteToMidi(first.note);
  return midi !== null ? ((midi % 12) + 12) % 12 : 0;
}

/** Convert Tone.js duration string into integer 16th-note step span (1..16) */
export function durationToSteps(duration?: string): number {
  if (!duration) return 2;
  const d = duration.trim();
  if (d === '32n' || d === '16n') return 1;
  if (d === '8n') return 2;
  if (d === '8n.') return 3;
  if (d === '4n') return 4;
  if (d === '4n.') return 6;
  if (d === '2n') return 8;
  if (d === '2n.') return 12;
  if (d === '1n') return 16;
  const m = d.match(/^0:0:(\d+)$/);
  if (m) {
    return Math.max(1, Math.min(16, parseInt(m[1], 10)));
  }
  return 2;
}

/** Convert integer 16th-note step span (1..16) into Tone.js duration string */
export function stepsToDuration(steps: number): string {
  const s = Math.max(1, Math.min(16, Math.round(steps)));
  if (s === 1) return '16n';
  if (s === 2) return '8n';
  if (s === 3) return '8n.';
  if (s === 4) return '4n';
  if (s === 6) return '4n.';
  if (s === 8) return '2n';
  if (s === 12) return '2n.';
  if (s === 16) return '1n';
  return `0:0:${s}`;
}

export interface FlDurationPreset {
  steps: number;
  duration: string;
  label: string;
  short: string;
}

export const FL_DURATION_PRESETS: FlDurationPreset[] = [
  { steps: 1, duration: '16n', label: 'Double croche (1 pas)', short: '1/16' },
  { steps: 2, duration: '8n', label: 'Croche (2 pas)', short: '1/8' },
  { steps: 4, duration: '4n', label: 'Noire (4 pas)', short: '1/4' },
  { steps: 8, duration: '2n', label: 'Blanche (8 pas)', short: '1/2' },
  { steps: 16, duration: '1n', label: 'Ronde (16 pas)', short: '1 mes' },
];

export interface ChordStampTemplate {
  id: string;
  label: string;
  short: string;
  intervals: number[];
}

export const CHORD_STAMP_TEMPLATES: ChordStampTemplate[] = [
  { id: 'major', label: 'Majeur (triade)', short: 'Maj', intervals: [0, 4, 7] },
  { id: 'minor', label: 'Mineur (triade)', short: 'Min', intervals: [0, 3, 7] },
  { id: 'maj7', label: 'Majeur 7e', short: 'Maj7', intervals: [0, 4, 7, 11] },
  { id: 'min7', label: 'Mineur 7e', short: 'Min7', intervals: [0, 3, 7, 10] },
  { id: 'sus4', label: 'Suspendu 4', short: 'Sus4', intervals: [0, 5, 7] },
  { id: 'power', label: 'Power Chord (5e)', short: '5e', intervals: [0, 7, 12] },
  { id: 'octave', label: 'Octave doublée', short: 'Oct', intervals: [0, 12] },
];

export interface PadRowDef {
  id: string;
  label: string;
  sub: string;
  type: 'drum' | 'techno' | 'sample';
  duration: string;
}

export function getPadRowsForInstrument(
  instrument: InstrumentId,
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>
): PadRowDef[] | null {
  if (instrument === 'drums') {
    return DRUM_PADS.map((p) => ({
      id: p.id,
      label: p.name,
      sub: p.shortName,
      type: 'drum',
      duration: '16n',
    }));
  }
  if (instrument === 'techno_kick') {
    return TECHNO_PADS.map((p) => ({
      id: p.id,
      label: p.name,
      sub: p.shortName,
      type: 'techno',
      duration: '16n',
    }));
  }
  if (instrument === 'sampler') {
    return CUSTOM_SAMPLE_SLOTS.map((slot) => {
      const meta = customSamples[slot.id];
      return {
        id: slot.id,
        label: meta?.name ?? slot.defaultName,
        sub: meta ? `${meta.durationSec.toFixed(1)}s` : 'Vide',
        type: 'sample',
        duration: '4n',
      };
    });
  }
  return null;
}

/** Build a clean single melodic LooperNoteEvent payload */
export function makeSingleNoteEvent(
  instrument: InstrumentId,
  section: string,
  step: number,
  midi: number,
  duration: string,
  velocity = 0.82
): Omit<LooperNoteEvent, 'id'> {
  const note = midiToNoteName(midi);
  const fr = midiToFrenchLabel(midi);
  return {
    step: ((step % 16) + 16) % 16,
    section,
    instrument,
    type: 'note',
    notes: [note],
    label: fr,
    fullLabel: `${fr} (${note})`,
    duration,
    velocity: Math.max(0.12, Math.min(1, velocity)),
  };
}

/** Transpose a single event by `semitones` (works for both 'note' and 'chord' events) */
export function transposeLooperEvent(ev: LooperNoteEvent, semitones: number): LooperNoteEvent {
  if (ev.type === 'drum' || ev.type === 'techno' || ev.type === 'sample') return ev;
  const shiftedNotes = ev.notes.map((n) => {
    const m = noteToMidi(n);
    return m === null ? n : midiToNoteName(m + semitones);
  });
  if (ev.type === 'note') {
    const m = noteToMidi(shiftedNotes[0]);
    const fr = m !== null ? midiToFrenchLabel(m) : ev.label;
    return {
      ...ev,
      notes: shiftedNotes,
      label: fr,
      fullLabel: `${fr} (${shiftedNotes[0]})`,
    };
  }
  return {
    ...ev,
    notes: shiftedNotes,
  };
}

/** Format volume 0..100 into FL-style dB readout */
export function volumeToDbLabel(vol: number): string {
  if (vol <= 0) return '-∞ dB';
  const db = 20 * Math.log10(vol / 100);
  return `${db >= -0.05 ? '0.0' : db.toFixed(1)} dB`;
}

/** Distinct pleasant pattern clip colors (like FL Studio Playlist clip colors) */
const PATTERN_COLORS = [
  '#4EA8DE',
  '#FF8A1E',
  '#52B788',
  '#E06C75',
  '#C678DD',
  '#E5C07B',
  '#56B6C2',
  '#F472B6',
];

export function getPatternColor(index: number): string {
  return PATTERN_COLORS[((index % PATTERN_COLORS.length) + PATTERN_COLORS.length) % PATTERN_COLORS.length];
}
