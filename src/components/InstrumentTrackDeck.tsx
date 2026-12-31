import React from 'react';
import {
  ArrowLeftRight,
  Loader2,
  Minus,
  Music2,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SampleStatusMap } from '../audio/AudioEngine';
import { getContrastText, getInstrumentById, INSTRUMENTS } from '../data/musicTheory';
import { InstrumentId, KeyboardLayout, TrackFxSettings } from '../types/music';

interface InstrumentTrackDeckProps {
  quickSlots: InstrumentId[];
  activeSlotIndex: number;
  activeInstrument: InstrumentId;
  keyboardLayout: KeyboardLayout;
  onSelectSlot: (slotIndex: number) => void;
  onOpenLibraryForSlot: (slotIndex: number) => void;
  sampleStatus: SampleStatusMap;
  trackEventCounts: Partial<Record<InstrumentId, number>>;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  onToggleMute: (id: InstrumentId) => void;
  onClearTrack: (id: InstrumentId) => void;
  activeVolume: number;
  onChangeActiveVolume: (volume: number) => void;
  activeTrackFx: TrackFxSettings;
  onChangeActiveTrackFx: (next: TrackFxSettings) => void;
  onOpenInstrumentFx: () => void;
  styloGlide: boolean;
  onToggleStyloGlide: () => void;
  styloVibrato: boolean;
  onToggleStyloVibrato: () => void;
}

