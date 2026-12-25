import React from 'react';
import { ArrowLeftRight, Loader2, Music2, Trash2, Volume2, VolumeX } from 'lucide-react';
import { SampleStatusMap } from '../audio/AudioEngine';
import { getContrastText, getInstrumentById, INSTRUMENTS } from '../data/musicTheory';
import { InstrumentId, KeyboardLayout } from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';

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
  styloGlide,
  onToggleStyloGlide,
  styloVibrato,
  onToggleStyloVibrato,
}) => {
  const activeCfg = getInstrumentById(activeInstrument);
  const activeContrast = getContrastText(activeCfg.accentColor);
  const kMute = getKeyLabel('KeyN', keyboardLayout);
  const kBracketL = getKeyLabel('BracketLeft', keyboardLayout);
  const kBracketR = getKeyLabel('BracketRight', keyboardLayout);

  return (
    <section aria-label="Choix de l'instrument" className="shrink-0 flex flex-col gap-1 [@media(max-height:540px)]:gap-0.5">
      <div className="flex items-center justify-between gap-2 px-0.5 flex-nowrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] [@media(max-height:540px)]:text-[10px] font-bold text-[#334155] whitespace-nowrap">
            1. Instruments <span className="landscape-hide">rapides (touches 1 à 6)</span>
          </span>
          <button
            type="button"
            onClick={() => onOpenLibraryForSlot(activeSlotIndex)}
            title="Ouvrir la bibliothèque des 29 vrais instruments (touche 7)"
            style={{ borderColor: activeCfg.accentColor }}
            className="flex items-center gap-1 px-2 [@media(max-height:540px)]:px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border text-[11px] [@media(max-height:540px)]:text-[10px] font-semibold text-[#17212E] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Music2
              className="w-3 h-3"
              style={{
                color: activeContrast === '#17212E' ? '#B45309' : activeCfg.accentColor,
              }}
            />
            <span>{INSTRUMENTS.length} sons</span>
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
              7
            </kbd>
          </button>

          <span className="text-[10px] font-medium text-[#475569] hidden lg:inline landscape-hide">
            Gamme :{' '}
            <kbd className="font-mono-tabular font-bold px-1 rounded bg-[#E6ECF2] border border-[#BDCAD7] text-[#17212E]">
              {kBracketL}
            </kbd>{' '}
            <kbd className="font-mono-tabular font-bold px-1 rounded bg-[#E6ECF2] border border-[#BDCAD7] text-[#17212E]">
              {kBracketR}
            </kbd>
            {' · '}Muet :{' '}
            <kbd className="font-mono-tabular font-bold px-1 rounded bg-[#E6ECF2] border border-[#BDCAD7] text-[#17212E]">
              {kMute}
            </kbd>
          </span>
        </div>

        {activeInstrument === 'stylophone' && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleStyloGlide}
              title="Faire glisser les notes entre elles (touche O)"
              style={
                styloGlide
                  ? { backgroundColor: activeCfg.accentColor, color: activeContrast }
                  : undefined
              }
              className={`flex items-center gap-1 px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                styloGlide
                  ? ''
                  : 'bg-[#EFF3F7] text-[#475569] border border-[#BDCAD7] hover:text-[#17212E]'
              }`}
            >
              <span>Glissé {styloGlide ? 'Oui' : 'Non'}</span>
              <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-black/15">
                O
              </kbd>
            </button>
            <button
              type="button"
              onClick={onToggleStyloVibrato}
              title="Activer le vibrato rétro du Stylophone (touche P)"
              style={
                styloVibrato
                  ? { backgroundColor: activeCfg.accentColor, color: activeContrast }
                  : undefined
              }
              className={`flex items-center gap-1 px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                styloVibrato
                  ? ''
                  : 'bg-[#EFF3F7] text-[#475569] border border-[#BDCAD7] hover:text-[#17212E]'
              }`}
            >
              <span>Vibrato {styloVibrato ? 'Oui' : 'Non'}</span>
              <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-black/15">
                P
              </kbd>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1.5 [@media(max-height:540px)]:gap-1">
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
              className={`relative rounded-xl [@media(max-height:540px)]:rounded-lg px-2 py-1.5 [@media(max-height:540px)]:py-1 [@media(max-height:540px)]:px-1.5 border transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[48px] [@media(max-height:540px)]:min-h-0 [@media(max-height:540px)]:h-8 overflow-hidden hover:brightness-[0.98] ${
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
