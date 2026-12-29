import {
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  getInstrumentById,
  TECHNO_PADS,
} from '../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  InstrumentId,
  LooperNoteEvent,
  SectionId,
} from '../types/music';
import {
  midiToFrenchLabel,
  noteToMidi,
} from '../components/flMidi/flMidiHelpers';

export interface TablatureSectionBlock {
  section: SectionId;
  roleLabel?: string;
  chordLine: string;
  lines: string[];
  noteSummary: string;
}

export interface GeneratedTablature {
  instrumentId: InstrumentId;
  instrumentName: string;
  tabStyleLabel: string;
  tuningLabel: string;
  sections: TablatureSectionBlock[];
  plainText: string;
}

interface StringTuning {
  styleLabel: string;
  tuningLabel: string;
  /** High-to-low display order (top line = highest string, classic TAB convention) */
  strings: Array<{ label: string; openMidi: number }>;
  maxFret: number;
}

const STRING_TUNINGS: Partial<Record<InstrumentId, StringTuning>> = {
  guitar: {
    styleLabel: 'Tablature Guitare 6 cordes',
    tuningLabel: 'Accordage standard : E A D G B e',
    strings: [
      { label: 'e', openMidi: 64 }, // E4
      { label: 'B', openMidi: 59 }, // B3
      { label: 'G', openMidi: 55 }, // G3
      { label: 'D', openMidi: 50 }, // D3
      { label: 'A', openMidi: 45 }, // A2
      { label: 'E', openMidi: 40 }, // E2
    ],
    maxFret: 17,
  },
  guitar_nylon: {
    styleLabel: 'Tablature Guitare classique 6 cordes',
    tuningLabel: 'Accordage standard : E A D G B e',
    strings: [
      { label: 'e', openMidi: 64 },
      { label: 'B', openMidi: 59 },
      { label: 'G', openMidi: 55 },
      { label: 'D', openMidi: 50 },
      { label: 'A', openMidi: 45 },
      { label: 'E', openMidi: 40 },
    ],
    maxFret: 17,
  },
  guitar_electric: {
    styleLabel: 'Tablature Guitare électrique 6 cordes',
    tuningLabel: 'Accordage standard : E A D G B e',
    strings: [
      { label: 'e', openMidi: 64 },
      { label: 'B', openMidi: 59 },
      { label: 'G', openMidi: 55 },
      { label: 'D', openMidi: 50 },
      { label: 'A', openMidi: 45 },
      { label: 'E', openMidi: 40 },
    ],
    maxFret: 19,
  },
  ukulele: {
    styleLabel: 'Tablature Ukulélé 4 cordes',
    tuningLabel: 'Accordage standard : G C E A',
    strings: [
      { label: 'A', openMidi: 69 }, // A4
      { label: 'E', openMidi: 64 }, // E4
      { label: 'C', openMidi: 60 }, // C4
      { label: 'G', openMidi: 67 }, // G4 (re-entrant)
    ],
    maxFret: 12,
  },
  violin: {
    styleLabel: 'Tablature Violon 4 cordes (cases = demi-tons)',
    tuningLabel: 'Cordes : G3 · D4 · A4 · E5',
    strings: [
      { label: 'E', openMidi: 76 },
      { label: 'A', openMidi: 69 },
      { label: 'D', openMidi: 62 },
      { label: 'G', openMidi: 55 },
    ],
    maxFret: 12,
  },
  cello: {
    styleLabel: 'Tablature Violoncelle 4 cordes (cases = demi-tons)',
    tuningLabel: 'Cordes : C2 · G2 · D3 · A3',
    strings: [
      { label: 'A', openMidi: 57 },
      { label: 'D', openMidi: 50 },
      { label: 'G', openMidi: 43 },
      { label: 'C', openMidi: 36 },
    ],
    maxFret: 12,
  },
  synth_bass: {
    styleLabel: 'Tablature Basse 4 cordes',
    tuningLabel: 'Accordage standard : E A D G',
    strings: [
      { label: 'G', openMidi: 43 },
      { label: 'D', openMidi: 38 },
      { label: 'A', openMidi: 33 },
      { label: 'E', openMidi: 28 },
    ],
    maxFret: 17,
  },
};

