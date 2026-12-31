import React from 'react';
import {
  Copy,
  Link2,
  ListMusic,
  Minus,
  PenLine,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react';
import {
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  DRUM_SEQUENCER_LANES,
  formatEventStepLabel,
  getContrastText,
  getInstrumentById,
  getNextSectionId,
  STEP_REC_OPTIONS,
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
  NoteNotation,
  SectionId,
  StepRecSpan,
  TechnoPadId,
} from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';

interface SequencerFxDeckProps {
  activeInstrument: InstrumentId;
  keyboardLayout: KeyboardLayout;
  noteNotation: NoteNotation;
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  arrangement: SectionId[];
  activeSection: SectionId;
  playingSection: SectionId;
  chainSections: boolean;
  sectionCounts: Record<SectionId, number>;
  onSelectSection: (section: SectionId) => void;
  onAddSection: () => void;
  onToggleChainSections: () => void;
  onCopySectionToNext: () => void;
  onOpenArranger: () => void;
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
  stepRecActive: boolean;
  stepRecSpan: StepRecSpan;
  onToggleStepRec: () => void;
  onChangeStepRecSpan: (span: StepRecSpan) => void;
  onStepRecRest: () => void;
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
  noteNotation,
  sections,
  sectionLabels,
  arrangement,
  activeSection,
  playingSection,
  chainSections,
  sectionCounts,
  onSelectSection,
  onAddSection,
  onToggleChainSections,
  onCopySectionToNext,
  onOpenArranger,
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
  stepRecActive,
  stepRecSpan,
  onToggleStepRec,
  onChangeStepRecSpan,
  onStepRecRest,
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

  const kLane = 'Shift+P';
  const kChain = 'B';
  const kRevDown = getKeyLabel('BracketLeft', keyboardLayout);
  const kRevUp = getKeyLabel('BracketRight', keyboardLayout);
  const kFilDown = getKeyLabel('Comma', keyboardLayout);
  const kFilUp = getKeyLabel('Period', keyboardLayout);

  const displayedSection: SectionId = isPlaying && chainSections ? playingSection : activeSection;
  const displayedIdx = sections.indexOf(displayedSection);
  const nextSection: SectionId =
    displayedIdx >= 0 && displayedIdx < sections.length - 1
      ? sections[displayedIdx + 1]
      : getNextSectionId(sections);
  const lastSection = sections[sections.length - 1] ?? 'D';
  const hasArrangement = arrangement.length > 0;
  const nextNewLetter = getNextSectionId(sections);

  return (
    <section
      data-tour-id="sequencer-deck"
      aria-label="Boucle 16 temps et effets sonores"
      className="shrink-0 grid grid-cols-12 gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-1"
    >
      {/* Gauche : Boucle 16 temps en 4 groupes de 4 temps */}
      <div
        className="col-span-12 sm:col-span-7 [@media(max-height:540px)]:col-span-7 lg:col-span-8 bg-[#E6ECF2] border rounded-xl [@media(max-height:540px)]:rounded-lg p-2 [@media(max-height:740px)]:p-1.5 [@media(max-height:540px)]:p-1 flex flex-col justify-between gap-1.5 [@media(max-height:740px)]:gap-1 [@media(max-height:540px)]:gap-0.5 transition-colors duration-200 shadow-xs"
        style={{ borderColor: `${color}80` }}
      >
        <div className="flex items-center justify-between gap-1 flex-nowrap min-w-0">
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
            {/* Sélecteur de Sections A, B, C, D... + bouton + à l'infini */}
            <div
              className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-md border border-[#BDCAD7] shrink-0"
              title="Sections du morceau (clavier : Shift + ← / →) · Appuyez sur + pour ajouter une nouvelle lettre"
            >
              {sections.map((sec) => {
                const isSelected = displayedSection === sec;
                const isNowPlaying = isPlaying && playingSection === sec;
                const hasNotes = (sectionCounts[sec] || 0) > 0;
                const roleLabel = sectionLabels[sec];
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onSelectSection(sec)}
                    title={`Section ${sec}${roleLabel ? ` (${roleLabel})` : ''} · ${sectionCounts[sec] || 0} sons · Shift + ←/→`}
                    style={isSelected ? { backgroundColor: color, color: contrastText } : undefined}
                    className={`relative min-w-[20px] px-1 h-5 [@media(max-height:540px)]:min-w-[16px] [@media(max-height:540px)]:h-4 rounded text-[10px] font-bold flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? ''
                        : hasNotes
                          ? 'bg-[#EFF3F7] text-[#17212E] hover:bg-[#DFE7EF]'
                          : 'text-[#64748B] hover:text-[#17212E]'
                    } ${isNowPlaying && !isSelected ? 'ring-1 ring-[#17212E]' : ''}`}
                  >
                    <span>{sec}</span>
                    {hasNotes && !isSelected && (
                      <span
                        className="absolute bottom-0.5 right-0.5 w-1 h-1 rounded-full"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onAddSection}
                title={`Ajouter une nouvelle section (${nextNewLetter}) à la demande`}
                aria-label={`Ajouter la section ${nextNewLetter}`}
                className="w-5 h-5 [@media(max-height:540px)]:w-4 [@media(max-height:540px)]:h-4 rounded bg-[#EFF3F7] hover:bg-[#17212E] text-[#17212E] hover:text-white border border-[#BDCAD7] hover:border-[#17212E] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleChainSections}
              title={
                chainSections
                  ? hasArrangement
                    ? `Lecture dans l'ordre de l'arrangeur (${arrangement.length} mesures) · touche ${kChain}`
                    : `Enchaînement actif : joue toutes les sections remplies de A à ${lastSection} (touche ${kChain})`
                  : `Activer l'enchaînement des sections pour jouer un morceau complet (touche ${kChain})`
              }
              className={`flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                chainSections
                  ? 'bg-[#17212E] text-white border-[#17212E]'
                  : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] text-[#334155] border-[#BDCAD7]'
              }`}
            >
              <Link2 className="w-2.5 h-2.5 shrink-0" />
              <span>
                {chainSections
                  ? hasArrangement
                    ? `Arr. (${arrangement.length})`
                    : `A→${lastSection}`
                  : 'Seule'}
              </span>
              <kbd
                className={`font-mono-tabular text-[8px] font-bold px-0.5 rounded hidden sm:inline landscape-hide ${
                  chainSections ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#334155]'
                }`}
              >
                {kChain}
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenArranger}
              title="Ouvrir l'Arrangeur de morceau : ordonner vos couplets, refrains et sections librement"
              className={`flex items-center gap-1 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                hasArrangement
                  ? 'bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] border-[#0284C7]/60'
                  : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] text-[#17212E] border-[#BDCAD7]'
              }`}
            >
              <ListMusic className="w-2.5 h-2.5 shrink-0" />
              <span>Arrangeur</span>
              {hasArrangement && (
                <span className="font-mono-tabular text-[9px] font-bold">
                  {arrangement.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onCopySectionToNext}
              title={`Copier toute la section ${displayedSection} vers la section ${nextSection} (clavier : Shift + C)`}
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[10px] font-semibold text-[#17212E] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Copy className="w-2.5 h-2.5 shrink-0" />
              <span>→{nextSection}</span>
            </button>

            {/* Mode Pas à pas (enregistrement calme sans défilement) */}
            <button
              type="button"
              onClick={onToggleStepRec}
              title={
                stepRecActive
                  ? 'Mode Pas à pas actif : jouez vos notes doucement, chaque touche remplit la case sélectionnée (Shift + Entrée pour quitter)'
                  : 'Activer le mode Pas à pas : enregistrer vos notes doucement sans que la boucle ne défile (Shift + Entrée)'
              }
              className={`flex items-center gap-1 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                stepRecActive
                  ? 'bg-[#D97706] text-white border-[#B45309] shadow-xs'
                  : 'bg-[#FEF3C7]/85 hover:bg-[#FDE68A] text-[#92400E] border-[#F59E0B]/60'
              }`}
            >
              <PenLine className="w-2.5 h-2.5 shrink-0" />
              <span>Pas à pas</span>
            </button>

            {activeInstrument === 'drums' ? (
              <div
                className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-md border border-[#BDCAD7] shrink-0"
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
              <div className="flex items-center gap-1 shrink-0">
                <div
                  className="flex items-center gap-0.5 bg-[#D8E0E8] p-0.5 rounded-md border border-[#BDCAD7]"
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
                className="h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#EFF3F7] border border-[#BDCAD7] text-[10px] font-semibold text-[#17212E] cursor-pointer max-w-[110px] shrink-0"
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
              <span
                className="px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-bold shrink-0 hidden sm:inline"
                style={{ backgroundColor: color, color: contrastText }}
              >
                {instInfo.shortName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title={
                stepRecActive
                  ? 'Annuler la dernière note et reculer le curseur : appui rapide sur Shift (ou Ctrl+Z)'
                  : 'Annuler la dernière action : appui rapide sur Shift (ou Ctrl+Z)'
              }
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#EFF3F7] hover:bg-[#DFE7EF] disabled:opacity-40 border border-[#BDCAD7] text-[10px] font-medium text-[#17212E] transition-colors cursor-pointer disabled:cursor-default"
            >
              <RotateCcw className="w-3 h-3 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5" />
              <span className="hidden lg:inline landscape-hide">Annuler</span>
              <kbd className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-[#D8E0E8] text-[#334155]">
                Shift
              </kbd>
            </button>

            <button
              type="button"
              onClick={onClearActiveTrack}
              title={`Effacer uniquement la piste ${instInfo.name} de la section ${displayedSection} (touche Retour ⌫)`}
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#EFF3F7] hover:bg-[#FEE2E2] hover:border-[#EF4444]/60 border border-[#BDCAD7] text-[10px] font-medium text-[#17212E] hover:text-[#B91C1C] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5" />
              <span className="hidden lg:inline landscape-hide">Piste</span>
              <kbd className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-[#D8E0E8] text-[#334155]">
                ⌫
              </kbd>
            </button>

            <button
              type="button"
              onClick={onClearAll}
              title={`Vider la section ${displayedSection} (touche Suppr ou Shift+⌫)`}
              className="flex items-center gap-0.5 h-6 [@media(max-height:540px)]:h-5 px-1.5 rounded bg-[#DFE7EF] hover:bg-[#FEE2E2] border border-[#BDCAD7] hover:border-[#EF4444]/60 text-[10px] font-medium text-[#475569] hover:text-[#B91C1C] transition-colors cursor-pointer"
            >
              <span>Vider</span>
              <kbd className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-0.5 rounded bg-[#EFF3F7] text-[#334155] hidden xl:inline landscape-hide">
                Suppr
              </kbd>
            </button>
          </div>
        </div>

        {/* Barre dédiée Mode Pas à pas : toujours visible sur TOUS les instruments (Piano, Basse, Batterie, Techno Boum-Boum, Bruitages) */}
        {stepRecActive && (
          <div className="flex flex-wrap items-center justify-between gap-1 bg-[#FEF3C7] border border-[#F59E0B]/80 rounded-lg px-2 py-1 [@media(max-height:540px)]:py-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-bold text-[#92400E] whitespace-nowrap">
                {activeInstrument === 'drums' || activeInstrument === 'techno_kick'
                  ? 'Écart pas :'
                  : 'Durée pas :'}
              </span>
              <div
                className="flex items-center gap-0.5 bg-[#FFFBEB] p-0.5 rounded-md border border-[#F59E0B]/60"
                title="Choisir l'écart / durée de chaque note ou coup en mode Pas à pas (Shift + D)"
              >
                {STEP_REC_OPTIONS.map((opt) => {
                  const active = stepRecSpan === opt.span;
                  return (
                    <button
                      key={opt.span}
                      type="button"
                      onClick={() => onChangeStepRecSpan(opt.span)}
                      title={opt.label}
                      className={`px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] font-mono-tabular transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#B45309] text-white font-bold shadow-xs'
                          : 'font-semibold text-[#78350F] hover:bg-[#FDE68A]'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onStepRecRest}
                title="Insérer un silence (sauter des cases vides · clavier : Shift + Espace)"
                className="flex items-center gap-0.5 h-5 px-1.5 rounded-md bg-white hover:bg-[#FDE68A]/70 border border-[#F59E0B]/70 text-[10px] font-bold text-[#92400E] whitespace-nowrap cursor-pointer shrink-0"
              >
                <SkipForward className="w-2.5 h-2.5 text-[#D97706]" />
                <span>Silence</span>
              </button>
            </div>
            <span className="font-mono-tabular text-[10px] font-bold text-[#92400E] hidden sm:inline landscape-hide whitespace-nowrap">
              Case {cursorStep + 1}/16 · Shift+D
            </span>
          </div>
        )}

        {/* 16 cases colorées selon l'instrument actif + curseur clavier ← → + L */}
        <div className="grid grid-cols-4 gap-1.5 [@media(max-height:540px)]:gap-1">
          {BEAT_GROUPS.map((group, groupIdx) => (
            <div key={groupIdx} className="grid grid-cols-4 gap-1 [@media(max-height:540px)]:gap-0.5">
              {group.map((step) => {
                const isCurrentPlayhead =
                  isPlaying && currentStep === step && playingSection === displayedSection;
                const isCursor = cursorStep === step;
                const isStepRecTarget = stepRecActive && !isPlaying && isCursor;
                const isStepRecSpanPreview =
                  stepRecActive &&
                  !isPlaying &&
                  step > cursorStep &&
                  step < Math.min(16, cursorStep + stepRecSpan);
                const allInstrumentStepEvents = events.filter(
                  (ev) =>
                    (ev.section ?? 'A') === displayedSection &&
                    ev.step === step &&
                    ev.instrument === activeInstrument
                );
                const activeTrackStepEvents = allInstrumentStepEvents.filter((ev) => {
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
                const hasOtherPercHit =
                  !hasActiveHit &&
                  (activeInstrument === 'drums' || activeInstrument === 'techno_kick') &&
                  allInstrumentStepEvents.length > 0;
                const stepLabel = hasActiveHit
                  ? formatEventStepLabel(activeTrackStepEvents[0], noteNotation)
                  : hasOtherPercHit
                    ? formatEventStepLabel(allInstrumentStepEvents[0], noteNotation)
                    : '';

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
                    : hasOtherPercHit
                      ? {
                          backgroundColor: `${color}14`,
                          borderColor: `${color}88`,
                          color: '#334155',
                        }
                      : undefined;

                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => {
                      onSelectCursorStep(step);
                      if (!stepRecActive) {
                        onStepClick(step);
                      }
                    }}
                    style={stepStyle}
                    aria-label={`Temps ${step + 1}${hasActiveHit || hasOtherPercHit ? ` — ${stepLabel}` : ''}`}
                    title={
                      stepRecActive
                        ? `Placer le curseur Pas à pas sur la case ${step + 1}${stepLabel ? ` (${stepLabel})` : ''}`
                        : `Temps ${step + 1}${stepLabel ? ` — ${stepLabel}` : ''}`
                    }
                    className={`relative h-9 sm:h-11 [@media(max-height:740px)]:h-8 [@media(max-height:540px)]:h-5 rounded-md border flex flex-col items-center justify-center px-0.5 transition-all duration-75 cursor-pointer select-none ${
                      isStepRecTarget
                        ? 'ring-2 ring-[#D97706] bg-[#FEF3C7]/80 border-[#D97706]'
                        : isCursor
                          ? 'ring-1.5 ring-[#17212E]'
                          : ''
                    } ${
                      isCurrentPlayhead
                        ? '-translate-y-0.5'
                        : hasActiveHit || hasOtherPercHit
                          ? ''
                          : isStepRecSpanPreview
                            ? 'bg-[#FEF3C7]/50 border-dashed border-[#D97706]/80 text-[#92400E]'
                            : groupIdx % 2 === 1
                              ? 'bg-[#DCE4ED] border-[#BAC7D4] text-[#475569] hover:border-[#7B91A8]'
                              : 'bg-[#EFF3F7] border-[#C2CFD9] text-[#475569] hover:border-[#7B91A8]'
                    }`}
                  >
                    {isStepRecTarget && (
                      <span
                        className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#D97706] animate-pulse"
                        aria-hidden="true"
                      />
                    )}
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
                        : hasOtherPercHit
                          ? stepLabel.slice(0, 3)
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
      <div className="col-span-12 sm:col-span-5 [@media(max-height:540px)]:col-span-5 lg:col-span-4 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl [@media(max-height:540px)]:rounded-lg p-2 [@media(max-height:740px)]:p-1.5 [@media(max-height:540px)]:p-1 flex flex-col justify-between gap-1.5 [@media(max-height:740px)]:gap-1 [@media(max-height:540px)]:gap-0.5 shadow-xs">
        <div className="grid grid-cols-3 gap-1.5 [@media(max-height:540px)]:gap-1">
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
            className={`h-8 sm:h-9 [@media(max-height:740px)]:h-7 [@media(max-height:540px)]:h-5 rounded-lg [@media(max-height:540px)]:rounded-md border px-1.5 flex items-center justify-center gap-1 text-xs [@media(max-height:540px)]:text-[10px] font-semibold transition-all duration-100 select-none touch-none cursor-pointer ${
              fx.stutterActive
                ? 'scale-[0.98]'
                : 'bg-[#EFF3F7] border-[#BDCAD7] text-[#17212E] hover:bg-[#DFE7EF]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5 shrink-0" />
            <span className="whitespace-nowrap">Haché</span>
            <kbd className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-1 rounded bg-black/10">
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
            className={`h-8 sm:h-9 [@media(max-height:740px)]:h-7 [@media(max-height:540px)]:h-5 rounded-lg [@media(max-height:540px)]:rounded-md border px-1.5 flex items-center justify-center gap-1 text-xs [@media(max-height:540px)]:text-[10px] font-semibold transition-all duration-100 select-none touch-none cursor-pointer ${
              fx.filterRiseActive
                ? 'bg-[#17212E] border-[#17212E] text-white scale-[0.98]'
                : 'bg-[#EFF3F7] border-[#BDCAD7] text-[#17212E] hover:bg-[#DFE7EF]'
            }`}
          >
            <Waves className="w-3.5 h-3.5 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5 shrink-0" />
            <span className="whitespace-nowrap">Montée</span>
            <kbd
              className={`mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-1 rounded ${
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
