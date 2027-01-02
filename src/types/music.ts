export type InstrumentId =
  | 'piano'
  | 'electric_piano'
  | 'organ'
  | 'harpsichord'
  | 'guitar'
  | 'guitar_nylon'
  | 'guitar_electric'
  | 'ukulele'
  | 'violin'
  | 'cello'
  | 'harp'
  | 'strings'
  | 'trombone'
  | 'trumpet'
  | 'sax'
  | 'flute'
  | 'accordion'
  | 'kalimba'
  | 'marimba'
  | 'vibraphone'
  | 'choir'
  | 'stylophone'
  | 'synth_lead'
  | 'synth_square'
  | 'synth_pad'
  | 'synth_brass'
  | 'synth_bass'
  | 'drums'
  | 'techno_kick'
  | 'sampler';

export type InstrumentCategory =
  | 'claviers'
  | 'cordes'
  | 'vents'
  | 'monde'
  | 'synthe';

export type KeyboardLayout = 'qwerty' | 'azerty';

export type NoteNotation = 'fr' | 'en';

export type AppViewMode = 'play' | 'midi';

export type ArpMode = 'off' | 'up' | 'updown' | 'pinch' | 'pulse';

export type MelodyDoubleMode = 'off' | 'open' | 'harmony';

export type SectionId = string;

export type StepRecSpan = 1 | 2 | 4 | 8 | 16;

export type DrumPadId =
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'openhat'
  | 'clap'
  | 'tomLow'
  | 'tomMid'
  | 'perc';

export type CustomSampleId =
  | 'sample_0'
  | 'sample_1'
  | 'sample_2'
  | 'sample_3'
  | 'sample_4'
  | 'sample_5'
  | 'sample_6'
  | 'sample_7';

export type TechnoPadId =
  | 'kick909'
  | 'hardkick'
  | 'subbass'
  | 'rumble'
  | 'clap909'
  | 'hatoff'
  | 'ride909'
  | 'acidzap';

export type SampleEffectPreset =
  | 'normal'
  | 'echo'
  | 'robot'
  | 'radio'
  | 'deep'
  | 'chipmunk'
  | 'reverse';

export interface CustomSampleMeta {
  id: CustomSampleId;
  index: number;
  name: string;
  durationSec: number;
  updatedAt: number;
  source: 'mic' | 'file';
  gain?: number; // 10..150 (default 100)
  pitch?: number; // 0.5..1.8 (default 1.0)
  effect?: SampleEffectPreset; // default 'normal'
}

export interface InstrumentConfig {
  id: InstrumentId;
  name: string;
  shortName: string;
  category: InstrumentCategory;
  description: string;
  kind: 'melodic' | 'drums' | 'techno' | 'sampler';
  accentColor: string;
  /** SoundFont folder name on MusyngKite when using studio GM multi-samples */
  soundfont?: string;
  /** True for bowed, wind, organ, and synth pad/lead voices that sustain while held */
  sustained?: boolean;
  /** Automatic octave offset (e.g. -1 for Cello, Trombone, Synth Bass) */
  octaveOffset?: number;
  /** Chord roll/strum delay in seconds (e.g. 0.028 for real Ukulele strum) */
  strumDelay?: number;
  /** Release tail in seconds */
  release?: number;
  /** Volume trim in dB */
  volumeDb?: number;
}

export interface ChordSlot {
  index: number;
  code: string;
  qwertyLabel: string;
  azertyLabel: string;
  symbol: string;
  frenchName: string;
  shortFrench: string;
  roman: string;
  notes: string[];
  ukuleleNotes: string[];
}

export interface MelodySlot {
  index: number;
  code: string;
  qwertyLabel: string;
  azertyLabel: string;
  note: string;
  frenchLabel: string;
  degree: number;
}

export interface DrumPadConfig {
  id: DrumPadId;
  index: number;
  code: string;
  qwertyLabel: string;
  azertyLabel: string;
  name: string;
  shortName: string;
}

export interface TechnoPadConfig {
  id: TechnoPadId;
  index: number;
  code: string;
  qwertyLabel: string;
  azertyLabel: string;
  name: string;
  shortName: string;
}

export interface CustomSampleSlotConfig {
  id: CustomSampleId;
  index: number;
  code: string;
  qwertyLabel: string;
  azertyLabel: string;
  defaultName: string;
}

export interface ScaleDefinition {
  id: string;
  name: string;
  mood: string;
  rootFrench: string;
  chords: ChordSlot[];
  melody: MelodySlot[];
}

export interface LooperNoteEvent {
  id: string;
  step: number;
  section?: SectionId;
  instrument: InstrumentId;
  type: 'chord' | 'note' | 'drum' | 'techno' | 'sample';
  notes: string[];
  label: string;
  fullLabel: string;
  duration: string;
  velocity?: number;
}

export interface PresetGroove {
  id: string;
  name: string;
  style: string;
  bpm: number;
  scaleId: string;
  chainSections?: boolean;
  events: Omit<LooperNoteEvent, 'id'>[];
}

export interface TrackFxSettings {
  echo: number;   // 0..100 (Écho rythmé)
  chorus: number; // 0..100 (Chœur / ampleur stéréo)
  drive: number;  // 0..100 (Rock / saturation chaleureuse)
  tone: number;   // 0..100 (Clarté / douceur : 100 = brillant, 35 = feutré)
}

export interface SavedSong {
  id: string;
  name: string;
  updatedAt: number;
  scaleId: string;
  bpm: number;
  reverb: number;
  filter: number;
  quickSlots: InstrumentId[];
  trackVolumes: Partial<Record<InstrumentId, number>>;
  trackFx?: Partial<Record<InstrumentId, TrackFxSettings>>;
  chainSections?: boolean;
  sections?: SectionId[];
  sectionLabels?: Partial<Record<SectionId, string>>;
  arrangement?: SectionId[];
  events: LooperNoteEvent[];
}

export interface FxState {
  bpm: number;
  reverb: number;
  filter: number;
  stutterActive: boolean;
  filterRiseActive: boolean;
  styloGlide: boolean;
  styloVibrato: boolean;
}

export interface ActiveDisplayInfo {
  primary: string;
  secondary: string;
  instrumentName: string;
  timestamp: number;
}
