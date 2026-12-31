import { DrumPadId, InstrumentId, KeyboardLayout, TechnoPadId } from '../types/music';

export type ProfessorModuleId =
  | 'start'
  | 'rhythms'
  | 'harmony'
  | 'melody'
  | 'structure'
  | 'rules'
  | 'signature';

export interface RhythmStyleRecipe {
  id: string;
  name: string;
  vibe: string;
  bpmRange: string;
  demoBpm: number;
  instrument: 'drums' | 'techno_kick';
  accentColor: string;
  summary: string;
  klasynthTip: string;
  /** 16-step visual & playable pattern */
  lanes: Array<{
    label: string;
    pad: DrumPadId | TechnoPadId;
    steps: number[];
    color: string;
  }>;
}

export interface ChordProgressionRecipe {
  id: string;
  name: string;
  emotion: string;
  famousExamples: string;
  roman: string;
  azertyKeys: string[];
  qwertyKeys: string[];
  /** Playable chords in C major / A minor */
  chords: Array<{
    symbol: string;
    french: string;
    notes: string[];
  }>;
  tip: string;
}

export interface DoDontRule {
  title: string;
  doText: string;
  dontText: string;
  why: string;
}

export interface SongSectionBlueprint {
  letter: string;
  role: string;
  energy: number; // 1..5
  instruments: string;
  tip: string;
}

export interface ProfessorModuleMeta {
  id: ProfessorModuleId;
  number: number;
  shortTitle: string;
  title: string;
  subtitle: string;
  accentColor: string;
}

export const PROFESSOR_MODULES: ProfessorModuleMeta[] = [
  {
    id: 'start',
    number: 1,
    shortTitle: 'Par où commencer',
    title: 'Par où commencer un morceau ? (La méthode des 4 couches)',
    subtitle: 'Ne jamais rester bloqué devant une page blanche : l’ordre exact des producteurs',
    accentColor: '#EA580C',
  },
  {
    id: 'rhythms',
    number: 2,
    shortTitle: 'Rythmes & Styles',
    title: 'Les grands rythmes & styles musicaux (à écouter en direct)',
    subtitle: 'Pop, Électro, Hip-Hop Lo-Fi, Reggaeton, Trap et Ballade : la recette de chaque groove',
    accentColor: '#0284C7',
  },
  {
    id: 'harmony',
    number: 3,
    shortTitle: 'Accords & Émotions',
    title: 'Les règles d’or des accords & suites qui marchent à tous les coups',
    subtitle: 'Comment créer de la joie, de la nostalgie, du suspense ou de la puissance en 4 accords',
    accentColor: '#7C3AED',
  },
  {
    id: 'melody',
    number: 4,
    shortTitle: 'Mélodie qui reste',
    title: 'Composer une mélodie mémorable (et qui respire)',
    subtitle: 'Question / réponse, silences, répétition et séparation des octaves',
    accentColor: '#059669',
  },
  {
    id: 'structure',
    number: 5,
    shortTitle: 'Structure A→E',
    title: 'Transformer une boucle en vrai morceau complet',
    subtitle: 'Intro, Couplet, Montée, Refrain et Outro grâce aux Sections et à l’Arrangeur',
    accentColor: '#D97706',
  },
  {
    id: 'rules',
    number: 6,
    shortTitle: 'À faire / À éviter',
    title: 'Ce qui se fait et ce qui NE se fait PAS en musique',
    subtitle: 'Les 6 erreurs classiques des débutants et les réflexes pro qui changent tout',
    accentColor: '#DC2626',
  },
  {
    id: 'signature',
    number: 7,
    shortTitle: 'Votre touche perso',
    title: 'Améliorer son morceau & trouver son propre style',
    subtitle: 'Dynamique, mélanges d’instruments originaux, effets et check-list avant export',
    accentColor: '#4F46E5',
  },
];

