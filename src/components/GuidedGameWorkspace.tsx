import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Disc3,
  Eye,
  FileMusic,
  FolderOpen,
  Gamepad2,
  GraduationCap,
  Guitar,
  Keyboard,
  Layers,
  Lightbulb,
  ListMusic,
  Mic,
  Pause,
  Piano,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Tv,
  Undo2,
  Volume2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import {
  DIFFICULTY_STYLES,
  GAME_CHAPTERS,
  GUIDED_GAME_LESSONS,
  GameDemoStep,
  GameDemoTarget,
  GameLessonId,
  getGameChapter,
  hasGameFeature,
  isNewGameFeature,
} from '../data/guidedGameLessons';
import {
  ARP_MODES,
  DRUM_PADS,
  formatScaleDisplayName,
  getChordPrimaryLabel,
  getInstrumentById,
  getMelodyPrimaryLabel,
  getMelodySecondaryLabel,
  SCALES,
  STEP_REC_OPTIONS,
  transposeNote,
} from '../data/musicTheory';
import {
  ArpMode,
  ChordSlot,
  DrumPadId,
  FxState,
  InstrumentId,
  KeyboardLayout,
  LooperNoteEvent,
  MelodySlot,
  NoteNotation,
  ScaleDefinition,
  SectionId,
  StepRecSpan,
} from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';
import {
  getChordKeyGuideBadge,
  getMelodyKeyGuideBadge,
  RealInstrumentView,
} from '../utils/realInstrumentGuide';
import { RealInstrumentBoard } from './RealInstrumentBoard';
import { MusicProfessorMasterclass } from './MusicProfessorMasterclass';

type GamePhase = 'briefing' | 'demo' | 'practice';

interface GuidedGameWorkspaceProps {
  currentIndex: number;
  completedIds: GameLessonId[];
  stepProgress: number;
  justCompleted: boolean;
  layout: KeyboardLayout;
  noteNotation: NoteNotation;
  scale: ScaleDefinition;
  scaleId: string;
  activeInstrument: InstrumentId;
  activeSlotIndex: number;
  quickSlots: InstrumentId[];
  pressedCodes: Set<string>;
  isPlaying: boolean;
  isRecording: boolean;
  metronomeOn: boolean;
  currentStep: number;
  activeDrumLane: DrumPadId;
  events: LooperNoteEvent[];
  stepRecActive: boolean;
  stepRecSpan: StepRecSpan;
  sequencerCursorStep: number;
  arpMode: ArpMode;
  octaveShift: number;
  fx: FxState;
  sections: SectionId[];
  activeSection: SectionId;
  chainSections: boolean;
  realInstrumentOpen: boolean;
  realInstrumentView: RealInstrumentView;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  directBoardFlash: { note: string; at: number } | null;
  hoveredGuideCue: { notes: string[]; chordSymbol: string | null } | null;
  onSelectLevel: (index: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onResetProgress: () => void;
  onExitToStudio: () => void;
  onClearCurrentMelody: () => void;
  onToggleLayout: () => void;
  onToggleNoteNotation: () => void;
  onSelectSlot: (slotIndex: number) => void;
  onSelectScale: (scaleId: string) => void;
  onPressChord: (chord: ChordSlot) => void;
  onReleaseChord: (chord: ChordSlot) => void;
  onPressMelody: (slot: MelodySlot) => void;
  onReleaseMelody: (slot: MelodySlot) => void;
  onTogglePlay: () => void;
  onToggleRec: () => void;
  onToggleMetronome: () => void;
  onUndo: () => void;
  onStepClick: (step: number) => void;
  onSelectDrumLane: (lane: DrumPadId) => void;
  onToggleStepRec: () => void;
  onChangeStepRecSpan: (span: StepRecSpan) => void;
  onStepRecRest: () => void;
  onCycleArp: () => void;
  onOctaveDown: () => void;
  onOctaveUp: () => void;
  onChangeFx: (patch: Partial<FxState>) => void;
  onSelectSection: (sec: SectionId) => void;
  onAddSection: () => void;
  onCopySectionToNext: () => void;
  onToggleChainSections: () => void;
  onToggleRealInstrument: () => void;
  onSelectRealInstrumentView: (view: RealInstrumentView) => void;
  onPlayDirectBoardNote: (noteName: string, cueLabel: string) => void;
  onHoverGuideCue: (notes: string[], chordSymbol: string | null) => void;
  onOpenLibrary: () => void;
  onOpenMixer: () => void;
  onOpenInstrumentFx: () => void;
  onOpenPresets: () => void;
  onOpenSampleStudio: () => void;
  onOpenMidiMode: () => void;
  onOpenTablature: () => void;
  onOpenSongsModal: () => void;
  onOpenPocketLcd: () => void;
  onOpenCloudSync: () => void;
  onStutterChange: (active: boolean) => void;
  onFilterRiseChange: (active: boolean) => void;
  onRecoverAudio: () => void;
}

const DRUM_LANES_SIMPLE: DrumPadId[] = ['kick', 'snare', 'hihat', 'clap'];

export const GuidedGameWorkspace: React.FC<GuidedGameWorkspaceProps> = ({
  currentIndex,
  completedIds,
  stepProgress,
  justCompleted,
  layout,
  noteNotation,
  scale,
  scaleId,
  activeInstrument,
  activeSlotIndex,
  quickSlots,
  pressedCodes,
  isPlaying,
  isRecording,
  metronomeOn,
  currentStep,
  activeDrumLane,
  events,
  stepRecActive,
  stepRecSpan,
  sequencerCursorStep,
  arpMode,
  octaveShift,
  fx,
  sections,
  activeSection,
  chainSections,
  realInstrumentOpen,
  realInstrumentView,
  mutedTracks,
  directBoardFlash,
  hoveredGuideCue,
  onSelectLevel,
  onNext,
  onPrev,
  onResetProgress,
  onExitToStudio,
  onClearCurrentMelody,
  onToggleLayout,
  onToggleNoteNotation,
  onSelectSlot,
  onSelectScale,
  onPressChord,
  onReleaseChord,
  onPressMelody,
  onReleaseMelody,
  onTogglePlay,
  onToggleRec,
  onToggleMetronome,
  onUndo,
  onStepClick,
  onSelectDrumLane,
  onToggleStepRec,
  onChangeStepRecSpan,
  onStepRecRest,
  onCycleArp,
  onOctaveDown,
  onOctaveUp,
  onChangeFx,
  onSelectSection,
  onAddSection,
  onCopySectionToNext,
  onToggleChainSections,
  onToggleRealInstrument,
  onSelectRealInstrumentView,
  onPlayDirectBoardNote,
  onHoverGuideCue,
  onOpenLibrary,
  onOpenMixer,
  onOpenInstrumentFx,
  onOpenPresets,
  onOpenSampleStudio,
  onOpenMidiMode,
  onOpenTablature,
  onOpenSongsModal,
  onOpenPocketLcd,
  onOpenCloudSync,
  onStutterChange,
  onFilterRiseChange,
  onRecoverAudio,
}) => {
  const [showTip, setShowTip] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);
  const [professorOpen, setProfessorOpen] = useState(false);

