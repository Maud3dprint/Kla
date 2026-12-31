import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eraser,
  Eye,
  Grid,
  MousePointer2,
  Pencil,
  Scissors,
  Sparkles,
  Stamp,
  Trash2,
  UnfoldVertical,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  formatChordSymbol,
  getContrastText,
  getInstrumentById,
} from '../../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  InstrumentId,
  LooperNoteEvent,
  NoteNotation,
  ScaleDefinition,
  SectionId,
} from '../../types/music';
import {
  CHORD_STAMP_TEMPLATES,
  CHROMATIC_ROWS,
  durationToSteps,
  FL_DURATION_PRESETS,
  FL_STEPS,
  getPadRowsForInstrument,
  getScalePitchClasses,
  getScaleRootPitchClass,
  makeSingleNoteEvent,
  midiToFrenchLabel,
  midiToNoteName,
  noteToMidi,
  stepsToDuration,
  transposeLooperEvent,
} from './flMidiHelpers';

type PianoTool = 'draw' | 'erase' | 'slice' | 'select' | 'stamp';

interface FlPianoRollProps {
  activeInstrument: InstrumentId;
  activeSection: SectionId;
  scale: ScaleDefinition;
  noteNotation: NoteNotation;
  events: LooperNoteEvent[];
  currentStep: number;
  isPlaying: boolean;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  onAddEvent: (ev: Omit<LooperNoteEvent, 'id'>) => string;
  onUpdateEvent: (id: string, patch: Partial<LooperNoteEvent>) => void;
  onDeleteEvent: (id: string) => void;
  onBatchUpdateEvents: (updater: (prev: LooperNoteEvent[]) => LooperNoteEvent[]) => void;
  onClearTrack: (id: InstrumentId) => void;
  onPreviewEvent: (ev: LooperNoteEvent) => void;
  onHint: (msg: string) => void;
}

interface VisualNoteBlock {
  key: string;
  event: LooperNoteEvent;
  rowIndex: number;
  midi: number | null;
  step: number;
  span: number;
  label: string;
  isChordMember: boolean;
}