export const FOUR_LAYER_STEPS: Array<{
  layer: number;
  name: string;
  role: string;
  instrument: InstrumentId;
  instrumentLabel: string;
  howTo: string;
  color: string;
}> = [
  {
    layer: 1,
    name: 'Le Squelette (Rythme)',
    role: 'Donne le tempo et fait bouger la tête dès la première seconde.',
    instrument: 'drums',
    instrumentLabel: 'Batterie ou Techno Boum-Boum',
    howTo: 'Commencez simple : Grosse caisse sur 1 et 9, Caisse claire sur 5 et 13, Charley régulier.',
    color: '#EA580C',
  },
  {
    layer: 2,
    name: 'Les Fondations (Accords)',
    role: 'Pose l’ambiance émotionnelle (joyeuse, douce, mélancolique ou épique).',
    instrument: 'piano',
    instrumentLabel: 'Piano, Guitare, Piano élec. ou Nappe',
    howTo: 'Activez Pas à pas en 1t ou 2t et posez une suite de 4 accords (ex. Do → Sol → Lam → Fa).',
    color: '#0284C7',
  },
  {
    layer: 3,
    name: 'Le Ciment (Basse)',
    role: 'Relie le rythme et les accords pour donner de la profondeur et de la chaleur.',
    instrument: 'synth_bass',
    instrumentLabel: 'Basse Synthé ou Basse électrique',
    howTo: 'Jouez 1 seule note grave à la fois (Octave -1) qui suit la note principale de chaque accord.',
    color: '#7C3AED',
  },
  {
    layer: 4,
    name: 'La Voix principale (Mélodie)',
    role: 'C’est le motif qu’on fredonne sous la douche : simple, chantant et aéré.',
    instrument: 'kalimba',
    instrumentLabel: 'Piano aigu, Kalimba, Violon, Synthé ou Flûte',
    howTo: 'Montez d’une octave si besoin (+1), utilisez 3 à 5 notes voisines et laissez des silences.',
    color: '#059669',
  },
];

