// ============================================================================
// 60 FPS DREAMLIKE LIVE2D ELASTIC-MESH & MIRROR-WATER ENGINE — « RÊVE DE PARIS »
// Uses 6 ultra-high-resolution (1024×1024) single-frame Studio Ghibli / Makoto Shinkai
// hero paintings — ZERO choppy 4-frame sprite swapping, ZERO ghosting!
// Brought to life at locked 60.0 FPS via border-sampled chroma matting + spill
// decontamination, 36-strip Live2D elastic cloth/breathing/wind wave deformation,
// real-time liquid water reflections, gliding flight wakes & dreamy light particles.
// ============================================================================

import heroAct1PianoUrl from '../assets/images/hero_act1_leo_piano_1798408185203.jpg';
import heroAct2BalloonUrl from '../assets/images/hero_act2_balloon_full_1798408222433.jpg';
import heroAct3SkiffUrl from '../assets/images/hero_act3_skiff_full_1798408222955.jpg';
import heroAct4ClaraUrl from '../assets/images/hero_act4_clara_umbrella_1798408188836.jpg';
import heroAct5BoatUrl from '../assets/images/hero_act5_lantern_boat_1798408189704.jpg';
import heroAct6DuetUrl from '../assets/images/hero_act6_duet_stage_1798408190187.jpg';

export interface CharacterAnimState {
  timeSec: number;
  localProgress: number; // 0..1 across current act
  bpm: number;
  step: number; // 0..15
  kickEnv: number; // 0..1
  snareEnv: number; // 0..1
  melodyEnv: number; // 0..1
  chordEnv: number; // 0..1
  audioEnergy: number; // 0..1
  pitchNorm: number; // 0..1
  isPlaying: boolean;
}

interface ProcessedHeroCel {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
}

interface HeroAssetConfig {
  id: string;
  url: string;
  // Remove bright chroma-green pockets enclosed by rigging/ropes/arms
  removeInteriorBrightGreen: boolean;
  // Gentle feather margin on bottom edge if subject touches lower frame border
  softBottomFeatherPx?: number;
}

const HERO_ASSET_CONFIGS: HeroAssetConfig[] = [
  { id: 'act1_piano', url: heroAct1PianoUrl, removeInteriorBrightGreen: true },
  { id: 'act2_balloon', url: heroAct2BalloonUrl, removeInteriorBrightGreen: true },
  { id: 'act3_skiff', url: heroAct3SkiffUrl, removeInteriorBrightGreen: true },
  { id: 'act4_clara', url: heroAct4ClaraUrl, removeInteriorBrightGreen: true },
  { id: 'act5_boat', url: heroAct5BoatUrl, removeInteriorBrightGreen: false },
  {
    id: 'act6_duet',
    url: heroAct6DuetUrl,
    removeInteriorBrightGreen: true,
    softBottomFeatherPx: 26,
  },
];