// Kalimba 17-key C Major tine numbers
const KALIMBA_TINES: Record<number, string> = {
  60: '1',  // C4
  62: '2',  // D4
  64: '3',  // E4
  65: '4',  // F4
  67: '5',  // G4
  69: '6',  // A4
  71: '7',  // B4
  72: '1°', // C5
  74: '2°', // D5
  76: '3°', // E5
  77: '4°', // F5
  79: '5°', // G5
  81: '6°', // A5
  83: '7°', // B5
  84: '1°°',// C6
  86: '2°°',// D6
  88: '3°°',// E6
};

function midiToKalimbaTine(midi: number): string {
  let m = midi;
  while (m < 60) m += 12;
  while (m > 88) m -= 12;
  if (KALIMBA_TINES[m]) return KALIMBA_TINES[m];
  // Sharp/flat fallback: nearest lower natural + '#'
  const lower = KALIMBA_TINES[m - 1];
  return lower ? `${lower}#` : `${midiToFrenchLabel(m)}`;
}

/** Find best playable string & fret for a MIDI pitch, avoiding already-used strings in the same step */
function findBestStringFret(
  midi: number,
  tuning: StringTuning,
  usedStrings: Set<number>
): { stringIndex: number; fret: number } | null {
  // Bring note into playable instrument range by octaves if needed
  const minPlayable = Math.min(...tuning.strings.map((s) => s.openMidi));
  const maxPlayable = Math.max(...tuning.strings.map((s) => s.openMidi)) + tuning.maxFret;
  let target = midi;
  while (target < minPlayable) target += 12;
  while (target > maxPlayable) target -= 12;

  let best: { stringIndex: number; fret: number; score: number } | null = null;
  for (let i = 0; i < tuning.strings.length; i++) {
    if (usedStrings.has(i)) continue;
    const fret = target - tuning.strings[i].openMidi;
    if (fret < 0 || fret > tuning.maxFret) continue;
    // Prefer open strings and lower positions (0..5) for easy playability
    const score = fret === 0 ? 0 : fret <= 5 ? fret + 0.5 : fret * 1.4;
    if (!best || score < best.score) {
      best = { stringIndex: i, fret, score };
    }
  }
  return best ? { stringIndex: best.stringIndex, fret: best.fret } : null;
}

function padCell(text: string, width: number, fillChar = '-'): string {
  const trimmed = text.slice(0, width);
  const rem = Math.max(0, width - trimmed.length);
  return trimmed + fillChar.repeat(rem);
}

function buildBeatHeader(cellWidth: number, prefixWidth: number): string {
  const prefix = ' '.repeat(prefixWidth);
  let line = prefix;
  for (let step = 0; step < 16; step++) {
    if (step % 4 === 0 && step > 0) line += ' ';
    const marker = step % 4 === 0 ? `${Math.floor(step / 4) + 1}` : '·';
    line += padCell(marker, cellWidth, ' ');
  }
  return line;
}

function buildChordHeader(
  events: LooperNoteEvent[],
  cellWidth: number,
  prefixWidth: number
): string {
  const prefix = ' '.repeat(prefixWidth);
  let line = prefix;
  let hasAny = false;
  for (let step = 0; step < 16; step++) {
    if (step % 4 === 0 && step > 0) line += ' ';
    const chord = events.find((e) => e.step === step && e.type === 'chord');
    if (chord) {
      hasAny = true;
      line += padCell(chord.label, cellWidth, ' ');
    } else {
      line += ' '.repeat(cellWidth);
    }
  }
  return hasAny ? line : '';
}

