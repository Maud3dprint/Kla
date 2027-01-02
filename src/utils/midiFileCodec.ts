import {
  DRUM_PADS,
  indexToSectionId,
} from '../data/musicTheory';
import {
  DrumPadId,
  InstrumentId,
  LooperNoteEvent,
  SectionId,
} from '../types/music';
import {
  durationToSteps,
  midiToFrenchLabel,
  midiToNoteName,
  noteToMidi,
  stepsToDuration,
} from '../components/flMidi/flMidiHelpers';

const TICKS_PER_QUARTER = 480;
const TICKS_PER_STEP = TICKS_PER_QUARTER / 4; // 120 ticks = 1 sixteenth note

const INSTRUMENT_TO_GM_PROGRAM: Partial<Record<InstrumentId, number>> = {
  piano: 0,
  electric_piano: 4,
  organ: 16,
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
};

const DRUM_PAD_TO_GM_NOTE: Record<string, number> = {
  kick: 36,
  snare: 38,
  hihat: 42,
  openhat: 46,
  clap: 39,
  tomLow: 45,
  tomMid: 48,
  perc: 56,
  // Techno pads fallback to GM drum notes
  kick909: 36,
  hardkick: 35,
  subbass: 36,
  rumble: 41,
  clap909: 39,
  hatoff: 46,
  ride909: 51,
  acidzap: 56,
};

function gmProgramToInstrument(program: number): InstrumentId {
  if (program <= 3) return 'piano';
  if (program <= 5) return 'electric_piano';
  if (program === 6 || program === 7) return 'harpsichord';
  if (program === 11) return 'vibraphone';
  if (program === 12 || program === 13) return 'marimba';
  if (program >= 16 && program <= 20) return 'organ';
  if (program >= 21 && program <= 23) return 'accordion';
  if (program === 24) return 'guitar_nylon';
  if (program === 25) return 'guitar';
  if (program >= 26 && program <= 31) return 'guitar_electric';
  if (program >= 32 && program <= 39) return 'synth_bass';
  if (program === 40 || program === 41) return 'violin';
  if (program === 42 || program === 43) return 'cello';
  if (program === 46) return 'harp';
  if (program >= 48 && program <= 51) return 'strings';
  if (program >= 52 && program <= 55) return 'choir';
  if (program === 56 || program === 59) return 'trumpet';
  if (program === 57 || program === 58) return 'trombone';
  if (program >= 60 && program <= 63) return 'synth_brass';
  if (program >= 64 && program <= 67) return 'sax';
  if (program >= 72 && program <= 79) return 'flute';
  if (program >= 80 && program <= 87) return 'synth_lead';
  if (program >= 88 && program <= 103) return 'synth_pad';
  if (program === 108) return 'kalimba';
  return 'piano';
}

function gmDrumNoteToPad(note: number): DrumPadId {
  if (note === 35 || note === 36) return 'kick';
  if (note === 38 || note === 40) return 'snare';
  if (note === 39 || note === 37) return 'clap';
  if (note === 42 || note === 44) return 'hihat';
  if (note === 46 || note === 49 || note === 51) return 'openhat';
  if (note === 41 || note === 43 || note === 45) return 'tomLow';
  if (note === 47 || note === 48 || note === 50) return 'tomMid';
  return 'perc';
}

// ---- Low-level MIDI binary helpers ----

function writeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes: number[] = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function writeUint32(v: number): number[] {
  return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
}

function writeUint16(v: number): number[] {
  return [(v >>> 8) & 0xff, v & 0xff];
}

function asciiBytes(text: string): number[] {
  const clean = text.replace(/[^\x20-\x7e]/g, ' ').slice(0, 64);
  return Array.from(clean, (c) => c.charCodeAt(0));
}

function wrapChunk(type: string, data: number[]): number[] {
  return [...asciiBytes(type), ...writeUint32(data.length), ...data];
}

// ---- EXPORT: Song -> Standard MIDI (.mid) Blob ----

export interface ExportMidiOptions {
  songName: string;
  bpm: number;
  events: LooperNoteEvent[];
  sequence: SectionId[];
  mutedTracks?: Partial<Record<InstrumentId, boolean>>;
}

