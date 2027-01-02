import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Mic } from 'lucide-react';
import {
  ARP_MODES,
  CHORD_KEY_SLOTS,
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  getChordPrimaryLabel,
  getChordSecondaryLabel,
  getContrastText,
  getInstrumentById,
  getMelodyPrimaryLabel,
  getMelodySecondaryLabel,
  MELODY_DOUBLE_MODES,
  resolveMelodyDoubleNotes,
  supportsMelodyDoubleNote,
  TECHNO_PADS,
  transposeNote,
} from '../data/musicTheory';
import {
  ArpMode,
  ChordSlot,
  CustomSampleId,
  CustomSampleMeta,
  DrumPadId,
  InstrumentId,
  KeyboardLayout,
  MelodyDoubleMode,
  MelodySlot,
  NoteNotation,
  ScaleDefinition,
  TechnoPadId,
} from '../types/music';
import {
  getChordKeyGuideBadge,
  getMelodyKeyGuideBadge,
  RealInstrumentView,
} from '../utils/realInstrumentGuide';

interface PerformanceKeyboardDeckProps {
  scale: ScaleDefinition;
  activeInstrument: InstrumentId;
  keyboardLayout: KeyboardLayout;
  noteNotation: NoteNotation;
  octaveShift: number;
  onChangeOctave: (delta: number) => void;
  arpMode: ArpMode;
  onChangeArpMode: (mode: ArpMode) => void;
  melodyDoubleMode?: MelodyDoubleMode;
  onChangeMelodyDoubleMode?: (mode: MelodyDoubleMode) => void;
  samplerPlaybackRate: number;
  onChangeSamplerPlaybackRate: (rate: number) => void;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  onTriggerCustomSample: (slotId: CustomSampleId, code: string) => void;
  onOpenSampleStudio: () => void;
  pressedCodes: Set<string>;
  onPressChord: (chord: ChordSlot) => void;
  onReleaseChord: (chord: ChordSlot) => void;
  onPressMelody: (slot: MelodySlot) => void;
  onReleaseMelody: (slot: MelodySlot) => void;
  onTriggerDrum: (padId: DrumPadId, code: string) => void;
  onTriggerDrumCombo: (index: number, code: string) => void;
  onTriggerTechno: (padId: TechnoPadId, code: string) => void;
  onTriggerTechnoCombo: (index: number, code: string) => void;
  realInstrumentView?: RealInstrumentView | null;
  onHoverGuideCue?: (notes: string[], chordSymbol: string | null) => void;
}

const DRUM_COMBO_PADS = [
  { label: 'Base rythme', sub: 'Grosse c. + Charley' },
  { label: 'Temps fort', sub: 'Caisse cl. + Claq.' },
  { label: 'Double basse', sub: 'Grosse c. + Tom' },
  { label: 'Charley double', sub: 'Fermé + Ouvert' },
  { label: 'Descente toms', sub: 'Aigu + Grave' },
  { label: 'Accent percu', sub: 'Percu + Claq.' },
];

const TECHNO_COMBO_PADS = [
  { label: 'Boum + Hat', sub: '909 + Hat Techno' },
  { label: 'Boum + Clap', sub: '909 + Clap Club' },
  { label: 'Hard + Rumble', sub: 'Rave + Sub Berlin' },
  { label: 'Double Boum', sub: '909 + Sub Bass' },
  { label: 'Acid Drop', sub: 'Boum + Laser 303' },
  { label: 'Club Ride', sub: 'Hard + Ride 909' },
];

const SAMPLER_SPEED_PRESETS = [
  { label: 'Normal ×1', sub: 'Voix originale', rate: 1 },
  { label: 'Aigu +', sub: 'Plus vif (×1.25)', rate: 1.25 },
  { label: 'Très aigu', sub: 'Cartoon (×1.5)', rate: 1.5 },
  { label: 'Grave -', sub: 'Profond (×0.8)', rate: 0.8 },
  { label: 'Très grave', sub: 'Ralenti (×0.62)', rate: 0.62 },
];

