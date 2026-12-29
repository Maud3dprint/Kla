import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_STYLES,
  GAME_CHAPTERS,
  GUIDED_GAME_LESSONS,
  GameLessonId,
} from '../data/guidedGameLessons';
import { KeyboardLayout } from '../types/music';

interface GuidedGameBarProps {
  open: boolean;
  currentIndex: number;
  completedIds: GameLessonId[];
  stepProgress: number;
  justCompleted: boolean;
  layout: KeyboardLayout;
  onSelectLevel: (index: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onResetProgress: () => void;
  onClose: () => void;
  onReturnToGameScreen?: () => void;
}

export const GuidedGameBar: React.FC<GuidedGameBarProps> = ({
  open,
  currentIndex,
  completedIds,
  stepProgress,
  justCompleted,
  layout,
  onSelectLevel,
  onNext,
  onPrev,
  onResetProgress,
  onClose,
  onReturnToGameScreen,
}) => {
  const [showTip, setShowTip] = useState(true);

  const total = GUIDED_GAME_LESSONS.length;
  const safeIdx = Math.max(0, Math.min(total - 1, currentIndex));
  const lesson = GUIDED_GAME_LESSONS[safeIdx];
  const isDone = completedIds.includes(lesson.id);

  // Raccourci manuel Shift+N pour passer au niveau suivant quand on est prêt
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyN') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (safeIdx < total - 1) {
          e.preventDefault();
          e.stopPropagation();
          onNext();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, safeIdx, total, onNext]);

  if (!open) return null;

  const allDone = completedIds.length >= total;
  const diffStyle = DIFFICULTY_STYLES[lesson.difficulty];
  const progressClamped = Math.min(lesson.targetCount, isDone ? lesson.targetCount : stepProgress);
  const pct = Math.round((progressClamped / Math.max(1, lesson.targetCount)) * 100);
  const keys = lesson.getKeys(layout);
  const currentChap = GAME_CHAPTERS.find((c) => c.number === lesson.chapter) ?? GAME_CHAPTERS[0];
  const chapterLessons = GUIDED_GAME_LESSONS.filter((l) => l.chapter === lesson.chapter);

  return (
    <div
      className={`shrink-0 rounded-xl [@media(max-height:540px)]:rounded-lg border px-3 py-2 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1 shadow-sm transition-colors ${
        isDone || justCompleted
          ? 'bg-[#DCFCE7] border-[#22C55E]'
          : allDone
            ? 'bg-[#FEF3C7] border-[#F59E0B]'
            : 'bg-[#EFF6FF] border-[#7DD3FC]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 [@media(max-height:540px)]:gap-1">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isDone || justCompleted
                ? 'bg-[#16A34A] text-white'
                : allDone
                  ? 'bg-[#D97706] text-white'
                  : 'bg-[#0284C7] text-white'
            }`}
          >
            {isDone || justCompleted ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : allDone ? (
              <Trophy className="w-4 h-4" />
            ) : (
              <Gamepad2 className="w-4 h-4" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-extrabold text-[#0F172A]">
                {isDone || justCompleted
                  ? `Objectif atteint · Niveau ${lesson.number}/${total} : ${lesson.title}`
                  : `Mode Jeu · Niveau ${lesson.number}/${total} : ${lesson.title}`}
              </span>
              <span
                style={{
                  backgroundColor: diffStyle.bg,
                  color: diffStyle.text,
                  borderColor: diffStyle.border,
                }}
                className="text-[10px] font-bold px-1.5 py-0.5 rounded border leading-none"
              >
                {lesson.difficulty}
              </span>
              <span className="text-[10px] font-semibold text-[#475569] hidden sm:inline">
                ({currentChap.title})
              </span>
            </div>

            <div className="text-[11px] sm:text-xs text-[#1E293B] mt-0.5 leading-snug flex flex-wrap items-center gap-1.5">
              <span>{lesson.getInstruction(layout)}</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                {keys.map((k) => (
                  <kbd
                    key={k}
                    className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#17212E] text-white"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 bg-white/85 border border-[#CBD5E1] rounded-lg px-2 h-7">
            <div className="w-12 h-1.5 rounded-full bg-[#CBD5E1] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  isDone || justCompleted ? 'bg-[#16A34A]' : 'bg-[#0284C7]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono-tabular text-[10px] font-bold text-[#0F172A]">
              {progressClamped}/{lesson.targetCount}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowTip((v) => !v)}
            title="Afficher ou masquer l'astuce de pro"
            className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              showTip
                ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                : 'bg-white/85 hover:bg-white border-[#CBD5E1] text-[#334155]'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Astuce</span>
          </button>

          <div className="flex items-center bg-white/85 border border-[#CBD5E1] rounded-lg p-0.5">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={onPrev}
              title="Niveau précédent"
              className="w-6 h-6 rounded flex items-center justify-center text-[#334155] hover:bg-[#E2E8F0] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safeIdx === total - 1}
              onClick={onNext}
              title="Passer au niveau suivant (Shift + N)"
              className={`h-6 px-2 rounded flex items-center gap-1 text-[11px] font-bold cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                isDone || justCompleted
                  ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                  : 'text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              <span>{isDone || justCompleted ? 'Niveau suivant (Shift+N)' : 'Passer'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {completedIds.length > 0 && (
            <button
              type="button"
              onClick={onResetProgress}
              title="Recommencer le parcours depuis le niveau 1"
              className="w-7 h-7 rounded-lg bg-white/85 hover:bg-white border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          {onReturnToGameScreen && (
            <button
              type="button"
              onClick={onReturnToGameScreen}
              className="h-7 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Écran Jeu</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Quitter le Mode Jeu (Shift + J)"
            className="h-7 px-2 rounded-lg bg-white/85 hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[#334155] flex items-center gap-1 text-[10px] font-bold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Astuce + niveaux du chapitre actif */}
      <div className="mt-1.5 pt-1.5 [@media(max-height:430px)]:hidden border-t border-[#BAE6FD]/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold text-[#475569]">Chap. {lesson.chapter}/12 :</span>
          {chapterLessons.map((l) => {
            const idx = GUIDED_GAME_LESSONS.findIndex((x) => x.id === l.id);
            const done = completedIds.includes(l.id);
            const active = idx === safeIdx;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => onSelectLevel(idx)}
                className={`h-5 px-2 rounded text-[10px] font-mono-tabular font-bold flex items-center gap-1 cursor-pointer transition-colors border ${
                  active
                    ? 'bg-[#0284C7] border-[#0369A1] text-white'
                    : done
                      ? 'bg-[#DCFCE7] border-[#4ADE80] text-[#166534]'
                      : 'bg-white/80 border-[#CBD5E1] text-[#475569] hover:bg-white'
                }`}
              >
                {done && !active ? '✓' : `Niv. ${l.number}`}
              </button>
            );
          })}
        </div>

        {showTip && (
          <div className="text-[11px] text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] rounded-md px-2 py-0.5 flex items-center gap-1.5 max-w-2xl">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{lesson.proTip(layout)}</span>
          </div>
        )}
      </div>
    </div>
  );
};