function buildStringTabLines(
  events: LooperNoteEvent[],
  tuning: StringTuning
): { lines: string[]; chordLine: string; noteSummary: string } {
  const cellWidth = 3;
  const prefixWidth = 4; // "e |-"
  const matrix: string[][] = tuning.strings.map(() => Array(16).fill('---'));
  const summaryParts: string[] = [];

  for (let step = 0; step < 16; step++) {
    const stepEvs = events.filter((e) => e.step === step);
    if (stepEvs.length === 0) continue;

    const usedStrings = new Set<number>();
    const midis = stepEvs
      .flatMap((e) => e.notes)
      .map(noteToMidi)
      .filter((m): m is number => m !== null)
      .sort((a, b) => a - b);

    const stepLabels: string[] = [];
    for (const m of midis) {
      const pos = findBestStringFret(m, tuning, usedStrings);
      if (pos) {
        usedStrings.add(pos.stringIndex);
        matrix[pos.stringIndex][step] = padCell(String(pos.fret), cellWidth, '-');
      }
      stepLabels.push(midiToFrenchLabel(m));
    }

    if (stepLabels.length > 0) {
      const unique = Array.from(new Set(stepLabels));
      summaryParts.push(`t${step + 1}:${unique.join('+')}`);
    }
  }

  const beatHeader = buildBeatHeader(cellWidth, prefixWidth);
  const chordLine = buildChordHeader(events, cellWidth, prefixWidth);
  const lines: string[] = [beatHeader];

  tuning.strings.forEach((str, sIdx) => {
    let row = `${str.label.padEnd(2, ' ')}|-`;
    for (let step = 0; step < 16; step++) {
      if (step % 4 === 0 && step > 0) row += '|';
      row += matrix[sIdx][step];
    }
    row += '|';
    lines.push(row);
  });

  return {
    lines,
    chordLine,
    noteSummary: summaryParts.join(' · '),
  };
}

function buildPercussionTabLines(
  instId: 'drums' | 'techno_kick' | 'sampler',
  events: LooperNoteEvent[],
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>
): { lines: string[]; noteSummary: string } {
  const cellWidth = 2;
  const prefixWidth = 10;
  const rows =
    instId === 'drums'
      ? DRUM_PADS.map((p) => ({ id: p.id, label: p.shortName.slice(0, 7) }))
      : instId === 'techno_kick'
        ? TECHNO_PADS.map((p) => ({ id: p.id, label: p.shortName.slice(0, 7) }))
        : CUSTOM_SAMPLE_SLOTS.map((s) => ({
            id: s.id,
            label: (customSamples[s.id]?.name ?? s.defaultName).slice(0, 7),
          }));

  const usedRows = rows.filter((r) => events.some((ev) => ev.notes[0] === r.id));
  const displayRows = usedRows.length > 0 ? usedRows : rows.slice(0, 4);

  const lines: string[] = [buildBeatHeader(cellWidth, prefixWidth)];
  const hitsSummary: string[] = [];

  for (const r of displayRows) {
    let line = `${r.label.padEnd(8, ' ')}|-`;
    const hitSteps: number[] = [];
    for (let step = 0; step < 16; step++) {
      if (step % 4 === 0 && step > 0) line += '|';
      const has = events.some((ev) => ev.step === step && ev.notes[0] === r.id);
      if (has) hitSteps.push(step + 1);
      line += has ? 'x-' : '--';
    }
    line += '|';
    lines.push(line);
    if (hitSteps.length > 0) {
      hitsSummary.push(`${r.label}: t${hitSteps.join(',')}`);
    }
  }

  return {
    lines,
    noteSummary: hitsSummary.join(' · '),
  };
}