export function exportSongToMidiBlob({
  songName,
  bpm,
  events,
  sequence,
  mutedTracks,
}: ExportMidiOptions): Blob {
  const safeSeq: SectionId[] = sequence.length > 0 ? sequence : ['A'];
  const audible = events.filter((ev) => !mutedTracks?.[ev.instrument]);
  const sourceEvents = audible.length > 0 ? audible : events;

  // Group by instrument
  const instList = Array.from(new Set(sourceEvents.map((ev) => ev.instrument)));

  const tracks: number[][] = [];

  // Track 0: Tempo + Time Signature + Title
  const usPerQuarter = Math.round(60_000_000 / Math.max(40, Math.min(240, bpm)));
  const titleBytes = asciiBytes(songName || 'KlaSynth');
  const metaTrack: number[] = [
    // Track Name
    0x00, 0xff, 0x03, ...writeVarLen(titleBytes.length), ...titleBytes,
    // Time Signature 4/4
    0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08,
    // Tempo
    0x00, 0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff,
    // End of Track
    0x00, 0xff, 0x2f, 0x00,
  ];
  tracks.push(wrapChunk('MTrk', metaTrack));

  let nextMelodicChannel = 0;

  for (const instId of instList) {
    const isDrumLike = instId === 'drums' || instId === 'techno_kick';
    let channel = 9; // GM channel 10 (0-indexed 9)
    if (!isDrumLike) {
      if (nextMelodicChannel === 9) nextMelodicChannel = 10;
      channel = nextMelodicChannel % 16;
      nextMelodicChannel += 1;
    }

    interface TimedMidiMsg {
      tick: number;
      order: number;
      bytes: number[];
    }
    const msgs: TimedMidiMsg[] = [];

    const nameBytes = asciiBytes(instId);
    msgs.push({
      tick: 0,
      order: 0,
      bytes: [0xff, 0x03, ...writeVarLen(nameBytes.length), ...nameBytes],
    });

    if (!isDrumLike) {
      const program = INSTRUMENT_TO_GM_PROGRAM[instId] ?? 0;
      msgs.push({
        tick: 0,
        order: 1,
        bytes: [0xc0 | channel, program & 0x7f],
      });
    }

    safeSeq.forEach((sec, barIdx) => {
      const barStartTick = barIdx * 16 * TICKS_PER_STEP;
      const secEvents = sourceEvents.filter(
        (ev) => ev.instrument === instId && (ev.section ?? 'A') === sec
      );

      for (const ev of secEvents) {
        const startTick = barStartTick + ev.step * TICKS_PER_STEP;
        const spanSteps = isDrumLike ? 1 : durationToSteps(ev.duration);
        const endTick = startTick + Math.max(60, spanSteps * TICKS_PER_STEP - 8);
        const vel = Math.max(20, Math.min(127, Math.round((ev.velocity ?? 0.82) * 127)));

        if (isDrumLike) {
          const gmNote = DRUM_PAD_TO_GM_NOTE[ev.notes[0]] ?? 36;
          msgs.push({ tick: startTick, order: 3, bytes: [0x90 | channel, gmNote, vel] });
          msgs.push({ tick: endTick, order: 2, bytes: [0x80 | channel, gmNote, 0] });
        } else if (ev.type === 'sample') {
          const slotIdx = Math.max(0, Math.min(7, parseInt(ev.notes[0].replace(/\D/g, ''), 10) || 0));
          const gmNote = 60 + slotIdx;
          msgs.push({ tick: startTick, order: 3, bytes: [0x90 | channel, gmNote, vel] });
          msgs.push({ tick: endTick, order: 2, bytes: [0x80 | channel, gmNote, 0] });
        } else {
          for (const n of ev.notes) {
            const midi = noteToMidi(n);
            if (midi === null) continue;
            const clamped = Math.max(24, Math.min(108, midi));
            msgs.push({ tick: startTick, order: 3, bytes: [0x90 | channel, clamped, vel] });
            msgs.push({ tick: endTick, order: 2, bytes: [0x80 | channel, clamped, 0] });
          }
        }
      }
    });

    msgs.sort((a, b) => a.tick - b.tick || a.order - b.order);

    const trackBytes: number[] = [];
    let lastTick = 0;
    for (const m of msgs) {
      const delta = Math.max(0, m.tick - lastTick);
      lastTick = m.tick;
      trackBytes.push(...writeVarLen(delta), ...m.bytes);
    }
    trackBytes.push(0x00, 0xff, 0x2f, 0x00);
    tracks.push(wrapChunk('MTrk', trackBytes));
  }

  const header = wrapChunk('MThd', [
    ...writeUint16(1), // Format 1 (multi-track)
    ...writeUint16(tracks.length),
    ...writeUint16(TICKS_PER_QUARTER),
  ]);

  const flat = new Uint8Array(header.length + tracks.reduce((s, t) => s + t.length, 0));
  let offset = 0;
  flat.set(header, offset);
  offset += header.length;
  for (const t of tracks) {
    flat.set(t, offset);
    offset += t.length;
  }

  return new Blob([flat], { type: 'audio/midi' });
}

