import React from 'react';
import { Minus, Plus, RotateCcw, Sparkles, Trash2, Waves } from 'lucide-react';
import {
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  DRUM_SEQUENCER_LANES,
  getContrastText,
  getInstrumentById,
  TECHNO_PADS,
  TECHNO_SEQUENCER_LANES,
} from '../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  DrumPadId,
  FxState,
  InstrumentId,
  KeyboardLayout,
  LooperNoteEvent,
  TechnoPadId,
} from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';

interface SequencerFxDeckProps {
  activeInstrument: InstrumentId;
  keyboardLayout: KeyboardLayout;
  activeDrumLane: DrumPadId;
  onSelectDrumLane: (lane: DrumPadId) => void;
  activeTechnoLane: TechnoPadId;
  onSelectTechnoLane: (lane: TechnoPadId) => void;
  onFillTechno4x4: () => void;
  activeSampleLane: CustomSampleId;
  onSelectSampleLane: (lane: CustomSampleId) => void;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  currentStep: number;
  cursorStep: number;
  onSelectCursorStep: (step: number) => void;
  isPlaying: boolean;
  isRecording: boolean;
  events: LooperNoteEvent[];
  onStepClick: (step: number) => void;
  onUndo: () => void;
  canUndo: boolean;
  onClearActiveTrack: () => void;
  onClearAll: () => void;
  fx: FxState;
  onChangeBpm: (bpm: number) => void;
  onChangeReverb: (reverb: number) => void;
  onChangeFilter: (filter: number) => void;
  onStutterChange: (active: boolean) => void;
  onFilterRiseChange: (active: boolean) => void;
}

const BEAT_GROUPS = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 11],
  [12, 13, 14, 15],
];

