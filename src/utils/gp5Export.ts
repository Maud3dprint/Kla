import { getInstrumentById } from '../data/musicTheory';
import { InstrumentId, LooperNoteEvent, SectionId } from '../types/music';
import { durationToSteps, noteToMidi } from '../components/flMidi/flMidiHelpers';
import {
  getHandCenterFret,
  isMonophonicInstrument,
  solvePlayableStepFingering,
  StringInstrumentKind,
} from './fretboardFingering';
import {
  ArpeggioChordTracker,
  resolveChordGuidedStepFingering,
} from './realInstrumentGuide';

/**
 * Pure TypeScript Guitar Pro 5.00 ("FICHIER GUITAR PRO v5.00") binary exporter.
 * Compatible with Guitar Pro 5/6/7/8, TuxGuitar, MuseScore, and AlphaTab.
 */

class Gp5BinaryWriter {
  private buf: number[] = [];

  writeByte(v: number) {
    this.buf.push(v & 0xff);
  }

  writeSignedByte(v: number) {
    this.buf.push((v < 0 ? 256 + v : v) & 0xff);
  }

  writeShort(v: number) {
    const u = v < 0 ? 0x10000 + v : v;
    this.buf.push(u & 0xff, (u >> 8) & 0xff);
  }

  writeInt(v: number) {
    const u = v >>> 0;
    this.buf.push(u & 0xff, (u >>> 8) & 0xff, (u >>> 16) & 0xff, (u >>> 24) & 0xff);
  }

  writeZeroBytes(count: number) {
    for (let i = 0; i < count; i++) this.buf.push(0);
  }

  private encodeLatin1(str: string): number[] {
    const out: number[] = [];
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code <= 0xff) {
        out.push(code);
      } else if (code === 0x2019 || code === 0x2018) {
        out.push(0x27);
      } else if (code === 0x2014 || code === 0x2013) {
        out.push(0x2d);
      } else if (code === 0x0153) {
        out.push(0x6f, 0x65);
      } else {
        out.push(0x3f);
      }
    }
    return out;
  }

  /** Fixed-width GP string: 1 length byte + fixedLen content bytes (zero-padded) */
  writeByteSizeString(str: string, fixedLen: number) {
    const bytes = this.encodeLatin1(str).slice(0, fixedLen);
    this.writeByte(bytes.length);
    for (const b of bytes) this.buf.push(b);
    for (let i = bytes.length; i < fixedLen; i++) this.buf.push(0);
  }

  /** Variable-width GP string: int(len + 1) + byte(len) + content bytes */
  writeIntByteSizeString(str: string) {
    const bytes = this.encodeLatin1(str).slice(0, 255);
    this.writeInt(bytes.length + 1);
    this.writeByte(bytes.length);
    for (const b of bytes) this.buf.push(b);
  }

  /** Variable-width GP lyric string: int(len) + content bytes */
  writeIntSizeString(str: string) {
    const bytes = this.encodeLatin1(str);
    this.writeInt(bytes.length);
    for (const b of bytes) this.buf.push(b);
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.buf);
  }
}

interface TrackGpConfig {
  gmProgram: number;
  isPercussion: boolean;
  isMonophonic: boolean;
  kind: StringInstrumentKind;
  /** High-to-low MIDI pitches of open strings (4..6 strings) */
  strings: number[];
  maxFret: number;
  color: [number, number, number];
}

const STANDARD_GUITAR_STRINGS = [64, 59, 55, 50, 45, 40]; // e B G D A E
const UKULELE_STRINGS = [69, 64, 60, 67]; // A E C G
const BASS_STRINGS = [43, 38, 33, 28]; // G D A E
const VIOLIN_STRINGS = [76, 69, 62, 55]; // E5 A4 D4 G3
const CELLO_STRINGS = [57, 50, 43, 36]; // A3 D3 G2 C2

const INSTRUMENT_GP_PROGRAM: Record<InstrumentId, number> = {
  piano: 0,
  electric_piano: 4,
  organ: 19,
  harpsichord: 6,
  guitar: 25,
  guitar_nylon: 24,
  guitar_electric: 27,
  ukulele: 24,
  violin: 40,
  cello: 42,
  harp: 46,
  strings: 48,
  trombone: 57,
  trumpet: 56,
  sax: 65,
  flute: 73,
  accordion: 21,
  kalimba: 108,
  marimba: 12,
  vibraphone: 11,
  choir: 52,
  stylophone: 81,
  synth_lead: 80,
  synth_square: 80,
  synth_pad: 89,
  synth_brass: 62,
  synth_bass: 38,
  drums: 0,
  techno_kick: 0,
  sampler: 0,
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [242, 118, 34];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 242,
    Number.isFinite(g) ? g : 118,
    Number.isFinite(b) ? b : 34,
  ];
}

