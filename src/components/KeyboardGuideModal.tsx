import React, { useEffect } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Gamepad2,
  GraduationCap,
  Keyboard,
  Music2,
  Play,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_STYLES,
  GAME_CHAPTERS,
  GUIDED_GAME_LESSONS,
  GameLessonId,
} from '../data/guidedGameLessons';
import { KeyboardLayout } from '../types/music';
import { downloadKlaSynthGuide } from '../utils/guideDownload';
import { downloadKlaSynthTutorials } from '../utils/tutorialsBookletDownload';
import { getKeyLabel } from '../utils/keyboardMap';

interface KeyboardGuideModalProps {
  open: boolean;
  onClose: () => void;
  onRestartTour: () => void;
  onStartGame: (lessonIndex?: number) => void;
  completedGameIds: GameLessonId[];
  layout: KeyboardLayout;
  onToggleLayout: () => void;
}

export const KeyboardGuideModal: React.FC<KeyboardGuideModalProps> = ({
  open,
  onClose,
  onRestartTour,
  onStartGame,
  completedGameIds,
  layout,
  onToggleLayout,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;
      if (code === 'Escape' || code === 'Equal') {
        e.preventDefault();
        onClose();
        return;
      }
      if (code === 'KeyJ') {
        e.preventDefault();
        onStartGame();
        return;
      }
      if (code === 'KeyT') {
        e.preventDefault();
        onRestartTour();
        return;
      }
      if (code === 'KeyD') {
        e.preventDefault();
        downloadKlaSynthGuide();
        return;
      }
      if (code === 'KeyM' || e.key.toLowerCase() === 'm') {
        e.preventDefault();
        downloadKlaSynthTutorials();
        return;
      }
      if (code === 'KeyK' || code === 'Backquote') {
        e.preventDefault();
        onToggleLayout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onRestartTour, onStartGame, onToggleLayout, open]);

  if (!open) return null;

  const isQwerty = layout === 'qwerty';
  const chordKeys = isQwerty ? ['Q', 'W', 'E', 'R', 'T', 'Y'] : ['A', 'Z', 'E', 'R', 'T', 'Y'];
  const melodyKeys = isQwerty
    ? ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K']
    : ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K'];
  const octDown = isQwerty ? 'Z' : 'W';
  const kMinus = getKeyLabel('Minus', layout);
  const kRevL = getKeyLabel('BracketLeft', layout);
  const kRevR = getKeyLabel('BracketRight', layout);
  const kFilL = getKeyLabel('Comma', layout);
  const kFilR = getKeyLabel('Period', layout);
  const kBackquote = getKeyLabel('Backquote', layout);
  const kAddMidi = getKeyLabel('KeyA', layout);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] p-4 sm:p-5 shadow-2xl text-[#17212E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-[#0284C7]" />
            <div>
              <h2 className="text-base font-bold text-[#17212E]">
                Carte Logique du Clavier &amp; Guide
              </h2>
              <p className="text-[11px] text-[#475569]">
                Classé par rangées et initiales faciles à retenir (C = Clic, B = Boucle, M = Muet, N = FX…)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLayout}
              title={`Basculer QWERTY / AZERTY (touche ${kBackquote} ou K)`}
              className="h-8 px-2.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-mono-tabular font-bold text-[#17212E] cursor-pointer"
            >
              Clavier : {layout.toUpperCase()} ({kBackquote})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
              aria-label="Fermer"
              title="Fermer (Échap ou =)"
            >
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                Échap
              </kbd>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ZONE 1 : Plan visuel des 4 rangées du clavier */}
        <div className="mt-3 rounded-xl bg-[#F4F7FA] border border-[#C2CFD9] p-3 space-y-2">
          <div className="text-[11px] font-bold text-[#17212E]">
            Plan logique des 4 rangées (de haut en bas, comme sur votre clavier)
          </div>

          {/* Rangée 1 : Chiffres (Instruments + Menus de gauche à droite) */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EFF3F7] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-bold text-[#475569] w-16 shrink-0">Rangée 1</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-2 h-6 rounded bg-[#17212E] text-white flex items-center">
                1 à 6
              </kbd>
              <span className="text-[11px] text-[#334155] mr-2">6 Instruments</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded bg-[#E0F2FE] border border-[#0284C7]/60 text-[#0C4A6E] flex items-center">
                7
              </kbd>
              <span className="text-[10px] text-[#475569] mr-1">Sons</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded bg-[#FEF3C7] border border-[#D97706]/60 text-[#92400E] flex items-center">
                8
              </kbd>
              <span className="text-[10px] text-[#475569] mr-1">Rythmes</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded bg-[#D1FAE5] border border-[#059669]/60 text-[#065F46] flex items-center">
                9
              </kbd>
              <span className="text-[10px] text-[#475569] mr-1">WAV</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded bg-[#E0F2FE] border border-[#0284C7]/60 text-[#0C4A6E] flex items-center">
                0
              </kbd>
              <span className="text-[10px] text-[#475569] mr-1">Mixeur</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded bg-[#FCE7F3] border border-[#EC4899]/60 text-[#9D174D] flex items-center">
                {kMinus}
              </kbd>
              <span className="text-[10px] text-[#475569] mr-1">Micro</span>
              <kbd className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded bg-[#E2E8F0] border border-[#94A3B8] text-[#17212E] flex items-center">
                =
              </kbd>
              <span className="text-[10px] text-[#475569]">Aide</span>
            </div>
          </div>

          {/* Rangée 2 : Accords + Effets live (U/I) + Gamme (O/P) */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EFF3F7] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-bold text-[#0284C7] w-16 shrink-0">Rangée 2</span>
              {chordKeys.map((k) => (
                <kbd
                  key={k}
                  className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#E0F2FE] border border-[#0284C7]/60 text-[#0C4A6E] flex items-center justify-center"
                >
                  {k}
                </kbd>
              ))}
              <span className="text-[11px] font-semibold text-[#0C4A6E] mr-2">6 Accords</span>

              <kbd className="font-mono-tabular text-xs font-bold px-1.5 h-6 rounded bg-[#EDE9FE] border border-[#7C3AED]/60 text-[#5B21B6] flex items-center">
                U / I
              </kbd>
              <span className="text-[10px] text-[#475569] mr-2">Haché / Montée</span>

              <kbd className="font-mono-tabular text-xs font-bold px-1.5 h-6 rounded bg-[#FEF3C7] border border-[#D97706]/60 text-[#92400E] flex items-center">
                O / P
              </kbd>
              <span className="text-[10px] text-[#475569]">Gamme − / +</span>
            </div>
          </div>

          {/* Rangée 3 : Mélodie / Pads + Case (L) + Muet (M) */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EFF3F7] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-bold text-[#059669] w-16 shrink-0">Rangée 3</span>
              {melodyKeys.map((k) => (
                <kbd
                  key={k}
                  className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#D1FAE5] border border-[#059669]/60 text-[#065F46] flex items-center justify-center"
                >
                  {k}
                </kbd>
              ))}
              <span className="text-[11px] font-semibold text-[#065F46] mr-2">8 Notes / Pads</span>

              <kbd className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#E2E8F0] border border-[#94A3B8] text-[#17212E] flex items-center justify-center">
                L
              </kbd>
              <span className="text-[10px] text-[#475569] mr-2">Cocher case</span>

              <kbd className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#FEE2E2] border border-[#EF4444]/60 text-[#991B1B] flex items-center justify-center">
                M
              </kbd>
              <span className="text-[10px] font-semibold text-[#991B1B]">Muet</span>
            </div>
          </div>

          {/* Rangée 4 : Options de jeu faciles à retenir */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EFF3F7] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-bold text-[#7C3AED] w-16 shrink-0">Rangée 4</span>

              <kbd className="font-mono-tabular text-xs font-bold px-1.5 h-6 rounded bg-[#E2E8F0] border border-[#94A3B8] text-[#17212E] flex items-center">
                {octDown} / X
              </kbd>
              <span className="text-[10px] text-[#475569] mr-2">Octave − / +</span>

              <kbd className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#E2E8F0] border border-[#94A3B8] text-[#17212E] flex items-center justify-center">
                C
              </kbd>
              <span className="text-[10px] text-[#475569] mr-2">Clic</span>

              <kbd className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#E2E8F0] border border-[#94A3B8] text-[#17212E] flex items-center justify-center">
                V
              </kbd>
              <span className="text-[10px] text-[#475569] mr-2">Arpège</span>

              <kbd className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#E0F2FE] border border-[#0284C7]/60 text-[#0C4A6E] flex items-center justify-center">
                B
              </kbd>
              <span className="text-[10px] text-[#475569] mr-2">Boucle A→D</span>

              <kbd className="font-mono-tabular text-xs font-bold w-6 h-6 rounded bg-[#EDE9FE] border border-[#7C3AED]/60 text-[#5B21B6] flex items-center justify-center">
                N
              </kbd>
              <span className="text-[10px] text-[#475569]">FX instrument</span>
            </div>
          </div>
        </div>

        {/* ZONE 2 : Grandes touches & Flèches */}
        <div className="mt-3">
          <div className="text-[11px] font-bold text-[#334155] mb-1.5">
            Transport, Flèches &amp; Raccourcis Shift (toujours logiques)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <div className="bg-[#E1ECD4] border border-[#7C9A6E] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#1B2518]">Espace · Échap</div>
              <div className="text-[11px] text-[#2B4223]">Lecture/Pause · Stop</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#DC2626]">Entrée · Shift+↵</div>
              <div className="text-[11px] text-[#475569]">Rec direct · Pas à pas</div>
            </div>
            <div className="bg-[#FEF2F2] border border-[#EF4444]/40 rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">Shift · ⌫ · Suppr</div>
              <div className="text-[11px] text-[#475569]">Annuler · Piste · Vider</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">Tab · Shift+L</div>
              <div className="text-[11px] text-[#475569]">Jouer↔MIDI · Vidéo Bille</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">← → · Shift+←→</div>
              <div className="text-[11px] text-[#475569]">Cases 1–16 · Sections A–Z</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">↑ ↓ · Shift+↑↓</div>
              <div className="text-[11px] text-[#475569]">Vitesse BPM · Volume</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">
                {kRevL} {kRevR} · {kFilL} {kFilR}
              </div>
              <div className="text-[11px] text-[#475569]">Réverbe −/+ · Filtre −/+</div>
            </div>
            <div className="bg-[#E0F2FE] border border-[#0284C7]/60 rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#0C4A6E]">
                Shift + G / J / C / S
              </div>
              <div className="text-[11px] text-[#1E3A5F]">Manche · Jeu · Copier · Sync</div>
            </div>
          </div>
        </div>

        {/* Tutoriel interactif + Jeu pas à pas + Guides téléchargeables */}
        <div className="mt-3 rounded-xl bg-[#E0F2FE] border border-[#0284C7]/60 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#0C4A6E]">
                Mode Jeu pas à pas, Tutoriel &amp; Guide complet
              </div>
              <p className="text-[11px] text-[#1E3A5F] leading-snug mt-0.5">
                Appuyez sur <strong>Shift + J</strong> à tout moment (ou <strong>J</strong> ici) pour ouvrir l&apos;écran simplifié du Mode Jeu : seuls les boutons utiles s&apos;affichent au début, puis chaque niveau en débloque de nouveaux en créant 5 vraies mélodies.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onStartGame()}
              title="Lancer l'écran simplifié du Mode Jeu (15 niveaux en 5 mélodies — touche J ici, ou Shift + J partout)"
              className="flex-1 sm:flex-initial h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Lancer le Jeu</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                J
              </kbd>
            </button>
            <button
              type="button"
              onClick={onRestartTour}
              title="Relancer le tutoriel interactif de démarrage (touche T)"
              className="flex-1 sm:flex-initial h-9 px-3 rounded-lg bg-[#17212E] hover:bg-[#273447] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Tutoriel</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                T
              </kbd>
            </button>
            <button
              type="button"
              onClick={downloadKlaSynthGuide}
              title="Télécharger le guide complet avec les 10 exercices écrits (touche D)"
              className="flex-1 sm:flex-initial h-9 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Guide</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                D
              </kbd>
            </button>
            <button
              type="button"
              onClick={downloadKlaSynthTutorials}
              title="Télécharger le cahier des 5 tutos et du medley (touche M)"
              className="flex-1 sm:flex-initial h-9 px-3 rounded-lg bg-[#DB2777] hover:bg-[#BE185D] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>5 Tutos</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                M
              </kbd>
            </button>
          </div>
        </div>

        {/* Manuel écrit : Parcours Jeu — 36 niveaux progressifs en 12 mélodies */}
        <div className="mt-3 rounded-xl bg-[#F4F7FA] border border-[#C2CFD9] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div>
              <div className="text-xs font-bold text-[#17212E] flex items-center gap-1.5">
                <Gamepad2 className="w-4 h-4 text-[#059669]" />
                <span>Manuel écrit du Mode Jeu — 12 mélodies · 36 niveaux complets (avec démos lentes &amp; astuces)</span>
              </div>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Le Mode Jeu ouvre un écran simplifié (briefing calme, démo avec bulles sur chaque nouvelle touche, validation manuelle avec{' '}
                <kbd className="font-mono-tabular text-[10px] font-bold px-1 rounded bg-[#17212E] text-white">
                  Shift + N
                </kbd>
                ). Activez-le partout avec{' '}
                <kbd className="font-mono-tabular text-[10px] font-bold px-1 rounded bg-[#17212E] text-white">
                  Shift + J
                </kbd>{' '}
                ou cliquez sur n&apos;importe quel niveau ci-dessous.
              </p>
            </div>
            <span className="text-[11px] font-mono-tabular font-bold text-[#059669]">
              {completedGameIds.length}/{GUIDED_GAME_LESSONS.length} réussis
            </span>
          </div>

          <div className="space-y-3">
            {GAME_CHAPTERS.map((chap) => {
              const chapLessons = GUIDED_GAME_LESSONS.filter((l) => l.chapter === chap.number);
              return (
                <div key={chap.number} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-1 px-0.5">
                    <span className="text-xs font-bold text-[#0369A1]">
                      {chap.title}
                    </span>
                    <span className="text-[11px] text-[#64748B]">{chap.subtitle}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {chapLessons.map((lesson) => {
                      const idx = GUIDED_GAME_LESSONS.findIndex((item) => item.id === lesson.id);
                      const done = completedGameIds.includes(lesson.id);
                      const diff = DIFFICULTY_STYLES[lesson.difficulty];
                      return (
                        <div
                          key={lesson.id}
                          className={`rounded-lg border p-2.5 flex flex-col justify-between gap-1.5 ${
                            done
                              ? 'bg-[#F0FDF4] border-[#86EFAC]'
                              : 'bg-[#EFF3F7] border-[#CBD5E1]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-[#17212E] flex items-center gap-1 min-w-0">
                                {done && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                                )}
                                <span className="truncate">
                                  {lesson.number}. {lesson.title}
                                </span>
                              </span>
                              <span
                                style={{ color: diff.text }}
                                className="text-[10px] font-semibold shrink-0"
                              >
                                {lesson.difficulty}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#334155] leading-snug mt-1">
                              {lesson.manualSummary}
                            </p>
                            <p className="text-[10px] text-[#92400E] bg-[#FEF3C7]/80 rounded px-1.5 py-1 mt-1 leading-snug">
                              {lesson.proTip(layout)}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#CBD5E1]/70">
                            <span className="text-[10px] text-[#64748B] truncate">
                              {lesson.featureDiscovered}
                            </span>
                            <button
                              type="button"
                              onClick={() => onStartGame(idx)}
                              className="h-6 px-2 rounded bg-[#17212E] hover:bg-[#059669] text-white text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              <span>Jouer</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mode MIDI résumé */}
        <div className="mt-2.5 bg-[#EFF3F7] border border-[#C2CFD9] rounded-xl p-3">
          <div className="text-xs font-bold text-[#17212E] mb-1">
            En Mode MIDI (touche Tab) — Tout modifier au clavier :
          </div>
          <div className="text-[11px] text-[#334155] leading-relaxed">
            <strong>← → ↑ ↓</strong> déplacer le curseur ·{' '}
            <strong>{kAddMidi}</strong> ajouter/choisir une note ·{' '}
            <strong>J / L</strong> (ou Shift+←→) plus tôt / plus tard ·{' '}
            <strong>K / I</strong> (ou Shift+↓↑) grave / aigu ·{' '}
            <strong>D</strong> durée · <strong>F</strong> écouter · <strong>G</strong> copier ·{' '}
            <strong>Suppr</strong> supprimer · <strong>B</strong> enchaîner les sections ·{' '}
            <strong>Shift+C</strong> copier la section · <strong>V</strong> Toutes les pistes ↔ Grille.
          </div>
        </div>
      </div>
    </div>
  );
};
