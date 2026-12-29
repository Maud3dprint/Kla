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

export interface ClipDrawState {
  timeSec: number;
  songProgress: number; // continuous 0..1 across the 4 narrative acts (0-20%, 20-55%, 55-85%, 85-100%)
  actIndex: number; // 0..3
  step: number; // 0..15
  beat: number; // 0..3
  bpm: number;
  section: SectionId;
  // Heavily smoothed Web Audio spectral bands (zero jitter, zero harsh flashes)
  bassSmooth: number; // 0..1 -> slow relief breathing, volumetric halo, gentle camera breath
  midSmooth: number; // 0..1 -> mist drift, luminous Bezier ribbons, water ripples, harmony bridges
  highSmooth: number; // 0..1 -> star twinkle, light dust, delicate glass droplets
  energySmooth: number; // 0..1 -> overall sensory warmth & presence
  chordPresence: number; // 0..1 -> slow harmonic fullness
  melodyPresence: number; // 0..1 -> slow melodic lift
  pitchNorm: number; // 0..1
  waveform: Float32Array | null;
  isPlaying: boolean;
  cinemascope: boolean;
}

export interface ClipActDef {
  index: number;
  actNumber: number;
  startPct: number;
  endPct: number;
  label: string;
}

export interface StoryHeroDef {
  id: 'marble' | 'sky' | 'sketchbook' | 'archipelago' | 'nighttrain';
  name: string;
  shortName: string;
  storyTitle: string;
  accentHex: string;
}

export interface SongStoryBlueprint {
  songSeed: number;
  defaultHeroIndex: number;
  isMinorMood: boolean;
  activeSections: SectionId[];
}

export const CLIP_ACTS: ClipActDef[] = [
  { index: 0, actNumber: 1, startPct: 0.0, endPct: 0.2, label: 'Acte I' },
  { index: 1, actNumber: 2, startPct: 0.2, endPct: 0.55, label: 'Acte II' },
  { index: 2, actNumber: 3, startPct: 0.55, endPct: 0.85, label: 'Acte III' },
  { index: 3, actNumber: 4, startPct: 0.85, endPct: 1.0, label: 'Acte IV' },
];

export const STORY_HEROES: StoryHeroDef[] = [
  {
    id: 'marble',
    name: 'Bille Musicale',
    shortName: 'Bille',
    storyTitle: 'Bille Musicale',
    accentHex: '#34D399',
  },
  {
    id: 'sky',
    name: 'Couches du Ciel',
    shortName: 'Ciel',
    storyTitle: 'Voyage dans le Ciel',
    accentHex: '#38BDF8',
  },
  {
    id: 'sketchbook',
    name: 'Carnet d’Encre',
    shortName: 'Carnet',
    storyTitle: 'Le Carnet Lumineux',
    accentHex: '#FBBF24',
  },
  {
    id: 'archipelago',
    name: 'Archipel Flottant',
    shortName: 'Archipel',
    storyTitle: 'L’Archipel Flottant',
    accentHex: '#34D399',
  },
  {
    id: 'nighttrain',
    name: 'Train de Nuit',
    shortName: 'Train',
    storyTitle: 'Le Train de Nuit',
    accentHex: '#FB923C',
  },
];

export function preloadClipImages(): void {
  // Pure procedural 60 FPS Canvas engine — instant zero-latency start
}

// ============================================================================
// MATH, COLOR INTERPOLATION & DETERMINISTIC NOISE
// ============================================================================
type RGB = [number, number, number];