export const RHYTHM_STYLE_RECIPES: RhythmStyleRecipe[] = [
  {
    id: 'pop_rock',
    name: 'Pop / Rock universel',
    vibe: 'Efficace, entraînant, marche avec presque toutes les chansons',
    bpmRange: '95 – 120 BPM',
    demoBpm: 108,
    instrument: 'drums',
    accentColor: '#0284C7',
    summary:
      'La base de 80% de la musique moderne : Grosse caisse sur les temps 1 et 3 (cases 1 et 9), Caisse claire sur les temps 2 et 4 (cases 5 et 13), Charley régulier tous les 2 pas.',
    klasynthTip:
      'Sur KlaSynth : Batterie → Grosse caisse sur 1, 9 (et 11 pour plus de groove), Caisse claire sur 5 et 13, Charley sur 1, 3, 5, 7, 9, 11, 13, 15.',
    lanes: [
      { label: 'Charley', pad: 'hihat', steps: [0, 2, 4, 6, 8, 10, 12, 14], color: '#0284C7' },
      { label: 'Caisse cl.', pad: 'snare', steps: [4, 12], color: '#EA580C' },
      { label: 'Grosse c.', pad: 'kick', steps: [0, 8, 10], color: '#0F172A' },
    ],
  },
  {
    id: 'electro_house',
    name: 'Électro / House / Techno',
    vibe: 'Hypnotique, dansant, énergie club',
    bpmRange: '120 – 134 BPM',
    demoBpm: 126,
    instrument: 'techno_kick',
    accentColor: '#7C3AED',
    summary:
      'Le fameux « Four-on-the-floor » : un gros Boum régulier sur CHAQUE temps (1, 5, 9, 13), un Clap sec sur 5 et 13, et le Hat « Tss » entre chaque boum (3, 7, 11, 15) pour faire rebondir.',
    klasynthTip:
      'Sur KlaSynth : Techno Boum-Boum → 1 clic sur « 4× Boum », puis ajoutez Clap 909 sur 5 et 13, et Hat Off sur 3, 7, 11, 15 !',
    lanes: [
      { label: 'Hat Off', pad: 'hatoff', steps: [2, 6, 10, 14], color: '#0EA5E9' },
      { label: 'Clap 909', pad: 'clap909', steps: [4, 12], color: '#EC4899' },
      { label: 'Boum 909', pad: 'kick909', steps: [0, 4, 8, 12], color: '#7C3AED' },
    ],
  },
  {
    id: 'lofi_hiphop',
    name: 'Hip-Hop / Lo-Fi Chill',
    vibe: 'Posé, chaleureux, parfait pour étudier ou rêver',
    bpmRange: '76 – 92 BPM',
    demoBpm: 84,
    instrument: 'drums',
    accentColor: '#D97706',
    summary:
      'Un tempo lent, une grosse caisse décalée (cases 1, 8 et 11) qui crée le balancement « Boom-Bap », et une caisse claire lourde sur 5 et 13. Baissez légèrement le Filtre (60–70%) pour un son vinyle doux.',
    klasynthTip:
      'Sur KlaSynth : 84 BPM + Piano électrique + Batterie (Grosse caisse sur 1, 8, 11 · Caisse claire sur 5, 13 · Charley sur 1, 3, 5, 7, 9, 11, 13, 15).',
    lanes: [
      { label: 'Charley', pad: 'hihat', steps: [0, 2, 4, 6, 8, 10, 12, 14], color: '#F59E0B' },
      { label: 'Caisse cl.', pad: 'snare', steps: [4, 12], color: '#B45309' },
      { label: 'Grosse c.', pad: 'kick', steps: [0, 7, 10], color: '#1E293B' },
    ],
  },
  {
    id: 'reggaeton_latino',
    name: 'Reggaeton / Latino (Dembow)',
    vibe: 'Solaire, chaloupé, impossible de ne pas bouger',
    bpmRange: '92 – 102 BPM',
    demoBpm: 96,
    instrument: 'drums',
    accentColor: '#059669',
    summary:
      'Le secret du rythme latino : la grosse caisse tape régulièrement (1, 5, 9, 13) pendant que la caisse claire fait « toum-PA-toum-PA » sur les cases décalées 4, 7, 12 et 15 !',
    klasynthTip:
      'Sur KlaSynth : 96 BPM + Guitare ou Ukulélé + Batterie (Grosse c. sur 1, 5, 9, 13 · Caisse cl. sur 4, 7, 12, 15).',
    lanes: [
      { label: 'Charley', pad: 'hihat', steps: [0, 4, 8, 12], color: '#10B981' },
      { label: 'Caisse cl.', pad: 'snare', steps: [3, 6, 11, 14], color: '#EA580C' },
      { label: 'Grosse c.', pad: 'kick', steps: [0, 4, 8, 12], color: '#0F172A' },
    ],
  },
  {
    id: 'trap_rap',
    name: 'Trap / Rap moderne',
    vibe: 'Sombre, percutant, moderne',
    bpmRange: '128 – 145 BPM',
    demoBpm: 136,
    instrument: 'drums',
    accentColor: '#DC2626',
    summary:
      'En Trap rapide, la caisse claire (ou clap) ne frappe qu’UNE seule fois au milieu (case 9) : ça donne une impression de lenteur puissante, contrastée par des roulements rapides de charley en ¼t !',
    klasynthTip:
      'Sur KlaSynth : 136 BPM + Gamme Mineure + Clap sur case 9 + Grosse caisse sur 1, 7, 11 + Charley avec quelques cases collées (12, 13, 14).',
    lanes: [
      { label: 'Charley', pad: 'hihat', steps: [0, 2, 4, 6, 8, 10, 11, 12, 13, 14], color: '#EF4444' },
      { label: 'Clap', pad: 'clap', steps: [8], color: '#F97316' },
      { label: 'Grosse c.', pad: 'kick', steps: [0, 6, 10], color: '#0F172A' },
    ],
  },
  {
    id: 'ballad_cinema',
    name: 'Ballade / Cinéma / Doux',
    vibe: 'Émouvant, cinématographique, aérien',
    bpmRange: '68 – 84 BPM',
    demoBpm: 74,
    instrument: 'drums',
    accentColor: '#4F46E5',
    summary:
      'Moins il y a de coups, plus l’émotion passe ! Une grosse caisse douce sur 1 et 11, un léger clap ou caisse claire sur 9, beaucoup d’espace et de la Réverbe (35–45%) sur le Piano et les Cordes.',
    klasynthTip:
      'Sur KlaSynth : 74 BPM + Piano + Violoncelle + Accords longs en Pas à pas (2t ou 4t) + batterie très légère.',
    lanes: [
      { label: 'Charley', pad: 'openhat', steps: [0, 8], color: '#6366F1' },
      { label: 'Caisse cl.', pad: 'snare', steps: [8], color: '#8B5CF6' },
      { label: 'Grosse c.', pad: 'kick', steps: [0, 10], color: '#1E293B' },
    ],
  },
];

