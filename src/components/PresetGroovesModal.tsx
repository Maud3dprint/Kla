import React, { useEffect, useState } from 'react';
import { Disc3, Play, X } from 'lucide-react';
import { getInstrumentById, PRESET_GROOVES } from '../data/musicTheory';
import { PresetGroove } from '../types/music';

interface PresetGroovesModalProps {
  open: boolean;
  onClose: () => void;
  onLoadPreset: (preset: PresetGroove) => void;
}

export const PresetGroovesModal: React.FC<PresetGroovesModalProps> = ({
  open,
  onClose,
  onLoadPreset,
}) => {
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    if (!open) return;
    setCursor(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;

      if (code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (code === 'ArrowDown' || code === 'ArrowRight') {
        e.preventDefault();
        setCursor((prev) => (prev + 1) % PRESET_GROOVES.length);
        return;
      }
      if (code === 'ArrowUp' || code === 'ArrowLeft') {
        e.preventDefault();
        setCursor((prev) => (prev - 1 + PRESET_GROOVES.length) % PRESET_GROOVES.length);
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        const chosen = PRESET_GROOVES[cursor];
        if (chosen) {
          onLoadPreset(chosen);
          onClose();
        }
        return;
      }

      const digitMatch = code.match(/^(?:Digit|Numpad)([1-9])$/);
      if (digitMatch) {
        const num = Number(digitMatch[1]);
        if (num >= 1 && num <= PRESET_GROOVES.length) {
          e.preventDefault();
          onLoadPreset(PRESET_GROOVES[num - 1]);
          onClose();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, cursor, onLoadPreset, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#17212E]/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Choisir un rythme prêt à jouer"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] bg-[#E6ECF2] border border-[#BDCAD7] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="shrink-0 px-4 py-3 bg-[#DDE5EE] border-b border-[#BDCAD7] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#17212E] text-white flex items-center justify-center shrink-0">
              <Disc3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#17212E] truncate">
                {PRESET_GROOVES.length} Rythmes prêts à jouer
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                Cliquez sur un rythme (ou touches 1 à {PRESET_GROOVES.length}) pour le lancer tout de suite
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les rythmes"
            className="w-8 h-8 rounded-lg bg-[#EFF3F7] hover:bg-[#CBD5E1] border border-[#BDCAD7] flex items-center justify-center text-[#334155] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grille des 8 rythmes */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {PRESET_GROOVES.map((preset, idx) => {
            const isFocused = idx === cursor;
            const instruments = Array.from(new Set(preset.events.map((ev) => ev.instrument))).slice(0, 3);

            return (
              <button
                key={preset.id}
                type="button"
                onMouseEnter={() => setCursor(idx)}
                onClick={() => {
                  onLoadPreset(preset);
                  onClose();
                }}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isFocused
                    ? 'bg-[#17212E] border-[#17212E] text-white shadow-md'
                    : 'bg-[#EFF3F7] hover:bg-[#E1EAF2] border-[#BDCAD7] text-[#17212E]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-mono-tabular text-xs font-bold w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        isFocused ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#17212E]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight truncate">{preset.name}</div>
                      <div
                        className={`text-[11px] font-medium truncate ${
                          isFocused ? 'text-white/75' : 'text-[#475569]'
                        }`}
                      >
                        {preset.style}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isFocused ? 'bg-[#10B981] text-white' : 'bg-[#D8E0E8] text-[#17212E]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-current/10">
                  <div className="flex items-center gap-1 flex-wrap min-w-0">
                    {instruments.map((instId) => {
                      const info = getInstrumentById(instId);
                      return (
                        <span
                          key={instId}
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            isFocused
                              ? 'bg-white/15 text-white/90'
                              : 'bg-[#DCE4ED] text-[#334155]'
                          }`}
                        >
                          {info.shortName}
                        </span>
                      );
                    })}
                  </div>
                  <span
                    className={`font-mono-tabular text-[11px] font-bold shrink-0 ${
                      isFocused ? 'text-white/90' : 'text-[#334155]'
                    }`}
                  >
                    {preset.bpm} BPM
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Pied de fenêtre */}
        <div className="shrink-0 px-4 py-2 bg-[#DDE5EE] border-t border-[#BDCAD7] flex items-center justify-between text-[11px] text-[#475569]">
          <span>Vous pouvez ensuite modifier ou ajouter vos propres notes par-dessus.</span>
          <span className="font-mono-tabular hidden sm:inline">1–{PRESET_GROOVES.length} · ↑↓ · Entrée · Échap</span>
        </div>
      </div>
    </div>
  );
};