function getTrackGpConfig(instrumentId: InstrumentId): TrackGpConfig {
  const cfg = getInstrumentById(instrumentId);
  const color = hexToRgb(cfg.accentColor);
  const gmProgram = INSTRUMENT_GP_PROGRAM[instrumentId] ?? 25;
  const isMonophonic = isMonophonicInstrument(instrumentId);

  if (instrumentId === 'drums' || instrumentId === 'techno_kick' || instrumentId === 'sampler') {
    return {
      gmProgram: 0,
      isPercussion: true,
      isMonophonic: false,
      kind: 'guitar',
      strings: STANDARD_GUITAR_STRINGS,
      maxFret: 81,
      color,
    };
  }
  if (instrumentId === 'ukulele') {
    return { gmProgram, isPercussion: false, isMonophonic: false, kind: 'ukulele', strings: UKULELE_STRINGS, maxFret: 12, color };
  }
  if (instrumentId === 'synth_bass') {
    return { gmProgram, isPercussion: false, isMonophonic: false, kind: 'bass', strings: BASS_STRINGS, maxFret: 17, color };
  }
  if (instrumentId === 'violin') {
    return { gmProgram, isPercussion: false, isMonophonic: false, kind: 'violin', strings: VIOLIN_STRINGS, maxFret: 12, color };
  }
  if (instrumentId === 'cello') {
    return { gmProgram, isPercussion: false, isMonophonic: false, kind: 'cello', strings: CELLO_STRINGS, maxFret: 12, color };
  }
  return {
    gmProgram,
    isPercussion: false,
    isMonophonic,
    kind: 'guitar',
    strings: STANDARD_GUITAR_STRINGS,
    maxFret: 19,
    color,
  };
}

const DRUM_PAD_TO_GM: Record<string, number> = {
  kick: 36,
  snare: 38,
  clap: 39,
  hihat: 42,
  openhat: 46,
  tomLow: 45,
  tomMid: 47,
  perc: 56,
  kick909: 36,
  hardkick: 35,
  subbass: 41,
  rumble: 43,
  clap909: 39,
  hatoff: 46,
  ride909: 51,
  acidzap: 56,
  sample_0: 36,
  sample_1: 38,
  sample_2: 42,
  sample_3: 39,
  sample_4: 45,
  sample_5: 49,
  sample_6: 50,
  sample_7: 51,
};

interface GpNoteEntry {
  stringIndex: number; // 0 = highest string
  fret: number;
}

interface GpBeatEntry {
  duration: number; // -2=whole, -1=half, 0=quarter, 1=8th, 2=16th
  dotted: boolean;
  notes: GpNoteEntry[];
}

/** Decompose a span of 1..16 sixteenth-notes into clean standard GP5 beat durations */
function splitSixteenthSpan(span: number): Array<{ duration: number; dotted: boolean }> {
  const out: Array<{ duration: number; dotted: boolean }> = [];
  let rem = span;
  while (rem > 0) {
    if (rem >= 16) {
      out.push({ duration: -2, dotted: false }); // whole (16)
      rem -= 16;
    } else if (rem >= 12) {
      out.push({ duration: -1, dotted: true }); // dotted half (12)
      rem -= 12;
    } else if (rem >= 8) {
      out.push({ duration: -1, dotted: false }); // half (8)
      rem -= 8;
    } else if (rem >= 6) {
      out.push({ duration: 0, dotted: true }); // dotted quarter (6)
      rem -= 6;
    } else if (rem >= 4) {
      out.push({ duration: 0, dotted: false }); // quarter (4)
      rem -= 4;
    } else if (rem >= 3) {
      out.push({ duration: 1, dotted: true }); // dotted 8th (3)
      rem -= 3;
    } else if (rem >= 2) {
      out.push({ duration: 1, dotted: false }); // 8th (2)
      rem -= 2;
    } else {
      out.push({ duration: 2, dotted: false }); // 16th (1)
      rem -= 1;
    }
  }
  return out;
}

