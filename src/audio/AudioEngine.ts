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
  // 80% = unity (1.0), 100% = ~1.28 (+2.1 dB)
  return Math.pow(clamped / 80, 1.15);
}

// Extended-range (4x headroom) linear-to-tanh studio soft-clipper curve.
// Input is scaled by 0.25 before WaveShaperNode so [-4.0, +4.0] (+12 dB overshoot!) maps cleanly inside [-1, +1]
// with ZERO hard-clipping corners. Signals <= 0.72 pass 100% linearly (zero distortion on clean piano/bass).
const SOFT_CLIP_MAX_INPUT = 4.0;
function createSoftClipCurve(samples = 4096): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const kneeStart = 0.72;
  const ceiling = 0.94;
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

interface TrackChannel {
  input: Tone.Gain;
  volumeGain: Tone.Gain;
  toneFilter: Tone.Filter | null;
  drive: Tone.Distortion | null;
  chorus: Tone.Chorus | null;
  chorusRunning: boolean;
  echo: Tone.FeedbackDelay | null;
  chainWired: boolean;
}

class KlaSynthAudioEngine {
  private graphReady = false;
  private contextConfigured = false;

  // Master signal chain (studio mastering: sub-cut -> filter -> rise -> stutter -> dry+reverb -> musical comp -> makeup -> soft-clip)
  private masterBus: Tone.Gain | null = null;
  private masterSubCut: Tone.Filter | null = null;
  private masterFilter: Tone.Filter | null = null;
  private riseFilter: Tone.Filter | null = null;
  private stutterGate: Tone.Gain | null = null;
  private stutterLfo: Tone.LFO | null = null;
  private reverbSendGain: Tone.Gain | null = null;
  private reverbHighpass: Tone.Filter | null = null;
  private masterReverb: Tone.Reverb | null = null;
  private masterComp: Tone.Compressor | null = null;
  private masterMakeUp: Tone.Gain | null = null;
  private masterLimiter: Tone.Compressor | null = null;
  private masterPreClip: Tone.Gain | null = null;
  private masterSoftClip: WaveShaperNode | null = null;
  private masterOut: Tone.Gain | null = null;
  private waveform: Tone.Waveform | null = null;
  private freqAnalyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private metroBus: Tone.Gain | null = null;