function buildKalimbaTabLines(
  events: LooperNoteEvent[]
): { lines: string[]; chordLine: string; noteSummary: string } {
  const cellWidth = 4;
  const prefixWidth = 8;
  const tineRow = Array<string>(16).fill('----');
  const noteRow = Array<string>(16).fill('----');
  const summaryParts: string[] = [];

  for (let step = 0; step < 16; step++) {
    const stepEvs = events.filter((e) => e.step === step);
    if (stepEvs.length === 0) continue;
    const midis = stepEvs
      .flatMap((e) => e.notes)
      .map(noteToMidi)
      .filter((m): m is number => m !== null)
      .sort((a, b) => b - a);
    if (midis.length === 0) continue;

    const topMidi = midis[0];
    tineRow[step] = padCell(midiToKalimbaTine(topMidi), cellWidth, '-');
    noteRow[step] = padCell(midiToFrenchLabel(topMidi), cellWidth, '-');
    summaryParts.push(`t${step + 1}:${midis.map(midiToKalimbaTine).join('+')}`);
  }

  const chordLine = buildChordHeader(events, cellWidth, prefixWidth);
  const formatLane = (label: string, arr: string[]) => {
    let s = `${label.padEnd(6, ' ')}|-`;
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0 && i > 0) s += '|';
      s += arr[i];
    }
    return s + '|';
  };

  return {
    chordLine,
    lines: [
      buildBeatHeader(cellWidth, prefixWidth),
      formatLane('Lames', tineRow),
      formatLane('Notes', noteRow),
    ],
    noteSummary: summaryParts.join(' · '),
  };
}

function buildKeyboardSheetLines(
  events: LooperNoteEvent[]
): { lines: string[]; chordLine: string; noteSummary: string } {
  const cellWidth = 5;
  const prefixWidth = 9;
  const highRow = Array<string>(16).fill('-----');
  const lowRow = Array<string>(16).fill('-----');
  let hasLow = false;
  const summaryParts: string[] = [];

  for (let step = 0; step < 16; step++) {
    const stepEvs = events.filter((e) => e.step === step);
    if (stepEvs.length === 0) continue;

    const midis = stepEvs
      .flatMap((e) => e.notes)
      .map(noteToMidi)
      .filter((m): m is number => m !== null)
      .sort((a, b) => a - b);

    const highMidis = midis.filter((m) => m >= 60);
    const lowMidis = midis.filter((m) => m < 60);

    if (highMidis.length > 0) {
      const top = highMidis[highMidis.length - 1];
      const oct = Math.floor(top / 12) - 1;
      highRow[step] = padCell(`${midiToFrenchLabel(top)}${oct}`, cellWidth, '-');
    }
    if (lowMidis.length > 0) {
      hasLow = true;
      const root = lowMidis[0];
      const oct = Math.floor(root / 12) - 1;
      lowRow[step] = padCell(`${midiToFrenchLabel(root)}${oct}`, cellWidth, '-');
    }

    const chordEv = stepEvs.find((e) => e.type === 'chord');
    if (chordEv) {
      summaryParts.push(`t${step + 1}:${chordEv.label}`);
    } else if (midis.length > 0) {
      summaryParts.push(
        `t${step + 1}:${Array.from(new Set(midis.map((m) => `${midiToFrenchLabel(m)}${Math.floor(m / 12) - 1}`))).join('+')}`
      );
    }
  }

  const formatLane = (label: string, arr: string[]) => {
    let s = `${label.padEnd(7, ' ')}|-`;
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0 && i > 0) s += '|';
      s += arr[i];
    }
    return s + '|';
  };

  const lines: string[] = [buildBeatHeader(cellWidth, prefixWidth)];
  lines.push(formatLane('Aigus', highRow));
  if (hasLow) {
    lines.push(formatLane('Graves', lowRow));
  }

  return {
    chordLine: buildChordHeader(events, cellWidth, prefixWidth),
    lines,
    noteSummary: summaryParts.join(' · '),
  };
}

