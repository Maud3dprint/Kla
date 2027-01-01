import * as Tone from 'tone';
import { getInstrumentById, INSTRUMENTS, transposeNote } from '../data/musicTheory';
import {
  CustomSampleId,
  DrumPadId,
  InstrumentId,
  SampleEffectPreset,
  TechnoPadId,
  TrackFxSettings,
} from '../types/music';
import { encodeStereoPcmToWav } from '../utils/wavExport';

export type SampleLoadState = 'idle' | 'loading' | 'ready' | 'fallback';
export type SampleStatusMap = Record<InstrumentId, SampleLoadState>;
export type AudioOutputMode = 'direct' | 'media';
type StatusListener = (status: SampleStatusMap) => void;

const AUDIO_OUTPUT_MODE_KEY = 'klasynth_audio_output_mode_v1';
const MASTER_VOLUME_KEY = 'klasynth_master_volume_v1';

const MUSYNGKITE_BASE = 'https://gleitz.github.io/midi-js-soundfonts/MusyngKite/';

// 17 real studio samples spaced by minor 3rds across 4 octaves (C2..C6) for silky pitch accuracy & fast loading
const SOUNDFONT_NOTE_MAP: Record<string, string> = {
  C2: 'C2.mp3',
  'D#2': 'Eb2.mp3',
  'F#2': 'Gb2.mp3',
  A2: 'A2.mp3',
  C3: 'C3.mp3',
  'D#3': 'Eb3.mp3',
  'F#3': 'Gb3.mp3',
  A3: 'A3.mp3',
  C4: 'C4.mp3',
  'D#4': 'Eb4.mp3',
  'F#4': 'Gb4.mp3',
  A4: 'A4.mp3',
  C5: 'C5.mp3',
  'D#5': 'Eb5.mp3',
  'F#5': 'Gb5.mp3',
  A5: 'A5.mp3',
  C6: 'C6.mp3',
};

function createInitialStatus(): SampleStatusMap {
  const map = {} as SampleStatusMap;
  for (const inst of INSTRUMENTS) {
    map[inst.id] =
      inst.id === 'stylophone' || inst.id === 'sampler' || inst.id === 'techno_kick'
        ? 'ready'
        : 'idle';
  }
  return map;
}

function percentToGain(percent: number): number {
  const clamped = Math.max(0, Math.min(100, percent));
  if (clamped === 0) return 0;
  // Clean studio fader curve: 80% = 0.76 (-2.4 dB), 100% = 0.95 (-0.45 dB) — never boosts above 0 dBFS per track
  return Math.pow(clamped / 100, 1.1) * 0.95;
}

// Extended-range (4x headroom) ultra-transparent true-peak safety ceiling.
// Input is scaled by 0.25 before WaveShaperNode (with 2x oversampling) so [-4.0, +4.0] (+12 dB overshoot)
// maps cleanly inside [-0.88, +0.88] (-1.1 dBFS true-peak safe for Windows WASAPI, Bluetooth & laptop speakers).
// Signals <= 0.80 pass 100% mathematically linearly (ZERO harmonic distortion or buzz on clean instruments).
const SOFT_CLIP_MAX_INPUT = 4.0;
function createSoftClipCurve(samples = 4096): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const kneeStart = 0.8;
  const ceiling = 0.88;
  const headroom = ceiling - kneeStart;
  for (let i = 0; i < samples; i++) {
    const u = (i * 2) / (samples - 1) - 1; // [-1, +1]
    const x = u * SOFT_CLIP_MAX_INPUT; // [-4, +4]
    const absX = Math.abs(x);
    if (absX <= kneeStart) {
      curve[i] = x;
    } else {
      const excess = absX - kneeStart;
      curve[i] = Math.sign(x) * (kneeStart + headroom * Math.tanh(excess / headroom));
    }
  }
  return curve;
}

// Low-end instruments keep full sub-bass down to 34Hz; all other melodic instruments get an 88Hz/110Hz
// highpass cleanup filter so stacked chords + melodies NEVER accumulate speaker-crackling sub mud.
const LOW_END_INSTRUMENTS = new Set<InstrumentId>([
  'synth_bass',
  'cello',
  'trombone',
  'drums',
  'techno_kick',
  'sampler',
]);

const BRIGHT_MELODIC_INSTRUMENTS = new Set<InstrumentId>([
  'violin',
  'flute',
  'ukulele',
  'kalimba',
  'harp',
  'choir',
  'trumpet',
  'vibraphone',
  'harpsichord',
]);

// Monophonic-style bass instruments release their previous note before attacking the next so 2 bass notes never collide
const MONO_CLEAN_BASS_INSTRUMENTS = new Set<InstrumentId>(['synth_bass']);

const MAX_VOICES_PER_INSTRUMENT = 6;
const MAX_CONCURRENT_CUSTOM_SAMPLES = 4;

interface ActiveSamplerVoice {
  note: string;
  startTime: number;
  endTime: number;
}

interface TrackChannel {
  input: Tone.Gain;
  cleanHp: BiquadFilterNode;
  volumeGain: Tone.Gain;
  toneFilter: Tone.Filter | null;
  drive: Tone.Distortion | null;
  chorus: Tone.Chorus | null;
  chorusRunning: boolean;
  echo: Tone.FeedbackDelay | null;
  chainWired: boolean;
  driveTrim: number;
  rewireTimer: number | null;
}

class KlaSynthAudioEngine {
  private graphReady = false;
  private contextConfigured = false;

  // Master signal chain:
  // masterBus -> autoHeadroomGain -> subCut -> masterFilter -> riseFilter -> stutterGate -> (+ parallel filtered reverb) -> masterMixSum -> masterComp -> masterMakeUp -> masterLimiter -> masterPreClip -> masterSoftClip (2x) -> masterOut
  private masterBus: Tone.Gain | null = null;
  private autoHeadroomGain: GainNode | null = null;
  private masterSubCut: Tone.Filter | null = null;
  private masterFilter: Tone.Filter | null = null;
  private riseFilter: Tone.Filter | null = null;
  private stutterGate: Tone.Gain | null = null;
  private stutterLfo: Tone.LFO | null = null;
  private reverbSendGain: Tone.Gain | null = null;
  private reverbHighpass: Tone.Filter | null = null;
  private reverbLowpass: Tone.Filter | null = null;
  private masterReverb: Tone.Reverb | null = null;
  private reverbConnected = false;
  private reverbBypassTimer: number | null = null;
  private masterMixSum: Tone.Gain | null = null;
  private masterComp: Tone.Compressor | null = null;
  private masterMakeUp: Tone.Gain | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterPreClip: Tone.Gain | null = null;
  private masterSoftClip: WaveShaperNode | null = null;
  private masterOut: Tone.Gain | null = null;
  private waveform: Tone.Waveform | null = null;
  private freqAnalyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private metroBus: Tone.Gain | null = null;

  // Smart dynamic multi-instrument headroom tracker (prevents summing overload when 2..6+ instruments play together)
  private activeInstrumentLastSeen = new Map<InstrumentId, number>();
  private lastHeadroomFactor = 1.0;

  // Per-instrument active voice tracker (prevents runaway AudioBufferSource polyphony & identical-note +6dB phase doubling)
  private activeSamplerVoices = new Map<InstrumentId, ActiveSamplerVoice[]>();
  private lastNoteTriggerTime = new Map<string, number>();
  private activeCustomSampleCount = 0;

  // Master loudness boost (50% - 200%, default 140% calibrated cleanly inside true-peak headroom)
  private masterVolumePercent: number = (() => {
    try {
      const saved = Number(localStorage.getItem(MASTER_VOLUME_KEY));
      if (Number.isFinite(saved) && saved >= 50 && saved <= 200) return saved;
    } catch {
      // Ignore
    }
    return 140;
  })();

  // PC Compatibility audio output mode ('direct' WebAudio vs 'media' HTML <audio> stream like YouTube)
  private outputMode: AudioOutputMode = (() => {
    try {
      const saved = localStorage.getItem(AUDIO_OUTPUT_MODE_KEY);
      return saved === 'media' ? 'media' : 'direct';
    } catch {
      return 'direct';
    }
  })();
  private mediaStreamDest: MediaStreamAudioDestinationNode | null = null;
  private videoAudioDest: MediaStreamAudioDestinationNode | null = null;
  private mediaAudioEl: HTMLAudioElement | null = null;
  private audioSinkId = '';

  // Per-instrument independent FX & volume channels (each effect node created ONLY when actually used)
  private trackChannels = new Map<InstrumentId, TrackChannel>();
  private trackVolumeLevels = new Map<InstrumentId, number>();
  private trackFxSettings = new Map<InstrumentId, TrackFxSettings>();
  private currentBpm = 92;

  // Dynamic on-demand real instrument samplers
  private samplers = new Map<InstrumentId, Tone.Sampler>();
  private drumPlayers: Tone.Players | null = null;

  // User-recorded & imported custom sound clips (up to 8 pads, normalized + reversed copies)
  private customBuffers = new Map<CustomSampleId, Tone.ToneAudioBuffer>();
  private customReversedBuffers = new Map<CustomSampleId, Tone.ToneAudioBuffer>();

  // Authentic Retro Stylophone (pure Tone.js sawtooth + nasal resonance + vibrato + portamento)
  private styloMono: Tone.MonoSynth | null = null;
  private styloPoly: Tone.PolySynth | null = null;
  private styloVibrato: Tone.Vibrato | null = null;
  private styloVibratoWanted = true;

  // Club Techno Boum-Boum 909 / Hard Kick / Rumble / Acid engine
  private techKick909: Tone.MembraneSynth | null = null;
  private techKickClick: Tone.NoiseSynth | null = null;
  private techHardKick: Tone.MembraneSynth | null = null;
  private techSubBass: Tone.MembraneSynth | null = null;
  private techRumble: Tone.NoiseSynth | null = null;
  private techClap909: Tone.NoiseSynth | null = null;
  private techHatOff: Tone.MetalSynth | null = null;
  private techRide909: Tone.MetalSynth | null = null;
  private techAcidZap: Tone.MonoSynth | null = null;

  // Warm zero-latency fallbacks while a newly picked instrument finishes downloading
  private fallbackPluck: Tone.PolySynth | null = null;
  private fallbackSustain: Tone.PolySynth | null = null;
  private fbKick: Tone.MembraneSynth | null = null;
  private fbSnare: Tone.NoiseSynth | null = null;
  private fbHat: Tone.MetalSynth | null = null;
  private fbClap: Tone.NoiseSynth | null = null;
  private fbTom: Tone.MembraneSynth | null = null;

  // Metronome
  private metroSynth: Tone.MembraneSynth | null = null;

  // Track currently held live notes per key code so ALL melodic voices hold while pressed and stop on release
  private heldNotes = new Map<
    string,
    { instrument: InstrumentId; notes: string[]; fallback: 'none' | 'pluck' | 'sustain'; attackTime: number }
  >();
  private lastStyloMonoAttackTime = 0;

