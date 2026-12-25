import React, { useEffect, useState } from 'react';
import { RotateCcw, Sliders, Sparkles, Volume2, X } from 'lucide-react';
import { getContrastText, getInstrumentById } from '../data/musicTheory';
import { InstrumentId, KeyboardLayout, TrackFxSettings } from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';

export const DEFAULT_TRACK_FX: TrackFxSettings = {
  echo: 0,
  chorus: 0,
  drive: 0,
  tone: 100,
};

export interface TrackFxPreset {
  id: string;
  label: string;
  fx: TrackFxSettings;
}

export const TRACK_FX_PRESETS: TrackFxPreset[] = [
  { id: 'normal', label: 'Normal', fx: { echo: 0, chorus: 0, drive: 0, tone: 100 } },
  { id: 'spatial', label: 'Spatial', fx: { echo: 55, chorus: 50, drive: 0, tone: 88 } },
  { id: 'lofi', label: 'Doux Lo-Fi', fx: { echo: 25, chorus: 30, drive: 0, tone: 46 } },
  { id: 'rock', label: 'Rock / Punch', fx: { echo: 15, chorus: 15, drive: 55, tone: 90 } },
  { id: 'dub', label: 'Écho Dub', fx: { echo: 75, chorus: 20, drive: 18, tone: 68 } },
];

interface InstrumentFxModalProps {
  open: boolean;
  onClose: () => void;
  quickSlots: InstrumentId[];
  activeSlotIndex: number;
  onSelectSlot: (slotIndex: number) => void;
  activeInstrument: InstrumentId;
  keyboardLayout: KeyboardLayout;
  volume: number;
  onChangeVolume: (id: InstrumentId, volume: number) => void;
  fx: TrackFxSettings;
  onChangeFx: (id: InstrumentId, next: TrackFxSettings) => void;
  styloGlide: boolean;
  onToggleStyloGlide: () => void;
  styloVibrato: boolean;
  onToggleStyloVibrato: () => void;
}

type FxRowKey = 'volume' | 'echo' | 'chorus' | 'drive' | 'tone';

const FX_ROWS: Array<{
  key: FxRowKey;
  label: string;
  hint: string;
}> = [
  { key: 'volume', label: 'Volume de l’instrument', hint: 'Baisser ou monter uniquement cet instrument' },
  { key: 'echo', label: 'Écho rythmé', hint: 'Répète les notes en cadence avec le BPM' },
  { key: 'chorus', label: 'Chœur stéréo', hint: 'Rend le son plus large, doux et enveloppant' },
  { key: 'drive', label: 'Effet Rock / Saturé', hint: 'Ajoute du caractère, du grain et de la puissance' },
  { key: 'tone', label: 'Clarté / Douceur', hint: '100% = net et brillant · 40% = rond et feutré' },
];

