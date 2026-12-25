import * as Tone from 'tone';
import { getInstrumentById, INSTRUMENTS, transposeNote } from '../data/musicTheory';
import { CustomSampleId, DrumPadId, InstrumentId } from '../types/music';
import { encodeStereoPcmToWav } from '../utils/wavExport';

export type SampleLoadState = 'idle' | 'loading' | 'ready' | 'fallback';
export type SampleStatusMap = Record<InstrumentId, SampleLoadState>;
type StatusListener = (status: SampleStatusMap) => void;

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
    map[inst.id] = inst.id === 'stylophone' || inst.id === 'sampler' ? 'ready' : 'idle';
  }
  return map;
}

function percentToGain(percent: number): number {
  const clamped = Math.max(0, Math.min(100, percent));
  if (clamped === 0) return 0;
  // 80% = unity (1.0), 100% = ~1.35 (+2.6 dB)
  return Math.pow(clamped / 80, 1.35);
}

class KlaSynthAudioEngine {
  private graphReady = false;

  // Master signal chain
  private masterBus: Tone.Gain | null = null;
  private masterFilter: Tone.Filter | null = null;
  private riseFilter: Tone.Filter | null = null;
  private stutterGate: Tone.Gain | null = null;
  private stutterLfo: Tone.LFO | null = null;
  private masterReverb: Tone.Reverb | null = null;
  private masterLimiter: Tone.Limiter | null = null;
  private waveform: Tone.Waveform | null = null;

  // Per-instrument independent volume channels
  private trackGains = new Map<InstrumentId, Tone.Gain>();
  private trackVolumeLevels = new Map<InstrumentId, number>();

  // Dynamic on-demand real instrument samplers
  private samplers = new Map<InstrumentId, Tone.Sampler>();
  private drumPlayers: Tone.Players | null = null;

  // User-recorded & imported custom sound clips (up to 8 pads)
  private customBuffers = new Map<CustomSampleId, Tone.ToneAudioBuffer>();

  // Authentic Retro Stylophone (pure Tone.js sawtooth + nasal resonance + vibrato + portamento)
  private styloMono: Tone.MonoSynth | null = null;
  private styloPoly: Tone.PolySynth | null = null;
  private styloVibrato: Tone.Vibrato | null = null;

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

  // Track currently held live notes per key code so sustained voices hold cleanly and never stick
  private heldNotes = new Map<string, { instrument: InstrumentId; notes: string[] }>();

  // WAV capture state
  private captureNode: ScriptProcessorNode | null = null;
  private captureMuteGain: GainNode | null = null;
  private captureLeft: Float32Array[] = [];
  private captureRight: Float32Array[] = [];
  private captureSampleRate = 44100;
  private isCapturingWav = false;

  private sampleStatus: SampleStatusMap = createInitialStatus();
  private statusListeners = new Set<StatusListener>();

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