export const SequencerFxDeck: React.FC<SequencerFxDeckProps> = ({
  activeInstrument,
  keyboardLayout,
  activeDrumLane,
  onSelectDrumLane,
  activeTechnoLane,
  onSelectTechnoLane,
  onFillTechno4x4,
  activeSampleLane,
  onSelectSampleLane,
  customSamples,
  currentStep,
  cursorStep,
  onSelectCursorStep,
  isPlaying,
  isRecording,
  events,
  onStepClick,
  onUndo,
  canUndo,
  onClearActiveTrack,
  onClearAll,
  fx,
  onChangeBpm,
  onChangeReverb,
  onChangeFilter,
  onStutterChange,
  onFilterRiseChange,
}) => {
  const instInfo = getInstrumentById(activeInstrument);
  const color = instInfo.accentColor;
  const contrastText = getContrastText(color);

  const kLane = getKeyLabel('KeyM', keyboardLayout);
  const kRevDown = getKeyLabel('Comma', keyboardLayout);
  const kRevUp = getKeyLabel('Period', keyboardLayout);
  const kFilDown = getKeyLabel('Semicolon', keyboardLayout);
  const kFilUp = getKeyLabel('Quote', keyboardLayout);

  return (
    <section
      aria-label="Boucle 16 temps et effets sonores"
      className="shrink-0 grid grid-cols-12 gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-1"
    >
      {/* Gauche : Boucle 16 temps en 4 groupes de 4 temps */}
      <div
        className="col-span-12 sm:col-span-7 lg:col-span-8 bg-[#E6ECF2] border rounded-xl p-2 [@media(max-height:540px)]:p-1.5 flex flex-col justify-between gap-1.5 [@media(max-height:540px)]:gap-1 transition-colors duration-200 shadow-xs"
        style={{ borderColor: `${color}80` }}
      >
        <div className="flex items-center justify-between gap-1.5 flex-nowrap min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs [@media(max-height:540px)]:text-[10px] font-bold text-[#17212E] whitespace-nowrap flex items-center gap-1">
              <span>
                2. Boucle<span className="landscape-hide"> 16 temps</span>
              </span>
              <span
                className="px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[11px] [@media(max-height:540px)]:text-[10px] font-bold"
                style={{ backgroundColor: color, color: contrastText }}
              >
                {instInfo.shortName}
              </span>
            </span>

            {activeInstrument === 'drums' ? (
              <div
                className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-md border border-[#BDCAD7] overflow-hidden"
                title={`Changer de piste batterie (touche ${kLane})`}
              >
                {DRUM_SEQUENCER_LANES.map((laneId) => {
                  const pad = DRUM_PADS.find((p) => p.id === laneId)!;
                  const active = activeDrumLane === laneId;
                  return (
                    <button
                      key={laneId}
                      type="button"
                      onClick={() => onSelectDrumLane(laneId)}
                      style={active ? { backgroundColor: color, color: contrastText } : undefined}
                      className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'font-bold' : 'font-medium text-[#475569] hover:text-[#17212E]'
                      }`}
                    >
                      {pad.shortName}
                    </button>
                  );
                })}
              </div>
            ) : activeInstrument === 'techno_kick' ? (
              <div className="flex items-center gap-1 min-w-0">
                <div
                  className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-md border border-[#BDCAD7] overflow-hidden"
                  title={`Changer de piste Techno (touche ${kLane})`}
                >
                  {TECHNO_SEQUENCER_LANES.map((laneId) => {
                    const pad = TECHNO_PADS.find((p) => p.id === laneId)!;
                    const active = activeTechnoLane === laneId;
                    return (
                      <button
                        key={laneId}
                        type="button"
                        onClick={() => onSelectTechnoLane(laneId)}
                        style={active ? { backgroundColor: color, color: contrastText } : undefined}
                        className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] transition-colors whitespace-nowrap cursor-pointer ${
                          active ? 'font-bold' : 'font-medium text-[#475569] hover:text-[#17212E]'
                        }`}
                      >
                        {pad.shortName}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onFillTechno4x4}
                  title="Poser automatiquement un rythme Boum-Boum Techno sur les temps 1, 5, 9 et 13"
                  className="px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded bg-[#1E293B] hover:bg-[#334155] text-white text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  4× Boum
                </button>
              </div>
            ) : activeInstrument === 'sampler' ? (
              <select
                value={activeSampleLane}
                onChange={(e) => onSelectSampleLane(e.target.value as CustomSampleId)}
                aria-label="Choisir le bruitage à programmer"
                title={`Changer de bruitage (touche ${kLane})`}
                className="h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#EFF3F7] border border-[#BDCAD7] text-[10px] font-semibold text-[#17212E] cursor-pointer max-w-[110px]"
              >
                {CUSTOM_SAMPLE_SLOTS.map((slot) => {
                  const meta = customSamples[slot.id];
                  return (
                    <option key={slot.id} value={slot.id}>
                      {meta ? meta.name : `${slot.defaultName} (vide)`}
                    </option>
                  );
                })}
              </select>
            ) : (
              <span className="text-[10px] font-medium text-[#475569] hidden md:inline landscape-hide truncate">
                {isRecording
                  ? 'Enregistrement actif : jouez vos touches pour remplir la boucle'
                  : 'Clavier : ← → choisir une case · L ajouter/retirer'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Annuler la dernière action (touche B ou Ctrl+Z)"
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] disabled:opacity-40 border border-[#BDCAD7] text-[10px] font-medium text-[#17212E] transition-colors cursor-pointer disabled:cursor-default"
            >
              <RotateCcw className="w-3 h-3 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5" />
              <span className="hidden sm:inline landscape-hide">Annuler</span>
              <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-[#D8E0E8] text-[#334155]">
                B
              </kbd>
            </button>

            <button
              type="button"
              onClick={onClearActiveTrack}
              title={`Effacer uniquement la piste ${instInfo.name} (touche Retour ⌫)`}
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#EFF3F7] hover:bg-[#FEE2E2] hover:border-[#EF4444]/60 border border-[#BDCAD7] text-[10px] font-medium text-[#17212E] hover:text-[#B91C1C] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5" />
              <span className="hidden sm:inline landscape-hide">Piste</span>
              <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-[#D8E0E8] text-[#334155]">
                ⌫
              </kbd>
            </button>

            <button
              type="button"
              onClick={onClearAll}
              title="Effacer toute la boucle (touche Suppr ou Shift+⌫)"
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#DFE7EF] hover:bg-[#FEE2E2] border border-[#BDCAD7] hover:border-[#EF4444]/60 text-[10px] font-medium text-[#475569] hover:text-[#B91C1C] transition-colors cursor-pointer"
            >
              <span>Tout</span>
              <kbd className="font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-[#EFF3F7] text-[#334155] hidden md:inline landscape-hide">
                Suppr
              </kbd>
            </button>
          </div>
        </div>

        {/* 16 cases colorées selon l'instrument actif + curseur clavier ← → + L */}
        <div className="grid grid-cols-4 gap-1.5 [@media(max-height:540px)]:gap-1">
          {BEAT_GROUPS.map((group, groupIdx) => (
            <div key={groupIdx} className="grid grid-cols-4 gap-1 [@media(max-height:540px)]:gap-0.5">
              {group.map((step) => {
                const isCurrentPlayhead = isPlaying && currentStep === step;
                const isCursor = cursorStep === step;
                const activeTrackStepEvents = events.filter((ev) => {
                  if (ev.step !== step || ev.instrument !== activeInstrument) return false;
                  if (activeInstrument === 'drums') {
                    return ev.notes[0] === activeDrumLane;
                  }
                  if (activeInstrument === 'techno_kick') {
                    return ev.notes[0] === activeTechnoLane;
                  }
                  if (activeInstrument === 'sampler') {
                    return ev.notes[0] === activeSampleLane;
                  }
                  return true;
                });

                const hasActiveHit = activeTrackStepEvents.length > 0;
                const stepLabel = hasActiveHit ? activeTrackStepEvents[0].label : '';

                const stepStyle: React.CSSProperties | undefined = isCurrentPlayhead
                  ? {
                      backgroundColor: color,
                      borderColor: '#17212E',
                      color: contrastText,
                      boxShadow: `0 0 12px ${color}66`,
                    }
                  : hasActiveHit
                    ? {
                        backgroundColor: `${color}30`,
                        borderColor: color,
                        color: '#17212E',
                      }
                    : undefined;

                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => {
                      onSelectCursorStep(step);
                      onStepClick(step);
                    }}
                    style={stepStyle}
                    aria-label={`Temps ${step + 1}${hasActiveHit ? ` — ${stepLabel}` : ''}`}
                    className={`relative h-10 sm:h-11 [@media(max-height:540px)]:h-6 rounded-md border flex flex-col items-center justify-center px-0.5 transition-all duration-75 cursor-pointer select-none ${
                      isCursor ? 'ring-1.5 ring-[#17212E]' : ''
                    } ${
                      isCurrentPlayhead
                        ? '-translate-y-0.5'
                        : hasActiveHit
                          ? ''
                          : groupIdx % 2 === 1
                            ? 'bg-[#DCE4ED] border-[#BAC7D4] text-[#475569] hover:border-[#7B91A8]'
                            : 'bg-[#EFF3F7] border-[#C2CFD9] text-[#475569] hover:border-[#7B91A8]'
                    }`}
                  >
                    <span
                      className={`font-mono-tabular leading-none truncate max-w-full ${
                        hasActiveHit ? 'text-[10px] font-bold' : 'text-[9px] font-semibold'
                      }`}
                    >
                      {hasActiveHit
                        ? activeInstrument === 'drums' ||
                          activeInstrument === 'techno_kick' ||
                          activeInstrument === 'sampler'
                          ? '●'
                          : stepLabel.slice(0, 3)
                        : step + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Droite : Effets sonores simples (100% réglables au clavier) */}
      <div className="col-span-12 sm:col-span-5 lg:col-span-4 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl p-2 [@media(max-height:540px)]:p-1.5 flex flex-col justify-between gap-2 [@media(max-height:540px)]:gap-1 shadow-xs">
        <div className="grid grid-cols-3 gap-1.5">
          {/* Vitesse / Tempo (↑ ↓) */}
          <div className="flex flex-col gap-0.5" title="Régler la vitesse au clavier : flèches ↓ et ↑">
            <div className="flex items-center justify-between gap-0.5">
              <span className="text-[10px] font-semibold text-[#334155]">BPM</span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onChangeBpm(Math.max(60, fx.bpm - 2))}
                  aria-label="Ralentir"
                  title="Ralentir (touche ↓)"
                  className="w-3.5 h-3.5 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] flex items-center justify-center text-[#17212E] cursor-pointer"
                >
                  <Minus className="w-2.5 h-2.5" />
                </button>
                <span className="font-mono-tabular text-[10px] font-bold text-[#17212E] w-6 text-center">
                  {fx.bpm}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeBpm(Math.min(165, fx.bpm + 2))}
                  aria-label="Accélérer"
                  title="Accélérer (touche ↑)"
                  className="w-3.5 h-3.5 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] flex items-center justify-center text-[#17212E] cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={60}
              max={165}
              value={fx.bpm}
              onChange={(e) => onChangeBpm(Number(e.target.value))}
              aria-label="Vitesse du rythme"
              className="hardware-fader w-full"
            />
          </div>

          {/* Réverbe / Écho naturel (, .) */}
          <div
            className="flex flex-col gap-0.5"
            title={`Régler la réverbe au clavier : touches ${kRevDown} et ${kRevUp}`}
          >
            <div className="flex items-center justify-between gap-0.5">
              <span className="text-[10px] font-semibold text-[#334155]">Rév.</span>
              <span className="font-mono-tabular text-[10px] font-bold text-[#17212E]">
                {fx.reverb}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={fx.reverb}
              onChange={(e) => onChangeReverb(Number(e.target.value))}
              aria-label="Réverbe et ambiance"
              className="hardware-fader w-full"
            />
          </div>

          {/* Filtre de son (; ') */}
          <div
            className="flex flex-col gap-0.5"
            title={`Régler le filtre au clavier : touches ${kFilDown} et ${kFilUp}`}
          >
            <div className="flex items-center justify-between gap-0.5">
              <span className="text-[10px] font-semibold text-[#334155]">Filtre</span>
              <span className="font-mono-tabular text-[10px] font-bold text-[#17212E]">
                {fx.filter}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={fx.filter}
              onChange={(e) => onChangeFilter(Number(e.target.value))}
              aria-label="Filtre de clarté du son"
              className="hardware-fader w-full"
            />
          </div>
        </div>

        {/* 2 gros boutons d'effets à maintenir appuyés (U & I) */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onStutterChange(true);
            }}
            onPointerUp={() => onStutterChange(false)}
            onPointerCancel={() => onStutterChange(false)}
            style={
              fx.stutterActive
                ? { backgroundColor: color, borderColor: '#17212E', color: contrastText }
                : undefined
            }
            title="Maintenez appuyé (ou touche U) pour hacher le son en rythme"
            className={`h-9 [@media(max-height:540px)]:h-6 rounded-lg border px-1.5 flex items-center justify-center gap-1 text-xs [@media(max-height:540px)]:text-[10px] font-semibold transition-all duration-100 select-none touch-none cursor-pointer ${
              fx.stutterActive
                ? 'scale-[0.98]'
                : 'bg-[#EFF3F7] border-[#BDCAD7] text-[#17212E] hover:bg-[#DFE7EF]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
            <span className="whitespace-nowrap">Haché</span>
            <kbd className="font-mono-tabular text-[8px] font-bold px-1 rounded bg-black/10">
              U
            </kbd>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onFilterRiseChange(true);
            }}
            onPointerUp={() => onFilterRiseChange(false)}
            onPointerCancel={() => onFilterRiseChange(false)}
            title="Maintenez appuyé (ou touche I) pour créer une montée sonore"
            className={`h-9 [@media(max-height:540px)]:h-6 rounded-lg border px-1.5 flex items-center justify-center gap-1 text-xs [@media(max-height:540px)]:text-[10px] font-semibold transition-all duration-100 select-none touch-none cursor-pointer ${
              fx.filterRiseActive
                ? 'bg-[#17212E] border-[#17212E] text-white scale-[0.98]'
                : 'bg-[#EFF3F7] border-[#BDCAD7] text-[#17212E] hover:bg-[#DFE7EF]'
            }`}
          >
            <Waves className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
            <span className="whitespace-nowrap">Montée</span>
            <kbd
              className={`font-mono-tabular text-[8px] font-bold px-1 rounded ${
                fx.filterRiseActive ? 'bg-white/20 text-white' : 'bg-black/10'
              }`}
            >
              I
            </kbd>
          </button>
        </div>
      </div>
    </section>
  );
};