  // Cycle pédagogique en 3 phases calmes : briefing (pop-up) -> demo (lente + bulles sur nouvelles touches) -> practice (validation manuelle)
  const [phase, setPhase] = useState<GamePhase>('briefing');
  const [demoStepIdx, setDemoStepIdx] = useState<number>(-1);
  const [calloutRect, setCalloutRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const demoTimersRef = useRef<number[]>([]);
  const soundRecoverFlashRef = useRef<number | null>(null);
  const [soundRecoveredBanner, setSoundRecoveredBanner] = useState(false);

  const total = GUIDED_GAME_LESSONS.length;
  const safeIdx = Math.max(0, Math.min(total - 1, currentIndex));
  const lesson = GUIDED_GAME_LESSONS[safeIdx];
  const chapter = getGameChapter(lesson.chapter);
  const isDone = completedIds.includes(lesson.id);
  const allDone = completedIds.length >= total;
  const diffStyle = DIFFICULTY_STYLES[lesson.difficulty];
  const progressClamped = Math.min(lesson.targetCount, isDone ? lesson.targetCount : stepProgress);
  const pct = Math.round((progressClamped / Math.max(1, lesson.targetCount)) * 100);
  const keysHint = lesson.getKeys(layout);
  const checklist = lesson.getChecklist(layout);

  const scaleRef = useRef(scale);
  const activeInstRef = useRef(activeInstrument);
  const octaveRef = useRef(octaveShift);
  scaleRef.current = scale;
  activeInstRef.current = activeInstrument;
  octaveRef.current = octaveShift;

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  const stopDemoAndPractice = useCallback(() => {
    clearDemoTimers();
    setPhase('practice');
    setDemoStepIdx(-1);
    setCalloutRect(null);
  }, [clearDemoTimers]);

  const handleOpenProfessor = useCallback(() => {
    clearDemoTimers();
    setDemoStepIdx(-1);
    setCalloutRect(null);
    setMapOpen(false);
    setProfessorOpen(true);
  }, [clearDemoTimers]);

  const playDemoStepSound = useCallback((step: GameDemoStep) => {
    if (!step.sound) return;
    const playNow = () => {
      const s = step.sound!;
      const curScale = scaleRef.current;
      const curInst = activeInstRef.current;
      const melodyInst: InstrumentId =
        curInst === 'drums' || curInst === 'techno_kick' || curInst === 'sampler'
          ? 'piano'
          : curInst;
      const cfg = getInstrumentById(melodyInst);

      if (s.kind === 'click') {
        audioEngine.triggerMetronome(false);
      } else if (s.kind === 'drum') {
        audioEngine.triggerDrum(s.pad);
      } else if (s.kind === 'melody') {
        const slot = curScale.melody[s.index];
        if (!slot) return;
        const note = transposeNote(slot.note, octaveRef.current + (cfg.octaveOffset ?? 0));
        audioEngine.triggerNote(melodyInst, note, '4n', undefined, 0.85);
      } else if (s.kind === 'chord') {
        const chord = curScale.chords[s.index];
        if (!chord) return;
        const raw = melodyInst === 'ukulele' ? chord.ukuleleNotes : chord.notes;
        const extraOct = s.octaveOffset ?? 0;
        const notes = raw.map((n) => transposeNote(n, extraOct + (cfg.octaveOffset ?? 0)));
        if (s.arpeggiate) {
          notes.forEach((n, i) => {
            const tId = window.setTimeout(() => {
              audioEngine.triggerNote(melodyInst, n, '8n', undefined, 0.82);
            }, i * 260);
            demoTimersRef.current.push(tId);
          });
        } else {
          audioEngine.triggerChord(melodyInst, notes, '2n', undefined, 0.82, false);
        }
      }
    };

    if (audioEngine.isReady()) {
      playNow();
    } else {
      void audioEngine.ensureStarted().then(playNow);
    }
  }, []);

  const currentDemoStep: GameDemoStep | null =
    phase === 'demo' && demoStepIdx >= 0 && demoStepIdx < lesson.demoSteps.length
      ? lesson.demoSteps[demoStepIdx]
      : null;

  const advanceDemoTo = useCallback(
    (stepIndex: number) => {
      clearDemoTimers();
      const steps = lesson.demoSteps;
      if (stepIndex >= steps.length) {
        setPhase('practice');
        setDemoStepIdx(-1);
        setCalloutRect(null);
        return;
      }
      setPhase('demo');
      setDemoStepIdx(stepIndex);
      const step = steps[stepIndex];
      playDemoStepSound(step);

      // Sur une NOUVELLE touche (isNewKey === true) : on met en pause sur sa petite bulle explicative !
      // Sur une touche déjà connue : elle s'éclaire calmement puis passe à la suivante après durationMs.
      if (!step.isNewKey) {
        const t = window.setTimeout(() => {
          advanceDemoTo(stepIndex + 1);
        }, Math.max(1050, step.durationMs));
        demoTimersRef.current.push(t);
      }
    },
    [clearDemoTimers, lesson.demoSteps, playDemoStepSound]
  );

  const handleStartDemoFromBriefing = useCallback(() => {
    void audioEngine.ensureStarted();
    if (lesson.demoSteps.length === 0) {
      stopDemoAndPractice();
      return;
    }
    advanceDemoTo(0);
  }, [advanceDemoTo, lesson.demoSteps.length, stopDemoAndPractice]);

  const handleReopenBriefing = useCallback(() => {
    clearDemoTimers();
    setDemoStepIdx(-1);
    setCalloutRect(null);
    setPhase('briefing');
  }, [clearDemoTimers]);

  // Quand on arrive sur un nouveau niveau : on ouvre le Pop-up de Briefing calme (jamais de démo précipitée !)
  useEffect(() => {
    clearDemoTimers();
    setDemoStepIdx(-1);
    setCalloutRect(null);
    setPhase('briefing');
    setShowTip(true);
    return () => {
      clearDemoTimers();
    };
  }, [safeIdx, clearDemoTimers]);

  // Mesurer la position exacte à l'écran de la NOUVELLE touche pour y ancrer sa bulle pop-up
  useEffect(() => {
    if (phase !== 'demo' || !currentDemoStep || !currentDemoStep.isNewKey) {
      setCalloutRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(
        `[data-demo-target="${currentDemoStep.target}"]`
      ) as HTMLElement | null;
      if (!el) {
        setCalloutRect(null);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      setCalloutRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    measure();
    const raf = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [phase, currentDemoStep]);

  // Raccourcis clavier dédiés au flux pédagogique (en phase capture pour ne pas déclencher le synthé pendant un pop-up !)
  useEffect(() => {
    const onKeyCapture = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      // 1. Pop-up de Briefing ouvert : Entrée / Espace lance la démo, Échap passe directement à la pratique
      if (phase === 'briefing' && !mapOpen) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          handleStartDemoFromBriefing();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          stopDemoAndPractice();
        }
        return;
      }

      // 2. Pop-up sur une nouvelle touche pendant la démo : Entrée / Espace passe à l'étape suivante de la démo
      if (phase === 'demo' && currentDemoStep?.isNewKey) {
        if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          advanceDemoTo(demoStepIdx + 1);
        } else if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          stopDemoAndPractice();
        }
        return;
      }

      // 3. Pendant une démo non-pop-up : Échap arrête pour jouer tout de suite
      if (phase === 'demo') {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          stopDemoAndPractice();
        }
        return;
      }

      // 4. En mode Pratique : Shift + N passe manuellement au niveau suivant quand le joueur est prêt !
      if (
        phase === 'practice' &&
        e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.code === 'KeyN'
      ) {
        if (safeIdx < total - 1) {
          e.preventDefault();
          e.stopPropagation();
          onNext();
        }
      }
    };