  public async ensureStarted(): Promise<void> {
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }
    if (!this.graphReady) {
      this.initMasterGraph();
    }
  }

  public preloadInstruments(ids: InstrumentId[]): void {
    if (!this.graphReady) {
      this.initMasterGraph();
    }
    ids.forEach((id) => this.loadInstrument(id));
  }

  private getTrackGain(id: InstrumentId): Tone.Gain {
    if (!this.graphReady) this.initMasterGraph();
    const existing = this.trackGains.get(id);
    if (existing) return existing;

    const initialPercent = this.trackVolumeLevels.get(id) ?? 80;
    const gain = new Tone.Gain(percentToGain(initialPercent));
    if (this.masterBus) {
      gain.connect(this.masterBus);
    }
    this.trackGains.set(id, gain);
    return gain;
  }

  public setTrackVolume(id: InstrumentId, percent: number): void {
    const clamped = Math.max(0, Math.min(100, percent));
    this.trackVolumeLevels.set(id, clamped);
    const gainNode = this.trackGains.get(id);
    if (gainNode) {
      gainNode.gain.rampTo(percentToGain(clamped), 0.04);
    }
  }

  private initMasterGraph(): void {
    if (this.graphReady) return;
    this.graphReady = true;

    this.masterBus = new Tone.Gain(0.95);
    this.masterFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 18000,
      Q: 1.1,
      rolloff: -24,
    });
    this.riseFilter = new Tone.Filter({
      type: 'highpass',
      frequency: 24,
      Q: 2.0,
      rolloff: -12,
    });
    this.stutterGate = new Tone.Gain(1);
    this.stutterLfo = new Tone.LFO({
      frequency: '16n',
      type: 'square',
      min: 0.06,
      max: 1,
    });

    this.masterReverb = new Tone.Reverb({
      decay: 2.6,
      preDelay: 0.018,
      wet: 0.28,
    });
    this.masterLimiter = new Tone.Limiter(-1.5);
    this.waveform = new Tone.Waveform(64);

    this.masterBus.chain(
      this.masterFilter,
      this.riseFilter,
      this.stutterGate,
      this.masterReverb,
      this.masterLimiter,
      this.waveform,
      Tone.getDestination()
    );

    // Crisp metronome click (bypasses masterLimiter so WAV export stays clean)
    this.metroSynth = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 },
    }).toDestination();
    this.metroSynth.volume.value = -10;

    // Stylophone authentic analog voice routed through its dedicated track gain
    const styloBus = this.getTrackGain('stylophone');
    this.styloVibrato = new Tone.Vibrato({ frequency: 5.6, depth: 0.22, wet: 1 });
    const styloNasal = new Tone.Filter({ type: 'peaking', frequency: 1750, Q: 2.6, gain: 7 });
    const styloCut = new Tone.Filter({ type: 'lowpass', frequency: 3900, Q: 1.2 });
    this.styloVibrato.chain(styloNasal, styloCut, styloBus);

    this.styloMono = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.008, decay: 0.08, sustain: 0.85, release: 0.14 },
      filter: { type: 'lowpass', frequency: 3200, Q: 1.8 },
      filterEnvelope: {
        attack: 0.005,
        decay: 0.1,
        sustain: 0.9,
        release: 0.12,
        baseFrequency: 1200,
        octaves: 1.5,
      },
      portamento: 0.085,
    }).connect(this.styloVibrato);
    this.styloMono.volume.value = -8;

    this.styloPoly = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.012, decay: 0.15, sustain: 0.65, release: 0.24 },
    }).connect(this.styloVibrato);
    this.styloPoly.volume.value = -13;

    // Instant fallbacks while any remote sample pack is downloading
    this.fallbackPluck = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 1.6,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.006, decay: 0.7, sustain: 0.12, release: 0.6 },
    }).connect(this.masterBus);
    this.fallbackPluck.volume.value = -10;

    this.fallbackSustain = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.09, decay: 0.2, sustain: 0.7, release: 0.65 },
    });
    const fbLp = new Tone.Filter({ type: 'lowpass', frequency: 1900 }).connect(this.masterBus);
    this.fallbackSustain.connect(fbLp);
    this.fallbackSustain.volume.value = -14;

    const drumTrackGain = this.getTrackGain('drums');
    const drumBus = new Tone.Gain(1.1).connect(drumTrackGain);
    this.fbKick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 6,
      envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.2 },
    }).connect(drumBus);
    this.fbSnare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.16, sustain: 0 },
    }).connect(drumBus);
    this.fbHat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.07, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 32,
      resonance: 4000,
      octaves: 1.5,
    }).connect(drumBus);
    this.fbHat.volume.value = -14;
    this.fbClap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.005, decay: 0.14, sustain: 0 },
    }).connect(drumBus);
    this.fbTom = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 3,
      envelope: { attack: 0.002, decay: 0.22, sustain: 0, release: 0.15 },
    }).connect(drumBus);
  }

  public loadInstrument(id: InstrumentId): void {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterBus) return;
    if (id === 'stylophone' || id === 'sampler') {
      this.sampleStatus[id] = 'ready';
      return;
    }

    const trackGain = this.getTrackGain(id);

    if (id === 'drums') {
      if (this.drumPlayers) return;
      this.sampleStatus.drums = 'loading';
      this.emitStatus();
      const drumBus = new Tone.Gain(1.15).connect(trackGain);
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
        onload: () => {
          this.sampleStatus.drums = 'ready';
          this.emitStatus();
        },
        onerror: () => {
          this.sampleStatus.drums = 'fallback';
          this.emitStatus();
        },
      }).connect(drumBus);
      this.drumPlayers.volume.value = -1;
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
      sampler.volume.value = cfg.volumeDb ?? -2;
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
      sampler.volume.value = cfg.volumeDb ?? 1;
      this.samplers.set(id, sampler);
      return;
    }

    // 3. All Studio MusyngKite SoundFont instruments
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
      sampler.volume.value = cfg.volumeDb ?? -2;
      this.samplers.set(id, sampler);
    }
  }

  // ---- Custom Sound Effects / Audio Clips ----
  public async loadCustomSampleFromBlob(slotId: CustomSampleId, blob: Blob): Promise<number> {
    if (!this.graphReady) this.initMasterGraph();
    const arrayBuffer = await blob.arrayBuffer();
    const rawCtx = Tone.getContext().rawContext as AudioContext;
    const decoded = await rawCtx.decodeAudioData(arrayBuffer.slice(0));
    const toneBuffer = new Tone.ToneAudioBuffer(decoded);
    const prev = this.customBuffers.get(slotId);
    if (prev) prev.dispose();
    this.customBuffers.set(slotId, toneBuffer);
    return decoded.duration;
  }

  public removeCustomSample(slotId: CustomSampleId): void {
    const prev = this.customBuffers.get(slotId);
    if (prev) {
      prev.dispose();
      this.customBuffers.delete(slotId);
    }
  }

  public hasCustomSample(slotId: CustomSampleId): boolean {
    return this.customBuffers.has(slotId);
  }

  public triggerCustomSample(
    slotId: CustomSampleId,
    time?: number,
    playbackRate = 1
  ): boolean {
    if (!this.graphReady) this.initMasterGraph();
    const buffer = this.customBuffers.get(slotId);
    if (!buffer || !buffer.loaded) return false;

    const samplerBus = this.getTrackGain('sampler');
    const t = time ?? Tone.now();
    try {
      const src = new Tone.ToneBufferSource({
        url: buffer,
        playbackRate,
      }).connect(samplerBus);
      src.onended = () => {
        try {
          src.dispose();
        } catch {
          // Ignore
        }
      };
      src.start(t);
      return true;
    } catch {
      return false;
    }
  }

  // ---- WAV Live Loop Capture ----
  public startWavCapture(): void {
    if (!this.graphReady) this.initMasterGraph();
    if (!this.masterLimiter || this.isCapturingWav) return;

    const rawCtx = Tone.getContext().rawContext as AudioContext;
    this.captureSampleRate = rawCtx.sampleRate;
    this.captureLeft = [];
    this.captureRight = [];

    const processor = rawCtx.createScriptProcessor(4096, 2, 2);
    const silentGain = rawCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      if (!this.isCapturingWav) return;
      const inL = ev.inputBuffer.getChannelData(0);
      const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
      this.captureLeft.push(new Float32Array(inL));
      this.captureRight.push(new Float32Array(inR));
    };

    // Tap right after masterLimiter (so reverb/filter/limiter are included, metronome excluded)
    Tone.connect(this.masterLimiter, processor);
    processor.connect(silentGain);
    silentGain.connect(rawCtx.destination);

    this.captureNode = processor;
    this.captureMuteGain = silentGain;
    this.isCapturingWav = true;
  }

  public stopWavCapture(): Blob {
    this.isCapturingWav = false;
    if (this.captureNode && this.masterLimiter) {
      try {
        Tone.disconnect(this.masterLimiter, this.captureNode);
      } catch {
        // Ignore
      }
      try {
        this.captureNode.disconnect();
      } catch {
        // Ignore
      }
    }
    if (this.captureMuteGain) {
      try {
        this.captureMuteGain.disconnect();
      } catch {
        // Ignore
      }
    }
    this.captureNode = null;
    this.captureMuteGain = null;

    const wavBlob = encodeStereoPcmToWav(
      this.captureLeft,
      this.captureRight,
      this.captureSampleRate
    );
    this.captureLeft = [];
    this.captureRight = [];
    return wavBlob;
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
    this.loadInstrument(instrument);
    const t = time ?? Tone.now();
    const targetNote = applyOffset ? this.applyInstrumentOctave(instrument, note) : note;

    if (instrument === 'stylophone') {
      this.styloMono?.triggerAttackRelease(targetNote, duration, t, velocity);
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
  }

  public attackLiveNote(
    keyId: string,
    instrument: InstrumentId,
    note: string,
    velocity = 0.88
  ): string {
    if (!this.graphReady) this.initMasterGraph();
    this.loadInstrument(instrument);
    const now = Tone.now();
    const cfg = getInstrumentById(instrument);
    const targetNote = this.applyInstrumentOctave(instrument, note);

    this.releaseLiveKey(keyId);

    if (instrument === 'stylophone') {
      this.styloMono?.triggerAttack(targetNote, now, velocity);
      this.heldNotes.set(keyId, { instrument, notes: [targetNote] });
      return targetNote;
    }

    const sampler = this.samplers.get(instrument);

    if (cfg.sustained) {
      if (sampler && sampler.loaded) {
        sampler.triggerAttack(targetNote, now, velocity);
      } else {
        this.fallbackSustain?.triggerAttack(targetNote, now, velocity * 0.7);
      }
      this.heldNotes.set(keyId, { instrument, notes: [targetNote] });
      return targetNote;
    }

    const dur = instrument === 'harp' || instrument === 'kalimba' || instrument === 'vibraphone' ? '1n' : '2n';
    this.triggerNote(instrument, targetNote, dur, now, velocity, false);
    return targetNote;
  }

  public attackLiveChord(
    keyId: string,
    instrument: InstrumentId,
    notes: string[],
    velocity = 0.82
  ): string[] {
    if (!this.graphReady) this.initMasterGraph();
    this.loadInstrument(instrument);
    const now = Tone.now();
    const cfg = getInstrumentById(instrument);
    const targetNotes = notes.map((n) => this.applyInstrumentOctave(instrument, n));

    this.releaseLiveKey(keyId);

    if (instrument === 'stylophone') {
      this.styloPoly?.triggerAttack(targetNotes, now, velocity * 0.75);
      this.heldNotes.set(keyId, { instrument, notes: targetNotes });
      return targetNotes;
    }

    const sampler = this.samplers.get(instrument);
    if (cfg.sustained) {
      if (sampler && sampler.loaded) {
        targetNotes.forEach((n, i) => sampler.triggerAttack(n, now + i * 0.008, velocity));
      } else {
        this.fallbackSustain?.triggerAttack(targetNotes, now, velocity * 0.65);
      }
      this.heldNotes.set(keyId, { instrument, notes: targetNotes });
      return targetNotes;
    }

    this.triggerChord(instrument, targetNotes, '2n', now, velocity, false);
    return targetNotes;
  }

  public releaseLiveKey(keyId: string): void {
    const held = this.heldNotes.get(keyId);
    if (!held) return;
    this.heldNotes.delete(keyId);

    const now = Tone.now();
    if (held.instrument === 'stylophone') {
      const stillHoldingStyloMono = Array.from(this.heldNotes.values()).some(
        (h) => h.instrument === 'stylophone' && h.notes.length === 1
      );
      if (held.notes.length === 1 && !stillHoldingStyloMono) {
        this.styloMono?.triggerRelease(now);
      }
      if (held.notes.length > 1) {
        this.styloPoly?.triggerRelease(held.notes, now);
      }
      return;
    }

    const sampler = this.samplers.get(held.instrument);
    if (sampler && sampler.loaded) {
      sampler.triggerRelease(held.notes, now);
    }
    this.fallbackSustain?.triggerRelease(held.notes, now);
  }

  public releaseAllLive(): void {
    for (const keyId of Array.from(this.heldNotes.keys())) {
      this.releaseLiveKey(keyId);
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
    const effectiveDur = cfg.sustained ? '1n' : duration;

    targetNotes.forEach((n, idx) => {
      const noteTime = baseTime + idx * strumDelay;
      const vel = Math.max(0.58, velocity - idx * 0.03);
      this.triggerNote(instrument, n, effectiveDur, noteTime, vel, false);
    });
  }

  public triggerDrum(pad: DrumPadId, time?: number): void {
    if (!this.graphReady) this.initMasterGraph();
    this.loadInstrument('drums');
    const t = time ?? Tone.now();

    if (this.sampleStatus.drums === 'ready' && this.drumPlayers?.loaded && this.drumPlayers.has(pad)) {
      try {
        this.drumPlayers.player(pad).start(t);
        return;
      } catch {
        // Fallback below if scheduling overlap occurs
      }
    }

    switch (pad) {
      case 'kick':
        this.fbKick?.triggerAttackRelease('C1', '8n', t);
        break;
      case 'snare':
        this.fbSnare?.triggerAttackRelease('16n', t);
        break;
      case 'hihat':
        this.fbHat?.triggerAttackRelease('C6', '32n', t);
        break;
      case 'openhat':
        this.fbHat?.triggerAttackRelease('C6', '8n', t);
        break;
      case 'clap':
        this.fbClap?.triggerAttackRelease('16n', t);
        break;
      case 'tomLow':
        this.fbTom?.triggerAttackRelease('G2', '8n', t);
        break;
      case 'tomMid':
        this.fbTom?.triggerAttackRelease('C3', '8n', t);
        break;
      case 'perc':
        this.fbTom?.triggerAttackRelease('G3', '16n', t);
        break;
    }
  }

  public triggerMetronome(isDownbeat: boolean, time: number): void {
    if (!this.metroSynth || this.isCapturingWav) return;
    this.metroSynth.triggerAttackRelease(isDownbeat ? 'G5' : 'C5', '32n', time, isDownbeat ? 0.6 : 0.28);
  }

  public setBpm(bpm: number): void {
    Tone.getTransport().bpm.rampTo(bpm, 0.05);
  }

  public setReverb(percent: number): void {
    if (!this.masterReverb) return;
    const wet = Math.max(0, Math.min(0.75, (percent / 100) * 0.75));
    this.masterReverb.wet.rampTo(wet, 0.08);
  }

  public setFilter(percent: number): void {
    if (!this.masterFilter) return;
    const norm = Math.max(0, Math.min(1, percent / 100));
    const freq = 320 * Math.pow(18000 / 320, norm);
    this.masterFilter.frequency.rampTo(freq, 0.06);
  }

  public setStutter(active: boolean): void {
    if (!this.stutterGate || !this.stutterLfo) return;
    if (active) {
      this.stutterLfo.frequency.value = Tone.getTransport().bpm.value / 15;
      this.stutterLfo.connect(this.stutterGate.gain);
      this.stutterLfo.start();
    } else {
      try {
        this.stutterLfo.stop();
        this.stutterLfo.disconnect();
      } catch {
        // Ignore if not running
      }
      this.stutterGate.gain.cancelScheduledValues(Tone.now());
      this.stutterGate.gain.rampTo(1, 0.02);
    }
  }

  public setFilterRise(active: boolean): void {
    if (!this.riseFilter) return;
    if (active) {
      this.riseFilter.Q.rampTo(5.5, 0.08);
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
    if (!this.styloVibrato) return;
    this.styloVibrato.wet.rampTo(enabled ? 1 : 0, 0.05);
  }

  public getWaveformValues(): Float32Array | null {
    if (!this.waveform) return null;
    return this.waveform.getValue();
  }

  public getStatus(): SampleStatusMap {
    return { ...this.sampleStatus };
  }
}

export const audioEngine = new KlaSynthAudioEngine();