  // Master loudness boost (50% - 200%, default 140% so acoustic samples match YouTube loudness cleanly)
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
    // Clean, distortion-free studio range: 50% = 0.72x, 100% = 1.0x, 140% = 1.22x, 200% = 1.55x
    return 0.45 + (clamped / 100) * 0.55;
  }

  private safeVoiceTime(voiceKey: string, requestedTime?: number, minGapSec = 0.01): number {
    const floorNow = Tone.immediate() + 0.008;
    const base =
      requestedTime !== undefined && Number.isFinite(requestedTime)
        ? Math.max(requestedTime, floorNow)
        : Math.max(Tone.now(), floorNow);
    const prev = this.lastVoiceTime.get(voiceKey) ?? 0;
    const safe = Math.max(base, prev + minGapSec);
    this.lastVoiceTime.set(voiceKey, safe);
    return safe;
  }

  // Configure AudioContext BEFORE any Tone.start() or Tone.getTransport() call ever happens
  private configureContextOnce(): void {
    if (this.contextConfigured) return;
    this.contextConfigured = true;
    if (typeof navigator === 'undefined') return;
    const isDesktop = !/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const targetLookAhead = isDesktop ? 0.12 : 0.08;
    try {
      // 'playback' (desktop) / 'balanced' (mobile) prevents audio buffer underruns & crackling
      Tone.setContext(
        new Tone.Context({
          latencyHint: isDesktop ? 'playback' : 'balanced',
          lookAhead: targetLookAhead,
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
    this.releaseAllLive();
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

  private rewireChannel(channel: TrackChannel): void {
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
    nodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    });

    if (nodes.length === 0) {
      channel.input.connect(channel.volumeGain);
      channel.chainWired = false;
      return;
    }

    let prev: Tone.ToneAudioNode = channel.input;
    for (const node of nodes) {
      prev.connect(node);
      prev = node;
    }
    prev.connect(channel.volumeGain);
    channel.chainWired = true;
  }

  private applyChannelFx(channel: TrackChannel, fx: TrackFxSettings): void {
    let needsRewire = false;

    // 1. Tone lowpass filter (only created if user softens tone < 99)
    if (fx.tone < 99 && !channel.toneFilter) {
      channel.toneFilter = new Tone.Filter({
        type: 'lowpass',
        frequency: 18000,
        Q: 0.85,
        rolloff: -12,
      });
      needsRewire = true;
    }
    if (channel.toneFilter) {
      const toneNorm = Math.max(0, Math.min(1, fx.tone / 100));
      const freq = 460 * Math.pow(18000 / 460, toneNorm);
      channel.toneFilter.frequency.rampTo(freq, 0.05);
    }

    // 2. Warm analog Drive (only created when drive > 0, with 2x oversampling to prevent aliasing buzz)
    if (fx.drive > 0 && !channel.drive) {
      channel.drive = new Tone.Distortion({
        distortion: 0.34,
        oversample: '2x',
        wet: 0,
      });
      needsRewire = true;
    }
    if (channel.drive) {
      const driveNorm = Math.max(0, Math.min(1, fx.drive / 100));
      channel.drive.wet.rampTo(driveNorm * 0.58, 0.05);
    }

    // 3. Stereo Chorus (only created when chorus > 0; LFO started/stopped cleanly so idle tracks use 0 CPU)
    if (fx.chorus > 0 && !channel.chorus) {
      channel.chorus = new Tone.Chorus({
        frequency: 1.8,
        delayTime: 3.2,
        depth: 0.45,
        wet: 0,
      });
      needsRewire = true;
    }
    if (channel.chorus) {
      const chorusNorm = Math.max(0, Math.min(1, fx.chorus / 100));
      channel.chorus.wet.rampTo(chorusNorm * 0.55, 0.05);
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
        feedback: 0.3,
        wet: 0,
      });
      needsRewire = true;
    }
    if (channel.echo) {
      const echoNorm = Math.max(0, Math.min(1, fx.echo / 100));
      channel.echo.wet.rampTo(echoNorm * 0.44, 0.05);
      channel.echo.feedback.rampTo(0.18 + echoNorm * 0.3, 0.05);
    }

    if (needsRewire) {
      this.rewireChannel(channel);
    }
  }

  private getTrackGain(id: InstrumentId): Tone.Gain {
    if (!this.graphReady) this.initMasterGraph();
    const existing = this.trackChannels.get(id);
    if (existing) return existing.input;

    const initialPercent = this.trackVolumeLevels.get(id) ?? 80;
    const initialFx: TrackFxSettings = this.trackFxSettings.get(id) ?? {
      echo: 0,
      chorus: 0,
      drive: 0,
      tone: 100,
    };

    const input = new Tone.Gain(1);
    const volumeGain = new Tone.Gain(percentToGain(initialPercent));

    input.connect(volumeGain);
    if (this.masterBus) {
      volumeGain.connect(this.masterBus);
    }

    const channel: TrackChannel = {
      input,
      volumeGain,
      toneFilter: null,
      drive: null,
      chorus: null,
      chorusRunning: false,
      echo: null,
      chainWired: false,
    };
    this.applyChannelFx(channel, initialFx);
    this.trackChannels.set(id, channel);
    return input;
  }

  public setTrackVolume(id: InstrumentId, percent: number): void {
    const clamped = Math.max(0, Math.min(100, percent));
    this.trackVolumeLevels.set(id, clamped);
    const channel = this.trackChannels.get(id);
    if (channel) {
      channel.volumeGain.gain.rampTo(percentToGain(clamped), 0.04);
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
      this.applyChannelFx(channel, clean);
    }
  }

  private initMasterGraph(): void {
    if (this.graphReady) return;
    this.configureContextOnce();
    this.graphReady = true;

    const rawCtx = Tone.getContext().rawContext as AudioContext;

    // Clean summing headroom (-2.85 dB) + 32Hz sub-sonic filter (prevents speaker-crackling DC/sub buildup across stacked tracks)
    this.masterBus = new Tone.Gain(0.72);
    this.masterSubCut = new Tone.Filter({
      type: 'highpass',
      frequency: 32,
      Q: 0.7,
      rolloff: -12,
    });
    this.masterFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 18000,
      Q: 0.9,
      rolloff: -12,
    });
    this.riseFilter = new Tone.Filter({
      type: 'highpass',
      frequency: 24,
      Q: 1.4,
      rolloff: -12,
    });
    this.stutterGate = new Tone.Gain(1);
    this.stutterLfo = new Tone.LFO({
      frequency: '16n',
      type: 'square',
      min: 0.06,
      max: 1,
    });

    // Parallel Abbey-Road style reverb send (keeps dry signal 100% loud & clear, cuts bass mud <220Hz from reverb)
    this.reverbSendGain = new Tone.Gain(0.24);
    this.reverbHighpass = new Tone.Filter({
      type: 'highpass',
      frequency: 220,
      rolloff: -12,
    });
    this.masterReverb = new Tone.Reverb({
      decay: 1.5,
      preDelay: 0.015,
      wet: 1,
    });

    // Gentle musical glue compressor (220ms release = ZERO bass-wave crackling or pumping)
    this.masterComp = new Tone.Compressor({
      threshold: -15,
      ratio: 3.0,
      attack: 0.015,
      release: 0.22,
      knee: 16,
    });

    // Clean calibrated makeup gain controlled by user's Master Volume
    const initialMakeUp = this.computeMasterMakeUpGain(this.masterVolumePercent);
    this.masterMakeUp = new Tone.Gain(initialMakeUp);

    // Transparent peak safety limiter to catch simultaneous chord + bass + kick transients before clipping
    this.masterLimiter = new Tone.Compressor({
      threshold: -2.5,
      ratio: 14,
      attack: 0.004,
      release: 0.14,
      knee: 6,
    });

    // 4x-headroom linear-to-tanh soft-clipper: 100% distortion-free below 0.72, silky cap at +/-0.94 up to +12 dB overshoot
    this.masterPreClip = new Tone.Gain(1 / SOFT_CLIP_MAX_INPUT);
    const softClip = rawCtx.createWaveShaper();
    softClip.curve = createSoftClipCurve();
    softClip.oversample = 'none';
    this.masterSoftClip = softClip;

    this.masterOut = new Tone.Gain(1.0);
    this.waveform = new Tone.Waveform(64);
    const analyser = rawCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.88;
    this.freqAnalyser = analyser;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // Wire dry path: masterBus -> subCut -> masterFilter -> riseFilter -> stutterGate -> masterComp
    this.masterBus.chain(
      this.masterSubCut,
      this.masterFilter,
      this.riseFilter,
      this.stutterGate,
      this.masterComp
    );
    // Wire parallel reverb send: stutterGate -> reverbSendGain -> reverbHighpass -> masterReverb -> masterComp
    this.stutterGate.chain(this.reverbSendGain, this.reverbHighpass, this.masterReverb, this.masterComp);

    // Wire mastering output: masterComp -> masterMakeUp -> masterLimiter -> masterPreClip -> masterSoftClip -> masterOut
    this.masterComp.chain(this.masterMakeUp, this.masterLimiter, this.masterPreClip);
    Tone.connect(this.masterPreClip, softClip);
    Tone.connect(softClip, this.masterOut);

    // Tap waveform & FFT analyser in parallel so analysis can never interfere with main speaker output
    this.masterOut.connect(this.waveform);
    Tone.connect(this.masterOut, analyser);

    // Crisp metronome click (bypasses masterOut so WAV export stays clean)
    this.metroBus = new Tone.Gain(1);
    this.metroSynth = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 },
    }).connect(this.metroBus);
    this.metroSynth.volume.value = -8;

    this.applyOutputRouting();

    // Stylophone authentic analog voice routed through its dedicated track gain (vibrato starts OFF until played)
    const styloBus = this.getTrackGain('stylophone');
    this.styloVibrato = new Tone.Vibrato({ frequency: 5.6, depth: 0.22, wet: 0 });
    const styloNasal = new Tone.Filter({ type: 'peaking', frequency: 1750, Q: 2.2, gain: 5 });
    const styloCut = new Tone.Filter({ type: 'lowpass', frequency: 3900, Q: 1.0 });
    this.styloVibrato.chain(styloNasal, styloCut, styloBus);

    this.styloMono = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.003, decay: 0.002, sustain: 1.0, release: 0.012 },
      filter: { type: 'lowpass', frequency: 3200, Q: 1.6 },
      filterEnvelope: {
        attack: 0.003,
        decay: 0.008,
        sustain: 0.95,
        release: 0.01,
        baseFrequency: 1400,
        octaves: 1.4,
      },
      portamento: 0.055,
    }).connect(this.styloVibrato);
    this.styloMono.volume.value = -6;

    this.styloPoly = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.004, decay: 0.006, sustain: 0.9, release: 0.016 },
    }).connect(this.styloVibrato);
    this.styloPoly.volume.value = -10;

    // Instant fallbacks while any remote sample pack is downloading
    this.fallbackPluck = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 1.5,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.006, decay: 0.7, sustain: 0.16, release: 0.2 },
    }).connect(this.masterBus);
    this.fallbackPluck.volume.value = -3;

    this.fallbackSustain = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.04, decay: 0.15, sustain: 0.75, release: 0.16 },
    });
    const fbLp = new Tone.Filter({ type: 'lowpass', frequency: 1900 }).connect(this.masterBus);
    this.fallbackSustain.connect(fbLp);
    this.fallbackSustain.volume.value = -6;

    const drumTrackGain = this.getTrackGain('drums');
    const drumBus = new Tone.Gain(0.95).connect(drumTrackGain);
    this.fbKick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 5.5,
      envelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.18 },
    }).connect(drumBus);
    this.fbKick.volume.value = -4;
    this.fbSnare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.15, sustain: 0 },
    }).connect(drumBus);
    this.fbSnare.volume.value = -6;
    this.fbHat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.07, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 28,
      resonance: 4000,
      octaves: 1.4,
    }).connect(drumBus);
    this.fbHat.volume.value = -15;
    this.fbClap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.005, decay: 0.14, sustain: 0 },
    }).connect(drumBus);
    this.fbClap.volume.value = -6;
    this.fbTom = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 3,
      envelope: { attack: 0.002, decay: 0.22, sustain: 0, release: 0.15 },
    }).connect(drumBus);
    this.fbTom.volume.value = -5;

    // Club Techno Boum-Boum — cleanly gain-staged so it hits punchy WITHOUT clipping or drowning Piano/Accordion/Violin
    const technoTrackGain = this.getTrackGain('techno_kick');
    const technoBus = new Tone.Gain(0.72).connect(technoTrackGain);

    // 1. Classic TR-909 Club Kick + crisp transient click
    const kick909Eq = new Tone.Filter({ type: 'peaking', frequency: 64, Q: 1.2, gain: 2.5 }).connect(technoBus);
    this.techKick909 = new Tone.MembraneSynth({
      pitchDecay: 0.055,
      octaves: 5.8,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.003, decay: 0.28, sustain: 0.01, release: 0.1 },
    }).connect(kick909Eq);
    this.techKick909.volume.value = -4.5;

    const clickHp = new Tone.Filter({ type: 'bandpass', frequency: 2400, Q: 1.4 }).connect(technoBus);
    this.techKickClick = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.014, sustain: 0 },
    }).connect(clickHp);
    this.techKickClick.volume.value = -13;

    // 2. Hard Rave / Berlin Warehouse Warm Distorted Kick (followed by 1850Hz lowpass so oversample='none' stays clean & ultra-light CPU)
    const hardDist = new Tone.Distortion({ distortion: 0.36, oversample: 'none', wet: 0.55 });
    const hardLp = new Tone.Filter({ type: 'lowpass', frequency: 1850, Q: 1.0 });
    hardDist.chain(hardLp, technoBus);
    this.techHardKick = new Tone.MembraneSynth({
      pitchDecay: 0.068,
      octaves: 6.2,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.003, decay: 0.32, sustain: 0.03, release: 0.12 },
    }).connect(hardDist);
    this.techHardKick.volume.value = -5.5;

    // 3. Deep Club Sub-Bass Boom
    this.techSubBass = new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 2.0,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.006, decay: 0.44, sustain: 0.06, release: 0.18 },
    }).connect(technoBus);
    this.techSubBass.volume.value = -5;

    // 4. Dark Berlin Techno Rolling Sub Rumble (lowpass 165Hz removes all upper aliasing, oversample='none' saves audio CPU)
    const rumbleLp = new Tone.Filter({ type: 'lowpass', frequency: 165, Q: 1.6 });
    const rumbleDist = new Tone.Distortion({ distortion: 0.22, oversample: 'none', wet: 0.35 });
    rumbleDist.chain(rumbleLp, technoBus);
    this.techRumble = new Tone.NoiseSynth({
      noise: { type: 'brown' },
      envelope: { attack: 0.02, decay: 0.22, sustain: 0.05, release: 0.1 },
    }).connect(rumbleDist);
    this.techRumble.volume.value = -4;

    // 5. Snappy 909 Club Clap
    const clapBp = new Tone.Filter({ type: 'bandpass', frequency: 1250, Q: 1.1 }).connect(technoBus);
    this.techClap909 = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.003, decay: 0.15, sustain: 0 },
    }).connect(clapBp);
    this.techClap909.volume.value = -6;

    // 6. Classic Off-Beat Techno Open Hi-Hat
    const hatHp = new Tone.Filter({ type: 'highpass', frequency: 6800 }).connect(technoBus);
    this.techHatOff = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.15, release: 0.04 },
      harmonicity: 5.4,
      modulationIndex: 30,
      resonance: 4600,
      octaves: 1.4,
    }).connect(hatHp);
    this.techHatOff.volume.value = -12;

    // 7. Driving 909 Metallic Ride Cymbal
    this.techRide909 = new Tone.MetalSynth({
      envelope: { attack: 0.002, decay: 0.26, release: 0.07 },
      harmonicity: 3.9,
      modulationIndex: 26,
      resonance: 5400,
      octaves: 1.2,
    }).connect(hatHp);
    this.techRide909.volume.value = -13;

    // 8. Squelchy 303 Acid Zap / Laser Hit
    this.techAcidZap = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.003, decay: 0.17, sustain: 0, release: 0.05 },
      filter: { type: 'lowpass', frequency: 320, Q: 9 },
      filterEnvelope: {
        attack: 0.004,
        decay: 0.15,
        sustain: 0,
        release: 0.05,
        baseFrequency: 240,
        octaves: 4.2,
      },
    }).connect(technoBus);
    this.techAcidZap.volume.value = -7;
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
      const drumBus = new Tone.Gain(0.95).connect(trackGain);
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
        fadeIn: 0.002,
        fadeOut: 0.008,
        onload: () => {
          this.sampleStatus.drums = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.drums = 'fallback';
          this.emitStatus();
        },
      }).connect(drumBus);
      this.drumPlayers.volume.value = -1.5;
      return;
    }

    if (this.samplers.has(id)) return;

    const cfg = getInstrumentById(id);
    this.sampleStatus[id] = 'loading';
    this.emitStatus();

    // 1. Real Salamander Grand Piano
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
        release: cfg.release ?? 1.2,
        onload: () => {
          this.sampleStatus.piano = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.piano = 'fallback';
          this.emitStatus();
        },
      }).connect(trackGain);
      // Balanced studio headroom so chords + bass + drums stack cleanly with zero distortion
      sampler.volume.value = (cfg.volumeDb ?? -2) + 2.5;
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
        release: cfg.release ?? 0.85,
        onload: () => {
          this.sampleStatus.ukulele = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.ukulele = 'fallback';
          this.emitStatus();
        },
      }).connect(trackGain);
      sampler.volume.value = (cfg.volumeDb ?? 1) + 1.0;
      this.samplers.set(id, sampler);
      return;
    }

    // 3. All Studio MusyngKite SoundFont instruments (balanced +2 dB headroom for clean multi-track mixing)
    if (cfg.soundfont) {
      const sampler = new Tone.Sampler({
        urls: SOUNDFONT_NOTE_MAP,
        baseUrl: `${MUSYNGKITE_BASE}${cfg.soundfont}-mp3/`,
        release: cfg.release ?? 0.8,
        onload: () => {
          this.sampleStatus[id] = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus[id] = 'fallback';
          this.emitStatus();
        },
      }).connect(trackGain);
      sampler.volume.value = (cfg.volumeDb ?? -2) + 2.0;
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
    const normGain = peak > 0.001 ? Math.min(8, 0.9 / peak) : 1;
    const fadeSamples = Math.min(Math.round(sr * 0.005), Math.floor(outLen / 6));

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
        const val = Math.max(-0.98, Math.min(0.98, rawSample * env));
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
    const effect: SampleEffectPreset = opts?.effect ?? 'normal';
    const buffer =
      effect === 'reverse'
        ? (this.customReversedBuffers.get(slotId) ?? this.customBuffers.get(slotId))
        : this.customBuffers.get(slotId);
    if (!buffer || !buffer.loaded) return false;

    const samplerBus = this.getTrackGain('sampler');
    const t = time ?? Tone.now();
    const clipPitch = opts?.pitch ?? 1;
    const effectRate =
      effect === 'deep' ? 0.72 : effect === 'chipmunk' ? 1.45 : 1;
    const finalRate = Math.max(0.35, Math.min(2.4, playbackRate * clipPitch * effectRate));
    const clipGain = Math.max(0.05, Math.min(1.6, (opts?.gain ?? 100) / 100));

    try {
      const cleanupNodes: Array<{ dispose: () => void }> = [];
      const src = new Tone.ToneBufferSource({
        url: buffer,
        playbackRate: finalRate,
      });
      const outGain = new Tone.Gain(clipGain).connect(samplerBus);
      cleanupNodes.push(src, outGain);

      let tailDelayMs = 200;

      if (effect === 'radio') {
        const bp = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 1.6 });
        const grit = new Tone.Distortion({ distortion: 0.42, wet: 0.55 });
        src.chain(bp, grit, outGain);
        cleanupNodes.push(bp, grit);
      } else if (effect === 'robot') {
        const vib = new Tone.Vibrato({ frequency: 38, depth: 0.55, wet: 0.9 });
        const bp = new Tone.Filter({ type: 'peaking', frequency: 1600, Q: 3.2, gain: 7 });
        src.chain(vib, bp, outGain);
        cleanupNodes.push(vib, bp);
      } else if (effect === 'echo') {
        const hp = new Tone.Filter({ type: 'highpass', frequency: 85 });
        const delay = new Tone.FeedbackDelay({
          delayTime: this.computeEchoDelaySec(this.currentBpm),
          feedback: 0.44,
          wet: 0.46,
        });
        src.chain(hp, delay, outGain);
        cleanupNodes.push(hp, delay);
        tailDelayMs = 1800;
      } else if (effect === 'deep') {
        const lowBoost = new Tone.Filter({ type: 'lowshelf', frequency: 240, gain: 6 });
        src.chain(lowBoost, outGain);
        cleanupNodes.push(lowBoost);
      } else {
        // Normal / Chipmunk / Reverse: clean studio de-rumble + voice clarity boost
        const hp = new Tone.Filter({ type: 'highpass', frequency: 80 });
        const clarity = new Tone.Filter({ type: 'peaking', frequency: 3100, Q: 1.1, gain: 2.8 });
        src.chain(hp, clarity, outGain);
        cleanupNodes.push(hp, clarity);
      }

      src.onended = () => {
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
    const t = time ?? Tone.now();
    const targetNote = applyOffset ? this.applyInstrumentOctave(instrument, note) : note;

    try {
      if (instrument === 'stylophone') {
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        this.styloPoly?.triggerAttackRelease(targetNote, duration, t, velocity * 0.9);
        return;
      }

      const sampler = this.samplers.get(instrument);
      if (sampler && sampler.loaded) {
        sampler.triggerAttackRelease(targetNote, duration, t, velocity);
        return;
      }

      const cfg = getInstrumentById(instrument);
      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttackRelease(targetNote, duration, t, velocity * 0.7);
      } else {
        this.fallbackPluck?.triggerAttackRelease(targetNote, duration, t, velocity * 0.75);
      }
    } catch {
      try {
        this.fallbackPluck?.triggerAttackRelease(targetNote, duration, Tone.now() + 0.02, velocity * 0.72);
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
    const cfg = getInstrumentById(instrument);
    const targetNote = this.applyInstrumentOctave(instrument, note);

    this.releaseLiveKey(keyId);

    try {
      if (instrument === 'stylophone') {
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        const attackAt = Math.max(now, this.lastStyloMonoAttackTime + 0.006);
        this.lastStyloMonoAttackTime = attackAt;
        this.styloMono?.triggerAttack(targetNote, attackAt, velocity);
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
        sampler.triggerAttack(targetNote, now, velocity);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'none',
          attackTime: now,
        });
        return targetNote;
      }

      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttack(targetNote, now, velocity * 0.7);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'sustain',
          attackTime: now,
        });
      } else {
        this.fallbackPluck?.triggerAttack(targetNote, now, velocity * 0.75);
        this.heldNotes.set(keyId, {
          instrument,
          notes: [targetNote],
          fallback: 'pluck',
          attackTime: now,
        });
      }
    } catch {
      try {
        const retryAt = Tone.now() + 0.015;
        this.fallbackPluck?.triggerAttackRelease(targetNote, '4n', retryAt, velocity * 0.72);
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
    const cfg = getInstrumentById(instrument);
    const targetNotes = notes.map((n) => this.applyInstrumentOctave(instrument, n));

    this.releaseLiveKey(keyId);

    try {
      if (instrument === 'stylophone') {
        if (this.styloVibrato && this.styloVibratoWanted) {
          this.styloVibrato.wet.value = 1;
        }
        this.styloPoly?.triggerAttack(targetNotes, now, velocity * 0.75);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'none',
          attackTime: now,
        });
        return targetNotes;
      }

      const sampler = this.samplers.get(instrument);
      const strum = Math.min(0.015, cfg.strumDelay ?? 0.006);
      if (sampler && sampler.loaded) {
        targetNotes.forEach((n, i) =>
          sampler.triggerAttack(n, now + i * strum, Math.max(0.58, velocity - i * 0.03))
        );
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'none',
          attackTime: now + targetNotes.length * strum,
        });
        return targetNotes;
      }

      if (cfg.sustained) {
        this.fallbackSustain?.triggerAttack(targetNotes, now, velocity * 0.65);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'sustain',
          attackTime: now,
        });
      } else {
        this.fallbackPluck?.triggerAttack(targetNotes, now, velocity * 0.7);
        this.heldNotes.set(keyId, {
          instrument,
          notes: targetNotes,
          fallback: 'pluck',
          attackTime: now,
        });
      }
    } catch {
      try {
        this.fallbackPluck?.triggerAttackRelease(targetNotes, '2n', Tone.now() + 0.015, velocity * 0.68);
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
    const baseTime = time ?? Tone.now();
    const cfg = getInstrumentById(instrument);
    const targetNotes = applyOffset
      ? notes.map((n) => this.applyInstrumentOctave(instrument, n))
      : notes;

    if (instrument === 'stylophone') {
      this.styloPoly?.triggerAttackRelease(targetNotes, duration, baseTime, velocity * 0.75);
      return;
    }

    const strumDelay = cfg.strumDelay ?? 0;

    targetNotes.forEach((n, idx) => {
      const noteTime = baseTime + idx * strumDelay;
      const vel = Math.max(0.58, velocity - idx * 0.03);
      this.triggerNote(instrument, n, duration, noteTime, vel, false);
    });
  }

  public triggerDrum(pad: DrumPadId, time?: number): void {
    if (!this.graphReady) this.initMasterGraph();
    this.loadInstrument('drums');

    if (this.sampleStatus.drums === 'ready' && this.drumPlayers?.loaded && this.drumPlayers.has(pad)) {
      try {
        const t = this.safeVoiceTime(`drum-sample-${pad}`, time, 0.012);
        this.drumPlayers.player(pad).start(t);
        return;
      } catch {
        // Fallback below if scheduling overlap occurs
      }
    }

    try {
      switch (pad) {
        case 'kick':
          this.fbKick?.triggerAttackRelease('C1', '8n', this.safeVoiceTime('fbKick', time, 0.014));
          break;
        case 'snare':
          this.fbSnare?.triggerAttackRelease('16n', this.safeVoiceTime('fbSnare', time, 0.014));
          break;
        case 'hihat':
          this.fbHat?.triggerAttackRelease('C6', '32n', this.safeVoiceTime('fbHat', time, 0.012));
          break;
        case 'openhat':
          this.fbHat?.triggerAttackRelease('C6', '8n', this.safeVoiceTime('fbHat', time, 0.012));
          break;
        case 'clap':
          this.fbClap?.triggerAttackRelease('16n', this.safeVoiceTime('fbClap', time, 0.014));
          break;
        case 'tomLow':
          this.fbTom?.triggerAttackRelease('G2', '8n', this.safeVoiceTime('fbTom', time, 0.014));
          break;
        case 'tomMid':
          this.fbTom?.triggerAttackRelease('C3', '8n', this.safeVoiceTime('fbTom', time, 0.014));
          break;
        case 'perc':
          this.fbTom?.triggerAttackRelease('G3', '16n', this.safeVoiceTime('fbTom', time, 0.014));
          break;
      }
    } catch {
      // Ignore transient WebAudio scheduling conflict
    }
  }

  public triggerTechno(pad: TechnoPadId, time?: number): void {
    if (!this.graphReady) this.initMasterGraph();

    try {
      switch (pad) {
        case 'kick909': {
          const tKick = this.safeVoiceTime('techKick909', time, 0.014);
          this.techKick909?.triggerAttackRelease('C1', '8n', tKick, 0.92);
          const tClick = this.safeVoiceTime('techKickClick', tKick, 0.012);
          this.techKickClick?.triggerAttackRelease('32n', tClick, 0.48);
          break;
        }
        case 'hardkick': {
          const tHard = this.safeVoiceTime('techHardKick', time, 0.014);
          this.techHardKick?.triggerAttackRelease('A#0', '8n', tHard, 0.94);
          const tClick = this.safeVoiceTime('techKickClick', tHard, 0.012);
          this.techKickClick?.triggerAttackRelease('32n', tClick, 0.65);
          break;
        }
        case 'subbass':
          this.techSubBass?.triggerAttackRelease('G0', '4n', this.safeVoiceTime('techSubBass', time, 0.016), 0.9);
          break;
        case 'rumble':
          this.techRumble?.triggerAttackRelease('8n', this.safeVoiceTime('techRumble', time, 0.016), 0.8);
          break;
        case 'clap909':
          this.techClap909?.triggerAttackRelease('16n', this.safeVoiceTime('techClap909', time, 0.014), 0.86);
          break;
        case 'hatoff':
          this.techHatOff?.triggerAttackRelease('C6', '8n', this.safeVoiceTime('techHatOff', time, 0.012), 0.68);
          break;
        case 'ride909':
          this.techRide909?.triggerAttackRelease('G5', '8n', this.safeVoiceTime('techRide909', time, 0.012), 0.62);
          break;
        case 'acidzap':
          this.techAcidZap?.triggerAttackRelease('E2', '16n', this.safeVoiceTime('techAcidZap', time, 0.014), 0.85);
          break;
      }
    } catch {
      // Ignore transient WebAudio scheduling conflict
    }
  }

  public triggerMetronome(isDownbeat: boolean, time?: number): void {
    if (!this.metroSynth || this.isCapturingWav) return;
    try {
      const t = this.safeVoiceTime('metroSynth', time, 0.012);
      this.metroSynth.triggerAttackRelease(isDownbeat ? 'G5' : 'C5', '32n', t, isDownbeat ? 0.56 : 0.26);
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
    const send = Math.max(0, Math.min(0.62, (percent / 100) * 0.62));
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