export const PerformanceKeyboardDeck: React.FC<PerformanceKeyboardDeckProps> = ({
  scale,
  activeInstrument,
  keyboardLayout,
  noteNotation,
  octaveShift,
  onChangeOctave,
  arpMode,
  onChangeArpMode,
  melodyDoubleMode = 'off',
  onChangeMelodyDoubleMode,
  samplerPlaybackRate,
  onChangeSamplerPlaybackRate,
  customSamples,
  onTriggerCustomSample,
  onOpenSampleStudio,
  pressedCodes,
  onPressChord,
  onReleaseChord,
  onPressMelody,
  onReleaseMelody,
  onTriggerDrum,
  onTriggerDrumCombo,
  onTriggerTechno,
  onTriggerTechnoCombo,
  realInstrumentView = null,
  onHoverGuideCue,
}) => {
  const isDrums = activeInstrument === 'drums';
  const isTechno = activeInstrument === 'techno_kick';
  const isSampler = activeInstrument === 'sampler';
  const isStylo = activeInstrument === 'stylophone';
  const instInfo = getInstrumentById(activeInstrument);
  const color = instInfo.accentColor;
  const contrastText = getContrastText(color);
  const pressedBadgeBg =
    contrastText === '#17212E' ? 'rgba(23, 33, 46, 0.16)' : 'rgba(255, 255, 255, 0.22)';

  const lastGlissandoIdx = useRef<number | null>(null);
  const pointerDownOnMelody = useRef(false);
  const scaleMelodyRef = useRef(scale.melody);
  const releaseMelodyRef = useRef(onReleaseMelody);
  scaleMelodyRef.current = scale.melody;
  releaseMelodyRef.current = onReleaseMelody;

  // Sécurité tactile : relâcher proprement même si le doigt sort du bouton avant de se lever
  useEffect(() => {
    const releaseActiveTouch = () => {
      if (!pointerDownOnMelody.current) return;
      if (lastGlissandoIdx.current !== null) {
        const slot = scaleMelodyRef.current[lastGlissandoIdx.current];
        if (slot) releaseMelodyRef.current(slot);
      }
      pointerDownOnMelody.current = false;
      lastGlissandoIdx.current = null;
    };
    window.addEventListener('pointerup', releaseActiveTouch);
    window.addEventListener('pointercancel', releaseActiveTouch);
    return () => {
      window.removeEventListener('pointerup', releaseActiveTouch);
      window.removeEventListener('pointercancel', releaseActiveTouch);
    };
  }, []);

  const chordKeysText = keyboardLayout === 'qwerty' ? 'Q W E R T Y' : 'A Z E R T Y';
  const melodyKeysText = keyboardLayout === 'qwerty' ? 'A S D F G H J K' : 'Q S D F G H J K';

  const handleMelodyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownOnMelody.current || isDrums || isTechno || isSampler) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const btn = el?.closest('[data-melody-index]') as HTMLElement | null;
    if (!btn) return;
    const idx = Number(btn.dataset.melodyIndex);
    if (!Number.isNaN(idx) && idx !== lastGlissandoIdx.current) {
      const prevIdx = lastGlissandoIdx.current;
      lastGlissandoIdx.current = idx;
      const nextSlot = scale.melody[idx];
      if (nextSlot) {
        onPressMelody(nextSlot);
      }
      // Relâcher l'ancienne touche APRÈS l'attaque de la suivante : garde le glissé fluide sans jamais bloquer une note
      if (prevIdx !== null) {
        const prevSlot = scale.melody[prevIdx];
        if (prevSlot) onReleaseMelody(prevSlot);
      }
    }
  };

  return (
    <section
      data-tour-id="keyboard-deck"
      aria-label="Clavier pour jouer les accords et la mélodie"
      className="flex-1 min-h-[118px] sm:min-h-0 flex flex-col gap-1.5 [@media(max-height:540px)]:gap-0.5 overflow-hidden"
    >
      {/* Ligne du haut : 6 Accords (ou Rythmes doubles / Combos Techno / Effets vitesse Bruitages) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1 [@media(max-height:540px)]:gap-0.5 overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-1.5 px-0.5 flex-nowrap">
          <span className="text-[11px] [@media(max-height:540px)]:text-[9px] font-bold text-[#334155] flex items-center gap-1.5 truncate">
            <span className="truncate">
              {isDrums
                ? `3. Rythmes (${chordKeysText})`
                : isTechno
                  ? `3. Combos Techno (${chordKeysText})`
                  : isSampler
                    ? `3. Vitesse & Micro (${chordKeysText})`
                    : `3. Accords (${chordKeysText})`}
            </span>
            <span
              className="px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] [@media(max-height:540px)]:text-[9px] font-bold shrink-0"
              style={{ backgroundColor: color, color: contrastText }}
            >
              {instInfo.shortName}
            </span>
          </span>

          {/* Mode Arpégiateur / Rythme automatique pour les accords (touche V) */}
          {!isDrums && !isTechno && !isSampler && (
            <div
              className="flex items-center gap-0.5 bg-[#E6ECF2] p-0.5 rounded-lg border border-[#BDCAD7] shrink-0"
              title="Changer le mode Arpégiateur au clavier (touche V)"
            >
              {ARP_MODES.map((m) => {
                const active = arpMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeArpMode(m.id)}
                    title={`${m.hint} (touche V)`}
                    style={active ? { backgroundColor: color, color: contrastText } : undefined}
                    className={`px-2 [@media(max-height:540px)]:px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] [@media(max-height:540px)]:text-[9px] transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'font-bold' : 'font-semibold text-[#475569] hover:text-[#17212E]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
              <kbd className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                V
              </kbd>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-[44px] sm:min-h-0 grid grid-cols-3 sm:grid-cols-6 [@media(max-height:540px)]:grid-cols-6 gap-1.5 [@media(max-height:540px)]:gap-1 overflow-hidden">
          {isSampler
            ? CHORD_KEY_SLOTS.map((slot, index) => {
                const keyLegend = keyboardLayout === 'qwerty' ? slot.qwerty : slot.azerty;
                if (index === 5) {
                  return (
                    <button
                      key={slot.code}
                      type="button"
                      onClick={onOpenSampleStudio}
                      style={{
                        backgroundColor: color,
                        borderColor: '#17212E',
                        color: contrastText,
                      }}
                      className="min-h-0 overflow-hidden rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:p-1.5 flex flex-col justify-between text-left transition-all duration-75 cursor-pointer shadow-xs hover:brightness-95"
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          style={{ backgroundColor: pressedBadgeBg, color: contrastText }}
                          className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded"
                        >
                          {keyLegend}
                        </span>
                        <Mic className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-xs [@media(max-height:540px)]:text-[11px] font-bold leading-tight truncate">
                        Studio Micro
                      </div>
                    </button>
                  );
                }

                const preset = SAMPLER_SPEED_PRESETS[index];
                const isSelected = Math.abs(samplerPlaybackRate - preset.rate) < 0.02;

                return (
                  <button
                    key={slot.code}
                    type="button"
                    onClick={() => onChangeSamplerPlaybackRate(preset.rate)}
                    style={
                      isSelected
                        ? {
                            backgroundColor: color,
                            borderColor: '#17212E',
                            color: contrastText,
                          }
                        : {
                            backgroundColor: '#EFF3F7',
                            backgroundImage: `linear-gradient(180deg, ${color}1A 0%, ${color}08 100%)`,
                            borderColor: `${color}78`,
                          }
                    }
                    className={`min-h-0 overflow-hidden rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:p-1.5 flex flex-col justify-between text-left transition-all duration-75 cursor-pointer shadow-xs ${
                      isSelected ? '' : 'text-[#17212E] hover:brightness-[0.97]'
                    }`}
                  >
                    <span
                      style={
                        isSelected
                          ? { backgroundColor: pressedBadgeBg, color: contrastText }
                          : { backgroundColor: color, color: contrastText }
                      }
                      className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded w-fit"
                    >
                      {keyLegend}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs [@media(max-height:540px)]:text-[11px] font-bold leading-tight truncate">
                        {preset.label}
                      </div>
                      <div className="text-[10px] opacity-80 truncate landscape-hide">
                        {preset.sub}
                      </div>
                    </div>
                  </button>
                );
              })
            : isDrums || isTechno
              ? CHORD_KEY_SLOTS.map((slot, index) => {
                  const combo = isTechno ? TECHNO_COMBO_PADS[index] : DRUM_COMBO_PADS[index];
                  const isPressed = pressedCodes.has(slot.code);
                  const keyLegend = keyboardLayout === 'qwerty' ? slot.qwerty : slot.azerty;

                  return (
                    <button
                      key={slot.code}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        if (isTechno) {
                          onTriggerTechnoCombo(index, slot.code);
                        } else {
                          onTriggerDrumCombo(index, slot.code);
                        }
                      }}
                      style={
                        isPressed
                          ? {
                              backgroundColor: color,
                              borderColor: '#17212E',
                              color: contrastText,
                              boxShadow: `0 0 16px ${color}66`,
                            }
                          : {
                              backgroundColor: '#EFF3F7',
                              backgroundImage: `linear-gradient(180deg, ${color}1A 0%, ${color}08 100%)`,
                              borderColor: `${color}78`,
                            }
                      }
                      className={`min-h-0 overflow-hidden relative rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:p-1.5 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                        isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                      }`}
                    >
                      <span
                        style={
                          isPressed
                            ? { backgroundColor: pressedBadgeBg, color: contrastText }
                            : { backgroundColor: color, color: contrastText }
                        }
                        className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded w-fit"
                      >
                        {keyLegend}
                      </span>

                      <div className="min-w-0">
                        <div className="text-xs [@media(max-height:540px)]:text-[11px] font-bold leading-tight truncate">
                          {combo.label}
                        </div>
                        <div className="text-[10px] opacity-80 truncate landscape-hide">
                          {combo.sub}
                        </div>
                      </div>
                    </button>
                  );
                })
              : scale.chords.map((chord) => {
                  const isPressed = pressedCodes.has(chord.code);
                  const keyLegend = keyboardLayout === 'qwerty' ? chord.qwertyLabel : chord.azertyLabel;
                  const rawChordNotes =
                    activeInstrument === 'ukulele' ? chord.ukuleleNotes : chord.notes;
                  const chordNotes = instInfo.octaveOffset
                    ? rawChordNotes.map((n) => transposeNote(n, instInfo.octaveOffset!))
                    : rawChordNotes;
                  const guideBadge = realInstrumentView
                    ? getChordKeyGuideBadge(chord.symbol, chordNotes, realInstrumentView)
                    : null;

                  return (
                    <button
                      key={chord.code}
                      type="button"
                      title={guideBadge ? guideBadge.tooltip : undefined}
                      onMouseEnter={() => {
                        if (realInstrumentView && onHoverGuideCue) {
                          onHoverGuideCue(chordNotes, chord.symbol);
                        }
                      }}
                      onMouseLeave={() => {
                        if (realInstrumentView && onHoverGuideCue) {
                          onHoverGuideCue([], null);
                        }
                      }}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        onPressChord(chord);
                      }}
                      onPointerUp={() => onReleaseChord(chord)}
                      onPointerCancel={() => onReleaseChord(chord)}
                      style={
                        isPressed
                          ? {
                              backgroundColor: color,
                              borderColor: '#17212E',
                              color: contrastText,
                              boxShadow: `0 0 18px ${color}66`,
                            }
                          : {
                              backgroundColor: '#EFF3F7',
                              backgroundImage: `linear-gradient(180deg, ${color}1A 0%, ${color}08 100%)`,
                              borderColor: `${color}78`,
                            }
                      }
                      className={`min-h-0 overflow-hidden relative rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-1 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                        isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span
                          style={
                            isPressed
                              ? { backgroundColor: pressedBadgeBg, color: contrastText }
                              : { backgroundColor: color, color: contrastText }
                          }
                          className="font-mono-tabular text-[11px] [@media(max-height:540px)]:text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded w-fit shrink-0"
                        >
                          {keyLegend}
                        </span>
                        {guideBadge ? (
                          <span
                            className={`font-mono-tabular text-[10px] font-bold truncate ${
                              isPressed ? 'opacity-95' : 'text-[#92400E]'
                            }`}
                          >
                            {guideBadge.compact}
                          </span>
                        ) : (
                          <span
                            className={`hidden [@media(max-height:540px)]:inline text-[10px] font-medium truncate ${
                              isPressed ? 'opacity-85' : 'text-[#475569]'
                            }`}
                          >
                            {getChordSecondaryLabel(chord, noteNotation)}
                          </span>
                        )}
                      </div>

                      <div className="mt-auto min-w-0">
                        <div className="font-mono-tabular text-lg sm:text-2xl [@media(max-height:540px)]:text-base font-bold tracking-tight leading-none truncate">
                          {getChordPrimaryLabel(chord, noteNotation)}
                        </div>
                        <div
                          className={`text-[11px] font-medium mt-0.5 truncate landscape-hide ${
                            isPressed ? 'opacity-85' : 'text-[#475569]'
                          }`}
                        >
                          {getChordSecondaryLabel(chord, noteNotation)}
                        </div>
                      </div>
                    </button>
                  );
                })}
        </div>
      </div>

      {/* Ligne du bas : 8 Notes de Mélodie (ou 8 Batterie / 8 Bruitages enregistrés) */}
      <div className="flex-[1.1] min-h-0 flex flex-col gap-1 [@media(max-height:540px)]:gap-0.5 overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-2 px-0.5">
          <span className="text-[11px] [@media(max-height:540px)]:text-[9px] font-bold text-[#334155] truncate">
            {isDrums
              ? `4. Batterie (${melodyKeysText})`
              : isTechno
                ? `4. Techno Boum-Boum (${melodyKeysText})`
                : isSampler
                  ? `4. Bruitages (${melodyKeysText})`
                  : `4. Mélodie (${melodyKeysText})`}
          </span>
          {onChangeMelodyDoubleMode && supportsMelodyDoubleNote(activeInstrument) && (
            <div
              className="flex items-center gap-0.5 bg-[#E6ECF2] p-0.5 rounded-lg border border-[#BDCAD7] shrink-0"
              title="Jouer 1 note simple ou en double note (toujours dans la gamme)"
            >
              {MELODY_DOUBLE_MODES.map((m) => {
                const active = melodyDoubleMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMelodyDoubleMode(m.id)}
                    title={m.hint}
                    style={active ? { backgroundColor: color, color: contrastText } : undefined}
                    className={`px-2 [@media(max-height:540px)]:px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded text-[10px] [@media(max-height:540px)]:text-[9px] transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'font-bold' : 'font-semibold text-[#475569] hover:text-[#17212E]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          )}
          {isStylo && (
            <span className="text-[10px] font-semibold text-[#17212E] hidden sm:inline landscape-hide">
              Glissez votre doigt sur les touches pour l&apos;effet Stylophone
            </span>
          )}
          {isSampler && (
            <span className="text-[10px] font-medium text-[#475569] hidden sm:inline landscape-hide">
              Cliquez sur une case vide pour enregistrer au micro ou importer un son
            </span>
          )}
        </div>

        <div className="flex-1 min-h-[48px] sm:min-h-0 flex items-stretch gap-1.5 [@media(max-height:540px)]:gap-1 overflow-hidden">
          {!isDrums && !isTechno && !isSampler && (
            <div className="w-11 [@media(max-height:540px)]:w-9 shrink-0 min-h-0 overflow-hidden bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl [@media(max-height:540px)]:rounded-lg p-1 [@media(max-height:540px)]:p-0.5 flex flex-col items-center justify-between gap-0.5">
              <button
                type="button"
                onClick={() => onChangeOctave(1)}
                disabled={octaveShift >= 1}
                title="Plus aigu (touche X)"
                aria-label="Monter d'une octave (plus aigu)"
                className="w-full flex-1 min-h-0 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#C2CFD9] disabled:opacity-35 flex items-center justify-center gap-0.5 text-[#17212E] transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronUp className="w-3 h-3 shrink-0" />
                <span className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold text-[#475569] leading-none">
                  X
                </span>
              </button>
              <div className="text-center shrink-0">
                <div className="text-[8px] text-[#475569] font-bold leading-none landscape-hide">
                  Octave
                </div>
                <div
                  className="font-mono-tabular text-[10px] font-bold px-1 rounded leading-tight"
                  style={{ backgroundColor: color, color: contrastText }}
                >
                  {octaveShift > 0 ? `+${octaveShift}` : octaveShift}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChangeOctave(-1)}
                disabled={octaveShift <= -1}
                title={`Plus grave (touche ${keyboardLayout === 'qwerty' ? 'Z' : 'W'})`}
                aria-label="Descendre d'une octave (plus grave)"
                className="w-full flex-1 min-h-0 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#C2CFD9] disabled:opacity-35 flex items-center justify-center gap-0.5 text-[#17212E] transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronDown className="w-3 h-3 shrink-0" />
                <span className="mobile-hide-kbd font-mono-tabular text-[8px] font-bold text-[#475569] leading-none">
                  {keyboardLayout === 'qwerty' ? 'Z' : 'W'}
                </span>
              </button>
            </div>
          )}

          <div
            className="flex-1 min-h-0 grid grid-cols-4 sm:grid-cols-8 [@media(max-height:540px)]:grid-cols-8 gap-1.5 [@media(max-height:540px)]:gap-1 touch-none overflow-hidden"
            onPointerMove={handleMelodyPointerMove}
            onPointerUp={() => {
              if (lastGlissandoIdx.current !== null) {
                const slot = scale.melody[lastGlissandoIdx.current];
                if (slot) onReleaseMelody(slot);
              }
              pointerDownOnMelody.current = false;
              lastGlissandoIdx.current = null;
            }}
            onPointerCancel={() => {
              if (lastGlissandoIdx.current !== null) {
                const slot = scale.melody[lastGlissandoIdx.current];
                if (slot) onReleaseMelody(slot);
              }
              pointerDownOnMelody.current = false;
              lastGlissandoIdx.current = null;
            }}
          >
            {isSampler
              ? CUSTOM_SAMPLE_SLOTS.map((slot) => {
                  const meta = customSamples[slot.id];
                  const isPressed = pressedCodes.has(slot.code);
                  const keyLegend = keyboardLayout === 'qwerty' ? slot.qwertyLabel : slot.azertyLabel;

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        if (meta) {
                          onTriggerCustomSample(slot.id, slot.code);
                        } else {
                          onOpenSampleStudio();
                        }
                      }}
                      style={
                        isPressed
                          ? {
                              backgroundColor: color,
                              borderColor: '#17212E',
                              color: contrastText,
                              boxShadow: `0 0 16px ${color}66`,
                            }
                          : meta
                            ? {
                                backgroundColor: '#EFF3F7',
                                backgroundImage: `linear-gradient(180deg, ${color}24 0%, ${color}08 100%)`,
                                borderColor: color,
                              }
                            : {
                                backgroundColor: '#E6ECF2',
                                borderColor: '#BDCAD7',
                              }
                      }
                      className={`min-h-0 overflow-hidden rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:p-1 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                        isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                      } ${!meta ? 'border-dashed' : ''}`}
                    >
                      <span
                        style={
                          isPressed
                            ? { backgroundColor: pressedBadgeBg, color: contrastText }
                            : meta
                              ? { backgroundColor: color, color: contrastText }
                              : { backgroundColor: '#CBD5E1', color: '#334155' }
                        }
                        className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded w-fit"
                      >
                        {keyLegend}
                      </span>

                      <div className="mt-auto min-w-0">
                        <div className="text-xs [@media(max-height:540px)]:text-[11px] font-bold leading-tight truncate">
                          {meta ? meta.name : 'Ajouter…'}
                        </div>
                        <div
                          className={`font-mono-tabular text-[9px] truncate landscape-hide ${
                            isPressed ? 'opacity-85' : 'text-[#475569]'
                          }`}
                        >
                          {meta ? `${meta.durationSec.toFixed(1)}s` : 'Micro / MP3'}
                        </div>
                      </div>
                    </button>
                  );
                })
              : isDrums || isTechno
                ? (isTechno ? TECHNO_PADS : DRUM_PADS).map((pad) => {
                    const isPressed = pressedCodes.has(pad.code);
                    const keyLegend = keyboardLayout === 'qwerty' ? pad.qwertyLabel : pad.azertyLabel;

                    return (
                      <button
                        key={pad.id}
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          if (isTechno) {
                            onTriggerTechno(pad.id as TechnoPadId, pad.code);
                          } else {
                            onTriggerDrum(pad.id as DrumPadId, pad.code);
                          }
                        }}
                        style={
                          isPressed
                            ? {
                                backgroundColor: color,
                                borderColor: '#17212E',
                                color: contrastText,
                                boxShadow: `0 0 16px ${color}66`,
                              }
                            : {
                                backgroundColor: '#EFF3F7',
                                backgroundImage: `linear-gradient(180deg, ${color}14 0%, ${color}05 100%)`,
                                borderColor: `${color}66`,
                              }
                        }
                        className={`min-h-0 overflow-hidden rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:p-1 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                          isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                        }`}
                      >
                        <span
                          style={
                            isPressed
                              ? { backgroundColor: pressedBadgeBg, color: contrastText }
                              : { backgroundColor: color, color: contrastText }
                          }
                          className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded w-fit"
                        >
                          {keyLegend}
                        </span>

                        <div className="min-w-0">
                          <div className="text-xs [@media(max-height:540px)]:text-[11px] font-bold leading-tight truncate">
                            {pad.shortName}
                          </div>
                          <div
                            className={`text-[10px] hidden md:block landscape-hide truncate ${
                              isPressed ? 'opacity-85' : 'text-[#475569]'
                            }`}
                          >
                            {pad.name}
                          </div>
                        </div>
                      </button>
                    );
                  })
                : scale.melody.map((slot, index) => {
                    const isPressed = pressedCodes.has(slot.code);
                    const keyLegend = keyboardLayout === 'qwerty' ? slot.qwertyLabel : slot.azertyLabel;
                    const resolvedMel = resolveMelodyDoubleNotes(
                      slot,
                      scale,
                      activeInstrument,
                      octaveShift,
                      melodyDoubleMode
                    );
                    const transposed = resolvedMel.finalNotes[0];
                    const isRoot = slot.degree === 1 || slot.degree === 8;
                    const guideBadge = realInstrumentView
                      ? getMelodyKeyGuideBadge(transposed, realInstrumentView)
                      : null;

                    return (
                      <button
                        key={slot.code}
                        type="button"
                        data-melody-index={index}
                        title={guideBadge ? guideBadge.tooltip : undefined}
                        onMouseEnter={() => {
                          if (realInstrumentView && onHoverGuideCue) {
                            onHoverGuideCue(resolvedMel.finalNotes, null);
                          }
                        }}
                        onMouseLeave={() => {
                          if (realInstrumentView && onHoverGuideCue) {
                            onHoverGuideCue([], null);
                          }
                        }}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          pointerDownOnMelody.current = true;
                          lastGlissandoIdx.current = index;
                          onPressMelody(slot);
                        }}
                        onPointerUp={() => {
                          pointerDownOnMelody.current = false;
                          lastGlissandoIdx.current = null;
                          onReleaseMelody(slot);
                        }}
                        onPointerLeave={() => {
                          if (!pointerDownOnMelody.current) {
                            onReleaseMelody(slot);
                          }
                        }}
                        style={
                          isPressed
                            ? {
                                backgroundColor: color,
                                borderColor: '#17212E',
                                color: contrastText,
                                boxShadow: `0 0 18px ${color}66`,
                              }
                            : {
                                backgroundColor: '#EFF3F7',
                                backgroundImage: isRoot
                                  ? `linear-gradient(180deg, ${color}2B 0%, ${color}12 100%)`
                                  : `linear-gradient(180deg, ${color}12 0%, ${color}04 100%)`,
                                borderColor: isRoot ? color : `${color}55`,
                              }
                        }
                        className={`min-h-0 overflow-hidden rounded-xl [@media(max-height:540px)]:rounded-lg border p-2 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-1 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                          isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5 w-full">
                          <span
                            style={
                              isPressed
                                ? { backgroundColor: pressedBadgeBg, color: contrastText }
                                : { backgroundColor: color, color: contrastText }
                            }
                            className="font-mono-tabular text-[11px] [@media(max-height:540px)]:text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded w-fit shrink-0"
                          >
                            {keyLegend}
                          </span>
                          <span
                            className={`${
                              guideBadge ? 'inline' : 'hidden [@media(max-height:540px)]:inline'
                            } font-mono-tabular text-[9px] font-bold truncate ${
                              isPressed
                                ? 'opacity-95'
                                : guideBadge
                                  ? 'text-[#92400E]'
                                  : 'text-[#475569]'
                            }`}
                          >
                            {guideBadge ? guideBadge.compact : transposed}
                          </span>
                        </div>

                        <div className="mt-auto min-w-0">
                          <div className="text-sm sm:text-lg [@media(max-height:540px)]:text-sm font-bold leading-none">
                            {getMelodyPrimaryLabel(slot, noteNotation)}
                          </div>
                          <div
                            className={`font-mono-tabular text-[10px] mt-0.5 truncate landscape-hide ${
                              isPressed ? 'opacity-85' : 'text-[#475569]'
                            }`}
                          >
                            {guideBadge
                              ? `${transposed} · ${guideBadge.compact}`
                              : getMelodySecondaryLabel(slot, transposed, noteNotation)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
          </div>
        </div>
      </div>
    </section>
  );
};