  // WAV capture state (AudioWorklet lossless stereo PCM + Tone.Recorder fallback)
  private captureWorkletLoadedCtx: WeakSet<object> = new WeakSet();
  private captureWorkletNode: AudioWorkletNode | null = null;
  private captureMuteGain: GainNode | null = null;
  private captureRecorder: Tone.Recorder | null = null;
  private captureLeft: Float32Array[] = [];
  private captureRight: Float32Array[] = [];
  private captureSampleRate = 44100;
  private isCapturingWav = false;

  private sampleStatus: SampleStatusMap = createInitialStatus();
  private statusListeners = new Set<StatusListener>();

  private stutterActive = false;
  private lastVoiceTime = new Map<string, number>();

  private computeMasterMakeUpGain(percent: number): number {
    const clamped = Math.max(50, Math.min(200, Math.round(percent)));
    // Clean studio loudness curve paired with balanced per-track headroom:
    // 50% = 0.72x, 100% = 1.08x, 140% (default) = 1.37x, 200% = 1.80x
    return 0.36 + (clamped / 100) * 0.72;
  }

  /** Guarantees a schedule timestamp is NEVER in the past (prevents truncated-attack WebAudio pops/clicks) */
  private safeScheduleTime(requestedTime?: number): number {
    const minFuture = Tone.immediate() + 0.014;
    if (requestedTime !== undefined && Number.isFinite(requestedTime)) {
      return Math.max(requestedTime, minFuture);
    }
    return minFuture + 0.004;
  }

  private safeVoiceTime(voiceKey: string, requestedTime?: number, minGapSec = 0.014): number {
    const base = this.safeScheduleTime(requestedTime);
    const prev = this.lastVoiceTime.get(voiceKey) ?? 0;
    const safe = Math.max(base, prev + minGapSec);
    this.lastVoiceTime.set(voiceKey, safe);
    return safe;
  }

  /**
   * Tracks how many distinct instruments are actively playing within a 1.4s window and smoothly
   * adjusts `autoHeadroomGain` so stacking 2..6+ instruments NEVER overloads the master bus or crackles.
   */
  private registerInstrumentActivity(instrument: InstrumentId, atTime?: number): void {
    const now = atTime ?? Tone.immediate();
    this.activeInstrumentLastSeen.set(instrument, now);

    // Count distinct instruments active in the last 1.4s
    let activeCount = 0;
    for (const [id, ts] of this.activeInstrumentLastSeen.entries()) {
      if (now - ts <= 1.45) {
        activeCount += 1;
      } else {
        this.activeInstrumentLastSeen.delete(id);
      }
    }

    const targetFactor =
      activeCount <= 1
        ? 1.0
        : activeCount === 2
          ? 0.86
          : activeCount === 3
            ? 0.75
            : activeCount === 4
              ? 0.67
              : activeCount === 5
                ? 0.61
                : 0.55;

    if (this.autoHeadroomGain && Math.abs(targetFactor - this.lastHeadroomFactor) > 0.01) {
      const ctxNow = (Tone.getContext().rawContext as AudioContext).currentTime;
      // Fast smooth duck when more instruments enter (45ms), ultra-gentle recovery when they drop out (380ms)
      const timeConstant = targetFactor < this.lastHeadroomFactor ? 0.045 : 0.38;
      try {
        this.autoHeadroomGain.gain.setTargetAtTime(targetFactor, ctxNow, timeConstant);
      } catch {
        // Ignore
      }
      this.lastHeadroomFactor = targetFactor;
    }
  }

  /** Convert musical duration (e.g. '4n', '2n', '8n', or seconds) into seconds safely */
  private durationToSeconds(duration: Tone.Unit.Time): number {
    if (typeof duration === 'number' && Number.isFinite(duration)) {
      return Math.max(0.05, Math.min(4.0, duration));
    }
    const beatSec = 60 / Math.max(40, this.currentBpm);
    switch (duration) {
      case '32n':
        return beatSec * 0.125;
      case '16n':
        return beatSec * 0.25;
      case '8n':
        return beatSec * 0.5;
      case '4n':
        return beatSec;
      case '2n':
        return beatSec * 2;
      case '1n':
      case '1m':
        return beatSec * 4;
      default: {
        try {
          const sec = Tone.Time(duration).toSeconds();
          return Number.isFinite(sec) ? Math.max(0.05, Math.min(4.0, sec)) : beatSec;
        } catch {
          return beatSec;
        }
      }
    }
  }

  /**
   * Scales chord note velocity by 1/sqrt(N) so a 3- or 4-note chord has the SAME perceived volume
   * as a single melody note instead of summing +9..12 dB and clipping the bus.
   */
  private scaleChordVelocity(baseVelocity: number, noteCount: number, noteIndex: number): number {
    const n = Math.max(1, noteCount);
    const polyScale = n === 1 ? 1 : n === 2 ? 0.8 : n === 3 ? 0.66 : Math.max(0.46, 1.12 / Math.sqrt(n));
    return Math.max(0.32, Math.min(0.92, baseVelocity * polyScale - noteIndex * 0.015));
  }

  /**
   * Prevents runaway voice buildup & identical-note +6dB phase spikes on Tone.Sampler:
   * - Deduplicates identical (instrument, note) hits within 18ms
   * - Keeps bass monophonically clean (releases previous bass note cleanly before new bass note)
   * - Caps simultaneous active voices per instrument to MAX_VOICES_PER_INSTRUMENT
   */
  private prepareSamplerVoice(
    instrument: InstrumentId,
    sampler: Tone.Sampler,
    note: string,
    startTime: number,
    durationSec: number
  ): boolean {
    const dedupKey = `${instrument}:${note}`;
    const prevAt = this.lastNoteTriggerTime.get(dedupKey) ?? -1;
    if (Math.abs(startTime - prevAt) < 0.018) {
      return false; // Duplicate note on the exact same step — skip to prevent +6 dB phase doubling!
    }
    this.lastNoteTriggerTime.set(dedupKey, startTime);

    let voices = this.activeSamplerVoices.get(instrument);
    if (!voices) {
      voices = [];
      this.activeSamplerVoices.set(instrument, voices);
    }

    // Prune already-finished voices
    const liveVoices = voices.filter((v) => v.endTime > startTime - 0.02);

    // Monophonic clean bass: release previous bass note cleanly right before attacking the new one
    if (MONO_CLEAN_BASS_INSTRUMENTS.has(instrument) && liveVoices.length > 0) {
      const releaseAt = Math.max(Tone.immediate(), startTime - 0.004);
      const prevNotes = Array.from(new Set(liveVoices.map((v) => v.note)));
      try {
        sampler.triggerRelease(prevNotes, releaseAt);
      } catch {
        // Ignore
      }
      liveVoices.length = 0;
    } else {
      // If the exact same note is still ringing on this instrument, release it cleanly before re-attacking
      const sameIdx = liveVoices.findIndex((v) => v.note === note);
      if (sameIdx !== -1) {
        const releaseAt = Math.max(Tone.immediate(), startTime - 0.004);
        try {
          sampler.triggerRelease(note, releaseAt);
        } catch {
          // Ignore
        }
        liveVoices.splice(sameIdx, 1);
      }

      // Enforce per-instrument voice ceiling so stacked multi-instrument loops never starve the audio thread
      while (liveVoices.length >= MAX_VOICES_PER_INSTRUMENT) {
        const oldest = liveVoices.shift();
        if (oldest) {
          const releaseAt = Math.max(Tone.immediate(), startTime - 0.002);
          try {
            sampler.triggerRelease(oldest.note, releaseAt);
          } catch {
            // Ignore
          }
        }
      }
    }

    liveVoices.push({
      note,
      startTime,
      endTime: startTime + Math.min(3.2, durationSec + 0.35),
    });
    this.activeSamplerVoices.set(instrument, liveVoices);
    return true;
  }

  // Configure AudioContext BEFORE any Tone.start() or Tone.getTransport() call ever happens
  private configureContextOnce(): void {
    if (this.contextConfigured) return;
    this.contextConfigured = true;
    if (typeof navigator === 'undefined') return;
    const isDesktop = !/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const targetLookAhead = isDesktop ? 0.14 : 0.09;
    try {
      // 'playback' (desktop) / 'balanced' (mobile) + 140ms lookAhead gives a large, crackle-proof hardware buffer
      Tone.setContext(
        new Tone.Context({
          latencyHint: isDesktop ? 'playback' : 'balanced',
          lookAhead: targetLookAhead,
          updateInterval: 0.035,
        }),
        true
      );
    } catch {
      // Fallback to existing context below
    }
    try {
      Tone.getContext().lookAhead = targetLookAhead;
    } catch {
      // Ignore
    }
  }

