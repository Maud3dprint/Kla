import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  Film,
  Maximize2,
  Minimize2,
  RotateCcw,
  Shuffle,
  Square,
  Video,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { InstrumentId, LooperNoteEvent, SectionId } from '../types/music';
import { buildMarbleCourse, drawMarbleRunFrame } from './marbleRunRenderer';
import {
  buildSongStory,
  CLIP_ACTS,
  drawClipFrame,
  getActIndexFromProgress,
  PocketVisualPulse,
  STORY_HEROES,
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
  playbackSequence?: SectionId[];
  playingOrderIdx?: number;
  mutedTracks?: Partial<Record<InstrumentId, boolean>>;
  totalBars?: number;
  currentStep: number;
  visualPulse: PocketVisualPulse;
  heroOverrideIndex: number | null;
  autoOpenOnPlay: boolean;
  onPrevHero: (currentResolvedIndex: number) => void;
  onNextHero: (currentResolvedIndex: number) => void;
  onSelectHero?: (index: number) => void;
  onResetHeroAuto: () => void;
  onToggleAutoOpenOnPlay: () => void;
  onStartPlayback?: () => void;
  onStopPlayback: () => void;
  onCloseKeepPlaying: () => void;
}

const CANVAS_W = 1280;
const CANVAS_H = 720;

