import React, { useMemo } from 'react';
import { Guitar, X } from 'lucide-react';
import {
  formatChordSymbol,
  formatNoteLabel,
  getContrastText,
  noteToEnglishClass,
} from '../data/musicTheory';
import { NoteNotation } from '../types/music';
import {
  findKalimbaTineForNote,
  FRETBOARD_SPECS,
  FretboardSpec,
  isBlackMidiKey,
  KALIMBA_17_TINES,
  midiToFrenchNote,
  midiToFrenchWithOctave,
  midiToNoteName,
  normalizeMidiToPianoRange,
  noteNameToMidi,
  REAL_INSTRUMENT_OPTIONS,
  RealInstrumentView,
  resolveFretboardPositions,
} from '../utils/realInstrumentGuide';

interface RealInstrumentBoardProps {
  view: RealInstrumentView;
  onChangeView: (view: RealInstrumentView) => void;
  activeNotes: string[];
  activeChordSymbol: string | null;
  activeColor: string;
  isPlaying: boolean;
  noteNotation?: NoteNotation;
  onPlayDirectNote: (noteName: string, cueLabel: string) => void;
  onClose: () => void;
}

const PIANO_MIN_MIDI = 48; // C3
const PIANO_MAX_MIDI = 72; // C5

const PIANO_WHITE_MIDIS: number[] = [];
const PIANO_BLACK_KEYS: Array<{ midi: number; leftPct: number }> = [];
{
  let whiteIdx = 0;
  for (let m = PIANO_MIN_MIDI; m <= PIANO_MAX_MIDI; m++) {
    if (!isBlackMidiKey(m)) {
      PIANO_WHITE_MIDIS.push(m);
      whiteIdx++;
    }
  }
  const totalWhites = PIANO_WHITE_MIDIS.length; // 15 white keys
  let currentWhite = 0;
  for (let m = PIANO_MIN_MIDI; m <= PIANO_MAX_MIDI; m++) {
    if (!isBlackMidiKey(m)) {
      currentWhite++;
    } else {
      // Position black key centered on the seam between previous white and next white
      PIANO_BLACK_KEYS.push({
        midi: m,
        leftPct: (currentWhite / totalWhites) * 100,
      });
    }
  }
}

interface FretboardCanvasProps {
  spec: FretboardSpec;
  activeNotes: string[];
  activeChordSymbol: string | null;
  activeColor: string;
  contrastText: '#17212E' | '#FFFFFF';
  noteNotation: NoteNotation;
  onPlayDirectNote: (noteName: string, cueLabel: string) => void;
}