function buildMeasureBeats(
  secEvents: LooperNoteEvent[],
  cfg: TrackGpConfig
): GpBeatEntry[] {
  // Build note lists per 16th-note step (0..15)
  const stepNotes: Array<GpNoteEntry[] | null> = Array(16).fill(null);
  let prevHandFret: number | null = null;
  const arpTracker: ArpeggioChordTracker = { lastChord: null, pcCursor: {} };

  for (let step = 0; step < 16; step++) {
    const evs = secEvents.filter((e) => e.step === step);
    if (evs.length === 0) continue;

    if (cfg.isPercussion) {
      const notes: GpNoteEntry[] = [];
      const seenKeys = new Set<number>();
      for (const ev of evs) {
        const gmKey = DRUM_PAD_TO_GM[ev.notes[0]] ?? 38;
        if (!seenKeys.has(gmKey) && notes.length < cfg.strings.length) {
          seenKeys.add(gmKey);
          notes.push({ stringIndex: notes.length, fret: gmKey });
        }
      }
      if (notes.length > 0) stepNotes[step] = notes;
    } else {
      const chordGuided =
        !cfg.isMonophonic && (cfg.kind === 'guitar' || cfg.kind === 'ukulele')
          ? resolveChordGuidedStepFingering(cfg.kind, evs, arpTracker)
          : null;

      let solved = chordGuided;
      if (!solved) {
        const rawMidis = evs
          .flatMap((e) => e.notes)
          .map(noteToMidi)
          .filter((m): m is number => m !== null)
          .sort((a, b) => a - b);

        const targetMidis =
          cfg.isMonophonic && rawMidis.length > 1
            ? [rawMidis[rawMidis.length - 1]]
            : rawMidis;

        solved = solvePlayableStepFingering(targetMidis, {
          openStrings: cfg.strings,
          maxFret: cfg.maxFret,
          instrumentKind: cfg.kind,
          prevHandFret,
        });
      }

      const center = getHandCenterFret(solved);
      if (center !== null) prevHandFret = center;

      if (solved.length > 0) {
        stepNotes[step] = solved.map((pos) => ({
          stringIndex: pos.stringIndex,
          fret: pos.fret,
        }));
      }
    }
  }

  // Convert 16 steps into exact-sum 4/4 beats (grouping rests cleanly)
  const beats: GpBeatEntry[] = [];
  let cursor = 0;

  while (cursor < 16) {
    const current = stepNotes[cursor];
    if (!current) {
      // Group consecutive silent steps until next note or end of bar
      let nextNote = cursor + 1;
      while (nextNote < 16 && !stepNotes[nextNote]) nextNote++;
      const restSpan = nextNote - cursor;
      for (const part of splitSixteenthSpan(restSpan)) {
        beats.push({ duration: part.duration, dotted: part.dotted, notes: [] });
      }
      cursor = nextNote;
    } else {
      // Check max available space before next note, capped by event's durationSteps
      let nextNote = cursor + 1;
      while (nextNote < 16 && !stepNotes[nextNote]) nextNote++;
      const evsAtStep = secEvents.filter((e) => e.step === cursor);
      const requested = Math.max(
        1,
        ...evsAtStep.map((e) => Math.max(1, Math.min(16, durationToSteps(e.duration))))
      );
      const available = nextNote - cursor;
      const noteSpan = Math.min(available, requested);
      const noteParts = splitSixteenthSpan(noteSpan);
      // Place notes on the first part, rests on any split remainder
      noteParts.forEach((part, idx) => {
        beats.push({
          duration: part.duration,
          dotted: part.dotted,
          notes: idx === 0 ? current : [],
        });
      });
      cursor += noteSpan;
    }
  }

  return beats;
}

