import React from 'react';
import { RotateCcw, Sliders, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { getContrastText, getInstrumentById } from '../data/musicTheory';
import { InstrumentId } from '../types/music';

interface MixerModalProps {
  open: boolean;
  onClose: () => void;
  quickSlots: InstrumentId[];
  trackEventCounts: Partial<Record<InstrumentId, number>>;
  trackVolumes: Partial<Record<InstrumentId, number>>;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  onChangeVolume: (id: InstrumentId, volume: number) => void;
  onToggleMute: (id: InstrumentId) => void;
  onClearTrack: (id: InstrumentId) => void;
  onResetVolumes: () => void;
}

export const MixerModal: React.FC<MixerModalProps> = ({
  open,
  onClose,
  quickSlots,
  trackEventCounts,
  trackVolumes,
  mutedTracks,
  onChangeVolume,
  onToggleMute,
  onClearTrack,
  onResetVolumes,
}) => {
  if (!open) return null;

  // Show all 6 quick slots plus any other instruments that currently have recorded events
  const visibleIds: InstrumentId[] = Array.from(
    new Set([
      ...quickSlots,
      ...(Object.keys(trackEventCounts) as InstrumentId[]).filter(
        (id) => (trackEventCounts[id] ?? 0) > 0
      ),
    ])
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sliders className="w-5 h-5 text-[#0284C7] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Mixeur · Volume par instrument
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                Équilibrez le volume de chaque instrument indépendamment
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onResetVolumes}
              className="flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Tout à 80%</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 bg-[#D8E0E8]/60">
          {visibleIds.map((instId) => {
            const inst = getInstrumentById(instId);
            const color = inst.accentColor;
            const contrast = getContrastText(color);
            const vol = trackVolumes[instId] ?? 80;
            const isMuted = !!mutedTracks[instId];
            const count = trackEventCounts[instId] ?? 0;

            return (
              <div
                key={instId}
                className={`rounded-xl bg-[#EFF3F7] border p-2.5 flex items-center gap-3 transition-opacity ${
                  isMuted ? 'opacity-60' : ''
                }`}
                style={{ borderColor: `${color}75` }}
              >
                <div
                  className="w-2.5 h-9 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />

                <div className="w-28 sm:w-36 shrink-0 min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#17212E] truncate">
                    {inst.name}
                  </div>
                  <div className="text-[10px] font-medium text-[#475569] truncate">
                    {count > 0
                      ? `${count} ${count > 1 ? 'sons' : 'son'} en boucle`
                      : 'Instrument prêt'}
                  </div>
                </div>

                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={vol}
                    onChange={(e) => onChangeVolume(instId, Number(e.target.value))}
                    aria-label={`Volume ${inst.name}`}
                    className="hardware-fader flex-1"
                  />
                  <span
                    className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded w-11 text-center shrink-0"
                    style={{ backgroundColor: color, color: contrast }}
                  >
                    {vol}%
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleMute(instId)}
                    title={isMuted ? `Remettre ${inst.name}` : `Couper ${inst.name}`}
                    className={`h-8 px-2 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      isMuted
                        ? 'bg-[#FEE2E2] border-[#EF4444]/60 text-[#B91C1C]'
                        : 'bg-[#E6ECF2] border-[#BDCAD7] text-[#334155] hover:text-[#17212E]'
                    }`}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{isMuted ? 'Coupé' : 'Actif'}</span>
                  </button>

                  {count > 0 && (
                    <button
                      type="button"
                      onClick={() => onClearTrack(instId)}
                      title={`Effacer la piste ${inst.name}`}
                      className="h-8 w-8 rounded-md bg-[#E6ECF2] border border-[#BDCAD7] text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEE2E2] hover:border-[#EF4444]/50 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