const FretboardCanvas: React.FC<FretboardCanvasProps> = ({
  spec,
  activeNotes,
  activeChordSymbol,
  activeColor,
  contrastText,
  noteNotation,
  onPlayDirectNote,
}) => {
  const resolved = useMemo(
    () => resolveFretboardPositions(spec.id, activeNotes, activeChordSymbol),
    [spec.id, activeNotes, activeChordSymbol]
  );

  const activeMap = useMemo(() => {
    const map = new Map<string, { frenchNote: string; fret: number }>();
    for (const pos of resolved.positions) {
      map.set(`${pos.stringIndex}-${pos.fret}`, {
        frenchNote: pos.frenchNote,
        fret: pos.fret,
      });
    }
    return map;
  }, [resolved.positions]);

  const mutedSet = useMemo(() => new Set(resolved.mutedStringIndices), [resolved.mutedStringIndices]);
  const frets = useMemo(() => Array.from({ length: spec.fretCount + 1 }, (_, i) => i), [spec.fretCount]);

  return (
    <div className="w-full overflow-x-auto no-scrollbar">
      <div className="min-w-[540px] select-none">
        {/* Fret numbers header (0 = à vide, 1..12) */}
        <div
          className="grid items-center text-[9px] font-mono-tabular font-bold text-[#475569] pb-0.5"
          style={{ gridTemplateColumns: `46px 34px repeat(${spec.fretCount}, minmax(0, 1fr))` }}
        >
          <span className="text-center text-[8px] text-[#64748B]">Corde</span>
          <span className="text-center text-[#17212E]">0</span>
          {frets.slice(1).map((f) => {
            const isInlay = spec.inlayFrets.includes(f) || spec.doubleInlayFrets.includes(f);
            return (
              <span
                key={f}
                className={`text-center ${isInlay ? 'text-[#0F172A]' : 'text-[#64748B]'}`}
              >
                {f}
              </span>
            );
          })}
        </div>

        {/* Rosewood fingerboard body */}
        <div className="relative rounded-lg overflow-hidden border border-[#3E352F] bg-[#2D241E] shadow-inner">
          {/* Subtle pearl fret inlay dots behind strings */}
          <div
            className="pointer-events-none absolute inset-0 grid"
            style={{ gridTemplateColumns: `46px 34px repeat(${spec.fretCount}, minmax(0, 1fr))` }}
            aria-hidden="true"
          >
            <div />
            <div className="border-r-[3px] border-[#E8DEC8]" />
            {frets.slice(1).map((f) => {
              const isSingle = spec.inlayFrets.includes(f);
              const isDouble = spec.doubleInlayFrets.includes(f);
              return (
                <div
                  key={f}
                  className="border-r border-[#8A7D72]/55 flex flex-col items-center justify-center gap-3"
                >
                  {isSingle && <span className="w-2 h-2 rounded-full bg-[#E8DEC8]/25" />}
                  {isDouble && (
                    <>
                      <span className="w-2 h-2 rounded-full bg-[#E8DEC8]/30" />
                      <span className="w-2 h-2 rounded-full bg-[#E8DEC8]/30" />
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Interactive string rows */}
          <div className="relative z-10 flex flex-col">
            {spec.strings.map((str, sIdx) => {
              const isMuted = mutedSet.has(sIdx);
              return (
                <div
                  key={str.stringNumber}
                  className="grid items-center h-[21px] sm:h-[23px] [@media(max-height:760px)]:h-[18px] [@media(max-height:540px)]:h-[16px]"
                  style={{
                    gridTemplateColumns: `46px 34px repeat(${spec.fretCount}, minmax(0, 1fr))`,
                  }}
                >
                  {/* String name label on left */}
                  <div className="h-full bg-[#1F1915] border-r border-[#473B33] px-1 flex items-center justify-between text-[9px] font-mono-tabular">
                    <span className="text-[#94A3B8]">C{str.stringNumber}</span>
                    <span className="font-bold text-[#F8FAFC]">{str.letter}</span>
                  </div>

                  {/* Fret cells 0..12 */}
                  {frets.map((fret) => {
                    const hit = activeMap.get(`${sIdx}-${fret}`);
                    const cellMidi = str.openMidi + fret;
                    const cellNote = midiToNoteName(cellMidi);
                    const cellFrench = midiToFrenchNote(cellMidi);

                    return (
                      <button
                        key={fret}
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          const cue =
                            fret === 0
                              ? `C${str.stringNumber} (${str.letter}) à vide`
                              : `C${str.stringNumber} (${str.letter}) · case ${fret}`;
                          onPlayDirectNote(cellNote, cue);
                        }}
                        title={`Corde ${str.stringNumber} (${str.french}) · ${fret === 0 ? 'à vide (0)' : `case ${fret}`} — ${cellFrench} (${cellNote})`}
                        className="relative h-full w-full flex items-center justify-center group cursor-pointer focus-visible:outline-none"
                      >
                        {/* Metallic string line */}
                        <span
                          className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2"
                          style={{
                            height: `${str.thicknessPx}px`,
                            backgroundColor:
                              fret === 0
                                ? isMuted
                                  ? 'rgba(239, 68, 68, 0.45)'
                                  : 'rgba(232, 222, 200, 0.72)'
                                : isMuted
                                  ? 'rgba(148, 163, 184, 0.25)'
                                  : 'rgba(226, 215, 198, 0.78)',
                          }}
                          aria-hidden="true"
                        />

                        {/* Muted indicator on nut (fret 0) */}
                        {fret === 0 && isMuted && !hit && (
                          <span className="relative z-10 text-[10px] font-extrabold text-[#F87171] leading-none">
                            ×
                          </span>
                        )}

                        {/* Hover target preview */}
                        {!hit && (
                          <span className="relative z-10 opacity-0 group-hover:opacity-100 transition-opacity px-1 py-0.5 rounded bg-white/90 text-[#17212E] text-[8px] font-bold leading-none shadow-xs">
                            {noteNotation === 'en' ? noteToEnglishClass(cellNote) : cellFrench}
                          </span>
                        )}

                        {/* Active glowing fingering marker */}
                        {hit && (
                          <span
                            style={{
                              backgroundColor: activeColor,
                              color: contrastText,
                              boxShadow: `0 0 10px ${activeColor}AA`,
                            }}
                            className="relative z-10 min-w-[20px] h-[17px] [@media(max-height:540px)]:h-[14px] px-1 rounded-full border border-white/80 flex items-center justify-center text-[9px] [@media(max-height:540px)]:text-[8px] font-extrabold leading-none transition-transform scale-105"
                          >
                            {fret === 0
                              ? 'O'
                              : noteNotation === 'en'
                                ? noteToEnglishClass(cellNote)
                                : hit.frenchNote}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface KalimbaCanvasProps {
  activeNotes: string[];
  activeColor: string;
  contrastText: '#17212E' | '#FFFFFF';
  noteNotation: NoteNotation;
  onPlayDirectNote: (noteName: string, cueLabel: string) => void;
}

const KalimbaCanvas: React.FC<KalimbaCanvasProps> = ({
  activeNotes,
  activeColor,
  contrastText,
  noteNotation,
  onPlayDirectNote,
}) => {
  const activeTineIndices = useMemo(() => {
    const set = new Set<number>();
    for (const n of activeNotes) {
      const found = findKalimbaTineForNote(n);
      if (found) set.add(found.tine.index);
    }
    return set;
  }, [activeNotes]);

  return (
    <div className="w-full overflow-x-auto no-scrollbar">
      <div className="min-w-[500px] relative rounded-lg bg-[#5A3A28] border border-[#422A1C] px-2 pt-1.5 pb-2 shadow-inner select-none">
        {/* Decorative wooden bridge bar + subtle sound hole */}
        <div
          className="pointer-events-none absolute top-1 left-2 right-2 h-2 rounded-full bg-[#2E1D13]/75"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-[#23150D]/70 border border-[#7A523B]/40"
          aria-hidden="true"
        />

        {/* 17 brushed steel tines arranged in authentic alternating V-shape */}
        <div className="relative z-10 grid grid-cols-17 gap-1 items-start h-[104px] sm:h-[114px] [@media(max-height:760px)]:h-[86px] [@media(max-height:540px)]:h-[74px]">
          {KALIMBA_17_TINES.map((tine) => {
            const isActive = activeTineIndices.has(tine.index);
            return (
              <button
                key={tine.index}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  const thumbTxt =
                    tine.side === 'G'
                      ? 'pouce gauche'
                      : tine.side === 'D'
                        ? 'pouce droit'
                        : 'centre';
                  onPlayDirectNote(tine.noteName, `Lame ${tine.tineLabel} (${thumbTxt})`);
                }}
                title={`Lame ${tine.tineLabel} · ${tine.frenchNote} (${tine.noteName}) · ${tine.side === 'G' ? 'Pouce gauche' : tine.side === 'D' ? 'Pouce droit' : 'Centre'}`}
                style={{
                  height: `${tine.lengthPct}%`,
                  backgroundColor: isActive
                    ? activeColor
                    : tine.isMarked
                      ? '#CBD5E1'
                      : '#EEF2F6',
                  color: isActive ? contrastText : '#17212E',
                  boxShadow: isActive ? `0 0 12px ${activeColor}CC` : undefined,
                }}
                className={`rounded-b-lg border border-t-0 flex flex-col items-center justify-end pb-1 px-0.5 transition-transform duration-75 cursor-pointer ${
                  isActive
                    ? 'border-white translate-y-0.5 font-extrabold'
                    : 'border-[#64748B]/70 hover:brightness-95'
                }`}
              >
                <span className="font-mono-tabular text-[10px] [@media(max-height:540px)]:text-[8px] font-extrabold leading-none">
                  {tine.tineLabel}
                </span>
                <span className="text-[8px] [@media(max-height:540px)]:hidden font-semibold opacity-80 leading-tight mt-0.5">
                  {noteNotation === 'en' ? noteToEnglishClass(tine.noteName) : tine.frenchNote}
                </span>
              </button>
            );
          })}
        </div>

        {/* Left / Center / Right thumb orientation guide */}
        <div className="relative z-10 mt-1 flex items-center justify-between text-[9px] font-semibold text-[#FDE68A]/85 px-1">
          <span>← Pouce gauche (G)</span>
          <span>{noteNotation === 'en' ? 'Centre : 1 = C4 (Do4)' : 'Centre : 1 = Do4 (C4)'}</span>
          <span>Pouce droit (D) →</span>
        </div>
      </div>
    </div>
  );
};

interface PianoCanvasProps {
  activeNotes: string[];
  activeColor: string;
  contrastText: '#17212E' | '#FFFFFF';
  noteNotation: NoteNotation;
  onPlayDirectNote: (noteName: string, cueLabel: string) => void;
}

const PianoCanvas: React.FC<PianoCanvasProps> = ({
  activeNotes,
  activeColor,
  contrastText,
  noteNotation,
  onPlayDirectNote,
}) => {
  const activeMidis = useMemo(() => {
    const set = new Set<number>();
    for (const n of activeNotes) {
      const m = noteNameToMidi(n);
      if (m !== null) set.add(normalizeMidiToPianoRange(m));
    }
    return set;
  }, [activeNotes]);

  return (
    <div className="w-full overflow-x-auto no-scrollbar">
      <div className="min-w-[460px] relative h-[92px] sm:h-[104px] [@media(max-height:760px)]:h-[78px] [@media(max-height:540px)]:h-[68px] rounded-lg overflow-hidden border border-[#94A3B8] bg-[#CBD5E1] select-none">
        {/* White keys */}
        <div className="grid grid-cols-15 h-full gap-px bg-[#94A3B8]">
          {PIANO_WHITE_MIDIS.map((midi) => {
            const isActive = activeMidis.has(midi);
            const noteName = midiToNoteName(midi);
            const isC = midi % 12 === 0;
            const keyLabel =
              noteNotation === 'en'
                ? isC
                  ? noteName
                  : noteToEnglishClass(noteName)
                : isC
                  ? midiToFrenchWithOctave(midi)
                  : midiToFrenchNote(midi);
            return (
              <button
                key={midi}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  const cueLabel =
                    noteNotation === 'en'
                      ? `Piano · ${noteName}`
                      : `Piano · ${midiToFrenchWithOctave(midi)}`;
                  onPlayDirectNote(noteName, cueLabel);
                }}
                title={`Touche blanche ${midiToFrenchWithOctave(midi)} (${noteName})`}
                style={
                  isActive
                    ? { backgroundColor: activeColor, color: contrastText }
                    : undefined
                }
                className={`h-full flex flex-col items-center justify-end pb-1 transition-colors cursor-pointer ${
                  isActive ? 'font-extrabold' : 'bg-[#FAFBFD] hover:bg-[#E2E8F0] text-[#334155]'
                }`}
              >
                <span
                  className={`text-[9px] [@media(max-height:540px)]:text-[8px] leading-none ${
                    isC ? 'font-extrabold' : 'font-semibold'
                  }`}
                >
                  {keyLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Black keys overlaid */}
        {PIANO_BLACK_KEYS.map(({ midi, leftPct }) => {
          const isActive = activeMidis.has(midi);
          const noteName = midiToNoteName(midi);
          const keyLabel =
            noteNotation === 'en' ? noteToEnglishClass(noteName) : midiToFrenchNote(midi);
          return (
            <button
              key={midi}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const cueLabel =
                  noteNotation === 'en'
                    ? `Piano · ${noteName}`
                    : `Piano · ${midiToFrenchWithOctave(midi)}`;
                onPlayDirectNote(noteName, cueLabel);
              }}
              title={`Touche noire ${midiToFrenchWithOctave(midi)} (${noteName})`}
              style={{
                left: `calc(${leftPct}% - 2.1%)`,
                width: '4.2%',
                backgroundColor: isActive ? activeColor : '#1E293B',
                color: isActive ? contrastText : '#E2E8F0',
              }}
              className={`absolute top-0 h-[58%] z-20 rounded-b-md border border-[#0F172A] flex items-end justify-center pb-1 shadow-sm transition-colors cursor-pointer ${
                isActive ? 'ring-1 ring-white font-extrabold' : 'hover:bg-[#334155]'
              }`}
            >
              <span className="text-[7px] leading-none font-bold hidden sm:inline">
                {keyLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const RealInstrumentBoard: React.FC<RealInstrumentBoardProps> = ({
  view,
  onChangeView,
  activeNotes,
  activeChordSymbol,
  activeColor,
  isPlaying,
  noteNotation = 'fr',
  onPlayDirectNote,
  onClose,
}) => {
  const contrastText = getContrastText(activeColor);
  const currentOpt = REAL_INSTRUMENT_OPTIONS.find((o) => o.id === view) ?? REAL_INSTRUMENT_OPTIONS[0];

  const liveSummary = useMemo(() => {
    if (activeNotes.length === 0) {
      return isPlaying
        ? 'Lecture en cours · les repères suivent votre boucle'
        : 'Jouez une touche ou cliquez sur le manche / clavier ci-dessous';
    }
    const formattedChord = activeChordSymbol
      ? formatChordSymbol(activeChordSymbol, noteNotation, false)
      : null;
    if (view === 'guitar' || view === 'ukulele' || view === 'bass') {
      const res = resolveFretboardPositions(view, activeNotes, activeChordSymbol);
      const chordPrefix = formattedChord ? `${formattedChord} · ` : '';
      if (res.shapeCode) {
        return `${chordPrefix}position ${res.shapeCode.split('').join('-')}`;
      }
      const list = res.positions
        .slice(0, 4)
        .map((p) => `C${p.stringNumber} ${p.fret === 0 ? 'à vide' : `case ${p.fret}`}`)
        .join(' · ');
      return `${chordPrefix}${list}`;
    }
    if (view === 'kalimba') {
      const tines = Array.from(
        new Set(
          activeNotes
            .map((n) => findKalimbaTineForNote(n))
            .filter(Boolean)
            .map((f) => `Lame ${f!.tine.tineLabel} (${f!.tine.side})`)
        )
      );
      return `${formattedChord ? `${formattedChord} · ` : ''}${tines.slice(0, 4).join(' · ')}`;
    }
    const pianoNotes = Array.from(
      new Set(
        activeNotes
          .map((n) => noteNameToMidi(n))
          .filter((m): m is number => m !== null)
          .map((m) => formatNoteLabel(midiToNoteName(normalizeMidiToPianoRange(m)), noteNotation, true))
      )
    );
    return `${formattedChord ? `${formattedChord} · ` : ''}${pianoNotes.slice(0, 5).join(' + ')}`;
  }, [activeChordSymbol, activeNotes, isPlaying, noteNotation, view]);

  return (
    <section
      aria-label="Guide Vrai Instrument en direct"
      className="shrink-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl [@media(max-height:540px)]:rounded-lg px-2 py-1.5 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-1 shadow-xs flex flex-col gap-1.5 [@media(max-height:540px)]:gap-1"
    >
      {/* Top control bar: 5 instrument selector tabs + live fingering summary + close */}
      <div className="flex items-center justify-between gap-2 flex-nowrap min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 text-[11px] [@media(max-height:540px)]:text-[10px] font-bold text-[#17212E] whitespace-nowrap shrink-0">
            <Guitar
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: contrastText === '#17212E' ? '#B45309' : activeColor }}
            />
            <span className="hidden sm:inline">Vrai instrument</span>
          </div>

          <div
            role="tablist"
            aria-label="Choisir le visuel d'instrument"
            className="flex items-center gap-0.5 bg-[#D2DCE6] p-0.5 rounded-lg border border-[#BDCAD7] shrink-0"
          >
            {REAL_INSTRUMENT_OPTIONS.map((opt) => {
              const selected = opt.id === view;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onChangeView(opt.id)}
                  title={`${opt.label} — ${opt.tuningHint}`}
                  style={selected ? { backgroundColor: activeColor, color: contrastText } : undefined}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    selected ? 'shadow-xs' : 'text-[#334155] hover:text-[#17212E]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>

          <span className="text-[10px] text-[#475569] hidden lg:inline truncate">
            {currentOpt.tuningHint}
          </span>
        </div>

        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <span className="font-mono-tabular text-[10px] sm:text-[11px] font-semibold text-[#17212E] truncate max-w-[180px] sm:max-w-[300px] hidden md:inline">
            {liveSummary}
          </span>
          <button
            type="button"
            onClick={onClose}
            title="Fermer le Guide Vrai Instrument (Shift + G)"
            aria-label="Fermer le Guide Vrai Instrument"
            className="w-6 h-6 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[#475569] hover:text-[#17212E] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive instrument visual */}
      {view === 'guitar' || view === 'ukulele' || view === 'bass' ? (
        <FretboardCanvas
          spec={FRETBOARD_SPECS[view]}
          activeNotes={activeNotes}
          activeChordSymbol={activeChordSymbol}
          activeColor={activeColor}
          contrastText={contrastText}
          noteNotation={noteNotation}
          onPlayDirectNote={onPlayDirectNote}
        />
      ) : view === 'kalimba' ? (
        <KalimbaCanvas
          activeNotes={activeNotes}
          activeColor={activeColor}
          contrastText={contrastText}
          noteNotation={noteNotation}
          onPlayDirectNote={onPlayDirectNote}
        />
      ) : (
        <PianoCanvas
          activeNotes={activeNotes}
          activeColor={activeColor}
          contrastText={contrastText}
          noteNotation={noteNotation}
          onPlayDirectNote={onPlayDirectNote}
        />
      )}
    </section>
  );
};
