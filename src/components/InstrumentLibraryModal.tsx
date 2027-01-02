import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Music, X } from 'lucide-react';
import { SampleStatusMap } from '../audio/AudioEngine';
import { getContrastText, getInstrumentById, INSTRUMENT_CATEGORIES, INSTRUMENTS } from '../data/musicTheory';
import { InstrumentCategory, InstrumentId } from '../types/music';

interface InstrumentLibraryModalProps {
  open: boolean;
  onClose: () => void;
  targetSlotIndex: number;
  onChangeTargetSlot: (slotIndex: number) => void;
  quickSlots: InstrumentId[];
  activeInstrument: InstrumentId;
  sampleStatus: SampleStatusMap;
  trackEventCounts?: Partial<Record<InstrumentId, number>>;
  onPickInstrument: (instrumentId: InstrumentId, slotIndex: number, replaceTrackNotes?: boolean) => void;
}

const ALL_CATEGORY_TABS: Array<InstrumentCategory | 'tous'> = [
  'tous',
  ...INSTRUMENT_CATEGORIES.map((c) => c.id),
];

export const InstrumentLibraryModal: React.FC<InstrumentLibraryModalProps> = ({
  open,
  onClose,
  targetSlotIndex,
  onChangeTargetSlot,
  quickSlots,
  activeInstrument,
  sampleStatus,
  trackEventCounts,
  onPickInstrument,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<InstrumentCategory | 'tous'>('tous');
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [replaceTrackNotes, setReplaceTrackNotes] = useState<boolean>(true);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  const slotInstrumentId = quickSlots[targetSlotIndex] ?? activeInstrument;
  const slotInstrumentCfg = getInstrumentById(slotInstrumentId);
  const slotNoteCount = trackEventCounts?.[slotInstrumentId] ?? 0;
  const canReplaceSlotNotes = slotNoteCount > 0 && slotInstrumentCfg.kind === 'melodic';

  const visibleInstruments = useMemo(
    () =>
      selectedCategory === 'tous'
        ? INSTRUMENTS
        : INSTRUMENTS.filter((i) => i.category === selectedCategory),
    [selectedCategory]
  );

  useEffect(() => {
    if (!open) return;
    setReplaceTrackNotes(true);
  }, [open, targetSlotIndex]);

  useEffect(() => {
    if (!open) return;
    const activeIdx = visibleInstruments.findIndex((i) => i.id === activeInstrument);
    setFocusedIndex(activeIdx >= 0 ? activeIdx : 0);
  }, [open, selectedCategory, visibleInstruments, activeInstrument]);

  useEffect(() => {
    if (!open) return;
    const el = gridContainerRef.current?.querySelector(
      `[data-inst-idx="${focusedIndex}"]`
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open, focusedIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;

      if (code === 'Escape' || code === 'Digit7') {
        e.preventDefault();
        onClose();
        return;
      }

      // Touches 1 à 6 (rangée du haut ou pavé numérique) : choisir sur quelle touche rapide placer l'instrument
      const slotMatch = code.match(/^(?:Digit|Numpad)([1-6])$/);
      if (slotMatch) {
        const num = Number(slotMatch[1]);
        e.preventDefault();
        onChangeTargetSlot(num - 1);
        return;
      }

      // Tab : changer de famille d'instruments
      if (code === 'Tab') {
        e.preventDefault();
        const curIdx = ALL_CATEGORY_TABS.indexOf(selectedCategory);
        const delta = e.shiftKey ? -1 : 1;
        const nextCat =
          ALL_CATEGORY_TABS[(curIdx + delta + ALL_CATEGORY_TABS.length) % ALL_CATEGORY_TABS.length];
        setSelectedCategory(nextCat);
        setFocusedIndex(0);
        return;
      }

      const len = visibleInstruments.length;
      if (len === 0) return;

      if (code === 'ArrowRight') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % len);
        return;
      }
      if (code === 'ArrowLeft') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev - 1 + len) % len);
        return;
      }
      if (code === 'ArrowDown') {
        e.preventDefault();
        setFocusedIndex((prev) => Math.min(len - 1, prev + 4));
        return;
      }
      if (code === 'ArrowUp') {
        e.preventDefault();
        setFocusedIndex((prev) => Math.max(0, prev - 4));
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        const chosen = visibleInstruments[focusedIndex];
        if (chosen) {
          onPickInstrument(chosen.id, targetSlotIndex, replaceTrackNotes);
          onClose();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    focusedIndex,
    onChangeTargetSlot,
    onClose,
    onPickInstrument,
    open,
    replaceTrackNotes,
    selectedCategory,
    targetSlotIndex,
    visibleInstruments,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-3 [@media(max-height:540px)]:py-1.5 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2 min-w-0">
            <Music className="w-4 h-4 sm:w-5 sm:h-5 text-[#0284C7] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xs sm:text-base font-bold truncate text-[#17212E]">
                Bibliothèque d&apos;instruments ({INSTRUMENTS.length} vrais sons) — Touche{' '}
                <span className="text-[#0284C7]">{targetSlotIndex + 1}</span>
              </h2>
              <p className="text-[10px] sm:text-[11px] text-[#475569] truncate">
                Clavier : <strong className="text-[#17212E]">←→↑↓</strong> choisir ·{' '}
                <strong className="text-[#17212E]">Tab</strong> famille ·{' '}
                <strong className="text-[#17212E]">1–6</strong> touche ·{' '}
                <strong className="text-[#17212E]">Entrée</strong> valider
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            title="Fermer (Échap ou 7)"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer shrink-0"
          >
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
              Échap
            </kbd>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Onglets par famille (touche Tab) */}
        <div className="shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 [@media(max-height:540px)]:py-1 border-b border-[#C2CFD9] overflow-x-auto bg-[#DCE4ED]/60">
          <button
            type="button"
            onClick={() => setSelectedCategory('tous')}
            className={`px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'tous'
                ? 'bg-[#17212E] text-white'
                : 'bg-[#EFF3F7] text-[#334155] hover:bg-[#DFE7EF] border border-[#BDCAD7]'
            }`}
          >
            Tous ({INSTRUMENTS.length})
          </button>
          {INSTRUMENT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#17212E] text-white'
                  : 'bg-[#EFF3F7] text-[#334155] hover:bg-[#DFE7EF] border border-[#BDCAD7]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {canReplaceSlotNotes && (
          <label className="shrink-0 px-3 sm:px-4 py-1.5 bg-[#E0F2FE] border-b border-[#7DD3FC]/70 flex items-center gap-2 text-[11px] font-semibold text-[#0C4A6E] cursor-pointer">
            <input
              type="checkbox"
              checked={replaceTrackNotes}
              onChange={(e) => setReplaceTrackNotes(e.target.checked)}
              className="w-3.5 h-3.5 accent-[#0284C7] cursor-pointer"
            />
            <span>
              Changer aussi le son des <strong>{slotNoteCount} notes</strong> déjà posées sur{' '}
              <strong>{slotInstrumentCfg.name}</strong>
            </span>
          </label>
        )}

        {/* Conteneur défilable séparé de la grille CSS pour ne jamais écraser ni couper les cartes */}
        <div
          ref={gridContainerRef}
          className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 bg-[#D8E0E8]/60"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {visibleInstruments.map((inst, idx) => {
              const color = inst.accentColor;
              const contrast = getContrastText(color);
              const isActive = activeInstrument === inst.id;
              const isFocused = idx === focusedIndex;
              const assignedSlotIdx = quickSlots.indexOf(inst.id);
              const isLoading = sampleStatus[inst.id] === 'loading';

              return (
                <button
                  key={inst.id}
                  data-inst-idx={idx}
                  type="button"
                  onMouseEnter={() => setFocusedIndex(idx)}
                  onClick={() => {
                    onPickInstrument(inst.id, targetSlotIndex, replaceTrackNotes);
                    onClose();
                  }}
                  style={{
                    borderColor: isActive ? color : `${color}70`,
                    backgroundColor: isActive ? `${color}24` : '#EFF3F7',
                    boxShadow: isActive ? `0 0 0 1px ${color} inset` : undefined,
                  }}
                  className={`relative rounded-xl border px-2.5 pb-2.5 pt-3 text-left flex flex-col justify-start gap-1 transition-all cursor-pointer hover:brightness-[0.97] shadow-xs ${
                    isFocused ? 'ring-2 ring-[#17212E] ring-offset-1 ring-offset-[#D8E0E8]' : ''
                  }`}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-[4px] rounded-t-xl"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />

                  <div className="flex items-start justify-between gap-1.5 w-full">
                    <span className="text-xs sm:text-[13px] font-bold leading-snug text-[#17212E] break-words">
                      {inst.name}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      {isLoading && (
                        <Loader2
                          className="w-3 h-3 animate-spin"
                          style={{ color: contrast === '#17212E' ? '#17212E' : color }}
                        />
                      )}
                      {assignedSlotIdx !== -1 && (
                        <span
                          style={{
                            backgroundColor: color,
                            color: contrast,
                          }}
                          className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded leading-none"
                        >
                          {assignedSlotIdx + 1}
                        </span>
                      )}
                      {isActive && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: contrast === '#17212E' ? '#17212E' : color }}
                        />
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-[#475569] leading-snug">
                    {inst.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