  public isContextConfigured(): boolean {
    return this.contextConfigured;
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener({ ...this.sampleStatus });
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emitStatus(): void {
    const snap = { ...this.sampleStatus };
    this.statusListeners.forEach((fn) => fn(snap));
  }

  public isReady(): boolean {
    if (!this.contextConfigured || !this.graphReady) return false;
    const rawState = (Tone.getContext().rawContext as AudioContext | undefined)?.state;
    return Tone.getContext().state === 'running' && rawState === 'running' && this.graphReady;
  }

  public async ensureStarted(): Promise<void> {
    // CRITICAL: configure desktop playback context BEFORE Tone.start() so we never replace a running context
    this.configureContextOnce();
    try {
      if (Tone.getContext().state !== 'running') {
        await Tone.start();
      }
      const rawCtx = Tone.getContext().rawContext as AudioContext | undefined;
      if (rawCtx && rawCtx.state !== 'running') {
        await rawCtx.resume();
      }
    } catch {
      // Ignore autoplay errors until next user gesture
    }
    if (!this.graphReady) {
      this.initMasterGraph();
    }
    if (!this.stutterActive && this.stutterGate) {
      try {
        this.stutterGate.gain.value = 1;
      } catch {
        // Ignore
      }
    }
    if (this.outputMode === 'media' && this.mediaAudioEl && this.mediaAudioEl.paused) {
      try {
        await this.mediaAudioEl.play();
      } catch {
        // Ignore until next user gesture
      }
    }
  }

  /** Force-recovers audio if browser suspended AudioContext, stutter gate got stuck, or routing dropped */
  public async recoverAudio(): Promise<void> {
    await this.ensureStarted();
    this.stopAllSounds();
    this.setStutter(false);
    this.setFilterRise(false);
    if (this.stutterGate) {
      try {
        this.stutterGate.gain.cancelScheduledValues(Tone.immediate());
        this.stutterGate.gain.value = 1;
      } catch {
        // Ignore
      }
    }
    if (this.masterOut) {
      try {
        this.masterOut.gain.value = 1;
      } catch {
        // Ignore
      }
    }
    this.applyOutputRouting();
    if (this.outputMode === 'media' && this.mediaAudioEl) {
      try {
        await this.mediaAudioEl.play();
      } catch {
        // Ignore
      }
    }
  }

  public getMasterVolume(): number {
    return this.masterVolumePercent;
  }

  public setMasterVolume(percent: number): void {
    const clamped = Math.max(50, Math.min(200, Math.round(percent)));
    this.masterVolumePercent = clamped;
    try {
      localStorage.setItem(MASTER_VOLUME_KEY, String(clamped));
    } catch {
      // Ignore
    }
    if (this.masterMakeUp) {
      const gain = this.computeMasterMakeUpGain(clamped);
      this.masterMakeUp.gain.rampTo(gain, 0.04);
    }
  }

  public getOutputMode(): AudioOutputMode {
    return this.outputMode;
  }

  public getAudioSinkId(): string {
    return this.audioSinkId;
  }

  private applyOutputRouting(): void {
    if (!this.masterOut || !this.metroBus) return;

    try {
      this.masterOut.disconnect(Tone.getDestination());
    } catch {
      // Ignore if not connected
    }
    try {
      this.metroBus.disconnect(Tone.getDestination());
    } catch {
      // Ignore if not connected
    }
    if (this.mediaStreamDest) {
      try {
        Tone.disconnect(this.masterOut, this.mediaStreamDest);
      } catch {
        // Ignore
      }
      try {
        Tone.disconnect(this.metroBus, this.mediaStreamDest);
      } catch {
        // Ignore
      }
    }

    const rawCtx = Tone.getContext().rawContext as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };

    if (this.outputMode === 'media') {
      if (!this.mediaStreamDest && typeof rawCtx.createMediaStreamDestination === 'function') {
        this.mediaStreamDest = rawCtx.createMediaStreamDestination();
      }
      if (this.mediaStreamDest) {
        Tone.connect(this.masterOut, this.mediaStreamDest);
        Tone.connect(this.metroBus, this.mediaStreamDest);

        if (!this.mediaAudioEl && typeof document !== 'undefined') {
          const el = document.createElement('audio');
          el.autoplay = true;
          el.volume = 1;
          el.muted = false;
          el.setAttribute('playsinline', 'true');
          el.style.display = 'none';
          document.body.appendChild(el);
          this.mediaAudioEl = el;
        }
        if (this.mediaAudioEl) {
          this.mediaAudioEl.srcObject = this.mediaStreamDest.stream;
          if (this.audioSinkId) {
            const sinkEl = this.mediaAudioEl as HTMLAudioElement & {
              setSinkId?: (id: string) => Promise<void>;
            };
            if (typeof sinkEl.setSinkId === 'function') {
              void sinkEl.setSinkId(this.audioSinkId).catch(() => {});
            }
          }
          void this.mediaAudioEl.play().catch(() => {});
        }
        return;
      }
    }

    if (this.mediaAudioEl) {
      this.mediaAudioEl.pause();
    }
    this.masterOut.connect(Tone.getDestination());
    this.metroBus.connect(Tone.getDestination());
    if (this.audioSinkId && typeof rawCtx.setSinkId === 'function') {
      void rawCtx.setSinkId(this.audioSinkId).catch(() => {});
    }
  }

