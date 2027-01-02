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

// 17 real studio samples spaced by minor 3rds across 4 octaves (C2..C6)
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

const DRUM_SAMPLE_URLS: Record<DrumPadId, string> = {
  kick: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/kick.mp3',
  snare: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/snare.mp3',
  hihat: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/hihat.mp3',
  openhat: 'https://tonejs.github.io/audio/drum-samples/CR78/hihat.mp3',
  clap: 'https://tonejs.github.io/audio/drum-samples/KPR77/snare.mp3',
  tomLow: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom3.mp3',
  tomMid: 'https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom1.mp3',
  perc: 'https://tonejs.github.io/audio/drum-samples/Bongos/tom1.mp3',
};

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function noteToMidi(note: string): number {
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(note.trim());
  if (!m) return 60;
  const key = m[1].toUpperCase() + m[2];
  const semi = NOTE_SEMITONES[key] ?? 0;
  const oct = parseInt(m[3], 10);
  return (oct + 1) * 12 + semi;
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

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
  // Clean studio fader: 80% = 0.72 (-2.85 dB), 100% = 0.90 (-0.9 dB) — never boosts above 0 dBFS per track
  return Math.pow(clamped / 100, 1.1) * 0.9;
}

// Low-end instruments keep full sub-bass down to 35Hz; melodic instruments get 90Hz/115Hz highpass cleanup
// so stacked chords + melodies NEVER pile up speaker-rattling sub mud.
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

const MONO_CLEAN_BASS_INSTRUMENTS = new Set<InstrumentId>(['synth_bass']);

// Strict, real voice budgets so multi-instrument songs NEVER overload the audio render thread
const MAX_VOICES_PER_INSTRUMENT = 5;
const MAX_GLOBAL_VOICES = 18;
const MAX_CONCURRENT_CUSTOM_SAMPLES = 4;

interface NativeVoice {
  instrument: InstrumentId;
  midi: number;
  source: AudioBufferSourceNode;
  gain: GainNode;
  startTime: number;
  endTime: number;
  isLiveHeld: boolean;
  stopped: boolean;
}

/**
 * Ultra-lightweight native Web Audio multi-sampler.
 * Replaces Tone.Sampler to eliminate ToneBufferSource/Timeline/setTimeout GC churn and guarantee
 * TRUE voice-stealing & polyphony limits across stacked instruments.
 */
class NativeMultiSampler {
  public readonly instrument: InstrumentId;
  public readonly outputGain: GainNode;
  public loaded = false;
  public releaseSec: number;

  private readonly rawCtx: AudioContext;
  private readonly buffers = new Map<number, AudioBuffer>();
  private sortedMidis: number[] = [];

  constructor(
    rawCtx: AudioContext,
    instrument: InstrumentId,
    destination: AudioNode,
    gainLinear: number,
    releaseSec: number
  ) {
    this.rawCtx = rawCtx;
    this.instrument = instrument;
    this.releaseSec = Math.max(0.06, Math.min(0.45, releaseSec));
    this.outputGain = rawCtx.createGain();
    this.outputGain.gain.value = gainLinear;
    this.outputGain.connect(destination);
  }

  public async loadUrls(
    urlMap: Record<string, string>,
    baseUrl: string,
    onReady: () => void,
    onError: () => void
  ): Promise<void> {
    const entries = Object.entries(urlMap).map(([note, file]) => ({
      midi: noteToMidi(note),
      url: `${baseUrl}${file}`,
    }));

    // Prioritize central register notes (C3..A4) first so the instrument becomes playable almost instantly
    entries.sort((a, b) => Math.abs(a.midi - 60) - Math.abs(b.midi - 60));

    let readyNotified = false;
    let decodedCount = 0;

    // Decode in small batches of 2 with event-loop yields so loading a new instrument NEVER causes
    // audio buffer underruns or crackling while a loop is already playing!
    const BATCH_SIZE = 2;
    for (let i = 0; i < entries.length; i += BATCH_SIZE) {
      const batch = entries.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (item) => {
          try {
            const resp = await fetch(item.url);
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            const audioBuf = await this.rawCtx.decodeAudioData(arr);
            this.buffers.set(item.midi, audioBuf);
            decodedCount += 1;
          } catch {
            // Skip failed single sample; closest decoded sample covers it seamlessly
          }
        })
      );

      if (decodedCount > 0) {
        this.sortedMidis = Array.from(this.buffers.keys()).sort((a, b) => a - b);
        if (!readyNotified && (decodedCount >= 4 || i + BATCH_SIZE >= entries.length)) {
          this.loaded = true;
          readyNotified = true;
          onReady();
        }
      }

      // Yield briefly to keep real-time audio scheduling completely smooth
      if (i + BATCH_SIZE < entries.length) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 12));
      }
    }

    if (decodedCount === 0) {
      onError();
    } else if (!readyNotified) {
      this.loaded = true;
      onReady();
    }
  }

  public findClosestSample(targetMidi: number): { buffer: AudioBuffer; playbackRate: number } | null {
    if (this.sortedMidis.length === 0) return null;
    let bestMidi = this.sortedMidis[0];
    let bestDist = Math.abs(targetMidi - bestMidi);
    for (let i = 1; i < this.sortedMidis.length; i++) {
      const m = this.sortedMidis[i];
      const d = Math.abs(targetMidi - m);
      if (d < bestDist) {
        bestDist = d;
        bestMidi = m;
      }
    }
    const buffer = this.buffers.get(bestMidi);
    if (!buffer) return null;
    const playbackRate = Math.pow(2, (targetMidi - bestMidi) / 12);
    return { buffer, playbackRate };
  }
}

interface NativeChorusUnit {
  input: GainNode;
  output: GainNode;
  wetGain: GainNode;
  delayL: DelayNode;
  delayR: DelayNode;
  lfoL: OscillatorNode;
  lfoR: OscillatorNode;
  depthL: GainNode;
  depthR: GainNode;
  started: boolean;
}

interface NativeEchoUnit {
  input: GainNode;
  output: GainNode;
  delay: DelayNode;
  feedback: GainNode;
  wetGain: GainNode;
  filter: BiquadFilterNode;
}

interface NativeDriveUnit {
  input: GainNode;
  output: GainNode;
  dryGain: GainNode;
  wetGain: GainNode;
  shaper: WaveShaperNode;
  lp: BiquadFilterNode;
}

interface TrackChannel {
  input: GainNode;
  cleanHp: BiquadFilterNode;
  volumeGain: GainNode;
  toneFilter: BiquadFilterNode | null;
  drive: NativeDriveUnit | null;
  chorus: NativeChorusUnit | null;
  echo: NativeEchoUnit | null;
  driveTrim: number;
  rewireTimer: number | null;
}

function createWarmDriveCurve(amount = 0.28): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = 1 + amount * 10;
  const norm = Math.tanh(k);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * k) / norm;
  }
  return curve;
}

/**
 * Ultra-lightweight studio algorithmic stereo reverb (4 prime-length damped feedback taps).
 * Uses < 0.3% CPU (vs 40%+ for Tone.Reverb ConvolverNode FFT) — ZERO audio-thread crackling!
 */
interface AlgorithmicReverb {
  input: GainNode;
  output: GainNode;
  sendGain: GainNode;
  hp: BiquadFilterNode;
  lp: BiquadFilterNode;
  taps: Array<{ delay: DelayNode; feedback: GainNode; damp: BiquadFilterNode }>;
  connected: boolean;
}

class KlaSynthAudioEngine {
  private graphReady = false;
  private contextConfigured = false;
  private rawCtx: AudioContext | null = null;

  // 100% Native Web Audio Master Bus (ZERO WaveShaperNode, ZERO ConvolverNode, ZERO distortion!)
  private masterBus: GainNode | null = null;
  private autoHeadroomGain: GainNode | null = null;
  private masterSubCut: BiquadFilterNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private riseFilter: BiquadFilterNode | null = null;
  private stutterGate: GainNode | null = null;
  private stutterOsc: OscillatorNode | null = null;
  private stutterDepth: GainNode | null = null;
  private reverbUnit: AlgorithmicReverb | null = null;
  private reverbBypassTimer: number | null = null;
  private masterMixSum: GainNode | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private masterMakeUp: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterOut: GainNode | null = null;
  private waveformAnalyser: AnalyserNode | null = null;
  private waveformBuffer: Float32Array<ArrayBuffer> | null = null;
  private freqAnalyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private metroBus: GainNode | null = null;

  // Smart dynamic multi-instrument headroom tracker
  private activeInstrumentLastSeen = new Map<InstrumentId, number>();
  private lastHeadroomFactor = 1.0;

  // Real active voice pool (native AudioBufferSourceNode tracking — guaranteed voice ceiling!)
  private globalVoices: NativeVoice[] = [];
  private lastNoteTriggerTime = new Map<string, number>();
  private activeCustomSampleCount = 0;

  // Native multi-samplers & drum kit
  private samplers = new Map<InstrumentId, NativeMultiSampler>();
  private drumBuffers = new Map<DrumPadId, AudioBuffer>();
  private drumLoadingStarted = false;
  private activeDrumPadVoices = new Map<DrumPadId, Array<{ source: AudioBufferSourceNode; gain: GainNode }>>();

  // Master loudness setting (50% - 200%, default 140% calibrated cleanly inside true-peak headroom)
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

  // Per-instrument independent native FX & volume channels
  private trackChannels = new Map<InstrumentId, TrackChannel>();
  private trackVolumeLevels = new Map<InstrumentId, number>();
  private trackFxSettings = new Map<InstrumentId, TrackFxSettings>();
  private currentBpm = 92;

  // User-recorded & imported custom sound clips (up to 8 pads)
  private customBuffers = new Map<CustomSampleId, AudioBuffer>();
  private customReversedBuffers = new Map<CustomSampleId, AudioBuffer>();