export const CHORD_PROGRESSIONS: ChordProgressionRecipe[] = [
  {
    id: 'pop_magic',
    name: 'Les 4 Accords Magiques (Pop / Hit)',
    emotion: 'Lumineux, fédérateur, optimiste',
    famousExamples: 'Let It Be, Someone Like You, Despacito, centaines de tubes pop',
    roman: 'I → V → vi → IV',
    azertyKeys: ['A', 'T', 'Y', 'R'],
    qwertyKeys: ['Q', 'T', 'Y', 'R'],
    chords: [
      { symbol: 'C', french: 'Do maj', notes: ['C3', 'E3', 'G3'] },
      { symbol: 'G', french: 'Sol maj', notes: ['G3', 'B3', 'D4'] },
      { symbol: 'Am', french: 'La min', notes: ['A3', 'C4', 'E4'] },
      { symbol: 'F', french: 'Fa maj', notes: ['F3', 'A3', 'C4'] },
    ],
    tip: 'En mode Pas à pas (1t), tapez simplement ces 4 touches dans l’ordre : vous avez instantanément un refrain de tube !',
  },
  {
    id: 'cinema_epic',
    name: 'La Suite Cinéma & Émotion',
    emotion: 'Émouvant, grandiose, inspirant',
    famousExamples: 'Musiques de films, ballades modernes, électro mélodique',
    roman: 'vi → IV → I → V',
    azertyKeys: ['Y', 'R', 'A', 'T'],
    qwertyKeys: ['Y', 'R', 'Q', 'T'],
    chords: [
      { symbol: 'Am', french: 'La min', notes: ['A3', 'C4', 'E4'] },
      { symbol: 'F', french: 'Fa maj', notes: ['F3', 'A3', 'C4'] },
      { symbol: 'C', french: 'Do maj', notes: ['C3', 'E3', 'G3'] },
      { symbol: 'G', french: 'Sol maj', notes: ['G3', 'B3', 'D4'] },
    ],
    tip: 'Commencer par l’accord mineur (La min) puis remonter vers Do et Sol donne tout de suite des frissons avec Piano + Cordes.',
  },
  {
    id: 'nostalgic_50s',
    name: 'La Boucle Tendre & Nostalgique',
    emotion: 'Doux, romantique, rétro',
    famousExamples: 'Stand By Me, chansons françaises, ballades guitare/ukulélé',
    roman: 'I → vi → IV → V',
    azertyKeys: ['A', 'Y', 'R', 'T'],
    qwertyKeys: ['Q', 'Y', 'R', 'T'],
    chords: [
      { symbol: 'C', french: 'Do maj', notes: ['C3', 'E3', 'G3'] },
      { symbol: 'Am', french: 'La min', notes: ['A3', 'C4', 'E4'] },
      { symbol: 'F', french: 'Fa maj', notes: ['F3', 'A3', 'C4'] },
      { symbol: 'G', french: 'Sol maj', notes: ['G3', 'B3', 'D4'] },
    ],
    tip: 'Magnifique au Ukulélé, à la Guitare ou au Piano avec l’Arpégiateur ↑ en mode Pas à pas !',
  },
  {
    id: 'dark_electro',
    name: 'La Suite Sombre (Électro / Rap / Mystère)',
    emotion: 'Intense, profond, nocturne',
    famousExamples: 'Rap mélancolique, Techno mélodique, bandes originales sombres',
    roman: 'vi → V → IV → iii',
    azertyKeys: ['Y', 'T', 'R', 'E'],
    qwertyKeys: ['Y', 'T', 'R', 'E'],
    chords: [
      { symbol: 'Am', french: 'La min', notes: ['A3', 'C4', 'E4'] },
      { symbol: 'G', french: 'Sol maj', notes: ['G3', 'B3', 'D4'] },
      { symbol: 'F', french: 'Fa maj', notes: ['F3', 'A3', 'C4'] },
      { symbol: 'Em', french: 'Mi min', notes: ['E3', 'G3', 'B3'] },
    ],
    tip: 'Descente dramatique imparable : essayez-la avec Basse Synthé + Techno Boum-Boum + Synthé Lead !',
  },
];