export function exportInstrumentToGp5Blob(params: {
  instrumentId: InstrumentId;
  songName: string;
  bpm: number;
  tuningLabel: string;
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  events: LooperNoteEvent[];
}): Blob {
  const { instrumentId, songName, bpm, tuningLabel, sections, sectionLabels, events } = params;
  const instCfg = getInstrumentById(instrumentId);
  const gpCfg = getTrackGpConfig(instrumentId);
  const instEvents = events.filter((e) => e.instrument === instrumentId);

  const relevantSections = sections.filter((sec) =>
    instEvents.some((e) => (e.section ?? 'A') === sec)
  );
  const targetSections = relevantSections.length > 0 ? relevantSections : [sections[0] ?? 'A'];

  const measures = targetSections.map((sec) => {
    const secEvents = instEvents.filter((e) => (e.section ?? 'A') === sec);
    const label = sectionLabels[sec];
    return {
      marker: `Section ${sec}${label ? ` - ${label}` : ''}`,
      beats: buildMeasureBeats(secEvents, gpCfg),
    };
  });

  const w = new Gp5BinaryWriter();

  // 1. Version header (31 bytes: 1 length byte + 30 fixed bytes)
  w.writeByteSizeString('FICHIER GUITAR PRO v5.00', 30);

  // 2. Score Information
  w.writeIntByteSizeString(songName.trim() || 'Ma composition'); // title
  w.writeIntByteSizeString(instCfg.name); // subtitle
  w.writeIntByteSizeString('KlaSynth'); // artist
  w.writeIntByteSizeString(''); // album
  w.writeIntByteSizeString(''); // words
  w.writeIntByteSizeString('KlaSynth'); // music
  w.writeIntByteSizeString(''); // copyright
  w.writeIntByteSizeString('KlaSynth'); // tab
  w.writeIntByteSizeString(tuningLabel); // instructions
  w.writeInt(1); // notice count
  w.writeIntByteSizeString('Genere avec KlaSynth');

  // 3. Lyrics (track 1 + 5 empty lines)
  w.writeInt(1);
  for (let i = 0; i < 5; i++) {
    w.writeInt(0);
    w.writeIntSizeString('');
  }

  // 4. RSE Master Effect: OMITTED in v5.00 (only present in v5.10+)

  // 5. Page Setup
  w.writeInt(210); // page width mm
  w.writeInt(297); // page height mm
  w.writeInt(10); // margin left
  w.writeInt(10); // margin right
  w.writeInt(15); // margin top
  w.writeInt(10); // margin bottom
  w.writeInt(100); // score proportion %
  w.writeShort(0x01ff); // header/footer bitmask
  const pageStrings = [
    '%TITLE%',
    '%SUBTITLE%',
    '%ARTIST%',
    '%ALBUM%',
    'Words by %WORDS%',
    'Music by %MUSIC%',
    'Words & Music by %WORDSMUSIC%',
    'Copyright %COPYRIGHT%',
    'All Rights Reserved',
    'Page %N%/%P%',
  ];
  for (const s of pageStrings) {
    w.writeIntByteSizeString(s);
  }

  // 6. Tempo Name + Tempo (hideTempo OMITTED in v5.00)
  w.writeIntByteSizeString('');
  w.writeInt(Math.max(40, Math.min(260, Math.round(bpm))));

  // 7. Key (1 signed byte) + Octave (4-byte int)
  w.writeSignedByte(0);
  w.writeInt(0);

  // 8. MIDI Channels (64 channels = 4 ports × 16 channels, 12 bytes each)
  for (let ch = 0; ch < 64; ch++) {
    const program = ch === 0 ? gpCfg.gmProgram : ch === 9 ? 0 : 25;
    w.writeInt(program);
    w.writeByte(13); // volume (~100/127)
    w.writeByte(8); // balance (center)
    w.writeByte(0); // chorus
    w.writeByte(0); // reverb
    w.writeByte(0); // phaser
    w.writeByte(0); // tremolo
    w.writeByte(0); // blank1
    w.writeByte(0); // blank2
  }

  // 9. Directions (19 signed shorts = -1) + Master Reverb (4-byte int)
  for (let i = 0; i < 19; i++) {
    w.writeShort(-1);
  }
  w.writeInt(0);

  // 10. Measure count & Track count
  w.writeInt(measures.length);
  w.writeInt(1);

  // 11. Measure Headers
  measures.forEach((m, idx) => {
    if (idx > 0) {
      w.writeByte(0); // placeholder before non-first measure headers
    }
    let flags = 0x20; // marker present
    if (idx === 0) {
      flags |= 0x01 | 0x02; // 4/4 time signature on first bar
    }
    w.writeByte(flags);

    if (flags & 0x01) w.writeByte(4); // numerator
    if (flags & 0x02) w.writeByte(4); // denominator
    if (flags & 0x20) {
      w.writeIntByteSizeString(m.marker);
      w.writeByte(gpCfg.color[0]);
      w.writeByte(gpCfg.color[1]);
      w.writeByte(gpCfg.color[2]);
      w.writeByte(0);
    }
    if (flags & 0x03) {
      // beamEighthNote (4 bytes for 4/4)
      w.writeByte(2);
      w.writeByte(2);
      w.writeByte(2);
      w.writeByte(2);
    }
    if ((flags & 0x10) === 0) {
      w.writeByte(0); // placeholder when repeatAlternative is absent
    }
    w.writeByte(0); // tripletFeel = none
  });

  // 12. Tracks (1 track, GP5.00 exact layout)
  w.writeByte(0); // GP5.00 leading placeholder before 1st track
  w.writeByte(gpCfg.isPercussion ? 0x01 : 0x00); // flags1 (bit 0 = percussion)
  w.writeByteSizeString(instCfg.name, 40); // track name (41 bytes)
  w.writeInt(gpCfg.strings.length); // number of strings (4..6)
  for (let s = 0; s < 7; s++) {
    w.writeInt(s < gpCfg.strings.length ? gpCfg.strings[s] : 0);
  }
  w.writeInt(1); // MIDI port (1-based)
  w.writeInt(gpCfg.isPercussion ? 10 : 1); // MIDI channel (1-based)
  w.writeInt(gpCfg.isPercussion ? 10 : 2); // MIDI effect channel (1-based)
  w.writeInt(24); // fret count
  w.writeInt(0); // capo
  w.writeByte(gpCfg.color[0]);
  w.writeByte(gpCfg.color[1]);
  w.writeByte(gpCfg.color[2]);
  w.writeByte(0); // color padding

  // GP5 post-color track attributes
  w.writeShort(gpCfg.isPercussion ? 0x0002 : 0x0003); // flags2: showTablature | showStandardNotation
  w.writeByte(0); // autoAccentuation
  w.writeByte(0); // midiBank
  w.writeByte(0); // humanize
  w.writeInt(0); // clefTranspose
  w.writeInt(0); // clefTranspose2
  w.writeInt(100); // unknown property
  w.writeZeroBytes(12); // unknown 12-byte padding

  // RSE Instrument (GP5.00: 15 bytes = 3 ints + 1 short + 1 placeholder byte)
  w.writeInt(-1); // midi instrument
  w.writeInt(0); // unknown
  w.writeInt(0); // soundBank
  w.writeShort(-1); // effectNumber (I16 in GP5.00)
  w.writeByte(0); // placeholder (1 byte in GP5.00)

  // GP5.00 trailing padding after tracks loop (2 blank bytes)
  w.writeZeroBytes(2);

  // 13. Measures -> Track 0 -> 2 Voices -> Beats -> Notes
  for (const m of measures) {
    // Voice 1 (main track beats)
    w.writeInt(m.beats.length);
    for (const beat of m.beats) {
      if (beat.notes.length === 0) {
        // Rest beat
        const bFlags = 0x40 | (beat.dotted ? 0x01 : 0x00);
        w.writeByte(bFlags);
        w.writeByte(0x02); // BeatStatus.rest
        w.writeSignedByte(beat.duration);
        w.writeByte(0); // stringFlags = 0 (no notes)
        w.writeShort(0); // beat flags2
      } else {
        // Normal beat with notes
        const bFlags = beat.dotted ? 0x01 : 0x00;
        w.writeByte(bFlags);
        w.writeSignedByte(beat.duration);

        let stringFlags = 0;
        for (const n of beat.notes) {
          if (n.stringIndex >= 0 && n.stringIndex < 7) {
            stringFlags |= 1 << (6 - n.stringIndex);
          }
        }
        w.writeByte(stringFlags);

        // Write notes from string 0 (bit 6) down to string 6 (bit 0)
        for (let s = 0; s < 7; s++) {
          if ((stringFlags & (1 << (6 - s))) === 0) continue;
          const note = beat.notes.find((n) => n.stringIndex === s);
          if (!note) continue;
          w.writeByte(0x30); // flags: 0x20 (type+fret) | 0x10 (velocity)
          w.writeByte(1); // NoteType.normal
          w.writeSignedByte(6); // velocity = forte
          w.writeSignedByte(note.fret); // fret number (or GM drum pitch)
          w.writeByte(0); // note flags2
        }

        w.writeShort(0); // beat flags2
      }
    }

    // Voice 2 (empty voice required in GP5)
    w.writeInt(1); // 1 empty beat
    w.writeByte(0x40); // status flag
    w.writeByte(0x00); // BeatStatus.empty
    w.writeSignedByte(-2); // whole note
    w.writeByte(0); // stringFlags = 0
    w.writeShort(0); // beat flags2

    // Measure lineBreak byte
    w.writeByte(0);
  }

  const bytes = w.toUint8Array();
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/octet-stream' });
}