export const FlPianoRoll: React.FC<FlPianoRollProps> = ({
  activeInstrument,
  activeSection,
  scale,
  noteNotation,
  events,
  currentStep,
  isPlaying,
  customSamples,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onBatchUpdateEvents,
  onClearTrack,
  onPreviewEvent,
  onHint,
}) => {
  const [tool, setTool] = useState<PianoTool>('draw');
  const [defaultSteps, setDefaultSteps] = useState<number>(2);
  const [chordStampId, setChordStampId] = useState<string>('major');
  const [showGhosts, setShowGhosts] = useState<boolean>(true);
  const [showScaleGuide, setShowScaleGuide] = useState<boolean>(true);
  const [useFlGreen, setUseFlGreen] = useState<boolean>(true);
  const [rowHeight, setRowHeight] = useState<number>(22);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeKeyPreview, setActiveKeyPreview] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  // Dragging state for moving or resizing a note smoothly
  const dragStateRef = useRef<{
    kind: 'move' | 'resize' | 'erase';
    event: LooperNoteEvent;
    startClientX: number;
    startClientY: number;
    origStep: number;
    origRowIdx: number;
    origSpan: number;
    lastStep: number;
    lastRowIdx: number;
    lastSpan: number;
  } | null>(null);

  const [dragPreview, setDragPreview] = useState<{
    id: string;
    step: number;
    rowDelta: number;
    span: number;
  } | null>(null);

  const velocityDragRef = useRef<boolean>(false);

  const instCfg = getInstrumentById(activeInstrument);
  const padRows = useMemo(
    () => getPadRowsForInstrument(activeInstrument, customSamples),
    [activeInstrument, customSamples]
  );
  const isPercussive = padRows !== null;

  const scalePitchClasses = useMemo(() => getScalePitchClasses(scale), [scale]);
  const rootPitchClass = useMemo(() => getScaleRootPitchClass(scale), [scale]);

  const instEvents = useMemo(
    () => events.filter((ev) => ev.instrument === activeInstrument),
    [events, activeInstrument]
  );

  const ghostEvents = useMemo(
    () =>
      showGhosts && !isPercussive
        ? events.filter(
            (ev) =>
              ev.instrument !== activeInstrument &&
              (ev.type === 'note' || ev.type === 'chord')
          )
        : [],
    [events, activeInstrument, showGhosts, isPercussive]
  );

  const hasChordEvents = useMemo(
    () => !isPercussive && instEvents.some((ev) => ev.type === 'chord'),
    [instEvents, isPercussive]
  );

  const effectiveRowHeight = isPercussive ? Math.max(34, rowHeight + 12) : rowHeight;
  const totalRows = isPercussive ? padRows.length : CHROMATIC_ROWS.length;

  // Build visual blocks for current instrument
  const visualNotes = useMemo<VisualNoteBlock[]>(() => {
    const list: VisualNoteBlock[] = [];
    for (const ev of instEvents) {
      const span = isPercussive ? 1 : durationToSteps(ev.duration);
      if (isPercussive && padRows) {
        const rIdx = padRows.findIndex((r) => r.id === ev.notes[0]);
        if (rIdx !== -1) {
          list.push({
            key: ev.id,
            event: ev,
            rowIndex: rIdx,
            midi: null,
            step: ev.step,
            span: 1,
            label: padRows[rIdx].sub,
            isChordMember: false,
          });
        }
      } else {
        ev.notes.forEach((n, idx) => {
          const m = noteToMidi(n);
          if (m === null) return;
          if (m < 36 || m > 84) return;
          list.push({
            key: `${ev.id}::${idx}`,
            event: ev,
            rowIndex: 84 - m,
            midi: m,
            step: ev.step,
            span,
            label:
              ev.type === 'chord' && idx === 0
                ? formatChordSymbol(ev.label, noteNotation, true)
                : noteNotation === 'en'
                  ? midiToNoteName(m)
                  : `${midiToFrenchLabel(m)}${Math.floor(m / 12) - 1}`,
            isChordMember: ev.type === 'chord',
          });
        });
      }
    }
    return list;
  }, [instEvents, isPercussive, noteNotation, padRows]);

  // Ghost blocks for other melodic instruments in this section
  const ghostBlocks = useMemo(() => {
    if (isPercussive || !showGhosts) return [];
    const blocks: Array<{ key: string; rowIndex: number; step: number; span: number }> = [];
    for (const ev of ghostEvents) {
      const span = durationToSteps(ev.duration);
      ev.notes.forEach((n, idx) => {
        const m = noteToMidi(n);
        if (m === null || m < 36 || m > 84) return;
        blocks.push({
          key: `ghost-${ev.id}-${idx}`,
          rowIndex: 84 - m,
          step: ev.step,
          span,
        });
      });
    }
    return blocks;
  }, [ghostEvents, isPercussive, showGhosts]);

  // Auto-scroll vertical piano roll to center around existing notes or C4 (midi 60)
  useEffect(() => {
    if (isPercussive || !scrollRef.current) return;
    let targetMidi = 64; // E4 default center
    const allMidis = instEvents
      .flatMap((e) => e.notes)
      .map(noteToMidi)
      .filter((m): m is number => m !== null && m >= 36 && m <= 84);
    if (allMidis.length > 0) {
      targetMidi = Math.round(allMidis.reduce((a, b) => a + b, 0) / allMidis.length);
    } else if (instCfg.octaveOffset) {
      targetMidi = Math.max(40, Math.min(76, 60 + instCfg.octaveOffset * 12));
    }
    const targetRow = 84 - targetMidi;
    const containerH = scrollRef.current.clientHeight || 320;
    const desiredTop = Math.max(0, targetRow * rowHeight - containerH * 0.42);
    scrollRef.current.scrollTop = desiredTop;
  }, [activeInstrument, activeSection, isPercussive]);

  // Clean up stale selections
  useEffect(() => {
    const valid = new Set(instEvents.map((e) => e.id));
    setSelectedIds((prev) => {
      const filtered = prev.filter((id) => valid.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [instEvents]);

  // Audition a single row (piano key or drum pad)
  const auditionRow = useCallback(
    (rowIdx: number) => {
      setActiveKeyPreview(rowIdx);
      window.setTimeout(() => {
        setActiveKeyPreview((cur) => (cur === rowIdx ? null : cur));
      }, 220);

      if (isPercussive && padRows) {
        const pad = padRows[rowIdx];
        if (!pad) return;
        onPreviewEvent({
          id: `aud-${pad.id}`,
          step: 0,
          section: activeSection,
          instrument: activeInstrument,
          type: pad.type,
          notes: [pad.id],
          label: pad.sub,
          fullLabel: pad.label,
          duration: pad.duration,
          velocity: 0.85,
        });
      } else {
        const row = CHROMATIC_ROWS[rowIdx];
        if (!row) return;
        onPreviewEvent({
          id: `aud-${row.note}`,
          step: 0,
          section: activeSection,
          instrument: activeInstrument,
          type: 'note',
          notes: [row.note],
          label: row.frenchName,
          fullLabel: `${row.frenchName} (${row.note})`,
          duration: '8n',
          velocity: 0.85,
        });
      }
    },
    [activeInstrument, activeSection, isPercussive, onPreviewEvent, padRows]
  );

  // Place a note (or chord stamp) at (rowIdx, step)
  const handleGridCellClick = (e: React.MouseEvent, rowIdx: number, step: number) => {
    if (e.button === 2) return;
    if (tool === 'erase' || tool === 'slice') return;
    if (tool === 'select') {
      setSelectedIds([]);
      return;
    }

    if (isPercussive && padRows) {
      const pad = padRows[rowIdx];
      if (!pad) return;
      const existing = instEvents.find((ev) => ev.step === step && ev.notes[0] === pad.id);
      if (existing) {
        onDeleteEvent(existing.id);
        return;
      }
      const ev: Omit<LooperNoteEvent, 'id'> = {
        step,
        section: activeSection,
        instrument: activeInstrument,
        type: pad.type,
        notes: [pad.id],
        label: pad.sub,
        fullLabel: pad.label,
        duration: pad.duration,
        velocity: 0.86,
      };
      const id = onAddEvent(ev);
      setSelectedIds([id]);
      onPreviewEvent({ ...ev, id });
      return;
    }

    const row = CHROMATIC_ROWS[rowIdx];
    if (!row) return;
    const dur = stepsToDuration(defaultSteps);

    // FL Studio Chord Stamp tool!
    if (tool === 'stamp') {
      const tpl =
        CHORD_STAMP_TEMPLATES.find((t) => t.id === chordStampId) ?? CHORD_STAMP_TEMPLATES[0];
      const stampedMidis = tpl.intervals
        .map((iv) => row.midi + iv)
        .filter((m) => m >= 36 && m <= 84);
      const createdIds: string[] = [];
      onBatchUpdateEvents((prev) => {
        const additions: LooperNoteEvent[] = stampedMidis.map((m, idx) => {
          const id = `stamp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
          createdIds.push(id);
          return {
            ...makeSingleNoteEvent(activeInstrument, activeSection, step, m, dur, 0.8),
            id,
          };
        });
        return [...prev, ...additions];
      });
      setSelectedIds(createdIds);
      onPreviewEvent({
        id: 'stamp-preview',
        step,
        section: activeSection,
        instrument: activeInstrument,
        type: 'chord',
        notes: stampedMidis.map(midiToNoteName),
        label: tpl.short,
        fullLabel: tpl.label,
        duration: dur,
        velocity: 0.8,
      });
      return;
    }

    // Standard Draw / Brush tool
    const newEv = makeSingleNoteEvent(activeInstrument, activeSection, step, row.midi, dur, 0.84);
    const id = onAddEvent(newEv);
    setSelectedIds([id]);
    onPreviewEvent({ ...newEv, id });
  };

  // Slice tool: cut a multi-step note into 2 notes at the clicked sub-step
  const handleSliceNote = (e: React.MouseEvent, block: VisualNoteBlock) => {
    e.stopPropagation();
    if (block.span < 2 || isPercussive) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relX = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const splitOffset = Math.max(1, Math.min(block.span - 1, Math.round(relX * block.span)));
    const firstSpan = splitOffset;
    const secondSpan = block.span - splitOffset;
    const secondStep = (block.step + splitOffset) % 16;

    onBatchUpdateEvents((prev) => {
      const target = prev.find((item) => item.id === block.event.id);
      if (!target) return prev;
      const updatedFirst: LooperNoteEvent = {
        ...target,
        duration: stepsToDuration(firstSpan),
      };
      const secondPart: LooperNoteEvent = {
        ...target,
        id: `slice-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        step: secondStep,
        duration: stepsToDuration(secondSpan),
      };
      return prev.map((item) => (item.id === target.id ? updatedFirst : item)).concat(secondPart);
    });
  };

  // Start dragging note (move or resize)
  const handleNotePointerDown = (
    e: React.PointerEvent,
    block: VisualNoteBlock,
    kind: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    if (e.button === 2) {
      e.preventDefault();
      onDeleteEvent(block.event.id);
      return;
    }
    if (tool === 'erase') {
      e.preventDefault();
      onDeleteEvent(block.event.id);
      return;
    }
    if (tool === 'slice') {
      return; // handled by click
    }

    if (tool === 'select') {
      e.preventDefault();
      setSelectedIds((prev) =>
        e.shiftKey
          ? prev.includes(block.event.id)
            ? prev.filter((id) => id !== block.event.id)
            : [...prev, block.event.id]
          : [block.event.id]
      );
      onPreviewEvent(block.event);
      return;
    }

    e.preventDefault();
    setSelectedIds([block.event.id]);
    if (kind === 'move') {
      onPreviewEvent(block.event);
    }

    dragStateRef.current = {
      kind,
      event: block.event,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origStep: block.step,
      origRowIdx: block.rowIndex,
      origSpan: block.span,
      lastStep: block.step,
      lastRowIdx: block.rowIndex,
      lastSpan: block.span,
    };
    setDragPreview({
      id: block.event.id,
      step: block.step,
      rowDelta: 0,
      span: block.span,
    });
  };

  // Global pointer move/up for smooth note dragging & resizing
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds || !gridContainerRef.current) return;
      const rect = gridContainerRef.current.getBoundingClientRect();
      const stepWidth = Math.max(16, rect.width / 16);
      const dxSteps = Math.round((e.clientX - ds.startClientX) / stepWidth);
      const dyRows = Math.round((e.clientY - ds.startClientY) / effectiveRowHeight);

      if (ds.kind === 'resize') {
        const maxSpan = 16 - ds.origStep;
        const nextSpan = Math.max(1, Math.min(maxSpan, ds.origSpan + dxSteps));
        if (nextSpan !== ds.lastSpan) {
          ds.lastSpan = nextSpan;
          setDragPreview({
            id: ds.event.id,
            step: ds.origStep,
            rowDelta: 0,
            span: nextSpan,
          });
        }
      } else if (ds.kind === 'move') {
        const nextStep = Math.max(0, Math.min(15, ds.origStep + dxSteps));
        const nextRowIdx = Math.max(0, Math.min(totalRows - 1, ds.origRowIdx + dyRows));
        if (nextStep !== ds.lastStep || nextRowIdx !== ds.lastRowIdx) {
          if (nextRowIdx !== ds.lastRowIdx) {
            auditionRow(nextRowIdx);
          }
          ds.lastStep = nextStep;
          ds.lastRowIdx = nextRowIdx;
          setDragPreview({
            id: ds.event.id,
            step: nextStep,
            rowDelta: nextRowIdx - ds.origRowIdx,
            span: ds.origSpan,
          });
        }
      }
    };

    const onUp = () => {
      const ds = dragStateRef.current;
      dragStateRef.current = null;
      velocityDragRef.current = false;
      if (!ds) {
        setDragPreview(null);
        return;
      }

      if (ds.kind === 'resize' && ds.lastSpan !== ds.origSpan) {
        const nextDur = stepsToDuration(ds.lastSpan);
        setDefaultSteps(ds.lastSpan);
        onUpdateEvent(ds.event.id, { duration: nextDur });
      } else if (
        ds.kind === 'move' &&
        (ds.lastStep !== ds.origStep || ds.lastRowIdx !== ds.origRowIdx)
      ) {
        const rowDelta = ds.lastRowIdx - ds.origRowIdx;
        if (isPercussive && padRows) {
          const pad = padRows[ds.lastRowIdx];
          if (pad) {
            onUpdateEvent(ds.event.id, {
              step: ds.lastStep,
              notes: [pad.id],
              label: pad.sub,
              fullLabel: pad.label,
            });
          }
        } else {
          // Moving up in grid = lower rowIndex = higher pitch (+semitones)
          const semitoneDelta = -rowDelta;
          const shifted = transposeLooperEvent(ds.event, semitoneDelta);
          onUpdateEvent(ds.event.id, {
            step: ds.lastStep,
            notes: shifted.notes,
            label: shifted.label,
            fullLabel: shifted.fullLabel,
          });
        }
      }
      setDragPreview(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [auditionRow, effectiveRowHeight, isPercussive, onUpdateEvent, padRows, totalRows]);

  // FL Studio Smart Piano Roll Actions
  const handleTranspose = (semitones: number) => {
    if (isPercussive || instEvents.length === 0) return;
    const targetSet =
      selectedIds.length > 0 ? new Set(selectedIds) : new Set(instEvents.map((e) => e.id));
    onBatchUpdateEvents((prev) =>
      prev.map((ev) =>
        targetSet.has(ev.id) ? transposeLooperEvent(ev, semitones) : ev
      )
    );
  };

  const handleHumanize = () => {
    if (instEvents.length === 0) return;
    const targetSet =
      selectedIds.length > 0 ? new Set(selectedIds) : new Set(instEvents.map((e) => e.id));
    onBatchUpdateEvents((prev) =>
      prev.map((ev) => {
        if (!targetSet.has(ev.id)) return ev;
        const beatAccent = ev.step % 4 === 0 ? 0.88 : ev.step % 2 === 0 ? 0.78 : 0.68;
        const jitter = (Math.random() - 0.5) * 0.16;
        return {
          ...ev,
          velocity: Math.max(0.35, Math.min(1, Number((beatAccent + jitter).toFixed(2)))),
        };
      })
    );
  };

  // Convert grouped Play-mode chord events into individual editable Piano Roll notes
  const handleExplodeChords = () => {
    onBatchUpdateEvents((prev) => {
      const next: LooperNoteEvent[] = [];
      for (const ev of prev) {
        const sec = ev.section ?? 'A';
        if (sec === activeSection && ev.instrument === activeInstrument && ev.type === 'chord') {
          ev.notes.forEach((n, idx) => {
            const m = noteToMidi(n);
            if (m === null) return;
            next.push({
              ...makeSingleNoteEvent(
                ev.instrument,
                sec,
                ev.step,
                m,
                ev.duration || '2n',
                ev.velocity ?? 0.78
              ),
              id: `exp-${ev.id}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            });
          });
        } else {
          next.push(ev);
        }
      }
      return next;
    });
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const toRemove = new Set(selectedIds);
    onBatchUpdateEvents((prev) => prev.filter((ev) => !toRemove.has(ev.id)));
    setSelectedIds([]);
  };

  // Keyboard shortcuts strictly inside Piano Roll tools (B, E, C, S, A, Delete)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'))
      ) {
        return;
      }
      if (e.code === 'KeyB' && !e.shiftKey) {
        // Keep B reserved for Loop in App? Wait — App returns early in MIDI mode!
        // Let's handle Piano Roll tool shortcuts cleanly:
        e.preventDefault();
        setTool('draw');
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        setTool('erase');
      } else if (e.code === 'KeyS' && !e.shiftKey) {
        e.preventDefault();
        setTool('select');
      } else if (e.code === 'KeyA' && !isPercussive) {
        e.preventDefault();
        setTool('stamp');
      } else if ((e.code === 'Delete' || e.code === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPercussive, selectedIds]);

  const noteBgColor = useFlGreen ? '#8CE99A' : instCfg.accentColor;
  const noteTextColor = useFlGreen ? '#122618' : getContrastText(instCfg.accentColor);
  const noteBorderColor = useFlGreen ? '#40A858' : '#111827';

  // Velocity lane interaction
  const updateVelocityForStep = (step: number, clientY: number, laneEl: HTMLElement) => {
    const rect = laneEl.getBoundingClientRect();
    const ratio = 1 - Math.max(0.12, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const vel = Math.max(0.15, Math.min(1, Number(ratio.toFixed(2))));
    const matches = instEvents.filter((ev) => ev.step === step);
    if (matches.length === 0) return;
    const selectedHere = matches.filter((ev) => selectedIds.includes(ev.id));
    const targets = selectedHere.length > 0 ? selectedHere : matches;
    targets.forEach((ev) => onUpdateEvent(ev.id, { velocity: vel }));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#1B2027] text-[#E6EDF5] select-none overflow-hidden">
      {/* Barre d'outils FL Studio Piano Roll */}
      <div className="shrink-0 px-2.5 py-1.5 bg-[#252B34] border-b border-[#343E4B] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Outils classiques FL Studio */}
          <div className="flex items-center bg-[#1A1F26] p-0.5 rounded border border-[#364150]">
            {[
              { id: 'draw' as const, icon: Pencil, label: 'Crayon', tip: 'Clic gauche : poser · Glisser : déplacer · Bord droit : allonger · Clic droit : effacer' },
              { id: 'erase' as const, icon: Eraser, label: 'Gomme', tip: 'Cliquer sur une note pour la supprimer (ou clic droit à tout moment)' },
              { id: 'slice' as const, icon: Scissors, label: 'Coupe', tip: 'Cliquer sur une note longue pour la découper en deux notes' },
              { id: 'select' as const, icon: MousePointer2, label: 'Sélect.', tip: 'Cliquer (Shift+clic pour plusieurs) afin de transposer ou supprimer ensemble' },
              ...(!isPercussive
                ? [
                    {
                      id: 'stamp' as const,
                      icon: Stamp,
                      label: 'Accords',
                      tip: 'Tampon Accords FL : un clic pose un accord complet sur la grille',
                    },
                  ]
                : []),
            ].map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  onMouseEnter={() => onHint(item.tip)}
                  className={`h-7 px-2 rounded-xs text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#FF8A1E] text-[#171B20]'
                      : 'text-[#AEBCCE] hover:text-white hover:bg-[#2C3542]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sélecteur d'accord si Tampon Accords actif */}
          {tool === 'stamp' && !isPercussive && (
            <select
              value={chordStampId}
              onChange={(e) => setChordStampId(e.target.value)}
              aria-label="Type d'accord à tamponner"
              className="h-7 px-2 rounded bg-[#1A1F26] border border-[#FF8A1E]/70 text-[#FFE0B2] text-[11px] font-semibold cursor-pointer"
            >
              {CHORD_STAMP_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  Accord : {tpl.label}
                </option>
              ))}
            </select>
          )}

          {/* Durée de note par défaut (pour instruments mélodiques) */}
          {!isPercussive && (
            <div className="flex items-center bg-[#1A1F26] p-0.5 rounded border border-[#364150]">
              {FL_DURATION_PRESETS.map((p) => (
                <button
                  key={p.steps}
                  type="button"
                  onClick={() => setDefaultSteps(p.steps)}
                  onMouseEnter={() => onHint(`Durée des nouvelles notes : ${p.label}`)}
                  className={`h-7 px-1.5 rounded-xs font-mono-tabular text-[10px] font-bold cursor-pointer transition-colors ${
                    defaultSteps === p.steps
                      ? 'bg-[#7EE787] text-[#132618]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {p.short}
                </button>
              ))}
            </div>
          )}

          {/* Aides visuelles FL : Ghost Channels & Scale Highlighting */}
          {!isPercussive && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowGhosts((v) => !v)}
                onMouseEnter={() =>
                  onHint('Notes fantômes : affiche en transparence les notes des autres instruments')
                }
                className={`h-7 px-2 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  showGhosts
                    ? 'bg-[#2E3947] border-[#64748B] text-[#E6EDF5]'
                    : 'bg-[#1D222A] border-[#303946] text-[#7E8FA5]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Fantômes</span>
              </button>

              <button
                type="button"
                onClick={() => setShowScaleGuide((v) => !v)}
                onMouseEnter={() =>
                  onHint(`Guide de gamme (${scale.name}) : éclaire les bonnes notes sur la grille`)
                }
                className={`h-7 px-2 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  showScaleGuide
                    ? 'bg-[#2E3947] border-[#7EE787]/60 text-[#B7F4BF]'
                    : 'bg-[#1D222A] border-[#303946] text-[#7E8FA5]'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Gamme</span>
              </button>

              <button
                type="button"
                onClick={() => setUseFlGreen((v) => !v)}
                onMouseEnter={() =>
                  onHint('Basculer entre le vert menthe FL Studio et la couleur de l’instrument')
                }
                className="h-7 px-2 rounded bg-[#1D222A] hover:bg-[#2A323E] border border-[#364150] text-[10px] font-semibold text-[#CBD5E1] flex items-center gap-1.5 cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: noteBgColor }}
                />
                <span className="hidden xl:inline">{useFlGreen ? 'Vert FL' : 'Couleur'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Actions rapides droite : Transposer, Humaniser, Zoom, Effacer */}
        <div className="flex items-center gap-1 flex-wrap">
          {!isPercussive && (
            <>
              <div className="flex items-center bg-[#1A1F26] p-0.5 rounded border border-[#364150]">
                <button
                  type="button"
                  onClick={() => handleTranspose(-12)}
                  onMouseEnter={() => onHint('Baisser d’une octave (−12 demi-tons)')}
                  className="h-6 px-1.5 rounded-xs text-[10px] font-mono-tabular font-bold text-[#CBD5E1] hover:bg-[#2E3846] cursor-pointer"
                >
                  −Oct
                </button>
                <button
                  type="button"
                  onClick={() => handleTranspose(-1)}
                  onMouseEnter={() => onHint('Descendre d’un demi-ton')}
                  className="h-6 px-1 rounded-xs text-[#CBD5E1] hover:bg-[#2E3846] cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTranspose(1)}
                  onMouseEnter={() => onHint('Monter d’un demi-ton')}
                  className="h-6 px-1 rounded-xs text-[#CBD5E1] hover:bg-[#2E3846] cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTranspose(12)}
                  onMouseEnter={() => onHint('Monter d’une octave (+12 demi-tons)')}
                  className="h-6 px-1.5 rounded-xs text-[10px] font-mono-tabular font-bold text-[#CBD5E1] hover:bg-[#2E3846] cursor-pointer"
                >
                  +Oct
                </button>
              </div>

              {hasChordEvents && (
                <button
                  type="button"
                  onClick={handleExplodeChords}
                  onMouseEnter={() =>
                    onHint('Transformer les accords groupés en notes individuelles modifiables')
                  }
                  className="h-7 px-2 rounded bg-[#2B3748] hover:bg-[#37465C] border border-[#4EA8DE]/60 text-[#BAE6FD] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <UnfoldVertical className="w-3 h-3" />
                  <span>Éclater accords</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={handleHumanize}
            onMouseEnter={() =>
              onHint('Humaniser : ajoute des nuances naturelles de volume façon jeu réel')
            }
            className="h-7 px-2 rounded bg-[#262E3A] hover:bg-[#323C4B] border border-[#3C4859] text-[#E5C07B] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span className="hidden lg:inline">Humaniser</span>
          </button>

          {!isPercussive && (
            <div className="flex items-center bg-[#1A1F26] p-0.5 rounded border border-[#364150]">
              <button
                type="button"
                onClick={() => setRowHeight((h) => Math.max(16, h - 3))}
                title="Dézoomer verticalement"
                className="w-6 h-6 rounded-xs flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#2C3542] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRowHeight((h) => Math.min(32, h + 3))}
                title="Zoomer verticalement"
                className="w-6 h-6 rounded-xs flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#2C3542] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {selectedIds.length > 0 ? (
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="h-7 px-2 rounded bg-[#4A2026] hover:bg-[#5E2830] border border-[#DC2626]/70 text-[#FCA5A5] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Suppr ({selectedIds.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onClearTrack(activeInstrument)}
              onMouseEnter={() => onHint(`Vider toute la piste ${instCfg.shortName} dans ${activeSection}`)}
              className="h-7 px-2 rounded bg-[#262E3A] hover:bg-[#4A2026] border border-[#3C4859] text-[#94A3B8] hover:text-[#FCA5A5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span className="hidden sm:inline">Vider</span>
            </button>
          )}
        </div>
      </div>

      {/* Zone centrale : Clavier vertical + Grille Piano Roll (scrollable ensemble) */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-auto relative bg-[#161A20]"
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="min-w-[740px]">
          {/* En-tête collant : Règle temporelle 1.1 → 4.4 */}
          <div className="sticky top-0 z-20 flex bg-[#232932] border-b border-[#384352]">
            <div className="w-[104px] shrink-0 px-2 py-1 border-r border-[#384352] flex items-center justify-between text-[10px] font-bold text-[#CBD5E1]">
              <span className="truncate">{instCfg.shortName}</span>
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: instCfg.accentColor }}
              />
            </div>
            <div className="flex-1 grid grid-cols-16">
              {FL_STEPS.map((step) => {
                const isHead = isPlaying && currentStep === step;
                const isBeat = step % 4 === 0;
                const beatNum = Math.floor(step / 4) + 1;
                return (
                  <div
                    key={step}
                    className={`h-6 border-r flex items-center justify-center font-mono-tabular text-[10px] font-bold ${
                      isBeat ? 'border-[#3E4A5A]' : 'border-[#2B333E]'
                    } ${
                      isHead
                        ? 'bg-[#FF8A1E] text-[#171B20]'
                        : isBeat
                          ? 'bg-[#2B323D] text-[#E6EDF5]'
                          : 'text-[#77879C]'
                    }`}
                  >
                    {isBeat ? `${beatNum}` : `·${(step % 4) + 1}`}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Corps Clavier + Grille */}
          <div className="flex relative">
            {/* Clavier Piano vertical (ou liste de Pads) */}
            <div className="w-[104px] shrink-0 sticky left-0 z-10 border-r border-[#384352] bg-[#1D2229]">
              {isPercussive && padRows
                ? padRows.map((pad, idx) => (
                    <button
                      key={pad.id}
                      type="button"
                      onPointerDown={() => auditionRow(idx)}
                      style={{ height: `${effectiveRowHeight}px` }}
                      className={`w-full px-2 border-b border-[#2B333E] flex items-center justify-between text-left cursor-pointer transition-colors ${
                        activeKeyPreview === idx
                          ? 'bg-[#FF8A1E] text-[#171B20]'
                          : 'bg-[#272F39] hover:bg-[#323C4A] text-[#E6EDF5]'
                      }`}
                    >
                      <span className="text-[11px] font-bold truncate">{pad.label}</span>
                    </button>
                  ))
                : CHROMATIC_ROWS.map((row, idx) => {
                    const inScale = scalePitchClasses.has(row.pitchClass);
                    const isRoot = row.pitchClass === rootPitchClass;
                    const isPreview = activeKeyPreview === idx;
                    return (
                      <button
                        key={row.rowKey}
                        type="button"
                        onPointerDown={() => auditionRow(idx)}
                        onMouseEnter={() =>
                          onHint(
                            `Touche ${row.frenchName}${row.octave} (${row.note}) — Cliquer pour écouter`
                          )
                        }
                        style={{ height: `${effectiveRowHeight}px` }}
                        className={`w-full px-1.5 border-b flex items-center justify-between text-left cursor-pointer transition-colors ${
                          isPreview
                            ? 'bg-[#FF8A1E] text-[#171B20] border-[#FF8A1E]'
                            : row.isBlack
                              ? 'bg-[#1B2027] hover:bg-[#28303B] text-[#94A3B8] border-[#13171C]'
                              : 'bg-[#E5ECF4] hover:bg-[#FFFFFF] text-[#17212E] border-[#B6C3D1]'
                        }`}
                      >
                        <span className="flex items-center gap-1 min-w-0">
                          {showScaleGuide && isRoot && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#FF8A1E] shrink-0" />
                          )}
                          <span
                            className={`text-[10px] leading-none truncate ${
                              row.isC || isRoot ? 'font-extrabold' : 'font-semibold'
                            }`}
                          >
                            {noteNotation === 'en'
                              ? row.note
                              : `${row.frenchName}${row.isC ? row.octave : ''}`}
                          </span>
                        </span>
                        <span
                          className={`font-mono-tabular text-[9px] leading-none shrink-0 ${
                            isPreview
                              ? 'text-[#171B20]'
                              : row.isBlack
                                ? inScale && showScaleGuide
                                  ? 'text-[#7EE787]'
                                  : 'text-[#64748B]'
                                : row.isC
                                  ? 'text-[#0F172A] font-bold'
                                  : 'text-[#64748B]'
                          }`}
                        >
                          {noteNotation === 'en' ? row.frenchName : row.note}
                        </span>
                      </button>
                    );
                  })}
            </div>

            {/* Grille interactive + Notes superposées */}
            <div
              ref={gridContainerRef}
              className="flex-1 relative"
              style={{ height: `${totalRows * effectiveRowHeight}px` }}
            >
              {/* Fond de grille (lignes + cellules cliquables) */}
              {Array.from({ length: totalRows }, (_, rowIdx) => {
                const chrom = isPercussive ? null : CHROMATIC_ROWS[rowIdx];
                const isBlack = chrom?.isBlack ?? false;
                const inScale = chrom ? scalePitchClasses.has(chrom.pitchClass) : true;
                const isC = chrom?.isC ?? false;

                return (
                  <div
                    key={rowIdx}
                    style={{ height: `${effectiveRowHeight}px` }}
                    className={`grid grid-cols-16 border-b ${
                      isC ? 'border-[#3D4B5E]' : 'border-[#222832]'
                    } ${
                      isPercussive
                        ? rowIdx % 2 === 0
                          ? 'bg-[#1D222A]'
                          : 'bg-[#191E25]'
                        : showScaleGuide
                          ? inScale
                            ? 'bg-[#222933]'
                            : 'bg-[#15191F]'
                          : isBlack
                            ? 'bg-[#161A20]'
                            : 'bg-[#1E242D]'
                    }`}
                  >
                    {FL_STEPS.map((step) => {
                      const isBeatBoundary = step % 4 === 0;
                      return (
                        <div
                          key={step}
                          onMouseDown={(e) => handleGridCellClick(e, rowIdx, step)}
                          className={`h-full border-r transition-colors hover:bg-white/[0.06] ${
                            isBeatBoundary ? 'border-[#333E4D]' : 'border-[#232A34]'
                          } ${
                            tool === 'draw' || tool === 'stamp'
                              ? 'cursor-crosshair'
                              : tool === 'erase'
                                ? 'cursor-not-allowed'
                                : 'cursor-pointer'
                          }`}
                        />
                      );
                    })}
                  </div>
                );
              })}

              {/* Couche Notes Fantômes (autres instruments de la section) */}
              {ghostBlocks.map((g) => (
                <div
                  key={g.key}
                  className="absolute rounded-[3px] bg-[#94A3B8]/20 border border-[#CBD5E1]/25 pointer-events-none"
                  style={{
                    top: `${g.rowIndex * effectiveRowHeight + 2}px`,
                    height: `${Math.max(8, effectiveRowHeight - 4)}px`,
                    left: `${(g.step / 16) * 100}%`,
                    width: `${(Math.min(16 - g.step, g.span) / 16) * 100}%`,
                  }}
                />
              ))}

              {/* Couche Notes Actives (déplaçables, redimensionnables, découpables) */}
              {visualNotes.map((block) => {
                const isDraggingThis = dragPreview?.id === block.event.id;
                const displayStep = isDraggingThis ? dragPreview.step : block.step;
                const displayRow = isDraggingThis
                  ? Math.max(0, Math.min(totalRows - 1, block.rowIndex + dragPreview.rowDelta))
                  : block.rowIndex;
                const displaySpan = isDraggingThis ? dragPreview.span : block.span;
                const visibleSpan = Math.min(16 - displayStep, displaySpan);
                const isSelected = selectedIds.includes(block.event.id);
                const vel = block.event.velocity ?? 0.82;

                return (
                  <div
                    key={block.key}
                    onPointerDown={(e) => handleNotePointerDown(e, block, 'move')}
                    onClick={(e) => {
                      if (tool === 'slice') handleSliceNote(e, block);
                    }}
                    onMouseEnter={() =>
                      onHint(
                        `${block.event.fullLabel} · Temps ${displayStep + 1} · Durée ${displaySpan} pas · Force ${Math.round(vel * 100)}%`
                      )
                    }
                    style={{
                      top: `${displayRow * effectiveRowHeight + 1}px`,
                      height: `${Math.max(12, effectiveRowHeight - 2)}px`,
                      left: `calc(${(displayStep / 16) * 100}% + 1px)`,
                      width: `calc(${(visibleSpan / 16) * 100}% - 2px)`,
                      backgroundColor: noteBgColor,
                      color: noteTextColor,
                      borderColor: isSelected ? '#FF8A1E' : noteBorderColor,
                      opacity: 0.55 + vel * 0.45,
                    }}
                    className={`absolute z-10 rounded-[3px] border flex items-center justify-between overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${
                      isSelected ? 'ring-2 ring-[#FF8A1E] z-20' : ''
                    } ${
                      tool === 'slice'
                        ? 'cursor-col-resize'
                        : tool === 'erase'
                          ? 'cursor-not-allowed'
                          : 'cursor-grab active:cursor-grabbing'
                    }`}
                  >
                    <span className="px-1 text-[10px] font-extrabold leading-none truncate pointer-events-none">
                      {block.label}
                    </span>

                    {/* Poignée de redimensionnement droite (style FL Studio) */}
                    {!isPercussive && tool !== 'slice' && tool !== 'erase' && (
                      <div
                        onPointerDown={(e) => handleNotePointerDown(e, block, 'resize')}
                        title="Tirer pour allonger ou raccourcir la note"
                        className="w-2.5 h-full shrink-0 cursor-ew-resize hover:bg-black/25 flex items-center justify-center"
                      >
                        <span className="w-0.5 h-2.5 rounded-full bg-black/35" />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Tête de lecture orange FL Studio */}
              {isPlaying && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#FF8A1E] shadow-[0_0_8px_rgba(255,138,30,0.9)] pointer-events-none z-20"
                  style={{ left: `${(currentStep / 16) * 100}%` }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Voie de Vélocité (Force des notes) façon FL Studio en bas */}
      <div className="shrink-0 h-[76px] bg-[#1C2129] border-t border-[#384352] flex overflow-x-auto">
        <div className="min-w-[740px] flex-1 flex">
          <div className="w-[104px] shrink-0 px-2 py-1.5 border-r border-[#384352] bg-[#222831] flex flex-col justify-between">
            <span className="text-[10px] font-bold text-[#CBD5E1]">Vélocité</span>
            <span className="text-[9px] text-[#7E8FA5] leading-tight">
              Glisser pour doser la force
            </span>
          </div>
          <div className="flex-1 grid grid-cols-16 relative bg-[#161A20]">
            {FL_STEPS.map((step) => {
              const stepEvents = instEvents.filter((ev) => ev.step === step);
              const primary =
                stepEvents.find((ev) => selectedIds.includes(ev.id)) ?? stepEvents[0] ?? null;
              const vel = primary ? primary.velocity ?? 0.82 : 0;
              const isHead = isPlaying && currentStep === step;

              return (
                <div
                  key={step}
                  onPointerDown={(e) => {
                    if (!primary) return;
                    velocityDragRef.current = true;
                    updateVelocityForStep(step, e.clientY, e.currentTarget);
                  }}
                  onPointerMove={(e) => {
                    if (!velocityDragRef.current || !primary) return;
                    updateVelocityForStep(step, e.clientY, e.currentTarget);
                  }}
                  onMouseEnter={() =>
                    primary &&
                    onHint(
                      `Vélocité temps ${step + 1} : ${Math.round(vel * 100)}% — Glisser haut/bas pour nuancer`
                    )
                  }
                  className={`relative border-r flex items-end justify-center pb-1 ${
                    step % 4 === 0 ? 'border-[#333E4D]' : 'border-[#232A34]'
                  } ${primary ? 'cursor-ns-resize hover:bg-white/[0.04]' : ''} ${
                    isHead ? 'bg-[#FF8A1E]/10' : ''
                  }`}
                >
                  {primary && (
                    <div
                      className="flex flex-col items-center pointer-events-none"
                      style={{ height: `${Math.max(16, vel * 92)}%` }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-[#12161C] shrink-0"
                        style={{
                          backgroundColor: selectedIds.includes(primary.id)
                            ? '#FF8A1E'
                            : noteBgColor,
                        }}
                      />
                      <span
                        className="w-1 flex-1 rounded-b-xs"
                        style={{
                          backgroundColor: selectedIds.includes(primary.id)
                            ? '#FF8A1E'
                            : noteBgColor,
                          opacity: 0.85,
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
