import React, { useMemo, useState } from 'react';
import { RotateCcw, Sliders, Volume2 } from 'lucide-react';
import { getInstrumentById } from '../../data/musicTheory';
import { DEFAULT_TRACK_FX } from '../InstrumentFxModal';
import {
  FxState,
  InstrumentId,
  LooperNoteEvent,
  TrackFxSettings,
} from '../../types/music';
import { volumeToDbLabel } from './flMidiHelpers';

interface FlMixerProps {
  channelIds: InstrumentId[];
  activeInstrument: InstrumentId;
  events: LooperNoteEvent[];
  currentStep: number;
  isPlaying: boolean;
  trackVolumes: Partial<Record<InstrumentId, number>>;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  trackFx: Partial<Record<InstrumentId, TrackFxSettings>>;
  fx: FxState;
  onSelectInstrument: (id: InstrumentId) => void;
  onChangeVolume: (id: InstrumentId, volume: number) => void;
  onToggleMute: (id: InstrumentId) => void;
  onSoloTrack: (id: InstrumentId) => void;
  onChangeTrackFx: (id: InstrumentId, next: TrackFxSettings) => void;
  onChangeReverb: (reverb: number) => void;
  onChangeFilter: (filter: number) => void;
  onResetVolumes: () => void;
  onToggleStyloGlide: () => void;
  onToggleStyloVibrato: () => void;
  onHint: (msg: string) => void;
}

