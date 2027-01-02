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
import {
  getHandCenterFret,
  isMonophonicInstrument,
  solvePlayableKalimbaTines,
  solvePlayableKeyboardHands,
  solvePlayableStepFingering,
  StringInstrumentKind,
} from './fretboardFingering';
import {
  ArpeggioChordTracker,
  extractArpeggioChordSymbol,
  findKalimbaTineForNote,
  resolveChordGuidedStepFingering,
} from './realInstrumentGuide';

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
  kind: StringInstrumentKind;
  styleLabel: string;
  tuningLabel: string;
  /** High-to-low display order (top line = highest string, classic TAB convention) */
  strings: Array<{ label: string; openMidi: number }>;
  maxFret: number;
}

const STRING_TUNINGS: Partial<Record<InstrumentId, StringTuning>> = {
  guitar: {
    kind: 'guitar',
    styleLabel: 'Tablature Guitare 6 cordes',
    tuningLabel: 'Accordage standard : E A D G B e · Doigtés réalistes (écart max 3–4 cases)',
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
    kind: 'guitar',
    styleLabel: 'Tablature Guitare classique 6 cordes',
    tuningLabel: 'Accordage standard : E A D G B e · Doigtés réalistes (écart max 3–4 cases)',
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
    kind: 'guitar',
    styleLabel: 'Tablature Guitare électrique 6 cordes',
    tuningLabel: 'Accordage standard : E A D G B e · Doigtés réalistes (écart max 3–4 cases)',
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
    kind: 'ukulele',
    styleLabel: 'Tablature Ukulélé 4 cordes',
    tuningLabel: 'Accordage standard : G C E A · 1re position (cases 0–4, doigtés réalistes)',
    strings: [
      { label: 'A', openMidi: 69 }, // A4
      { label: 'E', openMidi: 64 }, // E4
      { label: 'C', openMidi: 60 }, // C4
      { label: 'G', openMidi: 67 }, // G4 (re-entrant)
    ],
    maxFret: 12,
  },
  violin: {
    kind: 'violin',
    styleLabel: 'Tablature Violon 4 cordes (cases = demi-tons)',
    tuningLabel: 'Cordes : G3 · D4 · A4 · E5 · Doubles cordes voisines (écart max 3–4 demi-tons)',
    strings: [
      { label: 'E', openMidi: 76 },
      { label: 'A', openMidi: 69 },
      { label: 'D', openMidi: 62 },
      { label: 'G', openMidi: 55 },
    ],
    maxFret: 12,
  },
  cello: {
    kind: 'cello',
    styleLabel: 'Tablature Violoncelle 4 cordes (cases = demi-tons)',
    tuningLabel: 'Cordes : C2 · G2 · D3 · A3 · Doubles cordes voisines (écart max 3–4 demi-tons)',
    strings: [
      { label: 'A', openMidi: 57 },
      { label: 'D', openMidi: 50 },
      { label: 'G', openMidi: 43 },
      { label: 'C', openMidi: 36 },
    ],
    maxFret: 12,
  },
  synth_bass: {
    kind: 'bass',
    styleLabel: 'Tablature Basse 4 cordes',
    tuningLabel: 'Accordage standard : E A D G · Doigtés réalistes (écart max 2–3 cases)',
    strings: [
      { label: 'G', openMidi: 43 },
      { label: 'D', openMidi: 38 },
      { label: 'A', openMidi: 33 },
      { label: 'E', openMidi: 28 },
    ],
    maxFret: 17,
  },
};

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
  let lastShownChord: string | null = null;
  for (let step = 0; step < 16; step++) {
    if (step % 4 === 0 && step > 0) line += ' ';
    const stepEvs = events.filter((e) => e.step === step);
    const chord = stepEvs.find((e) => e.type === 'chord');
    let labelToShow: string | null = null;
    if (chord) {
      labelToShow = chord.label;
      lastShownChord = chord.label;
    } else {
      const arpEv = stepEvs.find((e) => e.type === 'note' && extractArpeggioChordSymbol(e.fullLabel));
      const arpSym = arpEv ? extractArpeggioChordSymbol(arpEv.fullLabel) : null;
      if (arpSym && arpSym !== lastShownChord) {
        labelToShow = arpSym;
        lastShownChord = arpSym;
      }
    }

    if (labelToShow) {
      hasAny = true;
      line += padCell(labelToShow, cellWidth, ' ');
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

  const openStrings = tuning.strings.map((s) => s.openMidi);
  let prevHandFret: number | null = null;
  const arpTracker: ArpeggioChordTracker = { lastChord: null, pcCursor: {} };

  for (let step = 0; step < 16; step++) {
    const stepEvs = events.filter((e) => e.step === step);
    if (stepEvs.length === 0) continue;

    const chordGuided =
      tuning.kind === 'guitar' || tuning.kind === 'ukulele'
        ? resolveChordGuidedStepFingering(tuning.kind, stepEvs, arpTracker)
        : null;

    const solved =
      chordGuided ??
      solvePlayableStepFingering(
        stepEvs
          .flatMap((e) => e.notes)
          .map(noteToMidi)
          .filter((m): m is number => m !== null)
          .sort((a, b) => a - b),
        {
          openStrings,
          maxFret: tuning.maxFret,
          instrumentKind: tuning.kind,
          prevHandFret,
        }
      );

    const center = getHandCenterFret(solved);
    if (center !== null) prevHandFret = center;

    const stepLabels: string[] = [];
    for (const pos of solved) {
      matrix[pos.stringIndex][step] = padCell(String(pos.fret), cellWidth, '-');
      stepLabels.push(midiToFrenchLabel(pos.midi));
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

    const tineCandidates = stepEvs
      .flatMap((e) => e.notes)
      .map((noteName) => {
        const found = findKalimbaTineForNote(noteName);
        if (!found) return null;
        return {
          index: found.tine.index,
          midi: found.tine.midi,
          side: found.tine.side,
          label: `${found.tine.tineLabel}${found.isSharpApprox ? '#' : ''}`,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const playable = solvePlayableKalimbaTines(tineCandidates);
    if (playable.length === 0) continue;

    const top = [...playable].sort((a, b) => b.midi - a.midi)[0];
    tineRow[step] = padCell(top.label, cellWidth, '-');
    noteRow[step] = padCell(midiToFrenchLabel(top.midi), cellWidth, '-');
    summaryParts.push(`t${step + 1}:${playable.map((p) => p.label).join('+')}`);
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
  events: LooperNoteEvent[],
  instrumentId: InstrumentId
): { lines: string[]; chordLine: string; noteSummary: string } {
  const cellWidth = 5;
  const prefixWidth = 9;
  const monophonic = isMonophonicInstrument(instrumentId);
  const highRow = Array<string>(16).fill('-----');
  const lowRow = Array<string>(16).fill('-----');
  let hasLow = false;
  const summaryParts: string[] = [];

  for (let step = 0; step < 16; step++) {
    const stepEvs = events.filter((e) => e.step === step);
    if (stepEvs.length === 0) continue;

    const rawMidis = stepEvs
      .flatMap((e) => e.notes)
      .map(noteToMidi)
      .filter((m): m is number => m !== null)
      .sort((a, b) => a - b);

    if (rawMidis.length === 0) continue;

    if (monophonic) {
      // Instruments à vent / solo : 1 seule note réalisable à la fois (mélodie principale)
      const lead = rawMidis[rawMidis.length - 1];
      const oct = Math.floor(lead / 12) - 1;
      const label = `${midiToFrenchLabel(lead)}${oct}`;
      highRow[step] = padCell(label, cellWidth, '-');
      summaryParts.push(`t${step + 1}:${label}`);
      continue;
    }

    // Claviers / Piano / Harpe / Accordéon : répartition 2 mains avec écart max 1 octave par main
    const { leftHand, rightHand, allPlayable } = solvePlayableKeyboardHands(rawMidis, 12);

    if (rightHand.length > 0) {
      const top = rightHand[rightHand.length - 1];
      const oct = Math.floor(top / 12) - 1;
      highRow[step] = padCell(`${midiToFrenchLabel(top)}${oct}`, cellWidth, '-');
    }
    if (leftHand.length > 0) {
      hasLow = true;
      const root = leftHand[0];
      const oct = Math.floor(root / 12) - 1;
      lowRow[step] = padCell(`${midiToFrenchLabel(root)}${oct}`, cellWidth, '-');
    }

    const chordEv = stepEvs.find((e) => e.type === 'chord');
    if (chordEv) {
      summaryParts.push(`t${step + 1}:${chordEv.label}`);
    } else if (allPlayable.length > 0) {
      summaryParts.push(
        `t${step + 1}:${Array.from(
          new Set(allPlayable.map((m) => `${midiToFrenchLabel(m)}${Math.floor(m / 12) - 1}`))
        ).join('+')}`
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
  lines.push(formatLane(monophonic ? 'Mélodie' : 'Main D', highRow));
  if (!monophonic && hasLow) {
    lines.push(formatLane('Main G', lowRow));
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
  const isMonoWind = isMonophonicInstrument(instrumentId);
  let tabStyleLabel = isMonoWind
    ? 'Partition solo (1 note à la fois)'
    : 'Partition simplifiée (Notes & Accords)';
  let tuningLabel = isMonoWind
    ? 'Instrument monodique : 1 note réalisable à la fois (mélodie principale)'
    : 'Main droite (Aigus) / Main gauche (Graves) · Écart réaliste max 1 octave par main';

  if (stringTuning) {
    tabStyleLabel = stringTuning.styleLabel;
    tuningLabel = stringTuning.tuningLabel;
  } else if (instrumentId === 'kalimba') {
    tabStyleLabel = 'Tablature Kalimba (Numéros de lames)';
    tuningLabel = 'Kalimba 17 lames en Do majeur · Règle 2 pouces (gauche + droite ou glissé voisin)';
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

    const built = buildKeyboardSheetLines(secEvents, instrumentId);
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