const processedHeroes = new Map<string, ProcessedHeroCel>();
const loadingHeroes = new Set<string>();

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ============================================================================
// BORDER-SAMPLED FLOOD-FILL CHROMA MATTING + SPILL DECONTAMINATION
// Preserves warm glows, interior foliage & crisp anime ink lines with ZERO green halo!
// ============================================================================
function processHeroImage(
  img: HTMLImageElement,
  cfg: HeroAssetConfig
): ProcessedHeroCel | null {
  if (typeof document === 'undefined') return null;

  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  if (sw < 16 || sh < 16) return null;

  const tmp = document.createElement('canvas');
  tmp.width = sw;
  tmp.height = sh;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tctx) return null;

  tctx.drawImage(img, 0, 0, sw, sh);
  const imgData = tctx.getImageData(0, 0, sw, sh);
  const d = imgData.data;

  // Sample outer corners to detect exact backdrop green (#00FF00 or studio green #2CA858)
  const bgR = d[0];
  const bgG = d[1];
  const bgB = d[2];
  const bgGreenExcess = bgG - Math.max(bgR, bgB);
  const isNeonScreen = bgGreenExcess > 150;

  // 1) Exterior BFS flood-fill from image border (only removes background connected to outside!)
  const total = sw * sh;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isBackgroundLike = (idx4: number): boolean => {
    const r = d[idx4];
    const g = d[idx4 + 1];
    const b = d[idx4 + 2];
    const maxRB = r > b ? r : b;
    const gEx = g - maxRB;

    if (isNeonScreen) {
      return gEx > 48 && g > 85;
    }
    // Studio medium green (e.g. #2CA858 in Act 5 boat)
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    const distSq = dr * dr + dg * dg + db * db;
    return distSq < 3400 || (gEx > 36 && g > 95 && distSq < 7500);
  };

  const tryPush = (px: number, py: number) => {
    const p = py * sw + px;
    if (isBg[p]) return;
    if (isBackgroundLike(p * 4)) {
      isBg[p] = 1;
      queue[qTail++] = p;
    }
  };

  for (let x = 0; x < sw; x++) {
    tryPush(x, 0);
    tryPush(x, sh - 1);
  }
  for (let y = 0; y < sh; y++) {
    tryPush(0, y);
    tryPush(sw - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const px = p % sw;
    const py = (p - px) / sw;
    if (px > 0) tryPush(px - 1, py);
    if (px < sw - 1) tryPush(px + 1, py);
    if (py > 0) tryPush(px, py - 1);
    if (py < sh - 1) tryPush(px, py + 1);
  }

  // 2) Also remove vivid neon #00FF00 interior gaps (between rigging ropes, arms, guitar neck)
  // while NEVER touching darker olive/forest potted plants or warm sails!
  if (cfg.removeInteriorBrightGreen && isNeonScreen) {
    for (let p = 0; p < total; p++) {
      if (isBg[p]) continue;
      const i = p * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxRB = r > b ? r : b;
      const gEx = g - maxRB;
      if (gEx > 92 && g > 145) {
        isBg[p] = 1;
      }
    }
  }

  // 3) Apply alpha matting + 1px anti-aliased edge feather + green spill decontamination
  let minX = sw;
  let minY = sh;
  let maxX = 0;
  let maxY = 0;
  let hasOpaque = false;

  for (let y = 0; y < sh; y++) {
    const rowOff = y * sw;
    for (let x = 0; x < sw; x++) {
      const p = rowOff + x;
      const i = p * 4;
      if (isBg[p]) {
        d[i + 3] = 0;
        continue;
      }

      // Check if adjacent to a keyed background pixel for smooth edge feather & despill
      const touchesBg =
        (x > 0 && isBg[p - 1] === 1) ||
        (x < sw - 1 && isBg[p + 1] === 1) ||
        (y > 0 && isBg[p - sw] === 1) ||
        (y < sh - 1 && isBg[p + sw] === 1);

      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxRB = r > b ? r : b;
      const gEx = g - maxRB;

      if (touchesBg && gEx > 12) {
        const feather = clamp01(1 - (gEx - 12) / (isNeonScreen ? 52 : 34));
        d[i + 3] = Math.round(255 * feather);
        d[i + 1] = Math.min(g, Math.round(maxRB * 0.96 + 4));
      } else if (gEx > 14 && (touchesBg || (isNeonScreen && gEx > 32 && g > 105))) {
        // Gentle green spill suppression along JPEG boundary edges
        d[i + 1] = Math.min(g, Math.round(maxRB + 8));
      }

      if (d[i + 3] > 32) {
        hasOpaque = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Optional silky bottom-edge fade if hero naturally extends to lower frame edge
  if (cfg.softBottomFeatherPx && cfg.softBottomFeatherPx > 0) {
    const fpx = cfg.softBottomFeatherPx;
    const startY = Math.max(0, sh - fpx);
    for (let y = startY; y < sh; y++) {
      const fade = clamp01((sh - 1 - y) / fpx);
      const smoothFade = fade * fade * (3 - 2 * fade);
      const rowOff = y * sw * 4;
      for (let x = 0; x < sw; x++) {
        const i = rowOff + x * 4;
        d[i + 3] = Math.round(d[i + 3] * smoothFade);
      }
    }
  }

  if (!hasOpaque || maxX <= minX || maxY <= minY) return null;

  tctx.putImageData(imgData, 0, 0);

  const margin = 3;
  const cx0 = Math.max(0, minX - margin);
  const cy0 = Math.max(0, minY - margin);
  const cw = Math.min(sw - cx0, maxX - minX + 1 + margin * 2);
  const ch = Math.min(sh - cy0, maxY - minY + 1 + margin * 2);

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (!octx) return null;
  octx.drawImage(tmp, cx0, cy0, cw, ch, 0, 0, cw, ch);

  return {
    canvas: out,
    w: cw,
    h: ch,
    anchorX: cw * 0.5,
    anchorY: ch - margin,
  };
}

export function preloadCharacterSheets(): void {
  if (typeof Image === 'undefined') return;

  for (const cfg of HERO_ASSET_CONFIGS) {
    if (processedHeroes.has(cfg.id) || loadingHeroes.has(cfg.id)) continue;
    loadingHeroes.add(cfg.id);

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const cel = processHeroImage(img, cfg);
      if (cel) processedHeroes.set(cfg.id, cel);
      loadingHeroes.delete(cfg.id);
    };
    img.onerror = () => {
      loadingHeroes.delete(cfg.id);
    };
    img.src = cfg.url;
  }
}

function getHeroCel(id: string): ProcessedHeroCel | null {
  return processedHeroes.get(id) ?? null;
}

// ============================================================================
// 60 FPS LIVE2D ELASTIC STRIP-MESH RENDERER (ZERO SACCADES, SILKY FLOW!)
// ============================================================================
interface LivingHeroOptions {
  x: number;
  y: number;
  targetHeight: number;
  flipX?: boolean;
  rotateRad?: number;
  // Subtle organic breathing scale pulse
  breathAmp?: number;
  breathSpeed?: number;
  // Continuous Live2D elastic horizontal wind/sway wave along height
  waveAmpPx?: number;
  waveSpeed?: number;
  waveCycles?: number;
  // 0 = anchored at bottom (feet/hull solid, top/hair sways),
  // 1 = anchored at top (balloon canopy solid, basket/ribbons sway!)
  wavePinMode?: 'bottom' | 'top' | 'middle';
  alpha?: number;
  sceneFilter?: string;
}

function drawLivingHero(
  ctx: CanvasRenderingContext2D,
  cel: ProcessedHeroCel | null,
  timeSec: number,
  opt: LivingHeroOptions
): void {
  if (!cel) return;

  const baseScale = opt.targetHeight / Math.max(1, cel.h);
  const breath =
    opt.breathAmp && opt.breathAmp > 0
      ? Math.sin(timeSec * (opt.breathSpeed ?? 1.5)) * opt.breathAmp
      : 0;

  const sx = baseScale * (1 - breath * 0.35) * (opt.flipX ? -1 : 1);
  const sy = baseScale * (1 + breath);

  ctx.save();
  if (opt.alpha !== undefined) ctx.globalAlpha *= opt.alpha;
  ctx.translate(opt.x, opt.y);
  if (opt.rotateRad) ctx.rotate(opt.rotateRad);
  ctx.scale(sx, sy);

  if (opt.sceneFilter) {
    const prev = ctx.filter && ctx.filter !== 'none' ? `${ctx.filter} ` : '';
    ctx.filter = `${prev}${opt.sceneFilter}`;
  }

  const waveAmp = opt.waveAmpPx ?? 0;
  if (waveAmp <= 0.1) {
    ctx.drawImage(cel.canvas, -cel.anchorX, -cel.anchorY, cel.w, cel.h);
  } else {
    // Seamless 36-strip Live2D elastic wave mesh (1px overlap prevents any hairline seams!)
    const strips = 36;
    const stripH = cel.h / strips;
    const speed = opt.waveSpeed ?? 1.8;
    const cycles = opt.waveCycles ?? 2.6;
    const pinMode = opt.wavePinMode ?? 'bottom';
    const localAmp = waveAmp / Math.max(0.25, baseScale);

    for (let i = 0; i < strips; i++) {
      const sy0 = i * stripH;
      const sh = i === strips - 1 ? cel.h - sy0 : stripH + 1.2;
      const normY = (i + 0.5) / strips; // 0 = top, 1 = bottom

      let weight: number;
      if (pinMode === 'top') {
        weight = normY * normY;
      } else if (pinMode === 'middle') {
        weight = Math.sin(normY * Math.PI);
      } else {
        // Anchored solidly at feet/hull (normY = 1), gracefully mobile toward upper body/hair
        const inv = 1 - normY;
        weight = inv * inv;
      }

      const dx = Math.sin(timeSec * speed - normY * cycles) * localAmp * weight;
      ctx.drawImage(
        cel.canvas,
        0,
        sy0,
        cel.w,
        sh,
        -cel.anchorX + dx,
        -cel.anchorY + sy0,
        cel.w,
        sh
      );
    }
  }

  ctx.restore();
}

// Live 60fps rippling liquid-water reflection beneath boats & wet surfaces!
function drawWaterReflection(
  ctx: CanvasRenderingContext2D,
  cel: ProcessedHeroCel | null,
  timeSec: number,
  x: number,
  waterY: number,
  targetHeight: number,
  flipX: boolean,
  alpha = 0.34,
  squashY = 0.58
): void {
  if (!cel) return;
  const baseScale = targetHeight / Math.max(1, cel.h);
  const drawW = cel.w * baseScale;
  const drawH = cel.h * baseScale * squashY;

  ctx.save();
  ctx.translate(x, waterY);
  if (flipX) ctx.scale(-1, 1);

  const strips = 26;
  const srcStripH = cel.h / strips;
  const dstStripH = drawH / strips;

  for (let i = 0; i < strips; i++) {
    // Reflect from bottom of object (near waterline) downward into deeper water
    const srcY = cel.h - (i + 1) * srcStripH;
    const depthFrac = i / strips; // 0 right at waterline -> 1 deeper reflection
    const fade = alpha * Math.pow(1 - depthFrac, 1.35);
    if (fade <= 0.01) continue;

    const rippleX =
      Math.sin(timeSec * 3.1 + depthFrac * 16) * (2.5 + depthFrac * 11) +
      Math.cos(timeSec * 2.2 - depthFrac * 10) * (1.5 + depthFrac * 5);

    ctx.globalAlpha = fade;
    ctx.drawImage(
      cel.canvas,
      0,
      Math.max(0, srcY),
      cel.w,
      srcStripH + 1,
      -drawW * 0.5 + rippleX,
      i * dstStripH,
      drawW,
      dstStripH + 0.8
    );
  }
  ctx.restore();
}

function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.42
): void {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, rx * 0.1, x, y, rx);
  g.addColorStop(0, `rgba(6, 8, 18, ${alpha})`);
  g.addColorStop(0.65, `rgba(6, 8, 18, ${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(6, 8, 18, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Dreamy glowing golden musical notes & stardust floating upward smoothly at 60fps
function drawDreamMusicStream(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  timeSec: number,
  energy: number,
  color: string,
  count = 7,
  driftX = 48,
  riseH = 140
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const glyphs = ['♪', '♫', '✦', '♪', '✧'];
  for (let i = 0; i < count; i++) {
    const phase = (timeSec * 0.34 + i / count) % 1;
    const alpha = Math.sin(phase * Math.PI) * (0.42 + energy * 0.48);
    const x = originX + Math.sin(phase * 4.5 + i * 1.9) * 32 + phase * driftX;
    const y = originY - phase * riseH;
    const sz = 14 + (i % 3) * 5;

    ctx.globalAlpha = alpha * 0.45;
    const g = ctx.createRadialGradient(x, y, 1, x, y, sz * 1.6);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, sz * 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.font = `700 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#FFFBEB';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyphs[i % glyphs.length], x, y);
  }
  ctx.restore();
}