export const SONG_STRUCTURE_BLUEPRINT: SongSectionBlueprint[] = [
  {
    letter: 'A',
    role: 'Intro (Accueil)',
    energy: 1,
    instruments: '1 à 2 instruments doux (ex. Piano seul ou Kalimba + Nappe)',
    tip: 'Ne dévoilez pas tout tout de suite : créez la curiosité pendant 1 mesure.',
  },
  {
    letter: 'B',
    role: 'Couplet (Histoire)',
    energy: 3,
    instruments: 'Batterie légère + Basse + Accords + petite mélodie discrète',
    tip: 'Copiez A vers B (→B), puis ajoutez le rythme et la basse pour faire avancer le morceau.',
  },
  {
    letter: 'C',
    role: 'Montée / Pré-refrain',
    energy: 4,
    instruments: 'Arpège ↑ qui accélère, ou batterie coupée sur les 2 derniers temps',
    tip: 'Un petit vide ou une montée juste avant le refrain décuple l’impact quand D arrive !',
  },
  {
    letter: 'D',
    role: 'Refrain / Drop (Sommet)',
    energy: 5,
    instruments: 'TOUT ensemble : Batterie complète + Basse + Accords riches + Mélodie principale aiguë',
    tip: 'C’est le moment le plus fort et le plus lumineux de votre chanson : répétez-le 2 fois dans l’Arrangeur.',
  },
  {
    letter: 'E',
    role: 'Outro (Fin douce)',
    energy: 2,
    instruments: 'On retire la batterie et la basse, il ne reste que le Piano ou la Guitare',
    tip: 'Finir sur le premier accord (ex. Do ou La min) laisse une belle sensation de clôture.',
  },
];