function hashStr(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function detRand(seed: number, salt = 0): number {
  let x = (seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 2246822507) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 3266489909) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbStr(c: RGB, alpha = 1): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${clamp01(alpha).toFixed(3)})`;
}

function sampleActColor(p: number, c1: RGB, c2: RGB, c3: RGB, c4: RGB): RGB {
  const t = ((p % 1) + 1) % 1;
  if (t < 0.35) {
    return lerpRgb(c1, c2, smoothstep(0.08, 0.35, t));
  }
  if (t < 0.7) {
    return lerpRgb(c2, c3, smoothstep(0.35, 0.66, t));
  }
  if (t < 0.92) {
    return lerpRgb(c3, c4, smoothstep(0.7, 0.92, t));
  }
  return lerpRgb(c4, c1, smoothstep(0.92, 1.0, t));
}

export function getActIndexFromProgress(progress: number): number {
  const p = ((progress % 1) + 1) % 1;
  if (p < 0.2) return 0;
  if (p < 0.55) return 1;
  if (p < 0.85) return 2;
  return 3;
}

export function buildSongStory(
  events: LooperNoteEvent[],
  bpm: number,
  scaleId: string,
  songName: string,
  chainSections: boolean,
  currentSection: SectionId
): SongStoryBlueprint {
  const usedIds = Array.from(new Set(events.map((e) => e.section ?? 'A')));
  const nonEmpty = usedIds.length > 0 ? usedIds : ['A'];
  const activeSections: SectionId[] = chainSections ? nonEmpty : [currentSection];

  const isMinorMood =
    scaleId.includes('minor') || scaleId.includes('dorian') || scaleId.includes('blues');

  const songSeed = hashStr(`${songName.toLowerCase()}|${scaleId}|${bpm}|${events.length}`);
  // Default to the 3D Musical Marble Run (index 0); users can switch worlds anytime
  const defaultHeroIndex = 0;

  return {
    songSeed,
    defaultHeroIndex,
    isMinorMood,
    activeSections,
  };
}

// ============================================================================
// SHARED SENSORY ATMOSPHERE LAYERS (VOLUMETRIC RAYS, SHOOTING STARS, BOKEH, BIRDS)
// ============================================================================
function drawSoftStarField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  visibility: number,
  highSmooth: number,
  timeSec: number,
  seed: number,
  count: number,
  maxYFrac = 0.68,
  tint: RGB = [245, 248, 255]
): void {
  if (visibility <= 0.01) return;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const sx = detRand(seed, i * 5 + 1) * w;
    const sy = detRand(seed, i * 5 + 2) * h * maxYFrac;
    const baseR = 0.7 + detRand(seed, i * 5 + 3) * 1.65;
    const phase = detRand(seed, i * 5 + 4) * Math.PI * 2;
    const speed = 0.7 + detRand(seed, i * 5 + 5) * 1.3;
    const twinkle = 0.4 + 0.6 * Math.sin(timeSec * speed + phase);
    const shimmer = 1 + highSmooth * 0.65 * twinkle;
    const a = visibility * (0.28 + 0.72 * twinkle) * (0.68 + highSmooth * 0.35);

    ctx.fillStyle = rgbStr(tint, a);
    ctx.beginPath();
    ctx.arc(sx, sy, baseR * shimmer, 0, Math.PI * 2);
    ctx.fill();

    if (baseR > 1.75 && twinkle > 0.68) {
      const arm = (4.5 + highSmooth * 6.5) * twinkle;
      ctx.strokeStyle = rgbStr(tint, a * 0.62);
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(sx - arm, sy);
      ctx.lineTo(sx + arm, sy);
      ctx.moveTo(sx, sy - arm);
      ctx.lineTo(sx, sy + arm);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawShootingStars(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  visibility: number,
  highSmooth: number,
  timeSec: number,
  seed: number,
  tint: RGB = [232, 246, 255]
): void {
  if (visibility <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const period = 7.5 + i * 3.7;
    const phase = ((timeSec + i * 2.9) % period) / period;
    // Active for ~14% of period so shooting stars feel rare and magical
    if (phase > 0.16) continue;
    const u = phase / 0.16;
    const ease = 1 - Math.pow(1 - u, 2);
    const startX = w * (0.22 + detRand(seed, i * 11 + Math.floor(timeSec / period)) * 0.68);
    const startY = h * (0.06 + detRand(seed, i * 13 + 7) * 0.24);
    const dx = -240 - i * 45;
    const dy = 110 + i * 20;
    const headX = startX + dx * ease;
    const headY = startY + dy * ease;
    const tailFrac = Math.max(0, ease - 0.28);
    const tailX = startX + dx * tailFrac;
    const tailY = startY + dy * tailFrac;
    const fade = Math.sin(u * Math.PI) * visibility * (0.65 + highSmooth * 0.35);

    const g = ctx.createLinearGradient(headX, headY, tailX, tailY);
    g.addColorStop(0, rgbStr([255, 255, 255], fade));
    g.addColorStop(0.35, rgbStr(tint, fade * 0.65));
    g.addColorStop(1, rgbStr(tint, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(headX, headY);
    ctx.lineTo(tailX, tailY);
    ctx.stroke();

    const headGlow = ctx.createRadialGradient(headX, headY, 0.5, headX, headY, 9);
    headGlow.addColorStop(0, rgbStr([255, 255, 255], fade));
    headGlow.addColorStop(1, rgbStr(tint, 0));
    ctx.fillStyle = headGlow;
    ctx.beginPath();
    ctx.arc(headX, headY, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVolumetricGodRays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  originX: number,
  originY: number,
  visibility: number,
  color: RGB,
  timeSec: number,
  bassSmooth: number,
  rayCount = 6
): void {
  if (visibility <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < rayCount; i++) {
    const spread = lerp(-1.15, 1.15, i / Math.max(1, rayCount - 1));
    const angle = Math.PI * 0.5 + spread + Math.sin(timeSec * 0.22 + i * 1.4) * 0.08;
    const rayLen = Math.max(w, h) * 1.15;
    const halfWidth = 0.065 + (i % 3) * 0.025;
    const pulse = 0.55 + 0.45 * Math.sin(timeSec * 0.45 + i * 1.9);
    const a = visibility * pulse * (0.095 + bassSmooth * 0.08);

    const endX = originX + Math.cos(angle) * rayLen;
    const endY = originY + Math.sin(angle) * rayLen;
    const g = ctx.createLinearGradient(originX, originY, endX, endY);
    g.addColorStop(0, rgbStr(color, a));
    g.addColorStop(0.55, rgbStr(color, a * 0.35));
    g.addColorStop(1, rgbStr(color, 0));

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + Math.cos(angle - halfWidth) * rayLen, originY + Math.sin(angle - halfWidth) * rayLen);
    ctx.lineTo(originX + Math.cos(angle + halfWidth) * rayLen, originY + Math.sin(angle + halfWidth) * rayLen);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSoaringBirds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  visibility: number,
  timeSec: number,
  color: RGB,
  yCenterFrac = 0.44,
  count = 8
): void {
  if (visibility <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  const flockCycle = ((timeSec * 36) % (w + 460)) - 230;
  for (let i = 0; i < count; i++) {
    // Graceful V-formation spread
    const wingSide = i % 2 === 0 ? 1 : -1;
    const rank = Math.ceil(i / 2);
    const bx = flockCycle - rank * 34 + Math.sin(timeSec * 0.9 + i) * 8;
    const by =
      h * yCenterFrac +
      wingSide * rank * 13 +
      Math.sin(timeSec * 0.65 + rank * 0.7) * 14 -
      (bx / w) * 32;
    const scale = Math.max(0.52, 1.05 - rank * 0.11);
    const flap = Math.sin(timeSec * (4.6 + (i % 3) * 0.35) + i * 1.15) * 6.5 * scale;

    ctx.strokeStyle = rgbStr(color, visibility * (0.52 + scale * 0.32));
    ctx.lineWidth = 1.9 * scale;
    ctx.beginPath();
    ctx.moveTo(bx - 13 * scale, by - flap);
    ctx.quadraticCurveTo(bx - 5 * scale, by - 4.5 * scale, bx, by);
    ctx.quadraticCurveTo(bx + 5 * scale, by - 4.5 * scale, bx + 13 * scale, by - flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawForegroundBokeh(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  visibility: number,
  color: RGB,
  highSmooth: number,
  midSmooth: number,
  timeSec: number,
  seed: number,
  count = 14
): void {
  if (visibility <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const speedX = 14 + (i % 4) * 7;
    const speedY = 9 + (i % 3) * 5;
    const bx =
      ((detRand(seed, i * 3 + 901) * (w + 180) + timeSec * speedX + Math.sin(timeSec * 0.4 + i) * 30) %
        (w + 180) +
        (w + 180)) %
        (w + 180) -
      90;
    const by =
      ((detRand(seed, i * 3 + 902) * (h + 140) - timeSec * speedY) % (h + 140) + (h + 140)) %
        (h + 140) -
      70;
    const radius = 16 + detRand(seed, i * 3 + 903) * 38 + midSmooth * 10;
    const shimmer = 0.55 + 0.45 * Math.sin(timeSec * 0.9 + i * 2.1);
    const a = visibility * shimmer * (0.065 + highSmooth * 0.075);

    const g = ctx.createRadialGradient(bx, by, radius * 0.15, bx, by, radius);
    g.addColorStop(0, rgbStr(color, a * 0.45));
    g.addColorStop(0.7, rgbStr(color, a));
    g.addColorStop(1, rgbStr(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGentleDust(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  visibility: number,
  highSmooth: number,
  midSmooth: number,
  timeSec: number,
  seed: number,
  color: RGB,
  count = 44
): void {
  if (visibility <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const depth = 0.5 + detRand(seed, i * 5 + 305) * 1.1;
    const baseX = detRand(seed, i * 5 + 301) * w;
    const baseY = detRand(seed, i * 5 + 302) * h;
    const driftSpeed = (7 + detRand(seed, i * 5 + 303) * 14) * depth;
    const sway = Math.sin(timeSec * (0.4 + (i % 5) * 0.1) + i * 1.7) * (20 + midSmooth * 28) * depth;
    const px = ((baseX + sway + timeSec * (driftSpeed * 0.42)) % w + w) % w;
    const py = ((baseY - timeSec * driftSpeed) % h + h) % h;
    const r = (1.1 + detRand(seed, i * 5 + 304) * 2.4 + highSmooth * 1.3) * depth;
    const pulse = 0.35 + 0.65 * Math.sin(timeSec * 1.6 + i * 2.3);
    const a = visibility * pulse * (0.34 + highSmooth * 0.42);

    const g = ctx.createRadialGradient(px, py, 0, px, py, r * 4.5);
    g.addColorStop(0, rgbStr([255, 253, 240], a));
    g.addColorStop(0.4, rgbStr(color, a * 0.65));
    g.addColorStop(1, rgbStr(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSculptedCloudBank(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  scrollX: number,
  puffScale: number,
  topColor: RGB,
  bottomColor: RGB,
  rimColor: RGB,
  alpha: number,
  seed: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);

  // Soft sculpted overlapping cloud lobes with sunlit top rim and deep atmospheric base
  const spacing = 135 * puffScale;
  const count = Math.ceil((w + spacing * 3) / spacing);
  const offset = ((scrollX % spacing) + spacing) % spacing;

  // Base continuous atmospheric body below the lobes
  const bodyGrad = ctx.createLinearGradient(0, baseY - 60 * puffScale, 0, h + 60);
  bodyGrad.addColorStop(0, rgbStr(topColor, 0.88));
  bodyGrad.addColorStop(0.38, rgbStr(bottomColor, 0.94));
  bodyGrad.addColorStop(1, rgbStr(bottomColor, 0.98));

  ctx.beginPath();
  ctx.moveTo(-spacing, h + 80);
  for (let i = -1; i <= count + 1; i++) {
    const cx = i * spacing - offset;
    const hVar = Math.sin((i + Math.floor(scrollX / spacing)) * 1.7 + seed) * 28 * puffScale;
    const rx = (88 + Math.cos(i * 2.3 + seed) * 22) * puffScale;
    const ry = (54 + Math.sin(i * 1.9 + seed) * 16) * puffScale;
    ctx.ellipse(cx, baseY + hVar, rx, ry, 0, Math.PI, 0, false);
  }
  ctx.lineTo(w + spacing * 2, h + 80);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Warm rim-light highlight along the upper cloud crests
  ctx.globalCompositeOperation = 'screen';
  for (let i = -1; i <= count + 1; i++) {
    const cx = i * spacing - offset;
    const hVar = Math.sin((i + Math.floor(scrollX / spacing)) * 1.7 + seed) * 28 * puffScale;
    const r = 74 * puffScale;
    const rg = ctx.createRadialGradient(cx, baseY + hVar - r * 0.42, 4, cx, baseY + hVar - r * 0.15, r);
    rg.addColorStop(0, rgbStr(rimColor, 0.42));
    rg.addColorStop(0.6, rgbStr(rimColor, 0.1));
    rg.addColorStop(1, rgbStr(rimColor, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, baseY + hVar - r * 0.15, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPartialPolyPath(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fraction: number
): [number, number] | null {
  const f = clamp01(fraction);
  if (pts.length < 2 || f <= 0.001) return null;

  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segLens.push(d);
    totalLen += d;
  }
  if (totalLen <= 0.001) return pts[0];

  const targetLen = totalLen * f;
  let acc = 0;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  let tip: [number, number] = pts[0];

  for (let i = 1; i < pts.length; i++) {
    const seg = segLens[i - 1];
    if (acc + seg <= targetLen) {
      ctx.lineTo(pts[i][0], pts[i][1]);
      tip = pts[i];
      acc += seg;
    } else {
      const rem = (targetLen - acc) / Math.max(1e-5, seg);
      const tx = lerp(pts[i - 1][0], pts[i][0], rem);
      const ty = lerp(pts[i - 1][1], pts[i][1], rem);
      ctx.lineTo(tx, ty);
      tip = [tx, ty];
      break;
    }
  }
  ctx.stroke();
  return tip;
}

// ============================================================================
// WORLD 1: LE VOYAGE À TRAVERS LES COUCHES DU CIEL
// Vol immersif : aube brumeuse & rayons dorés -> mer de nuages sculptés & oiseaux -> aurore 3D & étoiles filantes -> crépuscule
// ============================================================================
function drawWorldSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ClipDrawState,
  seed: number
): void {
  const p = s.songProgress;
  const t = s.timeSec;

  const skyTop = sampleActColor(p, [40, 48, 88], [16, 40, 92], [6, 12, 34], [26, 22, 58]);
  const skyMid = sampleActColor(p, [166, 114, 138], [56, 118, 178], [16, 42, 86], [122, 66, 102]);
  const skyBot = sampleActColor(p, [248, 192, 146], [192, 220, 242], [28, 78, 112], [234, 138, 96]);

  const altitude = Math.sin(clamp01(p) * Math.PI); // smooth ascent & descent
  const starVis = smoothstep(0.3, 0.6, p) * (1 - smoothstep(0.85, 0.99, p));
  const auroraVis = smoothstep(0.44, 0.62, p) * (1 - smoothstep(0.82, 0.96, p));
  const birdVis = (1 - smoothstep(0.45, 0.62, p)) * 0.95 + smoothstep(0.82, 0.95, p) * 0.7;

  // Gentle floating aerial camera (slow upward glide + delicate sway + soft bass breath)
  ctx.save();
  const zoom = 1.01 + altitude * 0.032 + s.bassSmooth * 0.022;
  const swayX = Math.sin(t * 0.14) * 14;
  const swayY = Math.cos(t * 0.11) * 8;
  ctx.translate(w * 0.5 + swayX, h * 0.5 + swayY);
  ctx.rotate(Math.sin(t * 0.09) * 0.008);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // 1. Rich Atmospheric Sky Dome
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, rgbStr(skyTop));
  skyGrad.addColorStop(0.52, rgbStr(skyMid));
  skyGrad.addColorStop(1, rgbStr(skyBot));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-40, -40, w + 80, h + 80);

  // 2. Calm Focal Celestial Orb + Volumetric God Rays streaming across the sky!
  const orbX = w * 0.5 + Math.sin(t * 0.08) * 32;
  const orbY = lerp(h * 0.61, h * 0.3, altitude);
  const orbR = 46 + s.bassSmooth * 12;
  const haloCol = sampleActColor(p, [255, 214, 162], [218, 240, 255], [168, 242, 232], [255, 184, 134]);

  drawVolumetricGodRays(
    ctx,
    w,
    h,
    orbX,
    orbY,
    0.72 - auroraVis * 0.35 + s.chordPresence * 0.25,
    haloCol,
    t,
    s.bassSmooth,
    7
  );

  // Multi-layered soft atmospheric bloom around sun/moon
  const haloR = orbR * (5.6 + s.bassSmooth * 1.8);
  const haloGrad = ctx.createRadialGradient(orbX, orbY, orbR * 0.2, orbX, orbY, haloR);
  haloGrad.addColorStop(0, rgbStr([255, 252, 238], 0.58 + s.bassSmooth * 0.14));
  haloGrad.addColorStop(0.28, rgbStr(haloCol, 0.26 + s.chordPresence * 0.1));
  haloGrad.addColorStop(0.65, rgbStr(haloCol, 0.06));
  haloGrad.addColorStop(1, rgbStr(haloCol, 0));
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(orbX, orbY, haloR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = rgbStr(lerpRgb([255, 245, 224], [240, 250, 255], starVis), 0.92);
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR * lerp(1.0, 0.62, starVis), 0, Math.PI * 2);
  ctx.fill();

  // 3. Stars + Magical Shooting Stars in Acts II–III
  drawSoftStarField(ctx, w, h, starVis, s.highSmooth, t, seed + 17, 155, 0.74);
  drawShootingStars(ctx, w, h, starVis, s.highSmooth, t, seed + 29, [210, 246, 255]);

  // 4. Sculpted 3D Volumetric Aurora Borealis with shimmering vertical light pillars!
  if (auroraVis > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bands: Array<{ c1: RGB; c2: RGB; yBase: number; freq: number; spd: number; height: number }> = [
      { c1: [52, 228, 172], c2: [56, 189, 248], yBase: h * 0.3, freq: 0.0026, spd: 0.28, height: 195 },
      { c1: [96, 210, 255], c2: [167, 139, 250], yBase: h * 0.38, freq: 0.0033, spd: -0.21, height: 165 },
      { c1: [110, 242, 200], c2: [244, 114, 182], yBase: h * 0.23, freq: 0.0021, spd: 0.16, height: 145 },
    ];
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      const amp = 32 + s.midSmooth * 42 + s.melodyPresence * 24;
      const peakA = auroraVis * (0.24 + s.midSmooth * 0.18 + s.chordPresence * 0.12);
      const colSteps = 34;
      for (let i = 0; i <= colSteps; i++) {
        const f = i / colSteps;
        const x = f * w;
        const waveY =
          band.yBase +
          Math.sin(x * band.freq + t * band.spd + b * 2.1) * amp +
          Math.cos(x * band.freq * 1.9 - t * band.spd * 0.8 + b) * (amp * 0.45);
        const pillarH = band.height * (0.72 + 0.35 * Math.sin(f * 11 + t * 0.9 + b));
        const colAlpha = peakA * Math.sin(f * Math.PI) * (0.55 + 0.45 * Math.sin(f * 18 - t * 1.3 + b * 2));
        const g = ctx.createLinearGradient(x, waveY - pillarH, x, waveY + pillarH * 0.35);
        g.addColorStop(0, rgbStr(band.c2, 0));
        g.addColorStop(0.45, rgbStr(band.c1, colAlpha));
        g.addColorStop(0.78, rgbStr(band.c2, colAlpha * 0.72));
        g.addColorStop(1, rgbStr(band.c2, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - w / colSteps, waveY - pillarH, (w / colSteps) * 2.1, pillarH * 1.35);
      }
    }
    ctx.restore();
  }

  // 5. Soaring Flock of Birds gliding through the golden clouds (Acts I, II, IV)
  drawSoaringBirds(
    ctx,
    w,
    h,
    birdVis,
    t,
    sampleActColor(p, [54, 42, 68], [32, 54, 88], [20, 42, 74], [48, 30, 56]),
    lerp(0.45, 0.32, altitude),
    9
  );

  // 6. Flowing Silk Melody Ribbons weaving gracefully through the clouds
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const ribbonCol = sampleActColor(p, [255, 226, 178], [186, 234, 255], [148, 248, 214], [254, 190, 132]);
  for (let r = 0; r < 3; r++) {
    const baseY = h * (0.46 + r * 0.048) - altitude * 28;
    const width = r === 0 ? 2.4 : r === 1 ? 7 : 18;
    const alpha = (r === 0 ? 0.48 : r === 1 ? 0.18 : 0.065) + s.midSmooth * (r === 0 ? 0.28 : 0.12);
    ctx.strokeStyle = rgbStr(ribbonCol, alpha);
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = -20; x <= w + 20; x += 28) {
      const f = x / w;
      const env = Math.sin(clamp01(f) * Math.PI);
      const y =
        baseY +
        Math.sin(f * 4.8 + t * (0.62 + r * 0.12) + r * 1.1) * (18 + s.midSmooth * 40) * env +
        Math.cos(f * 8.5 - t * 0.42 + r) * (8 + s.melodyPresence * 16) * env;
      if (x <= -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 7. Three Sculpted 3D-Lit Parallax Cloud Seas (back -> mid -> dramatic foreground!)
  const cloudPart = smoothstep(0.48, 0.72, p) * (1 - smoothstep(0.84, 0.98, p));
  const cloudRim = sampleActColor(p, [255, 224, 196], [238, 248, 255], [116, 232, 218], [254, 176, 134]);
  const cloudTop = sampleActColor(p, [238, 188, 178], [198, 222, 244], [34, 72, 114], [194, 116, 126]);
  const cloudBot = sampleActColor(p, [86, 68, 108], [46, 82, 132], [10, 24, 52], [58, 40, 82]);

  // Far cloud sea
  drawSculptedCloudBank(
    ctx,
    w,
    h,
    h * 0.66 + altitude * 32 + cloudPart * 36 - s.bassSmooth * 10,
    t * (14 + s.midSmooth * 10),
    0.85,
    lerpRgb(cloudTop, skyMid, 0.25),
    lerpRgb(cloudBot, skyMid, 0.2),
    cloudRim,
    0.72,
    seed + 1
  );

  // Mid sculpted cloud sea
  drawSculptedCloudBank(
    ctx,
    w,
    h,
    h * 0.76 + altitude * 48 + cloudPart * 48 - s.bassSmooth * 14,
    t * (26 + s.midSmooth * 16) + 180,
    1.12,
    cloudTop,
    cloudBot,
    cloudRim,
    0.86,
    seed + 2
  );

  // Close foreground drifting mist clouds (gives instant flying altitude sensation!)
  drawSculptedCloudBank(
    ctx,
    w,
    h,
    h * 0.89 + altitude * 42 + cloudPart * 54 - s.bassSmooth * 18,
    t * (48 + s.midSmooth * 24) + 410,
    1.45,
    lerpRgb(cloudTop, cloudRim, 0.22),
    lerpRgb(cloudBot, [14, 18, 36], 0.3),
    cloudRim,
    0.92,
    seed + 3
  );

  // 8. Luminous Floating Seeds + Soft Foreground Depth-of-Field Bokeh
  drawGentleDust(ctx, w, h, 0.88, s.highSmooth, s.midSmooth, t, seed + 51, haloCol, 48);
  drawForegroundBokeh(ctx, w, h, 0.85, haloCol, s.highSmooth, s.midSmooth, t, seed + 61, 14);

  ctx.restore();
}

// ============================================================================
// WORLD 2: LE CARNET D'ENCRE LUMINEUSE
// Aquarelle vivante & fil d'or animé : collines, phare tournant, barque à sillage, constellation & pétales d'or
// ============================================================================
function drawWorldSketchbook(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ClipDrawState,
  seed: number
): void {
  const p = s.songProgress;
  const t = s.timeSec;

  const paperTop = sampleActColor(p, [26, 30, 52], [18, 30, 58], [10, 18, 40], [32, 24, 50]);
  const paperBot = sampleActColor(p, [48, 46, 74], [30, 48, 82], [18, 32, 62], [54, 38, 64]);
  const inkMain = sampleActColor(p, [252, 228, 178], [254, 218, 142], [194, 236, 255], [254, 198, 146]);
  const inkAccent = sampleActColor(p, [251, 182, 114], [116, 218, 252], [253, 228, 128], [244, 154, 134]);
  const washWarm = sampleActColor(p, [196, 124, 108], [62, 128, 164], [34, 92, 136], [176, 104, 112]);

  const pageAlpha = 1 - smoothstep(0.94, 1.0, p);

  ctx.save();
  const zoom = 1.008 + s.bassSmooth * 0.018;
  const swayX = Math.sin(t * 0.16) * 8;
  ctx.translate(w * 0.5 + swayX, h * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // 1. Deep nocturnal textured parchment sky
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, rgbStr(paperTop));
  bg.addColorStop(1, rgbStr(paperBot));
  ctx.fillStyle = bg;
  ctx.fillRect(-30, -30, w + 60, h + 60);

  // Soft blooming watercolor clouds in the sky (breathe & expand gently with progress & chords!)
  const washVis = smoothstep(0.04, 0.25, p) * pageAlpha;
  if (washVis > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const blooms = [
      { x: w * 0.3, y: h * 0.38, r: 280, col: washWarm },
      { x: w * 0.68, y: h * 0.32, r: 310, col: inkAccent },
      { x: w * 0.5, y: h * 0.68, r: 360, col: washWarm },
    ];
    for (let i = 0; i < blooms.length; i++) {
      const b = blooms[i];
      const bx = b.x + Math.sin(t * 0.25 + i * 2) * 24;
      const by = b.y + Math.cos(t * 0.2 + i) * 14;
      const br = b.r * (0.9 + s.bassSmooth * 0.22 + s.chordPresence * 0.15);
      const wg = ctx.createRadialGradient(bx, by, 10, bx, by, br);
      wg.addColorStop(0, rgbStr(b.col, (0.14 + s.chordPresence * 0.08) * washVis));
      wg.addColorStop(0.55, rgbStr(b.col, 0.05 * washVis));
      wg.addColorStop(1, rgbStr(b.col, 0));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle fine sketchbook border frame
  ctx.strokeStyle = rgbStr(inkMain, 0.12 * pageAlpha);
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  let activeTip: [number, number] | null = null;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- ACT I (0–20 %): Watercolor Rolling Hills + Glowing Gold Ink Outlines ----
  const hill1Prog = smoothstep(0.0, 0.14, p);
  const hill2Prog = smoothstep(0.08, 0.22, p);
  const breath = s.bassSmooth * 9;

  const hill1Pts: Array<[number, number]> = [];
  for (let i = 0; i <= 44; i++) {
    const f = i / 44;
    const x = lerp(70, w - 70, f);
    const y = h * 0.63 - Math.sin(f * Math.PI * 1.45 + 0.3) * 66 - Math.cos(f * 5.2) * 18 - breath;
    hill1Pts.push([x, y]);
  }
  // Soft watercolor fill blooming under Hill 1 as it's drawn
  if (hill1Prog > 0.15) {
    const h1Fill = ctx.createLinearGradient(0, h * 0.5, 0, h * 0.78);
    h1Fill.addColorStop(0, rgbStr(washWarm, 0.24 * hill1Prog * pageAlpha));
    h1Fill.addColorStop(1, rgbStr(paperTop, 0.02));
    ctx.fillStyle = h1Fill;
    ctx.beginPath();
    ctx.moveTo(hill1Pts[0][0], h * 0.8);
    for (const [x, y] of hill1Pts) ctx.lineTo(x, y);
    ctx.lineTo(hill1Pts[hill1Pts.length - 1][0], h * 0.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = rgbStr(inkMain, 0.48 * pageAlpha);
  ctx.lineWidth = 1.8;
  const tip1 = drawPartialPolyPath(ctx, hill1Pts, hill1Prog);
  if (hill1Prog > 0 && hill1Prog < 1 && tip1) activeTip = tip1;

  const hill2Pts: Array<[number, number]> = [];
  for (let i = 0; i <= 44; i++) {
    const f = i / 44;
    const x = lerp(70, w - 70, f);
    const y = h * 0.71 + Math.sin(f * Math.PI * 2.1 - 0.5) * 34 - breath * 0.65;
    hill2Pts.push([x, y]);
  }
  if (hill2Prog > 0.15) {
    const h2Fill = ctx.createLinearGradient(0, h * 0.64, 0, h * 0.88);
    h2Fill.addColorStop(0, rgbStr(paperBot, 0.55 * hill2Prog * pageAlpha));
    h2Fill.addColorStop(1, rgbStr(paperTop, 0.85 * hill2Prog * pageAlpha));
    ctx.fillStyle = h2Fill;
    ctx.beginPath();
    ctx.moveTo(hill2Pts[0][0], h);
    for (const [x, y] of hill2Pts) ctx.lineTo(x, y);
    ctx.lineTo(hill2Pts[hill2Pts.length - 1][0], h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = rgbStr(inkMain, 0.78 * pageAlpha);
  ctx.lineWidth = 2.1;
  const tip2 = drawPartialPolyPath(ctx, hill2Pts, hill2Prog);
  if (hill2Prog > 0 && hill2Prog < 1 && tip2) activeTip = tip2;

  // Living rolling luminous ink sea waves driven by mid frequencies
  const waterProg = smoothstep(0.12, 0.28, p);
  if (waterProg > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let row = 0; row < 6; row++) {
      const wavePts: Array<[number, number]> = [];
      const rowY = h * (0.745 + row * 0.036);
      for (let i = 0; i <= 40; i++) {
        const f = i / 40;
        const x = lerp(80 + row * 12, w - 80 - row * 12, f);
        const y =
          rowY +
          Math.sin(f * 11 + t * (1.1 + row * 0.22) + row * 1.5) * (3.5 + s.midSmooth * 9) +
          Math.cos(f * 6 - t * 0.65) * 2.5;
        wavePts.push([x, y]);
      }
      ctx.strokeStyle = rgbStr(inkAccent, (0.42 - row * 0.05) * pageAlpha);
      ctx.lineWidth = 1.45;
      drawPartialPolyPath(ctx, wavePts, waterProg);
    }
    ctx.restore();
  }

  // ---- ACT II (20–55 %): Illuminated Coastal Lighthouse + Circling Seabirds + Gliding Boat with Shimmering Wake ----
  const lhProg = smoothstep(0.2, 0.4, p);
  const lhX = w * 0.28;
  const lhBaseY = h * 0.61 - breath * 0.7;
  const lighthousePts: Array<[number, number]> = [
    [lhX - 102, lhBaseY + 48],
    [lhX - 60, lhBaseY + 12],
    [lhX - 24, lhBaseY],
    [lhX - 15, lhBaseY - 126],
    [lhX - 24, lhBaseY - 126],
    [lhX + 24, lhBaseY - 126],
    [lhX + 15, lhBaseY - 126],
    [lhX + 24, lhBaseY],
    [lhX + 70, lhBaseY + 18],
    [lhX + 114, lhBaseY + 52],
    [lhX + 12, lhBaseY - 126],
    [lhX + 12, lhBaseY - 148],
    [lhX, lhBaseY - 166],
    [lhX - 12, lhBaseY - 148],
    [lhX - 12, lhBaseY - 126],
  ];

  // Subtle filled silhouette behind lighthouse ink lines for depth
  if (lhProg > 0.4) {
    ctx.fillStyle = rgbStr(paperTop, 0.72 * smoothstep(0.4, 0.8, lhProg) * pageAlpha);
    ctx.beginPath();
    ctx.moveTo(lhX - 24, lhBaseY);
    ctx.lineTo(lhX - 15, lhBaseY - 126);
    ctx.lineTo(lhX + 15, lhBaseY - 126);
    ctx.lineTo(lhX + 24, lhBaseY);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = rgbStr(inkMain, 0.94 * pageAlpha);
  ctx.lineWidth = 2.2;
  const tipLh = drawPartialPolyPath(ctx, lighthousePts, lhProg);
  if (lhProg > 0 && lhProg < 1 && tipLh) activeTip = tipLh;

  // Dual volumetric sweeping lighthouse beams + gentle pulsing light rings!
  const beamVis = smoothstep(0.36, 0.46, p) * pageAlpha;
  if (beamVis > 0.01) {
    const lanternX = lhX;
    const lanternY = lhBaseY - 138;
    const sweepAngle = Math.sin(t * 0.45) * 0.28 - 0.05;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bLen = w * 0.68;
    for (const dir of [1, -1]) {
      const ang = dir === 1 ? sweepAngle : Math.PI + sweepAngle * 0.8;
      const bEndX = lanternX + Math.cos(ang) * bLen;
      const bEndY = lanternY + Math.sin(ang) * bLen;
      const beamGrad = ctx.createLinearGradient(lanternX, lanternY, bEndX, bEndY);
      const strength = dir === 1 ? 0.42 : 0.18;
      beamGrad.addColorStop(0, rgbStr(inkMain, (strength + s.bassSmooth * 0.18) * beamVis));
      beamGrad.addColorStop(0.45, rgbStr(inkMain, strength * 0.26 * beamVis));
      beamGrad.addColorStop(1, rgbStr(inkMain, 0));

      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(lanternX, lanternY);
      ctx.lineTo(lanternX + Math.cos(ang - 0.13) * bLen, lanternY + Math.sin(ang - 0.13) * bLen);
      ctx.lineTo(lanternX + Math.cos(ang + 0.13) * bLen, lanternY + Math.sin(ang + 0.13) * bLen);
      ctx.closePath();
      ctx.fill();
    }

    // Expanding meditative pulse rings from the lighthouse lantern
    for (let ring = 0; ring < 2; ring++) {
      const rp = (t * 0.28 + ring * 0.5) % 1;
      const rr = 14 + rp * (72 + s.chordPresence * 26);
      ctx.strokeStyle = rgbStr(inkMain, (1 - rp) * 0.34 * beamVis);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(lanternX, lanternY, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    const lg = ctx.createRadialGradient(lanternX, lanternY, 1, lanternX, lanternY, 34 + s.bassSmooth * 12);
    lg.addColorStop(0, rgbStr([255, 252, 232], 0.98 * beamVis));
    lg.addColorStop(0.4, rgbStr(inkMain, 0.45 * beamVis));
    lg.addColorStop(1, rgbStr(inkMain, 0));
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, 34 + s.bassSmooth * 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Small golden seabirds gliding around the lighthouse beam
    drawSoaringBirds(ctx, w, h, beamVis * 0.72, t * 0.85, inkMain, 0.34, 5);
  }

  // Little sailboat with billowing sail & shimmering golden wake trail!
  const boatProg = smoothstep(0.35, 0.52, p);
  const boatX = lerp(w * 0.5, w * 0.78, smoothstep(0.35, 0.95, p));
  const boatBob = Math.sin(t * 1.25) * (3.5 + s.midSmooth * 5);
  const boatTilt = Math.cos(t * 1.25) * (0.04 + s.midSmooth * 0.04);
  const boatY = h * 0.74 + boatBob;

  if (boatProg > 0.35) {
    // Shimmering wake trailing behind the gliding boat
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const wakeGrad = ctx.createLinearGradient(boatX - 28, boatY + 12, boatX - 210, boatY + 16);
    wakeGrad.addColorStop(0, rgbStr(inkMain, 0.48 * boatProg * pageAlpha));
    wakeGrad.addColorStop(1, rgbStr(inkMain, 0));
    ctx.strokeStyle = wakeGrad;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const f = i / 20;
      const wx = boatX - 24 - f * 185;
      const wy = boatY + 12 + Math.sin(f * 10 - t * 3.2) * (2.5 + f * 6);
      if (i === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(boatX, boatY);
  ctx.rotate(boatTilt);
  const sailBelly = 6 + s.midSmooth * 9 + Math.sin(t * 1.8) * 2;
  const boatPts: Array<[number, number]> = [
    [-36, 0],
    [-22, 15],
    [24, 15],
    [38, 0],
    [-36, 0],
    [0, 0],
    [0, -64],
    [16 + sailBelly * 0.5, -36],
    [28 + sailBelly * 0.35, -12],
    [0, -10],
    [-22, -14],
    [-12, -32],
    [0, -52],
  ];
  ctx.strokeStyle = rgbStr(inkMain, 0.94 * pageAlpha);
  ctx.lineWidth = 2.0;
  const tipBoat = drawPartialPolyPath(ctx, boatPts, boatProg);
  if (boatProg > 0 && boatProg < 1 && tipBoat) {
    activeTip = [boatX + tipBoat[0], boatY + tipBoat[1]];
  }
  ctx.restore();

  // ---- ACT III (55–85 %): Living Celestial Constellation, Crescent Moon & Shooting Stars ----
  const starsVis = smoothstep(0.42, 0.62, p) * pageAlpha;
  drawSoftStarField(ctx, w, h, starsVis * 0.85, s.highSmooth, t, seed + 88, 115, 0.56, inkMain);
  drawShootingStars(ctx, w, h, starsVis, s.highSmooth, t, seed + 93, inkMain);

  const constelProg = smoothstep(0.52, 0.83, p);
  const constelNodes: Array<[number, number]> = [
    [w * 0.42, h * 0.37],
    [w * 0.5, h * 0.27],
    [w * 0.59, h * 0.31],
    [w * 0.66, h * 0.19],
    [w * 0.76, h * 0.25],
    [w * 0.82, h * 0.17],
    [w * 0.73, h * 0.38],
    [w * 0.59, h * 0.31],
  ];

  if (constelProg > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    // Soft glow stroke + crisp gold ink line
    ctx.strokeStyle = rgbStr(inkAccent, (0.28 + s.melodyPresence * 0.16) * pageAlpha);
    ctx.lineWidth = 6;
    drawPartialPolyPath(ctx, constelNodes, constelProg);

    ctx.strokeStyle = rgbStr(inkMain, (0.82 + s.melodyPresence * 0.18) * pageAlpha);
    ctx.lineWidth = 1.65;
    const tipC = drawPartialPolyPath(ctx, constelNodes, constelProg);
    if (constelProg > 0 && constelProg < 1 && tipC) activeTip = tipC;

    const reachedCount = Math.floor(constelProg * constelNodes.length) + 1;
    for (let i = 0; i < Math.min(constelNodes.length, reachedCount); i++) {
      const [nx, ny] = constelNodes[i];
      const glowR = 11 + s.highSmooth * 9 + Math.sin(t * 2.2 + i) * 2.5;
      const ng = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, glowR);
      ng.addColorStop(0, rgbStr([255, 253, 240], 0.96 * pageAlpha));
      ng.addColorStop(0.4, rgbStr(inkAccent, 0.5 * pageAlpha));
      ng.addColorStop(1, rgbStr(inkAccent, 0));
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, glowR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Ink Crescent Moon with soft breathing lunar halo
  const moonProg = smoothstep(0.7, 0.85, p);
  if (moonProg > 0.01) {
    const mx = w * 0.51;
    const my = h * 0.185;
    const mr = 26;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 95 + s.bassSmooth * 25);
    mg.addColorStop(0, rgbStr(inkMain, 0.22 * moonProg * pageAlpha));
    mg.addColorStop(1, rgbStr(inkMain, 0));
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, 95 + s.bassSmooth * 25, 0, Math.PI * 2);
    ctx.fill();

    const moonPts: Array<[number, number]> = [];
    for (let i = 0; i <= 26; i++) {
      const a = lerp(-Math.PI * 0.65, Math.PI * 0.85, i / 26);
      moonPts.push([mx + Math.cos(a) * mr, my + Math.sin(a) * mr]);
    }
    ctx.strokeStyle = rgbStr(inkMain, 0.94 * pageAlpha);
    ctx.lineWidth = 2.1;
    const tipM = drawPartialPolyPath(ctx, moonPts, moonProg);
    if (moonProg > 0 && moonProg < 1 && tipM) activeTip = tipM;
  }

  // ---- ACT IV (85–100 %): Rising Gold-Leaf Dust & Warm Bokeh ----
  drawGentleDust(ctx, w, h, (0.48 + smoothstep(0.8, 0.94, p) * 0.52) * pageAlpha, s.highSmooth, s.midSmooth, t, seed + 109, inkMain, 54);
  drawForegroundBokeh(ctx, w, h, 0.7 * pageAlpha, inkMain, s.highSmooth, s.midSmooth, t, seed + 113, 12);

  // Active luminous drawing nib cursor leading the story live!
  if (activeTip && pageAlpha > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const [tx, ty] = activeTip;
    const nibR = 26 + s.midSmooth * 14;
    const ng = ctx.createRadialGradient(tx, ty, 1, tx, ty, nibR);
    ng.addColorStop(0, rgbStr([255, 255, 245], 0.98 * pageAlpha));
    ng.addColorStop(0.32, rgbStr(inkMain, 0.62 * pageAlpha));
    ng.addColorStop(1, rgbStr(inkMain, 0));
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(tx, ty, nibR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// WORLD 3: L'ARCHIPEL FLOTTANT
// Îlots sculptés avec cascades de brume, lianes mouvantes, lanternes qui s'envolent & ponts de lumière
// ============================================================================
interface FloatingIsland {
  xFrac: number;
  yFrac: number;
  rx: number;
  depth: number;
  revealAt: number;
  phase: number;
  hasBigTree: boolean;
  hasWaterfall: boolean;
  lanternCount: number;
}

const ARCHIPELAGO_ISLANDS: FloatingIsland[] = [
  { xFrac: 0.5, yFrac: 0.54, rx: 132, depth: 94, revealAt: 0.0, phase: 0.0, hasBigTree: true, hasWaterfall: true, lanternCount: 2 },
  { xFrac: 0.22, yFrac: 0.62, rx: 82, depth: 64, revealAt: 0.06, phase: 1.4, hasBigTree: true, hasWaterfall: true, lanternCount: 1 },
  { xFrac: 0.78, yFrac: 0.6, rx: 88, depth: 68, revealAt: 0.14, phase: 2.6, hasBigTree: true, hasWaterfall: true, lanternCount: 1 },
  { xFrac: 0.34, yFrac: 0.39, rx: 64, depth: 48, revealAt: 0.24, phase: 3.9, hasBigTree: false, hasWaterfall: false, lanternCount: 1 },
  { xFrac: 0.69, yFrac: 0.37, rx: 70, depth: 54, revealAt: 0.34, phase: 5.1, hasBigTree: true, hasWaterfall: false, lanternCount: 1 },
  { xFrac: 0.14, yFrac: 0.42, rx: 50, depth: 40, revealAt: 0.46, phase: 0.9, hasBigTree: false, hasWaterfall: false, lanternCount: 1 },
  { xFrac: 0.87, yFrac: 0.44, rx: 54, depth: 42, revealAt: 0.54, phase: 4.2, hasBigTree: false, hasWaterfall: false, lanternCount: 1 },
];

const ARCHIPELAGO_BRIDGES: Array<[number, number, number]> = [
  [0, 1, 0.14],
  [0, 2, 0.2],
  [1, 3, 0.3],
  [0, 3, 0.36],
  [0, 4, 0.42],
  [2, 4, 0.48],
  [3, 5, 0.56],
  [4, 6, 0.62],
];

function drawWorldArchipelago(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ClipDrawState,
  seed: number
): void {
  const p = s.songProgress;
  const t = s.timeSec;

  const skyTop = sampleActColor(p, [30, 46, 78], [14, 42, 78], [7, 20, 44], [30, 26, 62]);
  const skyMid = sampleActColor(p, [122, 134, 158], [40, 108, 144], [18, 62, 92], [116, 74, 106]);
  const skyBot = sampleActColor(p, [228, 204, 180], [154, 212, 218], [32, 98, 110], [218, 142, 110]);
  const bridgeColor = sampleActColor(p, [255, 224, 158], [120, 246, 214], [110, 238, 192], [254, 194, 126]);
  const islandDark = sampleActColor(p, [34, 42, 64], [18, 38, 60], [12, 24, 44], [32, 28, 54]);
  const islandLit = sampleActColor(p, [82, 92, 114], [46, 86, 112], [26, 62, 86], [78, 58, 84]);
  const islandTop = sampleActColor(p, [90, 118, 116], [46, 120, 118], [28, 92, 98], [102, 78, 88]);

  const starVis = smoothstep(0.32, 0.65, p) * (1 - smoothstep(0.86, 0.99, p));
  const harmonyDensity = clamp01(0.32 + s.chordPresence * 0.45 + s.midSmooth * 0.45);

  ctx.save();
  const zoom = 1.01 + s.bassSmooth * 0.022;
  const swayX = Math.sin(t * 0.15) * 14;
  const swayY = Math.cos(t * 0.12) * 8;
  ctx.translate(w * 0.5 + swayX, h * 0.5 + swayY);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // 1. Atmospheric Sky & Volumetric God Rays behind the central sanctuary island
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, rgbStr(skyTop));
  bg.addColorStop(0.56, rgbStr(skyMid));
  bg.addColorStop(1, rgbStr(skyBot));
  ctx.fillStyle = bg;
  ctx.fillRect(-40, -40, w + 80, h + 80);

  const cx = w * 0.5;
  const cy = h * 0.42;
  drawVolumetricGodRays(ctx, w, h, cx, cy, 0.62 + s.chordPresence * 0.25, bridgeColor, t, s.bassSmooth, 6);

  const centralHalo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 340 + s.bassSmooth * 70);
  centralHalo.addColorStop(0, rgbStr([255, 252, 236], 0.28 + s.bassSmooth * 0.12));
  centralHalo.addColorStop(0.45, rgbStr(bridgeColor, 0.11));
  centralHalo.addColorStop(1, rgbStr(bridgeColor, 0));
  ctx.fillStyle = centralHalo;
  ctx.beginPath();
  ctx.arc(cx, cy, 340 + s.bassSmooth * 70, 0, Math.PI * 2);
  ctx.fill();

  drawSoftStarField(ctx, w, h, starVis, s.highSmooth, t, seed + 201, 125, 0.64);
  drawShootingStars(ctx, w, h, starVis, s.highSmooth, t, seed + 205, bridgeColor);

  // Far sculpted clouds gliding behind the archipelago
  drawSculptedCloudBank(
    ctx,
    w,
    h,
    h * 0.78 - s.bassSmooth * 8,
    t * 16,
    1.1,
    lerpRgb(skyBot, [255, 255, 255], 0.25),
    skyMid,
    bridgeColor,
    0.52,
    seed + 210
  );

  // Live floating positions with gentle levitation & harmonic breathing
  const positions = ARCHIPELAGO_ISLANDS.map((isl, idx) => {
    const fadeOut = 1 - smoothstep(0.92, 1.0, p) * (idx === 0 ? 0.0 : 0.62);
    const vis = smoothstep(isl.revealAt, isl.revealAt + 0.14, p + (idx === 0 ? 0.25 : 0)) * fadeOut;
    const bob =
      Math.sin(t * (0.52 + (idx % 3) * 0.12) + isl.phase) * (10 + s.bassSmooth * 9) -
      (1 - vis) * 34;
    return {
      x: w * isl.xFrac + Math.cos(t * 0.24 + isl.phase) * 9,
      y: h * isl.yFrac + bob,
      vis,
      isl,
    };
  });

  // 2. Luminous Flowing Bridges of Light with Dual Fireflies
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let b = 0; b < ARCHIPELAGO_BRIDGES.length; b++) {
    const [aIdx, bIdx, appearAt] = ARCHIPELAGO_BRIDGES[b];
    const A = positions[aIdx];
    const B = positions[bIdx];
    const bridgeVis =
      Math.min(A.vis, B.vis) *
      smoothstep(appearAt, appearAt + 0.12, p) *
      (1 - smoothstep(0.88, 0.99, p)) *
      harmonyDensity;
    if (bridgeVis <= 0.02) continue;

    const midX = (A.x + B.x) * 0.5;
    const midY = (A.y + B.y) * 0.5 - 38 - s.midSmooth * 24;

    ctx.strokeStyle = rgbStr(bridgeColor, bridgeVis * 0.28);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y - 4);
    ctx.quadraticCurveTo(midX, midY, B.x, B.y - 4);
    ctx.stroke();

    ctx.strokeStyle = rgbStr([255, 253, 240], bridgeVis * 0.8);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y - 4);
    ctx.quadraticCurveTo(midX, midY, B.x, B.y - 4);
    ctx.stroke();

    // Two gentle golden light travelers gliding across each bridge
    for (let fIdx = 0; fIdx < 2; fIdx++) {
      const u = (t * (0.16 + (b % 3) * 0.04) + b * 0.37 + fIdx * 0.5) % 1;
      const fx = (1 - u) * (1 - u) * A.x + 2 * (1 - u) * u * midX + u * u * B.x;
      const fy = (1 - u) * (1 - u) * (A.y - 4) + 2 * (1 - u) * u * midY + u * u * (B.y - 4);
      const fg = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 13 + s.highSmooth * 6);
      fg.addColorStop(0, rgbStr([255, 254, 232], bridgeVis * 0.96));
      fg.addColorStop(1, rgbStr(bridgeColor, 0));
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, 13 + s.highSmooth * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Sculpted Floating Islands: Shaded Cliff Facets, Cascading Mist Waterfalls, Swaying Vines & Lanterns
  for (let i = positions.length - 1; i >= 0; i--) {
    const { x, y, vis, isl } = positions[i];
    if (vis <= 0.01) continue;

    ctx.save();
    ctx.globalAlpha = vis;

    // Cascading luminous waterfall of mist falling from the island into the clouds below!
    if (isl.hasWaterfall) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const wfX = x + (i === 0 ? isl.rx * 0.24 : -isl.rx * 0.15);
      const wfW = i === 0 ? 14 : 9;
      const wfLen = h - y + 40;
      const wfGrad = ctx.createLinearGradient(wfX, y, wfX, y + wfLen * 0.85);
      wfGrad.addColorStop(0, rgbStr([224, 250, 255], 0.52 + s.midSmooth * 0.2));
      wfGrad.addColorStop(0.55, rgbStr(bridgeColor, 0.18 + s.midSmooth * 0.12));
      wfGrad.addColorStop(1, rgbStr(bridgeColor, 0));
      ctx.fillStyle = wfGrad;
      ctx.beginPath();
      ctx.moveTo(wfX - wfW * 0.5, y + 2);
      ctx.lineTo(wfX + wfW * 0.5, y + 2);
      ctx.lineTo(wfX + wfW * 1.4, y + wfLen);
      ctx.lineTo(wfX - wfW * 1.4, y + wfLen);
      ctx.closePath();
      ctx.fill();

      // Animated water foam streaks sliding down the waterfall
      ctx.strokeStyle = rgbStr([255, 255, 255], 0.45);
      ctx.lineWidth = 1.4;
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const sy = y + ((t * 68 + sIdx * 65 + i * 31) % 240);
        const sx = wfX + Math.sin(sy * 0.04 + sIdx) * 3;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + 18);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Swaying delicate hanging vines beneath the floating rocks
    ctx.strokeStyle = rgbStr(islandDark, 0.72);
    ctx.lineWidth = 1.4;
    for (let v = 0; v < 3; v++) {
      const vx = x + (v - 1) * isl.rx * 0.48;
      const vLen = isl.depth * (0.65 + (v % 2) * 0.45);
      const sway = Math.sin(t * 1.1 + i + v * 1.6) * (6 + s.midSmooth * 8);
      ctx.beginPath();
      ctx.moveTo(vx, y + 4);
      ctx.quadraticCurveTo(vx + sway * 0.5, y + vLen * 0.55, vx + sway, y + vLen);
      ctx.stroke();
    }

    // Two-tone sculpted floating rock underside (lit facet + shadow facet for true 3D depth)
    const rockGrad = ctx.createLinearGradient(x - isl.rx, y, x + isl.rx, y + isl.depth);
    rockGrad.addColorStop(0, rgbStr(islandLit, 0.96));
    rockGrad.addColorStop(0.55, rgbStr(islandDark, 0.96));
    rockGrad.addColorStop(1, rgbStr(skyMid, 0.35));
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(x - isl.rx, y);
    ctx.quadraticCurveTo(x - isl.rx * 0.62, y + isl.depth * 0.58, x - isl.rx * 0.14, y + isl.depth);
    ctx.lineTo(x + isl.rx * 0.08, y + isl.depth * 0.82);
    ctx.quadraticCurveTo(x + isl.rx * 0.58, y + isl.depth * 0.58, x + isl.rx, y);
    ctx.closePath();
    ctx.fill();

    // Subtle glowing crystal vein under the island pulsing gently with bass
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const crystalGlow = ctx.createRadialGradient(x - isl.rx * 0.06, y + isl.depth * 0.48, 2, x, y + isl.depth * 0.5, isl.rx * 0.5);
    crystalGlow.addColorStop(0, rgbStr(bridgeColor, 0.28 + s.bassSmooth * 0.22));
    crystalGlow.addColorStop(1, rgbStr(bridgeColor, 0));
    ctx.fillStyle = crystalGlow;
    ctx.beginPath();
    ctx.arc(x, y + isl.depth * 0.5, isl.rx * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rim-lit lush island top crest
    const topGrad = ctx.createLinearGradient(x, y - isl.rx * 0.18, x, y + isl.rx * 0.18);
    topGrad.addColorStop(0, rgbStr(lerpRgb(islandTop, bridgeColor, 0.25), 0.96));
    topGrad.addColorStop(1, rgbStr(islandDark, 0.94));
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.ellipse(x, y, isl.rx, isl.rx * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Graceful swaying tree with luminous wind-lit canopy rim
    if (isl.hasBigTree) {
      const sway = Math.sin(t * 0.95 + isl.phase) * (3 + s.midSmooth * 6);
      const tx = x + (i === 0 ? -16 : 0);
      const trunkH = isl.rx * 0.58;
      ctx.strokeStyle = rgbStr(islandDark, 0.94);
      ctx.lineWidth = Math.max(2.4, isl.rx * 0.048);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, y - 2);
      ctx.quadraticCurveTo(tx + sway * 0.4, y - trunkH * 0.55, tx + sway, y - trunkH);
      ctx.stroke();

      const canopyR = isl.rx * 0.35;
      ctx.fillStyle = rgbStr(islandDark, 0.9);
      ctx.beginPath();
      ctx.arc(tx + sway, y - trunkH - canopyR * 0.2, canopyR, 0, Math.PI * 2);
      ctx.arc(tx + sway - canopyR * 0.72, y - trunkH + canopyR * 0.12, canopyR * 0.74, 0, Math.PI * 2);
      ctx.arc(tx + sway + canopyR * 0.76, y - trunkH + canopyR * 0.08, canopyR * 0.76, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing golden leaves shimmering on the canopy edge
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const leafRim = ctx.createRadialGradient(
        tx + sway,
        y - trunkH - canopyR * 0.5,
        2,
        tx + sway,
        y - trunkH - canopyR * 0.2,
        canopyR * 1.25
      );
      leafRim.addColorStop(0, rgbStr(bridgeColor, 0.26 + s.highSmooth * 0.2));
      leafRim.addColorStop(1, rgbStr(bridgeColor, 0));
      ctx.fillStyle = leafRim;
      ctx.beginPath();
      ctx.arc(tx + sway, y - trunkH - canopyR * 0.2, canopyR * 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Glowing island lanterns
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let l = 0; l < isl.lanternCount; l++) {
      const lx = x + (l === 0 ? isl.rx * 0.34 : -isl.rx * 0.42);
      const ly = y - 16 - l * 5 + Math.sin(t * 1.5 + i + l) * 2.5;
      const lr = 22 + s.highSmooth * 14 + s.chordPresence * 10;
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr);
      lg.addColorStop(0, rgbStr([255, 250, 218], 0.95));
      lg.addColorStop(0.42, rgbStr([253, 186, 116], 0.42));
      lg.addColorStop(1, rgbStr([253, 186, 116], 0));
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 236, 0.96)';
      ctx.beginPath();
      ctx.roundRect(lx - 3, ly - 4.2, 6, 8.4, 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  // 4. Rising Sky Lanterns Floating Upward From the Archipelago into the Starry Sky!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let l = 0; l < 18; l++) {
    const lxBase = detRand(seed, l + 601) * w;
    const speed = 15 + (l % 4) * 6;
    const ly = h * 0.92 - ((t * speed + l * 74) % (h * 0.96));
    const lx = lxBase + Math.sin(t * (0.55 + (l % 3) * 0.18) + l * 1.9) * (24 + s.midSmooth * 18);
    const sc = 0.55 + (l % 4) * 0.24;
    const glowR = 24 * sc * (1 + s.chordPresence * 0.35 + s.highSmooth * 0.2);

    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, glowR);
    g.addColorStop(0, rgbStr([255, 248, 206], 0.85));
    g.addColorStop(0.45, rgbStr([251, 162, 86], 0.34));
    g.addColorStop(1, rgbStr([251, 146, 60], 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 252, 232, 0.9)';
    ctx.beginPath();
    ctx.roundRect(lx - 3.6 * sc, ly - 5 * sc, 7.2 * sc, 10 * sc, 2.2 * sc);
    ctx.fill();
  }
  ctx.restore();

  // 5. Foreground Mist Veil & Warm Depth-of-Field Bokeh
  drawSculptedCloudBank(
    ctx,
    w,
    h,
    h * 0.95,
    t * 36 + 240,
    1.35,
    lerpRgb(skyBot, bridgeColor, 0.18),
    skyTop,
    bridgeColor,
    0.58,
    seed + 220
  );
  drawGentleDust(ctx, w, h, 0.9, s.highSmooth, s.midSmooth, t, seed + 241, [254, 236, 178], 44);
  drawForegroundBokeh(ctx, w, h, 0.78, [254, 224, 158], s.highSmooth, s.midSmooth, t, seed + 250, 12);

  ctx.restore();
}

// ============================================================================
// WORLD 4: LE TRAIN DE NUIT
// Voyage sensoriel à travers la vitre : nuages nocturnes, montagnes, village & viaduc illuminés, lac miroir, lucioles & gouttes
// ============================================================================
function drawWorldNightTrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ClipDrawState,
  seed: number
): void {
  const p = s.songProgress;
  const t = s.timeSec;

  const skyTop = sampleActColor(p, [26, 24, 56], [7, 14, 36], [10, 28, 54], [42, 34, 72]);
  const skyMid = sampleActColor(p, [112, 66, 98], [22, 42, 84], [26, 74, 104], [148, 86, 114]);
  const skyHor = sampleActColor(p, [234, 140, 102], [62, 102, 152], [104, 168, 186], [246, 176, 134]);
  const moonTint = sampleActColor(p, [255, 226, 186], [226, 242, 255], [202, 248, 248], [255, 230, 198]);

  const horizonY = h * 0.56;
  const starVis = smoothstep(0.12, 0.34, p) * (1 - smoothstep(0.84, 0.98, p));
  const travelSpeed = s.isPlaying ? 1 : 0.24;

  ctx.save();
  // Very subtle serene rail glide (imperceptible gentle sway + calm bass breath)
  const zoom = 1.01 + s.bassSmooth * 0.016;
  const railSwayY = Math.sin(t * 2.1) * (s.isPlaying ? 1.4 : 0.3);
  ctx.translate(w * 0.5, h * 0.5 + railSwayY);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // 1. Sky Dome + Soft Drifting Night Clouds
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, rgbStr(skyTop));
  skyGrad.addColorStop(0.56, rgbStr(skyMid));
  skyGrad.addColorStop(1, rgbStr(skyHor));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-30, -30, w + 60, horizonY + 34);

  drawSoftStarField(ctx, w, h, starVis, s.highSmooth, t, seed + 311, 130, 0.5);
  drawShootingStars(ctx, w, h, starVis, s.highSmooth, t, seed + 319, moonTint);

  // Translucent night clouds drifting past the moon
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let c = 0; c < 5; c++) {
    const cx =
      ((detRand(seed, c + 330) * (w + 480) - t * (12 + c * 4) * travelSpeed) % (w + 480) + (w + 480)) %
        (w + 480) -
      240;
    const cy = h * (0.14 + (c % 3) * 0.11);
    const cg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 210);
    cg.addColorStop(0, rgbStr(moonTint, 0.09 + s.midSmooth * 0.05));
    cg.addColorStop(1, rgbStr(moonTint, 0));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 210, 48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Serene Moon + Soft Volumetric Glow
  const moonX = w * 0.64;
  const moonY = h * 0.25 - s.bassSmooth * 4;
  const moonHalo = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 220 + s.bassSmooth * 55);
  moonHalo.addColorStop(0, rgbStr(moonTint, 0.38 + s.bassSmooth * 0.12));
  moonHalo.addColorStop(0.4, rgbStr(moonTint, 0.12));
  moonHalo.addColorStop(1, rgbStr(moonTint, 0));
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 220 + s.bassSmooth * 55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = rgbStr(moonTint, 0.94);
  ctx.beginPath();
  ctx.arc(moonX, moonY, 30, 0, Math.PI * 2);
  ctx.fill();

  // 3. Two-Layer Parallax Mountain Ranges (far misty peaks + closer dark shoreline hills)
  const farHillColor = sampleActColor(p, [56, 42, 76], [22, 36, 68], [24, 52, 78], [68, 48, 82]);
  ctx.fillStyle = rgbStr(farHillColor, 0.85);
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 2);
  const farOff = t * 12 * travelSpeed;
  for (let x = 0; x <= w; x += 28) {
    const wx = x + farOff;
    const mh = Math.sin(wx * 0.0021) * 52 + Math.cos(wx * 0.0052 + 0.8) * 24 + 28;
    ctx.lineTo(x, horizonY - Math.max(8, mh) - s.bassSmooth * 7);
  }
  ctx.lineTo(w, horizonY + 2);
  ctx.closePath();
  ctx.fill();

  const nearHillColor = sampleActColor(p, [34, 26, 52], [12, 22, 44], [14, 34, 54], [42, 30, 58]);
  ctx.fillStyle = rgbStr(nearHillColor, 0.96);
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 2);
  const nearOff = t * 26 * travelSpeed;
  for (let x = 0; x <= w; x += 24) {
    const wx = x + nearOff;
    const mh = Math.sin(wx * 0.0034 + 2.1) * 26 + Math.cos(wx * 0.0082) * 12 + 16;
    ctx.lineTo(x, horizonY - Math.max(4, mh) - s.bassSmooth * 4);
  }
  ctx.lineTo(w, horizonY + 2);
  ctx.closePath();
  ctx.fill();

  // 4. Passing Illuminated Coastal Village Lights & Distant Arched Viaduct (with vertical lake reflections!)
  const villageScroll = t * 34 * travelSpeed;
  const villageLights: Array<{ x: number; y: number; size: number; col: RGB }> = [];
  for (let i = 0; i < 24; i++) {
    const lx =
      ((detRand(seed, i + 400) * (w + 400) - villageScroll) % (w + 400) + (w + 400)) % (w + 400) - 200;
    const ly = horizonY - 3 - detRand(seed, i + 425) * 14;
    const size = 2.4 + (i % 3) * 1.2;
    const col: RGB = i % 4 === 0 ? [254, 196, 134] : [255, 236, 182];
    villageLights.push({ x: lx, y: ly, size, col });
  }

  // 5. Mirror Lake Reflecting Sky, Moon & Every Passing Village Light!
  const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  waterGrad.addColorStop(0, rgbStr(skyHor, 0.72));
  waterGrad.addColorStop(0.32, rgbStr(skyMid, 0.9));
  waterGrad.addColorStop(1, rgbStr([6, 10, 22], 0.98));
  ctx.fillStyle = waterGrad;
  ctx.fillRect(-30, horizonY, w + 60, h - horizonY + 30);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // Moonlight dancing path on the water
  for (let row = 0; row < 30; row++) {
    const frac = row / 29;
    const ry = lerp(horizonY + 5, h - 38, frac * frac);
    const halfW = lerp(18, 96, frac) * (0.85 + s.midSmooth * 0.42);
    const wobble = Math.sin(t * 1.8 + row * 0.85) * (7 + s.midSmooth * 16);
    const a = (1 - frac * 0.62) * (0.28 + s.midSmooth * 0.25);
    ctx.strokeStyle = rgbStr(moonTint, a);
    ctx.lineWidth = lerp(1.3, 3.6, frac);
    ctx.beginPath();
    ctx.moveTo(moonX - halfW + wobble, ry);
    ctx.lineTo(moonX + halfW + wobble, ry);
    ctx.stroke();
  }

  // Village lights + shimmering reflections stretching down onto the water surface!
  for (let i = 0; i < villageLights.length; i++) {
    const vl = villageLights[i];
    const glow = 0.6 + 0.4 * Math.sin(t * 1.9 + i * 2.3);
    // Warm house light glow
    const lg = ctx.createRadialGradient(vl.x, vl.y, 0.5, vl.x, vl.y, vl.size * 4.5);
    lg.addColorStop(0, rgbStr(vl.col, 0.9 * glow));
    lg.addColorStop(1, rgbStr(vl.col, 0));
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(vl.x, vl.y, vl.size * 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Elongated liquid reflection on the lake
    const reflLen = 36 + (i % 4) * 18 + s.midSmooth * 24;
    const rg = ctx.createLinearGradient(vl.x, horizonY + 3, vl.x, horizonY + reflLen);
    rg.addColorStop(0, rgbStr(vl.col, 0.42 * glow));
    rg.addColorStop(1, rgbStr(vl.col, 0));
    ctx.strokeStyle = rg;
    ctx.lineWidth = vl.size * 0.9;
    ctx.beginPath();
    ctx.moveTo(vl.x, horizonY + 3);
    ctx.quadraticCurveTo(
      vl.x + Math.sin(t * 2.2 + i) * (4 + s.midSmooth * 7),
      horizonY + reflLen * 0.5,
      vl.x,
      horizonY + reflLen
    );
    ctx.stroke();
  }
  ctx.restore();

  // 6. Gliding Catenary Poles & Graceful Sagging Bezier Cables
  const poleSpacing = 380;
  const poleSpeed = 148 * travelSpeed;
  const shift = (t * poleSpeed) % poleSpacing;
  const poleBaseY = h * 0.86;
  const poleTopY = h * 0.21;

  ctx.strokeStyle = 'rgba(10, 14, 26, 0.58)';
  ctx.lineWidth = 1.7;
  for (const wy of [poleTopY + 18, poleTopY + 46]) {
    ctx.beginPath();
    for (let px = -shift - poleSpacing; px <= w + poleSpacing; px += poleSpacing) {
      const nextX = px + poleSpacing;
      const midX = (px + nextX) * 0.5;
      const sag = wy + 38 + Math.sin(t * 1.4 + px * 0.01) * (1.8 + s.midSmooth * 3);
      ctx.moveTo(px, wy);
      ctx.quadraticCurveTo(midX, sag, nextX, wy);
    }
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(7, 10, 20, 0.88)';
  for (let px = -shift; px <= w + poleSpacing; px += poleSpacing) {
    ctx.fillRect(px - 4.5, poleTopY, 9, poleBaseY - poleTopY + 130);
    ctx.fillRect(px - 24, poleTopY + 14, 48, 4.5);
    ctx.fillRect(px - 15, poleTopY + 42, 30, 3.2);
  }

  // 7. Foreground Dark Embankment, Tall Flowing Grasses & Warm Floating Fireflies!
  ctx.fillStyle = '#060912';
  ctx.beginPath();
  ctx.moveTo(-20, h + 20);
  ctx.lineTo(-20, h * 0.84);
  for (let x = -20; x <= w + 40; x += 48) {
    const wx = x + t * 200 * travelSpeed;
    ctx.lineTo(x, h * 0.84 + Math.sin(wx * 0.008) * 11);
  }
  ctx.lineTo(w + 40, h + 20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(9, 13, 22, 0.94)';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  const grassSpan = w + 180;
  const grassScroll = t * 245 * travelSpeed;
  for (let g = 0; g < 60; g++) {
    const gx = ((detRand(seed, g + 500) * grassSpan - grassScroll) % grassSpan + grassSpan) % grassSpan - 90;
    const gh = 28 + detRand(seed, g + 560) * 60;
    const baseY = h * 0.86 + detRand(seed, g + 620) * 34;
    const bend = 16 + Math.sin(t * 2.4 + g) * (4 + s.midSmooth * 7);
    ctx.beginPath();
    ctx.moveTo(gx, baseY);
    ctx.quadraticCurveTo(gx + bend * 0.5, baseY - gh * 0.55, gx + bend, baseY - gh);
    ctx.stroke();
  }

  // Warm golden fireflies drifting past the tall grasses!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let f = 0; f < 16; f++) {
    const fx =
      ((detRand(seed, f + 660) * (w + 160) - t * (95 + (f % 4) * 28) * travelSpeed) % (w + 160) + (w + 160)) %
        (w + 160) -
      80;
    const fy = h * 0.72 + detRand(seed, f + 680) * h * 0.16 + Math.sin(t * 2.2 + f * 1.9) * 14;
    const pulse = 0.35 + 0.65 * Math.sin(t * 3.1 + f * 2.7);
    const fr = 10 + s.highSmooth * 7;
    const fg = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, fr);
    fg.addColorStop(0, rgbStr([255, 248, 196], (0.7 + s.highSmooth * 0.25) * pulse));
    fg.addColorStop(1, rgbStr([253, 186, 116], 0));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 8. Sensory Train-Window Glass Layer: Glistening Raindrops + Soft Passing Warm Station Glint!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let d = 0; d < 36; d++) {
    const dx = ((detRand(seed, d + 700) * w - t * (16 + (d % 4) * 6) * travelSpeed) % w + w) % w;
    const dy = ((detRand(seed, d + 740) * h + t * (18 + (d % 3) * 8) * travelSpeed) % h + h) % h;
    const dr = 1.6 + detRand(seed, d + 780) * 2.6;
    const glint = 0.3 + 0.7 * Math.sin(t * 2.1 + d * 2.4);
    const da = (0.22 + s.highSmooth * 0.48) * glint;

    // Tiny soft halo around each lit droplet
    const dg = ctx.createRadialGradient(dx, dy, 0.5, dx, dy, dr * 4.5);
    dg.addColorStop(0, rgbStr(moonTint, da));
    dg.addColorStop(1, rgbStr(moonTint, 0));
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(dx, dy, dr * 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgbStr([255, 255, 255], da * 0.85);
    ctx.beginPath();
    ctx.ellipse(dx, dy, dr * 0.7, dr * 1.35, -0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Occasional warm amber cabin/station light reflection gliding gently across the glass
  const stationCycle = (t * 0.14) % 1;
  if (stationCycle < 0.26) {
    const u = stationCycle / 0.26;
    const gx = lerp(w + 180, -180, u);
    const fade = Math.sin(u * Math.PI) * 0.12;
    const sg = ctx.createLinearGradient(gx - 120, 0, gx + 120, h);
    sg.addColorStop(0, 'rgba(255, 214, 150, 0)');
    sg.addColorStop(0.5, `rgba(255, 214, 150, ${fade.toFixed(3)})`);
    sg.addColorStop(1, 'rgba(255, 214, 150, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(gx - 180, 0, 360, h);
  }
  ctx.restore();

  // Warm intimate depth-of-field bokeh near the window glass
  drawForegroundBokeh(ctx, w, h, 0.55, [255, 212, 160], s.highSmooth, s.midSmooth, t, seed + 390, 10);

  ctx.restore();
}

// ============================================================================
// SUBTLE CINEMA FINISH (SOFT VIGNETTE, DELICATE AUDIO RIBBON, LETTERBOX)
// Zero text over the video!
// ============================================================================
function drawCinemaFinish(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ClipDrawState,
  world: StoryHeroDef
): void {
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.34, w * 0.5, h * 0.5, w * 0.76);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(4, 7, 16, 0.46)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const barH = s.cinemascope ? 44 : 0;

  const waveY = h - barH - 22;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = world.accentHex;
  ctx.globalAlpha = 0.18 + s.energySmooth * 0.32;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const marginX = 72;
  const spanW = w - marginX * 2;
  const wave = s.waveform;
  if (wave && wave.length > 2) {
    for (let i = 0; i < wave.length; i++) {
      const f = i / (wave.length - 1);
      const env = Math.sin(f * Math.PI);
      const x = marginX + f * spanW;
      const amp = Math.max(-1, Math.min(1, wave[i] * 2.1)) * 18 * env;
      const y = waveY - amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    ctx.moveTo(marginX, waveY);
    ctx.lineTo(marginX + spanW, waveY);
  }
  ctx.stroke();
  ctx.restore();

  if (barH > 0) {
    ctx.fillStyle = '#03050A';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }
}

// ============================================================================
// MAIN ENTRY POINT — RENDERS 60 FPS SENSORY NARRATIVE CANVAS FRAME
// ============================================================================
export function drawClipFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: ClipDrawState,
  blueprint: SongStoryBlueprint,
  worldIndex: number
): void {
  const world =
    STORY_HEROES[((worldIndex % STORY_HEROES.length) + STORY_HEROES.length) % STORY_HEROES.length];

  ctx.fillStyle = '#050814';
  ctx.fillRect(0, 0, w, h);

  switch (world.id) {
    case 'sky':
      drawWorldSky(ctx, w, h, state, blueprint.songSeed);
      break;
    case 'sketchbook':
      drawWorldSketchbook(ctx, w, h, state, blueprint.songSeed);
      break;
    case 'archipelago':
      drawWorldArchipelago(ctx, w, h, state, blueprint.songSeed);
      break;
    case 'nighttrain':
      drawWorldNightTrain(ctx, w, h, state, blueprint.songSeed);
      break;
  }

  drawCinemaFinish(ctx, w, h, state, world);
}
