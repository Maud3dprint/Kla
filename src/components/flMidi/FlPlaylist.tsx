import React, { useMemo, useState } from 'react';
import {
  Copy,
  Layers,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SECTION_ROLE_PRESETS } from '../../data/musicTheory';
import { LooperNoteEvent, SectionId } from '../../types/music';
import { durationToSteps, getPatternColor, noteToMidi } from './flMidiHelpers';

interface FlPlaylistProps {
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  sectionCounts: Record<SectionId, number>;
  arrangement: SectionId[];
  activeSection: SectionId;
  playingSection: SectionId;
  playingOrderIdx: number;
  chainSections: boolean;
  isPlaying: boolean;
  currentStep: number;
  bpm: number;
  allEvents: LooperNoteEvent[];
  onSelectSection: (sec: SectionId) => void;
  onAddSection: () => void;
  onDuplicateSection: (sec: SectionId) => void;
  onDeleteSection: (sec: SectionId) => void;
  onSetSectionLabel: (sec: SectionId, label: string) => void;
  onChangeArrangement: (next: SectionId[]) => void;
  onEnsureChainEnabled: () => void;
  onOpenChannelRack: (sec: SectionId) => void;
  onHint: (msg: string) => void;
}

export const FlPlaylist: React.FC<FlPlaylistProps> = ({
  sections,
  sectionLabels,
  sectionCounts,
  arrangement,
  activeSection,
  playingSection,
  playingOrderIdx,
  chainSections,
  isPlaying,
  currentStep,
  bpm,
  allEvents,
  onSelectSection,
  onAddSection,
  onDuplicateSection,
  onDeleteSection,
  onSetSectionLabel,
  onChangeArrangement,
  onEnsureChainEnabled,
  onOpenChannelRack,
  onHint,
}) => {
  const [brushSection, setBrushSection] = useState<SectionId>(activeSection);

  // If user selects a section externally, keep brush aligned if still valid
  const selectedBrush = sections.includes(brushSection) ? brushSection : activeSection;

  // Effective displayed bar sequence: custom arrangement if set, otherwise non-empty sections or A..D
  const activeBarSlots = useMemo<SectionId[]>(() => {
    if (arrangement.length > 0) return arrangement;
    const filled = sections.filter((s) => (sectionCounts[s] ?? 0) > 0);
    return filled.length > 0 ? filled : sections.slice(0, 4);
  }, [arrangement, sectionCounts, sections]);

  const totalColumns = Math.max(16, Math.min(32, activeBarSlots.length + 4));

  const barDurationSec = (60 / Math.max(40, bpm)) * 4;
  const totalDurationSec = Math.round(activeBarSlots.length * barDurationSec);
  const durMin = Math.floor(totalDurationSec / 60);
  const durSec = totalDurationSec % 60;

  // Group events by section for mini note previews inside each FL Playlist clip
  const eventsBySection = useMemo(() => {
    const map: Record<SectionId, LooperNoteEvent[]> = {};
    for (const ev of allEvents) {
      const s = ev.section ?? 'A';
      if (!map[s]) map[s] = [];
      map[s].push(ev);
    }
    return map;
  }, [allEvents]);

  const setBarPattern = (barIndex: number, pattern: SectionId | null) => {
    const base: Array<SectionId | null> =
      arrangement.length > 0 ? [...arrangement] : [...activeBarSlots];

    if (pattern === null) {
      // Remove clip at barIndex
      if (barIndex < base.length) {
        const next = base.filter((_, i) => i !== barIndex).filter((x): x is SectionId => x !== null);
        onChangeArrangement(next);
      }
      return;
    }

    // Pad up to barIndex with pattern or active section if placing beyond end
    while (base.length <= barIndex) {
      base.push(pattern);
    }
    base[barIndex] = pattern;
    onChangeArrangement(base.filter((x): x is SectionId => x !== null));
    onEnsureChainEnabled();
  };

  const handleTrackCellClick = (e: React.MouseEvent, rowSection: SectionId, barIndex: number) => {
    e.preventDefault();
    const isRight = e.button === 2;
    const currentAtBar = arrangement.length > 0 ? arrangement[barIndex] : activeBarSlots[barIndex];

    if (isRight) {
      setBarPattern(barIndex, null);
      return;
    }

    if (currentAtBar === rowSection && arrangement.length > 0) {
      // Toggle off if clicking the same clip in custom playlist
      setBarPattern(barIndex, null);
    } else {
      setBrushSection(rowSection);
      onSelectSection(rowSection);
      setBarPattern(barIndex, rowSection);
    }
  };

  const handleApplyClassicStructure = () => {
    const a = sections[0] ?? 'A';
    const b = sections[1] ?? a;
    const c = sections[2] ?? b;
    const d = sections[3] ?? c;
    onChangeArrangement([a, b, b, c, c, b, c, d]);
    onEnsureChainEnabled();
  };

  const handleDoublePlaylist = () => {
    if (activeBarSlots.length === 0) return;
    const doubled = [...activeBarSlots, ...activeBarSlots].slice(0, 32);
    onChangeArrangement(doubled);
    onEnsureChainEnabled();
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col bg-[#1B2027] text-[#E6EDF5] select-none overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Barre supérieure Playlist */}
      <div className="shrink-0 px-3 py-1.5 bg-[#252B34] border-b border-[#343E4B] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-[#F1F5F9]">Playlist (Morceau complet)</span>
          <span className="text-[#7E8FA5]">·</span>
          <span className="font-mono-tabular text-[11px] text-[#FF8A1E] font-bold">
            {activeBarSlots.length} mesures ({durMin}:{String(durSec).padStart(2, '0')})
          </span>
          <span className="text-[#7E8FA5] hidden md:inline">·</span>
          <span className="text-[11px] text-[#94A3B8] hidden md:inline">
            {arrangement.length > 0 ? 'Arrangement personnalisé actif' : 'Enchaînement automatique'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleApplyClassicStructure}
            onMouseEnter={() =>
              onHint('Créer une structure de chanson classique (A · B · B · C · C · B · C · D)')
            }
            className="h-7 px-2.5 rounded bg-[#2B3748] hover:bg-[#37465C] border border-[#4EA8DE]/50 text-[#BAE6FD] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Structure Pop</span>
          </button>

          <button
            type="button"
            onClick={handleDoublePlaylist}
            onMouseEnter={() => onHint('Répéter toute la Playlist ×2 pour allonger le morceau')}
            className="h-7 px-2.5 rounded bg-[#2A323D] hover:bg-[#364150] border border-[#3E4A5C] text-[#E6EDF5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Repeat className="w-3.5 h-3.5 text-[#7EE787]" />
            <span>×2</span>
          </button>

          {arrangement.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeArrangement([])}
              onMouseEnter={() => onHint('Revenir à l’ordre simple A → B → C → D')}
              className="h-7 px-2.5 rounded bg-[#2A323D] hover:bg-[#4A2026] border border-[#3E4A5C] text-[#94A3B8] hover:text-[#FCA5A5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>

      {/* Corps : Sélecteur de Patterns à gauche + Grille Timeline à droite */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Panneau gauche : Picker de Patterns FL Studio */}
        <div className="w-[205px] shrink-0 bg-[#20262E] border-r border-[#343E4B] flex flex-col overflow-hidden">
          <div className="px-2.5 py-1.5 border-b border-[#2E3744] flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#CBD5E1] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#FF8A1E]" />
              Patterns ({sections.length})
            </span>
            <button
              type="button"
              onClick={onAddSection}
              onMouseEnter={() => onHint('Créer une nouvelle Pattern vide')}
              className="h-6 px-2 rounded bg-[#323B47] hover:bg-[#FF8A1E] hover:text-[#171B20] text-[#E6EDF5] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Nouv.</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
            {sections.map((sec, idx) => {
              const color = getPatternColor(idx);
              const isSelected = selectedBrush === sec;
              const count = sectionCounts[sec] ?? 0;
              const role = sectionLabels[sec] ?? '';
              return (
                <div
                  key={sec}
                  onClick={() => {
                    setBrushSection(sec);
                    onSelectSection(sec);
                  }}
                  className={`rounded border p-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#2C3542] border-[#FF8A1E]'
                      : 'bg-[#242B34] border-[#323B47] hover:border-[#495668]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-5 rounded-xs shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="text-xs font-extrabold text-white">Pattern {sec}</span>
                    </div>
                    <span className="font-mono-tabular text-[10px] text-[#94A3B8] shrink-0">
                      {count}n
                    </span>
                  </div>

                  {/* Rôle rapide (Intro, Couplet, Refrain...) */}
                  <div className="mt-1.5 flex items-center gap-1">
                    <select
                      value={role}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onSetSectionLabel(sec, e.target.value)}
                      aria-label={`Rôle de la pattern ${sec}`}
                      className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[#181C22] border border-[#343E4B] text-[10px] text-[#CBD5E1] cursor-pointer"
                    >
                      <option value="">Nom libre…</option>
                      {SECTION_ROLE_PRESETS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenChannelRack(sec);
                      }}
                      title={`Éditer Pattern ${sec}`}
                      className="w-6 h-6 rounded bg-[#1D232B] hover:bg-[#343F4E] border border-[#343E4B] text-[#7EE787] flex items-center justify-center cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateSection(sec);
                      }}
                      title={`Dupliquer Pattern ${sec}`}
                      className="w-6 h-6 rounded bg-[#1D232B] hover:bg-[#343F4E] border border-[#343E4B] text-[#CBD5E1] flex items-center justify-center cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    {sections.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSection(sec);
                        }}
                        title={`Supprimer Pattern ${sec}`}
                        className="w-6 h-6 rounded bg-[#1D232B] hover:bg-[#4A2026] border border-[#343E4B] text-[#94A3B8] hover:text-[#FCA5A5] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Grille Timeline FL Studio */}
        <div className="flex-1 min-w-0 overflow-auto bg-[#161A20]">
          <div style={{ minWidth: `${Math.max(760, totalColumns * 68)}px` }}>
            {/* En-tête des mesures (Mesure 1, 2, 3...) + bande de séquence active */}
            <div className="sticky top-0 z-20 bg-[#232932] border-b border-[#384352]">
              <div
                className="grid"
                style={{
                  gridTemplateColumns: `112px repeat(${totalColumns}, minmax(60px, 1fr))`,
                }}
              >
                <div className="px-2 py-1.5 border-r border-[#384352] text-[10px] font-bold text-[#94A3B8]">
                  Pistes / Mes.
                </div>
                {Array.from({ length: totalColumns }, (_, barIdx) => {
                  const isPlayingBar =
                    isPlaying &&
                    ((chainSections && playingOrderIdx === barIdx) ||
                      (!chainSections && activeBarSlots[barIdx] === playingSection && barIdx === 0));
                  const assigned = activeBarSlots[barIdx];
                  return (
                    <div
                      key={barIdx}
                      className={`px-1 py-1 border-r border-[#2E3744] flex flex-col items-center justify-center font-mono-tabular ${
                        isPlayingBar
                          ? 'bg-[#FF8A1E] text-[#171B20]'
                          : barIdx % 4 === 0
                            ? 'bg-[#2B333E] text-[#E6EDF5]'
                            : 'text-[#8B9BB0]'
                      }`}
                    >
                      <span className="text-[10px] font-extrabold leading-none">{barIdx + 1}</span>
                      <span
                        className={`text-[9px] leading-none mt-0.5 font-bold ${
                          isPlayingBar ? 'text-[#171B20]' : 'text-[#7EE787]'
                        }`}
                      >
                        {assigned ?? '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lignes de pistes Playlist (une ligne par Pattern pour une lecture ultra-claire façon FL Studio) */}
            <div className="relative">
              {sections.map((sec, secIdx) => {
                const color = getPatternColor(secIdx);
                const role = sectionLabels[sec];
                const secEvents = eventsBySection[sec] ?? [];

                return (
                  <div
                    key={sec}
                    className="grid border-b border-[#252C36]"
                    style={{
                      gridTemplateColumns: `112px repeat(${totalColumns}, minmax(60px, 1fr))`,
                    }}
                  >
                    {/* Nom de la piste Playlist */}
                    <div className="px-2 py-2 bg-[#1E242C] border-r border-[#343E4B] flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-6 rounded-xs shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#E6EDF5] truncate">
                          Pattern {sec}
                        </div>
                        <div className="text-[9px] text-[#8B9BB0] truncate">
                          {role || `${secEvents.length} notes`}
                        </div>
                      </div>
                    </div>

                    {/* Cellules de mesures */}
                    {Array.from({ length: totalColumns }, (_, barIdx) => {
                      const hasClipHere = activeBarSlots[barIdx] === sec;
                      const isPlayingBar =
                        isPlaying && chainSections && playingOrderIdx === barIdx;

                      return (
                        <div
                          key={barIdx}
                          onMouseDown={(e) => handleTrackCellClick(e, sec, barIdx)}
                          onMouseEnter={() =>
                            onHint(
                              hasClipHere
                                ? `Mesure ${barIdx + 1} : Pattern ${sec} — Clic pour retirer · Clic droit pour supprimer`
                                : `Mesure ${barIdx + 1} — Cliquer pour placer la Pattern ${sec} ici`
                            )
                          }
                          className={`relative h-[52px] p-1 border-r cursor-pointer transition-colors ${
                            barIdx % 4 === 0 ? 'border-[#333E4D]' : 'border-[#232A34]'
                          } ${
                            isPlayingBar
                              ? 'bg-[#FF8A1E]/10'
                              : barIdx % 4 < 2
                                ? 'bg-[#191E25] hover:bg-[#232A34]'
                                : 'bg-[#161B21] hover:bg-[#202731]'
                          }`}
                        >
                          {hasClipHere && (
                            <div
                              className="h-full w-full rounded-[4px] border overflow-hidden flex flex-col shadow-sm"
                              style={{
                                borderColor: color,
                                backgroundColor: `${color}22`,
                              }}
                            >
                              {/* En-tête de clip FL Studio */}
                              <div
                                className="px-1.5 py-0.5 text-[9px] font-extrabold text-[#11161C] flex items-center justify-between leading-none"
                                style={{ backgroundColor: color }}
                              >
                                <span className="truncate">
                                  {sec}
                                  {role ? ` · ${role}` : ''}
                                </span>
                              </div>

                              {/* Mini aperçu des notes à l'intérieur du clip */}
                              <div className="flex-1 relative overflow-hidden">
                                {secEvents.slice(0, 18).map((ev, eIdx) => {
                                  const m = noteToMidi(ev.notes[0]) ?? 56 + (eIdx % 12);
                                  const y = Math.max(10, Math.min(82, (1 - (m - 36) / 48) * 100));
                                  const w = Math.max(8, (durationToSteps(ev.duration) / 16) * 100);
                                  return (
                                    <span
                                      key={ev.id}
                                      className="absolute h-[3px] rounded-xs"
                                      style={{
                                        left: `${(ev.step / 16) * 100}%`,
                                        width: `${Math.min(100 - (ev.step / 16) * 100, w)}%`,
                                        top: `${y}%`,
                                        backgroundColor: color,
                                      }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Playhead continu à l'intérieur de la mesure en cours */}
                          {isPlayingBar && (
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-[#FF8A1E] pointer-events-none z-20"
                              style={{ left: `${(currentStep / 16) * 100}%` }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Pied de Playlist */}
      <div className="shrink-0 px-3 py-1 bg-[#222830] border-t border-[#323B47] flex items-center justify-between text-[11px] text-[#8B9BB0] flex-wrap gap-2">
        <span>
          <strong className="text-[#CBD5E1]">Cliquer dans une mesure</strong> : placer la Pattern choisie ·{' '}
          <strong className="text-[#CBD5E1]">Clic droit</strong> : retirer une mesure · Passe automatiquement en mode{' '}
          <strong className="text-[#7EE787]">SONG</strong>
        </span>
        <span className="font-mono-tabular text-[10px] text-[#94A3B8]">
          Ordre : {activeBarSlots.join(' → ')}
        </span>
      </div>
    </div>
  );
};