export const PocketLcdModal: React.FC<PocketLcdModalProps> = ({
  open,
  isPlaying,
  bpm,
  scaleId,
  songName,
  events,
  chainSections,
  playingSection,
  playbackSequence,
  playingOrderIdx = 0,
  mutedTracks,
  totalBars = 4,
  currentStep,
  visualPulse,
  heroOverrideIndex,
  autoOpenOnPlay,
  onPrevHero,
  onNextHero,
  onSelectHero,
  onResetHeroAuto,
  onToggleAutoOpenOnPlay,
  onStartPlayback,
  onStopPlayback,
  onCloseKeepPlaying,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const blueprint = useMemo(
    () => buildSongStory(events, bpm, scaleId, songName, chainSections, playingSection),
    [events, bpm, scaleId, songName, chainSections, playingSection]
  );

  const effectiveSequence = useMemo<SectionId[]>(
    () =>
      playbackSequence && playbackSequence.length > 0
        ? playbackSequence
        : blueprint.activeSections,
    [playbackSequence, blueprint.activeSections]
  );

  const audibleEvents = useMemo(() => {
    if (!mutedTracks) return events;
    const active = events.filter((ev) => !mutedTracks[ev.instrument]);
    return active.length > 0 ? active : events;
  }, [events, mutedTracks]);

  const [displayedAct, setDisplayedAct] = useState<number>(0);
  const [cinemascope, setCinemascope] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [circuitSeed, setCircuitSeed] = useState<number>(1);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [recSeconds, setRecSeconds] = useState<number>(0);
  const [videoSavedNotice, setVideoSavedNotice] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);

  const marbleCourse = useMemo(
    () => buildMarbleCourse(audibleEvents, effectiveSequence, bpm, CANVAS_W, circuitSeed),
    [audibleEvents, effectiveSequence, bpm, circuitSeed]
  );

  const resolvedWorldIndex =
    heroOverrideIndex !== null
      ? ((heroOverrideIndex % STORY_HEROES.length) + STORY_HEROES.length) % STORY_HEROES.length
      : blueprint.defaultHeroIndex;

  const activeWorld = STORY_HEROES[resolvedWorldIndex];

  const progressOffsetRef = useRef<number>(0);
  const cinemascopeRef = useRef<boolean>(cinemascope);
  cinemascopeRef.current = cinemascope;

  const envRef = useRef({
    timeSec: 0,
    storyClockSec: 0,
    marbleTimeSec: 0,
    phaseErrorSec: 0,
    wasPlaying: false,
    bassSmooth: 0,
    midSmooth: 0,
    highSmooth: 0,
    energySmooth: 0,
    chordPresence: 0,
    melodyPresence: 0,
    pitchNorm: 0.5,
    lastTriggerId: -1,
    lastDisplayedAct: 0,
  });

  const blueprintRef = useRef(blueprint);
  const marbleCourseRef = useRef(marbleCourse);
  const worldIndexRef = useRef(resolvedWorldIndex);
  const propsRef = useRef({
    isPlaying,
    bpm,
    playingSection,
    playingOrderIdx,
    playbackSequenceLen: effectiveSequence.length,
    currentStep,
    totalBars,
  });

  blueprintRef.current = blueprint;
  marbleCourseRef.current = marbleCourse;
  worldIndexRef.current = resolvedWorldIndex;
  propsRef.current = {
    isPlaying,
    bpm,
    playingSection,
    playingOrderIdx,
    playbackSequenceLen: effectiveSequence.length,
    currentStep,
    totalBars,
  };

  // Initialize continuous marble clock cleanly when opening or when song/tempo changes
  useEffect(() => {
    const stepSec = 60 / Math.max(40, bpm) / 4;
    const seqLen = Math.max(1, effectiveSequence.length);
    const safeOrder = ((playingOrderIdx % seqLen) + seqLen) % seqLen;
    if (!open) {
      envRef.current.timeSec = 0;
      envRef.current.storyClockSec = 0;
      envRef.current.marbleTimeSec = 0;
      envRef.current.phaseErrorSec = 0;
      envRef.current.wasPlaying = false;
      envRef.current.lastDisplayedAct = 0;
      progressOffsetRef.current = 0;
      setDisplayedAct(0);
    } else {
      envRef.current.marbleTimeSec = (safeOrder * 16 + currentStep) * stepSec;
      envRef.current.phaseErrorSec = 0;
      envRef.current.wasPlaying = isPlaying;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, blueprint.songSeed, bpm, effectiveSequence.length]);

  // Pick a fresh circuit layout every time the user opens the animation
  useEffect(() => {
    if (open) {
      setCircuitSeed((s) => s + 1);
    }
  }, [open]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejections inside iframes
    }
  }, []);

  const stopVideoRecording = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;
    setIsRecordingVideo(false);
  }, []);

  const startVideoRecording = useCallback(async () => {
    setVideoError('');
    setVideoSavedNotice(false);
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setVideoError('L’enregistrement vidéo n’est pas disponible sur ce navigateur.');
      return;
    }

    try {
      await audioEngine.ensureStarted();
      if (!propsRef.current.isPlaying && onStartPlayback) {
        onStartPlayback();
      }

      const canvasStream = canvas.captureStream(60);
      const audioStream = audioEngine.getVideoAudioStream();
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      if (audioStream) {
        audioStream.getAudioTracks().forEach((t) => tracks.push(t));
      }
      const combinedStream = new MediaStream(tracks);
      videoStreamRef.current = canvasStream;

      const mimeCandidates = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const chosenMime =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

      const recorder = new MediaRecorder(
        combinedStream,
        chosenMime
          ? {
              mimeType: chosenMime,
              videoBitsPerSecond: 6_000_000,
              audioBitsPerSecond: 192_000,
            }
          : {
              videoBitsPerSecond: 6_000_000,
              audioBitsPerSecond: 192_000,
            }
      );

      videoChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          videoChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        // Stop only the canvas video tracks (never stop the shared AudioEngine stream!)
        videoStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
        videoStreamRef.current = null;

        const mime = recorder.mimeType || chosenMime || 'video/webm';
        const blob = new Blob(videoChunksRef.current, { type: mime });
        videoChunksRef.current = [];
        if (blob.size > 0) {
          const ext = mime.includes('mp4') ? 'mp4' : 'webm';
          const safeBase = (songName || 'klasynth-clip')
            .toLowerCase()
            .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-')
            .replace(/^-+|-+$/g, '');
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${safeBase || 'klasynth-clip'}-video.${ext}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          setVideoSavedNotice(true);
          window.setTimeout(() => setVideoSavedNotice(false), 3200);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecSeconds(0);
      setIsRecordingVideo(true);
      const startedAt = Date.now();
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds(Math.floor((Date.now() - startedAt) / 1000));
      }, 400);
    } catch {
      setVideoError('Impossible de démarrer l’enregistrement vidéo. Essayez de lancer Lecture d’abord.');
      stopVideoRecording();
    }
  }, [onStartPlayback, songName, stopVideoRecording]);

  // Cleanly finish & save video if user closes the modal while recording
  useEffect(() => {
    if (!open && mediaRecorderRef.current) {
      stopVideoRecording();
    }
  }, [open, stopVideoRecording]);

  const handleStopAndMaybeFinishVideo = useCallback(() => {
    if (isRecordingVideo) {
      stopVideoRecording();
    }
    onStopPlayback();
  }, [isRecordingVideo, onStopPlayback, stopVideoRecording]);

  // Absorb gentle musical hints & compute invisible drift-correction phase error for the marble clock
  useEffect(() => {
    const e = envRef.current;
    if (visualPulse.triggerId !== e.lastTriggerId) {
      e.lastTriggerId = visualPulse.triggerId;
      if (visualPulse.hasChord || visualPulse.hasStrings) {
        e.chordPresence = Math.min(1, e.chordPresence + 0.45);
      }
      if (visualPulse.hasMelody || visualPulse.hasStylo || visualPulse.hasSample) {
        e.melodyPresence = Math.min(1, e.melodyPresence + 0.4);
      }
      e.pitchNorm = e.pitchNorm * 0.72 + visualPulse.pitchNorm * 0.28;

      if (propsRef.current.isPlaying) {
        const curBpm = Math.max(40, propsRef.current.bpm);
        const stepSec = 60 / curBpm / 4;
        const cycleDur = marbleCourseRef.current.cycleDurationSec;
        const seqLen = Math.max(1, propsRef.current.playbackSequenceLen);
        const safeOrder = ((propsRef.current.playingOrderIdx % seqLen) + seqLen) % seqLen;
        const expectedMod = ((safeOrder * 16 + visualPulse.step) * stepSec) % cycleDur;
        const currentMod = ((e.marbleTimeSec % cycleDur) + cycleDur) % cycleDur;

        let err = expectedMod - currentMod;
        if (err > cycleDur * 0.5) err -= cycleDur;
        if (err < -cycleDur * 0.5) err += cycleDur;

        if (Math.abs(err) > stepSec * 3.5) {
          // Transport jumped or restarted — re-align cleanly without waiting
          e.marbleTimeSec += err;
          e.phaseErrorSec = 0;
        } else {
          // Tiny clock drift — gently slew inside 60 FPS RAF with zero saccade
          e.phaseErrorSec = err;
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
        if (document.fullscreenElement) return;
        ev.preventDefault();
        onCloseKeepPlaying();
        return;
      }
      if (ev.code === 'ArrowLeft') {
        ev.preventDefault();
        onPrevHero(worldIndexRef.current);
        return;
      }
      if (ev.code === 'ArrowRight') {
        ev.preventDefault();
        onNextHero(worldIndexRef.current);
        return;
      }
      if (ev.code === 'KeyF') {
        ev.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (ev.code === 'KeyC') {
        ev.preventDefault();
        setCinemascope((prev) => !prev);
        return;
      }
      if (ev.code === 'KeyR') {
        ev.preventDefault();
        onResetHeroAuto();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    onCloseKeepPlaying,
    onNextHero,
    onPrevHero,
    onResetHeroAuto,
    onStopPlayback,
    toggleFullscreen,
  ]);

  // 60 FPS Musical Marble Run & Poetic Narrative Canvas Loop
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const {
        isPlaying: playing,
        bpm: curBpm,
        playingSection: curSec,
        playingOrderIdx: curOrderIdx,
        playbackSequenceLen: curSeqLen,
        currentStep: curStep,
        totalBars: curBars,
      } = propsRef.current;
      const e = envRef.current;

      // Sync marble clock seamlessly when playback transitions from paused -> playing
      if (playing && !e.wasPlaying) {
        const stepSec = 60 / Math.max(40, curBpm) / 4;
        const safeOrder = ((curOrderIdx % Math.max(1, curSeqLen)) + Math.max(1, curSeqLen)) % Math.max(1, curSeqLen);
        e.marbleTimeSec = (safeOrder * 16 + curStep) * stepSec;
        e.phaseErrorSec = 0;
      }
      e.wasPlaying = playing;

      e.timeSec += playing ? dt : dt * 0.28;
      e.storyClockSec += playing ? dt : dt * 0.12;

      // Silky 60 FPS continuous marble clock with ultra-gentle drift slewing (zero saccades!)
      if (playing) {
        e.marbleTimeSec += dt;
        if (Math.abs(e.phaseErrorSec) > 0.0005) {
          const maxSlew = dt * 0.35;
          const desired = e.phaseErrorSec * Math.min(1, dt * 6.5);
          const corr = Math.max(-maxSlew, Math.min(maxSlew, desired));
          e.marbleTimeSec += corr;
          e.phaseErrorSec -= corr;
        }
      }

      // Read real-time Web Audio AnalyserNode spectral bands & blend with gentle musical hints
      const bands = audioEngine.getSpectralBands();
      const wave = audioEngine.getWaveformValues();

      const targetBass = Math.min(1, Math.max(bands.bass * 1.25, e.chordPresence * 0.45));
      const targetMid = Math.min(
        1,
        Math.max(bands.mid * 1.3, e.melodyPresence * 0.55 + e.chordPresence * 0.35)
      );
      const targetHigh = Math.min(1, Math.max(bands.high * 1.4, e.melodyPresence * 0.48));
      const targetEnergy = Math.min(1, targetBass * 0.4 + targetMid * 0.4 + targetHigh * 0.2);

      const bassAlpha = 1 - Math.exp(-dt * 2.6);
      const midAlpha = 1 - Math.exp(-dt * 3.8);
      const highAlpha = 1 - Math.exp(-dt * 5.2);
      const energyAlpha = 1 - Math.exp(-dt * 3.2);

      e.bassSmooth += (targetBass - e.bassSmooth) * bassAlpha;
      e.midSmooth += (targetMid - e.midSmooth) * midAlpha;
      e.highSmooth += (targetHigh - e.highSmooth) * highAlpha;
      e.energySmooth += (targetEnergy - e.energySmooth) * energyAlpha;

      e.chordPresence = Math.max(0, e.chordPresence - dt * 0.42);
      e.melodyPresence = Math.max(0, e.melodyPresence - dt * 0.52);

      const secPerBar = (60 / Math.max(55, curBpm)) * 4;
      const arrangedDurationSec = Math.max(1, curBars) * secPerBar;
      const cycleDurationSec = Math.max(42, Math.min(180, arrangedDurationSec));

      const songProgress =
        (((e.storyClockSec / cycleDurationSec) + progressOffsetRef.current) % 1 + 1) % 1;
      const actIdx = getActIndexFromProgress(songProgress);

      if (actIdx !== e.lastDisplayedAct) {
        e.lastDisplayedAct = actIdx;
        setDisplayedAct(actIdx);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const curWorld =
            STORY_HEROES[
              ((worldIndexRef.current % STORY_HEROES.length) + STORY_HEROES.length) %
                STORY_HEROES.length
            ];

          if (curWorld.id === 'marble') {
            drawMarbleRunFrame(ctx, CANVAS_W, CANVAS_H, marbleCourseRef.current, {
              songTimeSec: e.marbleTimeSec,
              timeSec: e.timeSec,
              bpm: curBpm,
              bassSmooth: e.bassSmooth,
              midSmooth: e.midSmooth,
              highSmooth: e.highSmooth,
              energySmooth: e.energySmooth,
              waveform: wave,
              isPlaying: playing,
              cinemascope: cinemascopeRef.current,
            });
          } else {
            drawClipFrame(
              ctx,
              CANVAS_W,
              CANVAS_H,
              {
                timeSec: e.timeSec,
                songProgress,
                actIndex: actIdx,
                step: curStep,
                beat: Math.floor(curStep / 4),
                bpm: curBpm,
                section: curSec,
                bassSmooth: e.bassSmooth,
                midSmooth: e.midSmooth,
                highSmooth: e.highSmooth,
                energySmooth: e.energySmooth,
                chordPresence: e.chordPresence,
                melodyPresence: e.melodyPresence,
                pitchNorm: e.pitchNorm,
                waveform: wave,
                isPlaying: playing,
                cinemascope: cinemascopeRef.current,
              },
              blueprintRef.current,
              worldIndexRef.current
            );
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  if (!open) return null;

  const handleJumpToAct = (actIdx: number) => {
    const act = CLIP_ACTS[actIdx] ?? CLIP_ACTS[0];
    const secPerBar = (60 / Math.max(55, bpm)) * 4;
    const cycleDurationSec = Math.max(42, Math.min(180, Math.max(1, totalBars) * secPerBar));
    const baseProg = (envRef.current.storyClockSec / cycleDurationSec) % 1;
    const targetProg = act.startPct + 0.015;
    progressOffsetRef.current = (targetProg - baseProg + 1) % 1;
    envRef.current.lastDisplayedAct = actIdx;
    setDisplayedAct(actIdx);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040710]/88 backdrop-blur-md p-2 sm:p-4"
      onClick={onCloseKeepPlaying}
    >
      <div
        className="w-full max-w-[1040px] max-h-[96dvh] rounded-2xl bg-[#0B1120] border border-white/10 shadow-[0_32px_90px_rgba(0,0,0,0.82)] p-3 sm:p-4 flex flex-col gap-3 text-slate-100 select-none overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Cinema Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clapperboard className="w-4 h-4 shrink-0" style={{ color: activeWorld.accentHex }} />
            <div className="flex items-baseline gap-2 min-w-0 truncate">
              <h2 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                {activeWorld.storyTitle}
              </h2>
              <span className="text-xs text-slate-400 truncate hidden sm:inline">
                · {songName || 'Ma composition'} · <span className="font-mono-tabular">{bpm} BPM</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            {isRecordingVideo ? (
              <button
                type="button"
                onClick={stopVideoRecording}
                title="Arrêter et télécharger la vidéo avec la musique"
                className="h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>
                  Stop vidéo ({Math.floor(recSeconds / 60)}:
                  {String(recSeconds % 60).padStart(2, '0')})
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startVideoRecording()}
                title="Enregistrer cette animation avec votre musique en fichier vidéo"
                className={`h-8 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  videoSavedNotice
                    ? 'bg-[#059669] border-[#10B981] text-white'
                    : 'bg-[#FF8A1E] hover:bg-[#F57C0D] border-[#FFA94D]/40 text-[#12161C]'
                }`}
              >
                {videoSavedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Vidéo téléchargée !</span>
                  </>
                ) : (
                  <>
                    <Video className="w-3.5 h-3.5" />
                    <span>Enregistrer vidéo</span>
                  </>
                )}
              </button>
            )}

            {activeWorld.id === 'marble' && (
              <button
                type="button"
                onClick={() => setCircuitSeed((s) => s + 1)}
                title="Générer un nouveau circuit et de nouveaux obstacles"
                className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Nouveau circuit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setCinemascope((prev) => !prev)}
              title="Activer ou désactiver les bandes cinéma 2.39:1 (C)"
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                cinemascope
                  ? 'bg-slate-800 border-white/20 text-amber-200'
                  : 'bg-slate-900 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cinémascope</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title="Regarder le clip en plein écran (F)"
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Plein écran</span>
            </button>

            <button
              type="button"
              onClick={onCloseKeepPlaying}
              title="Revenir au synthé sans arrêter la musique (Échap)"
              className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Retour</span>
            </button>
          </div>
        </div>

        {videoError && (
          <div className="px-3 py-1.5 rounded-lg bg-red-950/70 border border-red-500/40 text-xs text-red-200">
            {videoError}
          </div>
        )}

        {/* Main 1280×720 HD Stage (Zero text over video) */}
        <div
          ref={stageRef}
          className={`relative overflow-hidden bg-[#03050A] flex items-center justify-center ${
            isFullscreen
              ? 'w-screen h-screen rounded-none border-0'
              : 'rounded-xl border border-white/10 shadow-inner'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className={
              isFullscreen
                ? 'w-full h-full object-contain block'
                : 'w-full aspect-video max-h-[68dvh] block object-cover'
            }
            aria-label={`Animation musicale : ${activeWorld.storyTitle}`}
          />

          {isFullscreen && (
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button
                type="button"
                onClick={onStopPlayback}
                className="h-9 px-3 rounded-lg bg-[#DC2626]/90 hover:bg-[#B91C1C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Arrêter</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="h-9 px-3 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Quitter plein écran</span>
              </button>
            </div>
          )}
        </div>

        {/* 4-Act Narrative Timeline Bar (shown for the 4 poetic story worlds) */}
        {activeWorld.id !== 'marble' && (
          <div className="flex items-center gap-1.5 px-0.5">
            {CLIP_ACTS.map((act, idx) => {
              const weight = Math.round((act.endPct - act.startPct) * 100);
              const isCurrent = idx === displayedAct;
              const isPast = idx < displayedAct;
              return (
                <button
                  key={act.actNumber}
                  type="button"
                  style={{ flexGrow: weight }}
                  onClick={() => handleJumpToAct(idx)}
                  title={`${act.label} (${Math.round(act.startPct * 100)}–${Math.round(act.endPct * 100)} %)`}
                  aria-label={`Aller à ${act.label}`}
                  className="py-1.5 group cursor-pointer flex items-center"
                >
                  <span
                    className="h-1.5 w-full rounded-full transition-all"
                    style={{
                      backgroundColor: isCurrent
                        ? activeWorld.accentHex
                        : isPast
                          ? 'rgba(255,255,255,0.42)'
                          : 'rgba(255,255,255,0.14)',
                    }}
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom Control Row: Stop | Universe Selector | Auto-open toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={handleStopAndMaybeFinishVideo}
            title="Arrêter la musique immédiatement (Espace)"
            className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>{isRecordingVideo ? 'Arrêter & Sauver vidéo' : 'Arrêter'}</span>
          </button>

          {/* Universe Tabs (click directly or use ← / →) */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-white/10 overflow-x-auto max-w-full">
            {STORY_HEROES.map((world, idx) => {
              const isSelected = idx === resolvedWorldIndex;
              return (
                <button
                  key={world.id}
                  type="button"
                  onClick={() => {
                    if (onSelectHero) onSelectHero(idx);
                    else onNextHero(idx - 1);
                  }}
                  title={`Univers : ${world.name} (← / →)`}
                  className={`h-7 px-2.5 sm:px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-slate-700 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="hidden lg:inline">{world.name}</span>
                  <span className="lg:hidden">{world.shortName}</span>
                </button>
              );
            })}

            {heroOverrideIndex !== null && (
              <button
                type="button"
                onClick={onResetHeroAuto}
                title="Revenir à l'univers par défaut (R)"
                aria-label="Univers par défaut"
                className="h-7 px-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-xs flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleAutoOpenOnPlay}
            title="Ouvrir automatiquement l'animation quand on lance Lecture"
            className={`h-9 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              autoOpenOnPlay
                ? 'bg-slate-800 border-white/20 text-slate-100'
                : 'bg-slate-900 border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            Ouverture auto : {autoOpenOnPlay ? 'Oui' : 'Non'}
          </button>
        </div>
      </div>
    </div>
  );
};

