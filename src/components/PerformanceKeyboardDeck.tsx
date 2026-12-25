import React, { useRef } from 'react';
import { ChevronDown, ChevronUp, Mic } from 'lucide-react';
import {
  ARP_MODES,
  CHORD_KEY_SLOTS,
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  getContrastText,
  getInstrumentById,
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
  MelodySlot,
  ScaleDefinition,
} from '../types/music';

interface PerformanceKeyboardDeckProps {
  scale: ScaleDefinition;
  activeInstrument: InstrumentId;
  keyboardLayout: KeyboardLayout;
  octaveShift: number;
  onChangeOctave: (delta: number) => void;
  arpMode: ArpMode;
  onChangeArpMode: (mode: ArpMode) => void;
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
}

const DRUM_COMBO_PADS = [
  { label: 'Base rythme', sub: 'Grosse c. + Charley' },
  { label: 'Temps fort', sub: 'Caisse cl. + Claq.' },
  { label: 'Double basse', sub: 'Grosse c. + Tom' },
  { label: 'Charley double', sub: 'Fermé + Ouvert' },
  { label: 'Descente toms', sub: 'Aigu + Grave' },
  { label: 'Accent percu', sub: 'Percu + Claq.' },
];

const SAMPLER_SPEED_PRESETS = [
  { label: 'Normal ×1', sub: 'Voix originale', rate: 1 },
  { label: 'Aigu +', sub: 'Plus vif (×1.25)', rate: 1.25 },
  { label: 'Très aigu', sub: 'Effet cartoon (×1.5)', rate: 1.5 },
  { label: 'Grave -', sub: 'Plus profond (×0.8)', rate: 0.8 },
  { label: 'Très grave', sub: 'Ralenti (×0.62)', rate: 0.62 },
];

