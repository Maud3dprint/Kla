import React, { useEffect, useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Square,
  Tv,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { LooperNoteEvent, SectionId } from '../types/music';
import {
  buildSongStory,
  drawStoryFrame,
  LCD_BG,
  LCD_GHOST,
  LCD_INK,
  PocketVisualPulse,
  STORY_HEROES,
  StoryProjectile,
} from './pocketLcdStory';

interface PocketLcdModalProps {
  open: boolean;
  isPlaying: boolean;
  bpm: number;
  scaleId: string;
  songName: string;
  events: LooperNoteEvent[];
  chainSections: boolean;
  playingSection: SectionId;
  currentStep: number;
  visualPulse: PocketVisualPulse;
  heroOverrideIndex: number | null;
  autoOpenOnPlay: boolean;
  onPrevHero: (currentResolvedIndex: number) => void;
  onNextHero: (currentResolvedIndex: number) => void;
  onResetHeroAuto: () => void;
  onToggleAutoOpenOnPlay: () => void;
  onStopPlayback: () => void;
  onCloseKeepPlaying: () => void;
}

export const PocketLcdModal: React.FC<PocketLcdModalProps> = ({
  open,
  isPlaying,
  bpm,
  scaleId,
  songName,
  events,
  chainSections,
  playingSection,
  currentStep,
  visualPulse,
  heroOverrideIndex,
  autoOpenOnPlay,
  onPrevHero,
  onNextHero,
  onResetHeroAuto,
  onToggleAutoOpenOnPlay,
  onStopPlayback,
  onCloseKeepPlaying,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const blueprint = useMemo(
    () => buildSongStory(events, bpm, scaleId, songName, chainSections, playingSection),
    [events, bpm, scaleId, songName, chainSections, playingSection]
  );

  const resolvedHeroIndex =
    heroOverrideIndex !== null
      ? ((heroOverrideIndex % STORY_HEROES.length) + STORY_HEROES.length) % STORY_HEROES.length
      : blueprint.defaultHeroIndex;

  const activeHero = STORY_HEROES[resolvedHeroIndex];
  const activeChapter = blueprint.chapters[playingSection] ?? blueprint.chapters.A;

  const envRef = useRef({
    kick: 0,
    snare: 0,
    melody: 0,
    chord: 0,
    sample: 0,
    techno: 0,
    stylo: 0,
    pitchNorm: 0.5,
    noteLabel: '',
    sampleLabel: '',
    lastTriggerId: -1,
    audioEnergy: 0,
    timeSec: 0,
  });
  const projectilesRef = useRef<StoryProjectile[]>([]);
  const blueprintRef = useRef(blueprint);
  const heroIndexRef = useRef(resolvedHeroIndex);
  const propsRef = useRef({ isPlaying, bpm, playingSection, currentStep });

  blueprintRef.current = blueprint;
  heroIndexRef.current = resolvedHeroIndex;
  propsRef.current = { isPlaying, bpm, playingSection, currentStep };

  useEffect(() => {
    if (!open) {
      projectilesRef.current = [];
      envRef.current.timeSec = 0;
    }
  }, [open, blueprint.songSeed]);

  useEffect(() => {
    const e = envRef.current;
    if (visualPulse.triggerId !== e.lastTriggerId) {
      e.lastTriggerId = visualPulse.triggerId;
      if (visualPulse.hasKick) e.kick = 1;
      if (visualPulse.hasSnare) e.snare = 1;
      if (visualPulse.hasMelody) e.melody = 1;
      if (visualPulse.hasChord) e.chord = 1;
      if (visualPulse.hasSample) {
        e.sample = 1;
        e.sampleLabel = visualPulse.sampleLabel || visualPulse.noteLabel || 'HEY';
      }
      if (visualPulse.hasTechno) e.techno = 1;
      if (visualPulse.hasStylo) e.stylo = 1;
      e.pitchNorm = visualPulse.pitchNorm;
      if (visualPulse.noteLabel) e.noteLabel = visualPulse.noteLabel;

      if (visualPulse.hasMelody || visualPulse.hasStylo || visualPulse.hasSample) {
        const ch =
          blueprintRef.current.chapters[visualPulse.section] ??
          blueprintRef.current.chapters.A;
        let kind: StoryProjectile['kind'] = 'note';
        if (visualPulse.hasStylo || ch.hasBoss) kind = 'laser';
        else if (ch.hasPizzaRain) kind = 'pizza';
        else if (ch.isNight || ch.backdrop === 'space') kind = 'star';
        else if (ch.backdrop === 'hills') kind = 'bird';

        const y = 132 - visualPulse.pitchNorm * 92;
        const startX = ch.hasBoss ? 128 : 148;
        projectilesRef.current.push({
          id: visualPulse.triggerId,
          x: startX,
          y,
          vx: 85 + (visualPulse.step % 3) * 18,
          vy: -10 + (visualPulse.pitchNorm - 0.5) * -14,
          kind,
          bornAt: e.timeSec,
          label: visualPulse.noteLabel,
        });
        if (projectilesRef.current.length > 14) {
          projectilesRef.current = projectilesRef.current.slice(-14);
        }
      }
    }
  }, [visualPulse]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        onStopPlayback();
        return;
      }
      if (ev.code === 'Escape') {
        ev.preventDefault();
        onCloseKeepPlaying();
        return;
      }
      if (ev.code === 'ArrowLeft') {
        ev.preventDefault();
        onPrevHero(heroIndexRef.current);
        return;
      }
      if (ev.code === 'ArrowRight') {
        ev.preventDefault();
        onNextHero(heroIndexRef.current);
        return;
      }
      if (ev.code === 'KeyR') {
        ev.preventDefault();
        onResetHeroAuto();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCloseKeepPlaying, onNextHero, onPrevHero, onResetHeroAuto, onStopPlayback]);

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const { isPlaying: playing, bpm: curBpm, playingSection: curSec, currentStep: curStep } =
        propsRef.current;
      const e = envRef.current;

      if (playing) {
        e.timeSec += dt;
      }

      const wave = audioEngine.getWaveformValues();
      let rms = 0;
      if (wave && wave.length > 0) {
        let sum = 0;
        for (let i = 0; i < wave.length; i++) {
          sum += wave[i] * wave[i];
        }
        rms = Math.min(1, Math.sqrt(sum / wave.length) * 3.4);
      }
      e.audioEnergy = e.audioEnergy * 0.72 + rms * 0.28;

      const bpmScale = Math.max(0.7, curBpm / 100);
      e.kick = Math.max(0, e.kick - dt * 5.2 * bpmScale);
      e.snare = Math.max(0, e.snare - dt * 6.0 * bpmScale);
      e.melody = Math.max(0, e.melody - dt * 4.0 * bpmScale);
      e.chord = Math.max(0, e.chord - dt * 2.5 * bpmScale);
      e.sample = Math.max(0, e.sample - dt * 1.45);
      e.techno = Math.max(0, e.techno - dt * 3.2 * bpmScale);
      e.stylo = Math.max(0, e.stylo - dt * 4.5 * bpmScale);

      projectilesRef.current = projectilesRef.current.filter(
        (p) => e.timeSec - p.bornAt < 2.6
      );

      const bp = blueprintRef.current;
      const secPos = Math.max(0, bp.activeSections.indexOf(curSec));
      const totalSteps = Math.max(1, bp.activeSections.length * 16);
      const storyProgress = Math.min(1, (secPos * 16 + curStep) / Math.max(1, totalSteps - 1));

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;

          ctx.fillStyle = LCD_BG;
          ctx.fillRect(0, 0, w, h);

          ctx.fillStyle = LCD_GHOST;
          for (let gy = 0; gy < h; gy += 4) {
            ctx.fillRect(0, gy, w, 1);
          }

          const padX = 10;
          const stripW = w - padX * 2;
          const cellW = stripW / 16;
          for (let i = 0; i < 16; i++) {
            const cx = padX + i * cellW + 1.5;
            const cw = cellW - 3;
            const isCur = playing && i === curStep;
            ctx.fillStyle = isCur ? LCD_INK : LCD_GHOST;
            ctx.fillRect(cx, 6, cw, isCur ? 6 : 4);
          }

          drawStoryFrame(
            ctx,
            w,
            h,
            {
              timeSec: e.timeSec,
              step: curStep,
              beat: Math.floor(curStep / 4),
              bpm: curBpm,
              section: curSec,
              kickEnv: e.kick,
              snareEnv: e.snare,
              melodyEnv: e.melody,
              chordEnv: e.chord,
              sampleEnv: e.sample,
              technoEnv: e.techno,
              styloEnv: e.stylo,
              pitchNorm: e.pitchNorm,
              audioEnergy: e.audioEnergy,
              noteLabel: e.noteLabel,
              sampleLabel: e.sampleLabel,
            },
            bp,
            heroIndexRef.current,
            projectilesRef.current,
            storyProgress
          );
        }
      }

      const scope = scopeCanvasRef.current;
      if (scope) {
        const sctx = scope.getContext('2d');
        if (sctx) {
          const sw = scope.width;
          const sh = scope.height;
          sctx.fillStyle = LCD_BG;
          sctx.fillRect(0, 0, sw, sh);

          const bars = 10;
          const activeBars = Math.round(e.audioEnergy * bars);
          const barW = 4;
          for (let i = 0; i < bars; i++) {
            const bx = 4 + i * (barW + 2);
            const bh = 4 + i * 1.4;
            sctx.fillStyle = i < activeBars ? LCD_INK : LCD_GHOST;
            sctx.fillRect(bx, sh - bh - 3, barW, bh);
          }

          sctx.strokeStyle = LCD_INK;
          sctx.lineWidth = 1.6;
          sctx.beginPath();
          const ox = 72;
          const ow = sw - ox - 4;
          if (wave && wave.length > 1) {
            for (let i = 0; i < wave.length; i++) {
              const x = ox + (i / (wave.length - 1)) * ow;
              const y = sh / 2 - Math.max(-1, Math.min(1, wave[i] * 2.5)) * (sh * 0.4);
              if (i === 0) sctx.moveTo(x, y);
              else sctx.lineTo(x, y);
            }
          } else {
            sctx.moveTo(ox, sh / 2);
            sctx.lineTo(ox + ow, sh / 2);
          }
          sctx.stroke();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  if (!open) return null;

  const isBeatFlash = isPlaying && currentStep % 4 === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F171F]/78 backdrop-blur-xs p-2 sm:p-4"
      onClick={onCloseKeepPlaying}
    >
      <div
        className="w-full max-w-[660px] max-h-[96dvh] rounded-2xl bg-[#1D241F] border-2 border-[#3C493F] shadow-[0_24px_64px_rgba(0,0,0,0.65)] p-2.5 sm:p-3.5 [@media(max-height:540px)]:p-2 flex flex-col gap-2 [@media(max-height:540px)]:gap-1.5 text-[#E8F1DF] select-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 transition-all duration-75 ${
                isBeatFlash
                  ? 'bg-[#EF4444] shadow-[0_0_10px_#EF4444]'
                  : isPlaying
                    ? 'bg-[#7F1D1D]'
                    : 'bg-[#475569]'
              }`}
              title="LED synchronisée au tempo"
            />
            <div className="flex items-center gap-1.5 min-w-0">
              <Tv className="w-3.5 h-3.5 text-[#A3BE8C] shrink-0" />
              <span className="font-mono-tabular text-[11px] font-bold tracking-wider uppercase text-[#A3BE8C] shrink-0">
                PO-STORY
              </span>
              <span className="text-[11px] font-semibold text-[#D6E3CA] truncate">
                {songName || 'Ma boucle'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="flex items-center gap-0.5 bg-[#121813] border border-[#344037] rounded-md px-1 py-0.5"
              title="L'histoire grandit automatiquement selon vos sections remplies"
            >
              {blueprint.activeSections.map((sec, idx) => {
                const isCur = sec === playingSection;
                return (
                  <span
                    key={sec}
                    className={`font-mono-tabular text-[9px] font-bold px-1.5 py-0.5 rounded transition-colors ${
                      isCur
                        ? 'bg-[#B7C9A0] text-[#1B2518]'
                        : 'text-[#6F8567]'
                    }`}
                  >
                    Ch.{idx + 1}({sec})
                  </span>
                );
              })}
            </div>
            <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#2B352D] text-[#C8DAB5] border border-[#3E4C41]">
              {bpm} BPM
            </span>
            <button
              type="button"
              onClick={onCloseKeepPlaying}
              title="Revenir au synthé pour ajouter des notes et faire grandir l'histoire (Échap)"
              className="h-6 px-2 rounded-md bg-[#2B352D] hover:bg-[#3A473D] border border-[#455548] text-[10px] font-bold text-[#DCE9CE] flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span className="hidden sm:inline">Synthé</span>
            </button>
          </div>
        </div>

        <div className="relative rounded-xl bg-[#99AD82] p-1.5 sm:p-2 [@media(max-height:540px)]:p-1 border-2 border-[#111712] shadow-[inset_0_3px_10px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-between gap-2 px-2 py-0.5 mb-1 rounded bg-[#A9BC92] border border-[#1B2518]/20 text-[#1B2518]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono-tabular text-[10px] font-black px-1.5 py-0.5 rounded bg-[#1B2518] text-[#B7C9A0] shrink-0">
                {activeChapter.chapterNum}/{activeChapter.totalChapters}
              </span>
              <span className="text-xs [@media(max-height:540px)]:text-[11px] font-black tracking-tight truncate">
                {activeHero.name}
              </span>
              <span className="text-[10px] font-semibold opacity-75 truncate hidden sm:inline">
                — {activeChapter.title}
              </span>
            </div>

            <canvas
              ref={scopeCanvasRef}
              width={136}
              height={22}
              className="w-[104px] sm:w-[136px] h-[20px] rounded border border-[#1B2518]/25 shrink-0"
              aria-label="VU-mètre audio rétro"
            />
          </div>

          <canvas
            ref={canvasRef}
            width={360}
            height={185}
            className="w-full h-[185px] sm:h-[225px] [@media(max-height:540px)]:h-[148px] [@media(max-height:420px)]:h-[124px] rounded-lg border border-[#1B2518]/30 block"
            aria-label={`Histoire animée de ${activeHero.name}`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onStopPlayback}
            title="Arrêter la musique immédiatement (touche Espace)"
            className="h-8 [@media(max-height:540px)]:h-7 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Arrêter</span>
            <kbd className="font-mono-tabular text-[9px] px-1 rounded bg-white/20 hidden sm:inline">
              Esp
            </kbd>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPrevHero(resolvedHeroIndex)}
              title="Essayer le héros précédent sur cette histoire (←)"
              className="h-8 [@media(max-height:540px)]:h-7 px-2 rounded-lg bg-[#2B352D] hover:bg-[#3A473D] border border-[#455548] text-[#E8F1DF] flex items-center cursor-pointer"
              aria-label="Héros précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onNextHero(resolvedHeroIndex)}
              title="Changer de personnage tout en gardant l'histoire de votre musique (→)"
              className="h-8 [@media(max-height:540px)]:h-7 px-2.5 rounded-lg bg-[#B7C9A0] hover:bg-[#C6D7B0] text-[#1B2518] text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Héros : {activeHero.name.split(' ')[0]}</span>
            </button>

            <button
              type="button"
              onClick={() => onNextHero(resolvedHeroIndex)}
              title="Essayer le héros suivant sur cette histoire (→)"
              className="h-8 [@media(max-height:540px)]:h-7 px-2 rounded-lg bg-[#2B352D] hover:bg-[#3A473D] border border-[#455548] text-[#E8F1DF] flex items-center cursor-pointer"
              aria-label="Héros suivant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {heroOverrideIndex !== null && (
              <button
                type="button"
                onClick={onResetHeroAuto}
                title="Revenir au héros naturel de ce morceau (touche R)"
                className="h-8 [@media(max-height:540px)]:h-7 px-2 rounded-lg bg-[#2B352D] hover:bg-[#3A473D] border border-[#A3BE8C]/60 text-[#A3BE8C] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Auto</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleAutoOpenOnPlay}
              title="Ouvrir automatiquement cet écran rétro quand on lance Lecture"
              className={`h-8 [@media(max-height:540px)]:h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                autoOpenOnPlay
                  ? 'bg-[#2B352D] border-[#6E8B63] text-[#C8DAB5]'
                  : 'bg-[#171D19] border-[#333F36] text-[#7A8C7D]'
              }`}
            >
              <span className="hidden sm:inline">Auto lecture :</span>
              <span>{autoOpenOnPlay ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