export const InstrumentTrackDeck: React.FC<InstrumentTrackDeckProps> = ({
  quickSlots,
  activeSlotIndex,
  activeInstrument,
  keyboardLayout,
  onSelectSlot,
  onOpenLibraryForSlot,
  sampleStatus,
  trackEventCounts,
  mutedTracks,
  onToggleMute,
  onClearTrack,
  activeVolume,
  onChangeActiveVolume,
  activeTrackFx,
  onChangeActiveTrackFx,
  onOpenInstrumentFx,
  styloGlide,
  onToggleStyloGlide,
  styloVibrato,
  onToggleStyloVibrato,
}) => {
  const activeCfg = getInstrumentById(activeInstrument);
  const activeColor = activeCfg.accentColor;
  const activeContrast = getContrastText(activeColor);
  const kMute = 'M';
  const kFx = 'N';

  const echoOn = activeTrackFx.echo > 0;
  const chorusOn = activeTrackFx.chorus > 0;
  const driveOn = activeTrackFx.drive > 0;
  const softOn = activeTrackFx.tone < 75;
  const activeFxCount =
    (echoOn ? 1 : 0) + (chorusOn ? 1 : 0) + (driveOn ? 1 : 0) + (softOn ? 1 : 0);

  return (
    <section
      data-tour-id="instruments-deck"
      aria-label="Choix de l'instrument"
      className="shrink-0 flex flex-col gap-1 [@media(max-height:540px)]:gap-0.5"
    >
      <div className="flex items-center justify-between gap-1.5 px-0.5 flex-nowrap min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <span className="text-[11px] [@media(max-height:540px)]:text-[10px] font-bold text-[#334155] whitespace-nowrap">
            1. <span className="landscape-hide">Instruments</span>
            <span className="hidden [@media(max-height:540px)]:inline">Instr.</span>
          </span>
          <button
            type="button"
            onClick={() => onOpenLibraryForSlot(activeSlotIndex)}
            title={`Ouvrir la bibliothèque des ${INSTRUMENTS.length} vrais instruments (touche 7)`}
            style={{ borderColor: activeColor }}
            className="flex items-center gap-1 px-2 [@media(max-height:540px)]:px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border text-[11px] [@media(max-height:540px)]:text-[10px] font-semibold text-[#17212E] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Music2
              className="w-3 h-3"
              style={{
                color: activeContrast === '#17212E' ? '#B45309' : activeColor,
              }}
            />
            <span>{INSTRUMENTS.length} sons</span>
            <kbd className="mobile-hide-kbd font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
              7
            </kbd>
          </button>
        </div>

        {/* Barre directe de Volume & Effets pour l'instrument sélectionné */}
        <div data-tour-id="instrument-fx-bar" className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
          {/* Volume direct de l'instrument cliqué (Shift + ↓ / ↑) */}
          <div
            className="flex items-center gap-1 bg-[#EFF3F7] border rounded-md px-1.5 py-0.5 [@media(max-height:540px)]:py-0 shrink-0"
            style={{ borderColor: `${activeColor}90` }}
            title={`Volume de ${activeCfg.name} (clavier : Shift + ↓ / ↑)`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeColor }}
              aria-hidden="true"
            />
            <span className="text-[10px] font-bold text-[#17212E] hidden sm:inline landscape-hide">
              {activeCfg.shortName}
            </span>
            <button
              type="button"
              onClick={() => onChangeActiveVolume(Math.max(0, activeVolume - 10))}
              aria-label={`Baisser le volume de ${activeCfg.name}`}
              title="Baisser le son (Shift + ↓)"
              className="w-4 h-4 rounded bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] flex items-center justify-center text-[#17212E] cursor-pointer shrink-0"
            >
              <Minus className="w-2.5 h-2.5" />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={activeVolume}
              onChange={(e) => onChangeActiveVolume(Number(e.target.value))}
              aria-label={`Volume ${activeCfg.name}`}
              className="hardware-fader w-14 sm:w-20 [@media(max-height:540px)]:w-14"
            />
            <button
              type="button"
              onClick={() => onChangeActiveVolume(Math.min(100, activeVolume + 10))}
              aria-label={`Monter le volume de ${activeCfg.name}`}
              title="Monter le son (Shift + ↑)"
              className="w-4 h-4 rounded bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] flex items-center justify-center text-[#17212E] cursor-pointer shrink-0"
            >
              <Plus className="w-2.5 h-2.5" />
            </button>
            <span className="font-mono-tabular text-[10px] font-bold text-[#17212E] w-7 text-right shrink-0">
              {activeVolume}%
            </span>
          </div>

          {/* 4 boutons d'effets rapides en 1 clic pour cet instrument */}
          <button
            type="button"
            onClick={() =>
              onChangeActiveTrackFx({ ...activeTrackFx, echo: echoOn ? 0 : 48 })
            }
            title={`Activer/couper l'Écho sur ${activeCfg.name}`}
            style={echoOn ? { backgroundColor: activeColor, color: activeContrast } : undefined}
            className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              echoOn
                ? ''
                : 'bg-[#EFF3F7] text-[#334155] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
            }`}
          >
            Écho
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeActiveTrackFx({ ...activeTrackFx, chorus: chorusOn ? 0 : 55 })
            }
            title={`Activer/couper le Chœur stéréo sur ${activeCfg.name}`}
            style={chorusOn ? { backgroundColor: activeColor, color: activeContrast } : undefined}
            className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chorusOn
                ? ''
                : 'bg-[#EFF3F7] text-[#334155] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
            }`}
          >
            Chœur
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeActiveTrackFx({ ...activeTrackFx, drive: driveOn ? 0 : 45 })
            }
            title={`Activer/couper l'effet Rock / Saturé sur ${activeCfg.name}`}
            style={driveOn ? { backgroundColor: activeColor, color: activeContrast } : undefined}
            className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              driveOn
                ? ''
                : 'bg-[#EFF3F7] text-[#334155] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
            }`}
          >
            Rock
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeActiveTrackFx({ ...activeTrackFx, tone: softOn ? 100 : 48 })
            }
            title={`Adoucir le son de ${activeCfg.name} (effet feutré)`}
            style={softOn ? { backgroundColor: activeColor, color: activeContrast } : undefined}
            className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              softOn
                ? ''
                : 'bg-[#EFF3F7] text-[#334155] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
            }`}
          >
            Doux
          </button>

          {activeInstrument === 'stylophone' && (
            <>
              <button
                type="button"
                onClick={onToggleStyloGlide}
                title="Faire glisser les notes entre elles (Shift + U)"
                style={
                  styloGlide
                    ? { backgroundColor: activeColor, color: activeContrast }
                    : undefined
                }
                className={`hidden md:flex items-center gap-0.5 px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  styloGlide
                    ? ''
                    : 'bg-[#EFF3F7] text-[#475569] border border-[#BDCAD7] hover:text-[#17212E]'
                }`}
              >
                <span>Glissé</span>
                <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-black/15">
                  ⇧U
                </kbd>
              </button>
              <button
                type="button"
                onClick={onToggleStyloVibrato}
                title="Activer le vibrato rétro du Stylophone (Shift + I)"
                style={
                  styloVibrato
                    ? { backgroundColor: activeColor, color: activeContrast }
                    : undefined
                }
                className={`hidden md:flex items-center gap-0.5 px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  styloVibrato
                    ? ''
                    : 'bg-[#EFF3F7] text-[#475569] border border-[#BDCAD7] hover:text-[#17212E]'
                }`}
              >
                <span>Vibr.</span>
                <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-black/15">
                  ⇧I
                </kbd>
              </button>
            </>
          )}

          {/* Bouton ouvrant le studio complet d'effets de l'instrument (touche N) */}
          <button
            type="button"
            onClick={onOpenInstrumentFx}
            title={`Réglages fins du volume et des effets pour ${activeCfg.name} (touche ${kFx})`}
            style={
              activeFxCount > 0
                ? { borderColor: activeColor }
                : undefined
            }
            className="flex items-center gap-0.5 px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded-md bg-[#17212E] hover:bg-[#273447] text-white border border-[#17212E] text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-2.5 h-2.5" />
            <span>FX</span>
            {activeFxCount > 0 && (
              <span
                className="font-mono-tabular text-[8px] font-bold px-1 rounded-full"
                style={{ backgroundColor: activeColor, color: activeContrast }}
              >
                {activeFxCount}
              </span>
            )}
            <kbd className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-1 rounded bg-white/20 text-white">
              {kFx}
            </kbd>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-6 [@media(max-height:540px)]:grid-cols-6 gap-1.5 [@media(max-height:540px)]:gap-1">
        {quickSlots.map((instId, slotIndex) => {
          const inst = getInstrumentById(instId);
          const color = inst.accentColor;
          const badgeContrast = getContrastText(color);
          const isActive = activeSlotIndex === slotIndex;
          const isMuted = !!mutedTracks[inst.id];
          const count = trackEventCounts[inst.id] || 0;
          const isLoading = sampleStatus[inst.id] === 'loading';

          return (
            <div
              key={`${slotIndex}-${inst.id}`}
              onClick={() => onSelectSlot(slotIndex)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSlot(slotIndex);
                }
              }}
              style={{
                borderColor: isActive ? color : `${color}66`,
                backgroundColor: isActive ? `${color}22` : '#EFF3F7',
                boxShadow: isActive ? `0 0 0 1px ${color} inset` : undefined,
              }}
              className={`relative rounded-xl [@media(max-height:540px)]:rounded-lg px-2 py-1.5 [@media(max-height:740px)]:py-1 [@media(max-height:540px)]:py-0.5 [@media(max-height:540px)]:px-1.5 border transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[46px] [@media(max-height:740px)]:min-h-[40px] [@media(max-height:540px)]:min-h-0 [@media(max-height:540px)]:h-7 overflow-hidden hover:brightness-[0.98] ${
                isMuted ? 'opacity-55' : ''
              }`}
            >
              {/* Barre supérieure colorée unique par instrument */}
              <div
                className="absolute top-0 left-0 right-0 h-[4px] [@media(max-height:540px)]:h-[3px]"
                style={{ backgroundColor: color, opacity: isActive ? 1 : 0.85 }}
                aria-hidden="true"
              />

              <div className="flex items-center justify-between gap-1 min-w-0 pt-1 [@media(max-height:540px)]:pt-0.5 [@media(max-height:540px)]:my-auto">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    style={
                      isActive
                        ? { backgroundColor: color, color: badgeContrast }
                        : {
                            backgroundColor: `${color}24`,
                            color: badgeContrast === '#17212E' ? '#17212E' : color,
                            borderColor: `${color}66`,
                          }
                    }
                    className={`font-mono-tabular text-[11px] font-bold w-5 h-5 [@media(max-height:540px)]:w-4 [@media(max-height:540px)]:h-4 [@media(max-height:540px)]:text-[10px] rounded-md flex items-center justify-center shrink-0 ${
                      isActive ? '' : 'border'
                    }`}
                  >
                    {slotIndex + 1}
                  </span>
                  <span
                    className={`text-xs sm:text-[13px] [@media(max-height:540px)]:text-[11px] truncate text-[#17212E] ${
                      isActive ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {inst.shortName}
                  </span>
                  {count > 0 && (
                    <span
                      style={{ backgroundColor: color, color: badgeContrast }}
                      className="hidden [@media(max-height:540px)]:inline-flex font-mono-tabular text-[8px] font-bold px-1 rounded-full shrink-0"
                    >
                      {count}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {isLoading && (
                    <Loader2
                      className="w-3 h-3 animate-spin shrink-0"
                      style={{ color: badgeContrast === '#17212E' ? '#17212E' : color }}
                      aria-label="Chargement du vrai son"
                    />
                  )}
                  {count > 0 && (
                    <button
                      type="button"
                      onClick={() => onToggleMute(inst.id)}
                      title={
                        isMuted
                          ? `Remettre le son (${inst.name} · touche ${kMute})`
                          : `Couper le son (${inst.name} · touche ${kMute})`
                      }
                      aria-label={isMuted ? `Remettre ${inst.name}` : `Couper ${inst.name}`}
                      className={`hidden [@media(max-height:540px)]:flex w-4 h-4 rounded items-center justify-center transition-colors cursor-pointer ${
                        isMuted
                          ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/50'
                          : 'bg-[#E6ECF2] text-[#475569] border border-[#BDCAD7]'
                      }`}
                    >
                      {isMuted ? <VolumeX className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenLibraryForSlot(slotIndex)}
                    title={`Remplacer l'instrument de la touche ${slotIndex + 1} (touche 7)`}
                    aria-label={`Changer l'instrument de la touche ${slotIndex + 1}`}
                    className="w-5 h-5 [@media(max-height:540px)]:w-4 [@media(max-height:540px)]:h-4 rounded-md flex items-center justify-center bg-[#E6ECF2] text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] border border-[#BDCAD7] transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1 mt-0.5 landscape-hide">
                <span
                  className={`text-[10px] truncate ${
                    isActive ? 'font-semibold text-[#17212E]' : 'font-medium text-[#556578]'
                  }`}
                >
                  {isLoading
                    ? 'Chargement…'
                    : count > 0
                      ? isMuted
                        ? 'Coupé'
                        : `${count} ${count > 1 ? 'sons' : 'son'} en boucle`
                      : 'Prêt'}
                </span>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {count > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleMute(inst.id)}
                        title={
                          isMuted
                            ? `Remettre le son (${inst.name} · touche ${kMute})`
                            : `Couper le son (${inst.name} · touche ${kMute})`
                        }
                        aria-label={isMuted ? `Remettre ${inst.name}` : `Couper ${inst.name}`}
                        className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                          isMuted
                            ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/50'
                            : 'bg-[#E6ECF2] text-[#475569] hover:text-[#17212E] border border-[#BDCAD7]'
                        }`}
                      >
                        {isMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onClearTrack(inst.id)}
                        title={`Effacer la piste ${inst.name} (touche Retour ⌫)`}
                        aria-label={`Effacer la piste ${inst.name}`}
                        className="w-5 h-5 rounded flex items-center justify-center bg-[#E6ECF2] text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEE2E2] hover:border-[#EF4444]/50 border border-[#BDCAD7] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