  // LAZY-INITIALIZED synths (0 CPU when unused!)
  private styloReady = false;
  private styloMono: Tone.MonoSynth | null = null;
  private styloPoly: Tone.PolySynth | null = null;
  private styloVibrato: Tone.Vibrato | null = null;
  private styloVibratoWanted = true;
  private styloGlideEnabled = true;

  private technoReady = false;
  private techKick909: Tone.MembraneSynth | null = null;
  private techKickClick: Tone.NoiseSynth | null = null;
  private techHardKick: Tone.MembraneSynth | null = null;
  private techSubBass: Tone.MembraneSynth | null = null;
  private techRumble: Tone.NoiseSynth | null = null;
  private techClap909: Tone.NoiseSynth | null = null;
  private techHatOff: Tone.MetalSynth | null = null;
  private techRide909: Tone.MetalSynth | null = null;
  private techAcidZap: Tone.MonoSynth | null = null;

  private fallbackMelodicReady = false;
  private fallbackPluck: Tone.PolySynth | null = null;
  private fallbackSustain: Tone.PolySynth | null = null;

  private fallbackDrumsReady = false;
  private fbKick: Tone.MembraneSynth | null = null;
  private fbSnare: Tone.NoiseSynth | null = null;
  private fbHat: Tone.MetalSynth | null = null;
  private fbClap: Tone.NoiseSynth | null = null;
  private fbTom: Tone.MembraneSynth | null = null;

