import {
  ChordSlot,
  DrumPadConfig,
  DrumPadId,
  InstrumentCategory,
  InstrumentConfig,
  InstrumentId,
  LooperNoteEvent,
  MelodyDoubleMode,
  MelodySlot,
  NoteNotation,
  PresetGroove,
  ScaleDefinition,
  SectionId,
  StepRecSpan,
  TechnoPadConfig,
  TechnoPadId,
} from '../types/music';

export const DEFAULT_SECTIONS: SectionId[] = ['A', 'B', 'C', 'D'];
export const SECTIONS: SectionId[] = DEFAULT_SECTIONS;

export const SECTION_ROLE_PRESETS: string[] = [
  'Intro',
  'Couplet',
  'Pré-refrain',
  'Refrain',
  'Pont',
  'Solo',
  'Final',
];

const SECTION_ID_RE = /^[A-Z]{1,4}$/;

export function isValidSectionId(value: unknown): value is SectionId {
  return typeof value === 'string' && SECTION_ID_RE.test(value);
}

/** 0 -> 'A', 1 -> 'B', ..., 25 -> 'Z', 26 -> 'AA', 27 -> 'AB', ... (infini) */
export function indexToSectionId(index: number): SectionId {
  let n = Math.max(0, Math.floor(index));
  let out = '';
  while (true) {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return out;
}

/** 'A' -> 0, 'Z' -> 25, 'AA' -> 26, ... */
export function sectionIdToIndex(id: SectionId): number {
  if (!isValidSectionId(id)) return 0;
  let result = 0;
  for (let i = 0; i < id.length; i++) {
    result = result * 26 + (id.charCodeAt(i) - 64);
  }
  return Math.max(0, result - 1);
}

/** Retourne la prochaine lettre disponible après la dernière section existante */
export function getNextSectionId(sections: SectionId[]): SectionId {
  let maxIdx = -1;
  for (const s of sections) {
    if (isValidSectionId(s)) {
      maxIdx = Math.max(maxIdx, sectionIdToIndex(s));
    }
  }
  return indexToSectionId(maxIdx + 1);
}

/** Assure au minimum A..D + toutes les sections déjà présentes dans la liste, les notes ou l'arrangeur */
export function normalizeSectionsList(
  sections?: SectionId[],
  events?: Array<{ section?: SectionId }>,
  arrangement?: SectionId[]
): SectionId[] {
  let maxIdx = DEFAULT_SECTIONS.length - 1;
  const set = new Set<SectionId>(DEFAULT_SECTIONS);
  const scan = (id: unknown) => {
    if (isValidSectionId(id)) {
      set.add(id);
      maxIdx = Math.max(maxIdx, sectionIdToIndex(id));
    }
  };
  if (Array.isArray(sections)) sections.forEach(scan);
  if (Array.isArray(events)) events.forEach((ev) => scan(ev.section));
  if (Array.isArray(arrangement)) arrangement.forEach(scan);

  // Fill any gaps only up to 64 sections max so A..E etc stay continuous
  const fillLimit = Math.min(maxIdx, 63);
  for (let i = 0; i <= fillLimit; i++) {
    set.add(indexToSectionId(i));
  }
  return Array.from(set).sort((a, b) => sectionIdToIndex(a) - sectionIdToIndex(b));
}

export const STEP_REC_OPTIONS: Array<{
  span: StepRecSpan;
  shortLabel: string;
  label: string;
  duration: string;
}> = [
  { span: 1, shortLabel: '¼t', label: '¼ temps (1 case)', duration: '16n' },
  { span: 2, shortLabel: '½t', label: '½ temps (2 cases)', duration: '8n' },
  { span: 4, shortLabel: '1t', label: '1 temps (4 cases)', duration: '4n' },
  { span: 8, shortLabel: '2t', label: '2 temps (8 cases)', duration: '2n' },
  { span: 16, shortLabel: '4t', label: '4 temps (16 cases)', duration: '1n' },
];

export const INSTRUMENT_CATEGORIES: Array<{ id: InstrumentCategory; label: string }> = [
  { id: 'claviers', label: 'Claviers & Pianos' },
  { id: 'cordes', label: 'Cordes & Guitares' },
  { id: 'vents', label: 'Vents & Cuivres' },
  { id: 'monde', label: 'Monde & Percus' },
  { id: 'synthe', label: 'Synthétiseur & Batterie' },
];

export function getContrastText(hex: string): '#17212E' | '#FFFFFF' {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#17212E' : '#FFFFFF';
}

// 28 couleurs strictement uniques (aucun doublon) pour repérer chaque instrument immédiatement
export const INSTRUMENTS: InstrumentConfig[] = [
  // Claviers & Pianos
  {
    id: 'piano',
    name: 'Piano à queue',
    shortName: 'Piano',
    category: 'claviers',
    description: 'Grand piano acoustique de concert',
    kind: 'melodic',
    accentColor: '#0284C7', // Bleu azur
    strumDelay: 0.008,
    release: 0.26,
    volumeDb: -2,
  },
  {
    id: 'electric_piano',
    name: 'Piano électrique',
    shortName: 'Piano élec.',
    category: 'claviers',
    description: 'Son doux et chaleureux façon Rhodes',
    kind: 'melodic',
    accentColor: '#4F46E5', // Indigo électrique
    soundfont: 'electric_piano_1',
    strumDelay: 0.01,
    release: 0.24,
    volumeDb: -2,
  },
  {
    id: 'organ',
    name: 'Orgue Hammond',
    shortName: 'Orgue',
    category: 'claviers',
    description: 'Orgue jazz, soul et rock',
    kind: 'melodic',
    accentColor: '#D97706', // Ambre doré
    soundfont: 'drawbar_organ',
    sustained: true,
    release: 0.07,
    volumeDb: -4,
  },
  {
    id: 'harpsichord',
    name: 'Clavecin',
    shortName: 'Clavecin',
    category: 'claviers',
    description: 'Cordes pincées classiques et baroques',
    kind: 'melodic',
    accentColor: '#CA8A04', // Or antique
    soundfont: 'harpsichord',
    strumDelay: 0.01,
    release: 0.18,
    volumeDb: -4,
  },

  // Cordes & Guitares
  {
    id: 'guitar',
    name: 'Guitare folk',
    shortName: 'Guitare',
    category: 'cordes',
    description: 'Guitare acoustique cordes acier avec grattage',
    kind: 'melodic',
    accentColor: '#EA580C', // Orange abricot
    soundfont: 'acoustic_guitar_steel',
    strumDelay: 0.022,
    release: 0.26,
    volumeDb: -1,
  },
  {
    id: 'guitar_nylon',
    name: 'Guitare classique',
    shortName: 'Guit. nylon',
    category: 'cordes',
    description: 'Guitare espagnole cordes nylon douces',
    kind: 'melodic',
    accentColor: '#C2410C', // Terracotta chaud
    soundfont: 'acoustic_guitar_nylon',
    strumDelay: 0.024,
    release: 0.24,
    volumeDb: -1,
  },
  {
    id: 'guitar_electric',
    name: 'Guitare électrique',
    shortName: 'Guit. élec.',
    category: 'cordes',
    description: 'Son clair pop, funk et rock',
    kind: 'melodic',
    accentColor: '#DC2626', // Rouge corail
    soundfont: 'electric_guitar_clean',
    strumDelay: 0.02,
    release: 0.22,
    volumeDb: -2,
  },
  {
    id: 'ukulele',
    name: 'Ukulélé',
    shortName: 'Ukulélé',
    category: 'cordes',
    description: 'Vrai ukulélé soprano enregistré note par note',
    kind: 'melodic',
    accentColor: '#EAB308', // Jaune soleil mangue
    strumDelay: 0.028,
    release: 0.22,
    volumeDb: 1,
  },
  {
    id: 'violin',
    name: 'Violon',
    shortName: 'Violon',
    category: 'cordes',
    description: 'Vrai violon expressif avec tenue d’archet',
    kind: 'melodic',
    accentColor: '#E11D48', // Rose framboise
    soundfont: 'violin',
    sustained: true,
    release: 0.18,
    volumeDb: -2,
  },
  {
    id: 'cello',
    name: 'Violoncelle',
    shortName: 'Violoncelle',
    category: 'cordes',
    description: 'Vrai violoncelle profond et chaleureux',
    kind: 'melodic',
    accentColor: '#9D174D', // Bordeaux velours
    soundfont: 'cello',
    sustained: true,
    octaveOffset: -1,
    release: 0.22,
    volumeDb: -1,
  },
  {
    id: 'harp',
    name: 'Harpe',
    shortName: 'Harpe',
    category: 'cordes',
    description: 'Arpèges cristallins et féeriques',
    kind: 'melodic',
    accentColor: '#9333EA', // Lavande lumineuse
    soundfont: 'orchestral_harp',
    strumDelay: 0.045,
    release: 0.38,
    volumeDb: -1,
  },
  {
    id: 'strings',
    name: 'Ensemble cordes',
    shortName: 'Cordes',
    category: 'cordes',
    description: 'Orchestre de cordes cinématique',
    kind: 'melodic',
    accentColor: '#DB2777', // Rose pétale
    soundfont: 'string_ensemble_1',
    sustained: true,
    release: 0.3,
    volumeDb: -3,
  },

  // Vents & Cuivres
  {
    id: 'trombone',
    name: 'Trombone',
    shortName: 'Trombone',
    category: 'vents',
    description: 'Vrai trombone chaud et puissant',
    kind: 'melodic',
    accentColor: '#B45309', // Cuivre éclatant
    soundfont: 'trombone',
    sustained: true,
    octaveOffset: -1,
    release: 0.12,
    volumeDb: -2,
  },
  {
    id: 'trumpet',
    name: 'Trompette',
    shortName: 'Trompette',
    category: 'vents',
    description: 'Vraie trompette brillante et expressive',
    kind: 'melodic',
    accentColor: '#A16207', // Laiton doré
    soundfont: 'trumpet',
    sustained: true,
    release: 0.1,
    volumeDb: -3,
  },
  {
    id: 'sax',
    name: 'Saxophone',
    shortName: 'Saxo',
    category: 'vents',
    description: 'Saxophone alto jazz et soul',
    kind: 'melodic',
    accentColor: '#F59E0B', // Miel solaire
    soundfont: 'alto_sax',
    sustained: true,
    release: 0.12,
    volumeDb: -2,
  },
  {
    id: 'flute',
    name: 'Flûte traversière',
    shortName: 'Flûte',
    category: 'vents',
    description: 'Flûte douce et aérienne',
    kind: 'melodic',
    accentColor: '#0D9488', // Turquoise lagon
    soundfont: 'flute',
    sustained: true,
    release: 0.14,
    volumeDb: -2,
  },
  {
    id: 'accordion',
    name: 'Accordéon',
    shortName: 'Accordéon',
    category: 'vents',
    description: 'Accordéon musette et folk français',
    kind: 'melodic',
    accentColor: '#E53E3E', // Rouge cerise
    soundfont: 'accordion',
    sustained: true,
    release: 0.1,
    volumeDb: -3,
  },

  // Monde & Percussions mélodiques
  {
    id: 'kalimba',
    name: 'Kalimba',
    shortName: 'Kalimba',
    category: 'monde',
    description: 'Piano à pouces africain doux et cristallin',
    kind: 'melodic',
    accentColor: '#059669', // Menthe émeraude
    soundfont: 'kalimba',
    strumDelay: 0.032,
    release: 0.32,
    volumeDb: 1,
  },
  {
    id: 'marimba',
    name: 'Marimba',
    shortName: 'Marimba',
    category: 'monde',
    description: 'Lames en bois chaudes et rythmées',
    kind: 'melodic',
    accentColor: '#65A30D', // Vert pomme
    soundfont: 'marimba',
    strumDelay: 0.02,
    release: 0.22,
    volumeDb: 0,
  },
  {
    id: 'vibraphone',
    name: 'Vibraphone',
    shortName: 'Vibraphone',
    category: 'monde',
    description: 'Lames métalliques douces façon jazz',
    kind: 'melodic',
    accentColor: '#0891B2', // Cyan lagon
    soundfont: 'vibraphone',
    strumDelay: 0.025,
    release: 0.35,
    volumeDb: -1,
  },
  {
    id: 'choir',
    name: 'Chœurs',
    shortName: 'Chœurs',
    category: 'monde',
    description: 'Voix célestes et ambiances cinématographiques',
    kind: 'melodic',
    accentColor: '#7C3AED', // Violet céleste
    soundfont: 'choir_aahs',
    sustained: true,
    release: 0.32,
    volumeDb: -2,
  },

  // Synthétiseur & Batterie
  {
    id: 'stylophone',
    name: 'Stylophone',
    shortName: 'Stylophone',
    category: 'synthe',
    description: 'Son rétro analogique avec notes glissées et vibrato',
    kind: 'melodic',
    accentColor: '#FF5C1A', // Orange tangerine
    sustained: true,
    volumeDb: -8,
  },
  {
    id: 'synth_lead',
    name: 'Synthé Solo',
    shortName: 'Synthé Solo',
    category: 'synthe',
    description: 'Lead analogique en dent de scie puissant',
    kind: 'melodic',
    accentColor: '#C026D3', // Fuchsia pop
    soundfont: 'lead_2_sawtooth',
    sustained: true,
    release: 0.08,
    volumeDb: -4,
  },
  {
    id: 'synth_square',
    name: 'Synthé Rétro 80',
    shortName: 'Synthé 80',
    category: 'synthe',
    description: 'Onde carrée rétro années 80 et jeux vidéo',
    kind: 'melodic',
    accentColor: '#06B6D4', // Turquoise néon
    soundfont: 'lead_1_square',
    sustained: true,
    release: 0.06,
    volumeDb: -4,
  },
  {
    id: 'synth_pad',
    name: 'Nappe Synthé',
    shortName: 'Nappe',
    category: 'synthe',
    description: 'Nappe chaude et enveloppante de synthétiseur',
    kind: 'melodic',
    accentColor: '#6366F1', // Pervenche
    soundfont: 'pad_2_warm',
    sustained: true,
    release: 0.35,
    volumeDb: -3,
  },
  {
    id: 'synth_brass',
    name: 'Cuivres Synthé',
    shortName: 'Cuivres 80',
    category: 'synthe',
    description: 'Cuivres électroniques puissants années 80',
    kind: 'melodic',
    accentColor: '#84CC16', // Citron vert vif
    soundfont: 'synth_brass_1',
    sustained: true,
    release: 0.14,
    volumeDb: -3,
  },
  {
    id: 'synth_bass',
    name: 'Basse Synthé',
    shortName: 'Basse',
    category: 'synthe',
    description: 'Grosse basse électronique profonde',
    kind: 'melodic',
    accentColor: '#2563EB', // Bleu cobalt
    soundfont: 'synth_bass_1',
    octaveOffset: -1,
    release: 0.09,
    volumeDb: -2,
  },
  {
    id: 'drums',
    name: 'Batterie',
    shortName: 'Batterie',
    category: 'synthe',
    description: 'Vrai kit de batterie acoustique et percussions',
    kind: 'drums',
    accentColor: '#16A34A', // Vert prairie
    volumeDb: -1,
  },
  {
    id: 'techno_kick',
    name: 'Techno Boum-Boum',
    shortName: 'Techno',
    category: 'synthe',
    description: 'Gros boum-boum club 909, Hard Kick, Rumble et Acid',
    kind: 'techno',
    accentColor: '#1E293B', // Carbone Club Techno
    volumeDb: 0,
  },
  {
    id: 'sampler',
    name: 'Bruitages & Extraits',
    shortName: 'Bruitages',
    category: 'monde',
    description: 'Vos sons enregistrés au micro ou extraits audio importés',
    kind: 'sampler',
    accentColor: '#EC4899', // Rose vif micro
    volumeDb: 0,
  },
];

// 6 touches rapides par défaut (1 à 6) — entièrement personnalisables avec n'importe lequel des 29 instruments
export const DEFAULT_QUICK_SLOTS: InstrumentId[] = [
  'piano',
  'ukulele',
  'violin',
  'kalimba',
  'stylophone',
  'drums',
];

export const SLOT_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'] as const;

export const CHORD_KEY_SLOTS = [
  { code: 'KeyQ', qwerty: 'Q', azerty: 'A' },
  { code: 'KeyW', qwerty: 'W', azerty: 'Z' },
  { code: 'KeyE', qwerty: 'E', azerty: 'E' },
  { code: 'KeyR', qwerty: 'R', azerty: 'R' },
  { code: 'KeyT', qwerty: 'T', azerty: 'T' },
  { code: 'KeyY', qwerty: 'Y', azerty: 'Y' },
] as const;

export const MELODY_KEY_SLOTS = [
  { code: 'KeyA', qwerty: 'A', azerty: 'Q' },
  { code: 'KeyS', qwerty: 'S', azerty: 'S' },
  { code: 'KeyD', qwerty: 'D', azerty: 'D' },
  { code: 'KeyF', qwerty: 'F', azerty: 'F' },
  { code: 'KeyG', qwerty: 'G', azerty: 'G' },
  { code: 'KeyH', qwerty: 'H', azerty: 'H' },
  { code: 'KeyJ', qwerty: 'J', azerty: 'J' },
  { code: 'KeyK', qwerty: 'K', azerty: 'K' },
] as const;

export const DRUM_PADS: DrumPadConfig[] = [
  { id: 'kick', index: 0, code: 'KeyA', qwertyLabel: 'A', azertyLabel: 'Q', name: 'Grosse caisse', shortName: 'Grosse c.' },
  { id: 'snare', index: 1, code: 'KeyS', qwertyLabel: 'S', azertyLabel: 'S', name: 'Caisse claire', shortName: 'Caisse cl.' },
  { id: 'hihat', index: 2, code: 'KeyD', qwertyLabel: 'D', azertyLabel: 'D', name: 'Charley fermé', shortName: 'Charley' },
  { id: 'openhat', index: 3, code: 'KeyF', qwertyLabel: 'F', azertyLabel: 'F', name: 'Charley ouvert', shortName: 'Ch. ouvert' },
  { id: 'clap', index: 4, code: 'KeyG', qwertyLabel: 'G', azertyLabel: 'G', name: 'Claquement', shortName: 'Claquement' },
  { id: 'tomLow', index: 5, code: 'KeyH', qwertyLabel: 'H', azertyLabel: 'H', name: 'Tom grave', shortName: 'Tom grave' },
  { id: 'tomMid', index: 6, code: 'KeyJ', qwertyLabel: 'J', azertyLabel: 'J', name: 'Tom aigu', shortName: 'Tom aigu' },
  { id: 'perc', index: 7, code: 'KeyK', qwertyLabel: 'K', azertyLabel: 'K', name: 'Percussion', shortName: 'Percu' },
];

export const TECHNO_PADS: TechnoPadConfig[] = [
  { id: 'kick909', index: 0, code: 'KeyA', qwertyLabel: 'A', azertyLabel: 'Q', name: 'Boum 909 Club', shortName: 'Boum 909' },
  { id: 'hardkick', index: 1, code: 'KeyS', qwertyLabel: 'S', azertyLabel: 'S', name: 'Boum Hard Rave', shortName: 'Boum Hard' },
  { id: 'subbass', index: 2, code: 'KeyD', qwertyLabel: 'D', azertyLabel: 'D', name: 'Sub Bass profonde', shortName: 'Sub Bass' },
  { id: 'rumble', index: 3, code: 'KeyF', qwertyLabel: 'F', azertyLabel: 'F', name: 'Rumble Berlin', shortName: 'Rumble' },
  { id: 'clap909', index: 4, code: 'KeyG', qwertyLabel: 'G', azertyLabel: 'G', name: 'Clap 909 Club', shortName: 'Clap 909' },
  { id: 'hatoff', index: 5, code: 'KeyH', qwertyLabel: 'H', azertyLabel: 'H', name: 'Hat Techno (Tss)', shortName: 'Hat Off' },
  { id: 'ride909', index: 6, code: 'KeyJ', qwertyLabel: 'J', azertyLabel: 'J', name: 'Ride 909 Club', shortName: 'Ride 909' },
  { id: 'acidzap', index: 7, code: 'KeyK', qwertyLabel: 'K', azertyLabel: 'K', name: 'Laser Acid 303', shortName: 'Acid Zap' },
];

export const CUSTOM_SAMPLE_SLOTS = [
  { id: 'sample_0' as const, index: 0, code: 'KeyA', qwertyLabel: 'A', azertyLabel: 'Q', defaultName: 'Bruitage 1' },
  { id: 'sample_1' as const, index: 1, code: 'KeyS', qwertyLabel: 'S', azertyLabel: 'S', defaultName: 'Bruitage 2' },
  { id: 'sample_2' as const, index: 2, code: 'KeyD', qwertyLabel: 'D', azertyLabel: 'D', defaultName: 'Bruitage 3' },
  { id: 'sample_3' as const, index: 3, code: 'KeyF', qwertyLabel: 'F', azertyLabel: 'F', defaultName: 'Bruitage 4' },
  { id: 'sample_4' as const, index: 4, code: 'KeyG', qwertyLabel: 'G', azertyLabel: 'G', defaultName: 'Bruitage 5' },
  { id: 'sample_5' as const, index: 5, code: 'KeyH', qwertyLabel: 'H', azertyLabel: 'H', defaultName: 'Bruitage 6' },
  { id: 'sample_6' as const, index: 6, code: 'KeyJ', qwertyLabel: 'J', azertyLabel: 'J', defaultName: 'Bruitage 7' },
  { id: 'sample_7' as const, index: 7, code: 'KeyK', qwertyLabel: 'K', azertyLabel: 'K', defaultName: 'Bruitage 8' },
];

export const ARP_MODES = [
  { id: 'off' as const, label: 'Normal', hint: 'Joue l’accord complet en une fois' },
  { id: 'up' as const, label: 'Arpège ↑', hint: 'Égrène les notes vers l’aigu en rythme' },
  { id: 'updown' as const, label: 'Arpège ↕', hint: 'Aller-retour fluide sur l’accord' },
  { id: 'pinch' as const, label: '2 cordes', hint: 'Pince 2 cordes de l’accord ensemble (style fingerpicking)' },
  { id: 'pulse' as const, label: 'Rythme', hint: 'Rejoue l’accord en cadence tant que la touche est maintenue' },
];

export const MELODY_DOUBLE_MODES: Array<{ id: MelodyDoubleMode; label: string; hint: string }> = [
  { id: 'off', label: 'Simple', hint: '1 seule note à la fois' },
  { id: 'open', label: '+Corde vide', hint: 'Ajoute une corde à vide de la gamme (son profond et facile à jouer)' },
  { id: 'harmony', label: '+Harmonie', hint: 'Ajoute la 2e note harmonique de la gamme (tierce jouable)' },
];

export const MIDI_DURATION_OPTIONS = [
  { id: '32n', label: 'Très brève' },
  { id: '16n', label: 'Brève' },
  { id: '8n', label: 'Courte' },
  { id: '4n', label: 'Moyenne' },
  { id: '2n', label: 'Longue' },
  { id: '1n', label: 'Très longue' },
];

export const DRUM_SEQUENCER_LANES: DrumPadId[] = ['kick', 'snare', 'hihat', 'clap'];
export const TECHNO_SEQUENCER_LANES: TechnoPadId[] = ['kick909', 'hardkick', 'hatoff', 'acidzap'];

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FRENCH_NOTES: Record<string, string> = {
  C: 'Do',
  'C#': 'Do#',
  D: 'Ré',
  'D#': 'Mib',
  E: 'Mi',
  F: 'Fa',
  'F#': 'Fa#',
  G: 'Sol',
  'G#': 'Sol#',
  A: 'La',
  'A#': 'Sib',
  B: 'Si',
};

const FLAT_DISPLAY_SYMBOLS: Record<string, string> = {
  'D#': 'Eb',
  'A#': 'Bb',
  'G#': 'Ab',
};

function midiToNote(midi: number): string {
  const name = NOTE_NAMES_SHARP[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

function midiToNoteClass(midi: number): string {
  return NOTE_NAMES_SHARP[((midi % 12) + 12) % 12];
}

export function transposeNote(note: string, octaveDelta: number): string {
  if (octaveDelta === 0) return note;
  const match = note.match(/^([A-G]#?)(-?\d+)$/);
  if (!match) return note;
  const pitch = match[1];
  const oct = Math.max(1, Math.min(7, parseInt(match[2], 10) + octaveDelta));
  return `${pitch}${oct}`;
}

const ENGLISH_TO_FRENCH_CLASS: Record<string, string> = {
  C: 'Do',
  'C#': 'Do#',
  Db: 'Réb',
  D: 'Ré',
  'D#': 'Mib',
  Eb: 'Mib',
  E: 'Mi',
  F: 'Fa',
  'F#': 'Fa#',
  Gb: 'Solb',
  G: 'Sol',
  'G#': 'Sol#',
  Ab: 'Lab',
  A: 'La',
  'A#': 'Sib',
  Bb: 'Sib',
  B: 'Si',
};

/** Extrait la classe de note anglaise sans octave (ex. 'C4' -> 'C', 'F#5' -> 'F#', 'A#4' -> 'Bb' optionnel) */
export function noteToEnglishClass(note: string): string {
  const match = note.match(/^([A-G][#b]?)/);
  if (!match) return note;
  return match[1];
}

/** Formate une note scientifique ('C4', 'F#4', 'A3'...) en FR ('Do', 'Do4') ou EN ('C', 'C4') */
export function formatNoteLabel(
  note: string,
  notation: NoteNotation,
  includeOctave = false
): string {
  const match = note.match(/^([A-G][#b]?)(-?\d+)?$/);
  if (!match) return note;
  const cls = match[1];
  const oct = match[2] ?? '';
  if (notation === 'en') {
    return includeOctave ? `${cls}${oct}` : cls;
  }
  const fr = ENGLISH_TO_FRENCH_CLASS[cls] ?? cls;
  return includeOctave ? `${fr}${oct}` : fr;
}

/** Formate un symbole d'accord ('Am', 'Em', 'C', 'F#m', 'Bb'...) en FR ('La min' / 'Lam') ou EN ('Am') */
export function formatChordSymbol(
  symbol: string,
  notation: NoteNotation,
  compact = false
): string {
  if (notation === 'en') return symbol;
  const match = symbol.match(/^([A-G][#b]?)(m?)(.*)$/);
  if (!match) return symbol;
  const rootFr = ENGLISH_TO_FRENCH_CLASS[match[1]] ?? match[1];
  const isMinor = match[2] === 'm';
  const rest = match[3] ?? '';
  if (compact) {
    return isMinor ? `${rootFr}m${rest}` : `${rootFr}${rest}`;
  }
  return isMinor ? `${rootFr} min${rest}` : `${rootFr} maj${rest}`;
}

export function getChordPrimaryLabel(chord: ChordSlot, notation: NoteNotation): string {
  return notation === 'en' ? chord.symbol : chord.shortFrench;
}

export function getChordSecondaryLabel(chord: ChordSlot, notation: NoteNotation): string {
  return notation === 'en' ? chord.shortFrench : chord.symbol;
}

export function getChordDetailLabel(chord: ChordSlot, notation: NoteNotation): string {
  return notation === 'en' ? `${chord.symbol} (${chord.frenchName})` : `${chord.frenchName} (${chord.symbol})`;
}

export function getMelodyPrimaryLabel(slot: MelodySlot, notation: NoteNotation): string {
  return notation === 'en' ? noteToEnglishClass(slot.note) : slot.frenchLabel;
}

export function getMelodySecondaryLabel(
  slot: MelodySlot,
  shiftedNote: string,
  notation: NoteNotation
): string {
  return notation === 'en' ? `${shiftedNote} · ${slot.frenchLabel}` : shiftedNote;
}

/** Traduit dynamiquement le label d'une case du séquenceur (note ou accord) selon FR / EN */
export function formatEventStepLabel(
  ev: Pick<LooperNoteEvent, 'type' | 'notes' | 'label'>,
  notation: NoteNotation
): string {
  if (ev.type === 'note' && ev.notes[0]) {
    if (ev.notes.length >= 2 && ev.notes[1]) {
      return `${formatNoteLabel(ev.notes[0], notation, false)}+${formatNoteLabel(ev.notes[1], notation, false)}`;
    }
    return formatNoteLabel(ev.notes[0], notation, false);
  }
  if (ev.type === 'chord') {
    return formatChordSymbol(ev.label, notation, true);
  }
  return ev.label;
}

const NOTE_CLASS_TO_SEMITONE: Record<string, number> = {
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

function parseNoteToMidiLocal(note: string): number | null {
  const m = note.match(/^([A-G][#b]?)(-?\d)$/);
  if (!m) return null;
  const pc = NOTE_CLASS_TO_SEMITONE[m[1]];
  if (pc === undefined) return null;
  return (parseInt(m[2], 10) + 1) * 12 + pc;
}

const OPEN_STRINGS_BY_INSTRUMENT: Partial<Record<InstrumentId, number[]>> = {
  ukulele: [67, 60, 64, 69], // G4, C4, E4, A4
  guitar: [40, 45, 50, 55, 59, 64], // E2..E4
  guitar_nylon: [40, 45, 50, 55, 59, 64],
  guitar_electric: [40, 45, 50, 55, 59, 64],
  synth_bass: [28, 33, 38, 43], // E1..G2
  violin: [55, 62, 69, 76], // G3..E5
  cello: [36, 43, 50, 57], // C2..A3
};

const DOUBLE_NOTE_DISABLED_INSTRUMENTS = new Set<InstrumentId>([
  'drums',
  'techno_kick',
  'sampler',
  'flute',
  'sax',
  'trumpet',
  'trombone',
  'stylophone',
]);

export function supportsMelodyDoubleNote(instrumentId: InstrumentId): boolean {
  return !DOUBLE_NOTE_DISABLED_INSTRUMENTS.has(instrumentId);
}

/**
 * Compute 1 or 2 scale-faithful, ergonomically playable notes for a melody key press.
 * - 'off': single melody note
 * - 'open': melody note + an in-scale open string (or scale tonic/fifth drone on keyboards/kalimba)
 * - 'harmony': melody note + its diatonic 3rd inside the active scale
 */
export function resolveMelodyDoubleNotes(
  slot: MelodySlot,
  scale: ScaleDefinition,
  instrumentId: InstrumentId,
  octaveShift: number,
  mode: MelodyDoubleMode
): { preOffsetNotes: string[]; finalNotes: string[] } {
  const cfg = getInstrumentById(instrumentId);
  const instOctave = cfg.octaveOffset ?? 0;
  const basePreOffset = transposeNote(slot.note, octaveShift);
  const baseFinal = transposeNote(basePreOffset, instOctave);

  if (mode === 'off' || !supportsMelodyDoubleNote(instrumentId)) {
    return { preOffsetNotes: [basePreOffset], finalNotes: [baseFinal] };
  }

  let mainMidi = parseNoteToMidiLocal(baseFinal);
  if (mainMidi === null) {
    return { preOffsetNotes: [basePreOffset], finalNotes: [baseFinal] };
  }

  // On Ukulele, keep the melody note in the natural 1st-position range (C4..C5) so double-notes stay on frets 0..4
  if (instrumentId === 'ukulele') {
    while (mainMidi < 60) mainMidi += 12;
    while (mainMidi > 72) mainMidi -= 12;
  }

  const scaleMidis = scale.melody
    .map((m) => parseNoteToMidiLocal(m.note))
    .filter((m): m is number => m !== null);
  const scalePcs = new Set(scaleMidis.map((m) => ((m % 12) + 12) % 12));
  const tonicPc = scaleMidis[0] !== undefined ? ((scaleMidis[0] % 12) + 12) % 12 : 0;
  const fifthPc = scaleMidis[4] !== undefined ? ((scaleMidis[4] % 12) + 12) % 12 : (tonicPc + 7) % 12;
  const mainPc = ((mainMidi % 12) + 12) % 12;

  let companionMidi: number | null = null;

  if (mode === 'open') {
    const openStrings = OPEN_STRINGS_BY_INSTRUMENT[instrumentId];
    if (openStrings && openStrings.length > 0) {
      // Strictly keep open strings that belong to the active scale AND differ from the melody note
      const validOpen = openStrings.filter((om) => {
        const pc = ((om % 12) + 12) % 12;
        return scalePcs.has(pc) && pc !== mainPc;
      });
      if (validOpen.length > 0) {
        let bestMidi = validOpen[0];
        let bestScore = Infinity;
        for (const om of validOpen) {
          const pc = ((om % 12) + 12) % 12;
          const semitoneDiff = Math.abs(mainMidi - om);
          const pcDist = Math.min((mainPc - pc + 12) % 12, (pc - mainPc + 12) % 12);
          let score = Math.abs(semitoneDiff - 5) * 0.6;
          // Strongly prefer the scale's tonic or fifth open string as a musical drone
          if (pc === tonicPc) score -= 4.5;
          else if (pc === fifthPc) score -= 3.2;
          // Avoid picking the exact physical string where mainMidi naturally sits in 1st position (frets 1..4)
          if (mainMidi - om >= 1 && mainMidi - om <= 4) score += 9;
          // Avoid harsh 1-semitone minor-2nd clash when another in-scale open string exists
          if (pcDist === 1) score += 10;
          if (semitoneDiff === 0) score += 12;
          // On bowed strings (violin/cello), strongly prefer an adjacent string distance (~5-7 semitones)
          if ((instrumentId === 'violin' || instrumentId === 'cello') && semitoneDiff > 10) {
            score += 8;
          }
          if (score < bestScore) {
            bestScore = score;
            bestMidi = om;
          }
        }
        companionMidi = bestMidi;
      }
    }

    // Fallback for keyboards / kalimba / harp / synths: scale tonic (or fifth) drone comfortably below melody
    if (companionMidi === null) {
      const targetPc = mainPc === tonicPc ? fifthPc : tonicPc;
      let drone = mainMidi - ((mainPc - targetPc + 12) % 12);
      if (drone === mainMidi) drone -= 12;
      if (mainMidi - drone < 3) drone -= 12;
      if (mainMidi - drone > 10) drone += 12;
      companionMidi = drone;
    }
  } else if (mode === 'harmony') {
    // Diatonic 3rd inside the active scale (2 scale degrees up from the melody note)
    const baseMel = scale.melody;
    const degIdx = slot.index % 7;
    const thirdSlot = baseMel[(degIdx + 2) % 7];
    const thirdRefMidi = thirdSlot ? parseNoteToMidiLocal(thirdSlot.note) : null;
    if (thirdRefMidi !== null) {
      const thirdPc = ((thirdRefMidi % 12) + 12) % 12;
      const upInterval = (thirdPc - mainPc + 12) % 12 || 12;
      let harmMidi = mainMidi + upInterval;
      // Keep Ukulele harmony in 1st position (C4..C#5, frets 0..4) by using the diatonic 3rd/6th inversion when near top
      if (instrumentId === 'ukulele' && harmMidi > 73) {
        harmMidi -= 12;
      }
      companionMidi = harmMidi;
    }
  }

  if (companionMidi === null || companionMidi === mainMidi) {
    const finalMain = midiToNote(mainMidi);
    const preMain = midiToNote(mainMidi - instOctave * 12);
    return { preOffsetNotes: [preMain], finalNotes: [finalMain] };
  }

  const finalNotes = [midiToNote(mainMidi), midiToNote(companionMidi)];
  const preOffsetNotes = [
    midiToNote(mainMidi - instOctave * 12),
    midiToNote(companionMidi - instOctave * 12),
  ];
  return { preOffsetNotes, finalNotes };
}

/**
 * Build a musical 4-step 2-string pinch pattern (fingerpicking) from a chord's 4 notes.
 * Every step pairs 2 distinct pitches from the chord so it sounds rich on Ukulele, Guitar, Piano, and Kalimba.
 */
export function buildChordPinchPairs(notes: string[]): string[][] {
  if (notes.length <= 1) return [notes];
  if (notes.length === 2) return [[notes[0], notes[1]]];

  const uniqueDistinctPair = (a: string, b: string, fallbacks: Array<[string, string]>): string[] => {
    if (a !== b) return [a, b];
    for (const [fa, fb] of fallbacks) {
      if (fa !== fb) return [fa, fb];
    }
    return [a];
  };

  const n0 = notes[0];
  const n1 = notes[1];
  const n2 = notes[2] ?? notes[1];
  const n3 = notes[3] ?? notes[notes.length - 1];

  return [
    uniqueDistinctPair(n0, n3, [
      [n0, n2],
      [n1, n3],
    ]),
    uniqueDistinctPair(n1, n2, [
      [n1, n3],
      [n0, n2],
    ]),
    uniqueDistinctPair(n1, n3, [
      [n0, n2],
      [n1, n2],
    ]),
    uniqueDistinctPair(n0, n2, [
      [n2, n3],
      [n1, n3],
    ]),
  ];
}

/** Affiche le nom de la gamme avec son équivalent anglais si mode EN actif */
export function formatScaleDisplayName(scale: ScaleDefinition, notation: NoteNotation): string {
  if (notation === 'fr') return scale.name;
  const tonic = scale.chords[0]?.symbol ?? '';
  if (!tonic) return scale.name;
  const engRoot = tonic.replace(/m$/, '');
  const isMinor = tonic.endsWith('m');
  const engName = isMinor ? `${engRoot} Minor` : `${engRoot} Major`;
  return `${engName} (${scale.name})`;
}

interface ScaleBlueprint {
  id: string;
  name: string;
  mood: string;
  rootMidi: number;
  mode: 'major' | 'minor';
  useFlats?: boolean;
}

const SCALE_BLUEPRINTS: ScaleBlueprint[] = [
  { id: 'a-minor', name: 'La Mineur', mood: 'Mélancolique', rootMidi: 57, mode: 'minor' },
  { id: 'c-major', name: 'Do Majeur', mood: 'Lumineux', rootMidi: 60, mode: 'major' },
  { id: 'd-minor', name: 'Ré Mineur', mood: 'Cinématique', rootMidi: 62, mode: 'minor', useFlats: true },
  { id: 'g-major', name: 'Sol Majeur', mood: 'Chaleureux', rootMidi: 55, mode: 'major' },
  { id: 'e-minor', name: 'Mi Mineur', mood: 'Nocturne', rootMidi: 64, mode: 'minor' },
  { id: 'f-major', name: 'Fa Majeur', mood: 'Doux', rootMidi: 53, mode: 'major', useFlats: true },
  { id: 'c-minor', name: 'Do Mineur', mood: 'Profond', rootMidi: 60, mode: 'minor', useFlats: true },
  { id: 'd-major', name: 'Ré Majeur', mood: 'Énergique', rootMidi: 62, mode: 'major' },
];

const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11, 12];
const MINOR_INTERVALS = [0, 2, 3, 5, 7, 8, 10, 12];

const MAJOR_CHORD_SPECS: Array<{ degree: number; quality: 'maj' | 'min'; roman: string }> = [
  { degree: 0, quality: 'maj', roman: 'I' },
  { degree: 1, quality: 'min', roman: 'ii' },
  { degree: 2, quality: 'min', roman: 'iii' },
  { degree: 3, quality: 'maj', roman: 'IV' },
  { degree: 4, quality: 'maj', roman: 'V' },
  { degree: 5, quality: 'min', roman: 'vi' },
];

const MINOR_CHORD_SPECS: Array<{ degree: number; quality: 'maj' | 'min'; roman: string }> = [
  { degree: 0, quality: 'min', roman: 'i' },
  { degree: 2, quality: 'maj', roman: 'III' },
  { degree: 3, quality: 'min', roman: 'iv' },
  { degree: 4, quality: 'min', roman: 'v' },
  { degree: 5, quality: 'maj', roman: 'VI' },
  { degree: 6, quality: 'maj', roman: 'VII' },
];

/** Authentic 1st-position soprano Ukulele chord shapes ordered [G4, C4, E4, A4] (frets 0..4, Ab = 5-3-4-3) */
const UKULELE_FIRST_POS_SHAPES: Record<string, [number, number, number, number]> = {
  C: [0, 0, 0, 3],
  Cm: [0, 3, 3, 3],
  'C#': [1, 1, 1, 4],
  Db: [1, 1, 1, 4],
  'C#m': [1, 1, 0, 4],
  Dbm: [1, 1, 0, 4],
  D: [2, 2, 2, 0],
  Dm: [2, 2, 1, 0],
  'D#': [0, 3, 3, 1],
  Eb: [0, 3, 3, 1],
  'D#m': [3, 3, 2, 1],
  Ebm: [3, 3, 2, 1],
  E: [4, 4, 4, 2],
  Em: [0, 4, 3, 2],
  F: [2, 0, 1, 0],
  Fm: [1, 0, 1, 3],
  'F#': [3, 1, 2, 1],
  Gb: [3, 1, 2, 1],
  'F#m': [2, 1, 2, 0],
  Gbm: [2, 1, 2, 0],
  G: [0, 2, 3, 2],
  Gm: [0, 2, 3, 1],
  'G#': [5, 3, 4, 3],
  Ab: [5, 3, 4, 3],
  'G#m': [4, 3, 4, 2],
  Abm: [4, 3, 4, 2],
  A: [2, 1, 0, 0],
  Am: [2, 0, 0, 0],
  'A#': [3, 2, 1, 1],
  Bb: [3, 2, 1, 1],
  'A#m': [3, 1, 1, 1],
  Bbm: [3, 1, 1, 1],
  B: [4, 3, 2, 2],
  Bm: [4, 2, 2, 2],
};

function buildScale(bp: ScaleBlueprint): ScaleDefinition {
  const intervals = bp.mode === 'major' ? MAJOR_INTERVALS : MINOR_INTERVALS;
  const chordSpecs = bp.mode === 'major' ? MAJOR_CHORD_SPECS : MINOR_CHORD_SPECS;

  const chords: ChordSlot[] = chordSpecs.map((spec, index) => {
    const keySlot = CHORD_KEY_SLOTS[index];
    const semitoneOffset = intervals[spec.degree];
    let chordRoot = bp.rootMidi + semitoneOffset;
    while (chordRoot >= 60) chordRoot -= 12;
    while (chordRoot < 48) chordRoot += 12;

    const third = spec.quality === 'maj' ? 4 : 3;
    const fifth = 7;

    const notes = [
      midiToNote(chordRoot),
      midiToNote(chordRoot + fifth),
      midiToNote(chordRoot + 12),
      midiToNote(chordRoot + 12 + third),
    ];

    const rawClass = midiToNoteClass(chordRoot);
    const displayRoot = bp.useFlats && FLAT_DISPLAY_SYMBOLS[rawClass] ? FLAT_DISPLAY_SYMBOLS[rawClass] : rawClass;
    const frenchRoot = FRENCH_NOTES[rawClass] || displayRoot;
    const symbol = spec.quality === 'min' ? `${displayRoot}m` : displayRoot;
    const frenchName = spec.quality === 'min' ? `${frenchRoot} Mineur` : `${frenchRoot} Majeur`;
    const shortFrench = spec.quality === 'min' ? `${frenchRoot} min` : `${frenchRoot} maj`;

    // Authentic 1st-position high-G soprano ukulele voicing (G4-C4-E4-A4, frets 0..4)
    const ukeOpenMidi: [number, number, number, number] = [67, 60, 64, 69];
    const ukeShape = UKULELE_FIRST_POS_SHAPES[symbol];
    let ukuleleNotes: string[];
    if (ukeShape) {
      ukuleleNotes = ukeShape.map((fret, idx) => midiToNote(ukeOpenMidi[idx] + fret));
    } else {
      const foldToFirstPos = (m: number) => {
        let v = m;
        while (v < 60) v += 12;
        while (v > 73) v -= 12;
        return v;
      };
      ukuleleNotes = [
        midiToNote(foldToFirstPos(chordRoot + fifth)),
        midiToNote(foldToFirstPos(chordRoot)),
        midiToNote(foldToFirstPos(chordRoot + third)),
        midiToNote(foldToFirstPos(chordRoot + 12)),
      ];
    }

    return {
      index,
      code: keySlot.code,
      qwertyLabel: keySlot.qwerty,
      azertyLabel: keySlot.azerty,
      symbol,
      frenchName,
      shortFrench,
      roman: spec.roman,
      notes,
      ukuleleNotes,
    };
  });

  let melodyRoot = bp.rootMidi;
  while (melodyRoot < 57) melodyRoot += 12;
  while (melodyRoot > 67) melodyRoot -= 12;

  const melody: MelodySlot[] = intervals.map((semitones, index) => {
    const keySlot = MELODY_KEY_SLOTS[index];
    const midi = melodyRoot + semitones;
    const noteClass = midiToNoteClass(midi);
    return {
      index,
      code: keySlot.code,
      qwertyLabel: keySlot.qwerty,
      azertyLabel: keySlot.azerty,
      note: midiToNote(midi),
      frenchLabel: FRENCH_NOTES[noteClass] || noteClass,
      degree: index + 1,
    };
  });

  return {
    id: bp.id,
    name: bp.name,
    mood: bp.mood,
    rootFrench: FRENCH_NOTES[midiToNoteClass(bp.rootMidi)] || 'Do',
    chords,
    melody,
  };
}

export const SCALES: ScaleDefinition[] = SCALE_BLUEPRINTS.map(buildScale);

export function getScaleById(scaleId: string): ScaleDefinition {
  return SCALES.find((s) => s.id === scaleId) ?? SCALES[0];
}

export function getInstrumentById(id: InstrumentId): InstrumentConfig {
  return INSTRUMENTS.find((i) => i.id === id) ?? INSTRUMENTS[0];
}

export const PRESET_GROOVES: PresetGroove[] = [
  {
    id: 'lofi-melancolique',
    name: 'Doux et Mélancolique',
    style: 'Calme · 86 BPM',
    bpm: 86,
    scaleId: 'a-minor',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 7, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 10, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 0, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 2, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 6, instrument: 'drums', type: 'drum', notes: ['openhat'], label: 'Ch. ouvert', fullLabel: 'Charley ouvert', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 10, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 14, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 0, instrument: 'piano', type: 'chord', notes: ['A2', 'E3', 'A3', 'C4'], label: 'Am', fullLabel: 'Am — La Mineur', duration: '2n' },
      { step: 4, instrument: 'piano', type: 'chord', notes: ['F3', 'C4', 'F4', 'A4'], label: 'F', fullLabel: 'F — Fa Majeur', duration: '2n' },
      { step: 8, instrument: 'piano', type: 'chord', notes: ['C3', 'G3', 'C4', 'E4'], label: 'C', fullLabel: 'C — Do Majeur', duration: '2n' },
      { step: 12, instrument: 'piano', type: 'chord', notes: ['G3', 'D4', 'G4', 'B4'], label: 'G', fullLabel: 'G — Sol Majeur', duration: '2n' },
    ],
  },
  {
    id: 'ile-ukulele',
    name: 'Soleil Ukulélé',
    style: 'Acoustique · 110 BPM',
    bpm: 110,
    scaleId: 'c-major',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 6, instrument: 'drums', type: 'drum', notes: ['perc'], label: 'Percu', fullLabel: 'Percussion', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['clap'], label: 'Claquement', fullLabel: 'Claquement', duration: '16n' },
      { step: 2, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 10, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 0, instrument: 'ukulele', type: 'chord', notes: ['G4', 'C4', 'E4', 'C5'], label: 'C', fullLabel: 'C — Do Majeur', duration: '4n' },
      { step: 3, instrument: 'ukulele', type: 'chord', notes: ['G4', 'C4', 'E4', 'C5'], label: 'C', fullLabel: 'C — Do Majeur', duration: '8n' },
      { step: 4, instrument: 'ukulele', type: 'chord', notes: ['G4', 'B4', 'D4', 'G4'], label: 'G', fullLabel: 'G — Sol Majeur', duration: '4n' },
      { step: 8, instrument: 'ukulele', type: 'chord', notes: ['G4', 'C4', 'E4', 'A4'], label: 'Am', fullLabel: 'Am — La Mineur', duration: '4n' },
      { step: 12, instrument: 'ukulele', type: 'chord', notes: ['A4', 'C4', 'F4', 'A4'], label: 'F', fullLabel: 'F — Fa Majeur', duration: '4n' },
    ],
  },
  {
    id: 'cinema-cordes',
    name: 'Cinéma Violoncelle & Violon',
    style: 'Émotif · 84 BPM',
    bpm: 84,
    scaleId: 'd-minor',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['tomLow'], label: 'Tom grave', fullLabel: 'Tom grave', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 0, instrument: 'cello', type: 'note', notes: ['D2'], label: 'Ré', fullLabel: 'Ré — Violoncelle', duration: '1n' },
      { step: 8, instrument: 'cello', type: 'note', notes: ['A#1'], label: 'Sib', fullLabel: 'Sib — Violoncelle', duration: '1n' },
      { step: 0, instrument: 'violin', type: 'note', notes: ['A4'], label: 'La', fullLabel: 'La — Violon', duration: '2n' },
      { step: 8, instrument: 'violin', type: 'note', notes: ['F4'], label: 'Fa', fullLabel: 'Fa — Violon', duration: '2n' },
    ],
  },
  {
    id: 'kalimba-zen',
    name: 'Kalimba & Nappe',
    style: 'Doux · 94 BPM',
    bpm: 94,
    scaleId: 'g-major',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['perc'], label: 'Percu', fullLabel: 'Percussion', duration: '16n' },
      { step: 0, instrument: 'synth_pad', type: 'chord', notes: ['G3', 'D4', 'G4', 'B4'], label: 'G', fullLabel: 'G — Sol Majeur', duration: '1n' },
      { step: 8, instrument: 'synth_pad', type: 'chord', notes: ['E3', 'B3', 'E4', 'G4'], label: 'Em', fullLabel: 'Em — Mi Mineur', duration: '1n' },
      { step: 0, instrument: 'kalimba', type: 'note', notes: ['G4'], label: 'Sol', fullLabel: 'Sol — Kalimba', duration: '4n' },
      { step: 3, instrument: 'kalimba', type: 'note', notes: ['B4'], label: 'Si', fullLabel: 'Si — Kalimba', duration: '4n' },
      { step: 6, instrument: 'kalimba', type: 'note', notes: ['D5'], label: 'Ré', fullLabel: 'Ré — Kalimba', duration: '4n' },
      { step: 10, instrument: 'kalimba', type: 'note', notes: ['E5'], label: 'Mi', fullLabel: 'Mi — Kalimba', duration: '4n' },
      { step: 13, instrument: 'kalimba', type: 'note', notes: ['D5'], label: 'Ré', fullLabel: 'Ré — Kalimba', duration: '4n' },
    ],
  },
  {
    id: 'electro-synthe',
    name: 'Synthétiseur & Cuivres',
    style: 'Électro · 118 BPM',
    bpm: 118,
    scaleId: 'e-minor',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['clap'], label: 'Claquement', fullLabel: 'Claquement', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['clap'], label: 'Claquement', fullLabel: 'Claquement', duration: '16n' },
      { step: 2, instrument: 'drums', type: 'drum', notes: ['openhat'], label: 'Ch. ouvert', fullLabel: 'Charley ouvert', duration: '16n' },
      { step: 6, instrument: 'drums', type: 'drum', notes: ['openhat'], label: 'Ch. ouvert', fullLabel: 'Charley ouvert', duration: '16n' },
      { step: 10, instrument: 'drums', type: 'drum', notes: ['openhat'], label: 'Ch. ouvert', fullLabel: 'Charley ouvert', duration: '16n' },
      { step: 14, instrument: 'drums', type: 'drum', notes: ['openhat'], label: 'Ch. ouvert', fullLabel: 'Charley ouvert', duration: '16n' },
      { step: 0, instrument: 'synth_bass', type: 'note', notes: ['E2'], label: 'Mi', fullLabel: 'Mi — Basse Synthé', duration: '8n' },
      { step: 4, instrument: 'synth_bass', type: 'note', notes: ['E2'], label: 'Mi', fullLabel: 'Mi — Basse Synthé', duration: '8n' },
      { step: 8, instrument: 'synth_bass', type: 'note', notes: ['C2'], label: 'Do', fullLabel: 'Do — Basse Synthé', duration: '8n' },
      { step: 12, instrument: 'synth_bass', type: 'note', notes: ['D2'], label: 'Ré', fullLabel: 'Ré — Basse Synthé', duration: '8n' },
      { step: 0, instrument: 'stylophone', type: 'note', notes: ['E4'], label: 'Mi', fullLabel: 'Mi — Stylophone', duration: '8n' },
      { step: 3, instrument: 'stylophone', type: 'note', notes: ['G4'], label: 'Sol', fullLabel: 'Sol — Stylophone', duration: '8n' },
      { step: 6, instrument: 'stylophone', type: 'note', notes: ['B4'], label: 'Si', fullLabel: 'Si — Stylophone', duration: '8n' },
    ],
  },
  {
    id: 'techno-boum-boum',
    name: 'Techno Boum-Boum (Club A+B)',
    style: 'Techno · 132 BPM · 2 sections',
    bpm: 132,
    scaleId: 'e-minor',
    chainSections: true,
    events: [
      // Section A : Mise en place Boum 909 + Rumble + Hat Off
      { section: 'A', step: 0, instrument: 'techno_kick', type: 'techno', notes: ['kick909'], label: 'Boum 909', fullLabel: 'Boum 909 Club', duration: '16n' },
      { section: 'A', step: 4, instrument: 'techno_kick', type: 'techno', notes: ['kick909'], label: 'Boum 909', fullLabel: 'Boum 909 Club', duration: '16n' },
      { section: 'A', step: 8, instrument: 'techno_kick', type: 'techno', notes: ['kick909'], label: 'Boum 909', fullLabel: 'Boum 909 Club', duration: '16n' },
      { section: 'A', step: 12, instrument: 'techno_kick', type: 'techno', notes: ['kick909'], label: 'Boum 909', fullLabel: 'Boum 909 Club', duration: '16n' },
      { section: 'A', step: 2, instrument: 'techno_kick', type: 'techno', notes: ['rumble'], label: 'Rumble', fullLabel: 'Rumble Berlin', duration: '16n' },
      { section: 'A', step: 6, instrument: 'techno_kick', type: 'techno', notes: ['rumble'], label: 'Rumble', fullLabel: 'Rumble Berlin', duration: '16n' },
      { section: 'A', step: 10, instrument: 'techno_kick', type: 'techno', notes: ['rumble'], label: 'Rumble', fullLabel: 'Rumble Berlin', duration: '16n' },
      { section: 'A', step: 14, instrument: 'techno_kick', type: 'techno', notes: ['rumble'], label: 'Rumble', fullLabel: 'Rumble Berlin', duration: '16n' },
      { section: 'A', step: 2, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'A', step: 6, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'A', step: 10, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'A', step: 14, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'A', step: 0, instrument: 'synth_bass', type: 'note', notes: ['E2'], label: 'Mi', fullLabel: 'Mi — Basse Synthé', duration: '16n' },
      { section: 'A', step: 6, instrument: 'synth_bass', type: 'note', notes: ['G2'], label: 'Sol', fullLabel: 'Sol — Basse Synthé', duration: '16n' },
      { section: 'A', step: 10, instrument: 'synth_bass', type: 'note', notes: ['B2'], label: 'Si', fullLabel: 'Si — Basse Synthé', duration: '16n' },
      // Section B : Drop Hard Kick + Clap + Acid 303 + Basse dynamique
      { section: 'B', step: 0, instrument: 'techno_kick', type: 'techno', notes: ['hardkick'], label: 'Boum Hard', fullLabel: 'Boum Hard Rave', duration: '16n' },
      { section: 'B', step: 4, instrument: 'techno_kick', type: 'techno', notes: ['hardkick'], label: 'Boum Hard', fullLabel: 'Boum Hard Rave', duration: '16n' },
      { section: 'B', step: 8, instrument: 'techno_kick', type: 'techno', notes: ['hardkick'], label: 'Boum Hard', fullLabel: 'Boum Hard Rave', duration: '16n' },
      { section: 'B', step: 12, instrument: 'techno_kick', type: 'techno', notes: ['hardkick'], label: 'Boum Hard', fullLabel: 'Boum Hard Rave', duration: '16n' },
      { section: 'B', step: 4, instrument: 'techno_kick', type: 'techno', notes: ['clap909'], label: 'Clap 909', fullLabel: 'Clap 909 Club', duration: '16n' },
      { section: 'B', step: 12, instrument: 'techno_kick', type: 'techno', notes: ['clap909'], label: 'Clap 909', fullLabel: 'Clap 909 Club', duration: '16n' },
      { section: 'B', step: 2, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'B', step: 6, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'B', step: 10, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'B', step: 14, instrument: 'techno_kick', type: 'techno', notes: ['hatoff'], label: 'Hat Off', fullLabel: 'Hat Techno (Tss)', duration: '16n' },
      { section: 'B', step: 3, instrument: 'techno_kick', type: 'techno', notes: ['acidzap'], label: 'Acid Zap', fullLabel: 'Laser Acid 303', duration: '16n' },
      { section: 'B', step: 9, instrument: 'techno_kick', type: 'techno', notes: ['acidzap'], label: 'Acid Zap', fullLabel: 'Laser Acid 303', duration: '16n' },
      { section: 'B', step: 15, instrument: 'techno_kick', type: 'techno', notes: ['acidzap'], label: 'Acid Zap', fullLabel: 'Laser Acid 303', duration: '16n' },
      { section: 'B', step: 0, instrument: 'synth_bass', type: 'note', notes: ['E2'], label: 'Mi', fullLabel: 'Mi — Basse Synthé', duration: '16n' },
      { section: 'B', step: 3, instrument: 'synth_bass', type: 'note', notes: ['E2'], label: 'Mi', fullLabel: 'Mi — Basse Synthé', duration: '16n' },
      { section: 'B', step: 6, instrument: 'synth_bass', type: 'note', notes: ['G2'], label: 'Sol', fullLabel: 'Sol — Basse Synthé', duration: '16n' },
      { section: 'B', step: 10, instrument: 'synth_bass', type: 'note', notes: ['B2'], label: 'Si', fullLabel: 'Si — Basse Synthé', duration: '16n' },
      { section: 'B', step: 14, instrument: 'synth_bass', type: 'note', notes: ['D2'], label: 'Ré', fullLabel: 'Ré — Basse Synthé', duration: '16n' },
    ],
  },
  {
    id: 'pop-lumineuse',
    name: 'Pop Lumineuse',
    style: 'Pop · 108 BPM',
    bpm: 108,
    scaleId: 'c-major',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 6, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 0, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 2, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 6, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 10, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['hihat'], label: 'Charley', fullLabel: 'Charley fermé', duration: '16n' },
      { step: 14, instrument: 'drums', type: 'drum', notes: ['openhat'], label: 'Ch. ouvert', fullLabel: 'Charley ouvert', duration: '16n' },
      { step: 0, instrument: 'electric_piano', type: 'chord', notes: ['C3', 'G3', 'C4', 'E4'], label: 'C', fullLabel: 'C — Do Majeur', duration: '4n' },
      { step: 4, instrument: 'electric_piano', type: 'chord', notes: ['G3', 'B3', 'D4', 'G4'], label: 'G', fullLabel: 'G — Sol Majeur', duration: '4n' },
      { step: 8, instrument: 'electric_piano', type: 'chord', notes: ['A2', 'E3', 'A3', 'C4'], label: 'Am', fullLabel: 'Am — La Mineur', duration: '4n' },
      { step: 12, instrument: 'electric_piano', type: 'chord', notes: ['F3', 'A3', 'C4', 'F4'], label: 'F', fullLabel: 'F — Fa Majeur', duration: '4n' },
      { step: 0, instrument: 'synth_bass', type: 'note', notes: ['C2'], label: 'Do', fullLabel: 'Do — Basse Synthé', duration: '4n' },
      { step: 4, instrument: 'synth_bass', type: 'note', notes: ['G2'], label: 'Sol', fullLabel: 'Sol — Basse Synthé', duration: '4n' },
      { step: 8, instrument: 'synth_bass', type: 'note', notes: ['A2'], label: 'La', fullLabel: 'La — Basse Synthé', duration: '4n' },
      { step: 12, instrument: 'synth_bass', type: 'note', notes: ['F2'], label: 'Fa', fullLabel: 'Fa — Basse Synthé', duration: '4n' },
    ],
  },
  {
    id: 'reggaeton-soleil',
    name: 'Reggaeton Soleil',
    style: 'Dembow · 96 BPM',
    bpm: 96,
    scaleId: 'a-minor',
    events: [
      { step: 0, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 3, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 4, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 6, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 8, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 11, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 12, instrument: 'drums', type: 'drum', notes: ['kick'], label: 'Grosse c.', fullLabel: 'Grosse caisse', duration: '16n' },
      { step: 14, instrument: 'drums', type: 'drum', notes: ['snare'], label: 'Caisse cl.', fullLabel: 'Caisse claire', duration: '16n' },
      { step: 10, instrument: 'drums', type: 'drum', notes: ['perc'], label: 'Percu', fullLabel: 'Percussion', duration: '16n' },
      { step: 0, instrument: 'marimba', type: 'chord', notes: ['A3', 'C4', 'E4'], label: 'Am', fullLabel: 'Am — La Mineur', duration: '8n' },
      { step: 6, instrument: 'marimba', type: 'chord', notes: ['F3', 'A3', 'C4'], label: 'F', fullLabel: 'F — Fa Majeur', duration: '8n' },
      { step: 8, instrument: 'marimba', type: 'chord', notes: ['C4', 'E4', 'G4'], label: 'C', fullLabel: 'C — Do Majeur', duration: '8n' },
      { step: 14, instrument: 'marimba', type: 'chord', notes: ['G3', 'B3', 'D4'], label: 'G', fullLabel: 'G — Sol Majeur', duration: '8n' },
      { step: 0, instrument: 'synth_bass', type: 'note', notes: ['A2'], label: 'La', fullLabel: 'La — Basse Synthé', duration: '4n' },
      { step: 8, instrument: 'synth_bass', type: 'note', notes: ['C2'], label: 'Do', fullLabel: 'Do — Basse Synthé', duration: '4n' },
      { step: 12, instrument: 'synth_bass', type: 'note', notes: ['G2'], label: 'Sol', fullLabel: 'Sol — Basse Synthé', duration: '4n' },
    ],
  },
];
