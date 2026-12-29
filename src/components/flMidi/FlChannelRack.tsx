import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Piano,
  Plus,
  Sliders,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  CUSTOM_SAMPLE_SLOTS,
  DRUM_PADS,
  getInstrumentById,
  INSTRUMENTS,
  TECHNO_PADS,
  transposeNote,
} from '../../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  InstrumentId,
  LooperNoteEvent,
  ScaleDefinition,
  SectionId,
} from '../../types/music';
import {
  durationToSteps,
  FL_STEPS,
  getPadRowsForInstrument,
  makeSingleNoteEvent,
  noteToMidi,
} from './flMidiHelpers';

interface FlChannelRackProps {
  channelIds: InstrumentId[];
  activeInstrument: InstrumentId;
  activeSection: SectionId;
  scale: ScaleDefinition;
  events: LooperNoteEvent[];
  currentStep: number;
  isPlaying: boolean;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  trackVolumes: Partial<Record<InstrumentId, number>>;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  onSelectInstrument: (id: InstrumentId) => void;
  onOpenPianoRoll: (id: InstrumentId) => void;
  onOpenTrackFx: (id: InstrumentId) => void;
  onOpenAddInstrument: () => void;
  onToggleMute: (id: InstrumentId) => void;
  onSoloTrack: (id: InstrumentId) => void;
  onChangeVolume: (id: InstrumentId, volume: number) => void;
  onAddEvent: (ev: Omit<LooperNoteEvent, 'id'>) => string;
  onDeleteEvent: (id: string) => void;
  onBatchUpdateEvents: (updater: (prev: LooperNoteEvent[]) => LooperNoteEvent[]) => void;
  onClearTrack: (id: InstrumentId) => void;
  onPreviewEvent: (ev: LooperNoteEvent) => void;
  onOpenTablature?: (id: InstrumentId) => void;
  onReassignTrackInstrument?: (fromId: InstrumentId, toId: InstrumentId) => void;
  onHint: (msg: string) => void;
}