    window.addEventListener('keydown', onKeyCapture, true);
    return () => window.removeEventListener('keydown', onKeyCapture, true);
  }, [
    phase,
    mapOpen,
    currentDemoStep,
    demoStepIdx,
    safeIdx,
    total,
    handleStartDemoFromBriefing,
    stopDemoAndPractice,
    advanceDemoTo,
    onNext,
  ]);

  const demoTarget: GameDemoTarget | null = currentDemoStep ? currentDemoStep.target : null;
  const isDemoHit = (t: GameDemoTarget): boolean => demoTarget === t;

  // Style bleu lumineux sur la touche actuellement démontrée
  const demoGlow = (t: GameDemoTarget): string =>
    isDemoHit(t)
      ? 'ring-4 ring-[#0284C7] ring-offset-2 bg-[#0284C7]! text-white! border-[#0369A1]! shadow-lg scale-[1.03] z-20 relative'
      : '';

  // Features débloquées
  const showMelody8 = hasGameFeature(lesson, 'melody8');
  const showChords = hasGameFeature(lesson, 'chords6');
  const showTransport = hasGameFeature(lesson, 'transport');
  const showSlots = hasGameFeature(lesson, 'slots3') || hasGameFeature(lesson, 'slots6');
  const showDrumsLanes = hasGameFeature(lesson, 'drumsLanes');
  const showStepRec = hasGameFeature(lesson, 'stepRec');
  const showArp = hasGameFeature(lesson, 'arp');
  const showOctave = hasGameFeature(lesson, 'octave');
  const showScales = hasGameFeature(lesson, 'scales');
  const showLibrary = hasGameFeature(lesson, 'library');
  const showRealBoard = hasGameFeature(lesson, 'realBoard');
  const showFxControls = hasGameFeature(lesson, 'fxControls');
  const showLivePunchFx = hasGameFeature(lesson, 'livePunchFx');
  const showSections = hasGameFeature(lesson, 'sections');
  const showAddSection = hasGameFeature(lesson, 'addSection');
  const showMixer = hasGameFeature(lesson, 'mixer');
  const showFxModal = hasGameFeature(lesson, 'fxModal');
  const showPresets = hasGameFeature(lesson, 'presets');
  const showSampleStudio = hasGameFeature(lesson, 'sampleStudio');
  const showMidiMode = hasGameFeature(lesson, 'midiMode');
  const showTablature = hasGameFeature(lesson, 'tablature');
  const showSongsExport = hasGameFeature(lesson, 'songsExport');
  const showLcd = hasGameFeature(lesson, 'lcd');
  const showSync = hasGameFeature(lesson, 'sync');

  const visibleMelodySlots = showMelody8 ? scale.melody : scale.melody.slice(0, 4);

  const activeNotesInScale = useMemo(() => {
    const notes: string[] = [];
    for (const s of scale.melody) {
      if (pressedCodes.has(s.code)) notes.push(transposeNote(s.note, octaveShift));
    }
    for (const c of scale.chords) {
      if (pressedCodes.has(c.code)) {
        const chordNotes = activeInstrument === 'ukulele' ? c.ukuleleNotes : c.notes;
        notes.push(...chordNotes);
      }
    }
    if (hoveredGuideCue && notes.length === 0) {
      notes.push(...hoveredGuideCue.notes);
    }
    if (directBoardFlash && Date.now() - directBoardFlash.at < 500) {
      notes.push(directBoardFlash.note);
    }
    return notes;
  }, [activeInstrument, directBoardFlash, hoveredGuideCue, octaveShift, pressedCodes, scale]);

  const activeStepsForTrack = useMemo(() => {
    const set = new Set<number>();
    for (const ev of events) {
      if ((ev.section ?? 'A') !== activeSection) continue;
      if (ev.instrument !== activeInstrument) continue;
      if (activeInstrument === 'drums' && ev.notes[0] !== activeDrumLane) continue;
      set.add(ev.step);
    }
    return set;
  }, [activeDrumLane, activeInstrument, activeSection, events]);

  const sectionHasEvents = (sec: SectionId) => events.some((e) => (e.section ?? 'A') === sec);

  const currentArp = ARP_MODES.find((m) => m.id === arpMode) ?? ARP_MODES[0];
  const isPercussion = activeInstrument === 'drums' || activeInstrument === 'techno_kick';
  const guidedStepsSet = useMemo(
    () => new Set(lesson.guidedSequencerSteps ?? []),
    [lesson.guidedSequencerSteps]
  );

  // Sur le niveau 1 en mode Pratique, mettre en avant la prochaine touche à jouer
  const nextGuidedMelodyIdx =
    lesson.id === 'L01_FOUR_NOTES' && phase === 'practice' && !isDone
      ? Math.min(3, progressClamped)
      : -1;

  const isAnyTrackMuted = Object.values(mutedTracks).some(Boolean);

  const handleClickRecoverAudio = () => {
    onRecoverAudio();
    setSoundRecoveredBanner(true);
    if (soundRecoverFlashRef.current !== null) {
      window.clearTimeout(soundRecoverFlashRef.current);
    }
    soundRecoverFlashRef.current = window.setTimeout(() => {
      setSoundRecoveredBanner(false);
    }, 2400);
  };

  // Calcul géométrique de la petite bulle pop-up pointant vers une NOUVELLE touche
  const anchoredPopupStyle = useMemo(() => {
    if (!calloutRect || typeof window === 'undefined') return null;
    const popupW = Math.min(340, window.innerWidth - 24);
    const estH = 195;
    const centerX = calloutRect.left + calloutRect.width / 2;
    const left = Math.max(12, Math.min(window.innerWidth - popupW - 12, centerX - popupW / 2));
    const spaceBelow = window.innerHeight - (calloutRect.top + calloutRect.height);
    const placeBelow = spaceBelow >= estH + 18 || calloutRect.top < estH + 24;
    const top = placeBelow
      ? Math.min(window.innerHeight - estH - 12, calloutRect.top + calloutRect.height + 14)
      : Math.max(12, calloutRect.top - estH - 14);
    const arrowLeft = Math.max(20, Math.min(popupW - 20, centerX - left));
    return { left, top, width: popupW, placeBelow, arrowLeft };
  }, [calloutRect]);

  if (professorOpen) {
    return (
      <MusicProfessorMasterclass
        layout={layout}
        allLevelsCompleted={allDone}
        completedCount={completedIds.length}
        totalLevels={total}
        onBackToLevels={() => setProfessorOpen(false)}
        onOpenStudio={() => {
          setProfessorOpen(false);
          onExitToStudio();
        }}
      />
    );
  }

  return (
    <div className="h-dvh w-screen overflow-y-auto sm:overflow-hidden overflow-x-hidden bg-[#DCE4EC] text-[#0F172A] flex flex-col">
      {/* ============================================================
          1. BARRE SUPÉRIEURE DU MODE JEU (36 NIVEAUX / 12 MÉLODIES)
         ============================================================ */}
      <header className="shrink-0 bg-white border-b border-[#CBD5E1] px-2.5 sm:px-4 py-1.5 shadow-xs">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white shadow-xs ${
                isDone || justCompleted
                  ? 'bg-[#16A34A]'
                  : allDone
                    ? 'bg-[#D97706]'
                    : 'bg-[#EA580C]'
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
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap leading-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#EA580C]">
                  {chapter.title}
                </span>
                <span className="text-[10px] font-semibold text-[#64748B]">
                  · Niv. {lesson.number}/{total}
                </span>
              </div>
              <h1 className="text-xs sm:text-sm font-extrabold text-[#0F172A] truncate leading-tight mt-0.5">
                {lesson.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {/* Bouton de sécurité Audio : réactive le son en 1 clic si jamais le navigateur met en pause */}
            <button
              type="button"
              onClick={handleClickRecoverAudio}
              title="Réactiver instantanément le son et enlever tous les muets"
              className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                soundRecoveredBanner || isAnyTrackMuted
                  ? 'bg-[#DCFCE7] border-[#22C55E] text-[#166534]'
                  : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">
                {soundRecoveredBanner ? 'Son actif ✓' : 'Son'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMapOpen((v) => !v)}
              className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                mapOpen
                  ? 'bg-[#0284C7] border-[#0369A1] text-white'
                  : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#0F172A]'
              }`}
            >
              <ListMusic className="w-3.5 h-3.5 shrink-0" />
              <span>
                Carte ({completedIds.length}/{total})
              </span>
            </button>

            <div className="flex items-center bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-0.5">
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
                className={`h-6 px-2 rounded flex items-center gap-0.5 text-[11px] font-bold cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap ${
                  isDone || justCompleted
                    ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                    : 'text-[#0F172A] hover:bg-[#E2E8F0]'
                }`}
              >
                <span>{isDone || justCompleted ? 'Suivant' : 'Passer'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleLayout}
              title="Basculer l'affichage des touches AZERTY / QWERTY"
              className="h-7 px-2 rounded-lg bg-[#F8FAFC] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[11px] font-bold text-[#334155] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-3.5 h-3.5 shrink-0" />
              <span>{layout.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={onToggleNoteNotation}
              title={
                noteNotation === 'fr'
                  ? 'Notes en français (Do Ré Mi · La min) — Cliquer pour passer en anglais (C D E · Am Em)'
                  : 'Notes en anglais (C=Do · D=Ré · E=Mi · F=Fa · G=Sol · A=La · B=Si) — Cliquer pour revenir en français'
              }
              className={`h-7 px-2 rounded-lg border text-[11px] font-mono-tabular font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                noteNotation === 'en'
                  ? 'bg-[#E0F2FE] hover:bg-[#BAE6FD] border-[#0284C7]/70 text-[#0369A1]'
                  : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
              }`}
            >
              <span>{noteNotation === 'fr' ? 'Do·Ré' : 'C·D·E'}</span>
            </button>

            <button
              type="button"
              onClick={handleReopenBriefing}
              title="Relire l'explication complète et revoir la démonstration"
              className="h-7 px-2 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] text-[11px] font-bold text-[#1D4ED8] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Démo</span>
            </button>

            <button
              type="button"
              onClick={handleOpenProfessor}
              title="Ouvrir le Cours du Professeur : règles musicales, rythmes, styles, conseils de composition"
              className={`h-7 px-2 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                allDone
                  ? 'bg-[#D97706] hover:bg-[#B45309] border-[#B45309] text-white shadow-xs'
                  : 'bg-[#FEF3C7] hover:bg-[#FDE68A] border-[#F59E0B] text-[#92400E]'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Cours du Professeur</span>
              <span className="xl:hidden">Prof</span>
            </button>

            <button
              type="button"
              onClick={onExitToStudio}
              className="h-7 px-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Studio</span>
              <X className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* ============================================================
          2. CARTE DES 36 NIVEAUX / 12 CHAPITRES (modale superposée)
         ============================================================ */}
      {mapOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[1px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Carte des 36 niveaux"
          onClick={() => setMapOpen(false)}
        >
          <div
            className="w-full max-w-6xl max-h-[88dvh] rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-white border-b border-[#CBD5E1] px-4 py-2.5 flex items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                Parcours complet en 12 chapitres (36 niveaux · 1 nouvelle mélodie tous les 3 niveaux)
              </p>
              <div className="flex items-center gap-3 shrink-0">
                {completedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setMapOpen(false);
                    }}
                    className="text-xs font-bold text-[#B91C1C] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Recommencer à 0
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMapOpen(false)}
                  aria-label="Fermer la carte"
                  className="w-7 h-7 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[#334155] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {GAME_CHAPTERS.map((chap) => {
                const chapLessons = GUIDED_GAME_LESSONS.filter((l) => l.chapter === chap.number);
                return (
                  <div
                    key={chap.number}
                    className="rounded-xl bg-white border border-[#CBD5E1] p-2.5 flex flex-col gap-1.5"
                  >
                    <div>
                      <div className="text-[11px] font-extrabold text-[#0F172A] leading-tight">
                        {chap.title}
                      </div>
                      <div className="text-[10px] text-[#64748B] mt-0.5">{chap.subtitle}</div>
                    </div>
                    <div className="flex flex-col gap-1 mt-0.5">
                      {chapLessons.map((l) => {
                        const idx = GUIDED_GAME_LESSONS.findIndex((x) => x.id === l.id);
                        const done = completedIds.includes(l.id);
                        const active = idx === safeIdx;
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => {
                              onSelectLevel(idx);
                              setMapOpen(false);
                            }}
                            className={`w-full text-left px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#0284C7] border-[#0369A1] text-white'
                                : done
                                  ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534] hover:bg-[#BBF7D0]'
                                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-[#E2E8F0]'
                            }`}
                          >
                            <span className="truncate">
                              {l.number}. {l.badge}
                            </span>
                            <span className="shrink-0 font-mono-tabular text-[10px]">
                              {done ? '✓' : active ? '●' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Étape finale après les 36 niveaux : Cours du Professeur de Composition */}
            <div className="mt-3 rounded-2xl border-2 border-[#F59E0B] bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#FFFBEB] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#B45309]">
                      Étape finale · Masterclass du Professeur
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        allDone
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-white border border-[#F59E0B] text-[#92400E]'
                      }`}
                    >
                      {allDone ? 'Débloqué · Parcours 36/36 terminé !' : 'Accessible en avant-première'}
                    </span>
                  </div>
                  <h3 className="text-sm font-black text-[#0F172A] mt-0.5">
                    Apprendre à composer sa propre musique de A à Z
                  </h3>
                  <p className="text-xs text-[#78350F] mt-0.5">
                    Par où commencer, rythmes et styles avec écoute en direct, règles des accords, mélodie, structure, ce qui se fait ou non, et comment trouver sa touche personnelle.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleOpenProfessor}
                className="h-10 px-4 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer shadow-xs shrink-0"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Ouvrir le Cours du Professeur</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          3. CORPS PRINCIPAL SIMPLIFIÉ & PROGRESSIF (dimensionné 100% écran)
         ============================================================ */}
      <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-2.5 sm:px-4 py-1.5 sm:py-2 flex flex-col gap-1.5 sm:gap-2 sm:overflow-hidden [@media(max-height:520px)]:overflow-y-auto">
        {/* BANDEAU MISSION + DÉMO + ASTUCE + VALIDATION MANUELLE */}
        <section
          className={`shrink-0 rounded-xl border-2 px-3 py-1.5 sm:py-2 shadow-xs transition-colors ${
            phase === 'demo'
              ? 'bg-[#EFF6FF] border-[#0284C7]'
              : isDone || justCompleted
                ? 'bg-[#ECFDF5] border-[#16A34A]'
                : 'bg-white border-[#CBD5E1]'
          }`}
        >
          {/* Bannière de réussite MANUELLE : ne passe JAMAIS toute seule ! */}
          {phase === 'practice' && (isDone || justCompleted) && (
            <div className="mb-1.5 rounded-lg bg-[#16A34A] text-white px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-1.5 text-xs font-bold min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {safeIdx < total - 1
                    ? 'Bravo, objectif atteint ! Testez librement puis passez à la suite quand vous êtes prêt.'
                    : 'Bravo, 36/36 niveaux terminés ! Ouvrez le Cours du Professeur pour composer vos musiques.'}
                </span>
              </div>
              {safeIdx < total - 1 ? (
                <button
                  type="button"
                  onClick={onNext}
                  className="h-7 px-3 rounded-lg bg-white hover:bg-[#F0FDF4] text-[#15803D] text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs shrink-0"
                >
                  <span>Niveau suivant</span>
                  <kbd className="font-mono-tabular text-[10px] px-1 py-0.5 rounded bg-[#DCFCE7] text-[#166534]">
                    Shift+N
                  </kbd>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenProfessor}
                    className="h-7 px-3 rounded-lg bg-[#FDE047] hover:bg-[#FACC15] text-[#0F172A] text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Cours du Professeur</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onExitToStudio}
                    className="h-7 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/40 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Studio</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                {phase === 'demo' ? (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#0284C7] text-white flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    DÉMO ({Math.max(1, demoStepIdx + 1)}/{lesson.demoSteps.length})
                  </span>
                ) : (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#EA580C] text-white">
                    À VOUS DE JOUER !
                  </span>
                )}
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
                <span className="text-[10px] font-bold text-[#475569]">
                  {lesson.startsNewMelody
                    ? `Nouvelle mélodie #${lesson.chapter} (1/3)`
                    : `Mélodie #${lesson.chapter} (${lesson.stepInChapter}/3)`}
                </span>
                <span className="text-[10px] font-semibold text-[#0369A1] hidden sm:inline">
                  · Nouveauté : {lesson.featureDiscovered}
                </span>
              </div>

              {phase === 'demo' && currentDemoStep ? (
                <div className="mt-0.5">
                  <p className="text-xs sm:text-sm font-extrabold text-[#0369A1] leading-snug">
                    {currentDemoStep.caption(layout)}
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    {currentDemoStep.isNewKey
                      ? 'Lisez la bulle bleue sur la nouvelle touche, puis cliquez sur « Compris, suite » (ou Espace / Entrée).'
                      : 'Regardez la touche allumée en bleu ci-dessous.'}
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs sm:text-sm font-bold text-[#0F172A] leading-snug">
                    {lesson.getInstruction(layout)}
                    <span className="inline-flex items-center gap-1 ml-1.5 align-middle flex-wrap">
                      {keysHint.map((k) => (
                        <kbd
                          key={k}
                          className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0F172A] text-white"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </p>

                  {/* Étapes numérotées compactes sur 1 ligne desktop */}
                  <ol className="mt-1.5 grid grid-cols-1 md:grid-cols-3 gap-1">
                    {checklist.map((stepText, idx) => (
                      <li
                        key={idx}
                        className="flex items-center gap-1.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-1 text-[11px] text-[#1E293B]"
                      >
                        <span className="w-4 h-4 rounded bg-[#0284C7] text-white font-mono-tabular text-[10px] font-extrabold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="leading-tight font-medium">{stepText}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>

            {/* Commandes à droite : Revoir la démo / À moi ! / Progression */}
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              {phase === 'demo' ? (
                <button
                  type="button"
                  onClick={stopDemoAndPractice}
                  className="h-7 px-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Passer · À moi !</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => advanceDemoTo(0)}
                  className="h-7 px-2.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Revoir la démo</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowTip((v) => !v)}
                className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  showTip
                    ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                    : 'bg-white hover:bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Astuce</span>
              </button>

              {showTransport && events.length > 0 && (
                <button
                  type="button"
                  onClick={onClearCurrentMelody}
                  title="Effacer la mélodie en cours pour recommencer à zéro"
                  className="h-7 px-2 rounded-lg bg-white hover:bg-[#FEE2E2] border border-[#CBD5E1] hover:border-[#FCA5A5] text-[11px] font-bold text-[#475569] hover:text-[#B91C1C] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Vider</span>
                </button>
              )}

              <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-2 h-7">
                <div className="w-12 h-1.5 rounded-full bg-[#CBD5E1] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isDone || justCompleted ? 'bg-[#16A34A]' : 'bg-[#EA580C]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-[11px] font-extrabold text-[#0F172A]">
                  {progressClamped}/{lesson.targetCount}
                </span>
              </div>
            </div>
          </div>

          {/* Astuce de pro compacte */}
          {showTip && phase === 'practice' && (
            <div className="mt-1.5 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/70 px-2.5 py-1 text-[11px] text-[#78350F] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
              <div className="leading-snug truncate">
                <strong className="font-extrabold">Astuce : </strong>
                <span>{lesson.proTip(layout)}</span>
              </div>
            </div>
          )}
        </section>

        {/* ============================================================
            4. BARRE DES INSTRUMENTS & OUTILS DÉBLOQUÉS PROGRESSIVEMENT
           ============================================================ */}
        {(showSlots ||
          showScales ||
          showLibrary ||
          showRealBoard ||
          showMixer ||
          showFxModal ||
          showPresets ||
          showSampleStudio ||
          showMidiMode ||
          showTablature ||
          showSongsExport ||
          showLcd ||
          showSync) && (
          <section className="shrink-0 rounded-xl bg-white border border-[#CBD5E1] px-2.5 py-1.5 shadow-xs flex flex-wrap items-center justify-between gap-1.5">
            {/* Emplacements d'instruments rapides visibles pour ce niveau */}
            {showSlots && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {lesson.visibleSlots.map((slotIdx) => {
                  const instId = quickSlots[slotIdx];
                  if (!instId) return null;
                  const inst = getInstrumentById(instId);
                  const active = activeSlotIndex === slotIdx;
                  const muted = Boolean(mutedTracks[instId]);
                  const demoKey: GameDemoTarget = `slot:${slotIdx as 0 | 1 | 2 | 3 | 4 | 5}`;
                  const needsDrumHere =
                    lesson.id === 'L05_DRUMS_GROOVE' &&
                    instId === 'drums' &&
                    !active &&
                    phase === 'practice';
                  return (
                    <button
                      key={slotIdx}
                      type="button"
                      data-demo-target={demoKey}
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onSelectSlot(slotIdx);
                      }}
                      className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                        demoKey
                      )} ${
                        active
                          ? 'bg-[#F59E0B] border-[#B45309] text-[#0F172A] shadow-xs'
                          : needsDrumHere
                            ? 'bg-[#FFFBEB] border-2 border-[#D97706] text-[#92400E] animate-pulse'
                            : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                      } ${muted ? 'opacity-50 line-through' : ''}`}
                    >
                      <kbd
                        className={`font-mono-tabular text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                          isDemoHit(demoKey)
                            ? 'bg-white/25 text-white'
                            : active
                              ? 'bg-[#0F172A]/15 text-[#0F172A]'
                              : 'bg-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {slotIdx + 1}
                      </kbd>
                      <span>{inst.shortName}</span>
                      {isDemoHit(demoKey) && (
                        <span className="text-[9px] font-black uppercase bg-white text-[#0284C7] px-1 rounded">
                          DÉMO
                        </span>
                      )}
                    </button>
                  );
                })}

                {showLibrary && (
                  <button
                    type="button"
                    data-demo-target="library"
                    onClick={() => {
                      if (phase === 'demo') stopDemoAndPractice();
                      onOpenLibrary();
                    }}
                    className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                      'library'
                    )} ${
                      isNewGameFeature(lesson, 'library')
                        ? 'bg-[#EFF6FF] border-[#0284C7] text-[#0369A1] ring-2 ring-[#7DD3FC]'
                        : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>+ 30 Sons</span>
                    <kbd className="font-mono-tabular text-[10px] opacity-70">7</kbd>
                  </button>
                )}
              </div>
            )}

            {/* Outils débloqués progressivement */}
            <div className="flex items-center gap-1 flex-wrap">
              {showScales && (
                <select
                  data-demo-target="scale"
                  value={scaleId}
                  onChange={(e) => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onSelectScale(e.target.value);
                  }}
                  aria-label="Choisir une gamme musicale"
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold bg-[#F8FAFC] text-[#0F172A] cursor-pointer ${demoGlow(
                    'scale'
                  )} ${
                    isNewGameFeature(lesson, 'scales')
                      ? 'border-[#0284C7] ring-2 ring-[#7DD3FC]'
                      : 'border-[#CBD5E1]'
                  }`}
                >
                  {SCALES.map((s) => (
                    <option key={s.id} value={s.id}>
                      Gamme : {formatScaleDisplayName(s, noteNotation)} ({s.mood})
                    </option>
                  ))}
                </select>
              )}

              {showRealBoard && (
                <button
                  type="button"
                  data-demo-target="realGuide"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onToggleRealInstrument();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                    'realGuide'
                  )} ${
                    realInstrumentOpen
                      ? 'bg-[#D97706] border-[#B45309] text-white'
                      : isNewGameFeature(lesson, 'realBoard')
                        ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E] ring-2 ring-[#FCD34D]'
                        : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Guitar className="w-3.5 h-3.5" />
                  <span>Manche</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-80">Shift+G</kbd>
                </button>
              )}

              {showFxModal && (
                <button
                  type="button"
                  data-demo-target="fxModal"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenInstrumentFx();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'fxModal'
                  )} ${
                    isNewGameFeature(lesson, 'fxModal')
                      ? 'bg-[#EFF6FF] border-[#0284C7] text-[#0369A1] ring-2 ring-[#7DD3FC]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Effets</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">N</kbd>
                </button>
              )}

              {showMixer && (
                <button
                  type="button"
                  data-demo-target="mixer"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenMixer();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'mixer'
                  )} ${
                    isNewGameFeature(lesson, 'mixer')
                      ? 'bg-[#EFF6FF] border-[#0284C7] text-[#0369A1] ring-2 ring-[#7DD3FC]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Mixeur</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">0</kbd>
                </button>
              )}

              {showPresets && (
                <button
                  type="button"
                  data-demo-target="presets"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenPresets();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'presets'
                  )} ${
                    isNewGameFeature(lesson, 'presets')
                      ? 'bg-[#EFF6FF] border-[#0284C7] text-[#0369A1] ring-2 ring-[#7DD3FC]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  <span>Rythmes</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">8</kbd>
                </button>
              )}

              {showSampleStudio && (
                <button
                  type="button"
                  data-demo-target="sampleStudio"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenSampleStudio();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'sampleStudio'
                  )} ${
                    lesson.focusAction === 'sampleStudio'
                      ? 'bg-[#FFF1F2] border-[#E11D48] text-[#9F1239] ring-2 ring-[#FDA4AF]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Voix / Micro</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">-</kbd>
                </button>
              )}

              {showTablature && (
                <button
                  type="button"
                  data-demo-target="tablature"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenTablature();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'tablature'
                  )} ${
                    lesson.focusAction === 'tablature'
                      ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46] ring-2 ring-[#6EE7B7]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <FileMusic className="w-3.5 h-3.5" />
                  <span>Tablature</span>
                </button>
              )}

              {showSongsExport && (
                <button
                  type="button"
                  data-demo-target="songsExport"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenSongsModal();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'songsExport'
                  )} ${
                    lesson.focusAction === 'songsExport'
                      ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46] ring-2 ring-[#6EE7B7]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>WAV</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">9</kbd>
                </button>
              )}

              {showLcd && (
                <button
                  type="button"
                  data-demo-target="lcd"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenPocketLcd();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'lcd'
                  )} ${
                    lesson.focusAction === 'lcd'
                      ? 'bg-[#FEF3C7] border-[#D97706] text-[#92400E] ring-2 ring-[#FCD34D]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>Vidéo</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">Shift+L</kbd>
                </button>
              )}

              {showSync && (
                <button
                  type="button"
                  data-demo-target="sync"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenCloudSync();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'sync'
                  )} ${
                    lesson.focusAction === 'sync'
                      ? 'bg-[#EFF6FF] border-[#0284C7] text-[#0369A1] ring-2 ring-[#7DD3FC]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Sync</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-70">Shift+S</kbd>
                </button>
              )}

              {showMidiMode && (
                <button
                  type="button"
                  data-demo-target="midi"
                  onClick={() => {
                    if (phase === 'demo') stopDemoAndPractice();
                    onOpenMidiMode();
                  }}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${demoGlow(
                    'midi'
                  )} ${
                    lesson.focusAction === 'midi'
                      ? 'bg-[#4F46E5] border-[#4338CA] text-white ring-2 ring-[#A5B4FC]'
                      : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <Piano className="w-3.5 h-3.5" />
                  <span>MIDI</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-80">Tab</kbd>
                </button>
              )}
            </div>
          </section>
        )}

        {/* ============================================================
            5. CONTRÔLES RYTHME, PAS À PAS, ARPÈGE, OCTAVES, FX & SECTIONS
           ============================================================ */}
        {(showTransport ||
          showStepRec ||
          showArp ||
          showOctave ||
          showFxControls ||
          showLivePunchFx ||
          showSections) && (
          <section className="shrink-0 rounded-xl bg-white border border-[#CBD5E1] px-2.5 py-1.5 shadow-xs flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              {showTransport && (
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    data-demo-target="play"
                    onClick={() => {
                      if (phase === 'demo') stopDemoAndPractice();
                      onTogglePlay();
                    }}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                      'play'
                    )} ${
                      isPlaying
                        ? 'bg-[#059669] border-[#047857] text-white'
                        : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#0F172A]'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? 'Pause' : 'Lecture'}</span>
                    <kbd className="font-mono-tabular text-[9px] opacity-75">Esp</kbd>
                  </button>

                  <button
                    type="button"
                    data-demo-target="rec"
                    onClick={() => {
                      if (phase === 'demo') stopDemoAndPractice();
                      onToggleRec();
                    }}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                      'rec'
                    )} ${
                      isRecording
                        ? 'bg-[#DC2626] border-[#B91C1C] text-white'
                        : 'bg-[#F8FAFC] hover:bg-[#FEE2E2] border-[#CBD5E1] text-[#B91C1C]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isRecording ? 'bg-white animate-pulse' : 'bg-[#DC2626]'
                      }`}
                    />
                    <span>Rec</span>
                    <kbd className="font-mono-tabular text-[9px] opacity-75">↵</kbd>
                  </button>

                  <button
                    type="button"
                    data-demo-target="metronome"
                    onClick={() => {
                      if (phase === 'demo') stopDemoAndPractice();
                      onToggleMetronome();
                    }}
                    className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                      'metronome'
                    )} ${
                      metronomeOn
                        ? 'bg-[#0284C7] border-[#0369A1] text-white'
                        : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    <span>Clic</span>
                    <kbd className="font-mono-tabular text-[9px] opacity-75">C</kbd>
                  </button>

                  <button
                    type="button"
                    data-demo-target="undo"
                    onClick={onUndo}
                    title="Annuler la dernière note (Ctrl+Z)"
                    className="h-7 px-2 rounded-lg bg-[#F8FAFC] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[11px] font-bold text-[#334155] flex items-center gap-1 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Annuler</span>
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1 flex-wrap">
                {showStepRec && (
                  <>
                    <button
                      type="button"
                      data-demo-target="stepRec"
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onToggleStepRec();
                      }}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                        'stepRec'
                      )} ${
                        stepRecActive
                          ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                          : isNewGameFeature(lesson, 'stepRec')
                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8] ring-2 ring-[#93C5FD]'
                            : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      <span>Pas à pas</span>
                      <kbd className="font-mono-tabular text-[9px] opacity-80">⇧↵</kbd>
                    </button>

                    {stepRecActive && (
                      <div className="flex flex-wrap items-center gap-0.5 bg-[#EFF6FF] border border-[#93C5FD] rounded-lg p-0.5">
                        {STEP_REC_OPTIONS.map((opt) => (
                          <button
                            key={opt.span}
                            type="button"
                            onClick={() => onChangeStepRecSpan(opt.span)}
                            title={opt.label}
                            className={`h-6 px-1.5 rounded text-[10px] font-bold cursor-pointer ${
                              stepRecSpan === opt.span
                                ? 'bg-[#2563EB] text-white'
                                : 'text-[#1E40AF] hover:bg-white'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={onStepRecRest}
                          className="h-6 px-1.5 rounded bg-white hover:bg-[#DBEAFE] text-[10px] font-bold text-[#1E3A8A] border border-[#BFDBFE] cursor-pointer"
                        >
                          Silence
                        </button>
                      </div>
                    )}
                  </>
                )}

                {showArp && (
                  <button
                    type="button"
                    data-demo-target="arp"
                    onClick={() => {
                      if (phase === 'demo') stopDemoAndPractice();
                      onCycleArp();
                    }}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                      'arp'
                    )} ${
                      arpMode !== 'off'
                        ? 'bg-[#7C3AED] border-[#6D28D9] text-white'
                        : isNewGameFeature(lesson, 'arp')
                          ? 'bg-[#F5F3FF] border-[#7C3AED] text-[#5B21B6] ring-2 ring-[#C4B5FD]'
                          : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    <span>Arpège : {currentArp.label}</span>
                    <kbd className="font-mono-tabular text-[9px] opacity-80">V</kbd>
                  </button>
                )}

                {showOctave && (
                  <div className="flex items-center gap-0.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-0.5">
                    <button
                      type="button"
                      data-demo-target="octDown"
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onOctaveDown();
                      }}
                      className={`h-6 px-2 rounded text-[11px] font-bold hover:bg-[#E2E8F0] text-[#0F172A] cursor-pointer ${demoGlow(
                        'octDown'
                      )}`}
                    >
                      Oct - ({layout === 'azerty' ? 'W' : 'Z'})
                    </button>
                    <span className="font-mono-tabular text-[11px] font-extrabold px-1 text-[#0369A1]">
                      {octaveShift > 0 ? `+${octaveShift}` : octaveShift}
                    </span>
                    <button
                      type="button"
                      data-demo-target="octUp"
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onOctaveUp();
                      }}
                      className={`h-6 px-2 rounded text-[11px] font-bold hover:bg-[#E2E8F0] text-[#0F172A] cursor-pointer ${demoGlow(
                        'octUp'
                      )}`}
                    >
                      Oct + (X)
                    </button>
                  </div>
                )}

                {showLivePunchFx && (
                  <div
                    data-demo-target="livePunchFx"
                    className={`flex items-center gap-0.5 bg-[#FFF7ED] border border-[#FDBA74] rounded-lg p-0.5 ${demoGlow(
                      'livePunchFx'
                    )}`}
                  >
                    <button
                      type="button"
                      onPointerDown={() => onStutterChange(true)}
                      onPointerUp={() => onStutterChange(false)}
                      onPointerLeave={() => onStutterChange(false)}
                      className={`h-6 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer select-none ${
                        fx.stutterActive
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-white text-[#9A3412] hover:bg-[#FFEDD5]'
                      }`}
                    >
                      <Zap className="w-3 h-3" />
                      <span>Haché (U)</span>
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => onFilterRiseChange(true)}
                      onPointerUp={() => onFilterRiseChange(false)}
                      onPointerLeave={() => onFilterRiseChange(false)}
                      className={`h-6 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer select-none ${
                        fx.filterRiseActive
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-white text-[#9A3412] hover:bg-[#FFEDD5]'
                      }`}
                    >
                      <span>Montée (I)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Barre BPM / Réverbe / Filtre + Sections A, B, C... */}
            {(showFxControls || showSections) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0]">
                {showFxControls && (
                  <div
                    data-demo-target="fxControls"
                    className={`flex flex-wrap items-center gap-2.5 text-[11px] rounded-lg px-1.5 py-0.5 transition-all ${demoGlow(
                      'fxControls'
                    )}`}
                  >
                    <label className="flex items-center gap-1.5 font-bold">
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>BPM</span>
                      <input
                        type="range"
                        min={65}
                        max={150}
                        value={fx.bpm}
                        onChange={(e) => onChangeFx({ bpm: Number(e.target.value) })}
                        className="w-16 accent-[#0284C7]"
                      />
                      <span className="font-mono-tabular w-6">{fx.bpm}</span>
                    </label>

                    <label className="flex items-center gap-1.5 font-bold">
                      <span>Rév.</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={fx.reverb}
                        onChange={(e) => onChangeFx({ reverb: Number(e.target.value) })}
                        className="w-16 accent-[#0284C7]"
                      />
                      <span className="font-mono-tabular w-7">{fx.reverb}%</span>
                    </label>

                    <label className="flex items-center gap-1.5 font-bold">
                      <span>Filtre</span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={fx.filter}
                        onChange={(e) => onChangeFx({ filter: Number(e.target.value) })}
                        className="w-16 accent-[#0284C7]"
                      />
                      <span className="font-mono-tabular w-7">{fx.filter}%</span>
                    </label>
                  </div>
                )}

                {showSections && (
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[10px] font-bold text-[#64748B]">Sections :</span>
                    {sections.map((sec) => {
                      const active = activeSection === sec;
                      const filled = sectionHasEvents(sec);
                      const targetAttr = sec === 'A' ? 'secA' : sec === 'B' ? 'secB' : undefined;
                      return (
                        <button
                          key={sec}
                          type="button"
                          data-demo-target={targetAttr}
                          onClick={() => {
                            if (phase === 'demo') stopDemoAndPractice();
                            onSelectSection(sec);
                          }}
                          className={`h-6 min-w-6 px-2 rounded-md border text-[11px] font-extrabold cursor-pointer transition-all ${
                            targetAttr ? demoGlow(targetAttr) : ''
                          } ${
                            active
                              ? 'bg-[#0284C7] border-[#0369A1] text-white'
                              : filled
                                ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569] hover:bg-[#E2E8F0]'
                          }`}
                        >
                          {sec}
                        </button>
                      );
                    })}

                    {showAddSection && (
                      <button
                        type="button"
                        data-demo-target="addSection"
                        onClick={() => {
                          if (phase === 'demo') stopDemoAndPractice();
                          onAddSection();
                        }}
                        title="Ajouter une nouvelle lettre de section (C, D, E…)"
                        className={`h-6 px-1.5 rounded-md border text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer ${demoGlow(
                          'addSection'
                        )} ${
                          lesson.id === 'L18_ADD_C_CHAIN'
                            ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46] ring-2 ring-[#6EE7B7]'
                            : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#0F172A]'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      data-demo-target="copyAB"
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onCopySectionToNext();
                      }}
                      title="Copier cette section dans la lettre suivante (Shift+C)"
                      className={`h-6 px-2 rounded-md bg-[#F8FAFC] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[11px] font-bold text-[#334155] flex items-center gap-1 cursor-pointer ${demoGlow(
                        'copyAB'
                      )}`}
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copier →</span>
                      <kbd className="font-mono-tabular text-[9px] opacity-70">⇧C</kbd>
                    </button>

                    <button
                      type="button"
                      data-demo-target="chain"
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onToggleChainSections();
                      }}
                      className={`h-6 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${demoGlow(
                        'chain'
                      )} ${
                        chainSections
                          ? 'bg-[#059669] border-[#047857] text-white'
                          : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      <span>Enchaîner</span>
                      <kbd className="font-mono-tabular text-[9px] opacity-80">B</kbd>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Éléments de batterie (uniquement quand 2 Batterie est actif) */}
            {showDrumsLanes && activeInstrument === 'drums' && (
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                <span className="text-[10px] font-bold text-[#64748B]">Élément batterie :</span>
                {DRUM_LANES_SIMPLE.map((lane) => {
                  const pad = DRUM_PADS.find((p) => p.id === lane);
                  const active = activeDrumLane === lane;
                  const demoKey: GameDemoTarget = `drumLane:${lane}`;
                  return (
                    <button
                      key={lane}
                      type="button"
                      data-demo-target={demoKey}
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onSelectDrumLane(lane);
                      }}
                      className={`h-6 px-2.5 rounded-md border text-[11px] font-bold cursor-pointer transition-all ${demoGlow(
                        demoKey
                      )} ${
                        active
                          ? 'bg-[#EA580C] border-[#C2410C] text-white'
                          : 'bg-[#F8FAFC] hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {pad?.shortName ?? lane}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Grille des 16 cases */}
            {showTransport && (
              <div className="grid grid-cols-8 sm:grid-cols-16 gap-1">
                {Array.from({ length: 16 }, (_, step) => {
                  const hasNote = activeStepsForTrack.has(step);
                  const isNow = isPlaying && currentStep === step;
                  const isStepCursor = stepRecActive && !isPlaying && sequencerCursorStep === step;
                  const isDownbeat = step % 4 === 0;
                  const demoKey: GameDemoTarget = `step:${step}`;
                  const demoActive = isDemoHit(demoKey);
                  const showGuideHere =
                    guidedStepsSet.has(step) &&
                    !hasNote &&
                    phase === 'practice' &&
                    activeInstrument === 'drums';
                  return (
                    <button
                      key={step}
                      type="button"
                      data-demo-target={demoKey}
                      onClick={() => {
                        if (phase === 'demo') stopDemoAndPractice();
                        onStepClick(step);
                      }}
                      className={`h-8 sm:h-9 [@media(max-height:760px)]:h-7 rounded-md border font-mono-tabular text-[11px] font-extrabold flex flex-col items-center justify-center transition-all cursor-pointer ${
                        demoActive
                          ? 'bg-[#0284C7] border-[#0369A1] text-white ring-4 ring-[#7DD3FC] scale-110 z-20 shadow-md'
                          : isStepCursor
                            ? 'bg-[#2563EB] border-[#1D4ED8] text-white ring-2 ring-[#93C5FD]'
                            : hasNote
                              ? 'bg-[#F59E0B] border-[#B45309] text-[#0F172A]'
                              : showGuideHere
                                ? 'bg-[#FFFBEB] border-2 border-[#D97706] text-[#92400E] shadow-xs'
                                : isDownbeat
                                  ? 'bg-[#F1F5F9] border-[#94A3B8] text-[#334155] hover:bg-[#E2E8F0]'
                                  : 'bg-white border-[#CBD5E1] text-[#64748B] hover:bg-[#F1F5F9]'
                      } ${isNow ? 'ring-2 ring-[#16A34A] scale-105' : ''}`}
                    >
                      <span>{step + 1}</span>
                      {demoActive ? (
                        <span className="text-[7px] font-black uppercase leading-none">DÉMO</span>
                      ) : showGuideHere ? (
                        <span className="text-[7px] font-black uppercase text-[#D97706] leading-none">
                          ICI
                        </span>
                      ) : (
                        isDownbeat && !hasNote && !isStepCursor && (
                          <span className="w-1 h-1 rounded-full bg-[#94A3B8] mt-0.5" />
                        )
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ============================================================
            6. MANCHE VRAI INSTRUMENT (quand débloqué et activé)
           ============================================================ */}
        {showRealBoard && realInstrumentOpen && (
          <RealInstrumentBoard
            view={realInstrumentView}
            onChangeView={onSelectRealInstrumentView}
            activeNotes={activeNotesInScale}
            activeChordSymbol={hoveredGuideCue?.chordSymbol ?? null}
            activeColor={getInstrumentById(activeInstrument).accentColor}
            isPlaying={isPlaying}
            noteNotation={noteNotation}
            onPlayDirectNote={onPlayDirectBoardNote}
            onClose={onToggleRealInstrument}
          />
        )}

        {/* ============================================================
            7. CLAVIER SIMPLIFIÉ : S'ADAPTE AUTOMATIQUEMENT À LA HAUTEUR DE L'ÉCRAN
           ============================================================ */}
        <section className="flex-1 min-h-[160px] sm:min-h-0 flex flex-col gap-1.5 sm:gap-2 sm:overflow-hidden">
          {showChords && !isPercussion && (
            <div className="flex-1 min-h-[74px] sm:min-h-0 flex flex-col gap-1 sm:overflow-hidden">
              <div className="shrink-0 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#475569] px-0.5 flex items-center justify-between">
                <span className="truncate">
                  Accords ({layout.toUpperCase()}) —{' '}
                  {arpMode !== 'off'
                    ? 'MAINTENEZ enfoncé 2 secondes pour l’arpège !'
                    : '1 doigt = 3 notes harmonieuses'}
                </span>
              </div>
              <div className="flex-1 min-h-0 grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
                {scale.chords.map((chord, idx) => {
                  const pressed = pressedCodes.has(chord.code);
                  const keyCap = getKeyLabel(chord.code, layout);
                  const chordCue = realInstrumentOpen
                    ? getChordKeyGuideBadge(
                        chord.symbol,
                        activeInstrument === 'ukulele' ? chord.ukuleleNotes : chord.notes,
                        realInstrumentView
                      )
                    : null;
                  const demoKey: GameDemoTarget = `chord:${idx as 0 | 1 | 2 | 3 | 4 | 5}`;
                  const demoActive = isDemoHit(demoKey);
                  return (
                    <button
                      key={chord.code}
                      type="button"
                      data-demo-target={demoKey}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        if (phase === 'demo') stopDemoAndPractice();
                        onPressChord(chord);
                      }}
                      onPointerUp={() => onReleaseChord(chord)}
                      onPointerLeave={() => {
                        if (pressed) onReleaseChord(chord);
                        onHoverGuideCue([], null);
                      }}
                      onPointerCancel={() => onReleaseChord(chord)}
                      onPointerEnter={() => {
                        if (realInstrumentOpen) {
                          const notes =
                            activeInstrument === 'ukulele' ? chord.ukuleleNotes : chord.notes;
                          onHoverGuideCue(notes, chord.symbol);
                        }
                      }}
                      className={`min-h-[68px] sm:min-h-0 h-full overflow-hidden rounded-xl border-2 px-2.5 py-1.5 sm:py-2 flex flex-col justify-between text-left select-none cursor-pointer transition-all ${
                        demoActive
                          ? 'bg-[#0284C7] border-[#0369A1] text-white ring-4 ring-[#7DD3FC] scale-[1.03] shadow-xl z-20'
                          : pressed
                            ? 'bg-[#F59E0B] border-[#B45309] text-[#0F172A] translate-y-0.5 shadow-inner'
                            : 'bg-[#FFFDF5] hover:bg-[#FEF9E7] border-[#E2D5B5] text-[#0F172A] shadow-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full shrink-0">
                        <kbd
                          className={`font-mono-tabular text-[11px] font-extrabold px-1.5 py-0.5 rounded ${
                            demoActive
                              ? 'bg-white text-[#0284C7]'
                              : pressed
                                ? 'bg-[#0F172A] text-white'
                                : 'bg-[#F59E0B] text-[#0F172A]'
                          }`}
                        >
                          {keyCap}
                        </kbd>
                        {demoActive && (
                          <span className="text-[9px] font-black uppercase tracking-wider bg-white/25 px-1 py-0.5 rounded">
                            DÉMO
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-base sm:text-xl [@media(max-height:740px)]:text-base font-extrabold leading-tight truncate">
                          {getChordPrimaryLabel(chord, noteNotation)}
                        </div>
                        <div
                          className={`text-[10px] font-semibold truncate ${
                            demoActive ? 'text-white/90' : 'text-[#64748B]'
                          }`}
                        >
                          {chordCue
                            ? chordCue.compact
                            : noteNotation === 'en'
                              ? chord.frenchName
                              : `${chord.symbol} · ${chord.frenchName}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex-[1.15] min-h-[82px] sm:min-h-0 flex flex-col gap-1 sm:overflow-hidden">
            <div className="shrink-0 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#475569] px-0.5 flex items-center justify-between gap-2">
              <span className="truncate">
                {isPercussion
                  ? `${getInstrumentById(activeInstrument).name} — cliquez les cases ci-dessus ou tapez les touches`
                  : showMelody8
                    ? `Mélodie complète — 8 notes (${visibleMelodySlots
                        .map((s) => getKeyLabel(s.code, layout))
                        .join(' ')})`
                    : `Vos 4 premières notes (${visibleMelodySlots
                        .map((s) => getKeyLabel(s.code, layout))
                        .join(' ')}) — appui court ou appui long !`}
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#0369A1] shrink-0">
                {getInstrumentById(activeInstrument).name}
              </span>
            </div>

            <div
              className={`flex-1 min-h-0 grid gap-1.5 sm:gap-2 ${
                visibleMelodySlots.length === 4
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : 'grid-cols-4 sm:grid-cols-8'
              }`}
            >
              {visibleMelodySlots.map((slot, idx) => {
                const pressed = pressedCodes.has(slot.code);
                const keyCap = getKeyLabel(slot.code, layout);
                const shiftedNote = transposeNote(slot.note, octaveShift);
                const noteCue = realInstrumentOpen
                  ? getMelodyKeyGuideBadge(shiftedNote, realInstrumentView)
                  : null;
                const demoKey: GameDemoTarget = `melody:${idx as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;
                const demoActive = isDemoHit(demoKey);
                const isNextGuided = idx === nextGuidedMelodyIdx;
                return (
                  <button
                    key={slot.code}
                    type="button"
                    data-demo-target={demoKey}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      if (phase === 'demo') stopDemoAndPractice();
                      onPressMelody(slot);
                    }}
                    onPointerUp={() => onReleaseMelody(slot)}
                    onPointerLeave={() => {
                      if (pressed) onReleaseMelody(slot);
                      onHoverGuideCue([], null);
                    }}
                    onPointerCancel={() => onReleaseMelody(slot)}
                    onPointerEnter={() => {
                      if (realInstrumentOpen) {
                        onHoverGuideCue([shiftedNote], null);
                      }
                    }}
                    className={`min-h-[76px] sm:min-h-0 h-full overflow-hidden rounded-xl border-2 px-2.5 py-1.5 sm:py-2 flex flex-col justify-between text-left select-none cursor-pointer transition-all ${
                      demoActive
                        ? 'bg-[#0284C7] border-[#0369A1] text-white ring-4 ring-[#7DD3FC] scale-[1.03] shadow-xl z-20'
                        : pressed
                          ? 'bg-[#F59E0B] border-[#B45309] text-[#0F172A] translate-y-0.5 shadow-inner'
                          : isNextGuided
                            ? 'bg-[#FFFBEB] border-[#EA580C] text-[#0F172A] ring-2 ring-[#FDBA74] shadow-md'
                            : 'bg-[#FFFDF5] hover:bg-[#FEF9E7] border-[#E2D5B5] text-[#0F172A] shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full shrink-0">
                      <kbd
                        className={`font-mono-tabular ${
                          visibleMelodySlots.length === 4 ? 'text-xs px-2 py-0.5' : 'text-[11px] px-1.5 py-0.5'
                        } font-extrabold rounded ${
                          demoActive
                            ? 'bg-white text-[#0284C7]'
                            : pressed
                              ? 'bg-[#0F172A] text-white'
                              : 'bg-[#F59E0B] text-[#0F172A]'
                        }`}
                      >
                        {keyCap}
                      </kbd>
                      {demoActive ? (
                        <span className="text-[9px] font-black uppercase bg-white/25 px-1 py-0.5 rounded">
                          DÉMO
                        </span>
                      ) : isNextGuided ? (
                        <span className="text-[10px] font-extrabold text-[#EA580C] truncate">Jouez ici</span>
                      ) : null}
                    </div>

                    <div className="min-w-0">
                      <div
                        className={`${
                          visibleMelodySlots.length === 4
                            ? 'text-2xl sm:text-3xl [@media(max-height:740px)]:text-2xl'
                            : 'text-lg sm:text-2xl [@media(max-height:740px)]:text-base'
                        } font-extrabold leading-tight truncate`}
                      >
                        {getMelodyPrimaryLabel(slot, noteNotation)}
                      </div>
                      <div
                        className={`text-[10px] sm:text-[11px] font-mono-tabular truncate ${
                          demoActive ? 'text-white/90' : 'text-[#64748B]'
                        }`}
                      >
                        {noteCue
                          ? noteCue.compact
                          : getMelodySecondaryLabel(slot, shiftedNote, noteNotation)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============================================================
            8. PIED DE PAGE DISCRET : PROCHAIN DÉBLOCAGE
           ============================================================ */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] pt-0.5 pr-28">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            {safeIdx < total - 1 ? (
              <span className="truncate">
                Prochain niveau ({safeIdx + 2}) :{' '}
                <strong className="text-[#0F172A]">
                  {GUIDED_GAME_LESSONS[safeIdx + 1].featureDiscovered}
                </strong>
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#15803D]">
                  Dernier niveau atteint — place à la composition !
                </span>
                <button
                  type="button"
                  onClick={handleOpenProfessor}
                  className="px-2 py-0.5 rounded-md bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B] text-[#92400E] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <GraduationCap className="w-3 h-3" />
                  <span>Ouvrir le Cours du Professeur</span>
                </button>
              </div>
            )}
          </div>
          <span className="font-mono-tabular font-semibold shrink-0">
            {completedIds.length}/{total} niveaux réussis · Chap. {lesson.chapter}/12
          </span>
        </footer>
      </main>

      {/* ============================================================
          9. POP-UP DE BRIEFING CALME AVANT LA DÉMO (PHASE 1)
         ============================================================ */}
      {phase === 'briefing' && !mapOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/55 backdrop-blur-[2px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label={`Présentation du niveau ${lesson.number}`}
        >
          <div className="w-full max-w-lg max-h-[92dvh] rounded-2xl bg-white border-2 border-[#CBD5E1] shadow-2xl flex flex-col overflow-hidden">
            <div className="shrink-0 bg-[#F8FAFC] border-b border-[#E2E8F0] px-5 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#EA580C] text-white font-mono-tabular font-black text-sm flex items-center justify-center shrink-0">
                  {lesson.number}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C] truncate">
                    {chapter.title} · Niveau {lesson.number}/{total}
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-tight">
                    {lesson.title}
                  </h2>
                </div>
              </div>
              <span
                style={{
                  backgroundColor: diffStyle.bg,
                  color: diffStyle.text,
                  borderColor: diffStyle.border,
                }}
                className="text-[11px] font-bold px-2 py-0.5 rounded border shrink-0"
              >
                {lesson.difficulty}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-3">
              <div className="text-xs font-bold text-[#0369A1] bg-[#EFF6FF] border border-[#BAE6FD] rounded-xl px-3 py-2">
                Nouveauté de ce niveau : <span className="text-[#0F172A]">{lesson.featureDiscovered}</span>
              </div>

              <p className="text-sm text-[#1E293B] leading-relaxed font-medium">
                {lesson.briefingIntro(layout)}
              </p>

              {/* Astuce pratique bien visible */}
              <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B] px-3.5 py-2.5 text-xs sm:text-[13px] text-[#78350F] flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                <div className="leading-snug">
                  <strong className="font-extrabold block mb-0.5">Astuce à retenir</strong>
                  <span>{lesson.proTip(layout)}</span>
                </div>
              </div>

              {/* Touches utilisées */}
              <div className="flex items-center gap-1.5 flex-wrap text-xs text-[#475569]">
                <span className="font-bold">Touches utiles :</span>
                {keysHint.map((k) => (
                  <kbd
                    key={k}
                    className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded bg-[#0F172A] text-white"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>

            <div className="shrink-0 bg-[#F8FAFC] border-t border-[#E2E8F0] px-5 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={stopDemoAndPractice}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-xs font-bold text-[#475569] cursor-pointer"
              >
                Passer la démo et jouer tout de suite
              </button>
              <button
                type="button"
                onClick={handleStartDemoFromBriefing}
                className="h-9 px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Eye className="w-4 h-4" />
                <span>C’est parti — Voir la démo</span>
                <kbd className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-white/20 text-white">
                  Entrée
                </kbd>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          10. PETITE POP-UP ANCRÉE UNIQUEMENT SUR CHAQUE NOUVELLE TOUCHE (PHASE 2)
         ============================================================ */}
      {phase === 'demo' && currentDemoStep?.isNewKey && (
        <div
          style={
            anchoredPopupStyle
              ? {
                  position: 'fixed',
                  top: anchoredPopupStyle.top,
                  left: anchoredPopupStyle.left,
                  width: anchoredPopupStyle.width,
                  zIndex: 60,
                }
              : {
                  position: 'fixed',
                  bottom: 24,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 'min(360px, calc(100vw - 24px))',
                  zIndex: 60,
                }
          }
          className="max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl bg-[#0F172A] text-white border-2 border-[#38BDF8] shadow-2xl p-4"
        >
          {/* Petite flèche pointant exactement vers la nouvelle touche */}
          {anchoredPopupStyle && (
            <div
              style={{ left: anchoredPopupStyle.arrowLeft - 7 }}
              className={`absolute w-3.5 h-3.5 bg-[#0F172A] border-[#38BDF8] rotate-45 ${
                anchoredPopupStyle.placeBelow
                  ? '-top-2 border-l-2 border-t-2'
                  : '-bottom-2 border-r-2 border-b-2'
              }`}
            />
          )}

          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#38BDF8]">
              Nouvelle touche · Étape {demoStepIdx + 1}/{lesson.demoSteps.length}
            </span>
            <button
              type="button"
              onClick={stopDemoAndPractice}
              className="text-[11px] font-semibold text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Passer
            </button>
          </div>

          <h3 className="text-sm font-extrabold text-white leading-snug">
            {currentDemoStep.popupTitle
              ? currentDemoStep.popupTitle(layout)
              : currentDemoStep.caption(layout)}
          </h3>

          {currentDemoStep.popupRole && (
            <p className="text-xs text-[#E2E8F0] mt-1.5 leading-relaxed">
              <strong className="text-[#7DD3FC]">À quoi ça sert : </strong>
              {currentDemoStep.popupRole}
            </p>
          )}

          {currentDemoStep.popupAction && (
            <p className="text-xs text-[#FEF3C7] mt-1.5 leading-relaxed bg-[#1E293B] border border-[#334155] rounded-lg px-2.5 py-1.5">
              <strong className="text-[#FBBF24]">À vous ensuite : </strong>
              {currentDemoStep.popupAction(layout)}
            </p>
          )}

          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => advanceDemoTo(demoStepIdx + 1)}
              className="h-8 px-3.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <span>
                {demoStepIdx + 1 < lesson.demoSteps.length
                  ? 'Compris, suite →'
                  : 'Compris, à moi de jouer !'}
              </span>
              <kbd className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-white/20">
                Espace
              </kbd>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