export function generateInstrumentTablature(params: {
  instrumentId: InstrumentId;
  songName: string;
  bpm: number;
  scaleName: string;
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  events: LooperNoteEvent[];
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
}): GeneratedTablature {
  const {
    instrumentId,
    songName,
    bpm,
    scaleName,
    sections,
    sectionLabels,
    events,
    customSamples,
  } = params;

  const cfg = getInstrumentById(instrumentId);
  const instEvents = events.filter((e) => e.instrument === instrumentId);

  const stringTuning = STRING_TUNINGS[instrumentId];
  let tabStyleLabel = 'Partition simplifiée (Notes & Accords)';
  let tuningLabel = 'Main droite (Aigus ≥ Do4) / Main gauche (Graves < Do4)';

  if (stringTuning) {
    tabStyleLabel = stringTuning.styleLabel;
    tuningLabel = stringTuning.tuningLabel;
  } else if (instrumentId === 'kalimba') {
    tabStyleLabel = 'Tablature Kalimba (Numéros de lames)';
    tuningLabel = 'Kalimba 17 lames en Do majeur (1 = Do, 2 = Ré, 3 = Mi...)';
  } else if (instrumentId === 'drums') {
    tabStyleLabel = 'Tablature Batterie (16 temps)';
    tuningLabel = 'x = coup joué · 4 temps divisés en 16 doubles croches';
  } else if (instrumentId === 'techno_kick') {
    tabStyleLabel = 'Tablature Rythme Techno (16 temps)';
    tuningLabel = 'x = coup joué · 4 temps divisés en 16 doubles croches';
  } else if (instrumentId === 'sampler') {
    tabStyleLabel = 'Grille des Bruitages (16 temps)';
    tuningLabel = 'x = déclenchement du bruitage';
  }

  // Only render sections that contain at least 1 event for this instrument (or first section if empty)
  const relevantSections = sections.filter((sec) =>
    instEvents.some((e) => (e.section ?? 'A') === sec)
  );
  const targetSections = relevantSections.length > 0 ? relevantSections : [sections[0] ?? 'A'];

  const blocks: TablatureSectionBlock[] = targetSections.map((sec) => {
    const secEvents = instEvents.filter((e) => (e.section ?? 'A') === sec);

    if (stringTuning) {
      const built = buildStringTabLines(secEvents, stringTuning);
      return {
        section: sec,
        roleLabel: sectionLabels[sec],
        chordLine: built.chordLine,
        lines: built.lines,
        noteSummary: built.noteSummary,
      };
    }

    if (instrumentId === 'drums' || instrumentId === 'techno_kick' || instrumentId === 'sampler') {
      const built = buildPercussionTabLines(instrumentId, secEvents, customSamples);
      return {
        section: sec,
        roleLabel: sectionLabels[sec],
        chordLine: '',
        lines: built.lines,
        noteSummary: built.noteSummary,
      };
    }

    if (instrumentId === 'kalimba') {
      const built = buildKalimbaTabLines(secEvents);
      return {
        section: sec,
        roleLabel: sectionLabels[sec],
        chordLine: built.chordLine,
        lines: built.lines,
        noteSummary: built.noteSummary,
      };
    }

    const built = buildKeyboardSheetLines(secEvents);
    return {
      section: sec,
      roleLabel: sectionLabels[sec],
      chordLine: built.chordLine,
      lines: built.lines,
      noteSummary: built.noteSummary,
    };
  });

  // Build neat plain-text document for Copy & Download (.txt)
  const textLines: string[] = [
    `${songName || 'Ma composition'} — ${cfg.name}`,
    `${tabStyleLabel} · ${bpm} BPM · Gamme : ${scaleName}`,
    `${tuningLabel}`,
    '='.repeat(68),
    '',
  ];

  for (const blk of blocks) {
    textLines.push(
      `[Section ${blk.section}${blk.roleLabel ? ` — ${blk.roleLabel}` : ''}]`
    );
    if (blk.chordLine) textLines.push(blk.chordLine);
    blk.lines.forEach((l) => textLines.push(l));
    if (blk.noteSummary) {
      textLines.push(`Notes : ${blk.noteSummary}`);
    }
    textLines.push('');
  }

  return {
    instrumentId,
    instrumentName: cfg.name,
    tabStyleLabel,
    tuningLabel,
    sections: blocks,
    plainText: textLines.join('\n'),
  };
}