  /** Clean parallel stereo MediaStream of masterOut (music only, no metronome) for video recording */
  public getVideoAudioStream(): MediaStream | null {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterOut) return null;
    try {
      const rawCtx = Tone.getContext().rawContext as AudioContext;
      if (!this.videoAudioDest && typeof rawCtx.createMediaStreamDestination === 'function') {
        this.videoAudioDest = rawCtx.createMediaStreamDestination();
        Tone.connect(this.masterOut, this.videoAudioDest);
      }
      return this.videoAudioDest?.stream ?? null;
    } catch {
      return null;
    }
  }

  public async setOutputMode(mode: AudioOutputMode): Promise<void> {
    this.outputMode = mode;
    try {
      localStorage.setItem(AUDIO_OUTPUT_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    await this.ensureStarted();
    this.applyOutputRouting();
    if (mode === 'media' && this.mediaAudioEl) {
      try {
        await this.mediaAudioEl.play();
      } catch {
        // Ignore
      }
    }
  }

  public async setAudioSinkId(deviceId: string): Promise<boolean> {
    this.audioSinkId = deviceId;
    await this.ensureStarted();
    let applied = false;

    const rawCtx = Tone.getContext().rawContext as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (typeof rawCtx.setSinkId === 'function') {
      try {
        await rawCtx.setSinkId(deviceId);
        applied = true;
      } catch {
        // Ignore unsupported sink error
      }
    }
    if (this.mediaAudioEl) {
      const sinkEl = this.mediaAudioEl as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      if (typeof sinkEl.setSinkId === 'function') {
        try {
          await sinkEl.setSinkId(deviceId);
          applied = true;
        } catch {
          // Ignore
        }
      }
    }
    return applied;
  }

  public async playSynthTestChord(): Promise<void> {
    await this.ensureStarted();
    this.triggerChord('piano', ['C4', 'E4', 'G4', 'C5'], '2n', undefined, 0.92);
  }

  public async playDirectHtmlBeep(): Promise<boolean> {
    try {
      const sr = 44100;
      const len = Math.round(sr * 0.35);
      const buf = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.min(1, i / 400) * Math.exp(-t * 6.5);
        buf[i] =
          env *
          0.35 *
          (Math.sin(2 * Math.PI * 523.25 * t) +
            0.6 * Math.sin(2 * Math.PI * 659.25 * t) +
            0.5 * Math.sin(2 * Math.PI * 783.99 * t));
      }
      const wav = encodeStereoPcmToWav([buf], [buf], sr);
      const url = URL.createObjectURL(wav);
      const el = new Audio(url);
      el.volume = 1;
      if (this.audioSinkId) {
        const sinkEl = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
        if (typeof sinkEl.setSinkId === 'function') {
          await sinkEl.setSinkId(this.audioSinkId).catch(() => {});
        }
      }
      el.onended = () => URL.revokeObjectURL(url);
      await el.play();
      return true;
    } catch {
      return false;
    }
  }

  public preloadInstruments(ids: InstrumentId[]): void {
    if (!this.graphReady) {
      this.initMasterGraph();
    }
    ids.forEach((id) => this.loadInstrument(id));
  }

  private computeEchoDelaySec(bpm: number): number {
    // Dotted eighth note (3/4 of a beat), clamped smoothly for musical studio echo
    return Math.max(0.14, Math.min(0.65, (60 / Math.max(60, bpm)) * 0.75));
  }

  private performRewireChannel(channel: TrackChannel): void {
    const nodes: Tone.ToneAudioNode[] = [];
    if (channel.toneFilter) nodes.push(channel.toneFilter);
    if (channel.drive) nodes.push(channel.drive);
    if (channel.chorus) nodes.push(channel.chorus);
    if (channel.echo) nodes.push(channel.echo);

    try {
      channel.input.disconnect();
    } catch {
      // Ignore
    }
    try {
      channel.cleanHp.disconnect();
    } catch {
      // Ignore
    }
    nodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    });

    // Route: input -> cleanHp (sub-mud cleanup) -> [optional FX] -> volumeGain
    Tone.connect(channel.input, channel.cleanHp);

    if (nodes.length === 0) {
      Tone.connect(channel.cleanHp, channel.volumeGain);
      channel.chainWired = false;
      return;
    }

    Tone.connect(channel.cleanHp, nodes[0]);
    for (let i = 0; i < nodes.length - 1; i++) {
      nodes[i].connect(nodes[i + 1]);
    }
    nodes[nodes.length - 1].connect(channel.volumeGain);
    channel.chainWired = true;
  }

  private rewireChannel(channel: TrackChannel, immediate = false): void {
    if (immediate) {
      this.performRewireChannel(channel);
      return;
    }
    // Brief 10ms fade-dip prevents audible click/pop when inserting a new FX node while audio is playing
    if (channel.rewireTimer !== null) {
      window.clearTimeout(channel.rewireTimer);
      channel.rewireTimer = null;
    }
    try {
      channel.input.gain.rampTo(0, 0.008);
    } catch {
      // Ignore
    }
    channel.rewireTimer = window.setTimeout(() => {
      channel.rewireTimer = null;
      this.performRewireChannel(channel);
      try {
        channel.input.gain.rampTo(1, 0.014);
      } catch {
        // Ignore
      }
    }, 10);
  }

  private applyTrackVolumeGain(id: InstrumentId, channel: TrackChannel): void {
    const percent = this.trackVolumeLevels.get(id) ?? 80;
    const target = percentToGain(percent) * channel.driveTrim;
    channel.volumeGain.gain.rampTo(target, 0.04);
  }

  private applyChannelFx(id: InstrumentId, channel: TrackChannel, fx: TrackFxSettings, immediate = false): void {
    let needsRewire = false;

    // 1. Tone lowpass filter (only created if user softens tone < 99)
    if (fx.tone < 99 && !channel.toneFilter) {
      channel.toneFilter = new Tone.Filter({
        type: 'lowpass',
        frequency: 18000,
        Q: 0.8,
        rolloff: -12,
      });
      needsRewire = true;
    }
    if (channel.toneFilter) {
      const toneNorm = Math.max(0, Math.min(1, fx.tone / 100));
      const freq = 460 * Math.pow(18000 / 460, toneNorm);
      channel.toneFilter.frequency.rampTo(freq, 0.05);
    }

    // 2. Warm analog Drive (only created when drive > 0; 2x oversampling + automatic loudness compensation prevents buzz/clipping)
    if (fx.drive > 0 && !channel.drive) {
      channel.drive = new Tone.Distortion({
        distortion: 0.26,
        oversample: '2x',
        wet: 0,
      });
      needsRewire = true;
    }
    const driveNorm = Math.max(0, Math.min(1, fx.drive / 100));
    if (channel.drive) {
      channel.drive.wet.rampTo(driveNorm * 0.52, 0.05);
    }
    // Compensate for distortion RMS boost so enabling Rock never overloads the mix
    channel.driveTrim = 1 - driveNorm * 0.24;
    this.applyTrackVolumeGain(id, channel);

    // 3. Stereo Chorus (only created when chorus > 0; LFO started/stopped cleanly so idle tracks use 0 CPU)
    if (fx.chorus > 0 && !channel.chorus) {
      channel.chorus = new Tone.Chorus({
        frequency: 1.6,
        delayTime: 3.2,
        depth: 0.4,
        wet: 0,
      });
      needsRewire = true;
    }
    if (channel.chorus) {
      const chorusNorm = Math.max(0, Math.min(1, fx.chorus / 100));
      channel.chorus.wet.rampTo(chorusNorm * 0.5, 0.05);
      if (chorusNorm > 0 && !channel.chorusRunning) {
        try {
          channel.chorus.start();
          channel.chorusRunning = true;
        } catch {
          // Ignore
        }
      } else if (chorusNorm === 0 && channel.chorusRunning) {
        try {
          channel.chorus.stop();
          channel.chorusRunning = false;
        } catch {
          // Ignore
        }
      }
    }

    // 4. Musical Studio Echo (only created when echo > 0)
    if (fx.echo > 0 && !channel.echo) {
      channel.echo = new Tone.FeedbackDelay({
        delayTime: this.computeEchoDelaySec(this.currentBpm),
        feedback: 0.28,
        wet: 0,
      });
      needsRewire = true;
    }
    if (channel.echo) {
      const echoNorm = Math.max(0, Math.min(1, fx.echo / 100));
      channel.echo.wet.rampTo(echoNorm * 0.4, 0.05);
      channel.echo.feedback.rampTo(0.16 + echoNorm * 0.28, 0.05);
    }

    if (needsRewire) {
      this.rewireChannel(channel, immediate);
    }
  }

  private getTrackGain(id: InstrumentId): Tone.Gain {
    if (!this.graphReady) this.initMasterGraph();
    const existing = this.trackChannels.get(id);
    if (existing) return existing.input;

    const rawCtx = Tone.getContext().rawContext as AudioContext;
    const initialPercent = this.trackVolumeLevels.get(id) ?? 80;
    const initialFx: TrackFxSettings = this.trackFxSettings.get(id) ?? {
      echo: 0,
      chorus: 0,
      drive: 0,
      tone: 100,
    };

    const input = new Tone.Gain(1);
    // Native C++ highpass per track eliminates sub-bass mud buildup across stacked melodic instruments
    const cleanHp = rawCtx.createBiquadFilter();
    cleanHp.type = 'highpass';
    cleanHp.frequency.value = LOW_END_INSTRUMENTS.has(id)
      ? 34
      : BRIGHT_MELODIC_INSTRUMENTS.has(id)
        ? 110
        : 85;
    cleanHp.Q.value = 0.707;

    const volumeGain = new Tone.Gain(percentToGain(initialPercent));

    Tone.connect(input, cleanHp);
    Tone.connect(cleanHp, volumeGain);
    if (this.masterBus) {
      volumeGain.connect(this.masterBus);
    }

    const channel: TrackChannel = {
      input,
      cleanHp,
      volumeGain,
      toneFilter: null,
      drive: null,
      chorus: null,
      chorusRunning: false,
      echo: null,
      chainWired: false,
      driveTrim: 1,
      rewireTimer: null,
    };
    this.applyChannelFx(id, channel, initialFx, true);
    this.trackChannels.set(id, channel);
    return input;
  }

  public setTrackVolume(id: InstrumentId, percent: number): void {
    const clamped = Math.max(0, Math.min(100, percent));
    this.trackVolumeLevels.set(id, clamped);
    const channel = this.trackChannels.get(id);
    if (channel) {
      this.applyTrackVolumeGain(id, channel);
    }
  }

  public setTrackFx(id: InstrumentId, fx: TrackFxSettings): void {
    const clean: TrackFxSettings = {
      echo: Math.max(0, Math.min(100, Math.round(fx.echo))),
      chorus: Math.max(0, Math.min(100, Math.round(fx.chorus))),
      drive: Math.max(0, Math.min(100, Math.round(fx.drive))),
      tone: Math.max(0, Math.min(100, Math.round(fx.tone))),
    };
    this.trackFxSettings.set(id, clean);
    const channel = this.trackChannels.get(id);
    if (channel) {
      this.applyChannelFx(id, channel, clean);
    }
  }

  private connectReverbPath(): void {
    if (
      this.reverbConnected ||
      !this.stutterGate ||
      !this.reverbSendGain ||
      !this.reverbHighpass ||
      !this.reverbLowpass ||
      !this.masterReverb ||
      !this.masterMixSum
    ) {
      return;
    }
    try {
      this.stutterGate.connect(this.reverbSendGain);
      this.reverbSendGain.chain(
        this.reverbHighpass,
        this.reverbLowpass,
        this.masterReverb,
        this.masterMixSum
      );
      this.reverbConnected = true;
    } catch {
      // Ignore
    }
  }

  private disconnectReverbPath(): void {
    if (!this.reverbConnected) return;
    try {
      if (this.stutterGate && this.reverbSendGain) {
        this.stutterGate.disconnect(this.reverbSendGain);
      }
    } catch {
      // Ignore
    }
    try {
      if (this.masterReverb && this.masterMixSum) {
        this.masterReverb.disconnect(this.masterMixSum);
      }
    } catch {
      // Ignore
    }
    this.reverbConnected = false;
  }

  private initMasterGraph(): void {
    if (this.graphReady) return;
    this.configureContextOnce();
    this.graphReady = true;

    const rawCtx = Tone.getContext().rawContext as AudioContext;

    // Clean summing headroom (-3.3 dB) + dynamic multi-instrument auto-headroom + 34Hz sub-sonic filter
    this.masterBus = new Tone.Gain(0.68);
    const autoHeadroom = rawCtx.createGain();
    autoHeadroom.gain.value = 1.0;
    this.autoHeadroomGain = autoHeadroom;

    this.masterSubCut = new Tone.Filter({
      type: 'highpass',
      frequency: 34,
      Q: 0.707,
      rolloff: -12,
    });
    this.masterFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 18000,
      Q: 0.85,
      rolloff: -12,
    });
    this.riseFilter = new Tone.Filter({
      type: 'highpass',
      frequency: 24,
      Q: 1.3,
      rolloff: -12,
    });
    this.stutterGate = new Tone.Gain(1);
    // Smooth-edged triangle LFO delivers rhythmic trance-gate chopping without single-sample square-wave clicks
    this.stutterLfo = new Tone.LFO({
      frequency: '16n',
      type: 'triangle',
      min: 0.08,
      max: 1,
    });

    // Abbey-Road parallel reverb send (band-limited 340Hz..6500Hz = zero bass mud or metallic fizz, disconnected at 0%)
    this.reverbSendGain = new Tone.Gain(0.18);
    this.reverbHighpass = new Tone.Filter({
      type: 'highpass',
      frequency: 340,
      rolloff: -12,
    });
    this.reverbLowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: 6500,
      rolloff: -12,
    });
    this.masterReverb = new Tone.Reverb({
      decay: 1.2,
      preDelay: 0.018,
      wet: 1,
    });

    this.masterMixSum = new Tone.Gain(1);

    // Stage 1: Gentle musical glue compressor (soft knee 24 dB, slow 250ms release = ZERO bass-wave crackling or pumping)
    this.masterComp = new Tone.Compressor({
      threshold: -14,
      ratio: 2.5,
      attack: 0.022,
      release: 0.25,
      knee: 24,
    });

    // Stage 2: Clean calibrated makeup gain controlled by user's Master Volume
    const initialMakeUp = this.computeMasterMakeUpGain(this.masterVolumePercent);
    this.masterMakeUp = new Tone.Gain(initialMakeUp);

    // Stage 3: Native WebAudio True-Peak Lookahead Safety Limiter (6ms internal Chromium lookahead, ratio 20:1)
    const limiter = rawCtx.createDynamicsCompressor();
    limiter.threshold.value = -2.5;
    limiter.knee.value = 6;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.14;
    this.masterLimiter = limiter;

    // Stage 4: 4x-headroom 2x-oversampled transparent ceiling: 100% linear (0% distortion) below 0.80, strict true-peak cap at +/-0.88 (-1.1 dBFS)
    this.masterPreClip = new Tone.Gain(1 / SOFT_CLIP_MAX_INPUT);
    const softClip = rawCtx.createWaveShaper();
    softClip.curve = createSoftClipCurve();
    softClip.oversample = '2x';
    this.masterSoftClip = softClip;

    this.masterOut = new Tone.Gain(1.0);
    this.waveform = new Tone.Waveform(64);
    const analyser = rawCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.88;
    this.freqAnalyser = analyser;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // Wire dry path: masterBus -> autoHeadroom -> subCut -> masterFilter -> riseFilter -> stutterGate -> masterMixSum
    Tone.connect(this.masterBus, autoHeadroom);
    Tone.connect(autoHeadroom, this.masterSubCut);
    this.masterSubCut.chain(this.masterFilter, this.riseFilter, this.stutterGate, this.masterMixSum);

    // Wire parallel reverb path (starts connected with gentle 18% studio ambience; bypasses completely if set to 0%)
    this.connectReverbPath();

    // Wire mastering output: masterMixSum -> masterComp -> masterMakeUp -> masterLimiter -> masterPreClip -> masterSoftClip (2x) -> masterOut
    this.masterMixSum.chain(this.masterComp, this.masterMakeUp);
    Tone.connect(this.masterMakeUp, limiter);
    Tone.connect(limiter, this.masterPreClip);
    Tone.connect(this.masterPreClip, softClip);
    Tone.connect(softClip, this.masterOut);

    // Tap waveform & FFT analyser in parallel so analysis can never interfere with main speaker output
    this.masterOut.connect(this.waveform);
    Tone.connect(this.masterOut, analyser);

    // Crisp metronome click (bypasses masterOut so WAV export stays clean; -11 dB guarantees masterOut(0.88) + metro(0.10) < 1.0)
    this.metroBus = new Tone.Gain(1);
    this.metroSynth = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.002, decay: 0.04, sustain: 0, release: 0.02 },
    }).connect(this.metroBus);
    this.metroSynth.volume.value = -11;

    this.applyOutputRouting();

    // Stylophone authentic analog voice routed through its dedicated track gain (vibrato starts OFF until played)
    const styloBus = this.getTrackGain('stylophone');
    this.styloVibrato = new Tone.Vibrato({ frequency: 5.6, depth: 0.22, wet: 0 });
    const styloNasal = new Tone.Filter({ type: 'peaking', frequency: 1750, Q: 2.0, gain: 3.5 });
    const styloCut = new Tone.Filter({ type: 'lowpass', frequency: 3700, Q: 1.0 });
    this.styloVibrato.chain(styloNasal, styloCut, styloBus);

    this.styloMono = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.006, decay: 0.004, sustain: 0.95, release: 0.022 },
      filter: { type: 'lowpass', frequency: 3100, Q: 1.4 },
      filterEnvelope: {
        attack: 0.005,
        decay: 0.01,
        sustain: 0.9,
        release: 0.018,
        baseFrequency: 1350,
        octaves: 1.3,
      },
      portamento: 0.055,
    }).connect(this.styloVibrato);
    this.styloMono.volume.value = -10;

    this.styloPoly = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.006, decay: 0.008, sustain: 0.85, release: 0.024 },
    }).connect(this.styloVibrato);
    this.styloPoly.maxPolyphony = 8;
    this.styloPoly.volume.value = -13;

    // Instant fallbacks while any remote sample pack is downloading (strictly voice-capped & cleanly gain-staged)
    this.fallbackPluck = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 1.3,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.008, decay: 0.6, sustain: 0.14, release: 0.18 },
    }).connect(this.masterBus);
    this.fallbackPluck.maxPolyphony = 8;
    this.fallbackPluck.volume.value = -8.5;

    this.fallbackSustain = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.035, decay: 0.15, sustain: 0.7, release: 0.16 },
    });
    this.fallbackSustain.maxPolyphony = 8;
    const fbLp = new Tone.Filter({ type: 'lowpass', frequency: 1800 }).connect(this.masterBus);
    this.fallbackSustain.connect(fbLp);
    this.fallbackSustain.volume.value = -10.5;

    const drumTrackGain = this.getTrackGain('drums');
    const drumBus = new Tone.Gain(0.76).connect(drumTrackGain);
    this.fbKick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 5.2,
      envelope: { attack: 0.003, decay: 0.24, sustain: 0, release: 0.16 },
    }).connect(drumBus);
    this.fbKick.volume.value = -7;
    this.fbSnare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.003, decay: 0.14, sustain: 0 },
    }).connect(drumBus);
    this.fbSnare.volume.value = -9;
    this.fbHat = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.065, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 26,
      resonance: 3900,
      octaves: 1.4,
    }).connect(drumBus);
    this.fbHat.volume.value = -17;
    this.fbClap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.005, decay: 0.13, sustain: 0 },
    }).connect(drumBus);
    this.fbClap.volume.value = -9;
    this.fbTom = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 3,
      envelope: { attack: 0.003, decay: 0.2, sustain: 0, release: 0.14 },
    }).connect(drumBus);
    this.fbTom.volume.value = -8;

    // Club Techno Boum-Boum — tight dedicated peak control so stacking Kick + Sub + Rumble NEVER clips or rattles speakers
    const technoTrackGain = this.getTrackGain('techno_kick');
    const technoComp = rawCtx.createDynamicsCompressor();
    technoComp.threshold.value = -10;
    technoComp.knee.value = 10;
    technoComp.ratio.value = 4.5;
    technoComp.attack.value = 0.006;
    technoComp.release.value = 0.14;
    const technoBus = new Tone.Gain(0.62);
    Tone.connect(technoBus, technoComp);
    Tone.connect(technoComp, technoTrackGain);

    // 1. Classic TR-909 Club Kick + crisp transient click
    const kick909Eq = new Tone.Filter({ type: 'peaking', frequency: 64, Q: 1.2, gain: 2.0 }).connect(technoBus);
    this.techKick909 = new Tone.MembraneSynth({
      pitchDecay: 0.055,
      octaves: 5.5,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.004, decay: 0.26, sustain: 0.01, release: 0.09 },
    }).connect(kick909Eq);
    this.techKick909.volume.value = -6.5;

    const clickHp = new Tone.Filter({ type: 'bandpass', frequency: 2400, Q: 1.4 }).connect(technoBus);
    this.techKickClick = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.014, sustain: 0 },
    }).connect(clickHp);
    this.techKickClick.volume.value = -14.5;

    // 2. Hard Rave / Berlin Warehouse Warm Distorted Kick (2x oversample + 1700Hz lowpass = zero digital fizz)
    const hardDist = new Tone.Distortion({ distortion: 0.28, oversample: '2x', wet: 0.5 });
    const hardLp = new Tone.Filter({ type: 'lowpass', frequency: 1700, Q: 0.9 });
    hardDist.chain(hardLp, technoBus);
    this.techHardKick = new Tone.MembraneSynth({
      pitchDecay: 0.065,
      octaves: 5.8,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.004, decay: 0.3, sustain: 0.02, release: 0.11 },
    }).connect(hardDist);
    this.techHardKick.volume.value = -7.5;

    // 3. Deep Club Sub-Bass Boom
    this.techSubBass = new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 2.0,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.008, decay: 0.4, sustain: 0.05, release: 0.16 },
    }).connect(technoBus);
    this.techSubBass.volume.value = -7;

    // 4. Dark Berlin Techno Rolling Sub Rumble (2x oversample + 160Hz lowpass)
    const rumbleLp = new Tone.Filter({ type: 'lowpass', frequency: 160, Q: 1.4 });
    const rumbleDist = new Tone.Distortion({ distortion: 0.18, oversample: '2x', wet: 0.3 });
    rumbleDist.chain(rumbleLp, technoBus);
    this.techRumble = new Tone.NoiseSynth({
      noise: { type: 'brown' },
      envelope: { attack: 0.02, decay: 0.2, sustain: 0.04, release: 0.09 },
    }).connect(rumbleDist);
    this.techRumble.volume.value = -6;

    // 5. Snappy 909 Club Clap
    const clapBp = new Tone.Filter({ type: 'bandpass', frequency: 1250, Q: 1.1 }).connect(technoBus);
    this.techClap909 = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.003, decay: 0.14, sustain: 0 },
    }).connect(clapBp);
    this.techClap909.volume.value = -8;

    // 6. Classic Off-Beat Techno Open Hi-Hat
    const hatHp = new Tone.Filter({ type: 'highpass', frequency: 6800 }).connect(technoBus);
    this.techHatOff = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.14, release: 0.04 },
      harmonicity: 5.4,
      modulationIndex: 28,
      resonance: 4600,
      octaves: 1.4,
    }).connect(hatHp);
    this.techHatOff.volume.value = -14;

    // 7. Driving 909 Metallic Ride Cymbal
    this.techRide909 = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.24, release: 0.07 },
      harmonicity: 3.9,
      modulationIndex: 24,
      resonance: 5400,
      octaves: 1.2,
    }).connect(hatHp);
    this.techRide909.volume.value = -15;

    // 8. Squelchy 303 Acid Zap / Laser Hit
    this.techAcidZap = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.004, decay: 0.16, sustain: 0, release: 0.05 },
      filter: { type: 'lowpass', frequency: 320, Q: 7.5 },
      filterEnvelope: {
        attack: 0.005,
        decay: 0.15,
        sustain: 0,
        release: 0.05,
        baseFrequency: 240,
        octaves: 3.8,
      },
    }).connect(technoBus);
    this.techAcidZap.volume.value = -9.5;
  }

  public loadInstrument(id: InstrumentId): void {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterBus) return;
    if (id === 'stylophone' || id === 'sampler' || id === 'techno_kick') {
      this.sampleStatus[id] = 'ready';
      return;
    }

    const trackGain = this.getTrackGain(id);

    if (id === 'drums') {
      if (this.drumPlayers) return;
      this.sampleStatus.drums = 'loading';
      this.emitStatus();
      const drumBus = new Tone.Gain(0.76).connect(trackGain);
      this.drumPlayers = new Tone.Players({
        urls: {
          kick: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/kick.mp3',
          snare: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/snare.mp3',
          hihat: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/hihat.mp3',
          openhat: 'https://tonejs.github.io/audio/drum-samples/CR78/hihat.mp3',
          clap: 'https://tonejs.github.io/audio/drum-samples/KPR77/snare.mp3',
          tomLow: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom3.mp3',
          tomMid: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom1.mp3',
          perc: 'https://tonejs.github.io/audio/drum-samples/Bongos/tom1.mp3',
        },
        fadeIn: 0.003,
        fadeOut: 0.015,
        onload: () => {
          this.sampleStatus.drums = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.drums = 'fallback';
          this.emitStatus();
        },
      }).connect(drumBus);
      this.drumPlayers.volume.value = -4.5;
      return;
    }

    if (this.samplers.has(id)) return;

    const cfg = getInstrumentById(id);
    this.sampleStatus[id] = 'loading';
    this.emitStatus();

    // Clean studio headroom per instrument (-4 dB to -7.5 dB nominal) so 6 stacked instruments NEVER clip
    const calibratedSamplerDb = Math.min(-3.8, (cfg.volumeDb ?? -2) - 3.5);

    // 1. Real Salamander Grand Piano (5ms anti-click attack + exponential smooth release)
    if (id === 'piano') {
      const sampler = new Tone.Sampler({
        urls: {
          A1: 'A1.mp3',
          C2: 'C2.mp3',
          A2: 'A2.mp3',
          C3: 'C3.mp3',
          'F#3': 'Fs3.mp3',
          A3: 'A3.mp3',
          C4: 'C4.mp3',
          'F#4': 'Fs4.mp3',
          A4: 'A4.mp3',
          C5: 'C5.mp3',
          'F#5': 'Fs5.mp3',
          C6: 'C6.mp3',
        },
        baseUrl: 'https://tonejs.github.io/audio/salamander/',
        attack: 0.005,
        release: cfg.release ?? 0.35,
        curve: 'exponential',
        onload: () => {
          this.sampleStatus.piano = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.piano = 'fallback';
          this.emitStatus();
        },
      }).connect(trackGain);
      sampler.volume.value = calibratedSamplerDb;
      this.samplers.set(id, sampler);
      return;
    }

    // 2. REAL Wooden Hawaiian Soprano Ukulele WAV recordings
    if (id === 'ukulele') {
      const sampler = new Tone.Sampler({
        urls: {
          C4: 'C.wav',
          D4: 'D.wav',
          E4: 'E.wav',
          F4: 'F.wav',
          G4: 'G.wav',
          A4: 'A.wav',
          B4: 'B.wav',
          C5: 'C4.wav',
        },
        baseUrl: 'https://cdn.jsdelivr.net/gh/jdobrowner/learn-ukulele/ukeTones/',
        attack: 0.005,
        release: cfg.release ?? 0.32,
        curve: 'exponential',
        onload: () => {
          this.sampleStatus.ukulele = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.ukulele = 'fallback';
          this.emitStatus();
        },
      }).connect(trackGain);
      sampler.volume.value = calibratedSamplerDb;
      this.samplers.set(id, sampler);
      return;
    }

    // 3. All Studio MusyngKite SoundFont instruments (5ms anti-click attack + exponential release + clean headroom)
    if (cfg.soundfont) {
      const sampler = new Tone.Sampler({
        urls: SOUNDFONT_NOTE_MAP,
        baseUrl: `${MUSYNGKITE_BASE}${cfg.soundfont}-mp3/`,
        attack: 0.005,
        release: cfg.release ?? 0.32,
        curve: 'exponential',
        onload: () => {
          this.sampleStatus[id] = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus[id] = 'fallback';
          this.emitStatus();
        },
      }).connect(trackGain);
      sampler.volume.value = calibratedSamplerDb;
      this.samplers.set(id, sampler);
    }
  }

  // ---- Custom Sound Effects / Audio Clips (auto-trimmed, normalized & with per-clip FX) ----
  private cleanAndNormalizeBuffer(rawCtx: AudioContext, decoded: AudioBuffer): {
    forward: AudioBuffer;
    reversed: AudioBuffer;
  } {
    const channels = decoded.numberOfChannels;
    const sr = decoded.sampleRate;
    const len = decoded.length;

    // Find global peak and active start/end to auto-trim dead mic silence
    let peak = 0;
    for (let ch = 0; ch < channels; ch++) {
      const data = decoded.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
      }
    }

    const silenceThresh = Math.max(0.012, peak * 0.04);
    let startIdx = 0;
    let endIdx = len - 1;

    outerStart: for (let i = 0; i < len; i++) {
      for (let ch = 0; ch < channels; ch++) {
        if (Math.abs(decoded.getChannelData(ch)[i]) >= silenceThresh) {
          startIdx = Math.max(0, i - Math.round(sr * 0.008)); // 8ms crisp lead-in
          break outerStart;
        }
      }
    }

    outerEnd: for (let i = len - 1; i >= startIdx; i--) {
      for (let ch = 0; ch < channels; ch++) {
        if (Math.abs(decoded.getChannelData(ch)[i]) >= silenceThresh * 0.6) {
          endIdx = Math.min(len - 1, i + Math.round(sr * 0.04)); // 40ms smooth tail
          break outerEnd;
        }
      }
    }

    const outLen = Math.max(Math.round(sr * 0.05), endIdx - startIdx + 1);
    // Clean studio headroom peak (0.78) so custom samples never clip when layered with other instruments
    const normGain = peak > 0.001 ? Math.min(7, 0.78 / peak) : 1;
    const fadeSamples = Math.min(Math.round(sr * 0.006), Math.floor(outLen / 6));

    const forward = rawCtx.createBuffer(channels, outLen, sr);
    const reversed = rawCtx.createBuffer(channels, outLen, sr);

    for (let ch = 0; ch < channels; ch++) {
      const src = decoded.getChannelData(ch);
      const fwd = forward.getChannelData(ch);
      const rev = reversed.getChannelData(ch);
      for (let i = 0; i < outLen; i++) {
        const rawSample = src[Math.min(len - 1, startIdx + i)] * normGain;
        let env = 1;
        if (i < fadeSamples) env = i / fadeSamples;
        else if (i > outLen - fadeSamples) env = (outLen - i) / fadeSamples;
        const val = Math.max(-0.92, Math.min(0.92, rawSample * env));
        fwd[i] = val;
        rev[outLen - 1 - i] = val;
      }
    }

    return { forward, reversed };
  }

  public async loadCustomSampleFromBlob(slotId: CustomSampleId, blob: Blob): Promise<number> {
    if (!this.graphReady) this.initMasterGraph();
    const arrayBuffer = await blob.arrayBuffer();
    const rawCtx = Tone.getContext().rawContext as AudioContext;
    const decoded = await rawCtx.decodeAudioData(arrayBuffer.slice(0));
    const { forward, reversed } = this.cleanAndNormalizeBuffer(rawCtx, decoded);

    const toneBuffer = new Tone.ToneAudioBuffer(forward);
    const revBuffer = new Tone.ToneAudioBuffer(reversed);
    this.customBuffers.get(slotId)?.dispose();
    this.customReversedBuffers.get(slotId)?.dispose();
    this.customBuffers.set(slotId, toneBuffer);
    this.customReversedBuffers.set(slotId, revBuffer);
    return forward.duration;
  }

  public removeCustomSample(slotId: CustomSampleId): void {
    const prev = this.customBuffers.get(slotId);
    if (prev) {
      prev.dispose();
      this.customBuffers.delete(slotId);
    }
    const prevRev = this.customReversedBuffers.get(slotId);
    if (prevRev) {
      prevRev.dispose();
      this.customReversedBuffers.delete(slotId);
    }
  }

  public hasCustomSample(slotId: CustomSampleId): boolean {
    return this.customBuffers.has(slotId);
  }

  public triggerCustomSample(
    slotId: CustomSampleId,
    time?: number,
    playbackRate = 1,
    opts?: { gain?: number; pitch?: number; effect?: SampleEffectPreset }
  ): boolean {
    if (!this.graphReady) this.initMasterGraph();
    if (this.activeCustomSampleCount >= MAX_CONCURRENT_CUSTOM_SAMPLES) {
      return false; // Prevent runaway dynamic node creation when samples are spammed rapidly
    }
    const effect: SampleEffectPreset = opts?.effect ?? 'normal';
    const buffer =
      effect === 'reverse'
        ? (this.customReversedBuffers.get(slotId) ?? this.customBuffers.get(slotId))
        : this.customBuffers.get(slotId);
    if (!buffer || !buffer.loaded) return false;

    const samplerBus = this.getTrackGain('sampler');
    const t = this.safeVoiceTime(`custom-sample-${slotId}`, time, 0.018);
    this.registerInstrumentActivity('sampler', t);
    const clipPitch = opts?.pitch ?? 1;
    const effectRate =
      effect === 'deep' ? 0.72 : effect === 'chipmunk' ? 1.45 : 1;
    const finalRate = Math.max(0.35, Math.min(2.4, playbackRate * clipPitch * effectRate));
    // Calibrated headroom so loud custom clips blend cleanly with Piano/Bass/Drums
    const clipGain = Math.max(0.05, Math.min(1.05, ((opts?.gain ?? 100) / 100) * 0.82));

    try {
      this.activeCustomSampleCount += 1;
      const cleanupNodes: Array<{ dispose: () => void }> = [];
      const src = new Tone.ToneBufferSource({
        url: buffer,
        playbackRate: finalRate,
        fadeIn: 0.004,
        fadeOut: 0.008,
      });
      const outGain = new Tone.Gain(clipGain).connect(samplerBus);
      cleanupNodes.push(src, outGain);

      let tailDelayMs = 200;

      if (effect === 'radio') {
        const bp = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 1.5 });
        const grit = new Tone.Distortion({ distortion: 0.28, oversample: '2x', wet: 0.45 });
        src.chain(bp, grit, outGain);
        cleanupNodes.push(bp, grit);
      } else if (effect === 'robot') {
        const vib = new Tone.Vibrato({ frequency: 36, depth: 0.5, wet: 0.85 });
        const bp = new Tone.Filter({ type: 'peaking', frequency: 1600, Q: 2.4, gain: 3.5 });
        src.chain(vib, bp, outGain);
        cleanupNodes.push(vib, bp);
      } else if (effect === 'echo') {
        const hp = new Tone.Filter({ type: 'highpass', frequency: 95 });
        const delay = new Tone.FeedbackDelay({
          delayTime: this.computeEchoDelaySec(this.currentBpm),
          feedback: 0.36,
          wet: 0.4,
        });
        src.chain(hp, delay, outGain);
        cleanupNodes.push(hp, delay);
        tailDelayMs = 1500;
      } else if (effect === 'deep') {
        const lowBoost = new Tone.Filter({ type: 'lowshelf', frequency: 220, gain: 3.5 });
        src.chain(lowBoost, outGain);
        cleanupNodes.push(lowBoost);
      } else {
        // Normal / Chipmunk / Reverse: clean studio de-rumble + voice clarity boost
        const hp = new Tone.Filter({ type: 'highpass', frequency: 85 });
        const clarity = new Tone.Filter({ type: 'peaking', frequency: 3100, Q: 1.1, gain: 2.0 });
        src.chain(hp, clarity, outGain);
        cleanupNodes.push(hp, clarity);
      }

      let disposed = false;
      src.onended = () => {
        if (disposed) return;
        disposed = true;
        this.activeCustomSampleCount = Math.max(0, this.activeCustomSampleCount - 1);
        window.setTimeout(() => {
          cleanupNodes.forEach((n) => {
            try {
              n.dispose();
            } catch {
              // Ignore
            }
          });
        }, tailDelayMs);
      };
      src.start(t);
      return true;
    } catch {
      this.activeCustomSampleCount = Math.max(0, this.activeCustomSampleCount - 1);
      return false;
    }
  }

  // ---- WAV Live Loop Capture (AudioWorklet lossless stereo PCM + Tone.Recorder fallback) ----
  public async startWavCapture(): Promise<void> {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterOut) return;
    if (this.isCapturingWav) {
      this.abortWavCapture();
    }

    const toneCtx = Tone.getContext();
    const rawCtx = toneCtx.rawContext as AudioContext;
    this.captureSampleRate = rawCtx.sampleRate || 44100;
    this.captureLeft = [];
    this.captureRight = [];
    this.isCapturingWav = true;

    // 1. Primary path: modern AudioWorkletNode (100% compatible with Tone.js v15, zero main-thread glitches)
    const canUseWorklet =
      typeof rawCtx.audioWorklet !== 'undefined' &&
      typeof toneCtx.addAudioWorkletModule === 'function' &&
      typeof toneCtx.createAudioWorkletNode === 'function';

    if (canUseWorklet) {
      try {
        if (!this.captureWorkletLoadedCtx.has(rawCtx)) {
          const processorCode = `
            class KlasynthWavCaptureProcessor extends AudioWorkletProcessor {
              process(inputs) {
                const input = inputs[0];
                if (input && input.length > 0 && input[0] && input[0].length > 0) {
                  const ch0 = input[0];
                  const ch1 = input.length > 1 && input[1] && input[1].length > 0 ? input[1] : ch0;
                  const left = new Float32Array(ch0.length);
                  left.set(ch0);
                  const right = new Float32Array(ch1.length);
                  right.set(ch1);
                  this.port.postMessage([left, right], [left.buffer, right.buffer]);
                }
                return true;
              }
            }
            registerProcessor('klasynth-wav-capture', KlasynthWavCaptureProcessor);
          `;
          const blobUrl = URL.createObjectURL(
            new Blob([processorCode], { type: 'application/javascript' })
          );
          try {
            await toneCtx.addAudioWorkletModule(blobUrl);
            this.captureWorkletLoadedCtx.add(rawCtx);
          } finally {
            URL.revokeObjectURL(blobUrl);
          }
        }

        const workletNode = toneCtx.createAudioWorkletNode('klasynth-wav-capture', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 2,
          channelCountMode: 'explicit',
          channelInterpretation: 'speakers',
        });

        workletNode.port.onmessage = (ev: MessageEvent) => {
          if (!this.isCapturingWav) return;
          const data = ev.data as [Float32Array, Float32Array] | undefined;
          if (data && data[0] && data[1]) {
            this.captureLeft.push(data[0]);
            this.captureRight.push(data[1]);
          }
        };

        const silentGain = rawCtx.createGain();
        silentGain.gain.value = 0;

        // Tap right after masterOut (includes mastering compressor, soft-clipper & reverb, excludes metronome)
        Tone.connect(this.masterOut, workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(rawCtx.destination);

        this.captureWorkletNode = workletNode;
        this.captureMuteGain = silentGain;
        return;
      } catch {
        // Fall through cleanly to Tone.Recorder fallback
        this.disconnectWorkletCapture();
      }
    }

    // 2. Fallback path: Tone.Recorder (MediaRecorder) decoded back to true uncompressed 16-bit PCM WAV
    const recorder = new Tone.Recorder();
    this.masterOut.connect(recorder);
    await recorder.start();
    this.captureRecorder = recorder;
  }

  private disconnectWorkletCapture(): void {
    if (this.captureWorkletNode) {
      try {
        this.captureWorkletNode.port.onmessage = null;
      } catch {
        // Ignore
      }
      if (this.masterOut) {
        try {
          Tone.disconnect(this.masterOut, this.captureWorkletNode);
        } catch {
          // Ignore
        }
      }
      try {
        this.captureWorkletNode.disconnect();
      } catch {
        // Ignore
      }
      this.captureWorkletNode = null;
    }
    if (this.captureMuteGain) {
      try {
        this.captureMuteGain.disconnect();
      } catch {
        // Ignore
      }
      this.captureMuteGain = null;
    }
  }

  public abortWavCapture(): void {
    this.isCapturingWav = false;
    this.disconnectWorkletCapture();
    if (this.captureRecorder) {
      const rec = this.captureRecorder;
      this.captureRecorder = null;
      try {
        if (this.masterOut) this.masterOut.disconnect(rec);
      } catch {
        // Ignore
      }
      try {
        if (rec.state === 'started') {
          void rec.stop().catch(() => {});
        }
        rec.dispose();
      } catch {
        // Ignore
      }
    }
    this.captureLeft = [];
    this.captureRight = [];
  }

  public async stopWavCapture(): Promise<Blob> {
    this.isCapturingWav = false;

    // AudioWorklet path
    if (this.captureWorkletNode) {
      this.disconnectWorkletCapture();
      const wavBlob = encodeStereoPcmToWav(
        this.captureLeft,
        this.captureRight,
        this.captureSampleRate
      );
      this.captureLeft = [];
      this.captureRight = [];
      return wavBlob;
    }

    // Tone.Recorder fallback path -> decode recorded audio into real stereo 16-bit PCM WAV
    if (this.captureRecorder) {
      const rec = this.captureRecorder;
      this.captureRecorder = null;
      let recordedBlob: Blob | null = null;
      try {
        recordedBlob = await rec.stop();
      } finally {
        try {
          if (this.masterOut) this.masterOut.disconnect(rec);
        } catch {
          // Ignore
        }
        try {
          rec.dispose();
        } catch {
          // Ignore
        }
      }
      if (recordedBlob && recordedBlob.size > 0) {
        try {
          const arrayBuf = await recordedBlob.arrayBuffer();
          const audioBuf = await Tone.getContext().decodeAudioData(arrayBuf);
          const left = audioBuf.getChannelData(0);
          const right = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : left;
          return encodeStereoPcmToWav([left], [right], audioBuf.sampleRate);
        } catch {
          return recordedBlob;
        }
      }
    }

    const emptyWav = encodeStereoPcmToWav(
      this.captureLeft,
      this.captureRight,
      this.captureSampleRate
    );
    this.captureLeft = [];
    this.captureRight = [];
    return emptyWav;
  }

  private applyInstrumentOctave(instrument: InstrumentId, note: string): string {
    const cfg = getInstrumentById(instrument);
    if (!cfg.octaveOffset) return note;
    return transposeNote(note, cfg.octaveOffset);
  }

  public triggerNote(
    instrument: InstrumentId,
    note: string,
    duration = '4n',
    time?: number,
    velocity = 0.85,
    applyOffset = false
  ): void {
    if (!this.graphReady) this.initMasterGraph();
    if (Tone.getContext().state !== 'running') {
      void this.ensureStarted();
    }
    this.loadInstrument(instrument);
    const t = this.safeScheduleTime(time);
    this.registerInstrumentActivity(instrument, t);
    const targetNote = applyOffset ? this.applyInstrumentOctave(instrument, note) : note;
    const durSec = this.durationToSeconds(duration);
    const clampedVel = Math.max(0.15, Math.min(0.95, velocity));

    try {
      if (instrument === 'stylophone') {
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const st = this.safeVoiceTime(`stylo-${targetNote}`, t, 0.014);
        this.styloPoly?.triggerAttackRelease(targetNote, duration, st, clampedVel * 0.85);
        return;
      }

      const sampler = this.samplers.get(instrument);
      if (sampler && sampler.loaded) {
        if (!this.prepareSamplerVoice(instrument, sampler, targetNote, t, durSec)) {
          return;
        }
        sampler.triggerAttackRelease(targetNote, duration, t, clampedVel);
        return;
      }

      const cfg = getInstrumentById(instrument);
      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttackRelease(targetNote, duration, t, clampedVel * 0.65);
      } else {
        this.fallbackPluck?.triggerAttackRelease(targetNote, duration, t, clampedVel * 0.7);
      }
    } catch {
      try {
        this.fallbackPluck?.triggerAttackRelease(
          targetNote,
          duration,
          this.safeScheduleTime(),
          clampedVel * 0.68
        );
      } catch {
        // Ignore transient WebAudio scheduling conflict
      }
    }
  }

  public attackLiveNote(
    keyId: string,
    instrument: InstrumentId,
    note: string,
    velocity = 0.88
  ): string {
    if (!this.graphReady) this.initMasterGraph();
    if (Tone.getContext().state !== 'running') {
      void this.ensureStarted();
    }
    this.loadInstrument(instrument);
    // 18ms safety margin eliminates Windows WASAPI / Bluetooth attack clicks & buffer underruns while feeling instant
    const now = Tone.immediate() + 0.018;
    this.registerInstrumentActivity(instrument, now);
    const cfg = getInstrumentById(instrument);
    const targetNote = this.applyInstrumentOctave(instrument, note);
    const clampedVel = Math.max(0.15, Math.min(0.95, velocity));

    this.releaseLiveKey(keyId);

    try {
      if (instrument === 'stylophone') {
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const attackAt = Math.max(now, this.lastStyloMonoAttackTime + 0.008);
        this.lastStyloMonoAttackTime = attackAt;
        this.styloMono?.triggerAttack(targetNote, attackAt, clampedVel * 0.9);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'none',
          attackTime: attackAt,
        });
        return targetNote;
      }

      const sampler = this.samplers.get(instrument);
      if (sampler && sampler.loaded) {
        this.prepareSamplerVoice(instrument, sampler, targetNote, now, 2.4);
        sampler.triggerAttack(targetNote, now, clampedVel);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'none',
          attackTime: now,
        });
        return targetNote;
      }

      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttack(targetNote, now, clampedVel * 0.65);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'sustain',
          attackTime: now,
        });
      } else {
        this.fallbackPluck?.triggerAttack(targetNote, now, clampedVel * 0.7);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'pluck',
          attackTime: now,
        });
      }
    } catch {
      try {
        this.fallbackPluck?.triggerAttackRelease(targetNote, '4n', this.safeScheduleTime(), clampedVel * 0.68);
      } catch {
        // Ignore transient scheduling error
      }
    }
    return targetNote;
  }

  public attackLiveChord(
    keyId: string,
    instrument: InstrumentId,
    notes: string[],
    velocity = 0.82
  ): string[] {
    if (!this.graphReady) this.initMasterGraph();
    if (Tone.getContext().state !== 'running') {
      void this.ensureStarted();
    }
    this.loadInstrument(instrument);
    const now = Tone.immediate() + 0.018;
    this.registerInstrumentActivity(instrument, now);
    const cfg = getInstrumentById(instrument);
    const targetNotes = notes.map((n) => this.applyInstrumentOctave(instrument, n));

    this.releaseLiveKey(keyId);

    try {
      if (instrument === 'stylophone') {
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const scaledVel = this.scaleChordVelocity(velocity, targetNotes.length, 0) * 0.85;
        this.styloPoly?.triggerAttack(targetNotes, now, scaledVel);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'none',
          attackTime: now,
        });
        return targetNotes;
      }

      const sampler = this.samplers.get(instrument);
      const strum = Math.min(0.015, Math.max(0.004, cfg.strumDelay ?? 0.006));
      if (sampler && sampler.loaded) {
        targetNotes.forEach((n, i) => {
          const noteAt = now + i * strum;
          const noteVel = this.scaleChordVelocity(velocity, targetNotes.length, i);
          if (this.prepareSamplerVoice(instrument, sampler, n, noteAt, 2.4)) {
            sampler.triggerAttack(n, noteAt, noteVel);
          }
        });
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'none',
          attackTime: now + targetNotes.length * strum,
        });
        return targetNotes;
      }

      const fallbackVel = this.scaleChordVelocity(velocity, targetNotes.length, 0);
      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttack(targetNotes, now, fallbackVel * 0.72);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'sustain',
          attackTime: now,
        });
      } else {
        this.fallbackPluck?.triggerAttack(targetNotes, now, fallbackVel * 0.76);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'pluck',
          attackTime: now,
        });
      }
    } catch {
      try {
        this.fallbackPluck?.triggerAttackRelease(
          targetNotes,
          '2n',
          this.safeScheduleTime(),
          this.scaleChordVelocity(velocity, targetNotes.length, 0) * 0.75
        );
      } catch {
        // Ignore transient scheduling error
      }
    }
    return targetNotes;
  }

  public releaseLiveKey(keyId: string): void {
    const held = this.heldNotes.get(keyId);
    if (!held) return;
    this.heldNotes.delete(keyId);

    // Guarantee releaseAt is strictly after attackTime so ultra-short taps are NEVER dropped by WebAudio
    const releaseAt = Math.max(Tone.immediate(), held.attackTime + 0.008);

    try {
      if (held.instrument === 'stylophone') {
        if (held.notes.length === 1) {
          const remainingMono = Array.from(this.heldNotes.values()).filter(
            (h) => h.instrument === 'stylophone' && h.notes.length === 1
          );
          if (remainingMono.length === 0) {
            const monoRelease = Math.max(releaseAt, this.lastStyloMonoAttackTime + 0.008);
            this.styloMono?.triggerRelease(monoRelease);
          } else {
            const prevNote = remainingMono[remainingMono.length - 1].notes[0];
            this.styloMono?.setNote(prevNote, releaseAt);
          }
        }
        if (held.notes.length > 1) {
          this.styloPoly?.triggerRelease(held.notes, releaseAt);
        }
        return;
      }

      if (held.fallback === 'sustain') {
        this.fallbackSustain?.triggerRelease(held.notes, releaseAt);
        return;
      }
      if (held.fallback === 'pluck') {
        this.fallbackPluck?.triggerRelease(held.notes, releaseAt);
        return;
      }

      const sampler = this.samplers.get(held.instrument);
      if (sampler && sampler.loaded) {
        sampler.triggerRelease(held.notes, releaseAt);
      }
      this.fallbackSustain?.triggerRelease(held.notes, releaseAt);
      this.fallbackPluck?.triggerRelease(held.notes, releaseAt);
    } catch {
      // Ignore release scheduling error
    }
  }

  public releaseAllLive(): void {
    for (const keyId of Array.from(this.heldNotes.keys())) {
      this.releaseLiveKey(keyId);
    }
    try {
      const now = Math.max(Tone.immediate(), this.lastStyloMonoAttackTime + 0.008);
      this.styloMono?.triggerRelease(now);
      this.styloPoly?.releaseAll(now);
    } catch {
      // Ignore
    }
  }

  /** Cleanly releases all active live AND sequenced voices (called on Transport stop / audio recovery) */
  public stopAllSounds(): void {
    this.releaseAllLive();
    try {
      const now = Tone.immediate() + 0.008;
      this.samplers.forEach((sampler) => {
        try {
          if (sampler.loaded) sampler.releaseAll(now);
        } catch {
          // Ignore
        }
      });
      this.fallbackPluck?.releaseAll(now);
      this.fallbackSustain?.releaseAll(now);
      this.activeSamplerVoices.clear();
      this.activeInstrumentLastSeen.clear();
      if (this.autoHeadroomGain) {
        const ctxNow = (Tone.getContext().rawContext as AudioContext).currentTime;
        this.autoHeadroomGain.gain.setTargetAtTime(1.0, ctxNow, 0.08);
        this.lastHeadroomFactor = 1.0;
      }
    } catch {
      // Ignore
    }
  }

  public triggerChord(
    instrument: InstrumentId,
    notes: string[],
    duration = '2n',
    time?: number,
    velocity = 0.8,
    applyOffset = false
  ): void {
    if (!this.graphReady) this.initMasterGraph();
    this.loadInstrument(instrument);
    const baseTime = this.safeScheduleTime(time);
    this.registerInstrumentActivity(instrument, baseTime);
    const cfg = getInstrumentById(instrument);
    const targetNotes = applyOffset
      ? notes.map((n) => this.applyInstrumentOctave(instrument, n))
      : notes;

    if (instrument === 'stylophone') {
      const scaledVel = this.scaleChordVelocity(velocity, targetNotes.length, 0) * 0.82;
      this.styloPoly?.triggerAttackRelease(targetNotes, duration, baseTime, scaledVel);
      return;
    }

    // Subtle 4ms minimum micro-strum spreads attack transients across samples so chords NEVER spike/clip
    const strumDelay = Math.max(0.004, cfg.strumDelay ?? 0.005);

    targetNotes.forEach((n, idx) => {
      const noteTime = baseTime + idx * strumDelay;
      const vel = this.scaleChordVelocity(velocity, targetNotes.length, idx);
      this.triggerNote(instrument, n, duration, noteTime, vel, false);
    });
  }

  public triggerDrum(pad: DrumPadId, time?: number): void {
    if (!this.graphReady) this.initMasterGraph();
    this.loadInstrument('drums');
    const activityAt = this.safeScheduleTime(time);
    this.registerInstrumentActivity('drums', activityAt);

    if (this.sampleStatus.drums === 'ready' && this.drumPlayers?.loaded && this.drumPlayers.has(pad)) {
      try {
        const t = this.safeVoiceTime(`drum-sample-${pad}`, time, 0.016);
        this.drumPlayers.player(pad).start(t);
        return;
      } catch {
        // Fallback below if scheduling overlap occurs
      }
    }

    try {
      switch (pad) {
        case 'kick':
          this.fbKick?.triggerAttackRelease('C1', '8n', this.safeVoiceTime('fbKick', time, 0.018));
          break;
        case 'snare':
          this.fbSnare?.triggerAttackRelease('16n', this.safeVoiceTime('fbSnare', time, 0.018));
          break;
        case 'hihat':
          this.fbHat?.triggerAttackRelease('C6', '32n', this.safeVoiceTime('fbHat', time, 0.014));
          break;
        case 'openhat':
          this.fbHat?.triggerAttackRelease('C6', '8n', this.safeVoiceTime('fbHat', time, 0.014));
          break;
        case 'clap':
          this.fbClap?.triggerAttackRelease('16n', this.safeVoiceTime('fbClap', time, 0.018));
          break;
        case 'tomLow':
          this.fbTom?.triggerAttackRelease('G2', '8n', this.safeVoiceTime('fbTom', time, 0.018));
          break;
        case 'tomMid':
          this.fbTom?.triggerAttackRelease('C3', '8n', this.safeVoiceTime('fbTom', time, 0.018));
          break;
        case 'perc':
          this.fbTom?.triggerAttackRelease('G3', '16n', this.safeVoiceTime('fbTom', time, 0.018));
          break;
      }
    } catch {
      // Ignore transient WebAudio scheduling conflict
    }
  }

  public triggerTechno(pad: TechnoPadId, time?: number): void {
    if (!this.graphReady) this.initMasterGraph();
    const activityAt = this.safeScheduleTime(time);
    this.registerInstrumentActivity('techno_kick', activityAt);

    try {
      switch (pad) {
        case 'kick909': {
          const tKick = this.safeVoiceTime('techKick909', time, 0.018);
          this.techKick909?.triggerAttackRelease('C1', '8n', tKick, 0.88);
          const tClick = this.safeVoiceTime('techKickClick', tKick, 0.014);
          this.techKickClick?.triggerAttackRelease('32n', tClick, 0.44);
          break;
        }
        case 'hardkick': {
          const tHard = this.safeVoiceTime('techHardKick', time, 0.018);
          this.techHardKick?.triggerAttackRelease('A#0', '8n', tHard, 0.88);
          const tClick = this.safeVoiceTime('techKickClick', tHard, 0.014);
          this.techKickClick?.triggerAttackRelease('32n', tClick, 0.56);
          break;
        }
        case 'subbass':
          this.techSubBass?.triggerAttackRelease('G0', '4n', this.safeVoiceTime('techSubBass', time, 0.02), 0.86);
          break;
        case 'rumble':
          this.techRumble?.triggerAttackRelease('8n', this.safeVoiceTime('techRumble', time, 0.02), 0.76);
          break;
        case 'clap909':
          this.techClap909?.triggerAttackRelease('16n', this.safeVoiceTime('techClap909', time, 0.016), 0.82);
          break;
        case 'hatoff':
          this.techHatOff?.triggerAttackRelease('C6', '8n', this.safeVoiceTime('techHatOff', time, 0.014), 0.65);
          break;
        case 'ride909':
          this.techRide909?.triggerAttackRelease('G5', '8n', this.safeVoiceTime('techRide909', time, 0.014), 0.58);
          break;
        case 'acidzap':
          this.techAcidZap?.triggerAttackRelease('E2', '16n', this.safeVoiceTime('techAcidZap', time, 0.016), 0.8);
          break;
      }
    } catch {
      // Ignore transient WebAudio scheduling conflict
    }
  }

  public triggerMetronome(isDownbeat: boolean, time?: number): void {
    if (!this.metroSynth || this.isCapturingWav) return;
    try {
      const t = this.safeVoiceTime('metroSynth', time, 0.014);
      this.metroSynth.triggerAttackRelease(isDownbeat ? 'G5' : 'C5', '32n', t, isDownbeat ? 0.5 : 0.24);
    } catch {
      // Ignore transient metronome scheduling conflict
    }
  }

  public setBpm(bpm: number): void {
    this.currentBpm = bpm;
    // Never touch Tone.getTransport() before configureContextOnce() has initialized the playback context!
    if (this.contextConfigured) {
      try {
        Tone.getTransport().bpm.rampTo(bpm, 0.05);
      } catch {
        // Ignore if transport not yet ready
      }
    }
    const echoSec = this.computeEchoDelaySec(bpm);
    this.trackChannels.forEach((channel) => {
      if (channel.echo) {
        channel.echo.delayTime.rampTo(echoSec, 0.08);
      }
    });
  }

  public setReverb(percent: number): void {
    if (!this.reverbSendGain) return;
    if (this.reverbBypassTimer !== null) {
      window.clearTimeout(this.reverbBypassTimer);
      this.reverbBypassTimer = null;
    }
    const clamped = Math.max(0, Math.min(100, percent));
    if (clamped <= 0) {
      this.reverbSendGain.gain.rampTo(0, 0.06);
      // Disconnect ConvolverNode after fade-out so 0% reverb consumes 0% audio-thread CPU
      this.reverbBypassTimer = window.setTimeout(() => {
        this.reverbBypassTimer = null;
        this.disconnectReverbPath();
      }, 120);
      return;
    }
    this.connectReverbPath();
    const send = Math.max(0, Math.min(0.42, (clamped / 100) * 0.42));
    this.reverbSendGain.gain.rampTo(send, 0.08);
  }

  public setFilter(percent: number): void {
    if (!this.masterFilter) return;
    const norm = Math.max(0, Math.min(1, percent / 100));
    const freq = 320 * Math.pow(18000 / 320, norm);
    this.masterFilter.frequency.rampTo(freq, 0.06);
  }

  public setStutter(active: boolean): void {
    this.stutterActive = active;
    if (!this.stutterGate || !this.stutterLfo) return;
    if (active) {
      try {
        this.stutterLfo.frequency.value = Math.max(2, this.currentBpm / 15);
        this.stutterLfo.connect(this.stutterGate.gain);
        if (this.stutterLfo.state !== 'started') {
          this.stutterLfo.start();
        }
      } catch {
        this.stutterActive = false;
        this.stutterGate.gain.value = 1;
      }
    } else {
      try {
        this.stutterLfo.stop();
        this.stutterLfo.disconnect();
      } catch {
        // Ignore if not running
      }
      try {
        const t = Tone.immediate();
        this.stutterGate.gain.cancelScheduledValues(t);
        this.stutterGate.gain.setValueAtTime(1, t);
        this.stutterGate.gain.value = 1;
      } catch {
        // Ignore
      }
    }
  }

  public setFilterRise(active: boolean): void {
    if (!this.riseFilter) return;
    if (active) {
      this.riseFilter.Q.rampTo(4.2, 0.08);
      this.riseFilter.frequency.rampTo(1850, 0.45);
    } else {
      this.riseFilter.Q.rampTo(1.2, 0.06);
      this.riseFilter.frequency.rampTo(24, 0.12);
    }
  }

  public setStyloGlide(enabled: boolean): void {
    if (!this.styloMono) return;
    this.styloMono.portamento = enabled ? 0.095 : 0.005;
  }

  public setStyloVibrato(enabled: boolean): void {
    this.styloVibratoWanted = enabled;
    if (!this.styloVibrato) return;
    this.styloVibrato.wet.rampTo(enabled ? 1 : 0, 0.05);
  }

  public getWaveformValues(): Float32Array | null {
    if (!this.waveform) return null;
    return this.waveform.getValue();
  }

  public getSpectralBands(): { bass: number; mid: number; high: number; energy: number } {
    if (!this.freqAnalyser || !this.freqBuffer) {
      return { bass: 0, mid: 0, high: 0, energy: 0 };
    }
    this.freqAnalyser.getByteFrequencyData(this.freqBuffer);
    const buf = this.freqBuffer;
    const len = buf.length; // 128 bins (~172Hz/bin at 44.1kHz)
    let bassSum = 0;
    let midSum = 0;
    let highSum = 0;

    // Bins 0..3 (~0–680 Hz): lows / warmth / kick & bass
    const bassEnd = Math.min(len, 4);
    for (let i = 0; i < bassEnd; i++) bassSum += buf[i];
    const bass = Math.min(1, bassSum / (Math.max(1, bassEnd) * 210));

    // Bins 4..18 (~680–3100 Hz): melody, chords, vocals
    const midEnd = Math.min(len, 19);
    for (let i = bassEnd; i < midEnd; i++) midSum += buf[i];
    const mid = Math.min(1, midSum / (Math.max(1, midEnd - bassEnd) * 185));

    // Bins 19..64 (~3100–11000 Hz): sparkles, hi-hats, air, shimmer
    const highEnd = Math.min(len, 65);
    for (let i = midEnd; i < highEnd; i++) highSum += buf[i];
    const high = Math.min(1, highSum / (Math.max(1, highEnd - midEnd) * 145));

    const energy = Math.min(1, bass * 0.42 + mid * 0.38 + high * 0.2);
    return { bass, mid, high, energy };
  }

  public getStatus(): SampleStatusMap {
    return { ...this.sampleStatus };
  }
}

export const audioEngine = new KlaSynthAudioEngine();
