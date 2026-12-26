import { LooperNoteEvent, SectionId } from '../types/music';

export interface PocketVisualPulse {
  step: number;
  section: SectionId;
  hasKick: boolean;
  hasSnare: boolean;
  hasChord: boolean;
  hasMelody: boolean;
  hasSample: boolean;
  hasTechno: boolean;
  hasStylo: boolean;
  hasStrings: boolean;
  pitchNorm: number; // 0 (grave) .. 1 (aigu)
  noteLabel: string;
  sampleLabel: string;
  triggerId: number;
}

export interface PocketDrawState {
  timeSec: number;
  step: number; // 0..15
  beat: number; // 0..3
  bpm: number;
  section: SectionId;
  kickEnv: number; // 0..1
  snareEnv: number; // 0..1
  melodyEnv: number; // 0..1
  chordEnv: number; // 0..1
  sampleEnv: number; // 0..1
  technoEnv: number; // 0..1
  styloEnv: number; // 0..1
  pitchNorm: number; // 0..1
  audioEnergy: number; // 0..1
  noteLabel: string;
  sampleLabel: string;
}

export interface StoryHeroDef {
  id: string;
  name: string;
  shortTitle: string;
}

export type StoryChapterMood =
  | 'awakening'
  | 'groove'
  | 'turbo'
  | 'stars'
  | 'sidekick'
  | 'ufo'
  | 'boss'
  | 'disco'
  | 'pizza'
  | 'space'
  | 'fireworks'
  | 'sunset';

export interface SectionAnalysis {
  section: SectionId;
  eventCount: number;
  energy: number; // 0..1
  hasDrums: boolean;
  hasTechno: boolean;
  hasMelody: boolean;
  hasChords: boolean;
  hasBass: boolean;
  hasStrings: boolean;
  hasStylo: boolean;
  hasSample: boolean;
  avgPitch: number; // 0..1
}

export interface StoryChapter {
  section: SectionId;
  chapterNum: number;
  totalChapters: number;
  mood: StoryChapterMood;
  title: string;
  subtitle: string;
  analysis: SectionAnalysis;
  hasSidekick: boolean;
  hasVehicle: 'none' | 'skateboard' | 'rocket' | 'cloud';
  hasDiscoBall: boolean;
  hasUfo: boolean;
  hasBoss: boolean;
  hasFireworks: boolean;
  hasPizzaRain: boolean;
  isNight: boolean;
  backdrop: 'minimal' | 'hills' | 'city' | 'stage' | 'space';
}

export interface SongStoryBlueprint {
  songSeed: number;
  heroSeed: number;
  defaultHeroIndex: number;
  sidekickHeroIndex: number;
  isMinorMood: boolean;
  storyTitle: string;
  activeSections: SectionId[];
  chapters: Record<SectionId, StoryChapter>;
}

export interface StoryProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'note' | 'star' | 'bird' | 'laser' | 'pizza' | 'heart' | 'spark';
  bornAt: number;
  label?: string;
}

export const LCD_BG = '#B7C9A0';
export const LCD_INK = '#1B2518';
export const LCD_MID = 'rgba(27, 37, 24, 0.36)';
export const LCD_GHOST = 'rgba(27, 37, 24, 0.09)';

export const STORY_HEROES: StoryHeroDef[] = [
  { id: 'robot', name: 'Robot Bip-Bop', shortTitle: 'Le robot curieux' },
  { id: 'cat', name: 'DJ Minou', shortTitle: 'Le chat mélomane' },
  { id: 'chicken', name: 'Poule Disco', shortTitle: 'La reine du dancefloor' },
  { id: 'skeleton', name: 'Squelette Funk', shortTitle: 'Les os en cadence' },
  { id: 'frog', name: 'Kroa la Grenouille', shortTitle: 'La star du marais' },
  { id: 'trex', name: 'T-Rex Groove', shortTitle: 'Petits bras, gros beat' },
  { id: 'octopus', name: 'Octo-Poulpe', shortTitle: '8 bras dans le rythme' },
  { id: 'granny', name: 'Mamie Techno', shortTitle: 'Chignon & grosses basses' },
  { id: 'banana', name: 'Banane Cosmique', shortTitle: 'La banane de l’espace' },
  { id: 'duck', name: 'Coin-Coin Jazz', shortTitle: 'Le canard au béret' },
  { id: 'ninja', name: 'Ninja du Beat', shortTitle: 'L’éclair du tempo' },
  { id: 'chef', name: 'Chef Pizza', shortTitle: 'Maître de la pâte' },
];

