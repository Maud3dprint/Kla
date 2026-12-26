import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Layers,
  Link2,
  Piano,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  getContrastText,
  getInstrumentById,
  MIDI_DURATION_OPTIONS,
  SECTIONS,
  TECHNO_PADS,
  transposeNote,
} from '../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  InstrumentId,
  KeyboardLayout,
  LooperNoteEvent,
  ScaleDefinition,
  SectionId,
} from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';

interface MidiEditorViewProps {
  scale: ScaleDefinition;
  activeInstrument: InstrumentId;
  activeSection: SectionId;
  playingSection: SectionId;
  chainSections: boolean;
  sectionCounts: Record<SectionId, number>;
  onSelectSection: (section: SectionId) => void;
  onToggleChainSections: () => void;
  onCopySectionToNext: () => void;
  keyboardLayout: KeyboardLayout;
  keyboardActive: boolean;
  onSelectInstrument: (id: InstrumentId) => void;
  events: LooperNoteEvent[];
  currentStep: number;
  isPlaying: boolean;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  onAddEvent: (ev: Omit<LooperNoteEvent, 'id'>) => string;
  onUpdateEvent: (id: string, patch: Partial<LooperNoteEvent>) => void;
  onDeleteEvent: (id: string) => void;
  onDuplicateEvent: (id: string) => void;
  onPreviewEvent: (ev: LooperNoteEvent) => void;
}

const STEPS = Array.from({ length: 16 }, (_, i) => i);