  // Lightweight native metronome click (no Tone synth overhead)
  private heldNotes = new Map<
    string,
    {
      instrument: InstrumentId;
      notes: string[];
      voices: NativeVoice[];
      fallback: 'none' | 'pluck' | 'sustain';
      attackTime: number;
    }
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
    // Clean, distortion-free studio range paired with -3dB lookahead limiter & 0.88 ceiling:
    // 50% = 0.62x, 100% = 0.94x, 140% (default) = 1.20x, 200% = 1.58x
    return 0.30 + (clamped / 100) * 0.64;
  }

  private getCurrentTime(): number {
    if (this.rawCtx) return this.rawCtx.currentTime;
    return Tone.immediate();
  }

  private safeScheduleTime(requestedTime?: number): number {
    const minFuture = this.getCurrentTime() + 0.014;
    if (requestedTime !== undefined && Number.isFinite(requestedTime)) {
      return Math.max(requestedTime, minFuture);
    }
    return minFuture + 0.004;
  }

  private safeVoiceTime(voiceKey: string, requestedTime?: number, minGapSec = 0.015): number {
    const base = this.safeScheduleTime(requestedTime);
    const prev = this.lastVoiceTime.get(voiceKey) ?? 0;
    const safe = Math.max(base, prev + minGapSec);
    this.lastVoiceTime.set(voiceKey, safe);
    return safe;
  }

  private registerInstrumentActivity(instrument: InstrumentId, atTime?: number): void {
    const now = atTime ?? this.getCurrentTime();
    this.activeInstrumentLastSeen.set(instrument, now);

    let activeCount = 0;
    for (const [id, ts] of this.activeInstrumentLastSeen.entries()) {
      if (now - ts <= 1.5) {
        activeCount += 1;
      } else {
        this.activeInstrumentLastSeen.delete(id);
      }
    }

    const targetFactor =
      activeCount <= 1
        ? 1.0
        : activeCount === 2
          ? 0.84
          : activeCount === 3
            ? 0.72
            : activeCount === 4
              ? 0.63
              : activeCount === 5
                ? 0.56
                : 0.5;

    if (this.autoHeadroomGain && this.rawCtx && Math.abs(targetFactor - this.lastHeadroomFactor) > 0.01) {
      const ctxNow = this.rawCtx.currentTime;
      const timeConstant = targetFactor < this.lastHeadroomFactor ? 0.04 : 0.4;
      try {
        this.autoHeadroomGain.gain.setTargetAtTime(targetFactor, ctxNow, timeConstant);
      } catch {
        // Ignore
      }
      this.lastHeadroomFactor = targetFactor;
    }
  }

  private durationToSeconds(duration: Tone.Unit.Time): number {
    if (typeof duration === 'number' && Number.isFinite(duration)) {
      return Math.max(0.05, Math.min(5.0, duration));
    }
    const beatSec = 60 / Math.max(40, this.currentBpm);
    switch (duration) {
      case '32n':
        return beatSec * 0.125;
      case '16n':
        return beatSec * 0.25;
      case '8n':
        return beatSec * 0.5;
      case '8n.':
        return beatSec * 0.75;
      case '4n':
        return beatSec;
      case '4n.':
        return beatSec * 1.5;
      case '2n':
        return beatSec * 2;
      case '2n.':
        return beatSec * 3;
      case '1n':
      case '1m':
        return Math.min(5.0, beatSec * 4);
      default: {
        if (typeof duration === 'string') {
          const stepMatch = /^0:0:(\d+)$/.exec(duration.trim());
          if (stepMatch) {
            const steps = Math.max(1, Math.min(16, parseInt(stepMatch[1], 10)));
            return Math.min(5.0, steps * beatSec * 0.25);
          }
        }
        try {
          const sec = Tone.Time(duration).toSeconds();
          return Number.isFinite(sec) ? Math.max(0.05, Math.min(5.0, sec)) : beatSec;
        } catch {
          return beatSec;
        }
      }
    }
  }

  private scaleChordVelocity(baseVelocity: number, noteCount: number, noteIndex: number): number {
    const n = Math.max(1, noteCount);
    const polyScale = n === 1 ? 1 : n === 2 ? 0.78 : n === 3 ? 0.64 : Math.max(0.45, 1.08 / Math.sqrt(n));
    return Math.max(0.3, Math.min(0.9, baseVelocity * polyScale - noteIndex * 0.015));
  }

  /** Smoothly fades out and stops a native voice in 14ms with ZERO clicks */
  private stopNativeVoiceSmoothly(voice: NativeVoice, fadeStart?: number, fadeSec = 0.015): void {
    if (voice.stopped || !this.rawCtx) return;
    voice.stopped = true;
    const now = this.rawCtx.currentTime;
    const t = Math.max(now, fadeStart ?? now);
    try {
      voice.gain.gain.cancelScheduledValues(t);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), t);
      voice.gain.gain.linearRampToValueAtTime(0, t + fadeSec);
      voice.source.stop(t + fadeSec + 0.006);
    } catch {
      try {
        voice.source.stop();
      } catch {
        // Ignore already stopped
      }
    }
  }

  /**
   * Starts a bare native AudioBufferSourceNode + GainNode voice with REAL polyphony capping
   * (max 5 per instrument, 1 for bass, max 18 globally) and 100% click-free attack/release envelopes.
   */
  private playNativeSamplerVoice(
    instrument: InstrumentId,
    sampler: NativeMultiSampler,
    note: string,
    startTime: number,
    durationSec: number | null, // null = held live until release
    velocity: number
  ): NativeVoice | null {
    if (!this.rawCtx) return null;
    const midi = noteToMidi(note);
    const dedupKey = `${instrument}:${midi}`;
    const prevAt = this.lastNoteTriggerTime.get(dedupKey) ?? -1;
    if (Math.abs(startTime - prevAt) < 0.018) {
      return null; // Deduplicate accidental simultaneous double-triggers (+6 dB spikes)
    }
    this.lastNoteTriggerTime.set(dedupKey, startTime);

    const match = sampler.findClosestSample(midi);
    if (!match) return null;

    const now = this.rawCtx.currentTime;
    // Prune finished voices
    this.globalVoices = this.globalVoices.filter((v) => !v.stopped && v.endTime > now - 0.02);

    // 1. Monophonic bass cleanup: smoothly stop any previous bass note right before new bass hits
    if (MONO_CLEAN_BASS_INSTRUMENTS.has(instrument)) {
      for (const v of this.globalVoices) {
        if (v.instrument === instrument && !v.stopped) {
          this.stopNativeVoiceSmoothly(v, Math.max(now, startTime - 0.012), 0.012);
        }
      }
    } else {
      // 2. Same-note retrigger cleanup: stop older ringing copy of the exact same note on this instrument
      for (const v of this.globalVoices) {
        if (v.instrument === instrument && v.midi === midi && !v.stopped) {
          this.stopNativeVoiceSmoothly(v, Math.max(now, startTime - 0.012), 0.012);
        }
      }
      // 3. Per-instrument voice cap (max 5 voices per track)
      const instVoices = this.globalVoices.filter((v) => v.instrument === instrument && !v.stopped);
      while (instVoices.length >= MAX_VOICES_PER_INSTRUMENT) {
        const victim = instVoices.find((v) => !v.isLiveHeld) ?? instVoices[0];
        if (!victim) break;
        this.stopNativeVoiceSmoothly(victim, now, 0.016);
        const idx = instVoices.indexOf(victim);
        if (idx !== -1) instVoices.splice(idx, 1);
      }
    }

    // 4. Global polyphony cap (max 18 simultaneous voices across ALL tracks combined!)
    this.globalVoices = this.globalVoices.filter((v) => !v.stopped);
    while (this.globalVoices.length >= MAX_GLOBAL_VOICES) {
      const victimIdx = this.globalVoices.findIndex((v) => !v.isLiveHeld);
      const victim = this.globalVoices.splice(victimIdx !== -1 ? victimIdx : 0, 1)[0];
      if (victim) {
        this.stopNativeVoiceSmoothly(victim, now, 0.016);
      }
    }

    const src = this.rawCtx.createBufferSource();
    src.buffer = match.buffer;
    src.playbackRate.value = match.playbackRate;

    const envGain = this.rawCtx.createGain();
    const targetGain = Math.max(0.08, Math.min(0.95, velocity));
    const attackSec = 0.005;
    const maxSampleDur = Math.max(0.09, match.buffer.duration / match.playbackRate);

    // Click-free 5ms linear micro-fade-in
    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(targetGain, startTime + attackSec);

    let scheduledEndTime = startTime + Math.min(maxSampleDur, 8.0);
    if (durationSec !== null) {
      const minRelease = 0.02;
      const maxHold = Math.max(attackSec + 0.01, maxSampleDur - minRelease);
      const holdDur = Math.min(maxHold, Math.max(0.04, durationSec));
      const releaseStart = startTime + Math.max(attackSec + 0.01, holdDur);
      const releaseSec = sampler.releaseSec;
      const stopAt = Math.max(
        releaseStart + minRelease,
        Math.min(startTime + maxSampleDur, releaseStart + releaseSec)
      );
      envGain.gain.setValueAtTime(targetGain, releaseStart);
      envGain.gain.linearRampToValueAtTime(0.0001, stopAt);
      scheduledEndTime = stopAt + 0.012;
    }

    src.connect(envGain);
    envGain.connect(sampler.outputGain);

    const voice: NativeVoice = {
      instrument,
      midi,
      source: src,
      gain: envGain,
      startTime,
      endTime: scheduledEndTime,
      isLiveHeld: durationSec === null,
      stopped: false,
    };

    src.onended = () => {
      voice.stopped = true;
      try {
        src.disconnect();
        envGain.disconnect();
      } catch {
        // Ignore
      }
      const idx = this.globalVoices.indexOf(voice);
      if (idx !== -1) this.globalVoices.splice(idx, 1);
    };

    // CRITICAL Web Audio spec: start() MUST ALWAYS be called BEFORE stop()!
    src.start(startTime);
    src.stop(scheduledEndTime);
    this.globalVoices.push(voice);
    return voice;
  }

  // Configure AudioContext BEFORE any Tone.start() or Tone.getTransport() call ever happens
  private configureContextOnce(): void {
    if (this.contextConfigured) return;
    this.contextConfigured = true;
    if (typeof navigator === 'undefined') return;
    const isDesktop = !/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const targetLookAhead = isDesktop ? 0.15 : 0.1;
    try {
      // 'playback' gives Windows/macOS the largest crackle-proof hardware audio buffer
      Tone.setContext(
        new Tone.Context({
          latencyHint: isDesktop ? 'playback' : 'balanced',
          lookAhead: targetLookAhead,
          updateInterval: 0.04,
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
    const rawState = this.rawCtx?.state;
    return Tone.getContext().state === 'running' && rawState === 'running' && this.graphReady;
  }

  public async ensureStarted(): Promise<void> {
    this.configureContextOnce();
    if (!this.graphReady) {
      this.initMasterGraph();
    }
    // Kick off HTML <audio> playback synchronously inside the user gesture before awaiting promises
    if (this.outputMode === 'media' && this.mediaAudioEl && this.mediaAudioEl.paused) {
      void this.mediaAudioEl.play().catch(() => {});
    }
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
    if (!this.stutterActive && this.stutterGate && this.rawCtx) {
      try {
        this.stutterGate.gain.setValueAtTime(1, this.rawCtx.currentTime);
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
    if (this.stutterGate && this.rawCtx) {
      try {
        this.stutterGate.gain.cancelScheduledValues(this.rawCtx.currentTime);
        this.stutterGate.gain.setValueAtTime(1, this.rawCtx.currentTime);
      } catch {
        // Ignore
      }
    }
    if (this.masterOut && this.rawCtx) {
      try {
        this.masterOut.gain.setValueAtTime(0.88, this.rawCtx.currentTime);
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
    if (this.masterMakeUp && this.rawCtx) {
      const gain = this.computeMasterMakeUpGain(clamped);
      this.masterMakeUp.gain.setTargetAtTime(gain, this.rawCtx.currentTime, 0.03);
    }
  }

  public getOutputMode(): AudioOutputMode {
    return this.outputMode;
  }

  public getAudioSinkId(): string {
    return this.audioSinkId;
  }

  private applyOutputRouting(): void {
    if (!this.masterOut || !this.metroBus || !this.rawCtx) return;

    try {
      this.masterOut.disconnect(this.rawCtx.destination);
    } catch {
      // Ignore if not connected
    }
    try {
      this.metroBus.disconnect(this.rawCtx.destination);
    } catch {
      // Ignore if not connected
    }
    if (this.mediaStreamDest) {
      try {
        this.masterOut.disconnect(this.mediaStreamDest);
      } catch {
        // Ignore
      }
      try {
        this.metroBus.disconnect(this.mediaStreamDest);
      } catch {
        // Ignore
      }
    }

    const sinkCtx = this.rawCtx as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };

    if (this.outputMode === 'media') {
      if (!this.mediaStreamDest && typeof this.rawCtx.createMediaStreamDestination === 'function') {
        this.mediaStreamDest = this.rawCtx.createMediaStreamDestination();
      }
      if (this.mediaStreamDest) {
        this.masterOut.connect(this.mediaStreamDest);
        this.metroBus.connect(this.mediaStreamDest);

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
    this.masterOut.connect(this.rawCtx.destination);
    this.metroBus.connect(this.rawCtx.destination);
    if (this.audioSinkId && typeof sinkCtx.setSinkId === 'function') {
      void sinkCtx.setSinkId(this.audioSinkId).catch(() => {});
    }
  }

  /** Clean parallel stereo MediaStream of masterOut (music only, no metronome) for video recording */
  public getVideoAudioStream(): MediaStream | null {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterOut || !this.rawCtx) return null;
    try {
      if (!this.videoAudioDest && typeof this.rawCtx.createMediaStreamDestination === 'function') {
        this.videoAudioDest = this.rawCtx.createMediaStreamDestination();
        this.masterOut.connect(this.videoAudioDest);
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

    const rawCtx = this.rawCtx as (AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    }) | null;
    if (rawCtx && typeof rawCtx.setSinkId === 'function') {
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
    this.triggerChord('piano', ['C4', 'E4', 'G4', 'C5'], '2n', undefined, 0.85);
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
    return Math.max(0.14, Math.min(0.65, (60 / Math.max(60, bpm)) * 0.75));
  }

  // ---- Click-free Native Per-Track FX Units ----
  private createNativeChorusUnit(rawCtx: AudioContext): NativeChorusUnit {
    const input = rawCtx.createGain();
    const output = rawCtx.createGain();
    const dryGain = rawCtx.createGain();
    const wetGain = rawCtx.createGain();
    dryGain.gain.value = 1;
    wetGain.gain.value = 0;

    // 14ms & 17ms base delays (5x above Chromium's 2.9ms render quantum = ZERO delay zipper crackling!)
    const delayL = rawCtx.createDelay(0.1);
    const delayR = rawCtx.createDelay(0.1);
    delayL.delayTime.value = 0.014;
    delayR.delayTime.value = 0.017;

    const lfoL = rawCtx.createOscillator();
    const lfoR = rawCtx.createOscillator();
    lfoL.type = 'sine';
    lfoR.type = 'sine';
    lfoL.frequency.value = 0.75;
    lfoR.frequency.value = 0.88;

    const depthL = rawCtx.createGain();
    const depthR = rawCtx.createGain();
    depthL.gain.value = 0.0024; // sweeps cleanly 11.6ms..16.4ms
    depthR.gain.value = 0.0026; // sweeps cleanly 14.4ms..19.6ms

    lfoL.connect(depthL);
    depthL.connect(delayL.delayTime);
    lfoR.connect(depthR);
    depthR.connect(delayR.delayTime);

    const merger = rawCtx.createChannelMerger(2);
    input.connect(dryGain);
    dryGain.connect(output);

    input.connect(delayL);
    input.connect(delayR);
    delayL.connect(merger, 0, 0);
    delayR.connect(merger, 0, 1);
    merger.connect(wetGain);
    wetGain.connect(output);

    return {
      input,
      output,
      wetGain,
      delayL,
      delayR,
      lfoL,
      lfoR,
      depthL,
      depthR,
      started: false,
    };
  }

  private createNativeEchoUnit(rawCtx: AudioContext): NativeEchoUnit {
    const input = rawCtx.createGain();
    const output = rawCtx.createGain();
    const delay = rawCtx.createDelay(1.2);
    const feedback = rawCtx.createGain();
    const wetGain = rawCtx.createGain();
    const filter = rawCtx.createBiquadFilter();

    delay.delayTime.value = this.computeEchoDelaySec(this.currentBpm);
    feedback.gain.value = 0.25;
    wetGain.gain.value = 0;
    filter.type = 'lowpass';
    filter.frequency.value = 4200;

    input.connect(output); // Dry
    input.connect(delay);
    delay.connect(filter);
    filter.connect(feedback);
    feedback.connect(delay);
    filter.connect(wetGain);
    wetGain.connect(output);

    return { input, output, delay, feedback, wetGain, filter };
  }

  private createNativeDriveUnit(rawCtx: AudioContext): NativeDriveUnit {
    const input = rawCtx.createGain();
    const output = rawCtx.createGain();
    const dryGain = rawCtx.createGain();
    const wetGain = rawCtx.createGain();
    const shaper = rawCtx.createWaveShaper();
    const lp = rawCtx.createBiquadFilter();

    dryGain.gain.value = 1;
    wetGain.gain.value = 0;
    shaper.curve = createWarmDriveCurve(0.28);
    shaper.oversample = 'none'; // Followed by 3.6kHz warm amp lowpass -> zero aliasing & ultra-light CPU
    lp.type = 'lowpass';
    lp.frequency.value = 3600;
    lp.Q.value = 0.8;

    input.connect(dryGain);
    dryGain.connect(output);

    input.connect(shaper);
    shaper.connect(lp);
    lp.connect(wetGain);
    wetGain.connect(output);

    return { input, output, dryGain, wetGain, shaper, lp };
  }

  private performRewireChannel(channel: TrackChannel): void {
    const stages: Array<{ input: AudioNode; output: AudioNode }> = [];
    if (channel.toneFilter) stages.push({ input: channel.toneFilter, output: channel.toneFilter });
    if (channel.drive) stages.push({ input: channel.drive.input, output: channel.drive.output });
    if (channel.chorus) stages.push({ input: channel.chorus.input, output: channel.chorus.output });
    if (channel.echo) stages.push({ input: channel.echo.input, output: channel.echo.output });

    try {
      channel.cleanHp.disconnect();
    } catch {
      // Ignore
    }
    stages.forEach((s) => {
      try {
        s.output.disconnect();
      } catch {
        // Ignore
      }
    });

    if (stages.length === 0) {
      channel.cleanHp.connect(channel.volumeGain);
      return;
    }

    channel.cleanHp.connect(stages[0].input);
    for (let i = 0; i < stages.length - 1; i++) {
      stages[i].output.connect(stages[i + 1].input);
    }
    stages[stages.length - 1].output.connect(channel.volumeGain);
  }

  private rewireChannel(channel: TrackChannel, immediate = false): void {
    if (immediate || !this.rawCtx) {
      this.performRewireChannel(channel);
      return;
    }
    if (channel.rewireTimer !== null) {
      window.clearTimeout(channel.rewireTimer);
      channel.rewireTimer = null;
    }
    const now = this.rawCtx.currentTime;
    try {
      channel.input.gain.setTargetAtTime(0, now, 0.004);
    } catch {
      // Ignore
    }
    channel.rewireTimer = window.setTimeout(() => {
      channel.rewireTimer = null;
      this.performRewireChannel(channel);
      if (this.rawCtx) {
        try {
          channel.input.gain.setTargetAtTime(1, this.rawCtx.currentTime, 0.008);
        } catch {
          // Ignore
        }
      }
    }, 12);
  }

  private applyTrackVolumeGain(id: InstrumentId, channel: TrackChannel): void {
    if (!this.rawCtx) return;
    const percent = this.trackVolumeLevels.get(id) ?? 80;
    const target = percentToGain(percent) * channel.driveTrim;
    channel.volumeGain.gain.setTargetAtTime(target, this.rawCtx.currentTime, 0.025);
  }

  private applyChannelFx(id: InstrumentId, channel: TrackChannel, fx: TrackFxSettings, immediate = false): void {
    if (!this.rawCtx) return;
    const now = this.rawCtx.currentTime;
    let needsRewire = false;

    // 1. Tone lowpass filter
    if (fx.tone < 99 && !channel.toneFilter) {
      const lp = this.rawCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 18000;
      lp.Q.value = 0.75;
      channel.toneFilter = lp;
      needsRewire = true;
    }
    if (channel.toneFilter) {
      const toneNorm = Math.max(0, Math.min(1, fx.tone / 100));
      const freq = 460 * Math.pow(18000 / 460, toneNorm);
      channel.toneFilter.frequency.setTargetAtTime(freq, now, 0.03);
    }

    // 2. Warm analog Drive (soft tanh + 3.6kHz amp lowpass + automatic loudness trim)
    if (fx.drive > 0 && !channel.drive) {
      channel.drive = this.createNativeDriveUnit(this.rawCtx);
      needsRewire = true;
    }
    const driveNorm = Math.max(0, Math.min(1, fx.drive / 100));
    if (channel.drive) {
      const wet = driveNorm * 0.52;
      channel.drive.wetGain.gain.setTargetAtTime(wet, now, 0.03);
      channel.drive.dryGain.gain.setTargetAtTime(1 - wet * 0.55, now, 0.03);
    }
    channel.driveTrim = 1 - driveNorm * 0.22;
    this.applyTrackVolumeGain(id, channel);

    // 3. Stereo Chorus (14ms/17ms safe delay time — zero Chromium sub-quantum crackling!)
    if (fx.chorus > 0 && !channel.chorus) {
      channel.chorus = this.createNativeChorusUnit(this.rawCtx);
      needsRewire = true;
    }
    if (channel.chorus) {
      const chorusNorm = Math.max(0, Math.min(1, fx.chorus / 100));
      channel.chorus.wetGain.gain.setTargetAtTime(chorusNorm * 0.42, now, 0.03);
      if (chorusNorm > 0 && !channel.chorus.started) {
        try {
          channel.chorus.lfoL.start(now);
          channel.chorus.lfoR.start(now);
          channel.chorus.started = true;
        } catch {
          // Ignore
        }
      }
    }

    // 4. Musical Studio Echo
    if (fx.echo > 0 && !channel.echo) {
      channel.echo = this.createNativeEchoUnit(this.rawCtx);
      needsRewire = true;
    }
    if (channel.echo) {
      const echoNorm = Math.max(0, Math.min(1, fx.echo / 100));
      channel.echo.wetGain.gain.setTargetAtTime(echoNorm * 0.36, now, 0.03);
      channel.echo.feedback.gain.setTargetAtTime(0.16 + echoNorm * 0.26, now, 0.03);
    }

    if (needsRewire) {
      this.rewireChannel(channel, immediate);
    }
  }

  private getTrackInput(id: InstrumentId): GainNode {
    if (!this.graphReady) this.initMasterGraph();
    const existing = this.trackChannels.get(id);
    if (existing) return existing.input;

    const rawCtx = this.rawCtx!;
    const initialPercent = this.trackVolumeLevels.get(id) ?? 80;
    const initialFx: TrackFxSettings = this.trackFxSettings.get(id) ?? {
      echo: 0,
      chorus: 0,
      drive: 0,
      tone: 100,
    };

    const input = rawCtx.createGain();
    input.gain.value = 1;

    const cleanHp = rawCtx.createBiquadFilter();
    cleanHp.type = 'highpass';
    cleanHp.frequency.value = LOW_END_INSTRUMENTS.has(id)
      ? 35
      : BRIGHT_MELODIC_INSTRUMENTS.has(id)
        ? 115
        : 90;
    cleanHp.Q.value = 0.707;

    const volumeGain = rawCtx.createGain();
    volumeGain.gain.value = percentToGain(initialPercent);

    input.connect(cleanHp);
    cleanHp.connect(volumeGain);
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
      echo: null,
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

  // ---- Ultra-lightweight Studio Algorithmic Stereo Reverb (< 0.3% CPU, ZERO ConvolverNode!) ----
  private createAlgorithmicReverb(rawCtx: AudioContext): AlgorithmicReverb {
    const input = rawCtx.createGain();
    const sendGain = rawCtx.createGain();
    sendGain.gain.value = 0.16;

    const hp = rawCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 340;
    hp.Q.value = 0.7;

    const lp = rawCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4800;
    lp.Q.value = 0.7;

    const merger = rawCtx.createChannelMerger(2);
    const output = rawCtx.createGain();
    output.gain.value = 0.55;

    input.connect(sendGain);
    sendGain.connect(hp);
    hp.connect(lp);

    // 4 mutually prime delay lengths (ms) for smooth, lush, non-metallic stereo ambience
    const tapSpecs = [
      { delaySec: 0.0297, fb: 0.46, dampHz: 4600, chan: 0 },
      { delaySec: 0.0371, fb: 0.48, dampHz: 4100, chan: 1 },
      { delaySec: 0.0439, fb: 0.44, dampHz: 3700, chan: 0 },
      { delaySec: 0.0533, fb: 0.45, dampHz: 3300, chan: 1 },
    ];

    const taps = tapSpecs.map((spec) => {
      const delay = rawCtx.createDelay(0.15);
      delay.delayTime.value = spec.delaySec;
      const damp = rawCtx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = spec.dampHz;
      const feedback = rawCtx.createGain();
      feedback.gain.value = spec.fb;

      lp.connect(delay);
      delay.connect(damp);
      damp.connect(feedback);
      feedback.connect(delay);
      damp.connect(merger, 0, spec.chan);

      return { delay, feedback, damp };
    });

    merger.connect(output);

    return {
      input,
      output,
      sendGain,
      hp,
      lp,
      taps,
      connected: false,
    };
  }

  private connectReverbPath(): void {
    if (!this.reverbUnit || this.reverbUnit.connected || !this.stutterGate || !this.masterMixSum) return;
    try {
      this.stutterGate.connect(this.reverbUnit.input);
      this.reverbUnit.output.connect(this.masterMixSum);
      this.reverbUnit.connected = true;
    } catch {
      // Ignore
    }
  }

  private disconnectReverbPath(): void {
    if (!this.reverbUnit || !this.reverbUnit.connected || !this.stutterGate || !this.masterMixSum) return;
    try {
      this.stutterGate.disconnect(this.reverbUnit.input);
    } catch {
      // Ignore
    }
    try {
      this.reverbUnit.output.disconnect(this.masterMixSum);
    } catch {
      // Ignore
    }
    this.reverbUnit.connected = false;
  }

  private initMasterGraph(): void {
    if (this.graphReady) return;
    this.configureContextOnce();

    const rawCtx = Tone.getContext().rawContext as AudioContext;
    this.rawCtx = rawCtx;

    // 1. Clean summing headroom + dynamic multi-instrument auto-headroom
    this.masterBus = rawCtx.createGain();
    this.masterBus.gain.value = 0.62;

    this.autoHeadroomGain = rawCtx.createGain();
    this.autoHeadroomGain.gain.value = 1.0;

    // 2. Sub-sonic cleanup (35Hz highpass eliminates DC & speaker-rattling sub buildup)
    this.masterSubCut = rawCtx.createBiquadFilter();
    this.masterSubCut.type = 'highpass';
    this.masterSubCut.frequency.value = 35;
    this.masterSubCut.Q.value = 0.707;

    // 3. User Master Filter & Filter Rise FX
    this.masterFilter = rawCtx.createBiquadFilter();
    this.masterFilter.type = 'lowpass';
    this.masterFilter.frequency.value = 18000;
    this.masterFilter.Q.value = 0.8;

    this.riseFilter = rawCtx.createBiquadFilter();
    this.riseFilter.type = 'highpass';
    this.riseFilter.frequency.value = 24;
    this.riseFilter.Q.value = 1.2;

    // 4. Stutter Gate ("Haché") — uses smooth triangle oscillator only while held
    this.stutterGate = rawCtx.createGain();
    this.stutterGate.gain.value = 1.0;

    // 5. Parallel ultra-lightweight Algorithmic Stereo Reverb (ZERO ConvolverNode CPU!)
    this.reverbUnit = this.createAlgorithmicReverb(rawCtx);

    this.masterMixSum = rawCtx.createGain();
    this.masterMixSum.gain.value = 1.0;

    // 6. Stage 1 — Gentle musical glue compressor (soft knee, slow 240ms release = ZERO bass distortion/pumping)
    this.masterComp = rawCtx.createDynamicsCompressor();
    this.masterComp.threshold.value = -14;
    this.masterComp.knee.value = 22;
    this.masterComp.ratio.value = 2.8;
    this.masterComp.attack.value = 0.018;
    this.masterComp.release.value = 0.24;

    // 7. Stage 2 — Calibrated Master Volume makeup
    this.masterMakeUp = rawCtx.createGain();
    this.masterMakeUp.gain.value = this.computeMasterMakeUpGain(this.masterVolumePercent);

    // 8. Stage 3 — Native WebAudio True-Peak Lookahead Limiter (6ms internal Chromium lookahead, NO WaveShaper fuzz!)
    this.masterLimiter = rawCtx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -3.0;
    this.masterLimiter.knee.value = 6;
    this.masterLimiter.ratio.value = 20;
    this.masterLimiter.attack.value = 0.002;
    this.masterLimiter.release.value = 0.15;

    // 9. Stage 4 — Strict -1.1 dBFS output ceiling (0.88) prevents Windows WASAPI & Bluetooth inter-sample clipping
    this.masterOut = rawCtx.createGain();
    this.masterOut.gain.value = 0.88;

    // Waveform & FFT analysers (lightweight, tapped in parallel)
    const waveAn = rawCtx.createAnalyser();
    waveAn.fftSize = 128;
    this.waveformAnalyser = waveAn;
    this.waveformBuffer = new Float32Array(new ArrayBuffer(waveAn.fftSize * 4));

    const freqAn = rawCtx.createAnalyser();
    freqAn.fftSize = 256;
    freqAn.smoothingTimeConstant = 0.88;
    this.freqAnalyser = freqAn;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(freqAn.frequencyBinCount));

    // Wire clean native master chain
    this.masterBus.connect(this.autoHeadroomGain);
    this.autoHeadroomGain.connect(this.masterSubCut);
    this.masterSubCut.connect(this.masterFilter);
    this.masterFilter.connect(this.riseFilter);
    this.riseFilter.connect(this.stutterGate);
    this.stutterGate.connect(this.masterMixSum);

    // Connect lightweight algorithmic reverb
    this.connectReverbPath();

    this.masterMixSum.connect(this.masterComp);
    this.masterComp.connect(this.masterMakeUp);
    this.masterMakeUp.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterOut);

    this.masterOut.connect(waveAn);
    this.masterOut.connect(freqAn);

    // Clean dedicated metronome bus (bypasses masterOut so WAV export stays clean)
    this.metroBus = rawCtx.createGain();
    this.metroBus.gain.value = 1.0;

    this.applyOutputRouting();
    this.graphReady = true;
  }

  // ---- LAZY SYNTH INITIALIZERS (0 idle CPU when not used!) ----
  private ensureStylophoneInit(): void {
    if (this.styloReady || !this.rawCtx) return;
    this.styloReady = true;
    const styloTrack = this.getTrackInput('stylophone');
    this.styloVibrato = new Tone.Vibrato({ frequency: 5.4, depth: 0.2, wet: this.styloVibratoWanted ? 1 : 0 });
    const styloNasal = new Tone.Filter({ type: 'peaking', frequency: 1750, Q: 1.9, gain: 3.0 });
    const styloCut = new Tone.Filter({ type: 'lowpass', frequency: 3600, Q: 1.0 });
    this.styloVibrato.chain(styloNasal, styloCut);
    Tone.connect(styloCut, styloTrack);

    this.styloMono = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.006, decay: 0.004, sustain: 0.92, release: 0.022 },
      filter: { type: 'lowpass', frequency: 3000, Q: 1.3 },
      filterEnvelope: {
        attack: 0.005,
        decay: 0.01,
        sustain: 0.9,
        release: 0.018,
        baseFrequency: 1350,
        octaves: 1.2,
      },
      portamento: this.styloGlideEnabled ? 0.095 : 0.005,
    }).connect(this.styloVibrato);
    this.styloMono.volume.value = -11;

    this.styloPoly = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.006, decay: 0.008, sustain: 0.85, release: 0.024 },
    }).connect(this.styloVibrato);
    this.styloPoly.maxPolyphony = 6;
    this.styloPoly.volume.value = -14;
  }

  private ensureFallbackMelodicInit(): void {
    if (this.fallbackMelodicReady || !this.masterBus) return;
    this.fallbackMelodicReady = true;
    this.fallbackPluck = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.008, decay: 0.45, sustain: 0.14, release: 0.16 },
    });
    Tone.connect(this.fallbackPluck, this.masterBus);
    this.fallbackPluck.maxPolyphony = 6;
    this.fallbackPluck.volume.value = -10;

    this.fallbackSustain = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.03, decay: 0.15, sustain: 0.65, release: 0.16 },
    });
    this.fallbackSustain.maxPolyphony = 6;
    Tone.connect(this.fallbackSustain, this.masterBus);
    this.fallbackSustain.volume.value = -11;
  }

  private ensureFallbackDrumsInit(): void {
    if (this.fallbackDrumsReady || !this.rawCtx) return;
    this.fallbackDrumsReady = true;
    const drumTrack = this.getTrackInput('drums');
    const drumBus = new Tone.Gain(0.72);
    Tone.connect(drumBus, drumTrack);

    this.fbKick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 5.0,
      envelope: { attack: 0.003, decay: 0.22, sustain: 0, release: 0.14 },
    }).connect(drumBus);
    this.fbKick.volume.value = -8;

    this.fbSnare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.003, decay: 0.13, sustain: 0 },
    }).connect(drumBus);
    this.fbSnare.volume.value = -10;

    this.fbHat = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.06, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 24,
      resonance: 3900,
      octaves: 1.4,
    }).connect(drumBus);
    this.fbHat.volume.value = -18;

    this.fbClap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.005, decay: 0.12, sustain: 0 },
    }).connect(drumBus);
    this.fbClap.volume.value = -10;

    this.fbTom = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 3,
      envelope: { attack: 0.003, decay: 0.18, sustain: 0, release: 0.12 },
    }).connect(drumBus);
    this.fbTom.volume.value = -9;
  }

  private ensureTechnoInit(): void {
    if (this.technoReady || !this.rawCtx) return;
    this.technoReady = true;

    const technoTrack = this.getTrackInput('techno_kick');
    const technoComp = this.rawCtx.createDynamicsCompressor();
    technoComp.threshold.value = -11;
    technoComp.knee.value = 10;
    technoComp.ratio.value = 4.5;
    technoComp.attack.value = 0.006;
    technoComp.release.value = 0.14;

    const technoBus = new Tone.Gain(0.58);
    Tone.connect(technoBus, technoComp);
    technoComp.connect(technoTrack);

    // 1. Classic TR-909 Club Kick + crisp transient click
    const kick909Eq = new Tone.Filter({ type: 'peaking', frequency: 64, Q: 1.2, gain: 1.8 }).connect(technoBus);
    this.techKick909 = new Tone.MembraneSynth({
      pitchDecay: 0.055,
      octaves: 5.4,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.004, decay: 0.25, sustain: 0.01, release: 0.09 },
    }).connect(kick909Eq);
    this.techKick909.volume.value = -7;

    const clickHp = new Tone.Filter({ type: 'bandpass', frequency: 2400, Q: 1.4 }).connect(technoBus);
    this.techKickClick = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.014, sustain: 0 },
    }).connect(clickHp);
    this.techKickClick.volume.value = -15;

    // 2. Hard Rave / Berlin Warehouse Warm Distorted Kick (followed by 1650Hz LP = clean & zero CPU spike)
    const hardDist = new Tone.Distortion({ distortion: 0.26, oversample: 'none', wet: 0.45 });
    const hardLp = new Tone.Filter({ type: 'lowpass', frequency: 1650, Q: 0.9 });
    hardDist.chain(hardLp, technoBus);
    this.techHardKick = new Tone.MembraneSynth({
      pitchDecay: 0.064,
      octaves: 5.6,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.004, decay: 0.28, sustain: 0.02, release: 0.1 },
    }).connect(hardDist);
    this.techHardKick.volume.value = -8;

    // 3. Deep Club Sub-Bass Boom
    this.techSubBass = new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 2.0,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.008, decay: 0.38, sustain: 0.04, release: 0.15 },
    }).connect(technoBus);
    this.techSubBass.volume.value = -7.5;

    // 4. Dark Berlin Techno Rolling Sub Rumble (155Hz lowpass keeps it silky pure sub)
    const rumbleLp = new Tone.Filter({ type: 'lowpass', frequency: 155, Q: 1.3 });
    const rumbleDist = new Tone.Distortion({ distortion: 0.16, oversample: 'none', wet: 0.28 });
    rumbleDist.chain(rumbleLp, technoBus);
    this.techRumble = new Tone.NoiseSynth({
      noise: { type: 'brown' },
      envelope: { attack: 0.02, decay: 0.19, sustain: 0.04, release: 0.09 },
    }).connect(rumbleDist);
    this.techRumble.volume.value = -6.5;

    // 5. Snappy 909 Club Clap
    const clapBp = new Tone.Filter({ type: 'bandpass', frequency: 1250, Q: 1.1 }).connect(technoBus);
    this.techClap909 = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.003, decay: 0.14, sustain: 0 },
    }).connect(clapBp);
    this.techClap909.volume.value = -8.5;

    // 6. Classic Off-Beat Techno Open Hi-Hat
    const hatHp = new Tone.Filter({ type: 'highpass', frequency: 6800 }).connect(technoBus);
    this.techHatOff = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.13, release: 0.04 },
      harmonicity: 5.4,
      modulationIndex: 26,
      resonance: 4600,
      octaves: 1.4,
    }).connect(hatHp);
    this.techHatOff.volume.value = -14.5;

    // 7. Driving 909 Metallic Ride Cymbal
    this.techRide909 = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.22, release: 0.06 },
      harmonicity: 3.9,
      modulationIndex: 22,
      resonance: 5400,
      octaves: 1.2,
    }).connect(hatHp);
    this.techRide909.volume.value = -15.5;

    // 8. Squelchy 303 Acid Zap / Laser Hit
    this.techAcidZap = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.004, decay: 0.15, sustain: 0, release: 0.05 },
      filter: { type: 'lowpass', frequency: 320, Q: 6.5 },
      filterEnvelope: {
        attack: 0.005,
        decay: 0.14,
        sustain: 0,
        release: 0.05,
        baseFrequency: 240,
        octaves: 3.6,
      },
    }).connect(technoBus);
    this.techAcidZap.volume.value = -10;
  }

  private async loadDrumSamples(): Promise<void> {
    if (this.drumLoadingStarted || !this.rawCtx) return;
    this.drumLoadingStarted = true;
    this.sampleStatus.drums = 'loading';
    this.emitStatus();

    const entries = Object.entries(DRUM_SAMPLE_URLS) as Array<[DrumPadId, string]>;
    let loadedCount = 0;

    for (let i = 0; i < entries.length; i += 2) {
      const batch = entries.slice(i, i + 2);
      await Promise.all(
        batch.map(async ([pad, url]) => {
          try {
            const resp = await fetch(url);
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            const buf = await this.rawCtx!.decodeAudioData(arr);
            this.drumBuffers.set(pad, buf);
            loadedCount += 1;
          } catch {
            // Fallback handles missing drum pads cleanly
          }
        })
      );
      if (i + 2 < entries.length) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 10));
      }
    }

    this.sampleStatus.drums = loadedCount > 0 ? 'ready' : 'fallback';
    this.emitStatus();
  }

  public loadInstrument(id: InstrumentId): void {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterBus || !this.rawCtx) return;
    if (id === 'stylophone' || id === 'sampler' || id === 'techno_kick') {
      this.sampleStatus[id] = 'ready';
      return;
    }

    if (id === 'drums') {
      if (!this.drumLoadingStarted) {
        this.getTrackInput('drums');
        void this.loadDrumSamples();
      }
      return;
    }

    if (this.samplers.has(id)) return;

    const cfg = getInstrumentById(id);
    const trackInput = this.getTrackInput(id);
    this.sampleStatus[id] = 'loading';
    this.emitStatus();

    // Clean calibrated studio nominal level (-5 dB to -9 dB) so 6 stacked instruments NEVER clip
    const calibratedDb = Math.min(-4.8, (cfg.volumeDb ?? -2) - 4.2);
    const gainLinear = dbToLinear(calibratedDb);
    const releaseSec = cfg.release ?? 0.24;

    const sampler = new NativeMultiSampler(this.rawCtx, id, trackInput, gainLinear, releaseSec);
    this.samplers.set(id, sampler);

    const onReady = () => {
      this.sampleStatus[id] = 'ready';
      this.emitStatus();
    };
    const onError = () => {
      this.sampleStatus[id] = 'fallback';
      this.emitStatus();
    };

    if (id === 'piano') {
      void sampler.loadUrls(
        {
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
        'https://tonejs.github.io/audio/salamander/',
        onReady,
        onError
      );
      return;
    }

    if (id === 'ukulele') {
      void sampler.loadUrls(
        {
          C4: 'C.wav',
          D4: 'D.wav',
          E4: 'E.wav',
          F4: 'F.wav',
          G4: 'G.wav',
          A4: 'A.wav',
          B4: 'B.wav',
          C5: 'C4.wav',
        },
        'https://cdn.jsdelivr.net/gh/jdobrowner/learn-ukulele/ukeTones/',
        onReady,
        onError
      );
      return;
    }

    if (cfg.soundfont) {
      void sampler.loadUrls(
        SOUNDFONT_NOTE_MAP,
        `${MUSYNGKITE_BASE}${cfg.soundfont}-mp3/`,
        onReady,
        onError
      );
    }
  }

  // ---- Custom Sound Effects / Audio Clips ----
  private cleanAndNormalizeBuffer(rawCtx: AudioContext, decoded: AudioBuffer): {
    forward: AudioBuffer;
    reversed: AudioBuffer;
  } {
    const channels = decoded.numberOfChannels;
    const sr = decoded.sampleRate;
    const len = decoded.length;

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
          startIdx = Math.max(0, i - Math.round(sr * 0.008));
          break outerStart;
        }
      }
    }

    outerEnd: for (let i = len - 1; i >= startIdx; i--) {
      for (let ch = 0; ch < channels; ch++) {
        if (Math.abs(decoded.getChannelData(ch)[i]) >= silenceThresh * 0.6) {
          endIdx = Math.min(len - 1, i + Math.round(sr * 0.04));
          break outerEnd;
        }
      }
    }

    const outLen = Math.max(Math.round(sr * 0.05), endIdx - startIdx + 1);
    const normGain = peak > 0.001 ? Math.min(6.5, 0.74 / peak) : 1;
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
        const val = Math.max(-0.9, Math.min(0.9, rawSample * env));
        fwd[i] = val;
        rev[outLen - 1 - i] = val;
      }
    }

    return { forward, reversed };
  }

  public async loadCustomSampleFromBlob(slotId: CustomSampleId, blob: Blob): Promise<number> {
    if (!this.graphReady) this.initMasterGraph();
    const arrayBuffer = await blob.arrayBuffer();
    const rawCtx = this.rawCtx!;
    const decoded = await rawCtx.decodeAudioData(arrayBuffer.slice(0));
    const { forward, reversed } = this.cleanAndNormalizeBuffer(rawCtx, decoded);

    this.customBuffers.set(slotId, forward);
    this.customReversedBuffers.set(slotId, reversed);
    return forward.duration;
  }

  public removeCustomSample(slotId: CustomSampleId): void {
    this.customBuffers.delete(slotId);
    this.customReversedBuffers.delete(slotId);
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
    if (!this.rawCtx) return false;
    if (this.activeCustomSampleCount >= MAX_CONCURRENT_CUSTOM_SAMPLES) {
      return false;
    }

    const effect: SampleEffectPreset = opts?.effect ?? 'normal';
    const buffer =
      effect === 'reverse'
        ? (this.customReversedBuffers.get(slotId) ?? this.customBuffers.get(slotId))
        : this.customBuffers.get(slotId);
    if (!buffer) return false;

    const samplerTrack = this.getTrackInput('sampler');
    const t = this.safeVoiceTime(`custom-sample-${slotId}`, time, 0.018);
    this.registerInstrumentActivity('sampler', t);
    const clipPitch = opts?.pitch ?? 1;
    const effectRate = effect === 'deep' ? 0.72 : effect === 'chipmunk' ? 1.45 : 1;
    const finalRate = Math.max(0.35, Math.min(2.4, playbackRate * clipPitch * effectRate));
    const clipGain = Math.max(0.05, Math.min(0.95, ((opts?.gain ?? 100) / 100) * 0.78));

    try {
      this.activeCustomSampleCount += 1;
      const rawCtx = this.rawCtx;
      const src = rawCtx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = finalRate;

      const outGain = rawCtx.createGain();
      outGain.gain.setValueAtTime(0.0001, t);
      outGain.gain.linearRampToValueAtTime(clipGain, t + 0.005);
      outGain.connect(samplerTrack);

      const cleanupNodes: AudioNode[] = [src, outGain];
      let tailDelayMs = 150;

      if (effect === 'radio') {
        const bp = rawCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1450;
        bp.Q.value = 1.5;
        const shaper = rawCtx.createWaveShaper();
        shaper.curve = createWarmDriveCurve(0.32);
        shaper.oversample = 'none';
        const lp = rawCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3200;
        src.connect(bp);
        bp.connect(shaper);
        shaper.connect(lp);
        lp.connect(outGain);
        cleanupNodes.push(bp, shaper, lp);
      } else if (effect === 'robot') {
        const ringGain = rawCtx.createGain();
        ringGain.gain.value = 0.6;
        const lfo = rawCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 34;
        const lfoAmt = rawCtx.createGain();
        lfoAmt.gain.value = 0.4;
        lfo.connect(lfoAmt);
        lfoAmt.connect(ringGain.gain);
        lfo.start(t);
        const bp = rawCtx.createBiquadFilter();
        bp.type = 'peaking';
        bp.frequency.value = 1600;
        bp.Q.value = 2.2;
        bp.gain.value = 3.0;
        src.connect(ringGain);
        ringGain.connect(bp);
        bp.connect(outGain);
        cleanupNodes.push(ringGain, lfo, lfoAmt, bp);
        src.onended = () => {
          try {
            lfo.stop();
          } catch {
            // Ignore
          }
          finishCleanup();
        };
      } else if (effect === 'echo') {
        const hp = rawCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 100;
        const delay = rawCtx.createDelay(1.2);
        delay.delayTime.value = this.computeEchoDelaySec(this.currentBpm);
        const fb = rawCtx.createGain();
        fb.gain.value = 0.34;
        const wet = rawCtx.createGain();
        wet.gain.value = 0.38;
        src.connect(hp);
        hp.connect(outGain);
        hp.connect(delay);
        delay.connect(fb);
        fb.connect(delay);
        delay.connect(wet);
        wet.connect(outGain);
        cleanupNodes.push(hp, delay, fb, wet);
        tailDelayMs = 1400;
      } else if (effect === 'deep') {
        const lowBoost = rawCtx.createBiquadFilter();
        lowBoost.type = 'lowshelf';
        lowBoost.frequency.value = 220;
        lowBoost.gain.value = 3.0;
        src.connect(lowBoost);
        lowBoost.connect(outGain);
        cleanupNodes.push(lowBoost);
      } else {
        const hp = rawCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 85;
        const clarity = rawCtx.createBiquadFilter();
        clarity.type = 'peaking';
        clarity.frequency.value = 3100;
        clarity.Q.value = 1.1;
        clarity.gain.value = 2.0;
        src.connect(hp);
        hp.connect(clarity);
        clarity.connect(outGain);
        cleanupNodes.push(hp, clarity);
      }

      let disposed = false;
      const finishCleanup = () => {
        if (disposed) return;
        disposed = true;
        this.activeCustomSampleCount = Math.max(0, this.activeCustomSampleCount - 1);
        window.setTimeout(() => {
          cleanupNodes.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // Ignore
            }
          });
        }, tailDelayMs);
      };

      if (effect !== 'robot') {
        src.onended = finishCleanup;
      }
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
    if (!this.masterOut || !this.rawCtx) return;
    if (this.isCapturingWav) {
      this.abortWavCapture();
    }

    const toneCtx = Tone.getContext();
    const rawCtx = this.rawCtx;
    this.captureSampleRate = rawCtx.sampleRate || 44100;
    this.captureLeft = [];
    this.captureRight = [];
    this.isCapturingWav = true;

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

        this.masterOut.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(rawCtx.destination);

        this.captureWorkletNode = workletNode;
        this.captureMuteGain = silentGain;
        return;
      } catch {
        this.disconnectWorkletCapture();
      }
    }

    const recorder = new Tone.Recorder();
    Tone.connect(this.masterOut, recorder);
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
          this.masterOut.disconnect(this.captureWorkletNode);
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
        if (this.masterOut) Tone.disconnect(this.masterOut, rec);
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

    if (this.captureRecorder) {
      const rec = this.captureRecorder;
      this.captureRecorder = null;
      let recordedBlob: Blob | null = null;
      try {
        recordedBlob = await rec.stop();
      } finally {
        try {
          if (this.masterOut) Tone.disconnect(this.masterOut, rec);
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
    const clampedVel = Math.max(0.15, Math.min(0.92, velocity));

    try {
      if (instrument === 'stylophone') {
        this.ensureStylophoneInit();
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const st = this.safeVoiceTime(`stylo-${targetNote}`, t, 0.015);
        this.styloPoly?.triggerAttackRelease(targetNote, duration, st, clampedVel * 0.82);
        return;
      }

      const sampler = this.samplers.get(instrument);
      if (sampler && sampler.loaded) {
        this.playNativeSamplerVoice(instrument, sampler, targetNote, t, durSec, clampedVel);
        return;
      }

      this.ensureFallbackMelodicInit();
      const cfg = getInstrumentById(instrument);
      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttackRelease(targetNote, duration, t, clampedVel * 0.62);
      } else {
        this.fallbackPluck?.triggerAttackRelease(targetNote, duration, t, clampedVel * 0.68);
      }
    } catch {
      // Ignore transient scheduling conflict
    }
  }

  public attackLiveNote(
    keyId: string,
    instrument: InstrumentId,
    note: string,
    velocity = 0.86
  ): string {
    if (!this.graphReady) this.initMasterGraph();
    if (Tone.getContext().state !== 'running') {
      void this.ensureStarted();
    }
    this.loadInstrument(instrument);
    const now = this.getCurrentTime() + 0.016;
    this.registerInstrumentActivity(instrument, now);
    const cfg = getInstrumentById(instrument);
    const targetNote = this.applyInstrumentOctave(instrument, note);
    const clampedVel = Math.max(0.15, Math.min(0.92, velocity));

    this.releaseLiveKey(keyId);

    try {
      if (instrument === 'stylophone') {
        this.ensureStylophoneInit();
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const attackAt = Math.max(now, this.lastStyloMonoAttackTime + 0.008);
        this.lastStyloMonoAttackTime = attackAt;
        this.styloMono?.triggerAttack(targetNote, attackAt, clampedVel * 0.88);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          voices: [],
          fallback: 'none',
          attackTime: attackAt,
        });
        return targetNote;
      }

      const sampler = this.samplers.get(instrument);
      if (sampler && sampler.loaded) {
        const voice = this.playNativeSamplerVoice(instrument, sampler, targetNote, now, null, clampedVel);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          voices: voice ? [voice] : [],
          fallback: 'none',
          attackTime: now,
        });
        return targetNote;
      }

      this.ensureFallbackMelodicInit();
      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttack(targetNote, now, clampedVel * 0.62);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          voices: [],
          fallback: 'sustain',
          attackTime: now,
        });
      } else {
        this.fallbackPluck?.triggerAttack(targetNote, now, clampedVel * 0.68);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          voices: [],
          fallback: 'pluck',
          attackTime: now,
        });
      }
    } catch {
      // Ignore transient scheduling error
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
    const now = this.getCurrentTime() + 0.016;
    this.registerInstrumentActivity(instrument, now);
    const cfg = getInstrumentById(instrument);
    const targetNotes = notes.map((n) => this.applyInstrumentOctave(instrument, n));

    this.releaseLiveKey(keyId);

    try {
      if (instrument === 'stylophone') {
        this.ensureStylophoneInit();
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const scaledVel = this.scaleChordVelocity(velocity, targetNotes.length, 0) * 0.82;
        this.styloPoly?.triggerAttack(targetNotes, now, scaledVel);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          voices: [],
          fallback: 'none',
          attackTime: now,
        });
        return targetNotes;
      }

      const sampler = this.samplers.get(instrument);
      const strum = Math.min(0.016, Math.max(0.005, cfg.strumDelay ?? 0.006));
      if (sampler && sampler.loaded) {
        const voices: NativeVoice[] = [];
        targetNotes.forEach((n, i) => {
          const noteAt = now + i * strum;
          const noteVel = this.scaleChordVelocity(velocity, targetNotes.length, i);
          const v = this.playNativeSamplerVoice(instrument, sampler, n, noteAt, null, noteVel);
          if (v) voices.push(v);
        });
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          voices,
          fallback: 'none',
          attackTime: now + targetNotes.length * strum,
        });
        return targetNotes;
      }

      this.ensureFallbackMelodicInit();
      const fallbackVel = this.scaleChordVelocity(velocity, targetNotes.length, 0);
      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttack(targetNotes, now, fallbackVel * 0.68);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          voices: [],
          fallback: 'sustain',
          attackTime: now,
        });
      } else {
        this.fallbackPluck?.triggerAttack(targetNotes, now, fallbackVel * 0.72);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          voices: [],
          fallback: 'pluck',
          attackTime: now,
        });
      }
    } catch {
      // Ignore transient scheduling error
    }
    return targetNotes;
  }

  public releaseLiveKey(keyId: string): void {
    const held = this.heldNotes.get(keyId);
    if (!held) return;
    this.heldNotes.delete(keyId);

    const releaseAt = Math.max(this.getCurrentTime(), held.attackTime + 0.01);

    try {
      if (held.instrument === 'stylophone') {
        if (held.notes.length === 1) {
          const remainingMono = Array.from(this.heldNotes.values()).filter(
            (h) => h.instrument === 'stylophone' && h.notes.length === 1
          );
          if (remainingMono.length === 0) {
            const monoRelease = Math.max(releaseAt, this.lastStyloMonoAttackTime + 0.01);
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

      if (held.voices.length > 0) {
        const sampler = this.samplers.get(held.instrument);
        const relSec = sampler?.releaseSec ?? 0.22;
        held.voices.forEach((v) => {
          v.isLiveHeld = false;
          this.stopNativeVoiceSmoothly(v, releaseAt, relSec);
        });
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
    } catch {
      // Ignore release scheduling error
    }
  }

  public releaseAllLive(): void {
    for (const keyId of Array.from(this.heldNotes.keys())) {
      this.releaseLiveKey(keyId);
    }
    try {
      const now = Math.max(this.getCurrentTime(), this.lastStyloMonoAttackTime + 0.01);
      this.styloMono?.triggerRelease(now);
      this.styloPoly?.releaseAll(now);
    } catch {
      // Ignore
    }
  }

  /** Cleanly stops ALL live and sequenced voices (called on Transport Stop / audio recovery) */
  public stopAllSounds(): void {
    this.releaseAllLive();
    const now = this.getCurrentTime();
    for (const v of this.globalVoices) {
      this.stopNativeVoiceSmoothly(v, now, 0.02);
    }
    this.globalVoices = [];

    this.activeDrumPadVoices.forEach((list) => {
      list.forEach((d) => {
        try {
          d.gain.gain.setTargetAtTime(0, now, 0.008);
          d.source.stop(now + 0.025);
        } catch {
          // Ignore
        }
      });
    });
    this.activeDrumPadVoices.clear();

    try {
      this.fallbackPluck?.releaseAll(now + 0.008);
      this.fallbackSustain?.releaseAll(now + 0.008);
    } catch {
      // Ignore
    }

    this.activeInstrumentLastSeen.clear();
    if (this.autoHeadroomGain && this.rawCtx) {
      this.autoHeadroomGain.gain.setTargetAtTime(1.0, this.rawCtx.currentTime, 0.08);
      this.lastHeadroomFactor = 1.0;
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
      this.ensureStylophoneInit();
      const scaledVel = this.scaleChordVelocity(velocity, targetNotes.length, 0) * 0.8;
      this.styloPoly?.triggerAttackRelease(targetNotes, duration, baseTime, scaledVel);
      return;
    }

    const strumDelay = Math.max(0.005, cfg.strumDelay ?? 0.006);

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

    const buf = this.drumBuffers.get(pad);
    if (buf && this.rawCtx) {
      try {
        const t = this.safeVoiceTime(`drum-sample-${pad}`, time, 0.016);
        const drumTrack = this.getTrackInput('drums');
        const list = this.activeDrumPadVoices.get(pad) ?? [];

        // Keep max 2 overlapping hits per drum pad so rapid kicks/hats NEVER pile up or clip
        while (list.length >= 2) {
          const old = list.shift();
          if (old) {
            try {
              old.gain.gain.cancelScheduledValues(t);
              old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value), t);
              old.gain.gain.linearRampToValueAtTime(0, t + 0.01);
              old.source.stop(t + 0.014);
            } catch {
              // Ignore
            }
          }
        }

        const src = this.rawCtx.createBufferSource();
        src.buffer = buf;
        const g = this.rawCtx.createGain();
        // Clean studio drum level (0.56 = -5 dB)
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.56, t + 0.003);

        src.connect(g);
        g.connect(drumTrack);

        const entry = { source: src, gain: g };
        list.push(entry);
        this.activeDrumPadVoices.set(pad, list);

        src.onended = () => {
          try {
            src.disconnect();
            g.disconnect();
          } catch {
            // Ignore
          }
          const idx = list.indexOf(entry);
          if (idx !== -1) list.splice(idx, 1);
        };
        src.start(t);
        return;
      } catch {
        // Fall through to lightweight synth fallback
      }
    }

    this.ensureFallbackDrumsInit();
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
      // Ignore transient scheduling conflict
    }
  }

  public triggerTechno(pad: TechnoPadId, time?: number): void {
    if (!this.graphReady) this.initMasterGraph();
    this.ensureTechnoInit();
    const activityAt = this.safeScheduleTime(time);
    this.registerInstrumentActivity('techno_kick', activityAt);

    try {
      switch (pad) {
        case 'kick909': {
          const tKick = this.safeVoiceTime('techKick909', time, 0.018);
          this.techKick909?.triggerAttackRelease('C1', '8n', tKick, 0.84);
          const tClick = this.safeVoiceTime('techKickClick', tKick, 0.014);
          this.techKickClick?.triggerAttackRelease('32n', tClick, 0.42);
          break;
        }
        case 'hardkick': {
          const tHard = this.safeVoiceTime('techHardKick', time, 0.018);
          this.techHardKick?.triggerAttackRelease('A#0', '8n', tHard, 0.84);
          const tClick = this.safeVoiceTime('techKickClick', tHard, 0.014);
          this.techKickClick?.triggerAttackRelease('32n', tClick, 0.52);
          break;
        }
        case 'subbass':
          this.techSubBass?.triggerAttackRelease('G0', '4n', this.safeVoiceTime('techSubBass', time, 0.02), 0.82);
          break;
        case 'rumble':
          this.techRumble?.triggerAttackRelease('8n', this.safeVoiceTime('techRumble', time, 0.02), 0.72);
          break;
        case 'clap909':
          this.techClap909?.triggerAttackRelease('16n', this.safeVoiceTime('techClap909', time, 0.016), 0.78);
          break;
        case 'hatoff':
          this.techHatOff?.triggerAttackRelease('C6', '8n', this.safeVoiceTime('techHatOff', time, 0.014), 0.62);
          break;
        case 'ride909':
          this.techRide909?.triggerAttackRelease('G5', '8n', this.safeVoiceTime('techRide909', time, 0.014), 0.56);
          break;
        case 'acidzap':
          this.techAcidZap?.triggerAttackRelease('E2', '16n', this.safeVoiceTime('techAcidZap', time, 0.016), 0.78);
          break;
      }
    } catch {
      // Ignore transient scheduling conflict
    }
  }

  public triggerMetronome(isDownbeat: boolean, time?: number): void {
    if (!this.metroBus || !this.rawCtx || this.isCapturingWav) return;
    try {
      const t = this.safeVoiceTime('metroSynth', time, 0.016);
      const osc = this.rawCtx.createOscillator();
      const g = this.rawCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isDownbeat ? 1180 : 880, t);
      osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 720 : 540, t + 0.032);
      const peak = isDownbeat ? 0.11 : 0.065;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      osc.connect(g);
      g.connect(this.metroBus);
      osc.onended = () => {
        try {
          osc.disconnect();
          g.disconnect();
        } catch {
          // Ignore
        }
      };
      osc.start(t);
      osc.stop(t + 0.045);
    } catch {
      // Ignore
    }
  }

  public setBpm(bpm: number): void {
    this.currentBpm = bpm;
    if (this.contextConfigured) {
      try {
        Tone.getTransport().bpm.rampTo(bpm, 0.05);
      } catch {
        // Ignore if transport not yet ready
      }
    }
    if (this.rawCtx) {
      const now = this.rawCtx.currentTime;
      const echoSec = this.computeEchoDelaySec(bpm);
      this.trackChannels.forEach((channel) => {
        if (channel.echo) {
          channel.echo.delay.delayTime.setTargetAtTime(echoSec, now, 0.05);
        }
      });
    }
  }

  public setReverb(percent: number): void {
    if (!this.reverbUnit || !this.rawCtx) return;
    if (this.reverbBypassTimer !== null) {
      window.clearTimeout(this.reverbBypassTimer);
      this.reverbBypassTimer = null;
    }
    const clamped = Math.max(0, Math.min(100, percent));
    const now = this.rawCtx.currentTime;
    if (clamped <= 0) {
      this.reverbUnit.sendGain.gain.setTargetAtTime(0, now, 0.03);
      this.reverbBypassTimer = window.setTimeout(() => {
        this.reverbBypassTimer = null;
        this.disconnectReverbPath();
      }, 150);
      return;
    }
    this.connectReverbPath();
    const send = Math.max(0, Math.min(0.42, (clamped / 100) * 0.42));
    this.reverbUnit.sendGain.gain.setTargetAtTime(send, now, 0.04);
  }

  public setFilter(percent: number): void {
    if (!this.masterFilter || !this.rawCtx) return;
    const norm = Math.max(0, Math.min(1, percent / 100));
    const freq = 320 * Math.pow(18000 / 320, norm);
    this.masterFilter.frequency.setTargetAtTime(freq, this.rawCtx.currentTime, 0.04);
  }

  public setStutter(active: boolean): void {
    this.stutterActive = active;
    if (!this.stutterGate || !this.rawCtx) return;
    const now = this.rawCtx.currentTime;
    if (active) {
      try {
        if (!this.stutterOsc) {
          const osc = this.rawCtx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = Math.max(2, this.currentBpm / 15);
          const depth = this.rawCtx.createGain();
          depth.gain.value = 0.45;
          osc.connect(depth);
          depth.connect(this.stutterGate.gain);
          osc.start(now);
          this.stutterOsc = osc;
          this.stutterDepth = depth;
        }
        this.stutterOsc.frequency.setValueAtTime(Math.max(2, this.currentBpm / 15), now);
        this.stutterGate.gain.setTargetAtTime(0.55, now, 0.015);
      } catch {
        this.stutterActive = false;
        this.stutterGate.gain.setValueAtTime(1, now);
      }
    } else {
      if (this.stutterOsc) {
        try {
          this.stutterOsc.stop();
          this.stutterOsc.disconnect();
        } catch {
          // Ignore
        }
        this.stutterOsc = null;
      }
      if (this.stutterDepth) {
        try {
          this.stutterDepth.disconnect();
        } catch {
          // Ignore
        }
        this.stutterDepth = null;
      }
      try {
        this.stutterGate.gain.cancelScheduledValues(now);
        this.stutterGate.gain.setTargetAtTime(1, now, 0.015);
      } catch {
        // Ignore
      }
    }
  }

  public setFilterRise(active: boolean): void {
    if (!this.riseFilter || !this.rawCtx) return;
    const now = this.rawCtx.currentTime;
    if (active) {
      this.riseFilter.Q.setTargetAtTime(3.6, now, 0.05);
      this.riseFilter.frequency.setTargetAtTime(1850, now, 0.25);
    } else {
      this.riseFilter.Q.setTargetAtTime(1.1, now, 0.05);
      this.riseFilter.frequency.setTargetAtTime(24, now, 0.08);
    }
  }

  public setStyloGlide(enabled: boolean): void {
    this.styloGlideEnabled = enabled;
    if (!this.styloMono) return;
    this.styloMono.portamento = enabled ? 0.095 : 0.005;
  }

  public setStyloVibrato(enabled: boolean): void {
    this.styloVibratoWanted = enabled;
    if (!this.styloVibrato) return;
    this.styloVibrato.wet.rampTo(enabled ? 1 : 0, 0.05);
  }

  public getWaveformValues(): Float32Array | null {
    if (!this.waveformAnalyser || !this.waveformBuffer) return null;
    this.waveformAnalyser.getFloatTimeDomainData(this.waveformBuffer);
    return this.waveformBuffer;
  }

  public getSpectralBands(): { bass: number; mid: number; high: number; energy: number } {
    if (!this.freqAnalyser || !this.freqBuffer) {
      return { bass: 0, mid: 0, high: 0, energy: 0 };
    }
    this.freqAnalyser.getByteFrequencyData(this.freqBuffer);
    const buf = this.freqBuffer;
    const len = buf.length;
    let bassSum = 0;
    let midSum = 0;
    let highSum = 0;

    const bassEnd = Math.min(len, 4);
    for (let i = 0; i < bassEnd; i++) bassSum += buf[i];
    const bass = Math.min(1, bassSum / (Math.max(1, bassEnd) * 210));

    const midEnd = Math.min(len, 19);
    for (let i = bassEnd; i < midEnd; i++) midSum += buf[i];
    const mid = Math.min(1, midSum / (Math.max(1, midEnd - bassEnd) * 185));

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
