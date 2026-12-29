import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ListMusic,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  getNextSectionId,
  SECTION_ROLE_PRESETS,
} from '../data/musicTheory';
import { SectionId } from '../types/music';

interface SongArrangerModalProps {
  open: boolean;
  onClose: () => void;
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  sectionCounts: Record<SectionId, number>;
  arrangement: SectionId[];
  activeSection: SectionId;
  playingSection: SectionId;
  playingOrderIdx: number;
  chainSections: boolean;
  isPlaying: boolean;
  bpm: number;
  onTogglePlay: () => void;
  onSelectSection: (section: SectionId) => void;
  onAddSection: () => SectionId;
  onDuplicateSection: (source: SectionId) => void;
  onDeleteSection: (section: SectionId) => void;
  onSetSectionLabel: (section: SectionId, label: string) => void;
  onChangeArrangement: (next: SectionId[]) => void;
  onEnsureChainEnabled: () => void;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const SECTION_COLORS = [
  { bg: '#E0F2FE', border: '#0284C7', text: '#0369A1' },
  { bg: '#EDE9FE', border: '#7C3AED', text: '#5B21B6' },
  { bg: '#D1FAE5', border: '#059669', text: '#065F46' },
  { bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
  { bg: '#FCE7F3', border: '#DB2777', text: '#9D174D' },
  { bg: '#E0E7FF', border: '#4F46E5', text: '#3730A3' },
  { bg: '#CCFBF1', border: '#0D9488', text: '#115E59' },
  { bg: '#FEE2E2', border: '#DC2626', text: '#991B1B' },
];

function getSectionPalette(sections: SectionId[], sec: SectionId) {
  const idx = Math.max(0, sections.indexOf(sec));
  return SECTION_COLORS[idx % SECTION_COLORS.length];
}

export const SongArrangerModal: React.FC<SongArrangerModalProps> = ({
  open,
  onClose,
  sections,
  sectionLabels,
  sectionCounts,
  arrangement,
  activeSection,
  playingSection,
  playingOrderIdx,
  chainSections,
  isPlaying,
  bpm,
  onTogglePlay,
  onSelectSection,
  onAddSection,
  onDuplicateSection,
  onDeleteSection,
  onSetSectionLabel,
  onChangeArrangement,
  onEnsureChainEnabled,
}) => {
  const [editingLabelSec, setEditingLabelSec] = useState<SectionId | null>(null);

  useEffect(() => {
    if (!open) {
      setEditingLabelSec(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editingLabelSec) {
          setEditingLabelSec(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingLabelSec, onClose, open]);

  if (!open) return null;

  const secPerBar = (60 / Math.max(40, bpm)) * 4;
  const nonEmptySections = sections.filter((s) => (sectionCounts[s] ?? 0) > 0);
  const autoSequence = nonEmptySections.length > 0 ? nonEmptySections : [activeSection];
  const effectiveSequence = arrangement.length > 0 ? arrangement : autoSequence;
  const totalBars = effectiveSequence.length;
  const totalDurationSec = totalBars * secPerBar;
  const nextLetter = getNextSectionId(sections);

  const appendToArrangement = (sec: SectionId) => {
    if (arrangement.length >= 64) return;
    onChangeArrangement([...arrangement, sec]);
    onEnsureChainEnabled();
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= arrangement.length) return;
    const next = [...arrangement];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangeArrangement(next);
  };

  const duplicateBlock = (index: number) => {
    if (arrangement.length >= 64) return;
    const next = [...arrangement];
    next.splice(index + 1, 0, arrangement[index]);
    onChangeArrangement(next);
    onEnsureChainEnabled();
  };

  const removeBlock = (index: number) => {
    const next = arrangement.filter((_, idx) => idx !== index);
    onChangeArrangement(next);
  };

  const applyTemplate = (indices: number[]) => {
    const safePool = sections.length > 0 ? sections : ['A'];
    const built = indices.map((i) => safePool[Math.min(i, safePool.length - 1)]);
    onChangeArrangement(built);
    onEnsureChainEnabled();
  };

  const fillFromNonEmpty = () => {
    const base = nonEmptySections.length > 0 ? nonEmptySections : sections.slice(0, 4);
    onChangeArrangement([...base]);
    onEnsureChainEnabled();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] bg-[#E6ECF2] border border-[#BDCAD7] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#17212E]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3 bg-[#EFF3F7] border-b border-[#BDCAD7] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
              <ListMusic className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#17212E] truncate">
                Arrangeur de morceau
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                {arrangement.length > 0 ? (
                  <>
                    Structure personnalisée · <strong className="text-[#17212E]">{totalBars} mesures</strong> ({totalBars * 16} temps ·{' '}
                    <span className="font-mono-tabular font-bold text-[#4F46E5]">
                      {formatDuration(totalDurationSec)}
                    </span>{' '}
                    à {bpm} BPM)
                  </>
                ) : (
                  <>
                    Mode auto ({autoSequence.join(' → ')}) ·{' '}
                    <strong className="text-[#17212E]">{totalBars} mesure{totalBars > 1 ? 's' : ''}</strong> (
                    <span className="font-mono-tabular font-bold">{formatDuration(totalDurationSec)}</span>)
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!isPlaying) onEnsureChainEnabled();
                onTogglePlay();
              }}
              className={`h-9 px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isPlaying
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : 'bg-[#059669] hover:bg-[#047857] text-white'
              }`}
            >
              {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{isPlaying ? 'Arrêter' : 'Écouter le morceau'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] flex items-center justify-center text-[#334155] cursor-pointer"
              aria-label="Fermer l'arrangeur"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4">
          {/* PANEL 1: Dynamic Sections Library */}
          <section className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#17212E]">
                  1. Vos sections ({sections.length} lettres disponibles)
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Créez autant de lettres que nécessaire (E, F, G…), nommez-les et ajoutez-les dans l&apos;ordre voulu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const created = onAddSection();
                  setEditingLabelSec(created);
                }}
                className="h-8 px-3 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle lettre ({nextLetter})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {sections.map((sec) => {
                const count = sectionCounts[sec] ?? 0;
                const label = sectionLabels[sec] ?? '';
                const pal = getSectionPalette(sections, sec);
                const isEditingHere = activeSection === sec;
                const isPlayingHere = isPlaying && playingSection === sec;
                const isRenaming = editingLabelSec === sec;
                const canDelete = sections.length > 1 && (sections.indexOf(sec) >= 4 || count === 0);

                return (
                  <div
                    key={sec}
                    className={`rounded-xl border p-2.5 flex flex-col gap-2 transition-colors ${
                      isPlayingHere
                        ? 'bg-white border-[#059669] ring-2 ring-[#059669]/30'
                        : isEditingHere
                          ? 'bg-white border-[#17212E]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-7 min-w-[28px] px-1.5 rounded-lg font-mono-tabular text-xs font-extrabold flex items-center justify-center border shrink-0"
                          style={{
                            backgroundColor: pal.bg,
                            borderColor: pal.border,
                            color: pal.text,
                          }}
                        >
                          {sec}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setEditingLabelSec(isRenaming ? null : sec)}
                            className="text-left text-xs font-bold text-[#17212E] hover:text-[#4F46E5] truncate block max-w-[125px] cursor-pointer"
                            title="Cliquer pour renommer cette section (Intro, Couplet, Refrain…)"
                          >
                            {label || 'Nommer…'}
                          </button>
                          <div className="text-[10px] text-[#64748B] font-mono-tabular">
                            {count > 0 ? `${count} note${count > 1 ? 's' : ''}` : 'Vide'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onDuplicateSection(sec)}
                          title={`Dupliquer ${sec} vers une nouvelle lettre`}
                          className="p-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#E2E8F0] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteSection(sec)}
                            title={`Supprimer la section ${sec}`}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isRenaming && (
                      <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0]">
                        <input
                          type="text"
                          value={label}
                          maxLength={24}
                          autoFocus
                          onChange={(e) => onSetSectionLabel(sec, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') setEditingLabelSec(null);
                          }}
                          placeholder="Ex : Refrain, Pont…"
                          className="w-full h-7 px-2 rounded-md bg-white border border-[#94A3B8] text-xs font-medium text-[#17212E] focus:outline-none focus:border-[#4F46E5]"
                        />
                        <div className="flex flex-wrap gap-1">
                          {SECTION_ROLE_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                onSetSectionLabel(sec, preset);
                                setEditingLabelSec(null);
                              }}
                              className="px-1.5 py-0.5 rounded bg-[#E6ECF2] hover:bg-[#CBD5E1] text-[10px] font-semibold text-[#334155] cursor-pointer"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => appendToArrangement(sec)}
                        disabled={arrangement.length >= 64}
                        className="flex-1 h-7 px-2 rounded-lg bg-[#17212E] hover:bg-[#0F172A] disabled:opacity-40 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Ajouter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSection(sec);
                          onClose();
                        }}
                        className="h-7 px-2.5 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer whitespace-nowrap"
                      >
                        Éditer
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* PANEL 2: Song Timeline / Arrangement */}
          <section className="rounded-xl bg-[#EFF3F7] border border-[#4F46E5]/35 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#17212E]">
                  2. Ordre de lecture du morceau ({arrangement.length > 0 ? `${arrangement.length} mesures` : 'Mode auto'})
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Répétez une même lettre autant de fois que voulu (ex : A → A → B → C → C → B → D). L&apos;export audio .WAV suivra exactement cet ordre.
                </p>
              </div>
              {arrangement.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeArrangement([])}
                  className="h-7 px-2.5 rounded-lg bg-white hover:bg-[#FEE2E2] border border-[#CBD5E1] hover:border-[#FCA5A5] text-[11px] font-semibold text-[#475569] hover:text-[#DC2626] cursor-pointer whitespace-nowrap"
                >
                  Revenir en mode auto
                </button>
              )}
            </div>

            {/* Quick structure presets */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-[#475569] flex items-center gap-1 mr-1">
                <Sparkles className="w-3.5 h-3.5 text-[#4F46E5]" />
                Modèles rapides :
              </span>
              <button
                type="button"
                onClick={() => applyTemplate([0, 0, 1, 1, 0, 0, 1, 2])}
                className="h-7 px-2.5 rounded-lg bg-white hover:bg-[#E0E7FF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer whitespace-nowrap"
              >
                Couplet / Refrain (8 mes.)
              </button>
              <button
                type="button"
                onClick={() => applyTemplate([0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 0])}
                className="h-7 px-2.5 rounded-lg bg-white hover:bg-[#E0E7FF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer whitespace-nowrap"
              >
                Progressif (12 mes.)
              </button>
              <button
                type="button"
                onClick={() => applyTemplate([0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 2, 2, 3, 1, 2, 3])}
                className="h-7 px-2.5 rounded-lg bg-white hover:bg-[#E0E7FF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer whitespace-nowrap"
              >
                Chanson complète (16 mes.)
              </button>
              <button
                type="button"
                onClick={fillFromNonEmpty}
                className="h-7 px-2.5 rounded-lg bg-white hover:bg-[#E0E7FF] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer whitespace-nowrap"
              >
                Copier l&apos;ordre actuel
              </button>
            </div>

            {/* Ordered timeline blocks */}
            {arrangement.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#94A3B8] bg-white/70 p-4 text-center space-y-1.5">
                <div className="text-xs font-bold text-[#17212E]">
                  Aucun arrangement personnalisé — lecture automatique : {autoSequence.join(' → ')}
                </div>
                <p className="text-[11px] text-[#475569]">
                  Cliquez sur <strong>+ Ajouter</strong> sur une section ci-dessus ou choisissez un <strong>modèle rapide</strong> pour composer un morceau complet de 1, 2 ou 3 minutes.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {arrangement.map((sec, idx) => {
                  const pal = getSectionPalette(sections, sec);
                  const role = sectionLabels[sec];
                  const isCurrentBlock =
                    isPlaying && chainSections && playingOrderIdx === idx;
                  const count = sectionCounts[sec] ?? 0;

                  return (
                    <div
                      key={`${sec}-${idx}`}
                      className={`rounded-xl border p-2 min-w-[104px] flex flex-col gap-1.5 transition-all ${
                        isCurrentBlock
                          ? 'bg-[#ECFDF5] border-[#059669] ring-2 ring-[#059669]/40 shadow-sm'
                          : 'bg-white border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-tabular text-[10px] font-bold text-[#64748B]">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeBlock(idx)}
                          title="Retirer de l'ordre"
                          className="p-0.5 rounded text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectSection(sec);
                          onClose();
                        }}
                        title={`Ouvrir et éditer la section ${sec}`}
                        className="flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        <span
                          className="h-6 min-w-[26px] px-1.5 rounded-md font-mono-tabular text-xs font-extrabold flex items-center justify-center border shrink-0"
                          style={{
                            backgroundColor: pal.bg,
                            borderColor: pal.border,
                            color: pal.text,
                          }}
                        >
                          {sec}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#17212E] truncate max-w-[68px]">
                            {role || `Sec. ${sec}`}
                          </div>
                          <div className="text-[9px] text-[#64748B] font-mono-tabular">
                            {count > 0 ? `${count} n.` : 'Vide'}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-[#F1F5F9]">
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, -1)}
                          disabled={idx === 0}
                          title="Déplacer à gauche"
                          className="p-1 rounded bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-30 text-[#334155] cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateBlock(idx)}
                          disabled={arrangement.length >= 64}
                          title="Répéter cette mesure juste après"
                          className="px-1.5 py-0.5 rounded bg-[#F1F5F9] hover:bg-[#E0E7FF] disabled:opacity-30 text-[10px] font-bold text-[#334155] hover:text-[#4F46E5] cursor-pointer"
                        >
                          ×2
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, 1)}
                          disabled={idx === arrangement.length - 1}
                          title="Déplacer à droite"
                          className="p-1 rounded bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-30 text-[#334155] cursor-pointer"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