export const InstrumentFxModal: React.FC<InstrumentFxModalProps> = ({
  open,
  onClose,
  quickSlots,
  activeSlotIndex,
  onSelectSlot,
  activeInstrument,
  keyboardLayout,
  volume,
  onChangeVolume,
  fx,
  onChangeFx,
  styloGlide,
  onToggleStyloGlide,
  styloVibrato,
  onToggleStyloVibrato,
}) => {
  const [selectedRow, setSelectedRow] = useState<number>(0);

  const inst = getInstrumentById(activeInstrument);
  const color = inst.accentColor;
  const contrast = getContrastText(color);
  const kSlash = getKeyLabel('Slash', keyboardLayout);

  useEffect(() => {
    if (!open) return;
    setSelectedRow(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;

      if (code === 'Escape' || code === 'Slash') {
        e.preventDefault();
        onClose();
        return;
      }

      if (code.startsWith('Digit')) {
        const num = Number(code.replace('Digit', ''));
        if (num >= 1 && num <= 6) {
          e.preventDefault();
          onSelectSlot(num - 1);
          return;
        }
      }

      if (code === 'ArrowDown') {
        e.preventDefault();
        setSelectedRow((prev) => (prev + 1) % FX_ROWS.length);
        return;
      }
      if (code === 'ArrowUp') {
        e.preventDefault();
        setSelectedRow((prev) => (prev - 1 + FX_ROWS.length) % FX_ROWS.length);
        return;
      }

      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
        const delta = code === 'ArrowRight' ? 5 : -5;
        const rowKey = FX_ROWS[selectedRow]?.key;
        if (!rowKey) return;
        if (rowKey === 'volume') {
          onChangeVolume(activeInstrument, Math.max(0, Math.min(100, volume + delta)));
        } else {
          onChangeFx(activeInstrument, {
            ...fx,
            [rowKey]: Math.max(0, Math.min(100, fx[rowKey] + delta)),
          });
        }
        return;
      }

      if (code === 'KeyR') {
        e.preventDefault();
        onChangeVolume(activeInstrument, 80);
        onChangeFx(activeInstrument, { ...DEFAULT_TRACK_FX });
        return;
      }

      if (activeInstrument === 'stylophone' && code === 'KeyO') {
        e.preventDefault();
        onToggleStyloGlide();
        return;
      }
      if (activeInstrument === 'stylophone' && code === 'KeyP') {
        e.preventDefault();
        onToggleStyloVibrato();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeInstrument,
    fx,
    onChangeFx,
    onChangeVolume,
    onClose,
    onSelectSlot,
    onToggleStyloGlide,
    onToggleStyloVibrato,
    open,
    selectedRow,
    volume,
  ]);

  if (!open) return null;

  const getRowValue = (key: FxRowKey): number => {
    if (key === 'volume') return volume;
    return fx[key];
  };

  const setRowValue = (key: FxRowKey, val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    if (key === 'volume') {
      onChangeVolume(activeInstrument, clamped);
    } else {
      onChangeFx(activeInstrument, { ...fx, [key]: clamped });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[94dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-3 [@media(max-height:540px)]:py-1.5 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: color, color: contrast }}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-base font-bold text-[#17212E] truncate">
                Volume &amp; Effets — {inst.name}
              </h2>
              <p className="text-[10px] sm:text-[11px] text-[#475569] truncate">
                Clavier : <strong className="text-[#17212E]">1–6</strong> changer d&apos;instrument ·{' '}
                <strong className="text-[#17212E]">↑↓</strong> choisir ·{' '}
                <strong className="text-[#17212E]">←→</strong> régler ·{' '}
                <strong className="text-[#17212E]">R</strong> normal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onChangeVolume(activeInstrument, 80);
                onChangeFx(activeInstrument, { ...DEFAULT_TRACK_FX });
              }}
              title="Tout remettre à zéro (touche R)"
              className="flex items-center gap-1 h-7 px-2 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Normal</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                R
              </kbd>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              title={`Fermer (Échap ou ${kSlash})`}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
            >
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                Échap
              </kbd>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sélecteur rapide des 6 instruments (touches 1 à 6) */}
        <div className="shrink-0 flex items-center gap-1 px-3 sm:px-4 py-1.5 border-b border-[#C2CFD9] bg-[#DCE4ED]/60 overflow-x-auto">
          {quickSlots.map((slotId, idx) => {
            const sCfg = getInstrumentById(slotId);
            const isSel = idx === activeSlotIndex;
            const sContrast = getContrastText(sCfg.accentColor);
            return (
              <button
                key={`${idx}-${slotId}`}
                type="button"
                onClick={() => onSelectSlot(idx)}
                style={
                  isSel
                    ? { backgroundColor: sCfg.accentColor, color: sContrast, borderColor: '#17212E' }
                    : { borderColor: `${sCfg.accentColor}75` }
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSel ? '' : 'bg-[#EFF3F7] text-[#17212E] hover:bg-[#DFE7EF]'
                }`}
              >
                <span className="font-mono-tabular text-[10px] font-bold opacity-85">{idx + 1}</span>
                <span>{sCfg.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Contenu défilable */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 bg-[#D8E0E8]/60">
          {/* Ambiances en 1 clic */}
          <div className="bg-[#EFF3F7] border border-[#BDCAD7] rounded-xl p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-bold text-[#334155] flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#0284C7]" />
                Ambiances en 1 clic pour {inst.shortName}
              </span>
              {activeInstrument === 'stylophone' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onToggleStyloGlide}
                    style={styloGlide ? { backgroundColor: color, color: contrast } : undefined}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      styloGlide ? '' : 'bg-[#E6ECF2] border border-[#BDCAD7] text-[#334155]'
                    }`}
                  >
                    Glissé {styloGlide ? 'Oui' : 'Non'} (O)
                  </button>
                  <button
                    type="button"
                    onClick={onToggleStyloVibrato}
                    style={styloVibrato ? { backgroundColor: color, color: contrast } : undefined}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      styloVibrato ? '' : 'bg-[#E6ECF2] border border-[#BDCAD7] text-[#334155]'
                    }`}
                  >
                    Vibrato {styloVibrato ? 'Oui' : 'Non'} (P)
                  </button>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {TRACK_FX_PRESETS.map((preset) => {
                const matches =
                  Math.abs(fx.echo - preset.fx.echo) <= 2 &&
                  Math.abs(fx.chorus - preset.fx.chorus) <= 2 &&
                  Math.abs(fx.drive - preset.fx.drive) <= 2 &&
                  Math.abs(fx.tone - preset.fx.tone) <= 2;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeFx(activeInstrument, { ...preset.fx })}
                    style={matches ? { backgroundColor: color, color: contrast } : undefined}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      matches
                        ? 'shadow-xs'
                        : 'bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[#17212E]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 curseurs individuels */}
          <div className="space-y-2">
            {FX_ROWS.map((row, idx) => {
              const val = getRowValue(row.key);
              const isSelected = idx === selectedRow;
              return (
                <div
                  key={row.key}
                  onClick={() => setSelectedRow(idx)}
                  className={`bg-[#EFF3F7] border rounded-xl px-3 py-2 flex flex-col gap-1 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#17212E] ring-2 ring-[#17212E]/25'
                      : 'border-[#BDCAD7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {row.key === 'volume' && (
                        <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color }} />
                      )}
                      <span className="text-xs font-bold text-[#17212E]">{row.label}</span>
                      <span className="text-[10px] text-[#556578] hidden sm:inline truncate">
                        — {row.hint}
                      </span>
                    </div>
                    <span
                      className="font-mono-tabular text-xs font-bold px-1.5 py-0.5 rounded shrink-0"
                      style={
                        (row.key === 'tone' && val < 95) || (row.key !== 'tone' && row.key !== 'volume' && val > 0)
                          ? { backgroundColor: color, color: contrast }
                          : { backgroundColor: '#D8E0E8', color: '#17212E' }
                      }
                    >
                      {val}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={val}
                    onChange={(e) => setRowValue(row.key, Number(e.target.value))}
                    aria-label={row.label}
                    className="hardware-fader w-full"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
