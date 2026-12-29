import { DrumPadId, InstrumentId, KeyboardLayout } from '../types/music';

export type GameFeatureKey =
  | 'melody4'
  | 'melody8'
  | 'chords6'
  | 'transport'
  | 'slots3'
  | 'slots6'
  | 'drumsLanes'
  | 'stepRec'
  | 'arp'
  | 'octave'
  | 'scales'
  | 'library'
  | 'realBoard'
  | 'fxControls'
  | 'livePunchFx'
  | 'sections'
  | 'addSection'
  | 'mixer'
  | 'fxModal'
  | 'presets'
  | 'sampleStudio'
  | 'tablature'
  | 'songsExport'
  | 'lcd'
  | 'sync'
  | 'midiMode';

export type GameDemoTarget =
  | `melody:${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | `chord:${0 | 1 | 2 | 3 | 4 | 5}`
  | `slot:${0 | 1 | 2 | 3 | 4 | 5}`
  | `step:${number}`
  | `drumLane:${DrumPadId}`
  | 'play'
  | 'rec'
  | 'metronome'
  | 'undo'
  | 'stepRec'
  | 'arp'
  | 'octDown'
  | 'octUp'
  | 'library'
  | 'scale'
  | 'realGuide'
  | 'fxControls'
  | 'livePunchFx'
  | 'secA'
  | 'secB'
  | 'addSection'
  | 'copyAB'
  | 'chain'
  | 'mixer'
  | 'fxModal'
  | 'presets'
  | 'sampleStudio'
  | 'midi'
  | 'tablature'
  | 'songsExport'
  | 'lcd'
  | 'sync';

export type GameDemoSound =
  | { kind: 'melody'; index: number }
  | { kind: 'chord'; index: number; arpeggiate?: boolean; octaveOffset?: number }
  | { kind: 'drum'; pad: DrumPadId }
  | { kind: 'click' };

export interface GameDemoStep {
  target: GameDemoTarget;
  caption: (layout: KeyboardLayout) => string;
  /** Durée d'affichage calme (ms) pour les touches déjà connues */
  durationMs: number;
  sound?: GameDemoSound;
  /**
   * Vrai UNIQUEMENT lors de la première découverte d'une nouvelle touche/fonction :
   * la démonstration marque une pause et affiche une petite bulle explicative pointant sur la touche !
   */
  isNewKey?: boolean;
  popupTitle?: (layout: KeyboardLayout) => string;
  popupRole?: string;
  popupAction?: (layout: KeyboardLayout) => string;
}

export type GameLessonId =
  // Chapitre 1 — Mélodie 1 (Premiers pas au Piano)
  | 'L01_FOUR_NOTES'
  | 'L02_CHORDS_MELODY'
  | 'L03_METRONOME_REC'
  // Chapitre 2 — Mélodie 2 (Superposer Guitare, Batterie & Basse)
  | 'L04_GUITAR_BASE'
  | 'L05_DRUMS_GROOVE'
  | 'L06_BASS_LAYER'
  // Chapitre 3 — Mélodie 3 (Pas à pas, Arpégiateur & Octaves)
  | 'L07_STEP_REC'
  | 'L08_ARPEGGIO_TIP'
  | 'L09_OCTAVES'
  // Chapitre 4 — Mélodie 4 (Gammes, Bibliothèque 30 instruments & Spéciaux)
  | 'L10_SCALES'
  | 'L11_LIBRARY_30'
  | 'L12_SPECIAL_INST'
  // Chapitre 5 — Mélodie 5 (Profondeur : BPM/Rév/Filtre, Effets Piste, Mixage)
  | 'L13_BPM_REV_FILT'
  | 'L14_TRACK_FX'
  | 'L15_MIXER_LIVE_FX'
  // Chapitre 6 — Mélodie 6 (Structurer une vraie chanson : A, B, C & Enchaîner)
  | 'L16_SECTION_A'
  | 'L17_COPY_TO_B'
  | 'L18_ADD_C_CHAIN'
  // Chapitre 7 — Mélodie 7 (Superpositions par section & Presets)
  | 'L19_LAYER_AB'
  | 'L20_PRESETS_INSPIRE'
  | 'L21_SONG_STRUCTURE'
  // Chapitre 8 — Mélodie 8 (Enregistrer sa voix ou un bruitage au micro)
  | 'L22_VOICE_OPEN'
  | 'L23_VOICE_FX'
  | 'L24_VOICE_IN_LOOP'
  // Chapitre 9 — Mélodie 9 (Mode Vrai Instrument & Tablatures PDF/GP5)
  | 'L25_REAL_BOARD_ON'
  | 'L26_REAL_BOARD_PLAY'
  | 'L27_TABLATURE_PDF_GP5'
  // Chapitre 10 — Mélodie 10 (Sauvegarder, Nommer, Spectacle Vidéo & Export)
  | 'L28_SAVE_AND_NAME'
  | 'L29_VIDEO_SHOW'
  | 'L30_EXPORT_SYNC'
  // Chapitre 11 — Mélodie 11 (Mode MIDI : Éditeur Piano-Roll)
  | 'L31_MIDI_OPEN'
  | 'L32_MIDI_EDIT_NOTES'
  | 'L33_MIDI_TRACKS'
  // Chapitre 12 — Mélodie 12 (Importer un MIDI, Changer son instrument & Final)
  | 'L34_MIDI_IMPORT'
  | 'L35_MIDI_SWAP_INST'
  | 'L36_MASTER_FINAL';

export interface GameChapterInfo {
  number: number;
  title: string;
  subtitle: string;
  scaleId: string;
  bpm: number;
  startInstrument: InstrumentId;
  chapterSlots: [
    InstrumentId,
    InstrumentId,
    InstrumentId,
    InstrumentId,
    InstrumentId,
    InstrumentId,
  ];
}

export interface GuidedGameLesson {
  id: GameLessonId;
  number: number;
  chapter: number;
  stepInChapter: 1 | 2 | 3;
  startsNewMelody: boolean;
  title: string;
  badge: string;
  featureDiscovered: string;
  difficulty: 'Débutant' | 'Facile' | 'Intermédiaire' | 'Avancé' | 'Maître';
  preferredInstrument?: InstrumentId;
  guidedSequencerSteps?: number[];
  targetCount: number;
  /** Texte calme du pop-up d'accueil avant de lancer la démo */
  briefingIntro: (layout: KeyboardLayout) => string;
  /** Astuce concrète (ex. appui court vs appui long) */
  proTip: (layout: KeyboardLayout) => string;
  getInstruction: (layout: KeyboardLayout) => string;
  getChecklist: (layout: KeyboardLayout) => string[];
  getKeys: (layout: KeyboardLayout) => string[];
  getHint: (layout: KeyboardLayout) => string;
  manualSummary: string;
  visibleSlots: number[];
  unlockedFeatures: GameFeatureKey[];
  demoSteps: GameDemoStep[];
  /** Indique si le niveau nécessite l'ouverture d'un écran spécial (MIDI, Micro, Tablature...) */
  focusAction?:
    | 'library'
    | 'fxModal'
    | 'mixer'
    | 'presets'
    | 'sampleStudio'
    | 'tablature'
    | 'songsExport'
    | 'lcd'
    | 'sync'
    | 'midi';
}

export const GAME_CHAPTERS: GameChapterInfo[] = [
  {
    number: 1,
    title: 'Mélodie 1 · Premiers pas au Piano',
    subtitle: 'Notes, accords, appui court/long et 1er enregistrement',
    scaleId: 'c-major',
    bpm: 88,
    startInstrument: 'piano',
    chapterSlots: ['piano', 'drums', 'guitar', 'kalimba', 'synth_bass', 'strings'],
  },
  {
    number: 2,
    title: 'Mélodie 2 · Superposer Guitare, Batterie & Basse',
    subtitle: 'Empiler 3 instruments ensemble comme un vrai groupe',
    scaleId: 'a-minor',
    bpm: 94,
    startInstrument: 'guitar',
    chapterSlots: ['piano', 'drums', 'guitar', 'synth_bass', 'kalimba', 'strings'],
  },
  {
    number: 3,
    title: 'Mélodie 3 · Pas à pas, Arpège & Octaves',
    subtitle: 'Enregistrer sans stress et enrichir le jeu',
    scaleId: 'f-major',
    bpm: 90,
    startInstrument: 'kalimba',
    chapterSlots: ['kalimba', 'drums', 'piano', 'guitar', 'ukulele', 'synth_bass'],
  },
  {
    number: 4,
    title: 'Mélodie 4 · Gammes, 30 Instruments & Spéciaux',
    subtitle: 'Changer d’ambiance et explorer Stylophone & Techno',
    scaleId: 'd-minor',
    bpm: 100,
    startInstrument: 'piano',
    chapterSlots: ['piano', 'drums', 'stylophone', 'techno_kick', 'violin', 'synth_bass'],
  },
  {
    number: 5,
    title: 'Mélodie 5 · Profondeur, Effets & Mixage',
    subtitle: 'Tempo, Réverbe, Écho/Chorus, Mixeur et effets live',
    scaleId: 'g-major',
    bpm: 96,
    startInstrument: 'electric_piano',
    chapterSlots: ['electric_piano', 'drums', 'guitar', 'synth_bass', 'strings', 'flute'],
  },
  {
    number: 6,
    title: 'Mélodie 6 · Construire un morceau (A, B, C…)',
    subtitle: 'Couplet A, Refrain B, Pont C et enchaînement automatique',
    scaleId: 'e-minor',
    bpm: 98,
    startInstrument: 'piano',
    chapterSlots: ['piano', 'drums', 'guitar', 'synth_bass', 'strings', 'synth_lead'],
  },
  {
    number: 7,
    title: 'Mélodie 7 · Superpositions & Rythmes prêts',
    subtitle: 'Faire évoluer les instruments de A vers B et s’inspirer des presets',
    scaleId: 'c-major',
    bpm: 104,
    startInstrument: 'guitar',
    chapterSlots: ['guitar', 'drums', 'piano', 'synth_bass', 'synth_brass', 'strings'],
  },
  {
    number: 8,
    title: 'Mélodie 8 · Voix & Bruitages au micro',
    subtitle: 'Enregistrer votre voix ou un bruit, mettre un effet et le jouer',
    scaleId: 'a-minor',
    bpm: 96,
    startInstrument: 'sampler',
    chapterSlots: ['piano', 'drums', 'sampler', 'guitar', 'synth_bass', 'kalimba'],
  },
  {
    number: 9,
    title: 'Mélodie 9 · Vrai Instrument & Tablatures',
    subtitle: 'Voir cordes/cases en direct et exporter en PDF ou Guitar Pro',
    scaleId: 'g-major',
    bpm: 88,
    startInstrument: 'guitar',
    chapterSlots: ['guitar', 'drums', 'ukulele', 'kalimba', 'piano', 'synth_bass'],
  },
  {
    number: 10,
    title: 'Mélodie 10 · Sauvegarder, Vidéo & Export',
    subtitle: 'Nommer, regarder l’animation vidéo, exporter WAV ou Vidéo & Sync',
    scaleId: 'd-minor',
    bpm: 96,
    startInstrument: 'electric_piano',
    chapterSlots: ['electric_piano', 'drums', 'guitar', 'synth_bass', 'strings', 'violin'],
  },
  {
    number: 11,
    title: 'Mélodie 11 · Mode MIDI : Éditeur Piano-Roll',
    subtitle: 'Retoucher chaque note visuellement sur la grille MIDI',
    scaleId: 'c-major',
    bpm: 100,
    startInstrument: 'synth_lead',
    chapterSlots: ['synth_lead', 'drums', 'piano', 'synth_bass', 'guitar', 'strings'],
  },
  {
    number: 12,
    title: 'Mélodie 12 · Importer un MIDI & Maîtrise totale',
    subtitle: 'Charger un fichier .mid, changer son instrument et exporter',
    scaleId: 'a-minor',
    bpm: 102,
    startInstrument: 'piano',
    chapterSlots: ['piano', 'drums', 'guitar', 'violin', 'kalimba', 'synth_bass'],
  },
];

export function getGameChapterInfo(chapter: number): GameChapterInfo {
  return GAME_CHAPTERS.find((c) => c.number === chapter) ?? GAME_CHAPTERS[0];
}

// Helpers pour libeller les touches exactement selon le clavier AZERTY / QWERTY
const m4 = (l: KeyboardLayout) => (l === 'azerty' ? ['Q', 'S', 'D', 'F'] : ['A', 'S', 'D', 'F']);
const m8 = (l: KeyboardLayout) =>
  l === 'azerty' ? ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K'] : ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K'];
const ch2 = (l: KeyboardLayout) => (l === 'azerty' ? ['A', 'Z'] : ['Q', 'W']);
const ch6 = (l: KeyboardLayout) =>
  l === 'azerty' ? ['A', 'Z', 'E', 'R', 'T', 'Y'] : ['Q', 'W', 'E', 'R', 'T', 'Y'];
const oct = (l: KeyboardLayout) => (l === 'azerty' ? ['W', 'X'] : ['Z', 'X']);

const F_MELODY_CHORDS_REC: GameFeatureKey[] = ['melody8', 'chords6', 'transport'];
const F_BAND: GameFeatureKey[] = [...F_MELODY_CHORDS_REC, 'slots3', 'drumsLanes'];
const F_STEP_ARP_OCT: GameFeatureKey[] = [...F_BAND, 'slots6', 'stepRec', 'arp', 'octave'];
const F_LIB_SCALES: GameFeatureKey[] = [...F_STEP_ARP_OCT, 'scales', 'library'];
const F_FX_MIX: GameFeatureKey[] = [...F_LIB_SCALES, 'fxControls', 'fxModal', 'mixer', 'livePunchFx'];
const F_SECTIONS: GameFeatureKey[] = [...F_FX_MIX, 'sections', 'addSection'];
const F_PRESETS: GameFeatureKey[] = [...F_SECTIONS, 'presets'];
const F_VOICE: GameFeatureKey[] = [...F_PRESETS, 'sampleStudio'];
const F_REAL_TAB: GameFeatureKey[] = [...F_VOICE, 'realBoard', 'tablature'];
const F_SAVE_SHOW: GameFeatureKey[] = [...F_REAL_TAB, 'songsExport', 'lcd', 'sync'];
const F_ALL: GameFeatureKey[] = [...F_SAVE_SHOW, 'midiMode'];

export const GUIDED_GAME_LESSONS: GuidedGameLesson[] = [
  // =========================================================================
  // CHAPITRE 1 — MÉLODIE #1 : PREMIERS PAS AU PIANO
  // =========================================================================
  {
    id: 'L01_FOUR_NOTES',
    number: 1,
    chapter: 1,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Jouer vos 4 premières notes',
    badge: '4 notes',
    featureDiscovered: 'Touches de mélodie (4 notes faciles)',
    difficulty: 'Débutant',
    preferredInstrument: 'piano',
    targetCount: 4,
    briefingIntro: (l) =>
      `Bienvenue dans KlaSynth ! Pour démarrer tout en douceur, l’écran ne montre que 4 grandes touches de piano : ${m4(l).join(', ')}. Vous allez entendre comment elles sonnent, puis les jouer à votre rythme.`,
    proTip: () =>
      'Astuce appui court / appui long : un petit tap rapide joue une note courte et légère ; si vous laissez le doigt appuyé 1 à 2 secondes, la note résonne plus longtemps !',
    getInstruction: (l) =>
      `Appuyez sur les 4 touches de piano ${m4(l).join(', ')} (ou cliquez dessus) pour jouer votre toute première phrase.`,
    getChecklist: (l) => [
      `Appuyez sur ${m4(l)[0]} (Do), puis ${m4(l)[1]} (Ré), ${m4(l)[2]} (Mi) et ${m4(l)[3]} (Fa).`,
      'Testez un appui court puis un appui long pour sentir la différence.',
      'Une fois les 4 notes jouées, testez librement puis cliquez sur « Niveau suivant » !',
    ],
    getKeys: (l) => m4(l),
    getHint: (l) =>
      `Les 4 grandes touches en bas (${m4(l).join(', ')}) sont toutes accordées entre elles : impossible de faire une fausse note !`,
    manualSummary: 'Découverte des 4 premières notes de mélodie + différence entre appui court et appui long.',
    visibleSlots: [0],
    unlockedFeatures: ['melody4'],
    demoSteps: [
      {
        target: 'melody:0',
        caption: (l) => `Touche ${m4(l)[0]} : joue la note Do`,
        durationMs: 1400,
        sound: { kind: 'melody', index: 0 },
        isNewKey: true,
        popupTitle: (l) => `Nouvelle rangée : Mélodie (${m4(l).join(' ')})`,
        popupRole: 'Chaque grande touche jaune en bas joue une note claire de la gamme.',
        popupAction: (l) =>
          `Essayez d’appuyer brièvement sur ${m4(l)[0]}, puis de maintenir appuyé pour prolonger le son !`,
      },
      {
        target: 'melody:1',
        caption: (l) => `Puis la touche ${m4(l)[1]} (Ré)`,
        durationMs: 1200,
        sound: { kind: 'melody', index: 1 },
      },
      {
        target: 'melody:2',
        caption: (l) => `Puis la touche ${m4(l)[2]} (Mi)`,
        durationMs: 1200,
        sound: { kind: 'melody', index: 2 },
      },
      {
        target: 'melody:3',
        caption: (l) => `Et enfin la touche ${m4(l)[3]} (Fa) !`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 3 },
      },
    ],
  },
  {
    id: 'L02_CHORDS_MELODY',
    number: 2,
    chapter: 1,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Ajouter les Accords + les 8 notes',
    badge: 'Accords + 8 notes',
    featureDiscovered: 'Rangée des 6 Accords (haut) & 8 notes complètes',
    difficulty: 'Débutant',
    preferredInstrument: 'piano',
    targetCount: 4,
    briefingIntro: (l) =>
      `Deux nouveautés apparaissent ! En haut, 6 touches d’Accords (${ch6(l).join(' ')}) jouent plusieurs notes harmonieuses d’un seul doigt. En bas, vous avez maintenant les 8 notes complètes (${m8(l).join(' ')}).`,
    proTip: (l) =>
      `Astuce de musicien : gardez la main gauche sur les accords (${ch2(l).join(' / ')}) et la main droite sur la mélodie (${m8(l).slice(4).join(' ')}) pour jouer comme un pianiste !`,
    getInstruction: (l) =>
      `Jouez 2 accords différents en haut (ex. ${ch2(l)[0]} puis ${ch2(l)[1]}) ET 2 notes de mélodie en bas (${m8(l).slice(0, 4).join(', ')}…).`,
    getChecklist: (l) => [
      `Appuyez sur un premier accord en haut (par exemple ${ch2(l)[0]}).`,
      `Appuyez sur un deuxième accord différent (par exemple ${ch2(l)[1]}).`,
      `Ajoutez au moins 2 notes de mélodie sur la rangée du bas (${m8(l).join(' ')}).`,
    ],
    getKeys: (l) => [...ch2(l), m8(l)[0], m8(l)[2]],
    getHint: (l) =>
      `Maintenez ${ch2(l)[0]} pendant 1 seconde : un accord fait automatiquement sonner 3 notes ensemble !`,
    manualSummary: 'Combinaison main gauche (6 Accords) + main droite (8 notes de mélodie).',
    visibleSlots: [0],
    unlockedFeatures: ['melody8', 'chords6'],
    demoSteps: [
      {
        target: 'chord:0',
        caption: (l) => `Accord 1 : touche ${ch2(l)[0]} (Do majeur)`,
        durationMs: 1500,
        sound: { kind: 'chord', index: 0 },
        isNewKey: true,
        popupTitle: (l) => `Nouvelle rangée : Les Accords (${ch6(l).join(' ')})`,
        popupRole: 'Un seul appui joue un vrai accord de 3 notes parfaitement harmonieux.',
        popupAction: (l) =>
          `Appuyez sur ${ch2(l)[0]} puis sur ${ch2(l)[1]} pour créer un accompagnement chaud.`,
      },
      {
        target: 'melody:4',
        caption: (l) => `Nouvelle note aiguë : touche ${m8(l)[4]} (Sol)`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 4 },
        isNewKey: true,
        popupTitle: (l) => `Extension : 8 notes complètes (${m8(l).join(' ')})`,
        popupRole: 'Toute la gamme est maintenant disponible du grave (à gauche) à l’aigu (à droite).',
        popupAction: (l) =>
          `Jouez les accords en haut avec les nouvelles notes ${m8(l).slice(4).join(', ')} en bas !`,
      },
      {
        target: 'chord:1',
        caption: (l) => `Accord 2 : touche ${ch2(l)[1]}`,
        durationMs: 1400,
        sound: { kind: 'chord', index: 1 },
      },
      {
        target: 'melody:2',
        caption: (l) => `Puis une note de mélodie : ${m8(l)[2]}`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 2 },
      },
    ],
  },
  {
    id: 'L03_METRONOME_REC',
    number: 3,
    chapter: 1,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Métronome, Enregistrer en direct & Annuler',
    badge: 'Rec & Boucle',
    featureDiscovered: 'Lecture (Espace), Rec (Entrée), Clic (C), Annuler & 16 cases',
    difficulty: 'Débutant',
    preferredInstrument: 'piano',
    targetCount: 3,
    briefingIntro: () =>
      'Il est temps d’enregistrer votre première boucle musicale ! Quatre nouveaux boutons arrivent : Clic (métronome pour garder le tempo), Rec (enregistrer en direct), Lecture (écouter/pause) et Annuler si vous ratez une note.',
    proTip: () =>
      'Astuce enregistrement en direct : activez d’abord Clic (C) si vous voulez un repère de tempo, appuyez sur Rec (Entrée), jouez 3 notes ou accords pendant que la barre avance sur les 16 cases, puis rappuyez sur Entrée pour stopper l’enregistrement tout en laissant tourner la boucle !',
    getInstruction: (l) =>
      `Activez Rec (touche Entrée) et enregistrez au moins 3 notes ou accords (${ch2(l)[0]}, ${m4(l)[0]}, ${m4(l)[2]}…) sur les 16 cases.`,
    getChecklist: (l) => [
      'Optionnel : cliquez sur Clic (touche C) pour entendre le tempo tac-tac-tac.',
      'Cliquez sur le bouton rouge Rec (touche Entrée) : la barre avance sur les 16 cases.',
      `Jouez 3 notes ou accords (${ch2(l)[0]}, ${m4(l)[0]}, ${m4(l)[2]}…) : ils restent enregistrés en boucle !`,
      'Rappuyez sur Entrée pour couper Rec (ou Espace pour Pause, Annuler si besoin).',
    ],
    getKeys: () => ['C', 'Entrée', 'Espace'],
    getHint: () =>
      'Pas de panique si une note tombe à côté : le bouton Annuler (Ctrl+Z) retire immédiatement votre dernière prise !',
    manualSummary: 'Enregistrement en boucle 16 temps avec Rec (Entrée), Lecture (Espace), Clic (C) et Annuler.',
    visibleSlots: [0],
    unlockedFeatures: F_MELODY_CHORDS_REC,
    demoSteps: [
      {
        target: 'metronome',
        caption: () => 'Clic (touche C) : active le métronome pour garder le rythme',
        durationMs: 1400,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Clic / Métronome (touche C)',
        popupRole: 'Donne un petit battement régulier pendant l’enregistrement (il n’est jamais exporté dans votre audio final).',
        popupAction: () => 'Cliquez dessus (ou appuyez sur C) avant d’enregistrer si vous voulez un guide de rythme.',
      },
      {
        target: 'rec',
        caption: () => 'Rec (touche Entrée) : lance l’enregistrement en direct',
        durationMs: 1400,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Rec ● (touche Entrée)',
        popupRole: 'Lance la boucle de 16 cases et grave tout ce que vous jouez en direct.',
        popupAction: () => 'Appuyez sur Entrée, jouez vos notes, puis rappuyez sur Entrée pour arrêter d’enregistrer.',
      },
      {
        target: 'play',
        caption: () => 'Lecture (touche Espace) : écouter ou mettre en pause',
        durationMs: 1300,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Lecture / Pause (touche Espace)',
        popupRole: 'Démarre ou arrête l’écoute de votre boucle à tout moment sans enregistrer.',
        popupAction: () => 'Utilisez Espace dès que vous voulez réécouter tranquillement votre création.',
      },
      {
        target: 'chord:0',
        caption: (l) => `Pendant Rec, on joue un accord (${ch2(l)[0]})…`,
        durationMs: 1300,
        sound: { kind: 'chord', index: 0 },
      },
      {
        target: 'melody:2',
        caption: (l) => `…puis une note (${m4(l)[2]})…`,
        durationMs: 1200,
        sound: { kind: 'melody', index: 2 },
      },
      {
        target: 'melody:4',
        caption: (l) => `…et une autre note (${m8(l)[4]}) : la boucle tourne !`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 4 },
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 2 — MÉLODIE #2 : SUPERPOSER GUITARE, BATTERIE & BASSE
  // =========================================================================
  {
    id: 'L04_GUITAR_BASE',
    number: 4,
    chapter: 2,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Nouvelle mélodie à la Guitare',
    badge: 'Mélodie #2',
    featureDiscovered: 'Changer d’instrument rapide (1 Piano · 2 Batterie · 3 Guitare)',
    difficulty: 'Facile',
    preferredInstrument: 'guitar',
    targetCount: 3,
    briefingIntro: () =>
      'Nouveau chapitre, nouvelle mélodie ! Vous avez maintenant 3 instruments rapides en haut : 1 Piano, 2 Batterie et 3 Guitare. On repart d’une page blanche en La mineur pour enregistrer une base de Guitare.',
    proTip: () =>
      'Astuce guitare : les accords de guitare sont automatiquement grattés corde par corde (effet « strum »). Maintenez une touche d’accord 1 seconde pour entendre tout le gratté !',
    getInstruction: (l) =>
      `Sélectionnez 3 Guitare (touche 3), lancez Rec (Entrée) et enregistrez au moins 3 accords ou notes (${ch2(l)[0]}, ${ch2(l)[1]}…).`,
    getChecklist: (l) => [
      'Vérifiez que « 3 Guitare » est actif en haut (touche 3).',
      'Appuyez sur Rec (Entrée) et enregistrez 3 accords ou notes de guitare.',
      `Exemple simple : ${ch2(l)[0]} puis ${ch2(l)[1]} puis ${m4(l)[0]}.`,
    ],
    getKeys: (l) => ['3', 'Entrée', ...ch2(l)],
    getHint: () =>
      'Gardez cette boucle de guitare : au niveau 5, nous allons empiler la Batterie par-dessus sans l’effacer !',
    manualSummary: 'Sélection rapide des instruments (touches 1, 2, 3) et enregistrement d’une piste Guitare.',
    visibleSlots: [0, 1, 2],
    unlockedFeatures: ['melody8', 'chords6', 'transport', 'slots3'],
    demoSteps: [
      {
        target: 'slot:2',
        caption: () => 'Touche 3 : sélectionne la Guitare acoustique',
        durationMs: 1400,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouvelle barre : Les Instruments rapides (1, 2, 3)',
        popupRole: 'Permet de changer d’instrument instantanément pour superposer plusieurs pistes dans la même boucle.',
        popupAction: () => 'Appuyez sur 3 (ou cliquez sur « 3 Guitare ») pour jouer à la guitare.',
      },
      {
        target: 'rec',
        caption: () => 'On lance Rec (Entrée)',
        durationMs: 1200,
        sound: { kind: 'click' },
      },
      {
        target: 'chord:0',
        caption: (l) => `Accord guitare ${ch2(l)[0]}`,
        durationMs: 1400,
        sound: { kind: 'chord', index: 0 },
      },
      {
        target: 'chord:1',
        caption: (l) => `Puis accord guitare ${ch2(l)[1]}`,
        durationMs: 1400,
        sound: { kind: 'chord', index: 1 },
      },
      {
        target: 'melody:0',
        caption: (l) => `Et une note de guitare (${m4(l)[0]})`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 0 },
      },
    ],
  },
  {
    id: 'L05_DRUMS_GROOVE',
    number: 5,
    chapter: 2,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Superposer la Batterie (cases 1, 5, 9, 13)',
    badge: 'Batterie',
    featureDiscovered: 'Piste Batterie (touche 2) & grille rythmique 16 cases',
    difficulty: 'Facile',
    preferredInstrument: 'drums',
    guidedSequencerSteps: [0, 4, 8, 12],
    targetCount: 4,
    briefingIntro: () =>
      'Votre guitare est toujours là ! Maintenant, on ajoute la Batterie PAR-DESSUS. Pour la batterie, le plus simple est de cliquer directement sur les cases 1, 5, 9 et 13 : cela pose un rythme régulier « Boum - Boum - Boum - Boum » !',
    proTip: () =>
      'Astuce rythme de pro : mettez la Grosse caisse sur les cases 1, 5, 9, 13, puis cliquez sur « Caisse claire » et cochez les cases 5 et 13 pour un vrai groove pop/rock !',
    getInstruction: () =>
      'Sur 2 Batterie (touche 2), cliquez sur les 4 cases allumées « ICI » (cases 1, 5, 9 et 13) puis lancez Lecture (Espace) !',
    getChecklist: () => [
      'Assurez-vous que « 2 Batterie » est sélectionné en haut (touche 2).',
      'Cliquez sur les cases 1, 5, 9 et 13 (marquées « ICI ») pour poser la Grosse caisse.',
      'Bonus : cliquez sur « Caisse claire » ou « Charleston » pour ajouter d’autres percussions, puis Espace pour écouter Guitare + Batterie ensemble !',
    ],
    getKeys: () => ['2', 'Cases 1·5·9·13', 'Espace'],
    getHint: () =>
      'Chaque instrument a sa propre piste : poser de la batterie n’efface jamais votre guitare !',
    manualSummary: 'Superposition d’une piste Batterie sur les cases 1-5-9-13 + choix Grosse caisse / Caisse claire / Charleston.',
    visibleSlots: [0, 1, 2],
    unlockedFeatures: F_BAND,
    demoSteps: [
      {
        target: 'slot:1',
        caption: () => 'Touche 2 : bascule sur la Batterie',
        durationMs: 1400,
        sound: { kind: 'drum', pad: 'kick' },
        isNewKey: true,
        popupTitle: () => 'Touche 2 — Piste Batterie',
        popupRole: 'Active les sons de batterie (Grosse caisse, Caisse claire, Charleston, Clap…) par-dessus votre mélodie.',
        popupAction: () => 'Cliquez sur « 2 Batterie » (ou appuyez sur 2) pour programmer le rythme.',
      },
      {
        target: 'drumLane:kick',
        caption: () => 'On choisit l’élément : Grosse caisse (le « Boum »)',
        durationMs: 1400,
        sound: { kind: 'drum', pad: 'kick' },
        isNewKey: true,
        popupTitle: () => 'Nouveaux boutons : Éléments de batterie',
        popupRole: 'Permet de choisir quel tambour vous placez sur les 16 cases (Grosse caisse, Caisse claire, Charleston…).',
        popupAction: () => 'Gardez Grosse caisse pour les cases 1, 5, 9, 13 puis essayez Caisse claire sur 5 et 13 !',
      },
      {
        target: 'step:0',
        caption: () => 'On clique sur la case 1 → Boum !',
        durationMs: 1100,
        sound: { kind: 'drum', pad: 'kick' },
      },
      {
        target: 'step:4',
        caption: () => 'Case 5 → Boum !',
        durationMs: 1100,
        sound: { kind: 'drum', pad: 'kick' },
      },
      {
        target: 'step:8',
        caption: () => 'Case 9 → Boum !',
        durationMs: 1100,
        sound: { kind: 'drum', pad: 'kick' },
      },
      {
        target: 'step:12',
        caption: () => 'Case 13 → Boum ! Votre rythme tourne en boucle.',
        durationMs: 1300,
        sound: { kind: 'drum', pad: 'kick' },
      },
    ],
  },
  {
    id: 'L06_BASS_LAYER',
    number: 6,
    chapter: 2,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Superposer un 3e instrument : la Basse',
    badge: '3 pistes !',
    featureDiscovered: '6 instruments rapides (1 à 6) & superposition multi-pistes',
    difficulty: 'Facile',
    preferredInstrument: 'synth_bass',
    targetCount: 3,
    briefingIntro: () =>
      'Vous avez maintenant les 6 emplacements rapides (touches 1 à 6) ! Pour donner une vraie assise à votre Guitare + Batterie, on va superposer une 3e couche : la Basse sur la touche 4.',
    proTip: () =>
      'Astuce superposition : plus un instrument est grave (comme la Basse), moins il a besoin de notes ! 3 ou 4 notes simples suffisent pour rendre votre morceau 10 fois plus pro.',
    getInstruction: (l) =>
      `Sélectionnez 4 Basse (touche 4), appuyez sur Rec (Entrée) et ajoutez au moins 3 notes graves (${m4(l).join(', ')}) sur votre groove !`,
    getChecklist: (l) => [
      'Appuyez sur la touche 4 (ou cliquez sur « 4 Basse »).',
      'Lancez Rec (Entrée) pour entendre votre Guitare + Batterie tourner.',
      `Jouez 3 notes graves (${m4(l)[0]}, ${m4(l)[2]}, ${m4(l)[3]}) par-dessus pour compléter votre trio !`,
    ],
    getKeys: (l) => ['4', 'Entrée', m4(l)[0], m4(l)[2]],
    getHint: () =>
      'Vous entendez ? Guitare + Batterie + Basse jouent tous ensemble en harmonie !',
    manualSummary: 'Déblocage des 6 slots rapides (touches 1 à 6) et superposition d’une 3e piste Basse.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_BAND, 'slots6'],
    demoSteps: [
      {
        target: 'slot:3',
        caption: () => 'Touche 4 : sélectionne la Basse',
        durationMs: 1400,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveaux slots : 6 instruments accessibles (1 à 6)',
        popupRole: 'Vous pouvez empiler jusqu’à 6 instruments (et même davantage via la bibliothèque) dans un même morceau.',
        popupAction: () => 'Sélectionnez « 4 Basse » puis enregistrez 3 notes graves par-dessus votre boucle.',
      },
      {
        target: 'rec',
        caption: () => 'Rec (Entrée) : on enregistre par-dessus sans rien effacer',
        durationMs: 1200,
        sound: { kind: 'click' },
      },
      {
        target: 'melody:0',
        caption: (l) => `Note grave ${m4(l)[0]}`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 0 },
      },
      {
        target: 'melody:2',
        caption: (l) => `Note grave ${m4(l)[2]}`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 2 },
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 3 — MÉLODIE #3 : PAS À PAS, ARPÉGIATEUR & OCTAVES
  // =========================================================================
  {
    id: 'L07_STEP_REC',
    number: 7,
    chapter: 3,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Enregistrer calmement en mode Pas à pas',
    badge: 'Mélodie #3',
    featureDiscovered: 'Mode Pas à pas (Shift+Entrée), durée de note & Silence',
    difficulty: 'Facile',
    preferredInstrument: 'kalimba',
    targetCount: 4,
    briefingIntro: () =>
      'Nouvelle mélodie douce au Kalimba ! Parfois, enregistrer en direct va trop vite. Le mode « Pas à pas » met le temps sur pause : chaque note que vous touchez se pose calmement dans la case bleue, puis le curseur avance tout seul !',
    proTip: () =>
      'Astuce Pas à pas : vous pouvez choisir la longueur de chaque note (¼t = rapide, ½t = normal, 1t = posé, 2t = long) et cliquer sur « Silence » (Shift+Espace) pour laisser un blanc !',
    getInstruction: (l) =>
      `Activez « Pas à pas » (Shift+Entrée), puis appuyez tranquillement sur 4 notes (${m4(l).join(', ')}) — ensuite appuyez sur Espace pour écouter !`,
    getChecklist: (l) => [
      'Cliquez sur le bouton « Pas à pas » (ou appuyez sur Shift + Entrée).',
      `Jouez 4 notes à votre rythme (${m4(l).join(', ')}) : pas besoin d’aller vite !`,
      'Appuyez sur Espace pour écouter votre mélodie de Kalimba parfaitement calée.',
    ],
    getKeys: (l) => ['Shift+Entrée', ...m4(l), 'Espace'],
    getHint: () =>
      'Idéal quand on débute ou qu’on veut composer une mélodie précise sans la pression du métronome !',
    manualSummary: 'Mode Pas à pas (Shift+Entrée) pour poser les notes sans défilement + durée des notes et silences.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_BAND, 'slots6', 'stepRec'],
    demoSteps: [
      {
        target: 'stepRec',
        caption: () => 'Pas à pas (Shift+Entrée) : enregistrement calme sans tempo',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Mode Pas à pas (Shift + Entrée)',
        popupRole: 'Arrête le défilement et pose chaque note que vous jouez l’une après l’autre, parfaitement en rythme.',
        popupAction: () => 'Activez « Pas à pas », jouez 4 notes lentement, puis appuyez sur Espace pour écouter !',
      },
      {
        target: 'melody:0',
        caption: (l) => `1re note posée (${m4(l)[0]}) → le curseur avance tout seul`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 0 },
      },
      {
        target: 'melody:2',
        caption: (l) => `2e note posée (${m4(l)[2]})`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 2 },
      },
      {
        target: 'melody:4',
        caption: (l) => `3e note posée (${m8(l)[4]})`,
        durationMs: 1300,
        sound: { kind: 'melody', index: 4 },
      },
      {
        target: 'play',
        caption: () => 'Puis Lecture (Espace) pour savourer le résultat !',
        durationMs: 1300,
        sound: { kind: 'click' },
      },
    ],
  },
  {
    id: 'L08_ARPEGGIO_TIP',
    number: 8,
    chapter: 3,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'L’Arpégiateur (Astuce appui court vs long !)',
    badge: 'Arpège (V)',
    featureDiscovered: 'Arpégiateur automatique (touche V : Arpège ↑, ↕, Rythme)',
    difficulty: 'Facile',
    preferredInstrument: 'piano',
    targetCount: 2,
    briefingIntro: (l) =>
      `L’Arpégiateur (touche V) transforme n’importe quel accord (${ch6(l).join(' ')}) en une superbe cascade de notes automatiques ! Attention : il y a une astuce indispensable à connaître pour le faire chanter.`,
    proTip: (l) =>
      `ASTUCE ESSENTIELLE DE L’ARPÈGE : si vous faites un appui COURT sur l’accord (${ch2(l)[0]}), vous n’entendrez qu’UNE SEULE note ! Il faut MAINTENIR la touche ${ch2(l)[0]} enfoncée (1 à 3 secondes) pour entendre toutes les notes de l’arpège monter automatiquement !`,
    getInstruction: (l) =>
      `Activez l’Arpégiateur avec V (jusqu’à « Arpège ↑ »), puis MAINTENEZ un accord (${ch2(l)[0]} ou ${ch2(l)[1]}) enfoncé pendant 2 secondes !`,
    getChecklist: (l) => [
      'Appuyez sur V (ou cliquez sur « Arpège ») pour choisir « Arpège ↑ » ou « Arpège ↕ ».',
      `MAINTENEZ la touche d’accord ${ch2(l)[0]} enfoncée 2 secondes sans relâcher : l’arpège défile !`,
      `Testez aussi en maintenant ${ch2(l)[1]} (et vous pouvez même enregistrer cet arpège avec Rec !).`,
    ],
    getKeys: (l) => ['V', `Maintenir ${ch2(l)[0]}`, `Maintenir ${ch2(l)[1]}`],
    getHint: (l) =>
      `Appui bref sur ${ch2(l)[0]} = 1 seule note. Appui LONG maintenu sur ${ch2(l)[0]} = tout l’arpège en cascade !`,
    manualSummary: 'Arpégiateur automatique (touche V) avec l’astuce clé : maintenir la touche d’accord enfoncée.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_BAND, 'slots6', 'stepRec', 'arp'],
    demoSteps: [
      {
        target: 'arp',
        caption: () => 'Touche V : active « Arpège ↑ »',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Arpégiateur (touche V)',
        popupRole: 'Égrène les notes d’un accord l’une après l’autre en rythme (Normal → Arpège ↑ → Arpège ↕ → Rythme).',
        popupAction: (l) =>
          `ASTUCE : un appui court sur ${ch2(l)[0]} joue 1 note. MAINTENEZ ${ch2(l)[0]} enfoncé 2 secondes pour dérouler tout l’arpège !`,
      },
      {
        target: 'chord:0',
        caption: (l) => `On MAINTIENT ${ch2(l)[0]} enfoncé : les notes montent en cascade !`,
        durationMs: 1900,
        sound: { kind: 'chord', index: 0, arpeggiate: true },
      },
      {
        target: 'chord:1',
        caption: (l) => `On MAINTIENT ${ch2(l)[1]} enfoncé : nouvel arpège magique !`,
        durationMs: 1900,
        sound: { kind: 'chord', index: 1, arpeggiate: true },
      },
    ],
  },
  {
    id: 'L09_OCTAVES',
    number: 9,
    chapter: 3,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Jouer plus grave ou plus aigu (Octaves)',
    badge: 'Octaves',
    featureDiscovered: 'Décalage d’Octave -1 / 0 / +1 (touches W et X)',
    difficulty: 'Facile',
    preferredInstrument: 'kalimba',
    targetCount: 2,
    briefingIntro: (l) =>
      `Votre clavier de 8 notes peut monter dans les aigus scintillants ou descendre dans les graves profonds grâce aux boutons Octave (${oct(l)[0]} pour plus grave, ${oct(l)[1]} pour plus aigu).`,
    proTip: (l) =>
      `Astuce relief : enregistrez d’abord une mélodie en Octave 0, puis appuyez sur ${oct(l)[1]} (Octave +1) pour ajouter une petite réponse aiguë étincelante par-dessus !`,
    getInstruction: (l) =>
      `Changez d’octave avec ${oct(l)[0]} ou ${oct(l)[1]} (ou cliquez sur Oct - / Oct +), puis jouez au moins 1 note pour entendre la différence !`,
    getChecklist: (l) => [
      `Appuyez sur ${oct(l)[1]} (ou cliquez sur « Oct + ») pour monter dans les aigus.`,
      `Jouez une note (${m4(l)[0]} ou ${m4(l)[2]}) : c’est beaucoup plus haut !`,
      `Essayez aussi ${oct(l)[0]} (« Oct - ») pour revenir au milieu ou descendre dans les graves.`,
    ],
    getKeys: (l) => [...oct(l), m4(l)[0]],
    getHint: (l) =>
      `Vous pouvez changer d’octave même en plein jeu : ${oct(l)[0]} descend, ${oct(l)[1]} monte.`,
    manualSummary: 'Changement de hauteur d’octave (touches W/X en AZERTY, Z/X en QWERTY).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_STEP_ARP_OCT,
    demoSteps: [
      {
        target: 'octUp',
        caption: (l) => `Touche ${oct(l)[1]} : monte d’une octave (+1, plus aigu)`,
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: (l) => `Nouveaux boutons : Octaves (${oct(l)[0]} et ${oct(l)[1]})`,
        popupRole: 'Décale toutes les touches de mélodie vers les graves (-1) ou les aigus (+1).',
        popupAction: (l) =>
          `Cliquez sur Oct + (ou appuyez sur ${oct(l)[1]}), puis jouez une note pour entendre l’effet !`,
      },
      {
        target: 'melody:2',
        caption: (l) => `Note ${m4(l)[2]} jouée plus aiguë !`,
        durationMs: 1400,
        sound: { kind: 'melody', index: 6 },
      },
      {
        target: 'octDown',
        caption: (l) => `Touche ${oct(l)[0]} : redescend vers les graves`,
        durationMs: 1300,
        sound: { kind: 'click' },
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 4 — MÉLODIE #4 : GAMMES, BIBLIOTHÈQUE 30 INSTRUMENTS & SPÉCIAUX
  // =========================================================================
  {
    id: 'L10_SCALES',
    number: 10,
    chapter: 4,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Changer l’émotion avec les Gammes',
    badge: 'Mélodie #4',
    featureDiscovered: 'Sélecteur de Gammes (touches O et P)',
    difficulty: 'Facile',
    preferredInstrument: 'piano',
    targetCount: 2,
    briefingIntro: () =>
      'Nouvelle mélodie ! En musique, la « Gamme » choisit instantanément l’émotion : joyeuse (Majeur), mélancolique (Mineur), cinématographique, orientale, jazz… Avec les touches O et P, tout votre clavier s’adapte automatiquement.',
    proTip: () =>
      'Astuce inspiration : si vous manquez d’idées, changez simplement de gamme (O ou P) et rejouez exactement les mêmes touches de votre clavier : la mélodie devient totalement différente !',
    getInstruction: (l) =>
      `Changez de gamme avec O ou P (ou le menu Gamme en haut), puis jouez au moins 1 accord (${ch2(l)[0]}) ou 1 note (${m4(l)[0]}) !`,
    getChecklist: (l) => [
      'Appuyez sur P ou O (ou cliquez sur le menu Gamme) pour choisir une nouvelle ambiance.',
      `Jouez un accord (${ch2(l)[0]}) et une note (${m4(l)[0]}) pour sentir la nouvelle couleur musicale.`,
    ],
    getKeys: (l) => ['O', 'P', ch2(l)[0]],
    getHint: () => 'Chaque gamme garantit que les 6 accords et les 8 notes sonnent toujours juste ensemble.',
    manualSummary: 'Changement de gamme musicale et d’ambiance (touches O / P).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_STEP_ARP_OCT, 'scales'],
    demoSteps: [
      {
        target: 'scale',
        caption: () => 'Touches O / P ou menu Gamme : change toute l’ambiance',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau menu : Les Gammes (touches O et P)',
        popupRole: 'Transforme l’humeur de tout le clavier (joyeux, triste, cinéma, lo-fi…) sans jamais faire de fausse note.',
        popupAction: () => 'Choisissez une autre gamme puis jouez un accord pour entendre le changement d’émotion.',
      },
      {
        target: 'chord:0',
        caption: (l) => `On écoute la nouvelle couleur sur ${ch2(l)[0]}`,
        durationMs: 1500,
        sound: { kind: 'chord', index: 0 },
      },
    ],
  },
  {
    id: 'L11_LIBRARY_30',
    number: 11,
    chapter: 4,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Choisir parmi les 30+ vrais instruments',
    badge: '30+ Sons (7)',
    featureDiscovered: 'Bibliothèque complète des 30+ instruments (touche 7)',
    difficulty: 'Facile',
    targetCount: 1,
    focusAction: 'library',
    briefingIntro: () =>
      'KlaSynth contient plus de 30 vrais instruments : Violon, Harpe, Saxophone, Accordéon, Flûte, Ukulélé, Trompette, Banjo, Synthés… Le bouton « + 30 Sons » (touche 7) vous permet de remplacer n’importe quelle touche rapide (1 à 6) !',
    proTip: () =>
      'Astuce rapide : sélectionnez d’abord la touche rapide que vous voulez personnaliser (par ex. touche 5), puis appuyez sur 7 pour y mettre l’instrument de votre choix (ex. Harpe ou Violon) !',
    getInstruction: () =>
      'Ouvrez la Bibliothèque « + 30 Sons » (touche 7) et choisissez un instrument à placer sur votre clavier !',
    getChecklist: () => [
      'Cliquez sur « + 30 Sons » (ou appuyez sur la touche 7).',
      'Parcourez les catégories (Claviers, Cordes, Vents, Synthés…) et cliquez sur un instrument.',
      'Jouez quelques notes pour tester votre nouvel instrument !',
    ],
    getKeys: () => ['7'],
    getHint: () => 'Vous pouvez charger autant d’instruments différents que vous voulez dans un même morceau.',
    manualSummary: 'Bibliothèque des 30+ vrais instruments (touche 7) pour personnaliser les 6 touches rapides.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_LIB_SCALES,
    demoSteps: [
      {
        target: 'library',
        caption: () => 'Touche 7 : ouvre la bibliothèque des 30+ vrais instruments',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : + 30 Sons (touche 7)',
        popupRole: 'Ouvre le catalogue complet (Violon, Harpe, Saxophone, Accordéon, Flûte, Synthés…) pour les placer sur vos touches 1 à 6.',
        popupAction: () => 'Cliquez sur « + 30 Sons » (ou appuyez sur 7) et choisissez un nouvel instrument !',
      },
    ],
  },
  {
    id: 'L12_SPECIAL_INST',
    number: 12,
    chapter: 4,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Découvrir Stylophone & Techno Boum-Boum',
    badge: 'Spéciaux',
    featureDiscovered: 'Instruments spéciaux : Stylophone (slot 3) & Techno Boum-Boum (slot 4)',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'stylophone',
    targetCount: 3,
    briefingIntro: () =>
      'Deux instruments uniques sont déjà prêts sur vos touches 3 et 4 : le Stylophone rétro (avec notes glissées façon synthé vintage !) et le Techno Boum-Boum (gros kicks club 909).',
    proTip: () =>
      'Astuce Stylophone : maintenez une note et appuyez sur la suivante sans relâcher la première pour entendre la note glisser ! Et avec Techno (touche 4), les touches du bas déclenchent 8 sons électro (Kick 909, Hard Kick, Sub, Acid…).',
    getInstruction: (l) =>
      `Sélectionnez 3 Stylophone ou 4 Techno (touches 3 ou 4) et jouez au moins 3 notes/coups (${m4(l).join(', ')}) !`,
    getChecklist: (l) => [
      `Appuyez sur 3 (Stylophone) et jouez ${m4(l).slice(0, 3).join(', ')} en laissant glisser les doigts.`,
      `Essayez aussi 4 (Techno Boum-Boum) et tapez les pads ${m4(l).slice(0, 3).join(', ')} !`,
    ],
    getKeys: (l) => ['3', '4', ...m4(l).slice(0, 2)],
    getHint: () => 'Dans le Studio complet, Techno dispose même d’un bouton magique « 4× Boum » qui remplit les temps 1-5-9-13 en un clic !',
    manualSummary: 'Prise en main des instruments spéciaux Stylophone analogique et Techno Boum-Boum.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_LIB_SCALES,
    demoSteps: [
      {
        target: 'slot:2',
        caption: () => 'Touche 3 : Stylophone rétro analogique',
        durationMs: 1400,
        sound: { kind: 'click' },
      },
      {
        target: 'melody:0',
        caption: (l) => `Note rétro sur ${m4(l)[0]}`,
        durationMs: 1200,
        sound: { kind: 'melody', index: 0 },
      },
      {
        target: 'slot:3',
        caption: () => 'Touche 4 : Techno Boum-Boum 909 !',
        durationMs: 1400,
        sound: { kind: 'drum', pad: 'kick' },
        isNewKey: true,
        popupTitle: () => 'Touche 4 — Techno Boum-Boum',
        popupRole: 'Un kit électro complet (Kick 909, Hard Kick, Rumble, Acid Zap…) prêt pour les grooves électro.',
        popupAction: () => 'Cliquez sur 3 (Stylophone) ou 4 (Techno) et jouez 3 sons pour les essayer !',
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 5 — MÉLODIE #5 : PROFONDEUR, EFFETS & MIXAGE
  // =========================================================================
  {
    id: 'L13_BPM_REV_FILT',
    number: 13,
    chapter: 5,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Donner de la profondeur (BPM, Réverbe, Filtre)',
    badge: 'Mélodie #5',
    featureDiscovered: 'Tempo (BPM ↑/↓), Réverbe (écho de salle) & Filtre (doux/brillant)',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'electric_piano',
    targetCount: 2,
    briefingIntro: () =>
      'Nouvelle mélodie au Piano électrique ! Pour qu’une mélodie prenne de l’ampleur et ne sonne pas « sèche », 3 réglages globaux apparaissent : la Vitesse (BPM), la Réverbe (effet salle de concert) et le Filtre (son feutré ou cristallin).',
    proTip: () =>
      'Astuce ambiance cinéma/lo-fi : baissez légèrement le Filtre vers 55% et montez la Réverbe vers 50% — votre piano devient immédiatement doux, planant et profond !',
    getInstruction: () =>
      'Enregistrez quelques notes (Rec ou Pas à pas), puis bougez au moins un curseur : Tempo (BPM ↑/↓), Réverbe ou Filtre !',
    getChecklist: () => [
      'Enregistrez 2 ou 3 notes/accords de Piano électrique (Rec ou Pas à pas) puis lancez Lecture (Espace).',
      'Faites glisser le curseur BPM (vitesse), Réverbe (profondeur) ou Filtre (clarté) pendant que la musique tourne !',
    ],
    getKeys: () => ['↑ / ↓', 'Curseurs Rév & Filtre'],
    getHint: () => 'Astuce clavier : les flèches ↑ et ↓ changent directement la vitesse (BPM) !',
    manualSummary: 'Réglage global de la vitesse (BPM), de la Réverbe (profondeur) et du Filtre (chaleur/brillance).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_LIB_SCALES, 'fxControls'],
    demoSteps: [
      {
        target: 'fxControls',
        caption: () => 'Barre d’ambiance : BPM, Réverbe et Filtre en temps réel',
        durationMs: 1600,
        sound: { kind: 'chord', index: 0 },
        isNewKey: true,
        popupTitle: () => 'Nouvelle barre : BPM, Réverbe & Filtre',
        popupRole: 'BPM règle la vitesse, Réverbe ajoute un bel espace de concert, et Filtre adoucit ou éclaircit tout le son.',
        popupAction: () => 'Enregistrez quelques notes, puis bougez Réverbe ou Filtre pendant l’écoute pour sentir la profondeur !',
      },
    ],
  },
  {
    id: 'L14_TRACK_FX',
    number: 14,
    chapter: 5,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Effets par instrument (Écho, Chorus, Saturation)',
    badge: 'Effets (N)',
    featureDiscovered: 'Fenêtre Effets par piste (touche N : Écho, Chorus, Saturation, Ton)',
    difficulty: 'Intermédiaire',
    targetCount: 1,
    focusAction: 'fxModal',
    briefingIntro: () =>
      'Vous voulez mettre de l’écho UNIQUEMENT sur votre guitare, ou un léger Chorus planant sur votre piano électrique sans toucher à la batterie ? Le bouton « Effets (N) » règle chaque instrument séparément !',
    proTip: () =>
      'Astuce profondeur : mettez 35% d’Écho et 40% de Chorus sur un piano ou une guitare, tout en laissant la batterie à 0% — votre mix reste ultra propre et spacieux !',
    getInstruction: () =>
      'Cliquez sur « Effets (N) » (ou appuyez sur la touche N) pour ouvrir les effets de votre instrument actif et régler Écho, Chorus, Saturation ou Ton.',
    getChecklist: () => [
      'Appuyez sur N (ou cliquez sur le bouton « Effets »).',
      'Testez Écho (répétition rythmique) ou Chorus (son large et riche).',
      'Fermez la fenêtre et jouez quelques notes pour entendre la différence !',
    ],
    getKeys: () => ['N'],
    getHint: () => 'Chaque instrument mémorise ses propres effets indépendamment des autres.',
    manualSummary: 'Effets individuels par piste (touche N) : Écho synchronisé, Chorus, Saturation et Ton.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_LIB_SCALES, 'fxControls', 'fxModal'],
    demoSteps: [
      {
        target: 'fxModal',
        caption: () => 'Touche N : ouvre les Effets dédiés à l’instrument actif',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Effets de piste (touche N)',
        popupRole: 'Ajoute Écho, Chorus, Saturation et réglage de Ton uniquement sur l’instrument sélectionné.',
        popupAction: () => 'Cliquez sur « Effets » (ou appuyez sur N) et essayez un peu d’Écho ou de Chorus !',
      },
    ],
  },
  {
    id: 'L15_MIXER_LIVE_FX',
    number: 15,
    chapter: 5,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Console de mixage (0), Muet (M) & Effets Live (U/I)',
    badge: 'Mixeur & Live',
    featureDiscovered: 'Console de mixage (0), Muet/Solo & Effets Live Haché (U) / Montée (I)',
    difficulty: 'Intermédiaire',
    targetCount: 1,
    focusAction: 'mixer',
    briefingIntro: () =>
      'Quand plusieurs instruments jouent ensemble, la Console de Mixage (touche 0) permet de baisser une batterie trop forte ou de monter une mélodie. En bonus, vous débloquez les effets live « Haché » (U) et « Montée » (I) à maintenir pendant la lecture !',
    proTip: () =>
      'Astuce DJ / live : maintenez la touche U (Haché) ou I (Montée) enfoncée pendant 1 seconde juste avant la fin d’une boucle, puis relâchez sur le temps 1 pour créer un super effet de transition !',
    getInstruction: () =>
      'Ouvrez le « Mixeur » (touche 0) pour voir le volume de chaque piste, ou maintenez « Haché (U) » / « Montée (I) » pendant la lecture.',
    getChecklist: () => [
      'Cliquez sur « Mixeur » (touche 0) pour régler le volume de chaque instrument ou utiliser Muet / Solo.',
      'Testez aussi en maintenant le bouton « Haché (U) » ou « Montée (I) » pendant que votre boucle tourne !',
    ],
    getKeys: () => ['0', 'U', 'I', 'M'],
    getHint: () => 'Touche M coupe/réactive rapidement la piste active. Shift + ↑ / ↓ ajuste son volume sans ouvrir le mixeur.',
    manualSummary: 'Console de mixage (touche 0), Muet/Solo et effets live à maintenir Haché (U) et Montée (I).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_FX_MIX,
    demoSteps: [
      {
        target: 'mixer',
        caption: () => 'Touche 0 : Console de mixage (volume, Muet, Solo)',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Mixeur (touche 0)',
        popupRole: 'Permet de doser le volume de chaque instrument, de couper (Muet) ou d’isoler (Solo) une piste.',
        popupAction: () => 'Cliquez sur « Mixeur » (touche 0) pour équilibrer votre orchestre.',
      },
      {
        target: 'livePunchFx',
        caption: () => 'Touches U (Haché) & I (Montée) : effets DJ à maintenir !',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveaux boutons : Effets Live Haché (U) & Montée (I)',
        popupRole: 'À maintenir enfoncés pendant la lecture pour découper le rythme (Haché) ou créer une montée avant le refrain.',
        popupAction: () => 'Maintenez Haché ou Montée pendant que votre boucle tourne, puis relâchez !',
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 6 — MÉLODIE #6 : STRUCTURER UNE VRAIE CHANSON (A, B, C…)
  // =========================================================================
  {
    id: 'L16_SECTION_A',
    number: 16,
    chapter: 6,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Créer le Couplet sur la Section A',
    badge: 'Mélodie #6',
    featureDiscovered: 'Sections de morceau (lettre A) : chaque lettre = 16 temps',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'piano',
    targetCount: 3,
    briefingIntro: () =>
      'Jusqu’ici nous jouions sur une seule boucle de 16 temps (la lettre A). Pour créer une VRAIE chanson avec un couplet, un refrain et un pont, on va utiliser les lettres A, B, C… Commençons par enregistrer un joli couplet sur A !',
    proTip: () =>
      'Astuce composition : gardez la Section A assez simple (par exemple 3 ou 4 accords/notes de piano), pour pouvoir ensuite faire exploser le Refrain sur B !',
    getInstruction: (l) =>
      `Sur la Section A, enregistrez au moins 3 notes ou accords (${ch2(l)[0]}, ${ch2(l)[1]}, ${m4(l)[0]}…) avec Rec ou Pas à pas.`,
    getChecklist: (l) => [
      'Vérifiez que la lettre « A » est sélectionnée dans la barre des sections.',
      `Enregistrez au moins 3 notes ou accords (${ch2(l)[0]}, ${ch2(l)[1]}…) sur A.`,
      'Au niveau suivant, nous allons copier A vers B pour fabriquer votre refrain !',
    ],
    getKeys: (l) => ['Section A', 'Entrée', ...ch2(l)],
    getHint: () => 'Une lettre (A, B, C…) contient toutes vos pistes (piano + batterie + basse) pour 16 temps.',
    manualSummary: 'Création d’un couplet sur la Section A (première brique de la chanson).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_SECTIONS,
    demoSteps: [
      {
        target: 'secA',
        caption: () => 'Lettre A : c’est votre 1re partie (le Couplet)',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouvelle barre : Les Sections A, B, C…',
        popupRole: 'Un vrai morceau est fait de plusieurs parties de 16 temps : A (Couplet), B (Refrain), C (Pont)…',
        popupAction: () => 'Enregistrez d’abord une base simple sur A (3 notes ou accords).',
      },
      {
        target: 'chord:0',
        caption: (l) => `Couplet sur A : accord ${ch2(l)[0]}`,
        durationMs: 1300,
        sound: { kind: 'chord', index: 0 },
      },
      {
        target: 'chord:2',
        caption: (l) => `Puis accord ${ch6(l)[2]}`,
        durationMs: 1300,
        sound: { kind: 'chord', index: 2 },
      },
    ],
  },
  {
    id: 'L17_COPY_TO_B',
    number: 17,
    chapter: 6,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Copier A → B et enrichir le Refrain B',
    badge: 'Section B',
    featureDiscovered: 'Copier A → B (Shift+C) & enregistrer sur la lettre B',
    difficulty: 'Intermédiaire',
    targetCount: 2,
    briefingIntro: () =>
      'Pas besoin de tout recommencer pour créer le refrain B ! Le bouton « Copier → » (Shift+C) duplique instantanément votre Section A dans la Section B. Il ne vous reste plus qu’à ajouter un instrument ou une mélodie en plus sur B !',
    proTip: () =>
      'Astuce refrain qui décolle : copiez A → B, passez sur la Batterie (touche 2) ou la Guitare (touche 3), et ajoutez-les uniquement dans B. Quand A passera à B, votre morceau prendra vie !',
    getInstruction: () =>
      'Cliquez sur « Copier → » (Shift+C) pour copier A dans B (ou cliquez sur B), puis ajoutez au moins 1 note ou coup de batterie sur B !',
    getChecklist: () => [
      'Cliquez sur « Copier → » (ou appuyez sur Shift + C) : vous basculez automatiquement sur B avec une copie de A.',
      'Ajoutez une note, un accord ou des coups de batterie en plus sur cette Section B.',
    ],
    getKeys: () => ['Shift+C', 'B', 'Entrée'],
    getHint: () => 'Vous pouvez cliquer sur A ou B à tout moment pour comparer le couplet et le refrain.',
    manualSummary: 'Copie de la section A vers B (Shift+C) et ajout d’une variation sur B.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_SECTIONS,
    demoSteps: [
      {
        target: 'copyAB',
        caption: () => 'Copier → (Shift+C) : duplique A dans B sans rien perdre !',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Copier vers suivante (Shift + C)',
        popupRole: 'Copie toutes les pistes de votre lettre active dans la lettre suivante (A → B) pour créer une variante rapide.',
        popupAction: () => 'Cliquez sur « Copier → », puis ajoutez un nouvel instrument ou une mélodie sur B !',
      },
      {
        target: 'secB',
        caption: () => 'Vous êtes maintenant sur B (le Refrain)',
        durationMs: 1300,
        sound: { kind: 'click' },
      },
      {
        target: 'chord:4',
        caption: (l) => `On ajoute une touche plus lumineuse sur B (${ch6(l)[4]})`,
        durationMs: 1400,
        sound: { kind: 'chord', index: 4 },
      },
    ],
  },
  {
    id: 'L18_ADD_C_CHAIN',
    number: 18,
    chapter: 6,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Ajouter une lettre (+ C) et Enchaîner (B)',
    badge: 'A → B → C',
    featureDiscovered: 'Ajouter de nouvelles lettres (+ C, D, E…) & Enchaîner le morceau (touche B)',
    difficulty: 'Intermédiaire',
    targetCount: 2,
    briefingIntro: () =>
      'Vous pouvez ajouter autant de lettres que nécessaire (C, D, E, F… jusqu’à 64 sections !) avec le bouton « + ». Ensuite, activez « Enchaîner (B) » : KlaSynth joue alors automatiquement A → B → C à la suite comme une vraie chanson !',
    proTip: () =>
      'Astuce chanson complète : en combinant la superposition d’instruments (Piano + Batterie + Basse) ET l’enchaînement des lettres (A → B → C → D), vous composez de vrais morceaux de plusieurs minutes !',
    getInstruction: () =>
      'Cliquez sur « + » pour ajouter une lettre (ou passez sur C), ajoutez une note dessus si vous voulez, et activez « Enchaîner » (touche B) puis Espace !',
    getChecklist: () => [
      'Cliquez sur le bouton « + » à côté des lettres pour créer une nouvelle section (C ou suivante).',
      'Activez le bouton « Enchaîner » (touche B) pour lire toutes les sections remplies à la suite.',
      'Appuyez sur Espace pour écouter votre morceau entier enchaîner A → B → C !',
    ],
    getKeys: () => ['+', 'B', 'Espace'],
    getHint: () => 'Sans « Enchaîner », la lecture tourne uniquement sur la lettre active (pratique pour travailler un passage). Avec « Enchaîner », tout le morceau défile !',
    manualSummary: 'Ajout de nouvelles sections (+ C, D…) et lecture enchaînée complète (touche B).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_SECTIONS,
    demoSteps: [
      {
        target: 'addSection',
        caption: () => 'Bouton « + » : crée une nouvelle lettre (C, D, E…)',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : + Ajouter une lettre',
        popupRole: 'Ajoute une nouvelle section de 16 temps à votre morceau (C, D, E, F… jusqu’à 64 sections).',
        popupAction: () => 'Cliquez sur « + » pour agrandir votre chanson !',
      },
      {
        target: 'chain',
        caption: () => 'Enchaîner (touche B) : joue A → B → C à la suite !',
        durationMs: 1500,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Enchaîner A→Z (touche B)',
        popupRole: 'Joue toutes vos lettres les unes après les autres au lieu de rester bloqué sur une seule.',
        popupAction: () => 'Activez « Enchaîner » (touche B) puis appuyez sur Espace pour écouter toute la chanson !',
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 7 — MÉLODIE #7 : SUPERPOSITIONS AVANCÉES & PRESETS
  // =========================================================================
  {
    id: 'L19_LAYER_AB',
    number: 19,
    chapter: 7,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Faire monter le morceau (1 piste en A → 2+ pistes en B)',
    badge: 'Mélodie #7',
    featureDiscovered: 'Technique pro : progression d’instruments entre A et B',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'guitar',
    targetCount: 2,
    briefingIntro: () =>
      'Nouvelle mélodie ! Voici le secret des producteurs : en A (Intro/Couplet), mettez seulement la Guitare ; puis copiez A → B et ajoutez la Batterie + la Basse en B. L’arrivée du refrain donne immédiatement des frissons !',
    proTip: () =>
      'Astuce pro : en mode « Enchaîner » (touche B), vous pouvez même laisser la lecture tourner A → B en boucle et enregistrer au moment où B passe !',
    getInstruction: () =>
      'Posez au moins 1 instrument sur A, puis ayez au moins 2 instruments différents superposés sur B !',
    getChecklist: () => [
      'Sur A : enregistrez 2 ou 3 accords de Guitare (touche 1).',
      'Cliquez sur « Copier → » (Shift+C) pour passer sur B.',
      'Sur B : sélectionnez 2 Batterie et cochez les cases 1, 5, 9, 13 (et ajoutez 4 Basse si vous voulez !).',
    ],
    getKeys: () => ['1', 'Shift+C', '2', 'B'],
    getHint: () => 'Activez ensuite « Enchaîner (B) » et appuyez sur Espace pour entendre votre chanson décoller !',
    manualSummary: 'Construction dynamique d’un morceau en superposant plus d’instruments sur le refrain B que sur le couplet A.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_SECTIONS,
    demoSteps: [
      {
        target: 'secA',
        caption: () => 'Sur A : Guitare seule pour une intro douce',
        durationMs: 1300,
        sound: { kind: 'chord', index: 0 },
      },
      {
        target: 'copyAB',
        caption: () => 'On copie A vers B (Shift+C)',
        durationMs: 1200,
        sound: { kind: 'click' },
      },
      {
        target: 'slot:1',
        caption: () => 'Sur B : on passe sur 2 Batterie',
        durationMs: 1200,
        sound: { kind: 'drum', pad: 'kick' },
      },
      {
        target: 'step:0',
        caption: () => 'On ajoute la batterie uniquement sur B : le refrain explose !',
        durationMs: 1400,
        sound: { kind: 'drum', pad: 'snare' },
      },
    ],
  },
  {
    id: 'L20_PRESETS_INSPIRE',
    number: 20,
    chapter: 7,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'S’inspirer avec les Rythmes prêts (Presets)',
    badge: 'Rythmes (8)',
    featureDiscovered: 'Catalogue de Rythmes & Morceaux prêts à l’emploi (touche 8)',
    difficulty: 'Intermédiaire',
    targetCount: 1,
    focusAction: 'presets',
    briefingIntro: () =>
      'Envie d’un rythme tout prêt (Pop, Lo-Fi, Reggaeton, Techno, Rock, Cinéma…) pour improviser dessus ou voir comment sont construits les pros ? Le bouton « Rythmes (8) » charge des grooves complets en 1 clic !',
    proTip: () =>
      'Astuce remix : chargez un rythme prêt (touche 8), puis passez sur votre instrument préféré (touche 1 à 6) pour jouer votre propre mélodie par-dessus — ou coupez une piste dans le Mixeur (0) pour la remplacer par la vôtre !',
    getInstruction: () =>
      'Ouvrez « Rythmes (8) » (touche 8) et chargez un style qui vous plaît pour l’écouter et improviser dessus !',
    getChecklist: () => [
      'Cliquez sur « Rythmes » (ou appuyez sur la touche 8).',
      'Choisissez un style (Pop, Lo-Fi, Techno, Acousique…) : il démarre tout de suite !',
      'Testez de jouer quelques notes par-dessus au clavier.',
    ],
    getKeys: () => ['8'],
    getHint: () => 'Tous les rythmes prêts sont 100% modifiables : vous pouvez ajouter vos propres pistes dessus.',
    manualSummary: 'Chargement et personnalisation des rythmes prêts à l’emploi (Presets, touche 8).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_PRESETS,
    demoSteps: [
      {
        target: 'presets',
        caption: () => 'Touche 8 : ouvre les Rythmes & styles prêts à l’emploi',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Rythmes prêts (touche 8)',
        popupRole: 'Charge instantanément un accompagnement pro (Pop, Lo-Fi, Club, Rock…) que vous pouvez modifier librement.',
        popupAction: () => 'Cliquez sur « Rythmes » (touche 8) et choisissez un groove pour l’essayer !',
      },
    ],
  },
  {
    id: 'L21_SONG_STRUCTURE',
    number: 21,
    chapter: 7,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Composer un vrai enchaînement multi-sections',
    badge: 'Structure',
    featureDiscovered: 'Navigation rapide entre sections (Shift + ← / →) & écoute complète',
    difficulty: 'Intermédiaire',
    targetCount: 2,
    briefingIntro: () =>
      'Pour naviguer très vite dans un long morceau, utilisez Shift + ← / → (ou cliquez sur A, B, C…). En activant « Enchaîner (B) », vous écoutez toute la structure du morceau sans coupure.',
    proTip: () =>
      'Astuce Studio complet : dans la barre des sections du Studio complet, vous pouvez aussi cliquer sur « Arrangeur » pour répéter des lettres dans l’ordre exact que vous voulez (ex. A → A → B → A → B → C → B) !',
    getInstruction: () =>
      'Passez sur au moins 2 sections différentes (A, B ou C) et lancez la lecture enchaînée (B puis Espace).',
    getChecklist: () => [
      'Assurez-vous d’avoir au moins 2 lettres (A et B) et activez « Enchaîner (B) ».',
      'Appuyez sur Espace pour écouter le passage fluide d’une section à l’autre.',
    ],
    getKeys: () => ['A / B / C', 'B', 'Espace'],
    getHint: () => 'Vous pouvez dupliquer, renommer ou supprimer n’importe quelle section depuis le Studio complet.',
    manualSummary: 'Maîtrise des transitions entre sections (A, B, C…), raccourcis Shift+←/→ et ordre d’arrangement.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_PRESETS,
    demoSteps: [
      {
        target: 'secA',
        caption: () => 'Section A : Couplet',
        durationMs: 1100,
        sound: { kind: 'click' },
      },
      {
        target: 'secB',
        caption: () => 'Section B : Refrain',
        durationMs: 1100,
        sound: { kind: 'click' },
      },
      {
        target: 'chain',
        caption: () => 'Enchaîner (B) activé : la chanson se joue en entier !',
        durationMs: 1400,
        sound: { kind: 'click' },
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 8 — MÉLODIE #8 : VOIX & BRUITAGES AU MICRO
  // =========================================================================
  {
    id: 'L22_VOICE_OPEN',
    number: 22,
    chapter: 8,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Enregistrer votre voix ou un bruit au micro',
    badge: 'Mélodie #8',
    featureDiscovered: 'Studio Bruitages & Voix au micro (touche -)',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'sampler',
    targetCount: 1,
    focusAction: 'sampleStudio',
    briefingIntro: () =>
      'Nouvelle mélodie fun ! Vous voulez enregistrer votre voix (« Yeah ! », un refrain chanté), un claquement de doigts, ou un bruit rigolo autour de vous ? Le Studio « Voix / Micro » (touche -) enregistre jusqu’à 8 sons personnalisés !',
    proTip: () =>
      'Astuce micro : vous pouvez enregistrer au micro OU importer un petit fichier audio (.mp3/.wav) depuis votre ordinateur ou téléphone. KlaSynth ajuste automatiquement le volume pour qu’il sonne propre !',
    getInstruction: () =>
      'Ouvrez le studio « Voix / Micro » (touche -) pour enregistrer votre voix/bruitage (ou importer un petit son).',
    getChecklist: () => [
      'Cliquez sur le bouton « Voix / Micro » (ou appuyez sur la touche -).',
      'Choisissez un pad (1 à 8) et cliquez sur le bouton rouge Micro pour enregistrer 1 à 3 secondes (ou importez un fichier audio).',
      'Donnez-lui un nom et cliquez sur Écouter !',
    ],
    getKeys: () => ['-', 'Micro'],
    getHint: () => 'Si vous n’avez pas de micro branché, vous pouvez importer n’importe quel petit son MP3/WAV ou simplement explorer le studio.',
    manualSummary: 'Ouverture du Studio Voix & Bruitages (touche -) pour enregistrer au micro ou importer des extraits audio.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_VOICE,
    demoSteps: [
      {
        target: 'sampleStudio',
        caption: () => 'Touche - : ouvre le Studio Voix & Bruitages',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Voix / Micro (touche -)',
        popupRole: 'Enregistre votre voix ou n’importe quel bruit au micro (ou importe un fichier audio) sur 8 pads jouables au clavier !',
        popupAction: () => 'Cliquez sur « Voix / Micro » pour enregistrer un premier son ou explorer les 8 pads.',
      },
    ],
  },
  {
    id: 'L23_VOICE_FX',
    number: 23,
    chapter: 8,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Effets sur votre voix (Chipmunk, Robot, Écho, Inversé)',
    badge: 'Effets Voix',
    featureDiscovered: 'Effets spéciaux sur les extraits vocaux & vitesse de lecture',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'sampler',
    targetCount: 1,
    focusAction: 'sampleStudio',
    briefingIntro: () =>
      'Dans le Studio Voix/Micro, chaque son enregistré peut être transformé en 1 clic : voix aiguë « Chipmunk », voix « Robot », voix « Grave », « Écho » ou même joué à l’envers (« Inversé ») !',
    proTip: () =>
      'Astuce créative : un simple « Ah ! » chanté avec l’effet « Écho » ou « Inversé » devient un effet vocal digne d’un vrai tube électro ou pop !',
    getInstruction: () =>
      'Dans « Voix / Micro » (touche -), testez un effet (Chipmunk, Robot, Grave, Écho, Inversé) ou sélectionnez la piste « 3 Bruitages » et testez les touches !',
    getChecklist: () => [
      'Ouvrez « Voix / Micro » (touche -) et choisissez un effet sur votre son (Chipmunk, Robot, Écho…).',
      'Ou cliquez sur « 3 Bruitages » pour déclencher vos sons enregistrés directement au clavier.',
    ],
    getKeys: () => ['-', '3'],
    getHint: () => 'Vous pouvez aussi changer la vitesse/hauteur (Pitch) de chaque extrait dans le studio Voix.',
    manualSummary: 'Transformation des voix et bruitages avec les effets intégrés (Chipmunk, Robot, Grave, Écho, Inversé).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_VOICE,
    demoSteps: [
      {
        target: 'slot:2',
        caption: () => 'Touche 3 : piste Bruitages & Extraits vocaux',
        durationMs: 1400,
        sound: { kind: 'click' },
      },
      {
        target: 'sampleStudio',
        caption: () => 'Dans Voix/Micro : choisissez Chipmunk, Robot, Grave, Écho ou Inversé !',
        durationMs: 1600,
        sound: { kind: 'click' },
      },
    ],
  },
  {
    id: 'L24_VOICE_IN_LOOP',
    number: 24,
    chapter: 8,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Mélanger votre voix/bruitage avec la musique',
    badge: 'Voix + Musique',
    featureDiscovered: 'Superposer des extraits vocaux avec Piano & Batterie',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'piano',
    targetCount: 2,
    briefingIntro: () =>
      'Votre piste « 3 Bruitages » fonctionne exactement comme un instrument ! Vous pouvez poser un rythme de batterie (touche 2), des accords de piano (touche 1) et déclencher votre voix/bruitage (touche 3) pile au bon temps dans la boucle !',
    proTip: () =>
      'Astuce calage : cliquez sur une case (ex. case 1 ou case 9) quand « 3 Bruitages » est actif pour que votre voix/bruit revienne automatiquement au bon moment à chaque tour !',
    getInstruction: () =>
      'Posez au moins 2 événements musicaux (Piano, Batterie ou Bruitage) dans la boucle et écoutez votre création (Espace) !',
    getChecklist: () => [
      'Ajoutez un rythme sur 2 Batterie ou un accord sur 1 Piano.',
      'Basculez sur 3 Bruitages si vous avez enregistré un son et cliquez sur la case 1 pour l’intégrer à la boucle !',
    ],
    getKeys: () => ['1', '2', '3', 'Espace'],
    getHint: () => 'Vos bruitages sont sauvegardés dans le navigateur et inclus automatiquement lors de l’export Audio WAV ou Vidéo !',
    manualSummary: 'Intégration et superposition des bruitages et voix enregistrés dans la boucle musicale.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_VOICE,
    demoSteps: [
      {
        target: 'slot:0',
        caption: () => 'On met de la musique sur 1 Piano…',
        durationMs: 1200,
        sound: { kind: 'chord', index: 0 },
      },
      {
        target: 'slot:2',
        caption: () => '…puis on passe sur 3 Bruitages et on clique une case pour superposer sa voix !',
        durationMs: 1500,
        sound: { kind: 'click' },
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 9 — MÉLODIE #9 : VRAI INSTRUMENT & TABLATURES PDF / GP5
  // =========================================================================
  {
    id: 'L25_REAL_BOARD_ON',
    number: 25,
    chapter: 9,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Activer le Mode Vrai Instrument (Manche & Cases)',
    badge: 'Mélodie #9',
    featureDiscovered: 'Mode Vrai Instrument (Shift+G : cordes & frettes Guitare/Ukulélé, Kalimba, Piano)',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'guitar',
    targetCount: 1,
    briefingIntro: () =>
      'Nouvelle mélodie ! Vous avez une vraie guitare, un ukulélé, un kalimba ou un piano chez vous ? Le bouton « Manche » (Shift+G) affiche en direct les vraies cordes, les numéros de cases (frettes) et les lames de kalimba pour chaque touche !',
    proTip: () =>
      'Astuce apprentissage : regardez le petit repère sous chaque touche (ex. « Corde 3 · Case 2 » ou « Lame 5 ») — dès que vous survolez ou appuyez sur une touche, la position exacte des doigts s’allume sur le vrai instrument !',
    getInstruction: () =>
      'Activez le bouton « Manche » (touche Shift + G) pour afficher le vrai manche de guitare/ukulélé/kalimba/piano !',
    getChecklist: () => [
      'Cliquez sur le bouton « Manche » en haut (ou appuyez sur Shift + G).',
      'Observez les numéros de cordes et cases qui apparaissent automatiquement !',
      'Essayez de changer entre Guitare (1), Ukulélé (3), Kalimba (4) et Piano (5) : le visuel s’adapte tout seul !',
    ],
    getKeys: () => ['Shift+G'],
    getHint: () => 'Vous pouvez même passer la souris sur un accord pour voir instantanément le diagramme complet sur le manche !',
    manualSummary: 'Activation du Mode Vrai Instrument (Shift+G) avec cordes, frettes, lames de kalimba et clavier de piano.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_VOICE, 'realBoard'],
    demoSteps: [
      {
        target: 'realGuide',
        caption: () => 'Shift+G : affiche le Mode Vrai Instrument en direct !',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Mode Vrai Instrument (Shift + G)',
        popupRole: 'Affiche le vrai manche (cordes + cases de guitare/ukulélé, lames de kalimba ou touches de piano) synchronisé avec vos touches.',
        popupAction: () => 'Cliquez sur « Manche » (ou Shift + G) pour découvrir où placer vos doigts en vrai !',
      },
    ],
  },
  {
    id: 'L26_REAL_BOARD_PLAY',
    number: 26,
    chapter: 9,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Jouer directement sur le manche visuel',
    badge: 'Sur le Manche',
    featureDiscovered: 'Jeu interactif direct sur les cordes/cases et lames de kalimba',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'guitar',
    targetCount: 3,
    briefingIntro: () =>
      'Le manche visuel n’est pas qu’une image : vous pouvez cliquer ou toucher directement ses cordes, ses frettes ou ses lames de kalimba pour jouer et même enregistrer votre mélodie !',
    proTip: () =>
      'Astuce guitare/ukulélé : cliquez sur les points dorés qui s’allument sur le manche — ce sont exactement les notes de la gamme actuelle !',
    getInstruction: () =>
      'Avec le « Manche » activé (Shift+G), cliquez directement sur 3 notes sur le manche visuel (ou sur le clavier) !',
    getChecklist: () => [
      'Assurez-vous que « Manche » est allumé (Shift+G).',
      'Cliquez directement sur 3 pastilles du manche de guitare (ou changez pour Ukulélé/Kalimba et testez).',
    ],
    getKeys: () => ['Shift+G', 'Clic sur le manche'],
    getHint: () => 'Chaque clic sur le manche affiche le nom de la note et le numéro exact de corde et case !',
    manualSummary: 'Jeu direct sur le manche interactif (Guitare, Ukulélé, Basse, Kalimba, Piano).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_VOICE, 'realBoard'],
    demoSteps: [
      {
        target: 'realGuide',
        caption: () => 'Manche actif : les cordes et cases s’allument',
        durationMs: 1300,
        sound: { kind: 'click' },
      },
      {
        target: 'melody:0',
        caption: () => 'Chaque note montre sa corde et sa case exacte !',
        durationMs: 1300,
        sound: { kind: 'melody', index: 0 },
      },
      {
        target: 'melody:2',
        caption: () => 'Vous pouvez cliquer directement sur le manche pour jouer',
        durationMs: 1400,
        sound: { kind: 'melody', index: 2 },
      },
    ],
  },
  {
    id: 'L27_TABLATURE_PDF_GP5',
    number: 27,
    chapter: 9,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Sortir la Tablature (Export PDF & Guitar Pro .gp5)',
    badge: 'PDF & GP5',
    featureDiscovered: 'Générateur de Tablatures par instrument + Export PDF & GP5',
    difficulty: 'Intermédiaire',
    targetCount: 1,
    focusAction: 'tablature',
    briefingIntro: () =>
      'Vous avez composé une mélodie et vous voulez l’imprimer ou la rejouer sur votre vrai instrument ? Le bouton « Tablature » génère automatiquement la tablature de CHAQUE instrument de votre morceau, téléchargeable en PDF et en Guitar Pro (.gp5) !',
    proTip: () =>
      'Astuce multi-instruments : dans la fenêtre Tablature, choisissez la piste (Guitare, Ukulélé, Basse, Piano, Kalimba…) en haut pour voir sa partition dédiée, puis cliquez sur « PDF » pour imprimer ou « GP5 » pour Guitar Pro / TuxGuitar !',
    getInstruction: () =>
      'Enregistrez quelques notes si la boucle est vide, puis cliquez sur « Tablature » pour voir votre partition et les boutons PDF / GP5 !',
    getChecklist: () => [
      'Cliquez sur le bouton « Tablature ».',
      'Sélectionnez un instrument en haut pour voir sa tablature adaptée (cordes/cases, lames ou notes).',
      'Repérez les boutons « Télécharger PDF » et « Télécharger GP5 » !',
    ],
    getKeys: () => ['Tablature', 'PDF', 'GP5'],
    getHint: () => 'Même un fichier MIDI importé peut être transformé instantanément en tablature PDF ou GP5 !',
    manualSummary: 'Consultation et export des tablatures par instrument aux formats PDF imprimable et Guitar Pro (.gp5).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_REAL_TAB,
    demoSteps: [
      {
        target: 'tablature',
        caption: () => 'Bouton Tablature : génère la tablature PDF & GP5 de chaque instrument !',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Tablature (PDF & GP5)',
        popupRole: 'Transforme automatiquement n’importe quelle piste de votre morceau en tablature prête à imprimer (PDF) ou ouvrir dans Guitar Pro (.gp5).',
        popupAction: () => 'Cliquez sur « Tablature » pour voir votre morceau en partition !',
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 10 — MÉLODIE #10 : SAUVEGARDER, NOMMER, VIDÉO & EXPORTS
  // =========================================================================
  {
    id: 'L28_SAVE_AND_NAME',
    number: 28,
    chapter: 10,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Sauvegarder et donner un nom à votre morceau',
    badge: 'Mélodie #10',
    featureDiscovered: 'Mes Morceaux (touche 9) : nommer, sauvegarder et recharger vos créations',
    difficulty: 'Intermédiaire',
    preferredInstrument: 'electric_piano',
    targetCount: 1,
    focusAction: 'songsExport',
    briefingIntro: () =>
      'Nouvelle mélodie ! Avant d’exporter ou de fermer l’appli, apprenez à mettre vos créations en sécurité. Dans « Morceaux » (touche 9), vous donnez un vrai titre à votre musique et vous la sauvegardez pour la retrouver n’importe quand !',
    proTip: () =>
      'Astuce organisation : donnez un nom parlant à chaque projet (ex. « Balade Guitare Soir ») et cliquez sur Sauvegarder. Vous pourrez ensuite créer un « Nouveau morceau » vierge sans jamais perdre le précédent !',
    getInstruction: () =>
      'Ouvrez « Morceaux / Export » (touche 9), donnez un nom à votre morceau et cliquez sur Sauvegarder !',
    getChecklist: () => [
      'Appuyez sur la touche 9 (ou cliquez sur « Morceaux & Export »).',
      'Tapez le nom de votre morceau dans le champ de titre.',
      'Cliquez sur « Sauvegarder » : il apparaît dans votre liste de morceaux !',
    ],
    getKeys: () => ['9', 'Nom + Sauvegarder'],
    getHint: () => 'Si vous connectez votre compte Google (Sync), tous vos morceaux nommés sont aussi synchronisés entre PC et téléphone !',
    manualSummary: 'Sauvegarde, renommage et gestion de votre bibliothèque personnelle de morceaux (touche 9).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_REAL_TAB, 'songsExport'],
    demoSteps: [
      {
        target: 'songsExport',
        caption: () => 'Touche 9 : Mes Morceaux (nommer, sauver, charger, exporter)',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Morceaux & Export (touche 9)',
        popupRole: 'Permet de nommer et sauvegarder vos morceaux, d’en créer de nouveaux, et d’exporter en Audio WAV sans vidéo.',
        popupAction: () => 'Cliquez sur « Morceaux » (touche 9), écrivez un titre et sauvegardez !',
      },
    ],
  },
  {
    id: 'L29_VIDEO_SHOW',
    number: 29,
    chapter: 10,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Voir l’animation Vidéo (Écran Pocket Operator)',
    badge: 'Écran Vidéo',
    featureDiscovered: 'Écran Vidéo animé Pocket Operator (Shift+L) & personnages réactifs',
    difficulty: 'Intermédiaire',
    targetCount: 1,
    focusAction: 'lcd',
    briefingIntro: () =>
      'KlaSynth possède un véritable écran d’animation façon Pocket Operator ! Des personnages dansent et réagissent en temps réel à vos basses, vos accords et votre mélodie. Vous pouvez même changer de personnage et de thème visuel !',
    proTip: () =>
      'Astuce vidéo : dans l’Écran Vidéo (Shift+L), cliquez sur le bouton « Enregistrer Vidéo » (caméra) pour filmer automatiquement votre morceau avec la musique et les personnages animés !',
    getInstruction: () =>
      'Ouvrez l’« Écran Vidéo » (touche Shift + L) pour admirer votre musique prendre vie en animation !',
    getChecklist: () => [
      'Cliquez sur « Écran Vidéo » (ou appuyez sur Shift + L).',
      'Lancez la lecture et changez de personnage / scène pour voir les animations réagir au son.',
      'Repérez le bouton d’enregistrement Vidéo directement dans cet écran !',
    ],
    getKeys: () => ['Shift+L'],
    getHint: () => 'C’est depuis cet écran Vidéo que l’on exporte un clip musical avec l’animation !',
    manualSummary: 'Spectacle visuel animé Pocket Operator (Shift+L) avec thèmes réactifs et capture vidéo.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: [...F_REAL_TAB, 'songsExport', 'lcd'],
    demoSteps: [
      {
        target: 'lcd',
        caption: () => 'Shift+L : ouvre l’Écran Vidéo animé Pocket Operator !',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Écran Vidéo animé (Shift + L)',
        popupRole: 'Affiche un spectacle animé qui danse en direct sur votre musique et permet d’enregistrer une vraie vidéo musicale.',
        popupAction: () => 'Cliquez sur « Écran Vidéo » (Shift + L) pour le découvrir !',
      },
    ],
  },
  {
    id: 'L30_EXPORT_SYNC',
    number: 30,
    chapter: 10,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Exporter (Audio WAV ou Vidéo) & Sync PC ↔ Téléphone',
    badge: 'Export & Sync',
    featureDiscovered: 'Export Audio WAV (sans vidéo), Export Vidéo & Synchronisation PC ↔ Téléphone (Shift+S)',
    difficulty: 'Avancé',
    targetCount: 1,
    focusAction: 'sync',
    briefingIntro: () =>
      'Pour partager votre musique partout, deux choix simples : dans « Morceaux » (9) vous téléchargez l’Audio seul en WAV haute qualité (sans vidéo) ; dans « Écran Vidéo » (Shift+L) vous téléchargez la Vidéo animée. Et avec « Sync » (Shift+S), vos morceaux passent instantanément de votre PC à votre téléphone !',
    proTip: () =>
      'Astuce synchronisation PC ↔ Téléphone : connectez-vous avec le même compte dans « Sync » (Shift+S) sur votre ordinateur et sur votre téléphone (ou scannez le QR code) pour retrouver tous vos morceaux automatiquement !',
    getInstruction: () =>
      'Ouvrez « Sync PC/Tél » (Shift+S) ou « Morceaux / Export WAV » (touche 9) pour découvrir les options d’export et de synchronisation.',
    getChecklist: () => [
      'Audio sans vidéo = bouton « Exporter WAV » dans Morceaux (touche 9).',
      'Clip avec vidéo animée = bouton « Vidéo » dans Écran Vidéo (Shift+L).',
      'Cliquez sur « Sync PC/Tél » (Shift+S) pour voir la synchronisation cloud & QR code mobile !',
    ],
    getKeys: () => ['9 (WAV)', 'Shift+L (Vidéo)', 'Shift+S (Sync)'],
    getHint: () => 'L’export WAV enregistre toutes vos sections A→B→C enchaînées sans le tic-tac du métronome !',
    manualSummary: 'Différence entre export Audio WAV (sans vidéo), export Vidéo animée et synchronisation PC ↔ Téléphone (Shift+S).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_SAVE_SHOW,
    demoSteps: [
      {
        target: 'songsExport',
        caption: () => 'Audio seul (WAV sans vidéo) : dans Morceaux (touche 9)',
        durationMs: 1400,
        sound: { kind: 'click' },
      },
      {
        target: 'lcd',
        caption: () => 'Clip avec vidéo animée : dans Écran Vidéo (Shift+L)',
        durationMs: 1400,
        sound: { kind: 'click' },
      },
      {
        target: 'sync',
        caption: () => 'Shift+S : Synchronisation PC ↔ Téléphone !',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau bouton : Sync PC ↔ Téléphone (Shift + S)',
        popupRole: 'Synchronise automatiquement vos morceaux entre votre ordinateur et votre téléphone (compte + QR code).',
        popupAction: () => 'Cliquez sur « Sync » (Shift + S) pour voir comment relier vos appareils !',
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 11 — MÉLODIE #11 (MODE MIDI) : ÉDITEUR PIANO-ROLL
  // =========================================================================
  {
    id: 'L31_MIDI_OPEN',
    number: 31,
    chapter: 11,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Entrer dans le Mode MIDI (Grille Piano-Roll)',
    badge: 'Mode MIDI',
    featureDiscovered: 'Éditeur visuel MIDI Piano-Roll (touche Tab)',
    difficulty: 'Avancé',
    preferredInstrument: 'synth_lead',
    targetCount: 1,
    focusAction: 'midi',
    briefingIntro: () =>
      'Bravo, vous maîtrisez déjà tout le mode Jouer ! Maintenant place aux 2 derniers chapitres experts : le Mode MIDI (touche Tab). Chaque note devient un petit bloc coloré sur une grille : plus haut = plus aigu, plus à droite = plus tard !',
    proTip: () =>
      'Astuce lecture de la grille MIDI : à gauche vous voyez le petit clavier de piano (les hauteurs de notes), et en haut les 16 temps de votre boucle. C’est la vue utilisée dans tous les grands studios !',
    getInstruction: () =>
      'Appuyez sur la touche Tab (ou cliquez sur « Mode MIDI ») pour ouvrir l’éditeur visuel Piano-Roll !',
    getChecklist: () => [
      'Enregistrez 1 ou 2 notes rapides si vous voulez les voir apparaître, puis cliquez sur « Mode MIDI » (touche Tab).',
      'Observez vos notes affichées sous forme de blocs sur la grille.',
      'Appuyez sur Tab quand vous voulez pour revenir en Mode Jouer.',
    ],
    getKeys: () => ['Tab'],
    getHint: () => 'Tab bascule instantanément entre Mode Jouer (clavier) et Mode MIDI (grille visuelle) sans rien perdre !',
    manualSummary: 'Ouverture et lecture de l’éditeur MIDI Piano-Roll (touche Tab).',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_ALL,
    demoSteps: [
      {
        target: 'midi',
        caption: () => 'Touche Tab : ouvre le Mode MIDI (grille Piano-Roll) !',
        durationMs: 1600,
        sound: { kind: 'click' },
        isNewKey: true,
        popupTitle: () => 'Nouveau mode : Éditeur MIDI (touche Tab)',
        popupRole: 'Affiche toutes vos notes sous forme de blocs colorés que vous pouvez dessiner, déplacer, allonger ou corriger à la souris.',
        popupAction: () => 'Cliquez sur « Mode MIDI » (touche Tab) pour entrer dans l’éditeur !',
      },
    ],
  },
  {
    id: 'L32_MIDI_EDIT_NOTES',
    number: 32,
    chapter: 11,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Dessiner, déplacer et allonger des notes en MIDI',
    badge: 'Édition MIDI',
    featureDiscovered: 'Ajout, déplacement, durée et suppression de notes sur la grille MIDI',
    difficulty: 'Avancé',
    targetCount: 2,
    focusAction: 'midi',
    briefingIntro: () =>
      'Dans le Mode MIDI, cliquez sur une case vide de la grille pour dessiner une note ! Vous pouvez ensuite cliquer sur une note pour la sélectionner, la déplacer avec les flèches (ou la souris), changer sa durée ou la supprimer avec Suppr.',
    proTip: () =>
      'Astuce précision MIDI : cliquez sur le bord droit d’une note (ou utilisez les boutons de durée en haut du MIDI) pour l’allonger, et cliquez droit ou Suppr pour effacer une fausse note !',
    getInstruction: () =>
      'En Mode MIDI (Tab), ajoutez ou modifiez au moins 2 notes directement sur la grille puis écoutez avec Espace !',
    getChecklist: () => [
      'Ouvrez le Mode MIDI (Tab).',
      'Cliquez sur 2 cases de la grille pour dessiner 2 notes (vous les entendez immédiatement !).',
      'Testez de déplacer une note ou d’écouter la boucle avec Espace.',
    ],
    getKeys: () => ['Tab', 'Clic grille', 'Espace'],
    getHint: () => 'Chaque clic dans la grille MIDI joue la note pour vous aider à trouver la bonne hauteur à l’oreille !',
    manualSummary: 'Ajout, déplacement, réglage de durée et suppression de notes dans l’éditeur MIDI.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_ALL,
    demoSteps: [
      {
        target: 'midi',
        caption: () => 'En Mode MIDI (Tab) : cliquez sur la grille pour dessiner et retoucher vos notes !',
        durationMs: 1600,
        sound: { kind: 'melody', index: 2 },
      },
    ],
  },
  {
    id: 'L33_MIDI_TRACKS',
    number: 33,
    chapter: 11,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Gérer les pistes et les sections A/B en Mode MIDI',
    badge: 'Pistes MIDI',
    featureDiscovered: 'Sélection de piste, Muet/Solo et Sections A/B/C dans le Mode MIDI',
    difficulty: 'Avancé',
    targetCount: 1,
    focusAction: 'midi',
    briefingIntro: () =>
      'En Mode MIDI, la colonne de gauche (ou la barre du haut) vous permet de passer d’un instrument à l’autre (Piano, Batterie, Basse…) et de voir les notes fantômes des autres pistes en transparence pour caler vos mélodies parfaitement !',
    proTip: () =>
      'Astuce pro : en Mode MIDI, changez de piste avec 1–6 (ou en cliquant sur la piste) et passez entre Section A et Section B en haut pour retoucher chaque mesure au millimètre.',
    getInstruction: () =>
      'En Mode MIDI (Tab), changez d’instrument actif (touches 1 à 6) ou de section (A/B) pour voir ses notes !',
    getChecklist: () => [
      'En Mode MIDI, cliquez sur un autre instrument (ou appuyez sur 1, 2 ou 3).',
      'Observez que chaque instrument a sa propre couleur sur la grille.',
    ],
    getKeys: () => ['Tab', '1–6', 'A / B'],
    getHint: () => 'Vous pouvez corriger la batterie aussi bien que le piano directement en Mode MIDI !',
    manualSummary: 'Navigation entre les différentes pistes d’instruments et sections A/B/C dans l’éditeur MIDI.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_ALL,
    demoSteps: [
      {
        target: 'midi',
        caption: () => 'Dans le Mode MIDI : changez de piste (1–6) pour voir et retoucher chaque instrument !',
        durationMs: 1600,
        sound: { kind: 'click' },
      },
    ],
  },

  // =========================================================================
  // CHAPITRE 12 — MÉLODIE #12 (MODE MIDI) : IMPORTER MIDI, CHANGER D’INSTRUMENT & FINAL
  // =========================================================================
  {
    id: 'L34_MIDI_IMPORT',
    number: 34,
    chapter: 12,
    stepInChapter: 1,
    startsNewMelody: true,
    title: 'Importer un fichier MIDI (.mid) dans KlaSynth',
    badge: 'Import .mid',
    featureDiscovered: 'Importer un fichier MIDI standard (.mid) dans le studio',
    difficulty: 'Maître',
    targetCount: 1,
    focusAction: 'midi',
    briefingIntro: () =>
      'Dernier chapitre ! Vous avez trouvé un fichier MIDI (.mid) sur internet (une chanson connue, une partition classique…) ? Dans le Mode MIDI (Tab), le bouton « Importer MIDI » charge automatiquement toutes ses pistes et ses sections !',
    proTip: () =>
      'Astuce import MIDI : dès que vous importez un fichier .mid, KlaSynth détecte automatiquement les instruments, le tempo (BPM) et découpe les mesures en sections A, B, C, D… prêtes à jouer !',
    getInstruction: () =>
      'Ouvrez le Mode MIDI (Tab) et repérez le bouton « Importer .mid » en haut (importez un fichier si vous en avez un, ou cliquez sur Niveau suivant une fois vu).',
    getChecklist: () => [
      'Ouvrez le Mode MIDI (touche Tab).',
      'Repérez en haut les boutons « Importer .mid » et « Exporter .mid ».',
      'Si vous avez un fichier .mid sur votre appareil, importez-le pour l’écouter tout de suite !',
    ],
    getKeys: () => ['Tab', 'Importer .mid'],
    getHint: () => 'Pas de fichier .mid sous la main ? Vous pouvez quand même ouvrir le Mode MIDI, repérer le bouton et passer au niveau suivant !',
    manualSummary: 'Importation d’un fichier MIDI (.mid) externe dans KlaSynth avec détection auto des pistes et sections.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_ALL,
    demoSteps: [
      {
        target: 'midi',
        caption: () => 'En Mode MIDI (Tab) : bouton « Importer .mid » pour charger n’importe quel fichier MIDI !',
        durationMs: 1700,
        sound: { kind: 'click' },
      },
    ],
  },
  {
    id: 'L35_MIDI_SWAP_INST',
    number: 35,
    chapter: 12,
    stepInChapter: 2,
    startsNewMelody: false,
    title: 'Changer l’instrument d’une piste MIDI & Exporter .mid',
    badge: 'Ré-instrumenter',
    featureDiscovered: 'Changer l’instrument d’une piste MIDI (ex. Piano → Guitare/Kalimba) & Export .mid',
    difficulty: 'Maître',
    targetCount: 1,
    focusAction: 'midi',
    briefingIntro: () =>
      'La magie du MIDI dans KlaSynth : vous pouvez prendre une piste de Piano (y compris d’un MIDI importé !) et choisir de la faire jouer par une Guitare, un Ukulélé, un Violon ou un Kalimba en 1 clic — puis même sortir sa tablature PDF/GP5 ou exporter en .mid !',
    proTip: () =>
      'Astuce magique : dans le panneau MIDI, utilisez le menu « Changer l’instrument de cette piste » sur n’importe quelle piste importée, puis ouvrez « Tablature » pour obtenir instantanément la tablature Guitare ou Kalimba de cette chanson !',
    getInstruction: () =>
      'En Mode MIDI (Tab), ouvrez le sélecteur d’instrument d’une piste (ou testez l’export .mid) pour maîtriser le changement d’instrument !',
    getChecklist: () => [
      'En Mode MIDI (Tab), sélectionnez une piste dans la barre des pistes.',
      'Utilisez le menu de changement d’instrument sur la piste pour la convertir vers un autre instrument (ex. Piano → Guitare).',
      'Repérez aussi le bouton « Exporter .mid » pour sauvegarder votre composition au format MIDI universel.',
    ],
    getKeys: () => ['Tab', 'Changer instrument piste', 'Exporter .mid'],
    getHint: () => 'Ça marche avec les 30+ vrais instruments de KlaSynth !',
    manualSummary: 'Changement d’instrument sur une piste MIDI (créée ou importée) et export en fichier .mid.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_ALL,
    demoSteps: [
      {
        target: 'midi',
        caption: () => 'En Mode MIDI : convertissez n’importe quelle piste vers l’instrument de votre choix !',
        durationMs: 1700,
        sound: { kind: 'click' },
      },
    ],
  },
  {
    id: 'L36_MASTER_FINAL',
    number: 36,
    chapter: 12,
    stepInChapter: 3,
    startsNewMelody: false,
    title: 'Grand Final : Diplôme de Maître KlaSynth !',
    badge: 'Maître 36/36',
    featureDiscovered: '100% du studio maîtrisé — création libre & Assistant IA toujours dispo',
    difficulty: 'Maître',
    targetCount: 1,
    briefingIntro: () =>
      'Félicitations ! Vous avez fait le tour complet de TOUTES les fonctionnalités de KlaSynth : mélodie, accords, enregistrement direct & pas à pas, arpège, octaves, 30+ instruments, effets, mixage, sections A/B/C, voix au micro, vrai manche, tablatures PDF/GP5, vidéo, export WAV, sync et Mode MIDI !',
    proTip: () =>
      'Astuce pour la suite : si vous avez le moindre doute sur une touche ou une fonction dans n’importe quel mode, cliquez sur le bouton « Aide IA » en bas à droite et posez votre question naturellement !',
    getInstruction: () =>
      'Jouez une dernière note, un accord ou ouvrez l’outil de votre choix pour valider votre diplôme de Maître KlaSynth !',
    getChecklist: () => [
      'Jouez une note, un accord ou ouvrez le Studio complet : vous connaissez désormais 100% du logiciel !',
      'N’hésitez jamais à cliquer sur « Aide IA » en bas à droite si vous cherchez une touche.',
    ],
    getKeys: (l) => [ch2(l)[0], 'Studio complet', 'Aide IA'],
    getHint: () => 'Vous pouvez revenir sur n’importe quel des 36 niveaux à tout moment depuis la Carte !',
    manualSummary: 'Validation finale : maîtrise complète du studio musical KlaSynth.',
    visibleSlots: [0, 1, 2, 3, 4, 5],
    unlockedFeatures: F_ALL,
    demoSteps: [
      {
        target: 'chord:0',
        caption: () => 'Bravo ! Accord final de Maître KlaSynth !',
        durationMs: 1400,
        sound: { kind: 'chord', index: 0, arpeggiate: true },
      },
      {
        target: 'chord:4',
        caption: () => 'Vous savez tout faire : place à votre créativité !',
        durationMs: 1500,
        sound: { kind: 'chord', index: 4 },
      },
    ],
  },
];

export const GUIDED_GAME_STORAGE_KEY = 'klasynth_guided_game_v3_36';

export const getGameChapter = getGameChapterInfo;

export const DIFFICULTY_STYLES: Record<
  GuidedGameLesson['difficulty'],
  { bg: string; text: string; border: string }
> = {
  Débutant: { bg: '#DCFCE7', text: '#166534', border: '#86EFAC' },
  Facile: { bg: '#E0F2FE', text: '#075985', border: '#7DD3FC' },
  Intermédiaire: { bg: '#FEF3C7', text: '#92400E', border: '#FCD34D' },
  Avancé: { bg: '#EDE9FE', text: '#5B21B6', border: '#C4B5FD' },
  Maître: { bg: '#FFE4E6', text: '#9F1239', border: '#FDA4AF' },
};

export function hasGameFeature(lesson: GuidedGameLesson, key: GameFeatureKey): boolean {
  return lesson.unlockedFeatures.includes(key);
}

export function isNewGameFeature(lesson: GuidedGameLesson, key: GameFeatureKey): boolean {
  const idx = GUIDED_GAME_LESSONS.findIndex((l) => l.id === lesson.id);
  if (idx <= 0) return lesson.unlockedFeatures.includes(key);
  const prev = GUIDED_GAME_LESSONS[idx - 1];
  return lesson.unlockedFeatures.includes(key) && !prev.unlockedFeatures.includes(key);
}
