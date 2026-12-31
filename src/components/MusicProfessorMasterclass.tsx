import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  GraduationCap,
  Layers,
  Lightbulb,
  Music,
  Play,
  Sparkles,
  Square,
  Trophy,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import {
  CHORD_PROGRESSIONS,
  ChordProgressionRecipe,
  DO_DONT_RULES,
  FINAL_PRODUCER_CHECKLIST,
  formatKeysForLayout,
  FOUR_LAYER_STEPS,
  PROFESSOR_MODULES,
  ProfessorModuleId,
  RHYTHM_STYLE_RECIPES,
  RhythmStyleRecipe,
  SIGNATURE_IDEAS,
  SONG_STRUCTURE_BLUEPRINT,
} from '../data/musicProfessorCourse';
import { DrumPadId, KeyboardLayout, TechnoPadId } from '../types/music';

interface MusicProfessorMasterclassProps {
  layout: KeyboardLayout;
  allLevelsCompleted: boolean;
  completedCount: number;
  totalLevels: number;
  onBackToLevels: () => void;
  onOpenStudio: () => void;
}

export const MusicProfessorMasterclass: React.FC<MusicProfessorMasterclassProps> = ({
  layout,
  allLevelsCompleted,
  completedCount,
  totalLevels,
  onBackToLevels,
  onOpenStudio,
}) => {
  const [activeModule, setActiveModule] = useState<ProfessorModuleId>('start');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [activeChordIdx, setActiveChordIdx] = useState<number>(-1);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [visitedModules, setVisitedModules] = useState<Record<ProfessorModuleId, boolean>>({
    start: true,
    rhythms: false,
    harmony: false,
    melody: false,
    structure: false,
    rules: false,
    signature: false,
  });

  const timerRef = useRef<number | null>(null);
  const stepCounterRef = useRef<number>(0);

  const stopDemo = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stepCounterRef.current = 0;
    setPlayingId(null);
    setActiveStep(-1);
    setActiveChordIdx(-1);
  }, []);

  useEffect(() => {
    return () => {
      stopDemo();
    };
  }, [stopDemo]);

  const selectModule = (id: ProfessorModuleId) => {
    stopDemo();
    setActiveModule(id);
    setVisitedModules((prev) => ({ ...prev, [id]: true }));
  };

  // Demo 1: Play 1, 2, 3, or 4 layers live so the learner hears how a song is built layer-by-layer!
  const handlePlayLayersDemo = async (layerCount: 1 | 2 | 3 | 4) => {
    const demoKey = `layers-${layerCount}`;
    if (playingId === demoKey) {
      stopDemo();
      return;
    }
    stopDemo();
    await audioEngine.ensureStarted();
    audioEngine.preloadInstruments(['drums', 'piano', 'synth_bass', 'kalimba']);

    setPlayingId(demoKey);
    stepCounterRef.current = 0;

    const chords: string[][] = [
      ['C3', 'E3', 'G3'],
      ['G3', 'B3', 'D4'],
      ['A3', 'C4', 'E4'],
      ['F3', 'A3', 'C4'],
    ];
    const bassNotes = ['C2', 'G2', 'A2', 'F2'];
    const melodyPattern: Record<number, string> = {
      0: 'E5',
      2: 'G5',
      4: 'D5',
      7: 'B4',
      8: 'C5',
      10: 'E5',
      12: 'A4',
      14: 'C5',
    };

    const tick = () => {
      const step = stepCounterRef.current % 16;
      const chordIdx = Math.floor(step / 4);
      setActiveStep(step);

      // Layer 1: Drums
      if (step === 0 || step === 8 || step === 10) audioEngine.triggerDrum('kick');
      if (step === 4 || step === 12) audioEngine.triggerDrum('snare');
      if (step % 2 === 0) audioEngine.triggerDrum('hihat');

      // Layer 2: Chords
      if (layerCount >= 2 && step % 4 === 0) {
        audioEngine.triggerChord('piano', chords[chordIdx], '2n', undefined, 0.72);
      }

      // Layer 3: Bass
      if (layerCount >= 3 && (step % 4 === 0 || step === 10)) {
        audioEngine.triggerNote('synth_bass', bassNotes[chordIdx], '4n', undefined, 0.76);
      }

      // Layer 4: Melody
      if (layerCount >= 4 && melodyPattern[step]) {
        audioEngine.triggerNote('kalimba', melodyPattern[step], '8n', undefined, 0.85);
      }

      stepCounterRef.current += 1;
      if (stepCounterRef.current >= 32) {
        stopDemo();
      }
    };

    tick();
    // 105 BPM -> 16th note = 143ms
    timerRef.current = window.setInterval(tick, 143);
  };

  // Demo 2: Play any Rhythm Style Recipe (16 steps looped 2 bars)
  const handlePlayRhythm = async (recipe: RhythmStyleRecipe) => {
    const demoKey = `rhythm-${recipe.id}`;
    if (playingId === demoKey) {
      stopDemo();
      return;
    }
    stopDemo();
    await audioEngine.ensureStarted();
    audioEngine.preloadInstruments([recipe.instrument]);

    setPlayingId(demoKey);
    stepCounterRef.current = 0;
    const stepMs = Math.round(60000 / recipe.demoBpm / 4);

    const tick = () => {
      const step = stepCounterRef.current % 16;
      setActiveStep(step);

      recipe.lanes.forEach((lane) => {
        if (lane.steps.includes(step)) {
          if (recipe.instrument === 'techno_kick') {
            audioEngine.triggerTechno(lane.pad as TechnoPadId);
          } else {
            audioEngine.triggerDrum(lane.pad as DrumPadId);
          }
        }
      });

      stepCounterRef.current += 1;
      if (stepCounterRef.current >= 32) {
        stopDemo();
      }
    };

    tick();
    timerRef.current = window.setInterval(tick, stepMs);
  };

  // Demo 3: Play a 4-chord progression live with chord highlight
  const handlePlayProgression = async (prog: ChordProgressionRecipe) => {
    const demoKey = `prog-${prog.id}`;
    if (playingId === demoKey) {
      stopDemo();
      return;
    }
    stopDemo();
    await audioEngine.ensureStarted();
    audioEngine.preloadInstruments(['piano']);

    setPlayingId(demoKey);
    stepCounterRef.current = 0;

    const tick = () => {
      const idx = stepCounterRef.current;
      if (idx >= prog.chords.length) {
        stopDemo();
        return;
      }
      setActiveChordIdx(idx);
      const chord = prog.chords[idx];
      audioEngine.triggerChord('piano', chord.notes, '2n', undefined, 0.8);
      stepCounterRef.current += 1;
    };

    tick();
    timerRef.current = window.setInterval(tick, 950);
  };

  // Demo 4: Compare overcrowded melody vs airy Question/Answer melody
  const handlePlayMelodyCompare = async (kind: 'crowded' | 'airy') => {
    const demoKey = `melody-${kind}`;
    if (playingId === demoKey) {
      stopDemo();
      return;
    }
    stopDemo();
    await audioEngine.ensureStarted();
    audioEngine.preloadInstruments(['piano']);

    setPlayingId(demoKey);
    stepCounterRef.current = 0;

    const crowdedNotes = [
      'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6',
      'B5', 'A5', 'G5', 'F5', 'E5', 'D5', 'E5', 'C5',
    ];
    const airyNotes: Array<string | null> = [
      'E5', null, 'G5', null, 'A5', null, null, null, // Question (monte + respire)
      'G5', null, 'E5', null, 'D5', null, 'C5', null, // Réponse (redescend calmement)
    ];

    const tick = () => {
      const step = stepCounterRef.current;
      if (step >= 16) {
        stopDemo();
        return;
      }
      setActiveStep(step);
      if (step === 0) audioEngine.triggerChord('piano', ['C3', 'E3', 'G3'], '1n', undefined, 0.52);
      if (step === 8) audioEngine.triggerChord('piano', ['F3', 'A3', 'C4'], '1n', undefined, 0.52);

      const note = kind === 'crowded' ? crowdedNotes[step] : airyNotes[step];
      if (note) {
        audioEngine.triggerNote('piano', note, kind === 'crowded' ? '16n' : '4n', undefined, 0.86);
      }
      stepCounterRef.current += 1;
    };

    tick();
    timerRef.current = window.setInterval(tick, 175);
  };

  const currentIdx = PROFESSOR_MODULES.findIndex((m) => m.id === activeModule);
  const currentMeta = PROFESSOR_MODULES[currentIdx] ?? PROFESSOR_MODULES[0];
  const visitedCount = Object.values(visitedModules).filter(Boolean).length;
  const checkedCount = Object.values(checkedItems).filter(Boolean).length;

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#DCE4EC] text-[#0F172A] flex flex-col">
      {/* En-tête du Professeur de Musique */}
      <header className="shrink-0 bg-white border-b border-[#CBD5E1] px-3 sm:px-4 py-1.5 shadow-xs">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#D97706] text-white flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap leading-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
                  Cours du Professeur · Composition &amp; Styles
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/60">
                  {allLevelsCompleted
                    ? `Diplômé ${totalLevels}/${totalLevels} ✓`
                    : `Parcours ${completedCount}/${totalLevels}`}
                </span>
              </div>
              <h1 className="text-xs sm:text-sm font-extrabold text-[#0F172A] truncate leading-tight mt-0.5">
                Apprendre à créer ses propres musiques de A à Z
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {playingId && (
              <button
                type="button"
                onClick={stopDemo}
                className="h-7 px-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopDemo();
                onBackToLevels();
              }}
              className="h-7 px-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[11px] font-bold text-[#334155] flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour aux 36 étapes</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopDemo();
                onOpenStudio();
              }}
              className="h-7 px-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Music className="w-3.5 h-3.5" />
              <span>Studio</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Corps principal : navigation 7 chapitres + contenu interactif scrollable dans l'écran */}
      <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-2.5 sm:px-4 py-2 flex flex-col gap-2 overflow-hidden">
        {/* Bandeau d'accueil compact du Professeur */}
        <section className="shrink-0 rounded-xl bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white px-3.5 py-2 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FBBF24]">
              <Trophy className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {allLevelsCompleted
                  ? 'Bravo pour avoir terminé toute la découverte de KlaSynth !'
                  : 'Bienvenue dans la classe de composition du Professeur'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#E2E8F0] leading-snug mt-0.5">
              Les règles simples pour démarrer un morceau, maîtriser chaque style de rythme, éviter les pièges et trouver votre son — cliquez sur{' '}
              <strong className="text-[#FDE68A]">Écouter</strong> pour entendre chaque exemple en direct !
            </p>
          </div>
          <div className="shrink-0 bg-white/10 border border-white/15 rounded-lg px-2.5 py-1 text-center">
            <div className="font-mono-tabular text-sm font-extrabold text-[#FBBF24] leading-none">
              {visitedCount}/{PROFESSOR_MODULES.length}
            </div>
            <div className="text-[9px] font-semibold text-[#CBD5E1] mt-0.5">cours vus</div>
          </div>
        </section>

        {/* Onglets des 7 cours */}
        <nav
          aria-label="Chapitres du professeur de musique"
          className="shrink-0 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5"
        >
          {PROFESSOR_MODULES.map((mod) => {
            const active = activeModule === mod.id;
            const seen = visitedModules[mod.id];
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => selectModule(mod.id)}
                style={active ? { backgroundColor: mod.accentColor, borderColor: mod.accentColor } : undefined}
                className={`rounded-xl border px-2 py-1.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-0.5 ${
                  active
                    ? 'text-white shadow-sm'
                    : 'bg-white hover:bg-[#F8FAFC] border-[#CBD5E1] text-[#1E293B]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono-tabular text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    Cours {mod.number}
                  </span>
                  {seen && !active && <CheckCircle2 className="w-3 h-3 text-[#16A34A]" />}
                </div>
                <span className="text-[11px] font-extrabold leading-tight truncate">{mod.shortTitle}</span>
              </button>
            );
          })}
        </nav>

        {/* Carte du cours actif : défilement fluide à l'intérieur sans dépasser l'écran */}
        <section className="flex-1 min-h-0 overflow-y-auto rounded-2xl bg-white border border-[#CBD5E1] p-3.5 sm:p-4 shadow-xs space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div>
              <div
                className="text-[11px] font-extrabold uppercase tracking-wider mb-0.5"
                style={{ color: currentMeta.accentColor }}
              >
                Cours {currentMeta.number} sur {PROFESSOR_MODULES.length}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-[#0F172A] leading-snug">
                {currentMeta.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">{currentMeta.subtitle}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={currentIdx <= 0}
                onClick={() => selectModule(PROFESSOR_MODULES[currentIdx - 1].id)}
                className="h-8 px-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#E2E8F0] disabled:opacity-35 border border-[#CBD5E1] text-xs font-bold text-[#334155] flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Précédent</span>
              </button>
              <button
                type="button"
                disabled={currentIdx >= PROFESSOR_MODULES.length - 1}
                onClick={() => selectModule(PROFESSOR_MODULES[currentIdx + 1].id)}
                className="h-8 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-35 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Cours suivant</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ================= COURS 1 : PAR OÙ COMMENCER ================= */}
          {activeModule === 'start' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#FFF7ED] border border-[#FDBA74] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#9A3412]">
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>Écoutez un morceau se construire couche par couche :</span>
                  </div>
                  {playingId?.startsWith('layers-') && activeStep >= 0 && (
                    <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded bg-[#EA580C] text-white">
                      Temps {activeStep + 1}/16
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([1, 2, 3, 4] as const).map((count) => {
                    const isPlayingThis = playingId === `layers-${count}`;
                    const labels = [
                      '1. Rythme seul',
                      '2. + Accords Piano',
                      '3. + Basse',
                      '4. + Mélodie (Complet)',
                    ];
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => void handlePlayLayersDemo(count)}
                        className={`h-10 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          isPlayingThis
                            ? 'bg-[#EA580C] border-[#C2410C] text-white shadow-sm'
                            : 'bg-white hover:bg-[#FFEDD5] border-[#FDBA74] text-[#9A3412]'
                        }`}
                      >
                        {isPlayingThis ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>{labels[count - 1]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {FOUR_LAYER_STEPS.map((item) => (
                  <div
                    key={item.layer}
                    className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        style={{ backgroundColor: item.color }}
                        className="text-[11px] font-extrabold text-white px-2 py-0.5 rounded-md"
                      >
                        Étape {item.layer}
                      </span>
                      <span className="text-[11px] font-bold text-[#475569]">{item.instrumentLabel}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">{item.name}</h3>
                    <p className="text-xs text-[#334155] leading-relaxed">{item.role}</p>
                    <div className="mt-auto rounded-lg bg-white border border-[#E2E8F0] px-2.5 py-2 text-xs text-[#1E293B]">
                      <strong className="text-[#0369A1]">Sur KlaSynth : </strong>
                      {item.howTo}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-[#1E3A8A]">
                <Lightbulb className="w-4 h-4 shrink-0 text-[#0284C7] mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Astuce anti-blocage :</strong> Vous n’êtes pas obligé de toujours commencer par la batterie !
                  Si vous avez une belle émotion en tête, commencez par <strong>4 accords au Piano</strong> en mode{' '}
                  <strong>Pas à pas (1t)</strong>, puis ajoutez la batterie ensuite. L’important est de poser une couche
                  à la fois.
                </p>
              </div>
            </div>
          )}

          {/* ================= COURS 2 : RYTHMES & STYLES ================= */}
          {activeModule === 'rhythms' && (
            <div className="space-y-3.5">
              <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                Un style musical se reconnaît avant tout à sa <strong>vitesse (BPM)</strong> et à la place de la{' '}
                <strong>Grosse caisse</strong> et de la <strong>Caisse claire</strong> sur les 16 cases. Cliquez sur{' '}
                <strong>Écouter</strong> pour ressentir chaque groove et recopier facilement la grille dans le Studio !
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {RHYTHM_STYLE_RECIPES.map((recipe) => {
                  const isPlayingThis = playingId === `rhythm-${recipe.id}`;
                  return (
                    <div
                      key={recipe.id}
                      className={`rounded-xl border p-3.5 flex flex-col gap-2.5 transition-all ${
                        isPlayingThis
                          ? 'bg-[#F0F9FF] border-[#0284C7] ring-2 ring-[#7DD3FC]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                              {recipe.name}
                            </h3>
                            <span className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded bg-[#E2E8F0] text-[#334155]">
                              {recipe.bpmRange}
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold text-[#475569] mt-0.5">{recipe.vibe}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handlePlayRhythm(recipe)}
                          style={isPlayingThis ? { backgroundColor: '#DC2626' } : { backgroundColor: recipe.accentColor }}
                          className="h-8 px-3 rounded-lg text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer hover:brightness-95"
                        >
                          {isPlayingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" />
                              <span>Écouter</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Mini grille 16 temps fidèle à KlaSynth */}
                      <div className="rounded-lg bg-white border border-[#E2E8F0] p-2 space-y-1.5 overflow-x-auto">
                        <div className="grid grid-cols-[70px_repeat(16,minmax(14px,1fr))] gap-0.5 items-center text-[9px] font-mono-tabular text-[#64748B]">
                          <span className="font-bold">Temps</span>
                          {Array.from({ length: 16 }, (_, s) => (
                            <span
                              key={s}
                              className={`text-center ${
                                isPlayingThis && activeStep === s
                                  ? 'font-black text-[#0284C7]'
                                  : s % 4 === 0
                                    ? 'font-bold text-[#0F172A]'
                                    : ''
                              }`}
                            >
                              {s + 1}
                            </span>
                          ))}
                        </div>
                        {recipe.lanes.map((lane) => (
                          <div
                            key={lane.label}
                            className="grid grid-cols-[70px_repeat(16,minmax(14px,1fr))] gap-0.5 items-center"
                          >
                            <span className="text-[10px] font-bold text-[#334155] truncate pr-1">
                              {lane.label}
                            </span>
                            {Array.from({ length: 16 }, (_, s) => {
                              const hit = lane.steps.includes(s);
                              const now = isPlayingThis && activeStep === s;
                              return (
                                <div
                                  key={s}
                                  style={hit ? { backgroundColor: lane.color } : undefined}
                                  className={`h-4 rounded-[3px] border transition-transform ${
                                    hit
                                      ? 'border-black/15'
                                      : s % 4 === 0
                                        ? 'bg-[#E2E8F0] border-[#CBD5E1]'
                                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                                  } ${now ? 'ring-2 ring-[#0284C7] scale-110 z-10' : ''}`}
                                />
                              );
                            })}
                          </div>
                        ))}
                      </div>

                      <p className="text-xs text-[#334155] leading-relaxed">{recipe.summary}</p>
                      <div className="mt-auto rounded-lg bg-white border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] text-[#0F172A]">
                        <strong className="text-[#0369A1]">Recette rapide : </strong>
                        {recipe.klasynthTip}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= COURS 3 : ACCORDS & ÉMOTIONS ================= */}
          {activeModule === 'harmony' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#FEF9C3] border border-[#FACC15] p-3">
                  <div className="text-xs font-extrabold text-[#854D0E]">Gamme Majeure (ex. Do Majeur)</div>
                  <p className="text-xs text-[#713F12] mt-1 leading-relaxed">
                    Lumineux, joyeux, ouvert, rassurant. Idéal pour la pop, les musiques solaires et les refrains optimistes.
                  </p>
                </div>
                <div className="rounded-xl bg-[#EDE9FE] border border-[#A78BFA] p-3">
                  <div className="text-xs font-extrabold text-[#5B21B6]">Gamme Mineure (ex. La Mineur)</div>
                  <p className="text-xs text-[#4C1D95] mt-1 leading-relaxed">
                    Mélancolique, intense, profond, cinéma ou rap/électro. Parfait pour transmettre de l’émotion forte.
                  </p>
                </div>
                <div className="rounded-xl bg-[#DCFCE7] border border-[#4ADE80] p-3">
                  <div className="text-xs font-extrabold text-[#166534]">Gamme Pentatonique</div>
                  <p className="text-xs text-[#14532D] mt-1 leading-relaxed">
                    5 notes magiques : même en jouant au hasard, tout sonne doux, fluide et naturel (Kalimba, Guitare, Lo-Fi).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {CHORD_PROGRESSIONS.map((prog) => {
                  const isPlayingThis = playingId === `prog-${prog.id}`;
                  const keys = formatKeysForLayout(prog.azertyKeys, prog.qwertyKeys, layout);
                  return (
                    <div
                      key={prog.id}
                      className={`rounded-xl border p-3.5 flex flex-col gap-2.5 transition-all ${
                        isPlayingThis
                          ? 'bg-[#F5F3FF] border-[#7C3AED] ring-2 ring-[#C4B5FD]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">{prog.name}</h3>
                          <p className="text-[11px] font-bold text-[#6D28D9] mt-0.5">
                            {prog.emotion} · <span className="font-mono-tabular">{prog.roman}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handlePlayProgression(prog)}
                          className={`h-8 px-3 rounded-lg text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                            isPlayingThis
                              ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                              : 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                          }`}
                        >
                          {isPlayingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" />
                              <span>Écouter</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {prog.chords.map((c, idx) => {
                          const lit = isPlayingThis && activeChordIdx === idx;
                          return (
                            <div
                              key={`${prog.id}-${idx}`}
                              className={`rounded-lg border p-2 text-center transition-all ${
                                lit
                                  ? 'bg-[#7C3AED] border-[#5B21B6] text-white scale-[1.03] shadow-sm'
                                  : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                              }`}
                            >
                              <div className="flex items-center justify-center gap-1 mb-0.5">
                                <kbd
                                  className={`font-mono-tabular text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                    lit ? 'bg-white/25 text-white' : 'bg-[#0F172A] text-white'
                                  }`}
                                >
                                  {keys[idx]}
                                </kbd>
                              </div>
                              <div className="text-sm font-extrabold">{c.symbol}</div>
                              <div className={`text-[10px] ${lit ? 'text-white/85' : 'text-[#64748B]'}`}>
                                {c.french}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-[11px] text-[#475569]">
                        <strong>Esprit :</strong> {prog.famousExamples}
                      </p>
                      <div className="mt-auto rounded-lg bg-white border border-[#E2E8F0] px-2.5 py-1.5 text-xs text-[#1E293B]">
                        <strong className="text-[#6D28D9]">Astuce : </strong>
                        {prog.tip}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= COURS 4 : MÉLODIE QUI RESTE ================= */}
          {activeModule === 'melody' && (
            <div className="space-y-4">
              {/* Comparateur audio direct : surchargé vs aéré */}
              <div className="rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] p-3.5 space-y-2.5">
                <div className="text-xs sm:text-sm font-extrabold text-[#065F46] flex items-center gap-2">
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>Comparez à l’oreille : la différence entre une mélodie étouffée et une vraie mélodie !</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handlePlayMelodyCompare('crowded')}
                    className={`rounded-xl border p-3 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      playingId === 'melody-crowded'
                        ? 'bg-[#DC2626] border-[#B91C1C] text-white'
                        : 'bg-white hover:bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">❌ Trop chargée (sans aucun silence)</div>
                      <div className="text-[11px] opacity-85 mt-0.5">
                        16 notes collées d’affilée : on ne retient rien.
                      </div>
                    </div>
                    {playingId === 'melody-crowded' ? (
                      <Square className="w-4 h-4 fill-current shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 fill-current shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePlayMelodyCompare('airy')}
                    className={`rounded-xl border p-3 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      playingId === 'melody-airy'
                        ? 'bg-[#059669] border-[#047857] text-white'
                        : 'bg-white hover:bg-[#D1FAE5] border-[#6EE7B7] text-[#065F46]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">✅ Aérée (Question → Silence → Réponse)</div>
                      <div className="text-[11px] opacity-85 mt-0.5">
                        Juste 7 notes bien placées : ça chante immédiatement !
                      </div>
                    </div>
                    {playingId === 'melody-airy' ? (
                      <Square className="w-4 h-4 fill-current shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 fill-current shrink-0" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  {
                    n: '1',
                    title: 'La règle Question / Réponse',
                    text: 'Sur les temps 1 à 8, faites monter votre phrase (la « question »). Sur les temps 9 à 16, redescendez vers la note de départ (la « réponse »). C’est le secret de toutes les belles chansons.',
                  },
                  {
                    n: '2',
                    title: 'Le silence est une note !',
                    text: 'Utilisez le bouton « Silence » en mode Pas à pas ! Une mélodie qui s’arrête 1 ou 2 temps donne envie au cerveau de chanter la suite.',
                  },
                  {
                    n: '3',
                    title: '3 à 5 notes suffisent largement',
                    text: 'Évitez de sauter tout le temps d’un bout à l’autre du clavier. Jouez surtout des touches voisines (ex. D, F, G, H) avec un seul grand saut pour l’émotion.',
                  },
                  {
                    n: '4',
                    title: 'Répéter à 80%, varier à 20%',
                    text: 'Répétez votre petit motif en Section A et B, et changez juste les 2 dernières notes à la fin : c’est ce qui rend un morceau addictif.',
                  },
                  {
                    n: '5',
                    title: 'Séparer les hauteurs (Octave +1)',
                    text: 'Si vos accords sont au Piano (Octave 0), passez votre mélodie en Octave +1 (touche X) : les deux pistes ne se mélangeront jamais.',
                  },
                  {
                    n: '6',
                    title: 'Fredonner avant de jouer',
                    text: 'Lancez votre boucle Batterie + Accords, fredonnez un petit air dans votre tête, puis retrouvez ces 3 ou 4 notes calmement en mode Pas à pas.',
                  },
                ].map((card) => (
                  <div
                    key={card.n}
                    className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-[#059669] text-white font-mono-tabular text-xs font-extrabold flex items-center justify-center shrink-0">
                        {card.n}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#0F172A]">{card.title}</h3>
                    </div>
                    <p className="text-xs text-[#334155] leading-relaxed">{card.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= COURS 5 : STRUCTURE A -> E ================= */}
          {activeModule === 'structure' && (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                Le secret pour passer d’une simple boucle qui tourne en rond à une <strong>vraie chanson</strong>,
                c’est de raconter une histoire avec des <strong>hauts et des bas d’énergie</strong> grâce aux{' '}
                <strong>Sections A, B, C, D, E…</strong> et à l’<strong>Arrangeur</strong>.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                {SONG_STRUCTURE_BLUEPRINT.map((sec) => (
                  <div
                    key={sec.letter}
                    className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="w-7 h-7 rounded-lg bg-[#D97706] text-white font-mono-tabular text-sm font-black flex items-center justify-center">
                        {sec.letter}
                      </span>
                      <div className="flex items-end gap-0.5 h-5" title={`Énergie ${sec.energy}/5`}>
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <span
                            key={lvl}
                            style={{ height: `${lvl * 4}px` }}
                            className={`w-1.5 rounded-xs ${
                              lvl <= sec.energy ? 'bg-[#D97706]' : 'bg-[#CBD5E1]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <h3 className="text-xs font-extrabold text-[#0F172A]">{sec.role}</h3>
                    <p className="text-[11px] font-semibold text-[#0369A1] leading-snug">
                      {sec.instruments}
                    </p>
                    <p className="text-[11px] text-[#475569] leading-relaxed mt-auto">{sec.tip}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#FFFBEB] border border-[#F59E0B] p-3.5 space-y-1.5 text-xs text-[#78350F]">
                <div className="font-extrabold text-sm flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#D97706]" />
                  <span>La méthode rapide des pros sur KlaSynth (en 2 minutes) :</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                  <li>
                    <strong>Créez d’abord votre Refrain complet en Section A</strong> (avec tous vos instruments préférés).
                  </li>
                  <li>
                    Cliquez sur <strong>→B</strong>, <strong>→C</strong>, <strong>→D</strong> pour dupliquer votre boucle.
                  </li>
                  <li>
                    <strong>Allégez A</strong> (enlevez la batterie et la basse → ça devient votre Intro !),{' '}
                    <strong>allégez B</strong> (gardez juste batterie + accords → votre Couplet !), et gardez{' '}
                    <strong>D au maximum</strong> (votre Refrain explosif !).
                  </li>
                  <li>
                    Ouvrez l’<strong>Arrangeur</strong> et cliquez sur l’ordre voulu :{' '}
                    <code className="font-mono-tabular bg-white px-1.5 py-0.5 rounded border border-[#FCD34D]">
                      A → B → B → C → D → D → E
                    </code>{' '}
                    puis activez <strong>Enchaîner (B)</strong> !
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* ================= COURS 6 : CE QUI SE FAIT / NE SE FAIT PAS ================= */}
          {activeModule === 'rules' && (
            <div className="space-y-3">
              <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                En musique il n’y a pas de « police » — vous avez le droit d’expérimenter ! Mais connaître ces{' '}
                <strong>6 règles d’or du son propre</strong> vous fera gagner des mois et évitera tout de suite l’effet
                « brouillon » ou « bouillie sonore ».
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {DO_DONT_RULES.map((rule) => (
                  <div
                    key={rule.title}
                    className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3.5 flex flex-col gap-2"
                  >
                    <h3 className="text-sm font-extrabold text-[#0F172A]">{rule.title}</h3>
                    <div className="rounded-lg bg-[#ECFDF5] border border-[#86EFAC] px-2.5 py-2 text-xs text-[#14532D] flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                      <div>
                        <strong>À faire : </strong>
                        {rule.doText}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#FEF2F2] border border-[#FCA5A5] px-2.5 py-2 text-xs text-[#7F1D1D] flex items-start gap-2">
                      <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                      <div>
                        <strong>À éviter : </strong>
                        {rule.dontText}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#475569] leading-relaxed mt-auto">
                      <strong className="text-[#0F172A]">Pourquoi ? </strong>
                      {rule.why}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= COURS 7 : AMÉLIORER & APPORTER SA TOUCHE ================= */}
          {activeModule === 'signature' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SIGNATURE_IDEAS.map((idea) => (
                  <div
                    key={idea.title}
                    className="rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#312E81]">
                      <Sparkles className="w-4 h-4 text-[#4F46E5] shrink-0" />
                      <span>{idea.title}</span>
                    </div>
                    <div className="text-xs font-bold text-[#4338CA] bg-white/80 rounded-lg px-2.5 py-1 border border-[#C7D2FE]">
                      {idea.combo}
                    </div>
                    <p className="text-xs text-[#3730A3] leading-relaxed">{idea.secret}</p>
                  </div>
                ))}
              </div>

              {/* 3 petits gestes magiques pour améliorer n'importe quel morceau */}
              <div className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3.5 space-y-2">
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  3 astuces rapides pour passer d’un morceau « sympa » à un morceau « waouh ! »
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[#334155]">
                  <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                    <strong className="text-[#0284C7] block mb-1">1. Le « Silence avant le Drop »</strong>
                    Enlevez juste la batterie sur les cases 13 à 16 de votre Couplet (Section B) : quand le Refrain
                    (Section C) démarre, il paraît 2 fois plus puissant !
                  </div>
                  <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                    <strong className="text-[#7C3AED] block mb-1">2. L’Arpège discret en fond</strong>
                    Ajoutez une Harpe ou un Piano doux en mode <strong>Arpège ↑</strong> au volume 50% derrière vos
                    accords : ça donne immédiatement de la vie et du mouvement.
                  </div>
                  <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                    <strong className="text-[#EA580C] block mb-1">3. Jouer en direct sur sa boucle</strong>
                    Une fois votre boucle lancée, amusez-vous avec les boutons <strong>Haché (U)</strong>,{' '}
                    <strong>Montée (I)</strong> ou le <strong>Filtre</strong> pendant l’écoute ou la vidéo !
                  </div>
                </div>
              </div>

              {/* Check-list interactive avant export */}
              <div className="rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#065F46]">
                    Check-list du Professeur avant d’exporter votre musique en WAV
                  </h3>
                  <span className="font-mono-tabular text-xs font-extrabold px-2 py-0.5 rounded bg-white text-[#047857] border border-[#6EE7B7]">
                    {checkedCount}/{FINAL_PRODUCER_CHECKLIST.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {FINAL_PRODUCER_CHECKLIST.map((item, idx) => {
                    const checked = Boolean(checkedItems[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className={`text-left rounded-lg border px-2.5 py-2 text-xs flex items-start gap-2 cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#059669] border-[#047857] text-white'
                            : 'bg-white hover:bg-[#D1FAE5]/60 border-[#A7F3D0] text-[#064E3B]'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                            checked
                              ? 'bg-white text-[#059669] border-white'
                              : 'border-[#6EE7B7] bg-[#ECFDF5]'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span className="leading-snug font-medium">{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Appel à l'action final */}
              <div className="rounded-xl bg-[#0F172A] text-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm sm:text-base font-extrabold">
                    À vous de jouer, futur artiste !
                  </div>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">
                    Lancez le Studio complet pour créer votre premier morceau — et cliquez sur le bouton{' '}
                    <strong className="text-[#FDE68A]">Aide IA</strong> en bas à droite si vous voulez me poser une
                    question précise pendant que vous composez !
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopDemo();
                    onOpenStudio();
                  }}
                  className="h-10 px-4 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer shrink-0 shadow-sm"
                >
                  <Music className="w-4 h-4" />
                  <span>Composer dans le Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