// Deterministic FNV-1a 32-bit hash (ZERO Math.random)
function hashStr(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// Deterministic pseudo-random in [0, 1) from integer seed
export function detRand(seed: number, salt = 0): number {
  let x = (seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 2246822507) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 3266489909) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function estimateNoteHeight(note: string | undefined): number {
  if (!note) return 0.5;
  const match = note.match(/^([A-G])(#|b)?(\d)$/);
  if (!match) return 0.5;
  const baseMap: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  const semi =
    (baseMap[match[1]] ?? 0) + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0);
  const oct = Number(match[3]);
  const midi = (oct + 1) * 12 + semi;
  return Math.max(0, Math.min(1, (midi - 48) / 36));
}

function analyzeSection(
  events: LooperNoteEvent[],
  section: SectionId,
  bpm: number
): SectionAnalysis {
  const secEvents = events.filter((e) => (e.section ?? 'A') === section);
  let hasDrums = false;
  let hasTechno = false;
  let hasMelody = false;
  let hasChords = false;
  let hasBass = false;
  let hasStrings = false;
  let hasStylo = false;
  let hasSample = false;
  let pitchSum = 0;
  let pitchCount = 0;

  for (const ev of secEvents) {
    if (ev.type === 'drum') hasDrums = true;
    if (ev.type === 'techno') hasTechno = true;
    if (ev.type === 'note') {
      hasMelody = true;
      pitchSum += estimateNoteHeight(ev.notes[0]);
      pitchCount += 1;
    }
    if (ev.type === 'chord') {
      hasChords = true;
      pitchSum += estimateNoteHeight(ev.notes[0]);
      pitchCount += 1;
    }
    if (ev.type === 'sample') hasSample = true;

    if (
      ev.instrument === 'synth_bass' ||
      ev.instrument === 'cello' ||
      ev.instrument === 'trombone'
    ) {
      hasBass = true;
    }
    if (
      ev.instrument === 'violin' ||
      ev.instrument === 'strings' ||
      ev.instrument === 'cello' ||
      ev.instrument === 'harp' ||
      ev.instrument === 'choir'
    ) {
      hasStrings = true;
    }
    if (
      ev.instrument === 'stylophone' ||
      ev.instrument === 'synth_lead' ||
      ev.instrument === 'synth_square' ||
      ev.instrument === 'synth_brass'
    ) {
      hasStylo = true;
    }
  }

  const density = Math.min(1, secEvents.length / 26);
  const bpmBoost = Math.max(0, Math.min(1, (bpm - 72) / 70));
  const energy = Math.min(
    1,
    density * 0.55 +
      bpmBoost * 0.25 +
      (hasTechno ? 0.28 : 0) +
      (hasDrums ? 0.14 : 0) +
      (hasStylo ? 0.08 : 0)
  );

  return {
    section,
    eventCount: secEvents.length,
    energy,
    hasDrums,
    hasTechno,
    hasMelody,
    hasChords,
    hasBass,
    hasStrings,
    hasStylo,
    hasSample,
    avgPitch: pitchCount > 0 ? pitchSum / pitchCount : 0.5,
  };
}

/**
 * Génère de façon 100% déterministe l'histoire complète d'une musique :
 * - Même musique = exactement la même histoire et le même héros à chaque écoute.
 * - Dès qu'on ajoute des notes, des instruments ou des sections (A → B → C → D),
 *   l'histoire grandit, s'enrichit et évolue selon ce qui se passe dans la musique !
 */
export function buildSongStory(
  events: LooperNoteEvent[],
  bpm: number,
  scaleId: string,
  songName: string,
  chainSections: boolean,
  activeSection: SectionId
): SongStoryBlueprint {
  const allSections: SectionId[] = ['A', 'B', 'C', 'D'];
  const nonEmpty = allSections.filter((sec) =>
    events.some((e) => (e.section ?? 'A') === sec)
  );
  const activeSections: SectionId[] =
    chainSections && nonEmpty.length > 0
      ? nonEmpty
      : [nonEmpty.includes(activeSection) ? activeSection : nonEmpty[0] ?? 'A'];

  const isMinorMood =
    scaleId.includes('minor') || scaleId.includes('dorian') || scaleId.includes('arab');

  const firstSec = nonEmpty[0] ?? 'A';
  const anchorEvents = events
    .filter((e) => (e.section ?? 'A') === firstSec)
    .slice()
    .sort((a, b) => a.step - b.step || a.instrument.localeCompare(b.instrument))
    .slice(0, 4)
    .map((e) => `${e.instrument}:${e.notes[0] ?? ''}`)
    .join('|');
  const heroSeed = hashStr(`hero::${scaleId}::${songName.trim().toLowerCase()}::${anchorEvents}`);

  const fullSig = events
    .slice()
    .sort(
      (a, b) =>
        (a.section ?? 'A').localeCompare(b.section ?? 'A') ||
        a.step - b.step ||
        a.instrument.localeCompare(b.instrument) ||
        (a.notes[0] ?? '').localeCompare(b.notes[0] ?? '')
    )
    .map((e) => `${e.section ?? 'A'}:${e.step}:${e.instrument}:${e.notes[0] ?? ''}`)
    .join(';');
  const songSeed = hashStr(`song::${scaleId}::${Math.round(bpm / 4)}::${fullSig}`);

  const analysisA = analyzeSection(events, firstSec, bpm);
  let heroPool: number[];
  if (analysisA.hasTechno || bpm >= 124) {
    heroPool = [7, 0, 1, 2, 10, 8];
  } else if (analysisA.hasStrings || (isMinorMood && bpm <= 95)) {
    heroPool = [1, 3, 4, 9, 6, 0];
  } else if (analysisA.hasSample) {
    heroPool = [11, 5, 2, 8, 4, 7];
  } else {
    heroPool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  }
  const defaultHeroIndex = heroPool[heroSeed % heroPool.length];

  let sidekickHeroIndex = (defaultHeroIndex + 1 + (songSeed % (STORY_HEROES.length - 1))) % STORY_HEROES.length;
  if (sidekickHeroIndex === defaultHeroIndex) {
    sidekickHeroIndex = (defaultHeroIndex + 1) % STORY_HEROES.length;
  }

  const heroName = STORY_HEROES[defaultHeroIndex].name;
  const sidekickName = STORY_HEROES[sidekickHeroIndex].name;

  const chapters = {} as Record<SectionId, StoryChapter>;
  const totalChapters = activeSections.length;

  for (const sec of allSections) {
    const analysis = analyzeSection(events, sec, bpm);
    const chapterPos = activeSections.indexOf(sec);
    const chapterNum = chapterPos >= 0 ? chapterPos + 1 : allSections.indexOf(sec) + 1;
    const isFirst = chapterNum === 1;
    const isLast = chapterNum === totalChapters && totalChapters > 1;
    const secSeed = hashStr(`${songSeed}::${sec}`);

    let mood: StoryChapterMood = 'awakening';
    let title = '';
    let subtitle = '';
    let hasSidekick = false;
    let hasVehicle: 'none' | 'skateboard' | 'rocket' | 'cloud' = 'none';
    let hasDiscoBall = false;
    let hasUfo = false;
    let hasBoss = false;
    let hasFireworks = false;
    let hasPizzaRain = false;
    let isNight = isMinorMood;
    let backdrop: 'minimal' | 'hills' | 'city' | 'stage' | 'space' = 'minimal';

    if (analysis.eventCount === 0) {
      mood = 'awakening';
      title = `Ch.${chapterNum} · Le silence avant la note`;
      subtitle = `${heroName} attend ta première note…`;
      backdrop = 'minimal';
    } else if (isFirst) {
      if (analysis.hasTechno) {
        mood = 'disco';
        title = `Ch.1 · Boum-Boum au club !`;
        subtitle = `${heroName} allume les lasers et lance les basses !`;
        hasDiscoBall = true;
        backdrop = 'stage';
        isNight = true;
      } else if (analysis.hasDrums && (analysis.hasMelody || analysis.hasChords)) {
        mood = 'groove';
        title = `Ch.1 · L’aventure démarre !`;
        subtitle = `${heroName} part en rythme à travers la ville !`;
        backdrop = analysis.hasChords ? 'city' : 'hills';
        if (analysis.energy > 0.6) hasVehicle = 'skateboard';
      } else if (analysis.hasDrums) {
        mood = 'groove';
        title = `Ch.1 · Le rythme se réveille`;
        subtitle = `${heroName} fait vibrer le sol en cadence !`;
        backdrop = 'hills';
      } else if (analysis.hasChords && analysis.hasMelody) {
        mood = 'awakening';
        title = `Ch.1 · Il était une fois…`;
        subtitle = `${heroName} explore un monde plein de notes`;
        backdrop = 'hills';
      } else if (analysis.hasMelody) {
        mood = 'awakening';
        title = `Ch.1 · Premiers pas en musique`;
        subtitle = `${heroName} fredonne sa mélodie !`;
        backdrop = 'minimal';
      } else {
        mood = 'awakening';
        title = `Ch.1 · L’éveil sonore`;
        subtitle = `${heroName} tend l’oreille…`;
        backdrop = 'hills';
      }

      if (totalChapters === 1) {
        const layers =
          (analysis.hasDrums || analysis.hasTechno ? 1 : 0) +
          (analysis.hasChords ? 1 : 0) +
          (analysis.hasMelody ? 1 : 0) +
          (analysis.hasSample || analysis.hasStylo ? 1 : 0);
        if (layers >= 3) {
          const twist = secSeed % 4;
          if (twist === 0) {
            hasUfo = true;
            subtitle = `${heroName} groove tellement qu’un OVNI passe voir !`;
          } else if (twist === 1) {
            hasSidekick = true;
            subtitle = `${sidekickName} débarque pour danser avec ${heroName} !`;
          } else if (twist === 2) {
            hasPizzaRain = true;
            subtitle = `C’est la fête : pluie de pizzas pour ${heroName} !`;
          } else {
            hasDiscoBall = true;
            hasFireworks = analysis.energy > 0.68;
            subtitle = `${heroName} met le feu à la piste !`;
          }
        }
      }
    } else if (chapterNum === 2 && !isLast) {
      const calmerThanA = analysis.energy < analysisA.energy - 0.12;
      if (calmerThanA) {
        mood = 'stars';
        title = `Ch.2 · Pause sous les étoiles`;
        subtitle = `${heroName} flotte sur un nuage musical`;
        hasVehicle = 'cloud';
        isNight = true;
        backdrop = 'space';
      } else if (analysis.hasTechno || analysis.energy > 0.65) {
        mood = 'turbo';
        title = `Ch.2 · Mode Turbo avec ${sidekickName} !`;
        subtitle = `La musique accélère : décollage express !`;
        hasSidekick = true;
        hasVehicle = 'rocket';
        backdrop = 'city';
        isNight = true;
      } else {
        mood = 'sidekick';
        title = `Ch.2 · ${sidekickName} rejoint l’équipe !`;
        subtitle = `Duo de choc sur le rythme !`;
        hasSidekick = true;
        hasVehicle = analysis.hasDrums ? 'skateboard' : 'none';
        backdrop = 'city';
      }
    } else if (chapterNum === 3 && !isLast) {
      const climaxPick = secSeed % 4;
      if (analysis.hasTechno || climaxPick === 0) {
        mood = 'ufo';
        title = `Ch.3 · Alerte OVNI & Vache !`;
        subtitle = `Les extraterrestres adorent ce refrain !`;
        hasUfo = true;
        hasSidekick = true;
        backdrop = 'hills';
        isNight = true;
      } else if (climaxPick === 1) {
        mood = 'boss';
        title = `Ch.3 · Le Boss Boombox arrive !`;
        subtitle = `${heroName} contre-attaque à coups de notes !`;
        hasBoss = true;
        backdrop = 'stage';
        isNight = true;
      } else if (climaxPick === 2) {
        mood = 'pizza';
        title = `Ch.3 · Tempête de Pizzas !`;
        subtitle = `Tout le monde attrape le groove au vol !`;
        hasPizzaRain = true;
        hasSidekick = true;
        backdrop = 'city';
      } else {
        mood = 'space';
        title = `Ch.3 · Concert en orbite !`;
        subtitle = `${heroName} & ${sidekickName} décrochent la lune !`;
        hasVehicle = 'rocket';
        hasSidekick = true;
        backdrop = 'space';
        isNight = true;
      }
    } else {
      const quietEnding = analysis.energy < 0.36 && !analysis.hasTechno;
      if (quietEnding) {
        mood = 'sunset';
        title = `Ch.${chapterNum} · Finale au coucher de soleil`;
        subtitle = `${heroName} salue le public sous les dernières notes`;
        hasSidekick = totalChapters >= 3;
        backdrop = 'hills';
        isNight = isMinorMood;
      } else if (totalChapters === 2) {
        const twist = secSeed % 3;
        if (twist === 0 && (analysis.hasTechno || analysis.energy > 0.58)) {
          mood = 'ufo';
          title = `Ch.2 · Final OVNI & Feu d’artifice !`;
          subtitle = `L’OVNI danse au rythme de ${heroName} !`;
          hasUfo = true;
          hasFireworks = true;
          hasDiscoBall = analysis.hasTechno;
          backdrop = 'stage';
          isNight = true;
        } else if (twist === 1) {
          mood = 'boss';
          title = `Ch.2 · Duel contre le Boss Boombox !`;
          subtitle = `${heroName} & ${sidekickName} remportent le groove !`;
          hasBoss = true;
          hasSidekick = true;
          hasFireworks = true;
          backdrop = 'stage';
          isNight = true;
        } else {
          mood = 'fireworks';
          title = `Ch.2 · La Grande Fête avec ${sidekickName} !`;
          subtitle = `Feu d’artifice & pluie de notes sur le final !`;
          hasSidekick = true;
          hasFireworks = true;
          hasDiscoBall = true;
          backdrop = 'city';
          isNight = true;
        }
      } else {
        mood = 'fireworks';
        title = `Ch.${chapterNum} · Grand Final en feu d’artifice !`;
        subtitle = `Bravo ! ${heroName} & ${sidekickName} soulèvent le trophée !`;
        hasSidekick = true;
        hasFireworks = true;
        hasDiscoBall = analysis.hasTechno || analysis.energy > 0.6;
        backdrop = 'stage';
        isNight = true;
      }
    }

    chapters[sec] = {
      section: sec,
      chapterNum,
      totalChapters,
      mood,
      title,
      subtitle,
      analysis,
      hasSidekick,
      hasVehicle,
      hasDiscoBall,
      hasUfo,
      hasBoss,
      hasFireworks,
      hasPizzaRain,
      isNight,
      backdrop,
    };
  }

  const storyTitle =
    totalChapters === 1
      ? `L’histoire de ${heroName}`
      : `La saga de ${heroName} (${totalChapters} chapitres)`;

  return {
    songSeed,
    heroSeed,
    defaultHeroIndex,
    sidekickHeroIndex,
    isMinorMood,
    storyTitle,
    activeSections,
    chapters,
  };
}

function strokeInk(ctx: CanvasRenderingContext2D, width = 2.4) {
  ctx.strokeStyle = LCD_INK;
  ctx.fillStyle = LCD_INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function drawNoteGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = LCD_INK;
  ctx.strokeStyle = LCD_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-3, 4, 4.2, 3, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.8, 3);
  ctx.lineTo(0.8, -10);
  ctx.lineTo(7.5, -7.5);
  ctx.stroke();
  ctx.restore();
}

function drawStarGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = LCD_INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.moveTo(-r * 0.65, -r * 0.65);
  ctx.lineTo(r * 0.65, r * 0.65);
  ctx.moveTo(r * 0.65, -r * 0.65);
  ctx.lineTo(-r * 0.65, r * 0.65);
  ctx.stroke();
  ctx.restore();
}

function drawBirdGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, flap: number) {
  ctx.save();
  ctx.translate(x, y);
  strokeInk(ctx, 2);
  const wy = Math.sin(flap) * 5;
  ctx.beginPath();
  ctx.moveTo(-9, wy);
  ctx.quadraticCurveTo(-4, -5 + wy * 0.3, 0, 0);
  ctx.quadraticCurveTo(4, -5 + wy * 0.3, 9, wy);
  ctx.stroke();
  ctx.restore();
}

function drawPizzaSlice(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  strokeInk(ctx, 1.8);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(8, 8);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, 5);
  ctx.lineTo(8, 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -1, 1.5, 0, Math.PI * 2);
  ctx.arc(-2.5, 2.5, 1.3, 0, Math.PI * 2);
  ctx.arc(2.8, 2.2, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSpeechBubble(ctx: CanvasRenderingContext2D, x: number, y: number, text: string) {
  const clean = text.slice(0, 10).toUpperCase();
  ctx.save();
  ctx.font = 'bold 10px ui-monospace, monospace';
  const tw = Math.max(30, ctx.measureText(clean).width + 14);
  const th = 20;
  const bx = Math.max(12, Math.min(340 - tw - 12, x - tw / 2));
  const by = Math.max(24, y - th - 6);

  ctx.fillStyle = LCD_BG;
  ctx.strokeStyle = LCD_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, tw, th, 6);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(bx + tw * 0.45, by + th);
  ctx.lineTo(bx + tw * 0.35, by + th + 7);
  ctx.lineTo(bx + tw * 0.62, by + th);
  ctx.fillStyle = LCD_BG;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = LCD_INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, bx + tw / 2, by + th / 2 + 0.5);
  ctx.restore();
}