export const DO_DONT_RULES: DoDontRule[] = [
  {
    title: '1. Le nombre d’instruments en même temps',
    doText: 'Garder 3 à 5 pistes bien choisies (Rythme + Basse + Accords + 1 Mélodie + 1 petite touche).',
    dontText: 'Empiler 8 instruments qui jouent tous des notes différentes en continu.',
    why: 'L’oreille humaine ne peut suivre qu’une voix principale à la fois. Moins d’instruments = un son plus gros, plus clair et plus pro !',
  },
  {
    title: '2. Chacun son étage de hauteur (les Octaves)',
    doText: 'Basse dans le grave (Octave -1), Accords au milieu (Octave 0), Mélodie dans l’aigu (Octave +1).',
    dontText: 'Jouer la basse, les accords et la mélodie exactement dans la même zone.',
    why: 'Quand deux instruments occupent les mêmes fréquences, ils se brouillent. En les espaçant, chacun brille nettement.',
  },
  {
    title: '3. La règle d’or de la Basse',
    doText: 'Jouer 1 seule note grave à la fois (rangée Mélodie Q S D F…) en rythme avec la grosse caisse.',
    dontText: 'Placer des accords de 3 notes dans les très graves ou surcharger chaque 1/4 de temps.',
    why: 'Les notes graves ont des ondes très larges : empiler 3 notes très graves crée vite un grondement flou qui mange toute la clarté.',
  },
  {
    title: '4. Doser les effets (Réverbe, Écho, Filtre)',
    doText: 'Réverbe légère (20–40%) pour la chaleur, Écho discret sur la mélodie, son sec sur la batterie et la basse.',
    dontText: 'Mettre la Réverbe, l’Écho et le Rock à 100% sur toutes les pistes.',
    why: 'Trop de réverbe sur les graves transforme la musique en bouillie lointaine. Les effets sont comme les épices en cuisine !',
  },
  {
    title: '5. Créer du contraste (calme puis fort)',
    doText: 'Alterner des passages aérés (Couplet) et des passages pleins (Refrain), utiliser des Silences.',
    dontText: 'Jouer au volume maximal avec toutes les pistes du tout début jusqu’à la dernière seconde.',
    why: 'Un refrain ne paraît puissant QUE parce que le couplet d’avant était un peu plus calme.',
  },
  {
    title: '6. L’équilibre des volumes au Mixeur',
    doText: 'Mettre la mélodie et le rythme devant (75–85%), et les accords/nappes un peu en retrait (55–68%).',
    dontText: 'Pousser tous les curseurs à 100% en espérant que ça sonne mieux.',
    why: 'Si tout est fort, plus rien ne ressort. Baisser les accompagnements rend instantanément votre mélodie magique.',
  },
];

export const SIGNATURE_IDEAS: Array<{
  title: string;
  combo: string;
  secret: string;
}> = [
  {
    title: 'Mélange Organique + Électro',
    combo: 'Kalimba ou Harpe + Techno Boum-Boum + Basse Synthé',
    secret: 'Associer un instrument doux acoustique avec un rythme club moderne crée tout de suite une signature unique.',
  },
  {
    title: 'Cinéma Français Moderne',
    combo: 'Accordéon ou Piano + Violoncelle + Batterie Lo-Fi douce',
    secret: 'Ajoutez un peu de Chœur et une Réverbe à 35% : émotion immédiate garantie.',
  },
  {
    title: 'Rétro-Futuriste',
    combo: 'Stylophone (Glide ON) + Piano électrique + Basse Synthé',
    secret: 'Glissez le doigt sur les touches du Stylophone pour faire chanter un solo façon années 80.',
  },
  {
    title: 'Votre propre empreinte vocale',
    combo: 'N’importe quel morceau + 1 son au Studio Micro (voix, claquement, rire, phrase)',
    secret: 'Posez un court extrait de votre voix juste avant le refrain (case 13 de la section B) : personne d’autre au monde n’aura ce son !',
  },
];

export const FINAL_PRODUCER_CHECKLIST: string[] = [
  'Mon morceau a au moins 2 ambiances différentes (ex. Couplet calme + Refrain plus fort).',
  'Ma mélodie laisse au moins 1 ou 2 moments de silence pour respirer.',
  'Ma basse et ma batterie sont bien calées et ne recouvrent pas la mélodie.',
  'J’ai vérifié les volumes au Mixeur pour que l’instrument principal ressorte clairement.',
  'J’ai ajouté ma petite touche perso (un arpège, un filtre, un instrument inattendu ou un bruitage).',
  'J’ai écouté mon morceau en entier de A jusqu’à la fin en fermant les yeux : j’ai envie de le réécouter !',
];

export function formatKeysForLayout(azerty: string[], qwerty: string[], layout: KeyboardLayout): string[] {
  return layout === 'qwerty' ? qwerty : azerty;
}