// ============================================================================
// ACT 1: « LE RÉVEIL DES ÉTOILES » — LÉO AU PIANO DANS L'ATELIER À L'AUBE
// Ultra-detailed single cel with continuous 60fps Live2D breathing & golden stardust!
// ============================================================================
export function drawAct1LeoPiano(
  ctx: CanvasRenderingContext2D,
  s: CharacterAnimState,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const cel = getHeroCel('act1_piano');
  const swayRot = Math.sin(s.timeSec * 1.15) * 0.016;
  const breathY = Math.sin(s.timeSec * 1.8) * 2.0;

  drawContactShadow(ctx, 490, 616, 62, 13, 0.36);

  // Already facing LEFT naturally toward the upright piano keys!
  drawLivingHero(ctx, cel, s.timeSec, {
    x: 492,
    y: 620 + breathY,
    targetHeight: 332,
    rotateRad: swayRot,
    breathAmp: 0.01,
    breathSpeed: 1.5,
    waveAmpPx: 3.2,
    waveSpeed: 1.7,
    waveCycles: 2.2,
    wavePinMode: 'bottom',
    sceneFilter: 'brightness(1.03) sepia(0.06) saturate(1.05)',
  });

  // Soft sunlit shimmer & golden musical notes rising from the piano keys into the sunbeams!
  const keyX = 408 + Math.sin(s.timeSec * 1.3) * 24;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const glowR = 62 + s.audioEnergy * 34;
  const kg = ctx.createRadialGradient(keyX, 424, 4, keyX, 424, glowR);
  kg.addColorStop(0, `rgba(254, 240, 138, ${0.32 + s.audioEnergy * 0.34})`);
  kg.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = kg;
  ctx.beginPath();
  ctx.arc(keyX, 424, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawDreamMusicStream(ctx, keyX, 412, s.timeSec, s.audioEnergy, '#FDE047', 7, 56, 155);

  ctx.restore();
}

// ============================================================================
// ACT 2: « LA VALSE DES NUAGES » — LA MONTGOLFIÈRE ENCHANTÉE AU-DESSUS DE PARIS
// 100% continuous 60fps floating buoyancy across the golden Parisian sky!
// ============================================================================
export function drawAct2LeoRooftopRun(
  ctx: CanvasRenderingContext2D,
  s: CharacterAnimState,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const p = clamp01(s.localProgress);
  const cel = getHeroCel('act2_balloon');

  // Silky effortless flight across the bright sunlit Parisian sky!
  const x = lerp(240, 990, p);
  const y = lerp(420, 355, p) + Math.sin(s.timeSec * 1.25) * 18;
  const tilt = Math.sin(s.timeSec * 0.95) * 0.035;

  // Warm glowing amber burner halo breathing gently inside the silk canopy!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const flamePulse = 0.42 + Math.sin(s.timeSec * 3.4) * 0.1 + s.audioEnergy * 0.25;
  const fg = ctx.createRadialGradient(x, y - 150, 8, x, y - 150, 96);
  fg.addColorStop(0, `rgba(254, 240, 138, ${flamePulse})`);
  fg.addColorStop(0.5, `rgba(251, 146, 60, ${flamePulse * 0.45})`);
  fg.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(x, y - 150, 96, 0, Math.PI * 2);
  ctx.fill();

  // Delicate trailing stream of golden stardust drifting softly behind the balloon basket
  for (let i = 0; i < 14; i++) {
    const t = (s.timeSec * 0.45 + i / 14) % 1;
    const sx = x - 26 - t * 240;
    const sy = y - 65 + Math.sin(t * 6 + i) * 26 + t * 18;
    const sa = Math.sin(t * Math.PI) * (0.48 + s.audioEnergy * 0.35);
    const sr = 2.5 + (i % 3) * 1.8;
    const sg = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, sr * 4);
    sg.addColorStop(0, `rgba(255, 250, 210, ${sa})`);
    sg.addColorStop(1, 'rgba(255, 250, 210, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawLivingHero(ctx, cel, s.timeSec, {
    x,
    y,
    targetHeight: 342,
    rotateRad: tilt,
    breathAmp: 0.008,
    breathSpeed: 1.3,
    waveAmpPx: 6.5,
    waveSpeed: 2.1,
    waveCycles: 2.8,
    wavePinMode: 'top', // Silk dome stable, ribbons & basket gently sway in the breeze!
    sceneFilter: 'brightness(1.03) saturate(1.06)',
  });

  ctx.restore();
}

