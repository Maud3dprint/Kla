import React, { useState } from 'react';
import { Check, Loader2, Music, X } from 'lucide-react';
import { SampleStatusMap } from '../audio/AudioEngine';
import { getContrastText, INSTRUMENT_CATEGORIES, INSTRUMENTS } from '../data/musicTheory';
import { InstrumentCategory, InstrumentId } from '../types/music';

interface InstrumentLibraryModalProps {
  open: boolean;
  onClose: () => void;
  targetSlotIndex: number;
  quickSlots: InstrumentId[];
  activeInstrument: InstrumentId;
  sampleStatus: SampleStatusMap;
  onPickInstrument: (instrumentId: InstrumentId, slotIndex: number) => void;
}

export const InstrumentLibraryModal: React.FC<InstrumentLibraryModalProps> = ({
  open,
  onClose,
  targetSlotIndex,
  quickSlots,
  activeInstrument,
  sampleStatus,
  onPickInstrument,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<InstrumentCategory | 'tous'>('tous');

  if (!open) return null;

  const visibleInstruments =
    selectedCategory === 'tous'
      ? INSTRUMENTS
      : INSTRUMENTS.filter((i) => i.category === selectedCategory);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Music className="w-5 h-5 text-[#0284C7] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate text-[#17212E]">
                Bibliothèque d&apos;instruments ({INSTRUMENTS.length} vrais sons)
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                {INSTRUMENTS.length} couleurs uniques sans aucun doublon · Placer sur la touche{' '}
                <strong className="text-[#17212E]">{targetSlotIndex + 1}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Onglets par famille */}
        <div className="shrink-0 flex items-center gap-1.5 px-4 py-2.5 border-b border-[#C2CFD9] overflow-x-auto bg-[#DCE4ED]/60">
          <button
            type="button"
            onClick={() => setSelectedCategory('tous')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#17212E] text-white'
                  : 'bg-[#EFF3F7] text-[#334155] hover:bg-[#DFE7EF] border border-[#BDCAD7]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Grille colorée : 1 couleur unique par instrument */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 bg-[#D8E0E8]/60">
          {visibleInstruments.map((inst) => {
            const color = inst.accentColor;
            const contrast = getContrastText(color);
            const isActive = activeInstrument === inst.id;
            const assignedSlotIdx = quickSlots.indexOf(inst.id);
            const isLoading = sampleStatus[inst.id] === 'loading';

            return (
              <button
                key={inst.id}
                type="button"
                onClick={() => {
                  onPickInstrument(inst.id, targetSlotIndex);
                  onClose();
                }}
                style={{
                  borderColor: isActive ? color : `${color}70`,
                  backgroundColor: isActive ? `${color}24` : '#EFF3F7',
                  boxShadow: isActive ? `0 0 0 1px ${color} inset` : undefined,
                }}
                className="relative rounded-xl border p-2.5 pt-3.5 text-left flex flex-col justify-between gap-1.5 transition-all cursor-pointer overflow-hidden hover:brightness-[0.97] shadow-xs"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-[4px]"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />

                <div className="flex items-start justify-between gap-1.5 w-full">
                  <span className="text-xs sm:text-[13px] font-bold leading-snug text-[#17212E]">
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
                        className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded"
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

                <p className="text-[11px] text-[#475569] leading-snug line-clamp-2">
                  {inst.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