// ---- IMPORT: Standard MIDI (.mid) ArrayBuffer -> KlaSynth Song Data ----

export interface ParsedMidiImport {
  songName: string;
  bpm: number;
  sections: SectionId[];
  events: LooperNoteEvent[];
  instrumentsUsed: InstrumentId[];
  noteCount: number;
}

interface RawParsedNote {
  startTick: number;
  endTick: number;
  midi: number;
  velocity: number;
  channel: number;
  program: number;
}

export interface ParsedMidiTrack {
  trackKey: string;
  trackLabel: string;
  isDrums: boolean;
  suggestedInstrument: InstrumentId;
  noteCount: number;
  rawNotes: RawParsedNote[];
}

export interface ParsedMidiPreview {
  songName: string;
  bpm: number;
  ppqn: number;
  leadingBarOffset: number;
  tracks: ParsedMidiTrack[];
  totalNotes: number;
}

export function parseMidiFilePreview(
  buffer: ArrayBuffer,
  fileName = 'import.mid'
): ParsedMidiPreview {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 14) {
    throw new Error('Fichier MIDI trop court ou invalide.');
  }

  const headerTag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (headerTag !== 'MThd') {
    throw new Error('Ce fichier n’est pas un fichier MIDI (.mid) valide.');
  }

  const headerLen = view.getUint32(4, false);
  const trackCount = view.getUint16(10, false);
  const division = view.getUint16(12, false);
  const ppqn = division & 0x8000 ? 480 : Math.max(24, division);

  let pos = 8 + headerLen;
  let detectedBpm: number | null = null;
  const rawNotes: RawParsedNote[] = [];
  const trackNamesByChannel = new Map<number, string>();

  const readVarLen = (endPos: number): number => {
    let val = 0;
    for (let i = 0; i < 4 && pos < endPos; i++) {
      const b = bytes[pos++];
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return val;
  };

  for (let t = 0; t < trackCount && pos + 8 <= bytes.length; t++) {
    const chunkTag = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    const chunkLen = view.getUint32(pos + 4, false);
    pos += 8;
    const trackEnd = Math.min(bytes.length, pos + chunkLen);

    if (chunkTag !== 'MTrk') {
      pos = trackEnd;
      continue;
    }

    let tick = 0;
    let runningStatus = 0;
    let currentTrackName = '';
    const channelPrograms = new Array<number>(16).fill(0);
    const activeNotes = new Map<string, { startTick: number; velocity: number; program: number }>();

    while (pos < trackEnd) {
      tick += readVarLen(trackEnd);
      if (pos >= trackEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos += 1;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        if (pos >= trackEnd) break;
        const metaType = bytes[pos++];
        const len = readVarLen(trackEnd);
        if (metaType === 0x03 && len > 0 && pos + len <= trackEnd) {
          const decoded = Array.from(bytes.slice(pos, pos + len))
            .map((c) => (c >= 32 && c <= 126 ? String.fromCharCode(c) : ' '))
            .join('')
            .trim();
          if (decoded) currentTrackName = decoded.slice(0, 32);
        } else if (metaType === 0x51 && len === 3 && pos + 3 <= trackEnd && detectedBpm === null) {
          const us = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
          if (us > 0) {
            detectedBpm = Math.round(60_000_000 / us);
          }
        }
        pos = Math.min(trackEnd, pos + len);
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const len = readVarLen(trackEnd);
        pos = Math.min(trackEnd, pos + len);
        continue;
      }

      const type = status & 0xf0;
      const ch = status & 0x0f;

      if (type === 0xc0) {
        if (pos < trackEnd) {
          channelPrograms[ch] = bytes[pos++];
        }
      } else if (type === 0xd0) {
        pos = Math.min(trackEnd, pos + 1);
      } else if (type === 0x90 || type === 0x80) {
        if (pos + 2 > trackEnd) break;
        const note = bytes[pos++];
        const vel = bytes[pos++];
        const key = `${ch}:${note}`;
        if (currentTrackName && !trackNamesByChannel.has(ch)) {
          trackNamesByChannel.set(ch, currentTrackName);
        }

        if (type === 0x90 && vel > 0) {
          const existing = activeNotes.get(key);
          if (existing) {
            rawNotes.push({
              startTick: existing.startTick,
              endTick: Math.max(existing.startTick + 1, tick),
              midi: note,
              velocity: existing.velocity,
              channel: ch,
              program: existing.program,
            });
          }
          activeNotes.set(key, {
            startTick: tick,
            velocity: vel,
            program: channelPrograms[ch],
          });
        } else {
          const open = activeNotes.get(key);
          if (open) {
            activeNotes.delete(key);
            rawNotes.push({
              startTick: open.startTick,
              endTick: Math.max(open.startTick + 1, tick),
              midi: note,
              velocity: open.velocity,
              channel: ch,
              program: open.program,
            });
          }
        }
      } else if (type === 0xa0 || type === 0xb0 || type === 0xe0) {
        pos = Math.min(trackEnd, pos + 2);
      } else {
        break;
      }
    }

    activeNotes.forEach((open, key) => {
      const [chStr, noteStr] = key.split(':');
      rawNotes.push({
        startTick: open.startTick,
        endTick: Math.max(open.startTick + ppqn / 2, tick),
        midi: Number(noteStr),
        velocity: open.velocity,
        channel: Number(chStr),
        program: open.program,
      });
    });

    pos = trackEnd;
  }

  if (rawNotes.length === 0) {
    throw new Error('Aucune note trouvée dans ce fichier MIDI.');
  }

  const minTick = Math.min(...rawNotes.map((n) => n.startTick));
  const barTicks = ppqn * 4;
  const leadingBarOffset = Math.floor(minTick / barTicks) * barTicks;

  // Group notes into clean per-channel tracks so user can assign ANY instrument per track
  const grouped = new Map<string, RawParsedNote[]>();
  for (const rn of rawNotes) {
    const tKey = rn.channel === 9 ? 'ch-9-drums' : `ch-${rn.channel}-prog-${rn.program}`;
    const arr = grouped.get(tKey);
    if (arr) arr.push(rn);
    else grouped.set(tKey, [rn]);
  }

  const tracks: ParsedMidiTrack[] = Array.from(grouped.entries()).map(([trackKey, notes], idx) => {
    const first = notes[0];
    const isDrums = first.channel === 9;
    const suggestedInstrument: InstrumentId = isDrums
      ? 'drums'
      : gmProgramToInstrument(first.program);
    const metaName = trackNamesByChannel.get(first.channel);
    const trackLabel = isDrums
      ? metaName || 'Batterie / Rythme'
      : metaName || `Piste ${idx + 1}`;
    return {
      trackKey,
      trackLabel,
      isDrums,
      suggestedInstrument,
      noteCount: notes.length,
      rawNotes: notes,
    };
  });

  const cleanName =
    fileName
      .replace(/\.(mid|midi)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 40) || 'Import MIDI';

  const bpm = detectedBpm !== null ? Math.max(60, Math.min(165, detectedBpm)) : 112;

  return {
    songName: cleanName,
    bpm,
    ppqn,
    leadingBarOffset,
    tracks,
    totalNotes: rawNotes.length,
  };
}