// ============================================================================
// ACT 3: « LE VAISSEAU DU CRÉPUSCULE » — LE NAVIRE AILÉ DANS LE CIEL D'OR
// Pure Miyazaki / Makoto Shinkai dreamy flight across the blazing sunset!
// ============================================================================
export function drawAct3LeoSunsetLeap(
  ctx: CanvasRenderingContext2D,
  s: CharacterAnimState,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const p = clamp01(s.localProgress);
  const cel = getHeroCel('act3_skiff');

  // Sweeping graceful ascent across the blazing amber sunset skyline!
  const x = lerp(225, 1025, p);
  const y = lerp(455, 365, p) - Math.sin(p * Math.PI) * 58 + Math.sin(s.timeSec * 1.4) * 11;
  const tilt = -0.04 + Math.cos(p * Math.PI) * -0.03 + Math.sin(s.timeSec * 1.1) * 0.018;

  // Flowing river of liquid-gold stardust & glowing musical ribbon trailing behind the winged ship!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const wakeGrad = ctx.createLinearGradient(x - 360, y - 80, x - 30, y - 95);
  wakeGrad.addColorStop(0, 'rgba(251, 146, 60, 0)');
  wakeGrad.addColorStop(0.6, `rgba(253, 186, 116, ${0.26 + s.audioEnergy * 0.22})`);
  wakeGrad.addColorStop(1, `rgba(254, 240, 138, ${0.52 + s.audioEnergy * 0.28})`);
  ctx.strokeStyle = wakeGrad;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 45, y - 92);
  ctx.quadraticCurveTo(x - 190, y - 72 + Math.sin(s.timeSec * 2) * 18, x - 370, y - 48);
  ctx.stroke();

  // Golden wing-shimmer sparks drifting backward from the gossamer wings
  for (let i = 0; i < 20; i++) {
    const t = (s.timeSec * 0.62 + i / 20) % 1;
    const sx = x - 60 - t * 320;
    const sy = y - 110 + Math.sin(t * 7 + i * 1.7) * 38 + t * 28;
    const sa = Math.sin(t * Math.PI) * (0.55 + s.audioEnergy * 0.35);
    const sr = 2 + (i % 3) * 1.8;
    const sg = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, sr * 4.2);
    sg.addColorStop(0, `rgba(254, 243, 199, ${sa})`);
    sg.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Molten golden sunset backlight halo behind the gossamer sails
  const halo = ctx.createRadialGradient(x, y - 140, 18, x, y - 140, 175);
  halo.addColorStop(0, 'rgba(254, 215, 170, 0.32)');
  halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y - 140, 175, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawLivingHero(ctx, cel, s.timeSec, {
    x,
    y,
    targetHeight: 318,
    rotateRad: tilt,
    breathAmp: 0.01,
    breathSpeed: 1.6,
    waveAmpPx: 5.5,
    waveSpeed: 2.3,
    waveCycles: 3.1,
    wavePinMode: 'bottom', // Hull sails smoothly while sails, scarf & hair billow softly!
    sceneFilter: 'brightness(0.96) contrast(1.06) sepia(0.16) saturate(1.14)',
  });

  ctx.restore();
}