export const FlChannelRack: React.FC<FlChannelRackProps> = ({
  channelIds,
  activeInstrument,
  activeSection,
  scale,
  events,
  currentStep,
  isPlaying,
  mutedTracks,
  trackVolumes,
  customSamples,
  onSelectInstrument,
  onOpenPianoRoll,
  onOpenTrackFx,
  onOpenAddInstrument,
  onToggleMute,
  onSoloTrack,
  onChangeVolume,
  onAddEvent,
  onDeleteEvent,
  onBatchUpdateEvents,
  onClearTrack,
  onPreviewEvent,
  onOpenTablature,
  onReassignTrackInstrument,
  onHint,
}) => {
  const [expandedPadChannels, setExpandedPadChannels] = useState<Partial<Record<InstrumentId, boolean>>>({
    drums: true,
    techno_kick: true,
  });
  const [forceStepView, setForceStepView] = useState<Partial<Record<InstrumentId, boolean>>>({});
  const [openFillMenu, setOpenFillMenu] = useState<InstrumentId | null>(null);

  // Drag paint state for FL Studio step buttons (left-drag = paint, right-drag = erase)
  const paintModeRef = useRef<'add' | 'remove' | null>(null);
  const paintRowKeyRef = useRef<string | null>(null);

  const isAnySolo = useMemo(() => {
    const unmuted = channelIds.filter((id) => !mutedTracks[id]);
    return unmuted.length === 1 && channelIds.length > 1;
  }, [channelIds, mutedTracks]);

  const buildDefaultEventForChannel = (
    instId: InstrumentId,
    step: number,
    padId?: string
  ): Omit<LooperNoteEvent, 'id'> => {
    const cfg = getInstrumentById(instId);

    if (instId === 'drums') {
      const targetId = padId ?? 'kick';
      const pad = DRUM_PADS.find((p) => p.id === targetId) ?? DRUM_PADS[0];
      return {
        step,
        section: activeSection,
        instrument: 'drums',
        type: 'drum',
        notes: [pad.id],
        label: pad.shortName,
        fullLabel: pad.name,
        duration: '16n',
        velocity: 0.86,
      };
    }

    if (instId === 'techno_kick') {
      const targetId = padId ?? 'kick909';
      const pad = TECHNO_PADS.find((p) => p.id === targetId) ?? TECHNO_PADS[0];
      return {
        step,
        section: activeSection,
        instrument: 'techno_kick',
        type: 'techno',
        notes: [pad.id],
        label: pad.shortName,
        fullLabel: pad.name,
        duration: '16n',
        velocity: 0.9,
      };
    }

    if (instId === 'sampler') {
      const targetId = (padId as CustomSampleId) ?? CUSTOM_SAMPLE_SLOTS[0].id;
      const slot = CUSTOM_SAMPLE_SLOTS.find((s) => s.id === targetId) ?? CUSTOM_SAMPLE_SLOTS[0];
      const name = customSamples[slot.id]?.name ?? slot.defaultName;
      return {
        step,
        section: activeSection,
        instrument: 'sampler',
        type: 'sample',
        notes: [slot.id],
        label: name,
        fullLabel: name,
        duration: '4n',
        velocity: 0.85,
      };
    }

    // Melodic channel: root note of active scale (with instrument octave offset)
    const rootNote = transposeNote(scale.melody[0]?.note ?? 'C4', cfg.octaveOffset ?? 0);
    const midi = noteToMidi(rootNote) ?? 60;
    return makeSingleNoteEvent(
      instId,
      activeSection,
      step,
      midi,
      cfg.sustained ? '4n' : '8n',
      0.82
    );
  };

  const applyStepAction = (
    instId: InstrumentId,
    step: number,
    mode: 'add' | 'remove',
    padId?: string
  ) => {
    const matching = events.filter((ev) => {
      if (ev.instrument !== instId || ev.step !== step) return false;
      if (padId) return ev.notes[0] === padId;
      return true;
    });

    if (mode === 'remove') {
      if (matching.length === 0) return;
      matching.forEach((ev) => onDeleteEvent(ev.id));
    } else {
      if (matching.length > 0) return;
      const payload = buildDefaultEventForChannel(instId, step, padId);
      const id = onAddEvent(payload);
      onPreviewEvent({ ...payload, id });
    }
  };

  const handleStepPointerDown = (
    e: React.PointerEvent,
    instId: InstrumentId,
    step: number,
    isActive: boolean,
    padId?: string
  ) => {
    e.preventDefault();
    const isRight = e.button === 2;
    const mode: 'add' | 'remove' = isRight ? 'remove' : isActive ? 'remove' : 'add';
    paintModeRef.current = mode;
    paintRowKeyRef.current = `${instId}:${padId ?? 'main'}`;
    onSelectInstrument(instId);
    applyStepAction(instId, step, mode, padId);
  };

  const handleStepPointerEnter = (
    instId: InstrumentId,
    step: number,
    padId?: string
  ) => {
    if (!paintModeRef.current) return;
    if (paintRowKeyRef.current !== `${instId}:${padId ?? 'main'}`) return;
    applyStepAction(instId, step, paintModeRef.current, padId);
  };

  const handlePointerUpGlobal = () => {
    paintModeRef.current = null;
    paintRowKeyRef.current = null;
  };

  const handleFillEachN = (instId: InstrumentId, everyN: 2 | 4 | 8, padId?: string) => {
    setOpenFillMenu(null);
    onBatchUpdateEvents((prev) => {
      const kept = prev.filter((ev) => {
        const sec = ev.section ?? 'A';
        if (sec !== activeSection || ev.instrument !== instId) return true;
        if (padId && ev.notes[0] !== padId) return true;
        return false;
      });
      const added: LooperNoteEvent[] = [];
      for (let s = 0; s < 16; s += everyN) {
        const base = buildDefaultEventForChannel(instId, s, padId);
        added.push({
          ...base,
          id: `fl-fill-${Date.now()}-${s}-${Math.random().toString(36).slice(2, 5)}`,
        });
      }
      return [...kept, ...added];
    });
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col bg-[#1E232A] text-[#E6EDF5] select-none overflow-hidden"
      onPointerUp={handlePointerUpGlobal}
      onPointerLeave={handlePointerUpGlobal}
    >
      {/* En-tête Channel Rack */}
      <div className="shrink-0 px-3 py-1.5 bg-[#252B34] border-b border-[#343E4B] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-[#F1F5F9]">Channel Rack</span>
          <span className="text-[#8B9BB0]">·</span>
          <span className="text-[#9AA9BC] text-[11px]">
            Section <strong className="text-[#FF8A1E]">{activeSection}</strong> · 16 pas (4 temps)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenAddInstrument}
            onMouseEnter={() => onHint('Ajouter un nouvel instrument parmi les 30 sons du studio')}
            className="h-7 px-2.5 rounded bg-[#323B47] hover:bg-[#3E4958] border border-[#495668] text-[#E6EDF5] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#FF8A1E]" />
            <span>Ajouter un instrument</span>
          </button>
        </div>
      </div>

      {/* Corps du Channel Rack */}
      <div className="flex-1 min-h-0 overflow-auto p-2.5">
        <div className="min-w-[780px] space-y-1.5">
          {/* Règle des 16 pas en haut */}
          <div className="grid grid-cols-[270px_1fr_112px] gap-2 items-center px-1.5 pb-1 border-b border-[#2D3540]">
            <div className="flex items-center justify-between text-[10px] font-semibold text-[#7E8FA5] pr-1">
              <span>Muet · Vol · Instrument</span>
              <span>Solo / FX</span>
            </div>
            <div className="grid grid-cols-16 gap-1">
              {FL_STEPS.map((step) => {
                const isHead = isPlaying && currentStep === step;
                const beatNum = Math.floor(step / 4) + 1;
                const isBeatStart = step % 4 === 0;
                return (
                  <div
                    key={step}
                    className={`h-5 rounded-sm flex items-center justify-center font-mono-tabular text-[10px] font-bold transition-colors ${
                      isHead
                        ? 'bg-[#FF8A1E] text-[#171B20]'
                        : isBeatStart
                          ? 'bg-[#2E3642] text-[#CBD5E1]'
                          : 'text-[#6C7B90]'
                    }`}
                  >
                    {isBeatStart ? `${beatNum}.1` : (step % 4) + 1}
                  </div>
                );
              })}
            </div>
            <div className="text-[10px] font-semibold text-[#7E8FA5] text-right pr-1">
              Actions
            </div>
          </div>

          {/* Liste des pistes / canaux */}
          {channelIds.map((instId) => {
            const cfg = getInstrumentById(instId);
            const isSelected = instId === activeInstrument;
            const isMuted = Boolean(mutedTracks[instId]);
            const isSoloed = isAnySolo && !isMuted;
            const vol = trackVolumes[instId] ?? 80;
            const instEvents = events.filter((e) => e.instrument === instId);
            const padRows = getPadRowsForInstrument(instId, customSamples);
            const isExpandedPads = Boolean(padRows && expandedPadChannels[instId]);

            // Detect if melodic channel has rich Piano Roll data (chords or multiple pitches or long notes)
            const uniquePitches = new Set(instEvents.flatMap((e) => e.notes));
            const hasLongOrPoly =
              !padRows &&
              instEvents.length > 0 &&
              (uniquePitches.size > 1 ||
                instEvents.some((e) => e.type === 'chord' || durationToSteps(e.duration) > 2));
            const showMiniPianoRoll = hasLongOrPoly && !forceStepView[instId];

            return (
              <div
                key={instId}
                className={`rounded-md border transition-colors ${
                  isSelected
                    ? 'bg-[#252C36] border-[#4B5B70]'
                    : 'bg-[#20262E] border-[#2C3440] hover:border-[#394454]'
                }`}
              >
                {/* Ligne principale du canal FL Studio */}
                <div className="grid grid-cols-[270px_1fr_112px] gap-2 items-center px-1.5 py-1.5">
                  {/* Gauche : LED Mute, Volume, Bouton Channel FL, Solo & FX */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    {/* LED Mute verte façon FL Studio */}
                    <button
                      type="button"
                      onClick={() => onToggleMute(instId)}
                      onMouseEnter={() =>
                        onHint(
                          isMuted
                            ? `Réactiver ${cfg.shortName}`
                            : `Couper le son de ${cfg.shortName} (Muet)`
                        )
                      }
                      aria-label={isMuted ? `Réactiver ${cfg.shortName}` : `Muet ${cfg.shortName}`}
                      className={`w-4 h-7 rounded-sm border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isMuted
                          ? 'bg-[#171B20] border-[#323B47]'
                          : 'bg-[#1D2D24] border-[#38A169]/60'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isMuted ? 'bg-[#3C4654]' : 'bg-[#6EE7B7] shadow-[0_0_6px_#34D399]'
                        }`}
                      />
                    </button>

                    {/* Mini fader volume FL */}
                    <div
                      className="w-14 shrink-0 flex flex-col items-center"
                      onMouseEnter={() => onHint(`Volume de ${cfg.shortName} : ${vol}%`)}
                    >
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={vol}
                        onChange={(e) => onChangeVolume(instId, Number(e.target.value))}
                        aria-label={`Volume ${cfg.shortName}`}
                        className="w-full h-1.5 accent-[#FF8A1E] cursor-pointer"
                      />
                      <span className="font-mono-tabular text-[9px] text-[#8A9AB0] leading-none mt-0.5">
                        {vol}%
                      </span>
                    </div>

                    {/* Bouton rectangulaire Channel FL Studio */}
                    <button
                      type="button"
                      onClick={() => onSelectInstrument(instId)}
                      onDoubleClick={() => onOpenPianoRoll(instId)}
                      onMouseEnter={() =>
                        onHint(
                          `Cliquer : sélectionner ${cfg.name} · Double-clic : ouvrir le Piano Roll`
                        )
                      }
                      className={`flex-1 min-w-0 h-8 rounded border px-2 flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#364150] border-[#FF8A1E]/80 text-white'
                          : 'bg-[#2C3440] hover:bg-[#333D4B] border-[#3E4858] text-[#DCE4EE]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-4 rounded-xs shrink-0"
                          style={{ backgroundColor: cfg.accentColor }}
                        />
                        <span className="text-[11px] font-bold truncate">{cfg.shortName}</span>
                      </span>
                      <span className="font-mono-tabular text-[10px] text-[#8FA0B5] shrink-0">
                        {instEvents.length}
                      </span>
                    </button>

                    {/* Bouton Solo + FX */}
                    <button
                      type="button"
                      onClick={() => onSoloTrack(instId)}
                      onMouseEnter={() =>
                        onHint(
                          isSoloed
                            ? 'Désactiver le Solo (réécouter toutes les pistes)'
                            : `Écouter ${cfg.shortName} en Solo`
                        )
                      }
                      className={`w-6 h-7 rounded text-[10px] font-bold border cursor-pointer shrink-0 transition-colors ${
                        isSoloed
                          ? 'bg-[#FF8A1E] text-[#171B20] border-[#FF8A1E]'
                          : 'bg-[#262D37] hover:bg-[#323B47] text-[#94A3B8] border-[#3A4554]'
                      }`}
                      title="Solo"
                    >
                      S
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectInstrument(instId);
                        onOpenTrackFx(instId);
                      }}
                      onMouseEnter={() => onHint(`Effets sonores de ${cfg.shortName}`)}
                      className="w-6 h-7 rounded bg-[#262D37] hover:bg-[#323B47] text-[#94A3B8] hover:text-white border border-[#3A4554] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                      title="Effets de piste"
                    >
                      <Sliders className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Centre : 16 pas FL Studio OU Mini Piano Roll preview */}
                  {showMiniPianoRoll ? (
                    <div className="relative flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenPianoRoll(instId)}
                        onMouseEnter={() =>
                          onHint(
                            `Aperçu Piano Roll (${instEvents.length} notes) — Cliquer pour ouvrir et modifier`
                          )
                        }
                        className="relative flex-1 h-8 rounded bg-[#15191F] border border-[#364150] hover:border-[#7EE787]/70 overflow-hidden cursor-pointer"
                      >
                        {/* Repères de 4 temps */}
                        <div className="absolute inset-0 grid grid-cols-4 pointer-events-none">
                          {[0, 1, 2, 3].map((b) => (
                            <div
                              key={b}
                              className={`border-r border-[#242B35] last:border-r-0 ${
                                b % 2 === 1 ? 'bg-white/[0.02]' : ''
                              }`}
                            />
                          ))}
                        </div>
                        {/* Playhead miniature */}
                        {isPlaying && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-[#FF8A1E] pointer-events-none z-10"
                            style={{ left: `${(currentStep / 16) * 100}%` }}
                          />
                        )}
                        {/* Barres miniatures des notes */}
                        {instEvents.flatMap((ev) =>
                          ev.notes.map((n, idx) => {
                            const m = noteToMidi(n) ?? 60;
                            const normY = Math.max(0.08, Math.min(0.88, 1 - (m - 36) / 48));
                            const span = durationToSteps(ev.duration);
                            const widthPct = Math.min(100 - (ev.step / 16) * 100, (span / 16) * 100);
                            return (
                              <span
                                key={`${ev.id}-${idx}`}
                                className="absolute h-1 rounded-xs"
                                style={{
                                  left: `${(ev.step / 16) * 100}%`,
                                  width: `${Math.max(4.5, widthPct - 0.6)}%`,
                                  top: `${normY * 100}%`,
                                  backgroundColor: '#7EE787',
                                }}
                              />
                            );
                          })
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForceStepView((prev) => ({ ...prev, [instId]: true }))
                        }
                        title="Afficher les 16 boutons de pas"
                        className="h-8 px-1.5 rounded bg-[#262D37] hover:bg-[#323B47] border border-[#3A4554] text-[9px] font-bold text-[#94A3B8] hover:text-white cursor-pointer shrink-0"
                      >
                        16p
                      </button>
                    </div>
                  ) : (
                    <div
                      className="grid grid-cols-16 gap-1"
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      {FL_STEPS.map((step) => {
                        const cellEvs = instEvents.filter((ev) => ev.step === step);
                        const isActive = cellEvs.length > 0;
                        const isHead = isPlaying && currentStep === step;
                        const isOddGroup = Math.floor(step / 4) % 2 === 1;

                        return (
                          <button
                            key={step}
                            type="button"
                            onPointerDown={(e) =>
                              handleStepPointerDown(e, instId, step, isActive)
                            }
                            onPointerEnter={() => handleStepPointerEnter(instId, step)}
                            onMouseEnter={() =>
                              onHint(
                                `Temps ${step + 1} · Clic gauche : activer/couper · Glisser : peindre · Clic droit : effacer`
                              )
                            }
                            className={`relative h-8 rounded-[4px] border transition-colors cursor-pointer ${
                              isActive
                                ? isHead
                                  ? 'bg-[#FFE0B2] border-[#FF8A1E] shadow-[0_0_8px_rgba(255,138,30,0.65)]'
                                  : 'bg-[#DCE7F2] border-[#9BB0C7] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
                                : isOddGroup
                                  ? 'bg-[#4D3B40] hover:bg-[#5E484E] border-[#664F56]'
                                  : 'bg-[#3D4652] hover:bg-[#4B5665] border-[#525E6E]'
                            } ${isHead && !isActive ? 'ring-1 ring-[#FF8A1E]' : ''}`}
                          >
                            {isActive && (
                              <span
                                className="block mx-auto w-2.5 h-1 rounded-full"
                                style={{
                                  backgroundColor: isHead ? '#FF8A1E' : cfg.accentColor,
                                }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Droite : Piano Roll, Remplissage rapide FL, Déplier pads, Vider */}
                  <div className="relative flex items-center justify-end gap-1">
                    {padRows ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPadChannels((prev) => ({
                            ...prev,
                            [instId]: !prev[instId],
                          }))
                        }
                        onMouseEnter={() =>
                          onHint(
                            isExpandedPads
                              ? 'Replier les 8 pads de rythme'
                              : 'Déplier les 8 pads (Kick, Snare, Charley, Clap...)'
                          )
                        }
                        className={`w-6 h-7 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                          isExpandedPads
                            ? 'bg-[#364150] text-[#FF8A1E] border-[#FF8A1E]/60'
                            : 'bg-[#262D37] hover:bg-[#323B47] text-[#94A3B8] border-[#3A4554]'
                        }`}
                        title="Déplier les 8 pads"
                      >
                        {isExpandedPads ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenPianoRoll(instId)}
                        onMouseEnter={() => onHint(`Ouvrir le Piano Roll de ${cfg.shortName}`)}
                        className="w-6 h-7 rounded bg-[#262D37] hover:bg-[#2F4639] text-[#7EE787] border border-[#3A4554] hover:border-[#7EE787]/60 flex items-center justify-center cursor-pointer transition-colors"
                        title="Ouvrir Piano Roll"
                      >
                        <Piano className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Menu rapide FL : Fill each 2 / 4 / 8 steps & Changer d'instrument */}
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFillMenu((prev) => (prev === instId ? null : instId))
                      }
                      onMouseEnter={() =>
                        onHint('Options FL : remplir 2/4/8 pas ou changer l’instrument de cette piste')
                      }
                      className="w-6 h-7 rounded bg-[#262D37] hover:bg-[#323B47] text-[#E5C07B] border border-[#3A4554] flex items-center justify-center cursor-pointer transition-colors"
                      title="Remplir 2 / 4 / 8 pas ou changer d'instrument"
                    >
                      <Zap className="w-3 h-3" />
                    </button>

                    {onOpenTablature && (
                      <button
                        type="button"
                        onClick={() => onOpenTablature(instId)}
                        onMouseEnter={() =>
                          onHint(`Sortir la tablature de ${cfg.name}`)
                        }
                        className="w-6 h-7 rounded bg-[#262D37] hover:bg-[#2F3E4E] text-[#BAE6FD] border border-[#3A4554] flex items-center justify-center cursor-pointer transition-colors"
                        title={`Tablature · ${cfg.shortName}`}
                      >
                        <FileText className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onClearTrack(instId)}
                      onMouseEnter={() =>
                        onHint(`Effacer toutes les notes de ${cfg.shortName} dans cette pattern`)
                      }
                      className="w-6 h-7 rounded bg-[#262D37] hover:bg-[#442529] text-[#94A3B8] hover:text-[#FCA5A5] border border-[#3A4554] flex items-center justify-center cursor-pointer transition-colors"
                      title="Effacer la piste"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>

                    {openFillMenu === instId && (
                      <div className="absolute right-0 top-8 z-30 w-52 rounded-md bg-[#252C36] border border-[#465366] shadow-xl p-1.5 space-y-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleFillEachN(instId, 2)}
                          className="w-full text-left px-2 py-1 rounded hover:bg-[#343F4E] text-[#E6EDF5] cursor-pointer"
                        >
                          Remplir chaque 2 pas
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFillEachN(instId, 4)}
                          className="w-full text-left px-2 py-1 rounded hover:bg-[#343F4E] text-[#E6EDF5] cursor-pointer"
                        >
                          Remplir chaque 4 pas
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFillEachN(instId, 8)}
                          className="w-full text-left px-2 py-1 rounded hover:bg-[#343F4E] text-[#E6EDF5] cursor-pointer"
                        >
                          Remplir chaque 8 pas
                        </button>
                        {!padRows && onReassignTrackInstrument && (
                          <div className="border-t border-[#364150] pt-1.5 px-1 space-y-1">
                            <div className="text-[10px] font-bold text-[#94A3B8]">
                              Jouer cette piste avec :
                            </div>
                            <select
                              value={instId}
                              onChange={(e) => {
                                const nextId = e.target.value as InstrumentId;
                                setOpenFillMenu(null);
                                if (nextId && nextId !== instId) {
                                  onReassignTrackInstrument(instId, nextId);
                                }
                              }}
                              aria-label={`Changer l'instrument de ${cfg.shortName}`}
                              className="w-full h-7 px-1.5 rounded bg-[#181C22] border border-[#435164] text-[11px] font-semibold text-[#FFE0B2] cursor-pointer"
                            >
                              {INSTRUMENTS.filter((i) => i.kind === 'melodic').map((inst) => (
                                <option key={inst.id} value={inst.id}>
                                  {inst.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {!padRows && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenFillMenu(null);
                              onOpenPianoRoll(instId);
                            }}
                            className="w-full text-left px-2 py-1 rounded hover:bg-[#343F4E] text-[#7EE787] font-semibold cursor-pointer border-t border-[#364150] pt-1.5"
                          >
                            Ouvrir dans le Piano Roll
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Sous-lignes dépliables pour Batterie / Techno / Bruitages (8 pads complets façon beatmaker FL) */}
                {padRows && isExpandedPads && (
                  <div className="border-t border-[#2C3440] bg-[#1A1F25] px-1.5 py-1.5 space-y-1">
                    {padRows.map((pad) => (
                      <div
                        key={pad.id}
                        className="grid grid-cols-[270px_1fr_112px] gap-2 items-center"
                      >
                        <div className="flex items-center justify-between pl-7 pr-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectInstrument(instId);
                              const preview = buildDefaultEventForChannel(instId, 0, pad.id);
                              onPreviewEvent({ ...preview, id: `prev-${pad.id}` });
                            }}
                            onMouseEnter={() => onHint(`Cliquer pour écouter : ${pad.label}`)}
                            className="flex-1 text-left h-6 px-2 rounded bg-[#242B34] hover:bg-[#313B48] border border-[#343E4B] text-[11px] font-semibold text-[#CBD5E1] truncate cursor-pointer"
                          >
                            {pad.label}
                          </button>
                        </div>

                        <div
                          className="grid grid-cols-16 gap-1"
                          onContextMenu={(e) => e.preventDefault()}
                        >
                          {FL_STEPS.map((step) => {
                            const match = instEvents.find(
                              (ev) => ev.step === step && ev.notes[0] === pad.id
                            );
                            const isActive = Boolean(match);
                            const isHead = isPlaying && currentStep === step;
                            const isOddGroup = Math.floor(step / 4) % 2 === 1;

                            return (
                              <button
                                key={step}
                                type="button"
                                onPointerDown={(e) =>
                                  handleStepPointerDown(e, instId, step, isActive, pad.id)
                                }
                                onPointerEnter={() =>
                                  handleStepPointerEnter(instId, step, pad.id)
                                }
                                className={`h-6 rounded-[3px] border transition-colors cursor-pointer ${
                                  isActive
                                    ? isHead
                                      ? 'bg-[#FF8A1E] border-[#FFB26B]'
                                      : 'bg-[#DDE7F2] border-[#9EB3C9]'
                                    : isOddGroup
                                      ? 'bg-[#46363B] hover:bg-[#574349] border-[#5D484F]'
                                      : 'bg-[#363F4B] hover:bg-[#444F5E] border-[#4A5666]'
                                } ${isHead && !isActive ? 'ring-1 ring-[#FF8A1E]/80' : ''}`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleFillEachN(instId, 4, pad.id)}
                            title={`Remplir ${pad.sub} chaque 4 pas`}
                            className="h-6 px-1.5 rounded bg-[#242B34] hover:bg-[#313B48] border border-[#343E4B] text-[9px] font-mono-tabular font-bold text-[#94A3B8] hover:text-[#FF8A1E] cursor-pointer"
                          >
                            ×4
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFillEachN(instId, 2, pad.id)}
                            title={`Remplir ${pad.sub} chaque 2 pas`}
                            className="h-6 px-1.5 rounded bg-[#242B34] hover:bg-[#313B48] border border-[#343E4B] text-[9px] font-mono-tabular font-bold text-[#94A3B8] hover:text-[#FF8A1E] cursor-pointer"
                          >
                            ×2
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Pied discret du Channel Rack : rappel des gestes simples */}
      <div className="shrink-0 px-3 py-1 bg-[#222830] border-t border-[#323B47] flex items-center justify-between text-[11px] text-[#8B9BB0] flex-wrap gap-2">
        <span>
          <strong className="text-[#CBD5E1]">Clic gauche / Glisser</strong> : poser des pas ·{' '}
          <strong className="text-[#CBD5E1]">Clic droit</strong> : effacer ·{' '}
          <strong className="text-[#7EE787]">Double-clic sur un instrument</strong> : ouvrir son Piano Roll
        </span>
        <span className="font-mono-tabular text-[10px] text-[#94A3B8]">
          {channelIds.length} pistes · {events.length} notes dans {activeSection}
        </span>
      </div>
    </div>
  );
};