export const PerformanceKeyboardDeck: React.FC<PerformanceKeyboardDeckProps> = ({
  scale,
  activeInstrument,
  keyboardLayout,
  octaveShift,
  onChangeOctave,
  arpMode,
  onChangeArpMode,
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
}) => {
  const isDrums = activeInstrument === 'drums';
  const isSampler = activeInstrument === 'sampler';
  const isStylo = activeInstrument === 'stylophone';
  const instInfo = getInstrumentById(activeInstrument);
  const color = instInfo.accentColor;
  const contrastText = getContrastText(color);
  const pressedBadgeBg =
    contrastText === '#17212E' ? 'rgba(23, 33, 46, 0.16)' : 'rgba(255, 255, 255, 0.22)';

  const lastGlissandoIdx = useRef<number | null>(null);
  const pointerDownOnMelody = useRef(false);

  const chordKeysText = keyboardLayout === 'qwerty' ? 'Q W E R T Y' : 'A Z E R T Y';
  const melodyKeysText = keyboardLayout === 'qwerty' ? 'A S D F G H J K' : 'Q S D F G H J K';

  const handleMelodyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownOnMelody.current || isDrums || isSampler) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const btn = el?.closest('[data-melody-index]') as HTMLElement | null;
    if (!btn) return;
    const idx = Number(btn.dataset.melodyIndex);
    if (!Number.isNaN(idx) && idx !== lastGlissandoIdx.current) {
      if (lastGlissandoIdx.current !== null && !isStylo) {
        const prevSlot = scale.melody[lastGlissandoIdx.current];
        if (prevSlot) onReleaseMelody(prevSlot);
      }
      lastGlissandoIdx.current = idx;
      const slot = scale.melody[idx];
      if (slot) {
        onPressMelody(slot);
      }
    }
  };

  return (
    <section
      aria-label="Clavier pour jouer les accords et la mélodie"
      className="flex-1 min-h-0 flex flex-col gap-1.5 [@media(max-height:500px)]:gap-1"
    >
      {/* Ligne du haut : 6 Accords (ou Rythmes doubles / Effets vitesse Bruitages) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1 [@media(max-height:500px)]:gap-0.5">
        <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
          <span className="text-[11px] font-bold text-[#334155] flex items-center gap-1.5">
            <span>
              {isDrums
                ? `3. Rythmes doubles (${chordKeysText})`
                : isSampler
                  ? `3. Effet de vitesse & Micro (${chordKeysText})`
                  : `3. Accords faciles (${chordKeysText})`}
            </span>
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-bold"
              style={{ backgroundColor: color, color: contrastText }}
            >
              {instInfo.name}
            </span>
          </span>

          {/* Mode Arpégiateur / Rythme automatique pour les accords (touche V) */}
          {!isDrums && !isSampler && (
            <div
              className="flex items-center gap-1 bg-[#E6ECF2] p-0.5 rounded-lg border border-[#BDCAD7]"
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
                    className={`px-2 py-0.5 rounded text-[10px] sm:text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'font-bold' : 'font-semibold text-[#475569] hover:text-[#17212E]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                V
              </kbd>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-6 gap-1.5 sm:gap-2">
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
                      className="rounded-xl border p-2 flex flex-col justify-between text-left transition-all duration-75 cursor-pointer shadow-xs hover:brightness-95"
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          style={{ backgroundColor: pressedBadgeBg, color: contrastText }}
                          className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md"
                        >
                          {keyLegend}
                        </span>
                        <Mic className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs sm:text-sm font-bold leading-tight">
                          Enregistrer / Importer
                        </div>
                        <div className="text-[10px] opacity-85 hidden sm:block">
                          Ouvrir le studio micro
                        </div>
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
                    className={`rounded-xl border p-2 flex flex-col justify-between text-left transition-all duration-75 cursor-pointer shadow-xs ${
                      isSelected ? '' : 'text-[#17212E] hover:brightness-[0.97]'
                    }`}
                  >
                    <span
                      style={
                        isSelected
                          ? { backgroundColor: pressedBadgeBg, color: contrastText }
                          : { backgroundColor: color, color: contrastText }
                      }
                      className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md w-fit"
                    >
                      {keyLegend}
                    </span>
                    <div>
                      <div className="text-xs sm:text-sm font-bold leading-tight truncate">
                        {preset.label}
                      </div>
                      <div className="text-[10px] opacity-80 truncate hidden sm:block">
                        {preset.sub}
                      </div>
                    </div>
                  </button>
                );
              })
            : isDrums
              ? CHORD_KEY_SLOTS.map((slot, index) => {
                  const combo = DRUM_COMBO_PADS[index];
                  const isPressed = pressedCodes.has(slot.code);
                  const keyLegend = keyboardLayout === 'qwerty' ? slot.qwerty : slot.azerty;

                  return (
                    <button
                      key={slot.code}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        onTriggerDrumCombo(index, slot.code);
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
                      className={`relative rounded-xl border p-2 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                        isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                      }`}
                    >
                      <span
                        style={
                          isPressed
                            ? { backgroundColor: pressedBadgeBg, color: contrastText }
                            : { backgroundColor: color, color: contrastText }
                        }
                        className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md w-fit"
                      >
                        {keyLegend}
                      </span>

                      <div>
                        <div className="text-xs sm:text-sm font-bold leading-tight truncate">
                          {combo.label}
                        </div>
                        <div className="text-[10px] opacity-80 truncate hidden sm:block">
                          {combo.sub}
                        </div>
                      </div>
                    </button>
                  );
                })
              : scale.chords.map((chord) => {
                  const isPressed = pressedCodes.has(chord.code);
                  const keyLegend = keyboardLayout === 'qwerty' ? chord.qwertyLabel : chord.azertyLabel;

                  return (
                    <button
                      key={chord.code}
                      type="button"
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
                      className={`relative rounded-xl border p-2 sm:p-2.5 [@media(max-height:500px)]:p-1.5 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                        isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                      }`}
                    >
                      <span
                        style={
                          isPressed
                            ? { backgroundColor: pressedBadgeBg, color: contrastText }
                            : { backgroundColor: color, color: contrastText }
                        }
                        className="font-mono-tabular text-[11px] [@media(max-height:500px)]:text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:500px)]:py-0 rounded-md w-fit"
                      >
                        {keyLegend}
                      </span>

                      <div className="mt-auto">
                        <div className="font-mono-tabular text-lg sm:text-2xl [@media(max-height:500px)]:text-base font-bold tracking-tight leading-none">
                          {chord.symbol}
                        </div>
                        <div
                          className={`text-[11px] sm:text-xs [@media(max-height:500px)]:text-[10px] font-medium mt-0.5 truncate ${
                            isPressed ? 'opacity-85' : 'text-[#475569]'
                          }`}
                        >
                          {chord.shortFrench}
                        </div>
                      </div>
                    </button>
                  );
                })}
        </div>
      </div>

      {/* Ligne du bas : 8 Notes de Mélodie (ou 8 Batterie / 8 Bruitages enregistrés) */}
      <div className="flex-[1.15] min-h-0 flex flex-col gap-1 [@media(max-height:500px)]:gap-0.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold text-[#334155]">
            {isDrums
              ? `4. Batterie (${melodyKeysText})`
              : isSampler
                ? `4. Vos 8 bruitages & extraits (${melodyKeysText})`
                : `4. Mélodie note par note (${melodyKeysText})`}
          </span>
          {isStylo && (
            <span className="text-[11px] font-semibold text-[#17212E] hidden sm:inline">
              Glissez votre doigt sur les touches pour l&apos;effet Stylophone
            </span>
          )}
          {isSampler && (
            <span className="text-[11px] font-medium text-[#475569] hidden sm:inline">
              Cliquez sur une case vide pour enregistrer au micro ou importer un son
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 flex items-stretch gap-1.5 sm:gap-2">
          {!isDrums && !isSampler && (
            <div className="w-12 sm:w-14 shrink-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl p-1 flex flex-col items-center justify-between">
              <button
                type="button"
                onClick={() => onChangeOctave(1)}
                disabled={octaveShift >= 1}
                title="Plus aigu (touche X)"
                aria-label="Monter d'une octave (plus aigu)"
                className="w-full flex-1 rounded-lg bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#C2CFD9] disabled:opacity-35 flex flex-col items-center justify-center text-[#17212E] transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span className="font-mono-tabular text-[8px] font-bold text-[#475569] leading-none">
                  X
                </span>
              </button>
              <div className="py-0.5 text-center">
                <div className="text-[9px] text-[#475569] font-bold leading-none">Octave</div>
                <div
                  className="font-mono-tabular text-xs font-bold mt-0.5 px-1.5 rounded"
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
                className="w-full flex-1 rounded-lg bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#C2CFD9] disabled:opacity-35 flex flex-col items-center justify-center text-[#17212E] transition-colors cursor-pointer disabled:cursor-default"
              >
                <span className="font-mono-tabular text-[8px] font-bold text-[#475569] leading-none">
                  {keyboardLayout === 'qwerty' ? 'Z' : 'W'}
                </span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div
            className="flex-1 grid grid-cols-8 gap-1.5 sm:gap-2 touch-none"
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
                      className={`rounded-xl border p-2 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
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
                        className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md w-fit"
                      >
                        {keyLegend}
                      </span>

                      <div className="mt-auto">
                        <div className="text-xs sm:text-sm font-bold leading-tight truncate">
                          {meta ? meta.name : 'Ajouter…'}
                        </div>
                        <div
                          className={`font-mono-tabular text-[10px] truncate mt-0.5 ${
                            isPressed ? 'opacity-85' : 'text-[#475569]'
                          }`}
                        >
                          {meta ? `${meta.durationSec.toFixed(1)}s` : 'Micro / MP3'}
                        </div>
                      </div>
                    </button>
                  );
                })
              : isDrums
                ? DRUM_PADS.map((pad) => {
                    const isPressed = pressedCodes.has(pad.code);
                    const keyLegend = keyboardLayout === 'qwerty' ? pad.qwertyLabel : pad.azertyLabel;

                    return (
                      <button
                        key={pad.id}
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          onTriggerDrum(pad.id, pad.code);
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
                        className={`rounded-xl border p-2 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                          isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                        }`}
                      >
                        <span
                          style={
                            isPressed
                              ? { backgroundColor: pressedBadgeBg, color: contrastText }
                              : { backgroundColor: color, color: contrastText }
                          }
                          className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md w-fit"
                        >
                          {keyLegend}
                        </span>

                        <div>
                          <div className="text-xs sm:text-sm font-bold leading-tight truncate">
                            {pad.shortName}
                          </div>
                          <div
                            className={`text-[10px] hidden md:block truncate ${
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
                    const transposed = transposeNote(
                      slot.note,
                      octaveShift + (instInfo.octaveOffset ?? 0)
                    );
                    const isRoot = slot.degree === 1 || slot.degree === 8;

                    return (
                      <button
                        key={slot.code}
                        type="button"
                        data-melody-index={index}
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
                        className={`rounded-xl border p-2 [@media(max-height:500px)]:p-1.5 flex flex-col justify-between text-left transition-all duration-75 select-none touch-none cursor-pointer shadow-xs ${
                          isPressed ? 'translate-y-0.5' : 'text-[#17212E] hover:brightness-[0.97]'
                        }`}
                      >
                        <span
                          style={
                            isPressed
                              ? { backgroundColor: pressedBadgeBg, color: contrastText }
                              : { backgroundColor: color, color: contrastText }
                          }
                          className="font-mono-tabular text-[11px] [@media(max-height:500px)]:text-[10px] font-bold px-1.5 py-0.5 [@media(max-height:500px)]:py-0 rounded-md w-fit"
                        >
                          {keyLegend}
                        </span>

                        <div className="mt-auto">
                          <div className="text-sm sm:text-lg [@media(max-height:500px)]:text-sm font-bold leading-none">
                            {slot.frenchLabel}
                          </div>
                          <div
                            className={`font-mono-tabular text-[10px] sm:text-[11px] [@media(max-height:500px)]:text-[9px] mt-0.5 ${
                              isPressed ? 'opacity-85' : 'text-[#475569]'
                            }`}
                          >
                            {transposed}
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