// ============================================================================
// ACT 4: « LA PLUIE DE LUMIÈRES » — CLARA SOUS SON PARAPLUIE ROUGE
// Pure Makoto Shinkai *Garden of Words* poetic serenity with wet reflection & splashes!
// ============================================================================
export function drawAct4ClaraRain(
  ctx: CanvasRenderingContext2D,
  s: CharacterAnimState,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const cel = getHeroCel('act4_clara');
  const claraX = 615;
  const claraY = 636;
  const gentleSway = Math.sin(s.timeSec * 1.1) * 0.012;

  // Real-time 60fps rippling wet-flagstone reflection directly beneath Clara's boots & crimson umbrella!
  drawWaterReflection(ctx, cel, s.timeSec, claraX, claraY + 2, 342, true, 0.26, 0.44);
  drawContactShadow(ctx, claraX, claraY + 3, 52, 12, 0.48);

  // Flip horizontally so Clara gazes serenely LEFT toward the glowing rainy Parisian skyline!
  drawLivingHero(ctx, cel, s.timeSec, {
    x: claraX,
    y: claraY,
    targetHeight: 342,
    flipX: true,
    rotateRad: gentleSway,
    breathAmp: 0.008,
    breathSpeed: 1.35,
    waveAmpPx: 4.2,
    waveSpeed: 1.9,
    waveCycles: 2.6,
    wavePinMode: 'bottom', // Boots grounded on wet stones, coat hem & hair ripple softly in breeze!
    sceneFilter: 'brightness(0.88) contrast(1.05) saturate(0.96) hue-rotate(-5deg)',
  });

  // Delicate animated raindrop splash arcs bouncing softly off Clara's crimson umbrella canopy!
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 1.6;
  const umbTopY = claraY - 314;
  for (let d = 0; d < 7; d++) {
    const cyc = (s.timeSec * 2.5 + d * 0.31) % 1;
    const dx = claraX - 64 + d * 22;
    const dy = umbTopY + Math.abs(d - 3) * 4.5;
    const spR = 3 + cyc * 10;
    ctx.globalAlpha = (1 - cyc) * 0.8;
    ctx.beginPath();
    ctx.arc(dx, dy - cyc * 7, spR, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();

  // Flowing golden ribbon of Léo's melody drifting poetically across the twilight clouds above Clara!
  drawDreamMusicStream(ctx, claraX - 185, claraY - 305, s.timeSec, s.audioEnergy, '#FDE047', 6, 75, 110);

  ctx.restore();
}

// ============================================================================
// ACT 5: « LA BARQUE DES LANTERNES » — GLISSE SUR LA SEINE ÉTOILÉE FACE À LA TOUR EIFFEL
// 100% fluid 60fps boat glide + live shimmering liquid-water reflection + rising lantern!
// ============================================================================
export function drawAct5LanternReunion(
  ctx: CanvasRenderingContext2D,
  s: CharacterAnimState,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const p = clamp01(s.localProgress);
  const cel = getHeroCel('act5_boat');

  // Serene continuous boat glide across the mirror-still starry Seine!
  const boatX = lerp(360, 740, p);
  const waterY = 552 + Math.sin(s.timeSec * 1.35) * 4.5;
  const boatTilt = Math.sin(s.timeSec * 1.1) * 0.018;

  // 1) Live 60fps shimmering inverted mirror-water reflection on the starry Seine!
  drawWaterReflection(ctx, cel, s.timeSec, boatX, waterY - 8, 250, false, 0.36, 0.62);

  // 2) Delicate glowing golden & moonlight water ripples radiating softly from the gliding hull!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let r = 0; r < 5; r++) {
    const cyc = (s.timeSec * 0.42 + r * 0.2) % 1;
    const rx = 118 + cyc * 140;
    const ry = 10 + cyc * 22;
    const ra = (1 - cyc) * (0.34 + s.audioEnergy * 0.2);
    ctx.strokeStyle = r % 2 === 0 ? `rgba(253, 224, 71, ${ra})` : `rgba(147, 197, 253, ${ra})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(boatX - cyc * 45, waterY - 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm golden lantern radiance dancing softly on Léo, Clara & the water surface!
  const lanternGlowR = 140 + Math.sin(s.timeSec * 2.4) * 14 + s.audioEnergy * 28;
  const lg = ctx.createRadialGradient(boatX, waterY - 120, 8, boatX, waterY - 120, lanternGlowR);
  lg.addColorStop(0, 'rgba(254, 249, 195, 0.52)');
  lg.addColorStop(0.45, 'rgba(251, 146, 60, 0.2)');
  lg.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(boatX, waterY - 120, lanternGlowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3) The enchanted wooden rowboat with Léo & Clara gently breathing in the starlight!
  drawLivingHero(ctx, cel, s.timeSec, {
    x: boatX,
    y: waterY,
    targetHeight: 250,
    rotateRad: boatTilt,
    breathAmp: 0.007,
    breathSpeed: 1.35,
    waveAmpPx: 2.2,
    waveSpeed: 1.6,
    waveCycles: 2.0,
    wavePinMode: 'bottom',
    sceneFilter: 'brightness(0.95) contrast(1.05) sepia(0.08) saturate(1.1)',
  });

  // 4) Gentle glowing wish lantern drifting upward from their boat into the Milky Way!
  const wishCycle = (s.timeSec * 0.14) % 1;
  const wx = boatX + Math.sin(wishCycle * 4.5) * 28 + wishCycle * 65;
  const wy = lerp(waterY - 155, 110, wishCycle);
  const wa = Math.sin(wishCycle * Math.PI);
  const wScale = lerp(0.95, 0.55, wishCycle);
  if (wa > 0.02) {
    ctx.save();
    ctx.globalAlpha *= wa;
    ctx.globalCompositeOperation = 'screen';
    const wGlow = ctx.createRadialGradient(wx, wy, 3, wx, wy, 58 * wScale);
    wGlow.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
    wGlow.addColorStop(0.45, 'rgba(251, 146, 60, 0.42)');
    wGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = wGlow;
    ctx.beginPath();
    ctx.arc(wx, wy, 58 * wScale, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.roundRect(wx - 12 * wScale, wy - 17 * wScale, 24 * wScale, 34 * wScale, 8 * wScale);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// ACT 6: « LA SYMPHONIE DES ÉTOILES » — GRAND CONCERT FINAL EN DUO
// Ultra-defined single studio duet painting breathing fluidly at 60fps under aurora & fireworks!
// ============================================================================
export function drawAct6ConcertDuet(
  ctx: CanvasRenderingContext2D,
  s: CharacterAnimState,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const cel = getHeroCel('act6_duet');
  const stageX = 640;
  const stageY = 678;
  const gentleGroove = Math.sin(s.timeSec * 1.45) * 0.014;

  // Warm golden & celestial sapphire spotlight glow embracing the duet on the rooftop stage!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const spotA = ctx.createRadialGradient(stageX - 88, stageY - 16, 12, stageX - 88, stageY - 16, 140);
  spotA.addColorStop(0, `rgba(253, 224, 71, ${0.28 + s.audioEnergy * 0.22})`);
  spotA.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = spotA;
  ctx.beginPath();
  ctx.ellipse(stageX - 88, stageY - 16, 140, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  const spotB = ctx.createRadialGradient(stageX + 94, stageY - 16, 12, stageX + 94, stageY - 16, 140);
  spotB.addColorStop(0, `rgba(125, 211, 252, ${0.25 + s.audioEnergy * 0.22})`);
  spotB.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = spotB;
  ctx.beginPath();
  ctx.ellipse(stageX + 94, stageY - 16, 140, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawLivingHero(ctx, cel, s.timeSec, {
    x: stageX,
    y: stageY,
    targetHeight: 342,
    rotateRad: gentleGroove,
    breathAmp: 0.009,
    breathSpeed: 1.5,
    waveAmpPx: 4.8,
    waveSpeed: 1.95,
    waveCycles: 2.8,
    wavePinMode: 'bottom', // Boots grounded, coats, red scarf & hair ripple smoothly in night breeze!
    sceneFilter: 'brightness(0.96) contrast(1.05) sepia(0.06) saturate(1.08)',
  });

  // Twin luminous ribbons of golden guitar notes & sapphire violin notes spiraling toward the stars!
  drawDreamMusicStream(ctx, stageX - 82, stageY - 205, s.timeSec, s.audioEnergy, '#FDE047', 6, -34, 155);
  drawDreamMusicStream(ctx, stageX + 92, stageY - 215, s.timeSec + 0.5, s.audioEnergy, '#7DD3FC', 6, 38, 165);

  ctx.restore();
}