function drawHeroCharacter(
  ctx: CanvasRenderingContext2D,
  heroIndex: number,
  x: number,
  y: number,
  scale: number,
  s: PocketDrawState,
  flipX = false
) {
  const hero = STORY_HEROES[heroIndex % STORY_HEROES.length];
  const bounce = s.kickEnv * 11;
  const sway = Math.sin(s.step * Math.PI * 0.5) * 0.1 + (s.snareEnv * 0.14 * (s.step % 2 === 0 ? 1 : -1));
  const armUp = s.snareEnv * 14 + s.melodyEnv * 8;
  const mouthOpen = Math.max(s.melodyEnv, s.sampleEnv, s.kickEnv * 0.65);

  ctx.save();
  ctx.translate(x, y - bounce);
  ctx.scale(flipX ? -scale : scale, scale);
  ctx.rotate(sway);
  strokeInk(ctx, 2.4);

  switch (hero.id) {
    case 'robot': {
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(0, -54);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -56, 3.2 + s.kickEnv * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeRect(-14, -44, 28, 19);
      if (s.snareEnv > 0.35) {
        ctx.beginPath();
        ctx.moveTo(-9, -37);
        ctx.lineTo(-4, -34);
        ctx.lineTo(-9, -31);
        ctx.moveTo(9, -37);
        ctx.lineTo(4, -34);
        ctx.lineTo(9, -31);
        ctx.stroke();
      } else {
        ctx.fillRect(-9, -37, 5, 5);
        ctx.fillRect(4, -37, 5, 5);
      }
      ctx.strokeRect(-16, -22, 32, 24);
      for (let i = 0; i < 4; i++) {
        const bh = 3 + ((i + s.step) % 3) * 3 + s.audioEnergy * 8;
        ctx.fillRect(-11 + i * 6, -3 - bh, 4, bh);
      }
      ctx.beginPath();
      ctx.moveTo(-16, -16);
      ctx.lineTo(-27, -10 - armUp);
      ctx.moveTo(16, -16);
      ctx.lineTo(27, -10 - armUp * 0.7);
      ctx.stroke();
      const leg = Math.sin(s.step * Math.PI * 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(-9 - leg, 16);
      ctx.moveTo(7, 2);
      ctx.lineTo(9 + leg, 16);
      ctx.stroke();
      break;
    }

    case 'cat': {
      ctx.beginPath();
      ctx.moveTo(-12, -2);
      ctx.quadraticCurveTo(-28, -12 - armUp * 0.5, -22, -26);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -10, 14, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -33, 14, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, -41);
      ctx.lineTo(-14, -53);
      ctx.lineTo(-4, -45);
      ctx.moveTo(12, -41);
      ctx.lineTo(14, -53);
      ctx.lineTo(4, -45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -35, 16.5, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.fillRect(-19, -39, 5, 11);
      ctx.fillRect(14, -39, 5, 11);
      ctx.fillRect(-10, -37, 8, 5);
      ctx.fillRect(2, -37, 8, 5);
      ctx.beginPath();
      ctx.moveTo(-2, -35);
      ctx.lineTo(2, -35);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, -30);
      ctx.lineTo(-20, -29);
      ctx.moveTo(14, -30);
      ctx.lineTo(20, -29);
      ctx.stroke();
      if (mouthOpen > 0.35) {
        ctx.beginPath();
        ctx.arc(0, -26, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(-11, -13);
      ctx.lineTo(-21, -7 - armUp);
      ctx.moveTo(11, -13);
      ctx.lineTo(21, -7 - armUp);
      ctx.stroke();
      const step = Math.sin(s.step * Math.PI * 0.5) * 5;
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(-8 - step, 16);
      ctx.moveTo(6, 5);
      ctx.lineTo(8 + step, 16);
      ctx.stroke();
      break;
    }

    case 'chicken': {
      ctx.beginPath();
      ctx.arc(-4, -46, 3.5, 0, Math.PI * 2);
      ctx.arc(1, -48, 4, 0, Math.PI * 2);
      ctx.arc(6, -45, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -14, 17, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3, -34, 11, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(7, -36, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(13, -35);
      ctx.lineTo(23, -33 - mouthOpen * 3);
      ctx.lineTo(13, -30);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-15, -16);
      ctx.lineTo(-28, -22 - armUp);
      ctx.moveTo(15, -16);
      ctx.lineTo(26, -20 - armUp * 0.8);
      ctx.stroke();
      const strut = Math.sin(s.step * Math.PI * 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(-8 - strut, 16);
      ctx.moveTo(6, 2);
      ctx.lineTo(8 + strut, 16);
      ctx.stroke();
      break;
    }

    case 'skeleton': {
      ctx.beginPath();
      ctx.arc(0, -38, 12, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(-4.5, -39, 3, 0, Math.PI * 2);
      ctx.arc(4.5, -39, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeRect(-6, -31, 12, 5 + mouthOpen * 3);
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.lineTo(0, 1);
      ctx.moveTo(-10, -20);
      ctx.lineTo(10, -20);
      ctx.moveTo(-9, -14);
      ctx.lineTo(9, -14);
      ctx.moveTo(-7, -8);
      ctx.lineTo(7, -8);
      ctx.moveTo(-8, 1);
      ctx.lineTo(8, 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, -20);
      ctx.lineTo(-21, -12 - armUp);
      ctx.lineTo(-26, -22 - armUp);
      ctx.moveTo(10, -20);
      ctx.lineTo(21, -12 - armUp);
      ctx.lineTo(26, -22 - armUp);
      ctx.stroke();
      const k = Math.sin(s.step * Math.PI * 0.5) * 7;
      ctx.beginPath();
      ctx.moveTo(-6, 1);
      ctx.lineTo(-10 - k, 16);
      ctx.moveTo(6, 1);
      ctx.lineTo(10 + k, 16);
      ctx.stroke();
      break;
    }

    case 'frog': {
      ctx.beginPath();
      ctx.arc(-9, -40, 6.5, 0, Math.PI * 2);
      ctx.arc(9, -40, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(-9, -40, 2.6, 0, Math.PI * 2);
      ctx.arc(9, -40, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -25, 18, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      if (mouthOpen > 0.25) {
        ctx.beginPath();
        ctx.ellipse(0, -22, 10, 3 + mouthOpen * 6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, -26, 10, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, -6, 14, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-13, -10);
      ctx.lineTo(-24, -14 - armUp);
      ctx.moveTo(13, -10);
      ctx.lineTo(24, -14 - armUp);
      ctx.moveTo(-12, 2);
      ctx.lineTo(-18, 10);
      ctx.lineTo(-10, 16);
      ctx.moveTo(12, 2);
      ctx.lineTo(18, 10);
      ctx.lineTo(10, 16);
      ctx.stroke();
      break;
    }

    case 'trex': {
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-30, -10 - s.kickEnv * 6);
      ctx.lineTo(-12, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-2, -10, 15, 16, -0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = LCD_BG;
      ctx.beginPath();
      ctx.roundRect(-8, -46, 28, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, -29);
      ctx.lineTo(19, -29 + mouthOpen * 6);
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(2, -40, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(11, -16);
      ctx.lineTo(18, -14 - armUp * 0.45);
      ctx.moveTo(11, -11);
      ctx.lineTo(18, -9 - armUp * 0.35);
      ctx.stroke();
      const stomp = Math.sin(s.step * Math.PI * 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(-7, 4);
      ctx.lineTo(-9 - stomp, 16);
      ctx.moveTo(6, 4);
      ctx.lineTo(8 + stomp, 16);
      ctx.stroke();
      break;
    }

    case 'octopus': {
      ctx.beginPath();
      ctx.arc(0, -28, 16, Math.PI, 0);
      ctx.lineTo(16, -14);
      ctx.lineTo(-16, -14);
      ctx.closePath();
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(-6, -26, 3.2, 0, Math.PI * 2);
      ctx.arc(6, -26, 3.2, 0, Math.PI * 2);
      ctx.fill();
      for (let t = 0; t < 6; t++) {
        const tx = -14 + t * 5.6;
        const wave = Math.sin(s.timeSec * 8 + t * 1.2) * (5 + s.kickEnv * 6);
        ctx.beginPath();
        ctx.moveTo(tx, -14);
        ctx.quadraticCurveTo(tx + wave, 0, tx - wave * 0.6, 15);
        ctx.stroke();
      }
      break;
    }

    case 'granny': {
      ctx.beginPath();
      ctx.arc(-2, -49, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -35, 11, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.fillRect(-10, -39, 9, 6);
      ctx.fillRect(1, -39, 9, 6);
      ctx.beginPath();
      ctx.moveTo(-9, -24);
      ctx.lineTo(9, -24);
      ctx.lineTo(16, 6);
      ctx.lineTo(-16, 6);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(9, -20);
      ctx.lineTo(22, -26 - armUp);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, -26 - armUp);
      ctx.lineTo(29, -46 - armUp);
      ctx.arc(25, -46 - armUp, 4, 0, Math.PI, true);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-9, -20);
      ctx.lineTo(-22, -12 - armUp * 0.6);
      ctx.stroke();
      const step = Math.sin(s.step * Math.PI * 0.5) * 5;
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.lineTo(-8 - step, 16);
      ctx.moveTo(6, 6);
      ctx.lineTo(8 + step, 16);
      ctx.stroke();
      break;
    }

    case 'banana': {
      ctx.beginPath();
      ctx.moveTo(-4, -46);
      ctx.quadraticCurveTo(18, -22, 6, 8);
      ctx.quadraticCurveTo(-8, 12, -12, 2);
      ctx.quadraticCurveTo(2, -18, -10, -40);
      ctx.closePath();
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.fillRect(-5, -28, 7, 4.5);
      ctx.fillRect(4, -28, 7, 4.5);
      ctx.beginPath();
      ctx.arc(3, -18, 5, 0.1, Math.PI - 0.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, -16);
      ctx.lineTo(-21, -18 - armUp);
      ctx.moveTo(10, -14);
      ctx.lineTo(23, -18 - armUp);
      ctx.moveTo(-4, 7);
      ctx.lineTo(-7, 16);
      ctx.moveTo(5, 7);
      ctx.lineTo(8, 16);
      ctx.stroke();
      break;
    }

    case 'duck': {
      ctx.beginPath();
      ctx.ellipse(-2, -45, 11, 4, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -34, 11, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(4, -36, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(14, -32, 7, 3 + mouthOpen * 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-2, -11, 15, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.lineTo(-25, -18 - armUp);
      ctx.moveTo(10, -14);
      ctx.lineTo(22, -16 - armUp);
      ctx.stroke();
      const waddle = Math.sin(s.step * Math.PI * 0.5) * 5;
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(-8 - waddle, 16);
      ctx.lineTo(-2 - waddle, 16);
      ctx.moveTo(5, 2);
      ctx.lineTo(7 + waddle, 16);
      ctx.lineTo(13 + waddle, 16);
      ctx.stroke();
      break;
    }

    case 'ninja': {
      ctx.beginPath();
      ctx.arc(0, -36, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = LCD_BG;
      ctx.fillRect(-8, -39, 16, 5);
      ctx.fillStyle = LCD_INK;
      ctx.fillRect(-5, -38, 3, 3);
      ctx.fillRect(2, -38, 3, 3);
      const tailWave = Math.sin(s.timeSec * 12) * 5;
      ctx.beginPath();
      ctx.moveTo(-11, -37);
      ctx.lineTo(-25, -40 + tailWave);
      ctx.moveTo(-11, -35);
      ctx.lineTo(-23, -31 - tailWave);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.lineTo(0, 1);
      ctx.moveTo(0, -20);
      ctx.lineTo(-18, -12 - armUp);
      ctx.moveTo(0, -20);
      ctx.lineTo(19, -22 - armUp * 0.6);
      const kick = s.kickEnv * 10;
      ctx.moveTo(0, 1);
      ctx.lineTo(-12, 16);
      ctx.moveTo(0, 1);
      ctx.lineTo(12 + kick, 14 - kick);
      ctx.stroke();
      break;
    }

    case 'chef':
    default: {
      ctx.beginPath();
      ctx.arc(-6, -50, 6, 0, Math.PI * 2);
      ctx.arc(0, -53, 7, 0, Math.PI * 2);
      ctx.arc(6, -50, 6, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-9, -46, 18, 6);
      ctx.beginPath();
      ctx.arc(0, -34, 10.5, 0, Math.PI * 2);
      ctx.fillStyle = LCD_BG;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LCD_INK;
      ctx.beginPath();
      ctx.arc(-4, -36, 2, 0, Math.PI * 2);
      ctx.arc(4, -36, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -31);
      ctx.quadraticCurveTo(-7, -33, -12, -29);
      ctx.moveTo(0, -31);
      ctx.quadraticCurveTo(7, -33, 12, -29);
      ctx.stroke();
      ctx.strokeRect(-11, -23, 22, 25);
      ctx.beginPath();
      ctx.moveTo(-11, -18);
      ctx.lineTo(-21, -10 - armUp * 0.6);
      ctx.moveTo(11, -18);
      ctx.lineTo(22, -26 - armUp);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(23, -32 - armUp, 11 + s.kickEnv * 3, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      const step = Math.sin(s.step * Math.PI * 0.5) * 5;
      ctx.beginPath();
      ctx.moveTo(-5, 2);
      ctx.lineTo(-7 - step, 16);
      ctx.moveTo(5, 2);
      ctx.lineTo(7 + step, 16);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export function drawStoryFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: PocketDrawState,
  blueprint: SongStoryBlueprint,
  heroIndex: number,
  projectiles: StoryProjectile[],
  storyProgress: number
) {
  const chapter = blueprint.chapters[s.section] ?? blueprint.chapters.A;
  const groundY = h - 30;
  const scrollX = s.timeSec * (24 + chapter.analysis.energy * 38);

  // 1. Sky
  ctx.save();
  strokeInk(ctx, 1.8);
  if (chapter.isNight) {
    const mx = w - 42;
    const my = 38;
    ctx.beginPath();
    ctx.arc(mx, my, 10 + s.chordEnv * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LCD_BG;
    ctx.beginPath();
    ctx.arc(mx + 4, my - 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LCD_INK;
    for (let i = 0; i < 9; i++) {
      const sx = 18 + detRand(blueprint.songSeed, i * 11) * (w - 36);
      const sy = 22 + detRand(blueprint.songSeed, i * 11 + 3) * 44;
      const pulse = ((i + s.step) % 4 === 0 ? 1.5 : 0) + s.melodyEnv * 2;
      drawStarGlyph(ctx, sx, sy, 2.5 + pulse);
    }
  } else {
    const sunX = w - 44;
    const sunY = 38;
    const sunR = 10 + s.chordEnv * 3;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.stroke();
    for (let r = 0; r < 8; r++) {
      const a = (r * Math.PI) / 4 + s.timeSec * 0.7;
      ctx.beginPath();
      ctx.moveTo(sunX + Math.cos(a) * (sunR + 3), sunY + Math.sin(a) * (sunR + 3));
      ctx.lineTo(sunX + Math.cos(a) * (sunR + 7), sunY + Math.sin(a) * (sunR + 7));
      ctx.stroke();
    }
    for (let c = 0; c < 3; c++) {
      const cx = ((detRand(blueprint.songSeed, c + 40) * w - scrollX * 0.25) % (w + 60) + (w + 60)) % (w + 60) - 30;
      const cy = 28 + c * 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 7, Math.PI, 0);
      ctx.arc(cx + 8, cy - 2, 9, Math.PI, 0);
      ctx.arc(cx + 17, cy, 6, Math.PI, 0);
      ctx.lineTo(cx - 7, cy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 2. Backdrop scenery
  ctx.save();
  strokeInk(ctx, 1.6);
  if (chapter.backdrop === 'hills') {
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let x = 0; x <= w; x += 12) {
      const hill =
        Math.sin((x + scrollX * 0.5) * 0.025) * (12 + s.chordEnv * 6) +
        Math.cos((x + scrollX * 0.3) * 0.015) * 8;
      ctx.lineTo(x, groundY - 14 - Math.abs(hill));
    }
    ctx.lineTo(w, groundY);
    ctx.stroke();
  } else if (chapter.backdrop === 'city') {
    const bWidth = 28;
    const offset = Math.floor(scrollX * 0.45) % bWidth;
    for (let i = -1; i < Math.ceil(w / bWidth) + 2; i++) {
      const idx = Math.floor((scrollX * 0.45) / bWidth) + i;
      const bh = 22 + Math.floor(detRand(blueprint.songSeed, Math.abs(idx) % 24) * 38) + s.chordEnv * 8;
      const bx = i * bWidth - offset;
      ctx.strokeRect(bx, groundY - bh, bWidth - 4, bh);
      for (let wy = groundY - bh + 6; wy < groundY - 8; wy += 9) {
        if ((idx + wy) % 2 === 0) {
          ctx.fillRect(bx + 5, wy, 4, 4);
          ctx.fillRect(bx + 14, wy, 4, 4);
        }
      }
    }
  } else if (chapter.backdrop === 'stage') {
    const spPulse = s.kickEnv * 4;
    ctx.strokeRect(10, groundY - 62, 26, 62);
    ctx.beginPath();
    ctx.arc(23, groundY - 45, 7 + spPulse * 0.6, 0, Math.PI * 2);
    ctx.arc(23, groundY - 20, 9 + spPulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeRect(w - 36, groundY - 62, 26, 62);
    ctx.beginPath();
    ctx.arc(w - 23, groundY - 45, 7 + spPulse * 0.6, 0, Math.PI * 2);
    ctx.arc(w - 23, groundY - 20, 9 + spPulse, 0, Math.PI * 2);
    ctx.stroke();
  } else if (chapter.backdrop === 'space') {
    const px = 56;
    const py = 54;
    ctx.beginPath();
    ctx.arc(px, py, 12 + s.chordEnv * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(px, py, 24, 5, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Techno Lasers & Disco Ball
  if (chapter.hasDiscoBall || chapter.analysis.hasTechno || s.technoEnv > 0.2) {
    ctx.save();
    strokeInk(ctx, 1.6);
    const dx = w * 0.5;
    const dy = 26 + s.kickEnv * 3;
    ctx.beginPath();
    ctx.moveTo(dx, 0);
    ctx.lineTo(dx, dy - 11);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dx, dy, 11, 0, Math.PI * 2);
    ctx.fillStyle = LCD_BG;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dx - 11, dy);
    ctx.lineTo(dx + 11, dy);
    ctx.moveTo(dx, dy - 11);
    ctx.lineTo(dx, dy + 11);
    ctx.stroke();

    ctx.strokeStyle = LCD_MID;
    ctx.lineWidth = 1.6;
    for (let l = 0; l < 4; l++) {
      const angle =
        Math.PI * 0.25 +
        l * 0.42 +
        Math.sin(s.timeSec * 3.5 + l * 1.3) * 0.28;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx + Math.cos(angle) * 200, dy + Math.sin(angle) * 160);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Stylophone / Synth retro lightning bolt
  if (s.styloEnv > 0.25) {
    ctx.save();
    strokeInk(ctx, 2.2);
    const lx = w * 0.22 + s.pitchNorm * (w * 0.55);
    ctx.beginPath();
    ctx.moveTo(lx, 18);
    ctx.lineTo(lx - 8, 42);
    ctx.lineTo(lx + 4, 44);
    ctx.lineTo(lx - 5, 70);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Special Chapter Twists
  if (chapter.hasUfo) {
    ctx.save();
    strokeInk(ctx, 2);
    const ufoX = w * 0.72 + Math.sin(s.timeSec * 2.2) * 24;
    const ufoY = 44 + Math.cos(s.timeSec * 3.4) * 5;
    ctx.strokeStyle = LCD_MID;
    ctx.beginPath();
    ctx.moveTo(ufoX - 10, ufoY + 8);
    ctx.lineTo(ufoX - 28, groundY);
    ctx.lineTo(ufoX + 28, groundY);
    ctx.lineTo(ufoX + 10, ufoY + 8);
    ctx.stroke();
    ctx.strokeStyle = LCD_INK;
    ctx.fillStyle = LCD_BG;
    ctx.beginPath();
    ctx.ellipse(ufoX, ufoY, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ufoX, ufoY - 4, 10, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    const cowY = groundY - 22 - s.kickEnv * 26 - Math.sin(s.timeSec * 4) * 8;
    ctx.translate(ufoX, cowY);
    ctx.rotate(Math.sin(s.timeSec * 5) * 0.22);
    ctx.fillStyle = LCD_BG;
    ctx.fillRect(-10, -6, 18, 11);
    ctx.strokeRect(-10, -6, 18, 11);
    ctx.fillStyle = LCD_INK;
    ctx.fillRect(-6, -3, 5, 4);
    ctx.fillRect(2, -1, 4, 4);
    ctx.strokeRect(8, -8, 6, 7);
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.lineTo(-8, 11);
    ctx.moveTo(5, 5);
    ctx.lineTo(6, 11);
    ctx.stroke();
    ctx.restore();
  }

  if (chapter.hasBoss) {
    ctx.save();
    strokeInk(ctx, 2.4);
    const bx = w * 0.76 - s.kickEnv * 6;
    const by = groundY - 34 - s.kickEnv * 7;
    ctx.fillStyle = LCD_BG;
    ctx.fillRect(bx - 30, by - 22, 60, 36);
    ctx.strokeRect(bx - 30, by - 22, 60, 36);
    ctx.strokeRect(bx - 16, by - 31, 32, 9);
    ctx.beginPath();
    ctx.arc(bx - 15, by - 4, 9 + s.kickEnv * 2.5, 0, Math.PI * 2);
    ctx.arc(bx + 15, by - 4, 9 + s.kickEnv * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - 24, by - 17);
    ctx.lineTo(bx - 7, by - 12);
    ctx.moveTo(bx + 24, by - 17);
    ctx.lineTo(bx + 7, by - 12);
    ctx.stroke();
    const bStep = Math.sin(s.step * Math.PI * 0.5) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 14, by + 14);
    ctx.lineTo(bx - 16 - bStep, groundY);
    ctx.moveTo(bx + 14, by + 14);
    ctx.lineTo(bx + 16 + bStep, groundY);
    ctx.stroke();
    ctx.restore();
  }

  if (chapter.hasFireworks) {
    ctx.save();
    strokeInk(ctx, 1.8);
    const burstCount = 3;
    for (let f = 0; f < burstCount; f++) {
      const fx = 58 + f * ((w - 116) / (burstCount - 1));
      const fy = 36 + (f % 2) * 18;
      const radius = 8 + ((s.step * 4 + f * 7) % 16) + s.kickEnv * 10 + s.snareEnv * 8;
      for (let ray = 0; ray < 8; ray++) {
        const a = (ray * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(fx + Math.cos(a) * (radius * 0.45), fy + Math.sin(a) * (radius * 0.45));
        ctx.lineTo(fx + Math.cos(a) * radius, fy + Math.sin(a) * radius);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  if (chapter.hasPizzaRain) {
    for (let p = 0; p < 5; p++) {
      const px = 28 + detRand(blueprint.songSeed, p + 90) * (w - 56);
      const py = ((s.timeSec * (40 + p * 8) + p * 37) % (groundY - 12)) + 16;
      drawPizzaSlice(ctx, px, py, s.timeSec * 3 + p, 0.85);
    }
  }

  // 6. Ground line
  ctx.save();
  strokeInk(ctx, 2.2);
  ctx.beginPath();
  ctx.moveTo(8, groundY);
  ctx.lineTo(w - 8, groundY);
  ctx.stroke();
  const dashOffset = Math.floor(scrollX) % 24;
  ctx.lineWidth = 1.5;
  for (let dx = 12 - dashOffset; dx < w - 12; dx += 24) {
    ctx.beginPath();
    ctx.moveTo(dx, groundY + 5);
    ctx.lineTo(dx + 9, groundY + 5);
    ctx.stroke();
  }
  ctx.restore();

  // 7. Hero & vehicle
  const heroX = chapter.hasBoss
    ? w * 0.3
    : chapter.hasSidekick
      ? w * 0.37
      : w * (0.34 + storyProgress * 0.32);
  let heroY = groundY - 16;

  if (chapter.hasVehicle === 'skateboard') {
    ctx.save();
    strokeInk(ctx, 2.2);
    const sy = groundY - 6 - s.kickEnv * 8;
    heroY = sy - 15;
    ctx.beginPath();
    ctx.moveTo(heroX - 24, sy - 3);
    ctx.lineTo(heroX - 18, sy);
    ctx.lineTo(heroX + 18, sy);
    ctx.lineTo(heroX + 24, sy - 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(heroX - 12, sy + 4, 3.5, 0, Math.PI * 2);
    ctx.arc(heroX + 12, sy + 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (chapter.hasVehicle === 'rocket') {
    ctx.save();
    strokeInk(ctx, 2.2);
    const ry = groundY - 46 - Math.sin(s.timeSec * 4) * 8 - s.kickEnv * 7;
    heroY = ry - 6;
    ctx.fillStyle = LCD_BG;
    ctx.beginPath();
    ctx.ellipse(heroX, ry + 14, 28, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(heroX - 28, ry + 10);
    ctx.lineTo(heroX - 42 - s.kickEnv * 14, ry + 14);
    ctx.lineTo(heroX - 28, ry + 18);
    ctx.stroke();
    ctx.restore();
  } else if (chapter.hasVehicle === 'cloud') {
    ctx.save();
    strokeInk(ctx, 2);
    const cy = groundY - 38 - Math.sin(s.timeSec * 2.5) * 7;
    heroY = cy - 12;
    ctx.fillStyle = LCD_BG;
    ctx.beginPath();
    ctx.arc(heroX - 14, cy + 4, 10, 0, Math.PI * 2);
    ctx.arc(heroX, cy, 13, 0, Math.PI * 2);
    ctx.arc(heroX + 14, cy + 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawHeroCharacter(ctx, heroIndex, heroX, heroY, 0.96, s, false);

  if (chapter.hasSidekick) {
    const sideX = chapter.hasBoss ? w * 0.16 : w * 0.64;
    const sideY = chapter.hasVehicle === 'rocket' ? heroY + 4 : groundY - 14;
    drawHeroCharacter(
      ctx,
      blueprint.sidekickHeroIndex,
      sideX,
      sideY,
      0.78,
      {
        ...s,
        kickEnv: s.snareEnv * 0.8 + s.kickEnv * 0.5,
      },
      !chapter.hasBoss
    );
  }

  // 8. Speech bubble
  if (s.sampleEnv > 0.15 && s.sampleLabel) {
    drawSpeechBubble(ctx, heroX, heroY - 56, `${s.sampleLabel}!`);
  } else if (s.kickEnv > 0.72 && chapter.hasBoss) {
    drawSpeechBubble(ctx, heroX, heroY - 56, 'GROOVE!');
  } else if (s.melodyEnv > 0.78 && s.noteLabel && s.step % 4 === 0) {
    drawSpeechBubble(ctx, heroX, heroY - 56, `♪ ${s.noteLabel}`);
  }

  // 9. Melody projectiles
  for (const p of projectiles) {
    const age = s.timeSec - p.bornAt;
    const px = p.x + p.vx * age;
    const py = p.y + Math.sin(age * 6 + p.id) * 4 + p.vy * age;
    if (px < -15 || px > w + 15 || py < 12 || py > groundY) continue;

    if (p.kind === 'bird') {
      drawBirdGlyph(ctx, px, py, age * 14);
    } else if (p.kind === 'star') {
      drawStarGlyph(ctx, px, py, 4.5);
    } else if (p.kind === 'pizza') {
      drawPizzaSlice(ctx, px, py, age * 4, 0.75);
    } else if (p.kind === 'laser') {
      ctx.save();
      strokeInk(ctx, 2.4);
      ctx.beginPath();
      ctx.moveTo(px - 8, py);
      ctx.lineTo(px + 8, py);
      ctx.stroke();
      ctx.restore();
    } else {
      drawNoteGlyph(ctx, px, py, 0.95);
    }
  }

  // 10. Retro Story Subtitle Strip
  ctx.save();
  ctx.fillStyle = LCD_INK;
  ctx.fillRect(6, h - 22, w - 12, 17);
  ctx.fillStyle = LCD_BG;
  ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const caption = `${chapter.title} · ${chapter.subtitle}`;
  const maxW = w - 24;
  const textW = ctx.measureText(caption).width;
  ctx.save();
  ctx.beginPath();
  ctx.rect(11, h - 22, maxW, 17);
  ctx.clip();
  if (textW > maxW) {
    const loopDist = textW + 44;
    const offset = (s.timeSec * 36) % loopDist;
    ctx.fillText(caption, 12 - offset, h - 13.5);
    ctx.fillText(caption, 12 - offset + loopDist, h - 13.5);
  } else {
    ctx.fillText(caption, 12, h - 13.5);
  }
  ctx.restore();
  ctx.restore();
}