export const FlMixer: React.FC<FlMixerProps> = ({
  channelIds,
  activeInstrument,
  events,
  currentStep,
  isPlaying,
  trackVolumes,
  mutedTracks,
  trackFx,
  fx,
  onSelectInstrument,
  onChangeVolume,
  onToggleMute,
  onSoloTrack,
  onChangeTrackFx,
  onChangeReverb,
  onChangeFilter,
  onResetVolumes,
  onToggleStyloGlide,
  onToggleStyloVibrato,
  onHint,
}) => {
  const [selectedStrip, setSelectedStrip] = useState<'master' | InstrumentId>(activeInstrument);

  const isAnySolo = useMemo(() => {
    const unmuted = channelIds.filter((id) => !mutedTracks[id]);
    return unmuted.length === 1 && channelIds.length > 1;
  }, [channelIds, mutedTracks]);

  // Real event-driven VU meter levels per instrument at the active playback step
  const liveLevels = useMemo(() => {
    const map: Partial<Record<InstrumentId, number>> = {};
    if (!isPlaying) return map;
    for (const id of channelIds) {
      if (mutedTracks[id]) {
        map[id] = 0;
        continue;
      }
      const vol = (trackVolumes[id] ?? 80) / 100;
      const hittingNow = events.filter((e) => e.instrument === id && e.step === currentStep);
      const recentHit = events.filter(
        (e) => e.instrument === id && e.step === (currentStep + 15) % 16
      );
      if (hittingNow.length > 0) {
        const vel = Math.max(...hittingNow.map((e) => e.velocity ?? 0.82));
        map[id] = Math.min(100, Math.round(vel * vol * 100));
      } else if (recentHit.length > 0) {
        map[id] = Math.round(vol * 48);
      } else {
        map[id] = 0;
      }
    }
    return map;
  }, [channelIds, currentStep, events, isPlaying, mutedTracks, trackVolumes]);

  const masterLevel = useMemo(() => {
    const vals = Object.values(liveLevels).filter((v): v is number => typeof v === 'number');
    if (vals.length === 0) return 0;
    return Math.min(100, Math.max(...vals));
  }, [liveLevels]);

  const activeFxTarget: InstrumentId | null =
    selectedStrip === 'master' ? null : selectedStrip;
  const currentTrackFx: TrackFxSettings = activeFxTarget
    ? trackFx[activeFxTarget] ?? DEFAULT_TRACK_FX
    : DEFAULT_TRACK_FX;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#1B2027] text-[#E6EDF5] select-none overflow-hidden">
      {/* En-tête Mixeur FL Studio */}
      <div className="shrink-0 px-3 py-1.5 bg-[#252B34] border-b border-[#343E4B] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-[#F1F5F9]">Mixeur & Rack d’effets</span>
          <span className="text-[#7E8FA5]">·</span>
          <span className="text-[11px] text-[#94A3B8]">
            Master + {channelIds.length} tranches actives
          </span>
        </div>
        <button
          type="button"
          onClick={onResetVolumes}
          onMouseEnter={() => onHint('Remettre tous les volumes à 80%')}
          className="h-7 px-2.5 rounded bg-[#2B333F] hover:bg-[#374252] border border-[#424F61] text-[11px] font-semibold text-[#CBD5E1] flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Rééquilibrer (80%)</span>
        </button>
      </div>

      {/* Corps : Tranches verticales à gauche + Rack FX FL Studio à droite */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Tranches du Mixeur (scrollable horizontalement) */}
        <div className="flex-1 min-w-0 overflow-x-auto p-2.5 flex items-stretch gap-1.5 bg-[#171B21]">
          {/* Tranche MASTER */}
          <div
            onClick={() => setSelectedStrip('master')}
            className={`w-[86px] shrink-0 rounded-md border flex flex-col items-center justify-between p-2 cursor-pointer transition-colors ${
              selectedStrip === 'master'
                ? 'bg-[#27303C] border-[#FF8A1E]'
                : 'bg-[#20262F] border-[#343E4B] hover:border-[#495668]'
            }`}
          >
            <div className="w-full text-center">
              <div className="text-[9px] font-mono-tabular font-bold text-[#FF8A1E]">MASTER</div>
              <div className="text-[11px] font-extrabold text-white truncate">Sortie</div>
            </div>

            {/* VU-mètre stéréo Master */}
            <div className="flex-1 w-full my-2 flex items-end justify-center gap-1.5 min-h-[120px]">
              {[0, 1].map((ch) => (
                <div
                  key={ch}
                  className="w-3.5 h-full rounded-xs bg-[#111419] border border-[#2D3642] overflow-hidden flex flex-col justify-end"
                >
                  <div
                    className="w-full transition-all duration-100"
                    style={{
                      height: `${Math.max(0, masterLevel - ch * 4)}%`,
                      background:
                        'linear-gradient(to top, #34D399 0%, #8CE99A 65%, #FBBF24 85%, #EF4444 100%)',
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="w-full space-y-1 text-center">
              <div className="font-mono-tabular text-[9px] text-[#94A3B8]">
                Rév {fx.reverb}% · Fil {fx.filter}%
              </div>
              <div className="h-6 rounded bg-[#181C22] border border-[#323C4A] flex items-center justify-center gap-1 text-[10px] font-bold text-[#FF8A1E]">
                <Volume2 className="w-3 h-3" />
                <span>Master</span>
              </div>
            </div>
          </div>

          {/* Tranches Insert 1..N (1 par instrument) */}
          {channelIds.map((instId, idx) => {
            const cfg = getInstrumentById(instId);
            const vol = trackVolumes[instId] ?? 80;
            const isMuted = Boolean(mutedTracks[instId]);
            const isSoloed = isAnySolo && !isMuted;
            const isSelected = selectedStrip === instId;
            const level = liveLevels[instId] ?? 0;
            const instFx = trackFx[instId] ?? DEFAULT_TRACK_FX;
            const hasFxActive =
              instFx.echo > 0 || instFx.chorus > 0 || instFx.drive > 0 || instFx.tone < 95;

            return (
              <div
                key={instId}
                onClick={() => {
                  setSelectedStrip(instId);
                  onSelectInstrument(instId);
                }}
                className={`w-[86px] shrink-0 rounded-md border flex flex-col items-center justify-between p-2 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#27303C] border-[#FF8A1E]'
                    : 'bg-[#20262F] border-[#303946] hover:border-[#465366]'
                }`}
              >
                {/* Numéro Insert + Nom + Couleur */}
                <div className="w-full text-center">
                  <div className="flex items-center justify-between text-[9px] font-mono-tabular text-[#8B9BB0] mb-0.5">
                    <span>Ins {idx + 1}</span>
                    {hasFxActive && <span className="text-[#7EE787] font-bold">FX</span>}
                  </div>
                  <div
                    className="h-1 w-full rounded-full mb-1"
                    style={{ backgroundColor: cfg.accentColor }}
                  />
                  <div className="text-[11px] font-bold text-[#E6EDF5] truncate">
                    {cfg.shortName}
                  </div>
                </div>

                {/* Zone centrale : VU-mètre + Fader vertical */}
                <div className="flex-1 w-full my-2 flex items-center justify-center gap-2 min-h-[120px]">
                  {/* VU-mètre réel */}
                  <div className="w-2.5 h-full rounded-xs bg-[#111419] border border-[#2D3642] overflow-hidden flex flex-col justify-end">
                    <div
                      className="w-full transition-all duration-100"
                      style={{
                        height: `${level}%`,
                        background:
                          'linear-gradient(to top, #34D399 0%, #8CE99A 70%, #FBBF24 90%, #EF4444 100%)',
                      }}
                    />
                  </div>

                  {/* Fader vertical tactile */}
                  <div className="h-[118px] w-7 flex items-center justify-center">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={vol}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onChangeVolume(instId, Number(e.target.value))}
                      onMouseEnter={() =>
                        onHint(`Volume ${cfg.shortName} : ${vol}% (${volumeToDbLabel(vol)})`)
                      }
                      aria-label={`Fader volume ${cfg.shortName}`}
                      className="w-[112px] h-2 -rotate-90 accent-[#FF8A1E] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Bas de tranche : dB + LED Mute + Solo */}
                <div className="w-full space-y-1">
                  <div className="text-center font-mono-tabular text-[10px] font-semibold text-[#CBD5E1]">
                    {volumeToDbLabel(vol)}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMute(instId);
                      }}
                      className={`flex-1 h-6 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                        isMuted
                          ? 'bg-[#171B20] border-[#323B47] text-[#64748B]'
                          : 'bg-[#1D2D24] border-[#38A169]/60 text-[#6EE7B7]'
                      }`}
                    >
                      {isMuted ? 'OFF' : 'ON'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSoloTrack(instId);
                      }}
                      className={`w-6 h-6 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                        isSoloed
                          ? 'bg-[#FF8A1E] border-[#FF8A1E] text-[#171B20]'
                          : 'bg-[#262E3A] border-[#3B4657] text-[#94A3B8] hover:text-white'
                      }`}
                      title="Solo"
                    >
                      S
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Panneau droit : Rack d'effets FL Studio (Slots 1..4) */}
        <div className="w-[260px] shrink-0 bg-[#212730] border-l border-[#343E4B] p-3 flex flex-col gap-3 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-[#323C4A] pb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sliders className="w-4 h-4 text-[#FF8A1E] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">
                  {activeFxTarget
                    ? `Rack FX · ${getInstrumentById(activeFxTarget).shortName}`
                    : 'Rack FX · Master'}
                </div>
                <div className="text-[10px] text-[#8B9BB0]">
                  {activeFxTarget ? 'Effets dédiés à cette piste' : 'Effets globaux du morceau'}
                </div>
              </div>
            </div>
          </div>

          {activeFxTarget ? (
            <div className="space-y-2.5">
              {[
                {
                  key: 'echo' as const,
                  slot: 'Slot 1',
                  name: 'Écho rythmé (Delay)',
                  val: currentTrackFx.echo,
                  color: '#4EA8DE',
                },
                {
                  key: 'chorus' as const,
                  slot: 'Slot 2',
                  name: 'Chœur stéréo (Chorus)',
                  val: currentTrackFx.chorus,
                  color: '#7EE787',
                },
                {
                  key: 'drive' as const,
                  slot: 'Slot 3',
                  name: 'Saturation / Rock',
                  val: currentTrackFx.drive,
                  color: '#FF8A1E',
                },
                {
                  key: 'tone' as const,
                  slot: 'Slot 4',
                  name: 'Clarté / Filtre doux',
                  val: currentTrackFx.tone,
                  color: '#E5C07B',
                },
              ].map((fxItem) => (
                <div
                  key={fxItem.key}
                  className="rounded bg-[#191E25] border border-[#303946] p-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#E6EDF5]">
                      <span className="font-mono-tabular text-[9px] text-[#7E8FA5] mr-1.5">
                        {fxItem.slot}
                      </span>
                      {fxItem.name}
                    </span>
                    <span
                      className="font-mono-tabular text-[10px] font-bold"
                      style={{ color: fxItem.color }}
                    >
                      {fxItem.val}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={fxItem.val}
                    onChange={(e) =>
                      onChangeTrackFx(activeFxTarget, {
                        ...currentTrackFx,
                        [fxItem.key]: Number(e.target.value),
                      })
                    }
                    className="w-full h-1.5 accent-[#FF8A1E] cursor-pointer"
                  />
                </div>
              ))}

              {activeFxTarget === 'stylophone' && (
                <div className="rounded bg-[#191E25] border border-[#303946] p-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleStyloGlide}
                    className={`flex-1 h-7 rounded text-[11px] font-bold border cursor-pointer ${
                      fx.styloGlide
                        ? 'bg-[#FF8A1E] border-[#FF8A1E] text-[#171B20]'
                        : 'bg-[#242B34] border-[#384352] text-[#CBD5E1]'
                    }`}
                  >
                    Glissé {fx.styloGlide ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleStyloVibrato}
                    className={`flex-1 h-7 rounded text-[11px] font-bold border cursor-pointer ${
                      fx.styloVibrato
                        ? 'bg-[#FF8A1E] border-[#FF8A1E] text-[#171B20]'
                        : 'bg-[#242B34] border-[#384352] text-[#CBD5E1]'
                    }`}
                  >
                    Vibrato {fx.styloVibrato ? 'ON' : 'OFF'}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onChangeTrackFx(activeFxTarget, { ...DEFAULT_TRACK_FX })}
                className="w-full h-7 rounded bg-[#29313C] hover:bg-[#35404F] border border-[#3E4A5C] text-[11px] font-semibold text-[#CBD5E1] cursor-pointer"
              >
                Réinitialiser les FX de cette piste
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="rounded bg-[#191E25] border border-[#303946] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#E6EDF5]">Slot 1 · Réverbe Salle</span>
                  <span className="font-mono-tabular text-[10px] font-bold text-[#4EA8DE]">
                    {fx.reverb}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={fx.reverb}
                  onChange={(e) => onChangeReverb(Number(e.target.value))}
                  className="w-full h-1.5 accent-[#4EA8DE] cursor-pointer"
                />
              </div>

              <div className="rounded bg-[#191E25] border border-[#303946] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#E6EDF5]">Slot 2 · Filtre Master</span>
                  <span className="font-mono-tabular text-[10px] font-bold text-[#7EE787]">
                    {fx.filter}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={fx.filter}
                  onChange={(e) => onChangeFilter(Number(e.target.value))}
                  className="w-full h-1.5 accent-[#7EE787] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