export const MidiEditorView: React.FC<MidiEditorViewProps> = ({
  scale,
  activeInstrument,
  activeSection,
  playingSection,
  chainSections,
  sectionCounts,
  onSelectSection,
  onToggleChainSections,
  onCopySectionToNext,
  keyboardLayout,
  keyboardActive,
  onSelectInstrument,
  events: allEvents,
  currentStep,
  isPlaying,
  customSamples,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onDuplicateEvent,
  onPreviewEvent,
}) => {
  const [subView, setSubView] = useState<'tracks' | 'pianoroll'>('tracks');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [cursorRow, setCursorRow] = useState<number>(0);
  const [cursorStep, setCursorStep] = useState<number>(0);

  const kAdd = getKeyLabel('KeyA', keyboardLayout);
  const nextSection = SECTIONS[(SECTIONS.indexOf(activeSection) + 1) % SECTIONS.length];

  const events = useMemo(
    () => allEvents.filter((ev) => (ev.section ?? 'A') === activeSection),
    [allEvents, activeSection]
  );

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  // All instruments present in this section + the currently active instrument
  const trackIds: InstrumentId[] = useMemo(() => {
    const set = new Set<InstrumentId>();
    set.add(activeInstrument);
    events.forEach((ev) => set.add(ev.instrument));
    return Array.from(set);
  }, [activeInstrument, events]);

  const activeInstCfg = getInstrumentById(activeInstrument);
  const activeColor = activeInstCfg.accentColor;
  const activeContrast = getContrastText(activeColor);

  // Build rows for the simple Piano Roll view depending on the active instrument kind
  const pianoRollRows = useMemo(() => {
    if (activeInstrument === 'drums') {
      return DRUM_PADS.map((pad) => ({
        rowKey: pad.id,
        label: pad.shortName,
        sub: pad.name,
        type: 'drum' as const,
        notes: [pad.id],
        fullLabel: pad.name,
        duration: '16n',
      }));
    }

    if (activeInstrument === 'techno_kick') {
      return TECHNO_PADS.map((pad) => ({
        rowKey: pad.id,
        label: pad.shortName,
        sub: pad.name,
        type: 'techno' as const,
        notes: [pad.id],
        fullLabel: pad.name,
        duration: '16n',
      }));
    }

    if (activeInstrument === 'sampler') {
      return CUSTOM_SAMPLE_SLOTS.map((slot) => {
        const meta = customSamples[slot.id];
        return {
          rowKey: slot.id,
          label: meta?.name ?? slot.defaultName,
          sub: meta ? `${meta.durationSec.toFixed(1)}s` : 'Vide',
          type: 'sample' as const,
          notes: [slot.id],
          fullLabel: meta?.name ?? slot.defaultName,
          duration: '4n',
        };
      });
    }

    const offset = activeInstCfg.octaveOffset ?? 0;
    const melodyRows = [...scale.melody].reverse().map((m) => {
      const note = transposeNote(m.note, offset);
      return {
        rowKey: `note-${note}`,
        label: m.frenchLabel,
        sub: note,
        type: 'note' as const,
        notes: [note],
        fullLabel: `${m.frenchLabel} (${note})`,
        duration: activeInstCfg.sustained ? '2n' : '4n',
      };
    });

    const chordRows = scale.chords.map((c) => {
      const base = activeInstrument === 'ukulele' ? c.ukuleleNotes : c.notes;
      const notes = offset ? base.map((n) => transposeNote(n, offset)) : base;
      return {
        rowKey: `chord-${c.symbol}`,
        label: c.symbol,
        sub: c.shortFrench,
        type: 'chord' as const,
        notes,
        fullLabel: `${c.symbol} — ${c.frenchName}`,
        duration: activeInstCfg.sustained ? '1n' : '2n',
      };
    });

    return [...chordRows, ...melodyRows];
  }, [activeInstrument, activeInstCfg, customSamples, scale]);

  const rowCount = subView === 'tracks' ? trackIds.length : pianoRollRows.length;

  useEffect(() => {
    setCursorRow((prev) => Math.max(0, Math.min(Math.max(0, rowCount - 1), prev)));
  }, [rowCount]);

  const handleShiftPitch = useCallback(
    (ev: LooperNoteEvent, delta: number) => {
      if (ev.type === 'drum') {
        const idx = DRUM_PADS.findIndex((p) => p.id === ev.notes[0]);
        if (idx === -1) return;
        const next = DRUM_PADS[(idx + delta + DRUM_PADS.length) % DRUM_PADS.length];
        const updated = {
          notes: [next.id],
          label: next.shortName,
          fullLabel: next.name,
        };
        onUpdateEvent(ev.id, updated);
        onPreviewEvent({ ...ev, ...updated });
        return;
      }

      if (ev.type === 'techno') {
        const idx = TECHNO_PADS.findIndex((p) => p.id === ev.notes[0]);
        if (idx === -1) return;
        const next = TECHNO_PADS[(idx + delta + TECHNO_PADS.length) % TECHNO_PADS.length];
        const updated = {
          notes: [next.id],
          label: next.shortName,
          fullLabel: next.name,
        };
        onUpdateEvent(ev.id, updated);
        onPreviewEvent({ ...ev, ...updated });
        return;
      }

      if (ev.type === 'sample') {
        const idx = CUSTOM_SAMPLE_SLOTS.findIndex((s) => s.id === ev.notes[0]);
        if (idx === -1) return;
        const next =
          CUSTOM_SAMPLE_SLOTS[
            (idx + delta + CUSTOM_SAMPLE_SLOTS.length) % CUSTOM_SAMPLE_SLOTS.length
          ];
        const name = customSamples[next.id]?.name ?? next.defaultName;
        const updated = { notes: [next.id], label: name, fullLabel: name };
        onUpdateEvent(ev.id, updated);
        onPreviewEvent({ ...ev, ...updated });
        return;
      }

      if (ev.type === 'chord') {
        const idx = scale.chords.findIndex((c) => c.symbol === ev.label);
        const nextIdx =
          idx === -1 ? 0 : (idx + delta + scale.chords.length) % scale.chords.length;
        const chord = scale.chords[nextIdx];
        const cfg = getInstrumentById(ev.instrument);
        const base = ev.instrument === 'ukulele' ? chord.ukuleleNotes : chord.notes;
        const notes = cfg.octaveOffset
          ? base.map((n) => transposeNote(n, cfg.octaveOffset!))
          : base;
        const updated = {
          notes,
          label: chord.symbol,
          fullLabel: `${chord.symbol} — ${chord.frenchName}`,
        };
        onUpdateEvent(ev.id, updated);
        onPreviewEvent({ ...ev, ...updated });
        return;
      }

      // Melody note: step along current scale notes
      const cfg = getInstrumentById(ev.instrument);
      const offset = cfg.octaveOffset ?? 0;
      const scaleNotes = scale.melody.map((m) => ({
        note: transposeNote(m.note, offset),
        label: m.frenchLabel,
      }));
      const idx = scaleNotes.findIndex((n) => n.note === ev.notes[0]);
      const nextIdx =
        idx === -1 ? 0 : Math.max(0, Math.min(scaleNotes.length - 1, idx + delta));
      const chosen = scaleNotes[nextIdx];
      const updated = {
        notes: [chosen.note],
        label: chosen.label,
        fullLabel: `${chosen.label} (${chosen.note})`,
      };
      onUpdateEvent(ev.id, updated);
      onPreviewEvent({ ...ev, ...updated });
    },
    [customSamples, onPreviewEvent, onUpdateEvent, scale]
  );

  const handleQuickAddOnTrackCell = useCallback(
    (instId: InstrumentId, step: number) => {
      const cfg = getInstrumentById(instId);
      let payload: Omit<LooperNoteEvent, 'id'>;

      if (instId === 'drums') {
        payload = {
          step,
          instrument: 'drums',
          type: 'drum',
          notes: ['kick'],
          label: 'Grosse c.',
          fullLabel: 'Grosse caisse',
          duration: '16n',
        };
      } else if (instId === 'techno_kick') {
        payload = {
          step,
          instrument: 'techno_kick',
          type: 'techno',
          notes: ['kick909'],
          label: 'Boum 909',
          fullLabel: 'Boum 909 Club',
          duration: '16n',
        };
      } else if (instId === 'sampler') {
        const firstReady =
          CUSTOM_SAMPLE_SLOTS.find((s) => Boolean(customSamples[s.id])) ?? CUSTOM_SAMPLE_SLOTS[0];
        const name = customSamples[firstReady.id]?.name ?? firstReady.defaultName;
        payload = {
          step,
          instrument: 'sampler',
          type: 'sample',
          notes: [firstReady.id],
          label: name,
          fullLabel: name,
          duration: '4n',
        };
      } else {
        const chord = scale.chords[0];
        const base = instId === 'ukulele' ? chord.ukuleleNotes : chord.notes;
        const notes = cfg.octaveOffset
          ? base.map((n) => transposeNote(n, cfg.octaveOffset!))
          : base;
        payload = {
          step,
          instrument: instId,
          type: 'chord',
          notes,
          label: chord.symbol,
          fullLabel: `${chord.symbol} — ${chord.frenchName}`,
          duration: cfg.sustained ? '1n' : '2n',
          velocity: 0.8,
        };
      }

      const withSection: Omit<LooperNoteEvent, 'id'> = {
        ...payload,
        section: activeSection,
      };
      const createdId = onAddEvent(withSection);
      setSelectedEventId(createdId);
      onPreviewEvent({ ...withSection, id: createdId });
    },
    [activeSection, customSamples, onAddEvent, onPreviewEvent, scale]
  );

  const selectNoteAtCursor = useCallback(
    (nextRow: number, nextStep: number) => {
      if (subView === 'tracks') {
        const instId = trackIds[nextRow];
        if (!instId) return;
        const matches = events.filter((ev) => ev.instrument === instId && ev.step === nextStep);
        if (matches.length > 0) {
          setSelectedEventId(matches[0].id);
          onSelectInstrument(instId);
        } else {
          setSelectedEventId(null);
        }
      } else {
        const row = pianoRollRows[nextRow];
        if (!row) return;
        const match = events.find(
          (ev) =>
            ev.instrument === activeInstrument &&
            ev.step === nextStep &&
            ev.type === row.type &&
            ev.notes[0] === row.notes[0]
        );
        setSelectedEventId(match ? match.id : null);
      }
    },
    [activeInstrument, events, onSelectInstrument, pianoRollRows, subView, trackIds]
  );

  // Pilotage 100% clavier du Mode MIDI
  useEffect(() => {
    if (!keyboardActive) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          (target.tagName === 'INPUT' &&
            !['range', 'checkbox', 'radio', 'button', 'submit', 'color'].includes(
              (target as HTMLInputElement).type
            )))
      ) {
        return;
      }

      const code = e.code;

      // V : Basculer Toutes les pistes ↔ Grille des notes
      if (code === 'KeyV') {
        e.preventDefault();
        setSubView((prev) => (prev === 'tracks' ? 'pianoroll' : 'tracks'));
        setCursorRow(0);
        return;
      }

      // Déplacement de la note sélectionnée (Shift + Flèches ou J/L/I/K)
      if (selectedEvent) {
        if ((e.shiftKey && code === 'ArrowLeft') || code === 'KeyJ') {
          e.preventDefault();
          const nextStep = (selectedEvent.step + 15) % 16;
          onUpdateEvent(selectedEvent.id, { step: nextStep });
          setCursorStep(nextStep);
          return;
        }
        if ((e.shiftKey && code === 'ArrowRight') || code === 'KeyL') {
          e.preventDefault();
          const nextStep = (selectedEvent.step + 1) % 16;
          onUpdateEvent(selectedEvent.id, { step: nextStep });
          setCursorStep(nextStep);
          return;
        }
        if ((e.shiftKey && code === 'ArrowDown') || code === 'KeyK') {
          e.preventDefault();
          handleShiftPitch(selectedEvent, -1);
          return;
        }
        if ((e.shiftKey && code === 'ArrowUp') || code === 'KeyI') {
          e.preventDefault();
          handleShiftPitch(selectedEvent, 1);
          return;
        }
        if (
          code === 'KeyD' &&
          selectedEvent.type !== 'drum' &&
          selectedEvent.type !== 'techno' &&
          selectedEvent.type !== 'sample'
        ) {
          e.preventDefault();
          const idx = MIDI_DURATION_OPTIONS.findIndex((o) => o.id === (selectedEvent.duration || '4n'));
          const nextOpt = MIDI_DURATION_OPTIONS[(idx + 1) % MIDI_DURATION_OPTIONS.length];
          onUpdateEvent(selectedEvent.id, { duration: nextOpt.id });
          onPreviewEvent({ ...selectedEvent, duration: nextOpt.id });
          return;
        }
        if (code === 'KeyF') {
          e.preventDefault();
          onPreviewEvent(selectedEvent);
          return;
        }
        if (code === 'KeyG') {
          e.preventDefault();
          onDuplicateEvent(selectedEvent.id);
          return;
        }
        if (code === 'Backspace' || code === 'Delete') {
          e.preventDefault();
          onDeleteEvent(selectedEvent.id);
          setSelectedEventId(null);
          return;
        }
      }

      // Flèches : déplacer le curseur sur la grille MIDI
      if (!e.shiftKey && code === 'ArrowLeft') {
        e.preventDefault();
        const nextStep = (cursorStep + 15) % 16;
        setCursorStep(nextStep);
        selectNoteAtCursor(cursorRow, nextStep);
        return;
      }
      if (!e.shiftKey && code === 'ArrowRight') {
        e.preventDefault();
        const nextStep = (cursorStep + 1) % 16;
        setCursorStep(nextStep);
        selectNoteAtCursor(cursorRow, nextStep);
        return;
      }
      if (!e.shiftKey && code === 'ArrowUp') {
        e.preventDefault();
        if (rowCount === 0) return;
        const nextRow = (cursorRow - 1 + rowCount) % rowCount;
        setCursorRow(nextRow);
        selectNoteAtCursor(nextRow, cursorStep);
        return;
      }
      if (!e.shiftKey && code === 'ArrowDown') {
        e.preventDefault();
        if (rowCount === 0) return;
        const nextRow = (cursorRow + 1) % rowCount;
        setCursorRow(nextRow);
        selectNoteAtCursor(nextRow, cursorStep);
        return;
      }

      // A (QWERTY) / Q (AZERTY) : Ajouter / Retirer une note sur la case du curseur
      if (code === 'KeyA') {
        e.preventDefault();
        if (subView === 'tracks') {
          const instId = trackIds[cursorRow];
          if (!instId) return;
          const cellEvents = events.filter((ev) => ev.instrument === instId && ev.step === cursorStep);
          if (cellEvents.length === 0) {
            handleQuickAddOnTrackCell(instId, cursorStep);
          } else {
            const curIdx = cellEvents.findIndex((ev) => ev.id === selectedEventId);
            const nextEv = cellEvents[(curIdx + 1) % cellEvents.length];
            setSelectedEventId(nextEv.id);
            onSelectInstrument(nextEv.instrument);
            onPreviewEvent(nextEv);
          }
        } else {
          const row = pianoRollRows[cursorRow];
          if (!row) return;
          const match = events.find(
            (ev) =>
              ev.instrument === activeInstrument &&
              ev.step === cursorStep &&
              ev.type === row.type &&
              ev.notes[0] === row.notes[0]
          );
          if (match) {
            onDeleteEvent(match.id);
            setSelectedEventId(null);
          } else {
            const newEv: Omit<LooperNoteEvent, 'id'> = {
              step: cursorStep,
              section: activeSection,
              instrument: activeInstrument,
              type: row.type,
              notes: row.notes,
              label: row.label,
              fullLabel: row.fullLabel,
              duration: row.duration,
              velocity: 0.82,
            };
            const id = onAddEvent(newEv);
            setSelectedEventId(id);
            onPreviewEvent({ ...newEv, id });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeInstrument,
    activeSection,
    cursorRow,
    cursorStep,
    events,
    handleQuickAddOnTrackCell,
    handleShiftPitch,
    keyboardActive,
    onAddEvent,
    onDeleteEvent,
    onDuplicateEvent,
    onPreviewEvent,
    onSelectInstrument,
    onUpdateEvent,
    pianoRollRows,
    rowCount,
    selectNoteAtCursor,
    selectedEvent,
    selectedEventId,
    subView,
    trackIds,
  ]);

  return (
    <section
      aria-label="Mode MIDI visuel et modifiable"
      className="flex-1 min-h-0 flex flex-col gap-1.5"
    >
      {/* Barre de navigation de la vue MIDI */}
      <div className="shrink-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="flex items-center bg-[#D8E0E8] p-0.5 rounded-lg border border-[#BDCAD7]"
            title="Basculer entre Toutes les pistes et Grille des notes (touche V)"
          >
            <button
              type="button"
              onClick={() => {
                setSubView('tracks');
                setCursorRow(0);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                subView === 'tracks'
                  ? 'bg-[#17212E] text-white'
                  : 'text-[#475569] hover:text-[#17212E]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Toutes les pistes</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubView('pianoroll');
                setCursorRow(0);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                subView === 'pianoroll'
                  ? 'bg-[#17212E] text-white'
                  : 'text-[#475569] hover:text-[#17212E]'
              }`}
            >
              <Piano className="w-3.5 h-3.5" />
              <span>Grille · {activeInstCfg.shortName}</span>
            </button>
            <kbd className="font-mono-tabular text-[9px] font-bold px-1.5 py-0.5 mx-0.5 rounded bg-[#EFF3F7] text-[#334155]">
              V
            </kbd>
          </div>

          {/* Sélecteur de Section A / B / C / D en mode MIDI */}
          <div className="flex items-center gap-1">
            <div className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-lg border border-[#BDCAD7]">
              {SECTIONS.map((sec) => {
                const isSel = activeSection === sec;
                const hasNotes = (sectionCounts[sec] || 0) > 0;
                const isPlayingHere = isPlaying && playingSection === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onSelectSection(sec)}
                    style={isSel ? { backgroundColor: activeColor, color: activeContrast } : undefined}
                    className={`w-6 h-6 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                      isSel
                        ? ''
                        : hasNotes
                          ? 'bg-[#EFF3F7] text-[#17212E]'
                          : 'text-[#64748B] hover:text-[#17212E]'
                    } ${isPlayingHere && !isSel ? 'ring-1 ring-[#17212E]' : ''}`}
                  >
                    {sec}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onToggleChainSections}
              className={`flex items-center gap-1 h-7 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                chainSections
                  ? 'bg-[#17212E] text-white border-[#17212E]'
                  : 'bg-[#EFF3F7] text-[#334155] border-[#BDCAD7]'
              }`}
            >
              <Link2 className="w-3 h-3" />
              <span>{chainSections ? 'A→D' : 'Seule'}</span>
            </button>
            <button
              type="button"
              onClick={onCopySectionToNext}
              title={`Copier la section ${activeSection} vers ${nextSection} (Shift+C)`}
              className="flex items-center gap-1 h-7 px-2 rounded-lg bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>→{nextSection}</span>
            </button>
          </div>
        </div>

        <span
          className="text-[11px] font-bold px-2 py-0.5 rounded-md"
          style={{ backgroundColor: activeColor, color: activeContrast }}
        >
          Section {activeSection} · {events.length} {events.length > 1 ? 'notes' : 'note'}
        </span>
      </div>

      {/* Grille principale MIDI (scrollable) */}
      <div className="flex-1 min-h-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl overflow-auto p-2">
        <div className="min-w-[680px]">
          {/* En-tête des 16 temps */}
          <div className="grid grid-cols-[120px_repeat(16,minmax(0,1fr))] gap-1 mb-1 sticky top-0 z-10 bg-[#E6ECF2] pb-1">
            <div className="text-[10px] font-bold text-[#475569] flex items-center px-1.5">
              {subView === 'tracks' ? 'Instrument' : 'Note / Accord'}
            </div>
            {STEPS.map((step) => {
              const isHead = isPlaying && currentStep === step;
              const isBeat = step % 4 === 0;
              const isColCursor = cursorStep === step;
              return (
                <div
                  key={step}
                  className={`h-6 rounded flex items-center justify-center font-mono-tabular text-[10px] font-bold transition-colors ${
                    isHead
                      ? 'bg-[#17212E] text-white'
                      : isColCursor
                        ? 'bg-[#334155] text-white'
                        : isBeat
                          ? 'bg-[#CBD5E1] text-[#17212E]'
                          : 'bg-[#DCE4ED] text-[#556578]'
                  }`}
                >
                  {step + 1}
                </div>
              );
            })}
          </div>

          {subView === 'tracks' ? (
            <div className="space-y-1.5">
              {trackIds.map((instId, rowIdx) => {
                const cfg = getInstrumentById(instId);
                const color = cfg.accentColor;
                const contrast = getContrastText(color);
                const isActiveTrack = instId === activeInstrument;

                return (
                  <div
                    key={instId}
                    className={`grid grid-cols-[120px_repeat(16,minmax(0,1fr))] gap-1 items-stretch rounded-lg p-1 transition-colors ${
                      isActiveTrack ? 'bg-[#EFF3F7] ring-1 ring-[#17212E]/20' : 'bg-[#EFF3F7]/65'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCursorRow(rowIdx);
                        onSelectInstrument(instId);
                      }}
                      className="text-left px-2 py-1 rounded-md flex items-center gap-1.5 min-w-0 cursor-pointer hover:bg-[#DFE7EF]"
                    >
                      <span
                        className="w-2.5 h-6 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="text-xs font-bold text-[#17212E] truncate">
                        {cfg.shortName}
                      </span>
                    </button>

                    {STEPS.map((step) => {
                      const cellEvents = events.filter(
                        (ev) => ev.instrument === instId && ev.step === step
                      );
                      const isHead = isPlaying && currentStep === step;
                      const isCursorCell = cursorRow === rowIdx && cursorStep === step;

                      if (cellEvents.length === 0) {
                        return (
                          <button
                            key={step}
                            type="button"
                            onClick={() => {
                              setCursorRow(rowIdx);
                              setCursorStep(step);
                              handleQuickAddOnTrackCell(instId, step);
                            }}
                            title={`Ajouter un son de ${cfg.shortName} au temps ${step + 1} (touche ${kAdd})`}
                            className={`min-h-[38px] rounded-md border flex items-center justify-center transition-colors cursor-pointer group ${
                              isCursorCell
                                ? 'ring-2 ring-[#17212E] ring-offset-1 ring-offset-[#EFF3F7] bg-[#CBD5E1] border-[#17212E]'
                                : isHead
                                  ? 'bg-[#CBD5E1] border-[#64748B]'
                                  : step % 4 === 0
                                    ? 'bg-[#DCE4ED] border-[#BAC7D4] hover:border-[#64748B]'
                                    : 'bg-[#E6ECF2] border-[#C7D2DE] hover:border-[#64748B]'
                            }`}
                          >
                            <Plus
                              className={`w-3 h-3 text-[#475569] ${
                                isCursorCell ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            />
                          </button>
                        );
                      }

                      return (
                        <div
                          key={step}
                          className={`flex flex-col gap-0.5 min-h-[38px] rounded-md ${
                            isCursorCell ? 'ring-2 ring-[#17212E] ring-offset-1 ring-offset-[#EFF3F7]' : ''
                          }`}
                        >
                          {cellEvents.map((ev) => {
                            const isSel = ev.id === selectedEventId;
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => {
                                  setCursorRow(rowIdx);
                                  setCursorStep(step);
                                  setSelectedEventId(ev.id);
                                  onSelectInstrument(ev.instrument);
                                  onPreviewEvent(ev);
                                }}
                                style={{
                                  backgroundColor: color,
                                  color: contrast,
                                  boxShadow: isSel ? '0 0 0 2px #17212E' : undefined,
                                }}
                                className={`flex-1 rounded-md px-0.5 py-0.5 text-[10px] font-bold leading-tight truncate cursor-pointer transition-transform ${
                                  isSel ? 'scale-[1.03]' : 'hover:brightness-95'
                                }`}
                                title={`${ev.fullLabel} — Temps ${step + 1}`}
                              >
                                {ev.label.slice(0, 4)}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {pianoRollRows.map((row, rowIdx) => (
                <div
                  key={row.rowKey}
                  className="grid grid-cols-[120px_repeat(16,minmax(0,1fr))] gap-1 items-center"
                >
                  <div
                    className={`px-2 py-1 rounded-md border flex items-center justify-between gap-1 min-w-0 ${
                      cursorRow === rowIdx
                        ? 'bg-[#D8E0E8] border-[#17212E]'
                        : 'bg-[#EFF3F7] border-[#C2CFD9]'
                    }`}
                  >
                    <span className="text-[11px] font-bold text-[#17212E] truncate">
                      {row.label}
                    </span>
                    <span className="font-mono-tabular text-[9px] text-[#475569] shrink-0">
                      {row.sub}
                    </span>
                  </div>

                  {STEPS.map((step) => {
                    const match = events.find(
                      (ev) =>
                        ev.instrument === activeInstrument &&
                        ev.step === step &&
                        ev.type === row.type &&
                        ev.notes[0] === row.notes[0]
                    );
                    const isHead = isPlaying && currentStep === step;
                    const isSel = match && match.id === selectedEventId;
                    const isCursorCell = cursorRow === rowIdx && cursorStep === step;

                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => {
                          setCursorRow(rowIdx);
                          setCursorStep(step);
                          if (match) {
                            if (selectedEventId === match.id) {
                              onDeleteEvent(match.id);
                              setSelectedEventId(null);
                            } else {
                              setSelectedEventId(match.id);
                              onPreviewEvent(match);
                            }
                          } else {
                            const newEv: Omit<LooperNoteEvent, 'id'> = {
                              step,
                              section: activeSection,
                              instrument: activeInstrument,
                              type: row.type,
                              notes: row.notes,
                              label: row.label,
                              fullLabel: row.fullLabel,
                              duration: row.duration,
                              velocity: 0.82,
                            };
                            const id = onAddEvent(newEv);
                            setSelectedEventId(id);
                            onPreviewEvent({ ...newEv, id });
                          }
                        }}
                        style={
                          match
                            ? {
                                backgroundColor: activeColor,
                                color: activeContrast,
                                boxShadow: isSel ? '0 0 0 2px #17212E' : undefined,
                              }
                            : undefined
                        }
                        className={`h-7 rounded-md border text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                          isCursorCell ? 'ring-2 ring-[#17212E] ring-offset-1 ring-offset-[#E6ECF2]' : ''
                        } ${
                          match
                            ? ''
                            : isHead
                              ? 'bg-[#CBD5E1] border-[#64748B]'
                              : step % 4 === 0
                                ? 'bg-[#DCE4ED] border-[#BAC7D4] hover:bg-[#CBD5E1]'
                                : 'bg-[#EFF3F7] border-[#C2CFD9] hover:bg-[#DCE4ED]'
                        }`}
                      >
                        {match ? '●' : ''}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Barre de retouche MIDI ultra-simple en bas (100% pilotable au clavier) */}
      <div className="shrink-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
        {selectedEvent ? (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="px-2 py-1 rounded-md text-xs font-bold shrink-0"
                style={{
                  backgroundColor: getInstrumentById(selectedEvent.instrument).accentColor,
                  color: getContrastText(getInstrumentById(selectedEvent.instrument).accentColor),
                }}
              >
                {selectedEvent.label}
              </span>
              <span className="text-xs font-semibold text-[#17212E] truncate">
                {getInstrumentById(selectedEvent.instrument).shortName} · Temps{' '}
                {selectedEvent.step + 1}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Déplacer dans le temps (J / L ou Shift+←/→) */}
              <div className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-lg border border-[#BDCAD7]">
                <button
                  type="button"
                  onClick={() => {
                    const nextStep = (selectedEvent.step + 15) % 16;
                    onUpdateEvent(selectedEvent.id, { step: nextStep });
                    setCursorStep(nextStep);
                  }}
                  title="Déplacer d'un temps vers la gauche (touche J ou Shift+←)"
                  className="h-7 px-2 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] text-xs font-semibold text-[#17212E] flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Plus tôt</span>
                  <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                    J
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextStep = (selectedEvent.step + 1) % 16;
                    onUpdateEvent(selectedEvent.id, { step: nextStep });
                    setCursorStep(nextStep);
                  }}
                  title="Déplacer d'un temps vers la droite (touche L ou Shift+→)"
                  className="h-7 px-2 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] text-xs font-semibold text-[#17212E] flex items-center gap-1 cursor-pointer"
                >
                  <span className="hidden sm:inline">Plus tard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                  <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                    L
                  </kbd>
                </button>
              </div>

              {/* Changer hauteur / note / son (K / I ou Shift+↓/↑) */}
              <div className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-lg border border-[#BDCAD7]">
                <button
                  type="button"
                  onClick={() => handleShiftPitch(selectedEvent, -1)}
                  title="Descendre la note ou changer de son (touche K ou Shift+↓)"
                  className="h-7 px-2 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] text-xs font-semibold text-[#17212E] flex items-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Grave</span>
                  <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                    K
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => handleShiftPitch(selectedEvent, 1)}
                  title="Monter la note ou changer de son (touche I ou Shift+↑)"
                  className="h-7 px-2 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] text-xs font-semibold text-[#17212E] flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Aigu</span>
                  <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                    I
                  </kbd>
                </button>
              </div>

              {/* Durée de la note (touche D) */}
              {selectedEvent.type !== 'drum' &&
                selectedEvent.type !== 'techno' &&
                selectedEvent.type !== 'sample' && (
                <div className="flex items-center gap-1" title="Changer la durée (touche D)">
                  <select
                    value={selectedEvent.duration || '4n'}
                    onChange={(e) => onUpdateEvent(selectedEvent.id, { duration: e.target.value })}
                    aria-label="Durée de la note"
                    className="h-8 px-2 rounded-lg bg-[#EFF3F7] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] cursor-pointer"
                  >
                    {MIDI_DURATION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        Durée : {opt.label} (D)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => onPreviewEvent(selectedEvent)}
                title="Écouter cette note (touche F)"
                className="h-8 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span className="hidden sm:inline">Écouter</span>
                <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                  F
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => onDuplicateEvent(selectedEvent.id)}
                title="Copier cette note sur le temps suivant (touche G)"
                className="h-8 px-2.5 rounded-lg bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Copier</span>
                <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                  G
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDeleteEvent(selectedEvent.id);
                  setSelectedEventId(null);
                }}
                title="Supprimer cette note (touche Suppr ou Retour ⌫)"
                className="h-8 px-2.5 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#EF4444]/60 text-[#B91C1C] text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Supprimer</span>
                <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/60 text-[#991B1B]">
                  Suppr
                </kbd>
              </button>
            </div>
          </>
        ) : (
          <div className="text-xs font-medium text-[#475569]">
            Déplacez le curseur avec <strong className="text-[#17212E]">← → ↑ ↓</strong> et appuyez sur{' '}
            <strong className="text-[#17212E]">{kAdd}</strong> pour ajouter un son sur le temps{' '}
            <strong className="text-[#17212E]">{cursorStep + 1}</strong>, ou survolez une note colorée pour la modifier.
          </div>
        )}
      </div>
    </section>
  );
};