export function buildImportedSongFromMapping(
  preview: ParsedMidiPreview,
  trackInstrumentMap: Record<string, InstrumentId>
): ParsedMidiImport {
  const stepTicks = preview.ppqn / 4;
  const MAX_BARS = 32;
  const events: LooperNoteEvent[] = [];
  const usedInstruments = new Set<InstrumentId>();
  const dedupe = new Set<string>();
  let maxBarIdx = 0;

  let seqIdx = 0;
  for (const track of preview.tracks) {
    const chosenInst = trackInstrumentMap[track.trackKey] ?? track.suggestedInstrument;
    const sorted = [...track.rawNotes].sort(
      (a, b) => a.startTick - b.startTick || a.midi - b.midi
    );

    for (const rn of sorted) {
      seqIdx += 1;
      const relStart = Math.max(0, rn.startTick - preview.leadingBarOffset);
      const totalStep = Math.round(relStart / stepTicks);
      const barIdx = Math.floor(totalStep / 16);
      if (barIdx >= MAX_BARS) continue;

      maxBarIdx = Math.max(maxBarIdx, barIdx);
      const section = indexToSectionId(barIdx);
      const step = totalStep % 16;
      const velocity = Math.max(0.2, Math.min(1, Number((rn.velocity / 127).toFixed(2))));

      if (chosenInst === 'drums') {
        const padId = gmDrumNoteToPad(rn.midi);
        const dedupeKey = `${section}:${step}:drums:${padId}`;
        if (dedupe.has(dedupeKey)) continue;
        dedupe.add(dedupeKey);

        const padCfg = DRUM_PADS.find((p) => p.id === padId) ?? DRUM_PADS[0];
        usedInstruments.add('drums');
        events.push({
          id: `mid-${barIdx}-${step}-${seqIdx}-${Math.random().toString(36).slice(2, 5)}`,
          step,
          section,
          instrument: 'drums',
          type: 'drum',
          notes: [padCfg.id],
          label: padCfg.shortName,
          fullLabel: padCfg.name,
          duration: '16n',
          velocity,
        });
      } else if (chosenInst === 'techno_kick') {
        const drumPad = gmDrumNoteToPad(rn.midi);
        const technoMap: Record<string, { id: string; label: string; full: string }> = {
          kick: { id: 'kick909', label: 'Boum 909', full: 'Boum 909 Club' },
          snare: { id: 'clap909', label: 'Clap 909', full: 'Clap 909 Club' },
          clap: { id: 'clap909', label: 'Clap 909', full: 'Clap 909 Club' },
          hihat: { id: 'hatoff', label: 'Hat Off', full: 'Hat Techno' },
          openhat: { id: 'ride909', label: 'Ride 909', full: 'Ride Techno' },
          tomLow: { id: 'rumble', label: 'Rumble', full: 'Rumble Berlin' },
          tomMid: { id: 'subbass', label: 'Sub Bass', full: 'Sub Bass' },
          perc: { id: 'acidzap', label: 'Acid Zap', full: 'Laser Acid 303' },
        };
        const chosen = technoMap[drumPad] ?? technoMap.kick;
        const dedupeKey = `${section}:${step}:techno_kick:${chosen.id}`;
        if (dedupe.has(dedupeKey)) continue;
        dedupe.add(dedupeKey);

        usedInstruments.add('techno_kick');
        events.push({
          id: `mid-${barIdx}-${step}-${seqIdx}-${Math.random().toString(36).slice(2, 5)}`,
          step,
          section,
          instrument: 'techno_kick',
          type: 'techno',
          notes: [chosen.id],
          label: chosen.label,
          fullLabel: chosen.full,
          duration: '16n',
          velocity,
        });
      } else {
        // Keep exact musical pitch class by shifting octaves (never clamp to C2/C6 which creates wrong notes!)
        let fittedMidi = Math.round(rn.midi);
        while (fittedMidi < 36) fittedMidi += 12;
        while (fittedMidi > 84) fittedMidi -= 12;
        const noteName = midiToNoteName(fittedMidi);
        const dedupeKey = `${section}:${step}:${chosenInst}:${noteName}`;
        if (dedupe.has(dedupeKey)) continue;
        dedupe.add(dedupeKey);

        const durSteps = Math.max(
          1,
          Math.min(
            16,
            Math.round(Math.max(stepTicks, rn.endTick - rn.startTick) / stepTicks)
          )
        );
        const fr = midiToFrenchLabel(fittedMidi);
        usedInstruments.add(chosenInst);
        events.push({
          id: `mid-${barIdx}-${step}-${seqIdx}-${Math.random().toString(36).slice(2, 5)}`,
          step,
          section,
          instrument: chosenInst,
          type: 'note',
          notes: [noteName],
          label: fr,
          fullLabel: `${fr} (${noteName})`,
          duration: stepsToDuration(durSteps),
          velocity,
        });
      }
    }
  }

  const finalSectionCount = Math.max(4, Math.min(MAX_BARS, maxBarIdx + 1));
  const sections: SectionId[] = Array.from({ length: finalSectionCount }, (_, idx) =>
    indexToSectionId(idx)
  );

  return {
    songName: preview.songName,
    bpm: preview.bpm,
    sections,
    events,
    instrumentsUsed: Array.from(usedInstruments),
    noteCount: events.length,
  };
}

export function parseMidiFileBuffer(
  buffer: ArrayBuffer,
  fileName = 'import.mid'
): ParsedMidiImport {
  const preview = parseMidiFilePreview(buffer, fileName);
  const defaults: Record<string, InstrumentId> = {};
  preview.tracks.forEach((t) => {
    defaults[t.trackKey] = t.suggestedInstrument;
  });
  return buildImportedSongFromMapping(preview, defaults);
}
