import { LooperNoteEvent, SectionId } from '../types/music';

export type MarbleObstacleType =
  | 'pad'
  | 'vertical_wall'
  | 'horizontal_key'
  | 'pinball'
  | 'gong'
  | 'prism'
  | 'bell'
  | 'trampoline'
  | 'spinner'
  | 'drop_gate';

export type SegmentMotion = 'roll_rail' | 'bounce' | 'fall' | 'halfpipe';

export interface MarbleNoteHit {
  index: number;
  timeSec: number; // exact musical timestamp within one song cycle [0..cycleDurationSec)
  stepInBar: number;
  pitchNorm: number; // 0 (low) .. 1 (high)
  kind: 'melody' | 'chord' | 'drum' | 'bass';
  obstacle: MarbleObstacleType;
  // Computed 2D world coordinates in cycle-local space (absolute world = cycleOrigin + local)
  x: number;
  y: number;
  // Unit surface normal pointing from obstacle surface toward marble
  nx: number;
  ny: number;
  // Segment physics leaving this hit toward the next hit
  motion: SegmentMotion;
  dtToNext: number;
  nextX: number;
  nextY: number;
  vxOut: number;
  vyOut: number;
  effG: number;
  // Optional Bezier control point for curved half-pipe / quarter-pipe ramps
  ctrlX: number;
  ctrlY: number;
  railStyle: 'chrome' | 'glass' | 'wood';
}

interface RawNoteStep {
  globalStep: number;
  stepInBar: number;
  pitchNorm: number;
  kind: MarbleNoteHit['kind'];
  timeSec: number;
}

interface CyclePointSpec {
  x: number;
  y: number;
  motionToNext: SegmentMotion;
  obstacleHint: MarbleObstacleType;
  railStyle: 'chrome' | 'glass' | 'wood';
}

export interface MarbleCourse {
  cycleDurationSec: number;
  cycleDescentPx: number;
  gravity: number;
  canvasWidth: number;
  seed: number;
  rawSteps: RawNoteStep[];
  cycleCache: Map<number, MarbleNoteHit[]>;
}

export interface MarbleDrawInput {
  songTimeSec: number; // continuous silky 60fps clock synchronized to music
  timeSec: number; // ambient visual clock
  bpm: number;
  bassSmooth: number;
  midSmooth: number;
  highSmooth: number;
  energySmooth: number;
  waveform: Float32Array | null;
  isPlaying: boolean;
  cinemascope: boolean;
}

// Calm, unhurried cinema physics — slow enough to savor every roll, bounce & vertical fall!
const GRAVITY = 640; // Dreamy, weighty gravity (px/s^2)
const AVG_DESCENT_PX_PER_SEC = 112; // Gentle vertical travel pace
const ROLL_SPEED_PX_PER_SEC = 185; // Relaxed, readable horizontal rolling speed
const MARBLE_RADIUS = 23;
const PAD_HALF_W = 50;
const PAD_HALF_H = 15;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashUint(a: number, b: number, c = 0): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b + 0x85ebca6b), 0xc2b2ae35) >>> 0;
  h = Math.imul(h ^ (c + 0x27d4eb2f), 0x165667b1) >>> 0;
  h ^= h >>> 15;
  return h >>> 0;
}

function detRand(seed: number, a: number, b = 0): number {
  return hashUint(seed, a, b) / 4294967296;
}

function noteNameToPitchNorm(noteStr: string | undefined): number {
  if (!noteStr) return 0.5;
  const match = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(noteStr.trim());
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
  let semi = baseMap[match[1].toUpperCase()] ?? 0;
  if (match[2] === '#') semi += 1;
  if (match[2] === 'b') semi -= 1;
  const oct = parseInt(match[3], 10);
  const midi = (oct + 1) * 12 + semi;
  return clamp((midi - 42) / 38, 0, 1);
}

// ============================================================================
// 2D INFINITE SCENIC CHOREOGRAPHY (ROLL HORIZONTALLY, DROP VERTICALLY, BOUNCE, CURVE!)
// ============================================================================
type PhraseStyle =
  | 'horizontal_bridge' // Smooth horizontal rolling over glowing xylophone / glass track
  | 'vertical_drop' // Free fall down a vertical shaft onto a trampoline / gong
  | 'vertical_walls' // Slow sideways rebounds off tall vertical glowing wall bumpers
  | 'curved_coaster' // Sweeping curved chrome/glass half-pipe glides + dreamy hops
  | 'terraces'; // Roll horizontally off a ledge -> fall gently -> roll again!

const PHRASE_STYLES: PhraseStyle[] = [
  'horizontal_bridge',
  'vertical_drop',
  'vertical_walls',
  'curved_coaster',
  'terraces',
];

function getCycleOrigin(seed: number, cycle: number, cycleDescentPx: number): { x: number; y: number } {
  const phase = (seed % 997) * 0.017;
  const ox =
    Math.sin(cycle * 0.72 + phase) * 220 + Math.cos(cycle * 0.36 - phase * 0.5) * 120;
  const oy = cycle * cycleDescentPx;
  return { x: ox, y: oy };
}

function pickBounceObstacle(
  kind: MarbleNoteHit['kind'],
  seed: number,
  cycle: number,
  i: number
): MarbleObstacleType {
  const r = detRand(seed + 4219, cycle * 131 + i * 19, kind.length);
  if (kind === 'drum') {
    if (r < 0.36) return 'gong';
    if (r < 0.68) return 'pinball';
    return 'trampoline';
  }
  if (kind === 'bass') {
    if (r < 0.42) return 'trampoline';
    if (r < 0.74) return 'gong';
    return 'pad';
  }
  if (kind === 'chord') {
    if (r < 0.34) return 'prism';
    if (r < 0.64) return 'bell';
    if (r < 0.84) return 'pad';
    return 'spinner';
  }
  if (r < 0.24) return 'pad';
  if (r < 0.44) return 'prism';
  if (r < 0.62) return 'bell';
  if (r < 0.78) return 'pinball';
  if (r < 0.9) return 'spinner';
  return 'trampoline';
}

function generateCycleLayout(
  rawSteps: RawNoteStep[],
  cycleDurationSec: number,
  cycleDescentPx: number,
  seed: number,
  cycle: number
): CyclePointSpec[] {
  const n = rawSteps.length;
  const startOrigin = getCycleOrigin(seed, cycle, cycleDescentPx);
  const nextOrigin = getCycleOrigin(seed, cycle + 1, cycleDescentPx);

  // Build un-normalized scenic steps first, then smoothly steer endpoints to match nextOrigin!
  const rawPts: Array<{
    dx: number;
    dy: number;
    motion: SegmentMotion;
    obstacle: MarbleObstacleType;
    railStyle: 'chrome' | 'glass' | 'wood';
  }> = [];

  let dirX = detRand(seed, cycle * 29, 7) > 0.5 ? 1 : -1;
  let phraseIdx = 0;
  let phraseLeft = 0;
  let curPhrase: PhraseStyle = 'horizontal_bridge';
  let curRailStyle: 'chrome' | 'glass' | 'wood' = 'chrome';

  for (let i = 0; i < n; i++) {
    const dt =
      i < n - 1
        ? rawSteps[i + 1].timeSec - rawSteps[i].timeSec
        : cycleDurationSec - rawSteps[i].timeSec + rawSteps[0].timeSec;
    const safeDt = Math.max(0.08, dt);
    const kind = rawSteps[i].kind;
    const pitch = rawSteps[i].pitchNorm;

    if (phraseLeft <= 0) {
      // Pick a distinct scenic phrase style that keeps alternating horizontal, vertical, curved, bouncy!
      const pick =
        (Math.abs(cycle * 3 + phraseIdx) +
          Math.floor(detRand(seed, cycle * 71 + phraseIdx * 17, 13) * 2)) %
        PHRASE_STYLES.length;
      curPhrase = PHRASE_STYLES[pick];
      phraseIdx++;
      phraseLeft =
        curPhrase === 'vertical_drop'
          ? 2
          : 3 + Math.floor(detRand(seed, cycle * 97 + phraseIdx, 23) * 3);
      if (detRand(seed, cycle * 113 + phraseIdx, 31) > 0.45) dirX *= -1;
      const rStyle = detRand(seed, cycle * 149 + phraseIdx, 37);
      curRailStyle = rStyle < 0.36 ? 'wood' : rStyle < 0.7 ? 'chrome' : 'glass';
    }
    phraseLeft--;

    let dx = 0;
    let dy = 0;
    let motion: SegmentMotion = 'bounce';
    let obstacle: MarbleObstacleType = 'pad';

    // Very short rhythmic bursts (< 0.22s) ALWAYS roll smoothly on a track instead of frantic jumping!
    if (safeDt < 0.22) {
      motion = 'roll_rail';
      dx = dirX * safeDt * ROLL_SPEED_PX_PER_SEC;
      dy = safeDt * 24;
      obstacle = 'horizontal_key';
    } else {
      switch (curPhrase) {
        case 'horizontal_bridge': {
          // Calm horizontal rolling track (almost flat!) with glowing xylophone keys along the rail
          motion = 'roll_rail';
          dx = dirX * clamp(safeDt * ROLL_SPEED_PX_PER_SEC, 68, 220);
          dy = clamp(safeDt * 18, 4, 24);
          obstacle = 'horizontal_key';
          break;
        }
        case 'vertical_drop': {
          if (phraseLeft === 1) {
            // Pure vertical free fall straight down through glowing chute rings!
            motion = 'fall';
            dx = (detRand(seed, cycle * 173 + i, 41) - 0.5) * 26;
            dy = clamp(safeDt * 215, 115, 290);
            obstacle = 'drop_gate';
          } else {
            // Landing on a big horizontal trampoline / gong that launches gently sideways!
            motion = 'halfpipe';
            dx = dirX * clamp(safeDt * 175, 95, 225);
            dy = clamp(safeDt * 125, 55, 165);
            obstacle = detRand(seed, cycle * 191 + i, 43) > 0.45 ? 'trampoline' : 'gong';
          }
          break;
        }
        case 'vertical_walls': {
          // Rebounding calmly back-and-forth off tall VERTICAL glowing wall bumpers!
          motion = 'bounce';
          dirX *= -1;
          dx = dirX * clamp(safeDt * 185, 105, 250);
          dy = clamp(safeDt * 135, 65, 190);
          obstacle = 'vertical_wall';
          break;
        }
        case 'curved_coaster': {
          // Graceful sweeping curved half-pipe ramp gliding into a gentle airy bounce
          motion = i % 2 === 0 ? 'halfpipe' : 'bounce';
          dx = dirX * clamp(safeDt * 190, 95, 245);
          dy = clamp(safeDt * (motion === 'halfpipe' ? 110 : 125), 55, 185);
          obstacle =
            motion === 'halfpipe'
              ? i % 4 === 0
                ? 'spinner'
                : 'prism'
              : pickBounceObstacle(kind, seed, cycle, i);
          break;
        }
        case 'terraces':
        default: {
          // Alternates horizontal rolling ledge -> vertical drop off the edge -> horizontal rolling!
          if (i % 2 === 0) {
            motion = 'roll_rail';
            dx = dirX * clamp(safeDt * ROLL_SPEED_PX_PER_SEC, 82, 210);
            dy = clamp(safeDt * 14, 2, 20);
            obstacle = 'horizontal_key';
          } else {
            motion = 'fall';
            dx = dirX * clamp(safeDt * 42, 16, 55);
            dy = clamp(safeDt * 195, 105, 250);
            obstacle = pitch > 0.55 ? 'bell' : 'trampoline';
          }
          break;
        }
      }
    }

    rawPts.push({ dx, dy, motion, obstacle, railStyle: curRailStyle });
  }

  // Smoothly distribute total horizontal & vertical closure so cycle c lands cleanly on nextOrigin!
  const targetTotalDx = nextOrigin.x - startOrigin.x;
  const targetTotalDy = nextOrigin.y - startOrigin.y; // === cycleDescentPx
  let sumDx = 0;
  let sumDy = 0;
  for (const p of rawPts) {
    sumDx += p.dx;
    sumDy += p.dy;
  }

  // Scale vertical steps gently to match cycleDescentPx while keeping horizontal rolls flat!
  const yScale = sumDy > 1 ? targetTotalDy / sumDy : 1;
  const xDriftPerStep = (targetTotalDx - sumDx) / Math.max(1, n);

  const specs: CyclePointSpec[] = [];
  let cx = startOrigin.x;
  let cy = startOrigin.y;

  for (let i = 0; i < n; i++) {
    const p = rawPts[i];
    specs.push({
      x: cx,
      y: cy,
      motionToNext: p.motion,
      obstacleHint: p.obstacle,
      railStyle: p.railStyle,
    });
    // Keep pure vertical falls nearly vertical even when steering X gently
    const xAdj = p.motion === 'fall' ? xDriftPerStep * 0.25 : xDriftPerStep * 1.15;
    cx += p.dx + xAdj;
    cy += p.dy * yScale;
  }

  // Make sure the final point doesn't leave a huge jump to nextOrigin
  if (n >= 2) {
    const last = specs[n - 1];
    const remDx = nextOrigin.x - last.x;
    if (Math.abs(remDx) > 320) {
      // Gently pull the last 3 nodes toward nextOrigin.x
      const spread = Math.min(3, n - 1);
      for (let k = 1; k <= spread; k++) {
        const idx = n - k;
        const w = (spread - k + 1) / (spread + 1);
        specs[idx].x += (nextOrigin.x - specs[idx].x) * w * 0.45;
      }
    }
  }

  return specs;
}

function evaluateSegmentKinematics(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dt: number,
  motion: SegmentMotion
): {
  vxOut: number;
  vyOut: number;
  vxEnd: number;
  vyEnd: number;
  effG: number;
  ctrlX: number;
  ctrlY: number;
} {
  const safeDt = Math.max(0.08, dt);
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (motion === 'roll_rail') {
    const vx = dx / safeDt;
    const vy = dy / safeDt;
    return {
      vxOut: vx,
      vyOut: vy,
      vxEnd: vx,
      vyEnd: vy,
      effG: 0,
      ctrlX: (x1 + x2) * 0.5,
      ctrlY: (y1 + y2) * 0.5,
    };
  }

  if (motion === 'halfpipe') {
    // Sweeping U-ramp / quarter-pipe dipping gracefully below the chord!
    const sag = clamp(Math.abs(dx) * 0.28 + Math.abs(dy) * 0.25, 42, 125);
    const ctrlX = x1 + dx * 0.45;
    const ctrlY = Math.max(y1, y2) + sag * 0.58;
    const vxOut = (2 * (ctrlX - x1)) / safeDt;
    const vyOut = (2 * (ctrlY - y1)) / safeDt;
    const vxEnd = (2 * (x2 - ctrlX)) / safeDt;
    const vyEnd = (2 * (y2 - ctrlY)) / safeDt;
    return { vxOut, vyOut, vxEnd, vyEnd, effG: 0, ctrlX, ctrlY };
  }

  if (motion === 'fall') {
    // Pure gravity fall: never hops upward!
    const maxG = dy > 10 ? (2 * dy) / (safeDt * safeDt) : GRAVITY;
    const effG = Math.min(GRAVITY * 1.15, Math.max(120, maxG));
    const vx = dx / safeDt;
    const vyOut = Math.max(0, (dy - 0.5 * effG * safeDt * safeDt) / safeDt);
    const vyEnd = vyOut + effG * safeDt;
    return {
      vxOut: vx,
      vyOut,
      vxEnd: vx,
      vyEnd,
      effG,
      ctrlX: (x1 + x2) * 0.5,
      ctrlY: (y1 + y2) * 0.5,
    };
  }

  // 'bounce': calm dreamy parabolic bounce arc
  const effG = safeDt > 0.9 ? GRAVITY * (0.9 / safeDt) : GRAVITY;
  const vx = dx / safeDt;
  const vyOut = (dy - 0.5 * effG * safeDt * safeDt) / safeDt;
  const vyEnd = vyOut + effG * safeDt;
  return {
    vxOut: vx,
    vyOut,
    vxEnd: vx,
    vyEnd,
    effG,
    ctrlX: (x1 + x2) * 0.5,
    ctrlY: (y1 + y2) * 0.5,
  };
}

function getCycleHits(course: MarbleCourse, cycle: number): MarbleNoteHit[] {
  const cached = course.cycleCache.get(cycle);
  if (cached) return cached;

  if (course.cycleCache.size > 48) {
    const firstKey = course.cycleCache.keys().next().value;
    if (firstKey !== undefined) course.cycleCache.delete(firstKey);
  }

  const { rawSteps, cycleDurationSec, cycleDescentPx, seed } = course;
  const n = rawSteps.length;

  const prevSpecs = generateCycleLayout(rawSteps, cycleDurationSec, cycleDescentPx, seed, cycle - 1);
  const curSpecs = generateCycleLayout(rawSteps, cycleDurationSec, cycleDescentPx, seed, cycle);
  const nextSpecs = generateCycleLayout(rawSteps, cycleDurationSec, cycleDescentPx, seed, cycle + 1);

  const hits: MarbleNoteHit[] = rawSteps.map((item, i) => ({
    index: i,
    timeSec: item.timeSec,
    stepInBar: item.stepInBar,
    pitchNorm: item.pitchNorm,
    kind: item.kind,
    obstacle: curSpecs[i].obstacleHint,
    x: curSpecs[i].x,
    y: curSpecs[i].y,
    nx: 0,
    ny: -1,
    motion: curSpecs[i].motionToNext,
    dtToNext: 0.25,
    nextX: curSpecs[i].x,
    nextY: curSpecs[i].y,
    vxOut: 0,
    vyOut: 0,
    effG: GRAVITY,
    ctrlX: curSpecs[i].x,
    ctrlY: curSpecs[i].y,
    railStyle: curSpecs[i].railStyle,
  }));

  // Pass 1: exact outgoing kinematics to next hit (seamless across cycle boundary!)
  const endVels: Array<{ vxEnd: number; vyEnd: number }> = [];
  for (let i = 0; i < n; i++) {
    const cur = hits[i];
    const isWrap = i === n - 1;
    const nxPos = isWrap ? nextSpecs[0].x : hits[i + 1].x;
    const nyPos = isWrap ? nextSpecs[0].y : hits[i + 1].y;
    const dt = isWrap
      ? cycleDurationSec - cur.timeSec + rawSteps[0].timeSec
      : hits[i + 1].timeSec - cur.timeSec;
    const safeDt = Math.max(0.08, dt);

    const kin = evaluateSegmentKinematics(cur.x, cur.y, nxPos, nyPos, safeDt, cur.motion);
    cur.dtToNext = safeDt;
    cur.nextX = nxPos;
    cur.nextY = nyPos;
    cur.vxOut = kin.vxOut;
    cur.vyOut = kin.vyOut;
    cur.effG = kin.effG;
    cur.ctrlX = kin.ctrlX;
    cur.ctrlY = kin.ctrlY;
    endVels.push({ vxEnd: kin.vxEnd, vyEnd: kin.vyEnd });
  }

  // Pass 2: compute true physical surface normals & coherent obstacle orientation!
  for (let i = 0; i < n; i++) {
    const cur = hits[i];
    let vxIn: number;
    let vyIn: number;
    let prevMotion: SegmentMotion;

    if (i === 0) {
      const prevSpec = prevSpecs[n - 1];
      const prevDt = Math.max(0.08, cycleDurationSec - rawSteps[n - 1].timeSec + cur.timeSec);
      const prevKin = evaluateSegmentKinematics(
        prevSpec.x,
        prevSpec.y,
        cur.x,
        cur.y,
        prevDt,
        prevSpec.motionToNext
      );
      vxIn = prevKin.vxEnd;
      vyIn = prevKin.vyEnd;
      prevMotion = prevSpec.motionToNext;
    } else {
      vxIn = endVels[i - 1].vxEnd;
      vyIn = endVels[i - 1].vyEnd;
      prevMotion = hits[i - 1].motion;
    }

    // If arriving from a horizontal roll or starting one, place flush horizontal key underneath!
    if (cur.motion === 'roll_rail' || (prevMotion === 'roll_rail' && cur.motion === 'fall')) {
      const segDx = cur.motion === 'roll_rail' ? cur.nextX - cur.x : vxIn;
      const segDy = cur.motion === 'roll_rail' ? cur.nextY - cur.y : vyIn;
      const len = Math.hypot(segDx, segDy) || 1;
      // Upward perpendicular normal to the rolling track
      let tnx = segDy / len;
      let tny = -segDx / len;
      if (tny > 0) {
        tnx = -tnx;
        tny = -tny;
      }
      cur.nx = tnx;
      cur.ny = tny;
      cur.obstacle = cur.motion === 'fall' ? 'drop_gate' : 'horizontal_key';
      continue;
    }

    // If landing cleanly from a vertical free-fall, always catch horizontally from below!
    if (prevMotion === 'fall') {
      cur.nx = clamp((cur.vxOut / (Math.hypot(cur.vxOut, cur.vyOut) || 1)) * 0.22, -0.22, 0.22);
      cur.ny = -Math.sqrt(1 - cur.nx * cur.nx);
      if (cur.obstacle === 'vertical_wall' || cur.obstacle === 'drop_gate') {
        cur.obstacle = i % 2 === 0 ? 'trampoline' : 'gong';
      }
      continue;
    }

    // If intentionally rebounding sideways off a vertical wall bumper
    if (cur.obstacle === 'vertical_wall' && Math.sign(vxIn) !== Math.sign(cur.vxOut) && Math.abs(cur.vxOut) > 40) {
      cur.nx = cur.vxOut >= 0 ? 0.96 : -0.96;
      cur.ny = -0.28;
      continue;
    }

    // True reflection normal bisecting (-uIn) and (+uOut)
    const inLen = Math.hypot(vxIn, vyIn) || 1;
    const outLen = Math.hypot(cur.vxOut, cur.vyOut) || 1;
    let nx = cur.vxOut / outLen - vxIn / inLen;
    let ny = cur.vyOut / outLen - vyIn / inLen;
    const nLen = Math.hypot(nx, ny);
    if (nLen < 0.1) {
      nx = cur.vxOut >= 0 ? 0.3 : -0.3;
      ny = -0.95;
    } else {
      nx /= nLen;
      ny /= nLen;
    }

    // If the true reflection is naturally nearly horizontal (side wall hit!), celebrate it as a vertical wall!
    if (Math.abs(nx) > 0.8 && Math.abs(ny) < 0.55) {
      cur.obstacle = 'vertical_wall';
    } else if (ny > -0.28) {
      ny = -Math.max(0.48, Math.abs(ny));
      const renorm = Math.hypot(nx, ny) || 1;
      nx /= renorm;
      ny /= renorm;
      if (cur.obstacle === 'vertical_wall') cur.obstacle = 'pad';
    }

    cur.nx = nx;
    cur.ny = ny;
  }

  course.cycleCache.set(cycle, hits);
  return hits;
}

// Builds an infinite, calm 2D musical marble course from the user's real song events
export function buildMarbleCourse(
  events: LooperNoteEvent[],
  playbackSequence: SectionId[],
  bpm: number,
  canvasWidth = 1280,
  variationSeed = 1
): MarbleCourse {
  const safeBpm = Math.max(55, Math.min(180, bpm || 90));
  const stepSec = 60 / safeBpm / 4; // 16th note duration
  const seq = playbackSequence.length > 0 ? playbackSequence : ['A'];
  const totalSteps = seq.length * 16;
  const cycleDurationSec = totalSteps * stepSec;
  const cycleDescentPx = cycleDurationSec * AVG_DESCENT_PX_PER_SEC;

  const rawSteps: RawNoteStep[] = [];

  for (let bar = 0; bar < seq.length; bar++) {
    const sec = seq[bar];
    for (let step = 0; step < 16; step++) {
      const stepEvents = events.filter(
        (ev) => (ev.section ?? 'A') === sec && ev.step === step
      );
      if (stepEvents.length === 0) continue;

      const melodic = stepEvents.find((e) => e.type === 'note' || e.type === 'sample');
      const chord = stepEvents.find((e) => e.type === 'chord');
      const perc = stepEvents.find((e) => e.type === 'drum' || e.type === 'techno');

      let pitchNorm = 0.5;
      let kind: MarbleNoteHit['kind'] = 'melody';

      if (melodic) {
        pitchNorm = noteNameToPitchNorm(melodic.notes[0]);
        kind = melodic.instrument.includes('bass') ? 'bass' : 'melody';
      } else if (chord) {
        pitchNorm = noteNameToPitchNorm(chord.notes[Math.min(1, chord.notes.length - 1)]);
        kind = 'chord';
      } else if (perc) {
        const pad = perc.notes[0] ?? '';
        pitchNorm =
          pad.includes('kick') || pad.includes('sub') || pad.includes('rumble')
            ? 0.22
            : pad.includes('snare') || pad.includes('clap')
              ? 0.58
              : 0.78;
        kind = 'drum';
      }

      const globalStep = bar * 16 + step;
      rawSteps.push({
        globalStep,
        stepInBar: step,
        pitchNorm,
        kind,
        timeSec: globalStep * stepSec,
      });
    }
  }

  if (rawSteps.length === 0) {
    for (let i = 0; i < 4; i++) {
      const globalStep = i * 4;
      rawSteps.push({
        globalStep,
        stepInBar: globalStep,
        pitchNorm: [0.3, 0.65, 0.45, 0.75][i],
        kind: i % 2 === 0 ? 'chord' : 'melody',
        timeSec: globalStep * stepSec,
      });
    }
  }

  if (rawSteps.length === 1) {
    const only = rawSteps[0];
    const g2 = (only.globalStep + 8) % totalSteps;
    rawSteps.push({
      globalStep: g2,
      stepInBar: g2 % 16,
      pitchNorm: 1 - only.pitchNorm,
      kind: only.kind,
      timeSec: g2 * stepSec,
    });
    rawSteps.sort((a, b) => a.globalStep - b.globalStep);
  }

  const seed = hashUint(
    variationSeed * 2654435761,
    rawSteps.length * 97 + Math.round(safeBpm * 13),
    seq.length * 31
  );

  return {
    cycleDurationSec,
    cycleDescentPx,
    gravity: GRAVITY,
    canvasWidth,
    seed,
    rawSteps,
    cycleCache: new Map<number, MarbleNoteHit[]>(),
  };
}

// Evaluates exact smooth 2D marble position, velocity & motion mode at ANY continuous timestamp!
function sampleMarblePosition(
  course: MarbleCourse,
  songTimeSec: number
): {
  x: number;
  y: number;
  vx: number;
  vy: number;
  activeCycle: number;
  activeHitIdx: number;
  timeSinceHit: number;
  lastHitKind: MarbleNoteHit['kind'];
  motion: SegmentMotion;
} {
  const { cycleDurationSec, rawSteps } = course;
  const n = rawSteps.length;
  const shiftedT = songTimeSec;
  const cycle = Math.floor(shiftedT / cycleDurationSec);
  const localT = shiftedT - cycle * cycleDurationSec;

  let hitIdx = n - 1;
  let segStartCycle = cycle;
  if (localT < rawSteps[0].timeSec) {
    hitIdx = n - 1;
    segStartCycle = cycle - 1;
  } else {
    for (let i = 0; i < n; i++) {
      if (localT >= rawSteps[i].timeSec) {
        hitIdx = i;
      } else {
        break;
      }
    }
  }

  const hits = getCycleHits(course, segStartCycle);
  const hit = hits[hitIdx];
  const hitAbsTime = segStartCycle * cycleDurationSec + hit.timeSec;
  const u = Math.max(0, shiftedT - hitAbsTime);
  const dt = hit.dtToNext;
  const f = clamp(u / dt, 0, 1);

  let x: number;
  let y: number;
  let vx: number;
  let vy: number;

  if (hit.motion === 'roll_rail') {
    x = hit.x + (hit.nextX - hit.x) * f;
    y = hit.y + (hit.nextY - hit.y) * f;
    vx = hit.vxOut;
    vy = hit.vyOut;
  } else if (hit.motion === 'halfpipe') {
    const omt = 1 - f;
    x = omt * omt * hit.x + 2 * omt * f * hit.ctrlX + f * f * hit.nextX;
    y = omt * omt * hit.y + 2 * omt * f * hit.ctrlY + f * f * hit.nextY;
    vx = (2 * omt * (hit.ctrlX - hit.x) + 2 * f * (hit.nextX - hit.ctrlX)) / dt;
    vy = (2 * omt * (hit.ctrlY - hit.y) + 2 * f * (hit.nextY - hit.ctrlY)) / dt;
  } else {
    // 'fall' or 'bounce' — exact parabolic gravity!
    x = hit.x + hit.vxOut * u;
    y = hit.y + hit.vyOut * u + 0.5 * hit.effG * u * u;
    vx = hit.vxOut;
    vy = hit.vyOut + hit.effG * u;
  }

  return {
    x,
    y,
    vx,
    vy,
    activeCycle: segStartCycle,
    activeHitIdx: hitIdx,
    timeSinceHit: u,
    lastHitKind: hit.kind,
    motion: hit.motion,
  };
}

// ============================================================================
// STUDIO PALETTES & SHARED IMPACT EFFECTS
// ============================================================================
interface ObstaclePalette {
  rimIdle: string;
  rimDark: string;
  faceIdleA: string;
  faceIdleB: string;
  glowHit: string;
  faceHitA: string;
  faceHitB: string;
  sparkHex: string;
}

const OBSTACLE_PALETTES: Record<MarbleNoteHit['kind'], ObstaclePalette> = {
  melody: {
    rimIdle: '#E11D48',
    rimDark: '#881337',
    faceIdleA: '#FFE4E6',
    faceIdleB: '#FDA4AF',
    glowHit: '#34D399',
    faceHitA: '#ECFDF5',
    faceHitB: '#6EE7B7',
    sparkHex: '#6EE7B7',
  },
  chord: {
    rimIdle: '#7C3AED',
    rimDark: '#4C1D95',
    faceIdleA: '#F3E8FF',
    faceIdleB: '#C4B5FD',
    glowHit: '#38BDF8',
    faceHitA: '#F0F9FF',
    faceHitB: '#7DD3FC',
    sparkHex: '#7DD3FC',
  },
  bass: {
    rimIdle: '#EA580C',
    rimDark: '#7C2D12',
    faceIdleA: '#FFEDD5',
    faceIdleB: '#FDBA74',
    glowHit: '#FBBF24',
    faceHitA: '#FFFBEB',
    faceHitB: '#FDE68A',
    sparkHex: '#FDE047',
  },
  drum: {
    rimIdle: '#D97706',
    rimDark: '#78350F',
    faceIdleA: '#FEF3C7',
    faceIdleB: '#FCD34D',
    glowHit: '#4ADE80',
    faceHitA: '#F0FDF4',
    faceHitB: '#86EFAC',
    sparkHex: '#86EFAC',
  },
};

type WallTheme = {
  top: [number, number, number];
  mid: [number, number, number];
  bot: [number, number, number];
};
const WALL_THEMES: WallTheme[] = [
  { top: [232, 238, 246], mid: [212, 221, 232], bot: [184, 197, 214] }, // Pearl Silver Studio
  { top: [243, 236, 238], mid: [226, 215, 222], bot: [199, 188, 202] }, // Champagne Quartz
  { top: [227, 240, 246], mid: [204, 224, 235], bot: [176, 200, 217] }, // Glacier Mist
  { top: [244, 240, 230], mid: [227, 220, 206], bot: [202, 193, 178] }, // Ivory Atelier
  { top: [235, 232, 247], mid: [214, 210, 233], bot: [186, 183, 212] }, // Lavender Studio
];

function lerpRgbCss(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function drawWallSocket(ctx: CanvasRenderingContext2D, x: number, y: number, r = 5.5): void {
  const g = ctx.createRadialGradient(x - r * 0.28, y - r * 0.28, 0.5, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.5, '#94A3B8');
  g.addColorStop(1, '#334155');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawImpactSparks(
  ctx: CanvasRenderingContext2D,
  contactX: number,
  contactY: number,
  nx: number,
  ny: number,
  sparkHex: string,
  impactAge: number
): void {
  if (impactAge < 0 || impactAge >= 0.72) return;
  const frac = impactAge / 0.72;
  const ease = 1 - Math.pow(1 - frac, 3);
  const alpha = (1 - frac) * 0.78;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  ctx.strokeStyle = sparkHex;
  ctx.globalAlpha = alpha * 0.68;
  ctx.lineWidth = 2.4 * (1 - frac * 0.6);
  ctx.beginPath();
  ctx.arc(contactX, contactY, 12 + ease * 58, 0, Math.PI * 2);
  ctx.stroke();

  for (let s = 0; s < 6; s++) {
    const spread = ((s - 2.5) / 2.5) * 1.15;
    const baseAng = Math.atan2(ny, nx) + spread;
    const dist = 10 + ease * (44 + (s % 3) * 16);
    const sx = contactX + Math.cos(baseAng) * dist;
    const sy = contactY + Math.sin(baseAng) * dist + frac * frac * 16;
    const r = (3.2 - frac * 2.0) * (s % 2 === 0 ? 1.15 : 0.8);
    ctx.fillStyle = s % 2 === 0 ? '#FFFFFF' : sparkHex;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.6, r), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHitAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  glowHit: string,
  faceHitB: string,
  hitGlow: number
): void {
  if (hitGlow <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const auraR = 92 + (1 - hitGlow) * 36;
  const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, auraR);
  aura.addColorStop(0, glowHit);
  aura.addColorStop(0.45, faceHitB);
  aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.globalAlpha = hitGlow * 0.64;
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// TRACKS & CHUTES: HORIZONTAL ROLLING BRIDGES, CURVED HALF-PIPES & VERTICAL DROP SHAFTS
// ============================================================================
function drawHorizontalRollingTrack(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  style: 'chrome' | 'glass' | 'wood'
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  // Downward perpendicular normal so the track supports the marble cleanly right underneath!
  let dnx = -dy / len;
  let dny = dx / len;
  if (dny < 0) {
    dnx = -dnx;
    dny = -dny;
  }

  const off = MARBLE_RADIUS + 4;
  const rx1 = x1 + dnx * off;
  const ry1 = y1 + dny * off;
  const rx2 = x2 + dnx * off;
  const ry2 = y2 + dny * off;

  ctx.save();
  ctx.lineCap = 'round';

  // Soft studio drop shadow cast on the wall
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = style === 'wood' ? 20 : 14;
  ctx.beginPath();
  ctx.moveTo(rx1 + 16, ry1 + 22);
  ctx.lineTo(rx2 + 16, ry2 + 22);
  ctx.stroke();

  // Mounting brackets into the studio wall
  const posts = Math.max(2, Math.round(len / 85));
  for (let i = 0; i <= posts; i++) {
    const f = i / posts;
    const px = rx1 + (rx2 - rx1) * f;
    const py = ry1 + (ry2 - ry1) * f;
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(px, py + 4);
    ctx.lineTo(px + 12, py + 20);
    ctx.stroke();
    drawWallSocket(ctx, px + 12, py + 20, 4.4);
  }

  if (style === 'wood') {
    // Sleek warm lacquered maple/walnut xylophone rail beam!
    const grad = ctx.createLinearGradient(rx1, ry1 - 8, rx1, ry1 + 14);
    grad.addColorStop(0, '#FDE68A');
    grad.addColorStop(0.28, '#D97706');
    grad.addColorStop(0.75, '#92400E');
    grad.addColorStop(1, '#451A03');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(rx1, ry1 + 4);
    ctx.lineTo(rx2, ry2 + 4);
    ctx.stroke();

    // Brushed brass top guide edge
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(rx1, ry1 - 1.5);
    ctx.lineTo(rx2, ry2 - 1.5);
    ctx.stroke();
  } else if (style === 'glass') {
    // Luminous frosted aqua glass rail bridge
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.56)';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(rx1, ry1 + 3);
    ctx.lineTo(rx2, ry2 + 3);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx1, ry1 - 1);
    ctx.lineTo(rx2, ry2 - 1);
    ctx.stroke();
  } else {
    // Twin parallel brushed-chrome horizontal rails
    for (const o of [0, 7]) {
      const grad = ctx.createLinearGradient(rx1, ry1, rx2, ry2);
      grad.addColorStop(0, '#64748B');
      grad.addColorStop(0.3, '#F8FAFC');
      grad.addColorStop(0.55, '#CBD5E1');
      grad.addColorStop(0.8, '#FFFFFF');
      grad.addColorStop(1, '#475569');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(rx1, ry1 + o);
      ctx.lineTo(rx2, ry2 + o);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCurvedHalfpipeTrack(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  style: 'chrome' | 'glass' | 'wood'
): void {
  // Sample the curve smoothly and offset downward along outward normal so marble rolls flush inside!
  const samples = 18;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const f = i / samples;
    const omt = 1 - f;
    const px = omt * omt * x1 + 2 * omt * f * cx + f * f * x2;
    const py = omt * omt * y1 + 2 * omt * f * cy + f * f * y2;
    const tx = 2 * omt * (cx - x1) + 2 * f * (x2 - cx);
    const ty = 2 * omt * (cy - y1) + 2 * f * (y2 - cy);
    const tLen = Math.hypot(tx, ty) || 1;
    let dnx = -ty / tLen;
    let dny = tx / tLen;
    if (dny < 0) {
      dnx = -dnx;
      dny = -dny;
    }
    pts.push({ x: px + dnx * (MARBLE_RADIUS + 4), y: py + dny * (MARBLE_RADIUS + 4) });
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft shadow
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x + 18, p.y + 24);
    else ctx.lineTo(p.x + 18, p.y + 24);
  });
  ctx.stroke();

  // Support pins along curve
  for (let i = 0; i <= samples; i += 3) {
    const p = pts[i];
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 13, p.y + 18);
    ctx.stroke();
    drawWallSocket(ctx, p.x + 13, p.y + 18, 4.3);
  }

  if (style === 'glass') {
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.62)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y - 2) : ctx.lineTo(p.x, p.y - 2)));
    ctx.stroke();
  } else {
    for (const off of [-3.5, 4]) {
      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, '#64748B');
      grad.addColorStop(0.35, '#FFFFFF');
      grad.addColorStop(0.65, '#CBD5E1');
      grad.addColorStop(1, '#475569');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      pts.forEach((p, idx) =>
        idx === 0 ? ctx.moveTo(p.x, p.y + off) : ctx.lineTo(p.x, p.y + off)
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawVerticalDropShaft(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pal: ObstaclePalette,
  timeSinceHit: number,
  dt: number
): void {
  // Sleek vertical chrome & glass drop column flanking the falling marble!
  const halfSpan = MARBLE_RADIUS + 18;
  const topY = y1 + 14;
  const botY = y2 - MARBLE_RADIUS - 18;
  if (botY <= topY + 24) return;

  ctx.save();
  ctx.lineCap = 'round';

  // Twin vertical brushed-chrome guide columns on left & right of the falling marble
  for (const side of [-1, 1]) {
    const sx1 = x1 + side * halfSpan;
    const sx2 = x2 + side * halfSpan;

    // Shadow
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(sx1 + 14, topY + 18);
    ctx.lineTo(sx2 + 14, botY + 18);
    ctx.stroke();

    // Vertical chrome rod
    const rodG = ctx.createLinearGradient(sx1 - 3, topY, sx1 + 3, topY);
    rodG.addColorStop(0, '#475569');
    rodG.addColorStop(0.45, '#FFFFFF');
    rodG.addColorStop(1, '#64748B');
    ctx.strokeStyle = rodG;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(sx1, topY);
    ctx.lineTo(sx2, botY);
    ctx.stroke();

    drawWallSocket(ctx, sx1, topY, 4.5);
    drawWallSocket(ctx, sx2, botY, 4.5);
  }

  // Glowing horizontal chime ring gates suspended inside the vertical drop shaft!
  const ringCount = botY - topY > 150 ? 2 : 1;
  for (let r = 1; r <= ringCount; r++) {
    const frac = r / (ringCount + 1);
    const rx = x1 + (x2 - x1) * frac;
    const ry = topY + (botY - topY) * frac;
    // Approximate pass-through time of the marble
    const passT = dt * Math.sqrt(frac);
    const age = timeSinceHit - passT;
    const glow = age >= 0 && age < 0.85 ? Math.exp(-age * 3.4) : 0;

    ctx.strokeStyle = glow > 0.15 ? pal.glowHit : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 3 + glow * 3;
    ctx.beginPath();
    ctx.ellipse(rx, ry, halfSpan - 3, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (glow > 0.1) {
      drawHitAura(ctx, rx, ry, pal.glowHit, pal.faceHitB, glow * 0.7);
    }
  }

  ctx.restore();
}

// ============================================================================
// 3D SHADED OBSTACLES (HORIZONTAL KEYS, VERTICAL WALLS, PADS, PINBALLS, GONGS, PRISMS, CHIMES, TRAMPOLINES, SPINNERS)
// ============================================================================

// Horizontal Glowing Musical Key Embedded on Rolling Bridge!
function drawHorizontalTrackKey(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const angle = Math.atan2(ny, nx) + Math.PI / 2;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.3 ? Math.exp(-timeSinceHit * 2.5) : 0;
  const pressDip =
    timeSinceHit >= 0 && timeSinceHit < 0.6
      ? Math.exp(-timeSinceHit * 8) * Math.sin(timeSinceHit * 22) * 6
      : 0;

  const cx = screenX - nx * (MARBLE_RADIUS + 7 + pressDip);
  const cy = screenY - ny * (MARBLE_RADIUS + 7 + pressDip);
  const hw = 30;
  const hh = 8;

  ctx.save();
  drawHitAura(ctx, cx, cy, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Glowing 3D xylophone / glass key cap resting flush on the bridge
  const g = ctx.createLinearGradient(0, -hh, 0, hh);
  if (hitGlow > 0.2) {
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.45, pal.faceHitA);
    g.addColorStop(1, pal.glowHit);
  } else {
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.45, pal.faceIdleA);
    g.addColorStop(1, pal.rimIdle);
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, hw * 2, hh * 2, 5);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-hw + 5, -hh + 2);
  ctx.lineTo(hw - 5, -hh + 2);
  ctx.stroke();

  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    pal.sparkHex,
    timeSinceHit
  );
}

// Tall Vertical Glowing 3D Wall Bumper (Sideways Rebound!)
function draw3DVerticalWallBumper(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.35 ? Math.exp(-timeSinceHit * 2.4) : 0;
  const recoil =
    timeSinceHit >= 0 && timeSinceHit < 0.9
      ? Math.exp(-timeSinceHit * 8.5) * Math.sin(timeSinceHit * 26) * 8
      : 0;
  const wallHalfW = 16;
  const wallHalfH = 58;
  const cx = screenX - nx * (MARBLE_RADIUS + wallHalfW + recoil);
  const cy = screenY - ny * (MARBLE_RADIUS + wallHalfW + recoil);
  const tilt = Math.atan2(ny, nx);

  ctx.save();
  // Drop shadow
  ctx.save();
  ctx.translate(cx + 22, cy + 26);
  ctx.rotate(tilt);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
  ctx.beginPath();
  ctx.roundRect(-wallHalfW, -wallHalfH, wallHalfW * 2 + 4, wallHalfH * 2 + 6, 10);
  ctx.fill();
  ctx.restore();

  // Twin chrome wall mounts top & bottom
  drawWallSocket(ctx, cx + 14, cy - 34, 5);
  drawWallSocket(ctx, cx + 14, cy + 34, 5);

  drawHitAura(ctx, cx, cy, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  const pop = 1 + hitGlow * 0.08;
  ctx.scale(pop, pop);

  // Back extruded 3D side thickness
  ctx.fillStyle = hitGlow > 0.3 ? '#065F46' : pal.rimDark;
  ctx.beginPath();
  ctx.roundRect(-wallHalfW + 5, -wallHalfH + 5, wallHalfW * 2, wallHalfH * 2, 10);
  ctx.fill();

  // Outer beveled metallic frame (tall vertical orientation!)
  const rimG = ctx.createLinearGradient(-wallHalfW, -wallHalfH, wallHalfW, wallHalfH);
  if (hitGlow > 0.25) {
    rimG.addColorStop(0, pal.faceHitB);
    rimG.addColorStop(0.5, pal.glowHit);
    rimG.addColorStop(1, '#047857');
  } else {
    rimG.addColorStop(0, '#FF99AC');
    rimG.addColorStop(0.4, pal.rimIdle);
    rimG.addColorStop(1, pal.rimDark);
  }
  ctx.fillStyle = rimG;
  ctx.beginPath();
  ctx.roundRect(-wallHalfW, -wallHalfH, wallHalfW * 2, wallHalfH * 2, 10);
  ctx.fill();

  // Inner frosted luminous glass strip
  const inset = 5;
  const faceG = ctx.createLinearGradient(-wallHalfW + inset, 0, wallHalfW - inset, 0);
  faceG.addColorStop(0, '#FFFFFF');
  faceG.addColorStop(0.45, hitGlow > 0.25 ? pal.faceHitA : pal.faceIdleA);
  faceG.addColorStop(1, hitGlow > 0.25 ? pal.faceHitB : pal.faceIdleB);
  ctx.fillStyle = faceG;
  ctx.beginPath();
  ctx.roundRect(
    -wallHalfW + inset,
    -wallHalfH + inset,
    (wallHalfW - inset) * 2,
    (wallHalfH - inset) * 2,
    6
  );
  ctx.fill();

  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    pal.sparkHex,
    timeSinceHit
  );
}

// Angled/Horizontal Glowing 3D Frosted Glass Bumper Pad
function draw3DBumperPad(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const angle = Math.atan2(ny, nx) + Math.PI / 2;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.35 ? Math.exp(-timeSinceHit * 2.4) : 0;
  const recoilPx =
    timeSinceHit >= 0 && timeSinceHit < 1.0
      ? Math.exp(-timeSinceHit * 8.5) * Math.sin(timeSinceHit * 26) * 8.5
      : 0;

  const dist = MARBLE_RADIUS + PAD_HALF_H + recoilPx;
  const cx = screenX - nx * dist;
  const cy = screenY - ny * dist;

  ctx.save();
  ctx.save();
  ctx.translate(cx + 22, cy + 28);
  ctx.rotate(angle);
  const sh = ctx.createRadialGradient(0, 4, 8, 0, 4, PAD_HALF_W * 1.45);
  sh.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  sh.addColorStop(0.65, 'rgba(15, 23, 42, 0.11)');
  sh.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(0, 4, PAD_HALF_W * 1.38, PAD_HALF_H * 1.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 14, cy + 18);
  ctx.stroke();
  drawWallSocket(ctx, cx + 14, cy + 18, 5.5);

  drawHitAura(ctx, cx, cy, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(angle);
  const popScale = 1 + hitGlow * 0.09;
  ctx.scale(popScale, popScale);

  ctx.fillStyle = hitGlow > 0.35 ? '#065F46' : pal.rimDark;
  ctx.beginPath();
  ctx.roundRect(-PAD_HALF_W + 4, -PAD_HALF_H + 7, PAD_HALF_W * 2, PAD_HALF_H * 2, 10);
  ctx.fill();

  const rimGrad = ctx.createLinearGradient(-PAD_HALF_W, -PAD_HALF_H, PAD_HALF_W, PAD_HALF_H);
  if (hitGlow > 0.3) {
    rimGrad.addColorStop(0, pal.faceHitB);
    rimGrad.addColorStop(0.5, pal.glowHit);
    rimGrad.addColorStop(1, '#047857');
  } else {
    rimGrad.addColorStop(0, '#FF99AC');
    rimGrad.addColorStop(0.35, pal.rimIdle);
    rimGrad.addColorStop(1, pal.rimDark);
  }
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.roundRect(-PAD_HALF_W, -PAD_HALF_H, PAD_HALF_W * 2, PAD_HALF_H * 2, 10);
  ctx.fill();

  const inset = 5;
  const faceGrad = ctx.createLinearGradient(0, -PAD_HALF_H + inset, 0, PAD_HALF_H - inset);
  faceGrad.addColorStop(0, '#FFFFFF');
  faceGrad.addColorStop(0.45, hitGlow > 0.25 ? pal.faceHitA : pal.faceIdleA);
  faceGrad.addColorStop(1, hitGlow > 0.25 ? pal.faceHitB : pal.faceIdleB);
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.roundRect(
    -PAD_HALF_W + inset,
    -PAD_HALF_H + inset,
    (PAD_HALF_W - inset) * 2,
    (PAD_HALF_H - inset) * 2,
    6
  );
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-PAD_HALF_W + 10, -PAD_HALF_H + 2.5);
  ctx.lineTo(PAD_HALF_W - 10, -PAD_HALF_H + 2.5);
  ctx.stroke();
  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    pal.sparkHex,
    timeSinceHit
  );
}

// 3D Pinball Mushroom Dome Bumper
function draw3DPinballBumper(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const R = 33;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.35 ? Math.exp(-timeSinceHit * 2.5) : 0;
  const pop =
    timeSinceHit >= 0 && timeSinceHit < 0.75
      ? Math.exp(-timeSinceHit * 8) * Math.sin(timeSinceHit * 28) * 0.16
      : 0;
  const cx = screenX - nx * (MARBLE_RADIUS + R);
  const cy = screenY - ny * (MARBLE_RADIUS + R);

  ctx.save();
  const sh = ctx.createRadialGradient(cx + 18, cy + 24, 6, cx + 18, cy + 24, R * 1.45);
  sh.addColorStop(0, 'rgba(15, 23, 42, 0.3)');
  sh.addColorStop(0.6, 'rgba(15, 23, 42, 0.12)');
  sh.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(cx + 18, cy + 24, R * 1.45, 0, Math.PI * 2);
  ctx.fill();

  drawHitAura(ctx, cx, cy, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(cx, cy);
  ctx.scale(1 + pop + hitGlow * 0.08, 1 + pop + hitGlow * 0.08);

  const skirtG = ctx.createLinearGradient(-R, -R, R, R);
  skirtG.addColorStop(0, '#FFFFFF');
  skirtG.addColorStop(0.35, '#CBD5E1');
  skirtG.addColorStop(0.7, '#64748B');
  skirtG.addColorStop(1, '#334155');
  ctx.fillStyle = skirtG;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = hitGlow > 0.25 ? pal.glowHit : pal.rimIdle;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, R - 5.5, 0, Math.PI * 2);
  ctx.stroke();

  const domeG = ctx.createRadialGradient(-R * 0.28, -R * 0.28, 2, 0, 0, R * 0.72);
  domeG.addColorStop(0, '#FFFFFF');
  domeG.addColorStop(0.38, hitGlow > 0.25 ? pal.faceHitA : pal.faceIdleA);
  domeG.addColorStop(0.82, hitGlow > 0.25 ? pal.glowHit : pal.rimIdle);
  domeG.addColorStop(1, pal.rimDark);
  ctx.fillStyle = domeG;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2);
  ctx.fill();

  drawWallSocket(ctx, 0, 0, 6.5);
  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    pal.sparkHex,
    timeSinceHit
  );
}

// 3D Hammered Gold Cymbal / Gong Disc
function draw3DGongDisc(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  timeSinceHit: number
): void {
  const angle = Math.atan2(ny, nx) + Math.PI / 2;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.5 ? Math.exp(-timeSinceHit * 2.1) : 0;
  const wobble =
    timeSinceHit >= 0 && timeSinceHit < 1.2
      ? Math.exp(-timeSinceHit * 4.5) * Math.sin(timeSinceHit * 32) * 0.14
      : 0;
  const cx = screenX - nx * (MARBLE_RADIUS + 18);
  const cy = screenY - ny * (MARBLE_RADIUS + 18);
  const rx = 58;
  const ry = 18;

  ctx.save();
  ctx.save();
  ctx.translate(cx + 20, cy + 26);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 4, rx * 1.12, ry * 1.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 14, cy + 19);
  ctx.stroke();
  drawWallSocket(ctx, cx + 14, cy + 19, 5.2);

  drawHitAura(ctx, cx, cy, '#FBBF24', '#FDE68A', hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(angle + wobble);

  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.ellipse(0, 5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  const goldG = ctx.createLinearGradient(-rx, -ry, rx, ry);
  goldG.addColorStop(0, '#B45309');
  goldG.addColorStop(0.25, '#FDE68A');
  goldG.addColorStop(0.5, hitGlow > 0.25 ? '#FFFFFF' : '#F59E0B');
  goldG.addColorStop(0.75, '#FEF3C7');
  goldG.addColorStop(1, '#92400E');
  ctx.fillStyle = goldG;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(120, 53, 15, 0.28)';
  ctx.lineWidth = 1.2;
  for (const f of [0.78, 0.54]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * f, ry * f, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bellG = ctx.createRadialGradient(-4, -5, 1, 0, -2, 16);
  bellG.addColorStop(0, '#FFFFFF');
  bellG.addColorStop(0.5, '#FCD34D');
  bellG.addColorStop(1, '#B45309');
  ctx.fillStyle = bellG;
  ctx.beginPath();
  ctx.ellipse(0, -2, 16, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  drawWallSocket(ctx, 0, -2, 3.8);

  if (timeSinceHit >= 0 && timeSinceHit < 0.9) {
    const f = timeSinceHit / 0.9;
    ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - f) * 0.72})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * (1 + f * 0.65), ry * (1 + f * 1.1), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    '#FDE047',
    timeSinceHit
  );
}

// 3D Faceted Iridescent Crystal Prism
function draw3DCrystalPrism(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  timeSinceHit: number
): void {
  const angle = Math.atan2(ny, nx) + Math.PI / 2;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.35 ? Math.exp(-timeSinceHit * 2.4) : 0;
  const recoil =
    timeSinceHit >= 0 && timeSinceHit < 0.8
      ? Math.exp(-timeSinceHit * 9) * Math.sin(timeSinceHit * 26) * 7
      : 0;
  const cx = screenX - nx * (MARBLE_RADIUS + 24 + recoil);
  const cy = screenY - ny * (MARBLE_RADIUS + 24 + recoil);
  const hw = 44;
  const hh = 24;

  ctx.save();
  ctx.save();
  ctx.translate(cx + 20, cy + 26);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, -hh - 2);
  ctx.lineTo(hw + 4, 0);
  ctx.lineTo(0, hh + 4);
  ctx.lineTo(-hw - 4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawHitAura(ctx, cx, cy, '#38BDF8', '#C4B5FD', hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(angle);
  const s = 1 + hitGlow * 0.1;
  ctx.scale(s, s);

  const topLeftG = ctx.createLinearGradient(-hw, 0, 0, -hh);
  topLeftG.addColorStop(0, hitGlow > 0.25 ? '#FFFFFF' : '#E0F2FE');
  topLeftG.addColorStop(1, hitGlow > 0.25 ? '#7DD3FC' : '#38BDF8');

  const topRightG = ctx.createLinearGradient(0, -hh, hw, 0);
  topRightG.addColorStop(0, hitGlow > 0.25 ? '#E0F2FE' : '#BAE6FD');
  topRightG.addColorStop(1, hitGlow > 0.25 ? '#A78BFA' : '#6366F1');

  const botLeftG = ctx.createLinearGradient(-hw, 0, 0, hh);
  botLeftG.addColorStop(0, '#0284C7');
  botLeftG.addColorStop(1, '#312E81');

  const botRightG = ctx.createLinearGradient(0, hh, hw, 0);
  botRightG.addColorStop(0, '#4338CA');
  botRightG.addColorStop(1, '#1E1B4B');

  ctx.fillStyle = topLeftG;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-hw, 0);
  ctx.lineTo(0, -hh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = topRightG;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -hh);
  ctx.lineTo(hw, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = botLeftG;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-hw, 0);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = botRightG;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(hw, 0);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = hitGlow > 0.25 ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(0, -hh * 0.48);
  ctx.lineTo(hw * 0.45, 0);
  ctx.lineTo(0, hh * 0.48);
  ctx.lineTo(-hw * 0.45, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -hh);
  ctx.lineTo(hw, 0);
  ctx.lineTo(0, hh);
  ctx.lineTo(-hw, 0);
  ctx.closePath();
  ctx.stroke();

  if (hitGlow > 0.1) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${(hitGlow * 0.9).toFixed(3)})`;
    ctx.lineWidth = 2;
    const arm = 26 + hitGlow * 34;
    ctx.beginPath();
    ctx.moveTo(-arm, 0);
    ctx.lineTo(arm, 0);
    ctx.moveTo(0, -arm * 0.65);
    ctx.lineTo(0, arm * 0.65);
    ctx.stroke();
  }
  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    '#7DD3FC',
    timeSinceHit
  );
}

// 3D Brushed-Silver Tubular Chime Bar
function draw3DBellChime(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const angle = Math.atan2(ny, nx) + Math.PI / 2;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.4 ? Math.exp(-timeSinceHit * 2.2) : 0;
  const vib =
    timeSinceHit >= 0 && timeSinceHit < 0.9
      ? Math.exp(-timeSinceHit * 7) * Math.sin(timeSinceHit * 44) * 3.8
      : 0;
  const hw = 54;
  const r = 15;
  const cx = screenX - nx * (MARBLE_RADIUS + r + vib);
  const cy = screenY - ny * (MARBLE_RADIUS + r + vib);

  ctx.save();
  ctx.save();
  ctx.translate(cx + 20, cy + 26);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.roundRect(-hw - 4, -r, (hw + 4) * 2, r * 2 + 4, r);
  ctx.fill();
  ctx.restore();

  drawHitAura(ctx, cx, cy, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const cylG = ctx.createLinearGradient(0, -r, 0, r);
  if (hitGlow > 0.25) {
    cylG.addColorStop(0, '#FFFFFF');
    cylG.addColorStop(0.28, pal.faceHitA);
    cylG.addColorStop(0.55, pal.glowHit);
    cylG.addColorStop(0.85, '#0F766E');
    cylG.addColorStop(1, '#134E4A');
  } else {
    cylG.addColorStop(0, '#FFFFFF');
    cylG.addColorStop(0.22, '#F1F5F9');
    cylG.addColorStop(0.48, '#CBD5E1');
    cylG.addColorStop(0.76, '#64748B');
    cylG.addColorStop(1, '#334155');
  }
  ctx.fillStyle = cylG;
  ctx.beginPath();
  ctx.roundRect(-hw, -r, hw * 2, r * 2, r);
  ctx.fill();

  ctx.fillStyle = hitGlow > 0.25 ? '#FEF08A' : pal.rimIdle;
  ctx.fillRect(-hw + 14, -r + 1, 6, (r - 1) * 2);
  ctx.fillRect(hw - 20, -r + 1, 6, (r - 1) * 2);

  drawWallSocket(ctx, -hw + 28, 0, 4.5);
  drawWallSocket(ctx, hw - 28, 0, 4.5);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-hw + 12, -r * 0.45);
  ctx.lineTo(hw - 12, -r * 0.45);
  ctx.stroke();

  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    pal.sparkHex,
    timeSinceHit
  );
}

// 3D Elastic Neon Trampoline Band
function draw3DElasticTrampoline(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const angle = Math.atan2(ny, nx) + Math.PI / 2;
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.35 ? Math.exp(-timeSinceHit * 2.3) : 0;
  const bendPx =
    timeSinceHit >= 0 && timeSinceHit < 1.15
      ? Math.exp(-timeSinceHit * 5.2) * Math.sin(timeSinceHit * 34 + 0.35) * 24
      : 0;

  const contactX = screenX - nx * MARBLE_RADIUS;
  const contactY = screenY - ny * MARBLE_RADIUS;
  const span = 64;

  ctx.save();
  drawHitAura(ctx, contactX, contactY, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(contactX, contactY);
  ctx.rotate(angle);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-span + 16, 20);
  ctx.quadraticCurveTo(16, 20 + bendPx, span + 16, 20);
  ctx.stroke();

  ctx.strokeStyle = hitGlow > 0.2 ? pal.glowHit : pal.rimIdle;
  ctx.lineWidth = 8.5 + hitGlow * 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-span, 0);
  ctx.quadraticCurveTo(0, bendPx, span, 0);
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-span, -0.8);
  ctx.quadraticCurveTo(0, bendPx - 0.8, span, -0.8);
  ctx.stroke();

  for (const px of [-span, span]) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.beginPath();
    ctx.arc(px + 12, 16, 12, 0, Math.PI * 2);
    ctx.fill();

    const postG = ctx.createRadialGradient(px - 3, -3, 1, px, 0, 12);
    postG.addColorStop(0, '#FFFFFF');
    postG.addColorStop(0.45, '#CBD5E1');
    postG.addColorStop(0.8, '#475569');
    postG.addColorStop(1, '#1E293B');
    ctx.fillStyle = postG;
    ctx.beginPath();
    ctx.arc(px, 0, 11.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = hitGlow > 0.2 ? pal.glowHit : pal.rimIdle;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, 0, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  drawImpactSparks(ctx, contactX, contactY, nx, ny, pal.sparkHex, timeSinceHit);
}

// 3D Brushed-Chrome Musical Pinwheel Spinner
function draw3DSpinnerWheel(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  nx: number,
  ny: number,
  pal: ObstaclePalette,
  timeSinceHit: number,
  timeSec: number,
  spinDir: number
): void {
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.5 ? Math.exp(-timeSinceHit * 2.0) : 0;
  const kickSpin =
    timeSinceHit >= 0 ? (1 - Math.exp(-timeSinceHit * 3.2)) * Math.PI * 2.1 * spinDir : 0;
  const idleSpin = timeSec * 0.28 * spinDir;
  const rot = idleSpin + kickSpin;

  const bladeR = 40;
  const cx = screenX - nx * (MARBLE_RADIUS + 26);
  const cy = screenY - ny * (MARBLE_RADIUS + 26);

  ctx.save();
  ctx.save();
  ctx.translate(cx + 18, cy + 24);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  for (let b = 0; b < 4; b++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.roundRect(-7, -bladeR, 14, bladeR, 6);
    ctx.fill();
  }
  ctx.restore();

  drawHitAura(ctx, cx, cy, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.translate(cx, cy);
  ctx.rotate(rot);

  for (let b = 0; b < 4; b++) {
    ctx.rotate(Math.PI / 2);

    const bladeG = ctx.createLinearGradient(-7, 0, 7, 0);
    bladeG.addColorStop(0, '#64748B');
    bladeG.addColorStop(0.4, '#F8FAFC');
    bladeG.addColorStop(0.75, '#CBD5E1');
    bladeG.addColorStop(1, '#334155');
    ctx.fillStyle = bladeG;
    ctx.beginPath();
    ctx.roundRect(-7, -bladeR, 14, bladeR - 4, 6);
    ctx.fill();

    ctx.fillStyle = hitGlow > 0.2 ? pal.glowHit : pal.rimIdle;
    ctx.beginPath();
    ctx.roundRect(-7, -bladeR, 14, 12, 6);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(0, -bladeR + 6, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const hubG = ctx.createRadialGradient(-3, -3, 1, 0, 0, 14);
  hubG.addColorStop(0, '#FFFFFF');
  hubG.addColorStop(0.5, '#94A3B8');
  hubG.addColorStop(1, '#1E293B');
  ctx.fillStyle = hubG;
  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = hitGlow > 0.2 ? pal.glowHit : pal.faceIdleB;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  drawImpactSparks(
    ctx,
    screenX - nx * MARBLE_RADIUS,
    screenY - ny * MARBLE_RADIUS,
    nx,
    ny,
    pal.sparkHex,
    timeSinceHit
  );
}

// Luminous Drop Gate Ring at the Top of a Vertical Fall!
function drawDropGate(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  pal: ObstaclePalette,
  timeSinceHit: number
): void {
  const hitGlow = timeSinceHit >= 0 && timeSinceHit < 1.2 ? Math.exp(-timeSinceHit * 2.6) : 0;
  const rx = MARBLE_RADIUS + 17;
  const ry = 9;

  ctx.save();
  drawHitAura(ctx, screenX, screenY, pal.glowHit, pal.faceHitB, hitGlow);

  ctx.strokeStyle = hitGlow > 0.2 ? pal.glowHit : pal.rimIdle;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(screenX, screenY, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(screenX, screenY - 1, rx - 2, ry - 1.5, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawImpactSparks(ctx, screenX, screenY, 0, -1, pal.sparkHex, timeSinceHit);
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  hit: MarbleNoteHit,
  screenX: number,
  screenY: number,
  timeSinceHit: number,
  timeSec: number
): void {
  const pal = OBSTACLE_PALETTES[hit.kind];
  switch (hit.obstacle) {
    case 'horizontal_key':
      drawHorizontalTrackKey(ctx, screenX, screenY, hit.nx, hit.ny, pal, timeSinceHit);
      break;
    case 'vertical_wall':
      draw3DVerticalWallBumper(ctx, screenX, screenY, hit.nx, hit.ny, pal, timeSinceHit);
      break;
    case 'drop_gate':
      drawDropGate(ctx, screenX, screenY, pal, timeSinceHit);
      break;
    case 'pinball':
      draw3DPinballBumper(ctx, screenX, screenY, hit.nx, hit.ny, pal, timeSinceHit);
      break;
    case 'gong':
      draw3DGongDisc(ctx, screenX, screenY, hit.nx, hit.ny, timeSinceHit);
      break;
    case 'prism':
      draw3DCrystalPrism(ctx, screenX, screenY, hit.nx, hit.ny, timeSinceHit);
      break;
    case 'bell':
      draw3DBellChime(ctx, screenX, screenY, hit.nx, hit.ny, pal, timeSinceHit);
      break;
    case 'trampoline':
      draw3DElasticTrampoline(ctx, screenX, screenY, hit.nx, hit.ny, pal, timeSinceHit);
      break;
    case 'spinner':
      draw3DSpinnerWheel(
        ctx,
        screenX,
        screenY,
        hit.nx,
        hit.ny,
        pal,
        timeSinceHit,
        timeSec,
        hit.vxOut >= 0 ? 1 : -1
      );
      break;
    case 'pad':
    default:
      draw3DBumperPad(ctx, screenX, screenY, hit.nx, hit.ny, pal, timeSinceHit);
      break;
  }
}

// ============================================================================
// 3D IRIDESCENT SAPPHIRE GLASS MARBLE (TRUE ROLLING SPIN + SOFT IMPACT SQUASH)
// ============================================================================
function drawIridescentGlassMarble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spinAngle: number,
  energySmooth: number,
  timeSinceHit: number,
  lastHitKind: MarbleNoteHit['kind'],
  isRolling: boolean
): void {
  const r = MARBLE_RADIUS;
  // Subtle organic squash only on bounces/falls — pure round rolling sphere on rails!
  const impactSquash =
    !isRolling && timeSinceHit >= 0 && timeSinceHit < 0.14
      ? Math.sin((timeSinceHit / 0.14) * Math.PI) * 0.08
      : 0;
  const impactTint = timeSinceHit >= 0 && timeSinceHit < 0.55 ? Math.exp(-timeSinceHit * 4.5) : 0;
  const pal = OBSTACLE_PALETTES[lastHitKind];

  ctx.save();

  // 1. Soft studio drop shadow
  const shadowGrad = ctx.createRadialGradient(x + 22, y + 28, 3, x + 22, y + 28, r * 1.65);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  shadowGrad.addColorStop(0.6, 'rgba(15, 23, 42, 0.1)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(x + 22, y + 28, r * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // 2. Soft luminous aura reflecting the last struck musical object
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const haloR = r * (2.3 + energySmooth * 0.6);
  const halo = ctx.createRadialGradient(x, y, r * 0.45, x, y, haloR);
  halo.addColorStop(
    0,
    impactTint > 0.25 ? pal.glowHit : `rgba(125, 211, 252, ${(0.28 + energySmooth * 0.22).toFixed(3)})`
  );
  halo.addColorStop(0.5, `rgba(167, 139, 250, ${(0.12 + energySmooth * 0.1).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.globalAlpha = 0.55 + impactTint * 0.35;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Sapphire Iridescent Glass Sphere
  ctx.translate(x, y);
  ctx.scale(1 + impactSquash, 1 - impactSquash * 0.85);

  const bodyGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.12, 0, 0, r * 1.05);
  bodyGrad.addColorStop(0, '#93C5FD');
  bodyGrad.addColorStop(0.32, '#3B82F6');
  bodyGrad.addColorStop(0.7, '#312E81');
  bodyGrad.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // 4. Internal Rotating Aurora Glass Swirl (physically rolls with horizontal travel!)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(spinAngle);

  const swirlGrad = ctx.createLinearGradient(-r, -r * 0.5, r, r * 0.5);
  swirlGrad.addColorStop(0, 'rgba(167, 243, 208, 0.88)');
  swirlGrad.addColorStop(0.5, 'rgba(244, 114, 182, 0.82)');
  swirlGrad.addColorStop(1, 'rgba(56, 189, 248, 0.88)');
  ctx.strokeStyle = swirlGrad;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, -r * 0.15);
  ctx.bezierCurveTo(-r * 0.25, -r * 0.72, r * 0.3, r * 0.75, r * 0.85, r * 0.12);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.65, r * 0.25);
  ctx.bezierCurveTo(-r * 0.1, -r * 0.35, r * 0.2, r * 0.35, r * 0.72, -r * 0.28);
  ctx.stroke();
  ctx.restore();

  // 5. Studio Softbox Specular Highlight + Bounce Rim Reflection
  const spec = ctx.createRadialGradient(-r * 0.34, -r * 0.38, 1, -r * 0.34, -r * 0.38, r * 0.42);
  spec.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  spec.addColorStop(0.45, 'rgba(255, 255, 255, 0.45)');
  spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.arc(-r * 0.34, -r * 0.38, r * 0.42, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = impactTint > 0.2 ? pal.faceHitB : 'rgba(186, 230, 253, 0.65)';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.arc(0, 0, r - 2.2, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// MAIN RENDERER — CALM 2D CINEMA MARBLE MACHINE (ROLL, BOUNCE, FALL, CURVE!)
// ============================================================================
export function drawMarbleRunFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  course: MarbleCourse,
  input: MarbleDrawInput
): void {
  const { songTimeSec, timeSec, bassSmooth, midSmooth, highSmooth, energySmooth } = input;
  const marble = sampleMarblePosition(course, songTimeSec);

  // Silky C∞ 2D camera with gentle forward look-ahead (zero jerk on bounces or turns!)
  const camOffsets = [-0.26, -0.1, 0.04, 0.18, 0.34];
  const camWeights = [0.12, 0.22, 0.3, 0.22, 0.14];
  let smoothCamCenterX = 0;
  let smoothCamCenterY = 0;
  for (let k = 0; k < camOffsets.length; k++) {
    const p = sampleMarblePosition(course, songTimeSec + camOffsets[k]);
    smoothCamCenterX += p.x * camWeights[k];
    smoothCamCenterY += p.y * camWeights[k];
  }
  const cameraX = smoothCamCenterX - w * 0.5;
  const cameraY = smoothCamCenterY - h * 0.45;

  // 1. Evolving Studio Pearlescent Wall (gentle multi-cycle color transitions)
  const themeProgress = Math.max(0, cameraY / (course.cycleDescentPx * 1.6));
  const tIdxA = Math.floor(themeProgress) % WALL_THEMES.length;
  const tIdxB = (tIdxA + 1) % WALL_THEMES.length;
  const tBlend = themeProgress - Math.floor(themeProgress);
  const themeA = WALL_THEMES[tIdxA];
  const themeB = WALL_THEMES[tIdxB];

  const wallGrad = ctx.createLinearGradient(0, 0, w, h);
  wallGrad.addColorStop(0, lerpRgbCss(themeA.top, themeB.top, tBlend));
  wallGrad.addColorStop(0.5, lerpRgbCss(themeA.mid, themeB.mid, tBlend));
  wallGrad.addColorStop(1, lerpRgbCss(themeA.bot, themeB.bot, tBlend));
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft studio softbox keylight following the marble gently in 2D
  const marbleScreenX = marble.x - cameraX;
  const marbleScreenY = marble.y - cameraY;
  const keyLight = ctx.createRadialGradient(
    marbleScreenX * 0.5 + w * 0.22,
    h * 0.26,
    40,
    marbleScreenX * 0.5 + w * 0.22,
    h * 0.36,
    w * 0.8
  );
  keyLight.addColorStop(0, `rgba(255, 255, 255, ${(0.42 + bassSmooth * 0.08).toFixed(3)})`);
  keyLight.addColorStop(0.55, 'rgba(241, 245, 249, 0.12)');
  keyLight.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = keyLight;
  ctx.fillRect(0, 0, w, h);

  // Subtle 2D architectural studio grid (horizontal AND vertical parallax seams!)
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.075)';
  ctx.lineWidth = 1;
  const gridStep = 148;
  const gxOff = ((cameraX * 0.85) % gridStep + gridStep) % gridStep;
  const gyOff = ((cameraY * 0.85) % gridStep + gridStep) % gridStep;
  for (let gx = -gxOff; gx < w + gridStep; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = -gyOff; gy < h + gridStep; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Soft out-of-focus background ambient shadows drifting in 2D parallax
  ctx.save();
  for (let b = 0; b < 6; b++) {
    const bx = (((b * 280 - cameraX * 0.45) % (w + 260)) + (w + 260)) % (w + 260) - 130;
    const by = (((b * 220 - cameraY * 0.45) % (h + 260)) + (h + 260)) % (h + 260) - 130;
    const br = 54 + (b % 3) * 26;
    const bgBlob = ctx.createRadialGradient(bx, by, 4, bx, by, br);
    bgBlob.addColorStop(0, 'rgba(100, 116, 139, 0.1)');
    bgBlob.addColorStop(1, 'rgba(100, 116, 139, 0)');
    ctx.fillStyle = bgBlob;
    ctx.beginPath();
    ctx.ellipse(bx, by, br * 1.3, br * 0.8, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Determine which distinct cycles are visible in the 2D camera viewport
  const minCycle = Math.floor((cameraY - 340) / course.cycleDescentPx) - 1;
  const maxCycle = Math.ceil((cameraY + h + 340) / course.cycleDescentPx) + 1;

  // 2. Draw Horizontal Rolling Tracks, Curved Half-Pipes, and Vertical Drop Shafts first (behind obstacles)
  for (let c = minCycle; c <= maxCycle; c++) {
    const hits = getCycleHits(course, c);
    const cycleTOff = c * course.cycleDurationSec;

    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      const sx1 = hit.x - cameraX;
      const sy1 = hit.y - cameraY;
      const sx2 = hit.nextX - cameraX;
      const sy2 = hit.nextY - cameraY;

      if (
        Math.max(sy1, sy2) < -240 ||
        Math.min(sy1, sy2) > h + 240 ||
        Math.max(sx1, sx2) < -260 ||
        Math.min(sx1, sx2) > w + 260
      ) {
        continue;
      }

      if (hit.motion === 'roll_rail') {
        drawHorizontalRollingTrack(ctx, sx1, sy1, sx2, sy2, hit.railStyle);
      } else if (hit.motion === 'halfpipe') {
        drawCurvedHalfpipeTrack(
          ctx,
          sx1,
          sy1,
          hit.ctrlX - cameraX,
          hit.ctrlY - cameraY,
          sx2,
          sy2,
          hit.railStyle
        );
      } else if (hit.motion === 'fall') {
        const hitAbsT = cycleTOff + hit.timeSec;
        drawVerticalDropShaft(
          ctx,
          sx1,
          sy1,
          sx2,
          sy2,
          OBSTACLE_PALETTES[hit.kind],
          songTimeSec - hitAbsT,
          hit.dtToNext
        );
      }
    }
  }

  // 3. Draw Visible Varied 3D Musical Obstacles (Horizontal Keys, Vertical Walls, Pads, Gongs, Prisms, Trampolines, Pinballs, Spinners!)
  for (let c = minCycle; c <= maxCycle; c++) {
    const hits = getCycleHits(course, c);
    const cycleTOff = c * course.cycleDurationSec;

    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      const sx = hit.x - cameraX;
      const sy = hit.y - cameraY;
      if (sy < -180 || sy > h + 180 || sx < -180 || sx > w + 180) continue;

      const hitAbsT = cycleTOff + hit.timeSec;
      const timeSinceHit = songTimeSec - hitAbsT;
      drawObstacle(ctx, hit, sx, sy, timeSinceHit, timeSec);
    }
  }

  // 4. Silky Glowing Comet Trail behind the Marble
  const trailSamples = 22;
  const trailSpanSec = 0.42;
  ctx.save();
  ctx.lineCap = 'round';
  for (let s = trailSamples - 1; s >= 1; s--) {
    const f0 = s / trailSamples;
    const f1 = (s - 1) / trailSamples;
    const p0 = sampleMarblePosition(course, songTimeSec - f0 * trailSpanSec);
    const p1 = sampleMarblePosition(course, songTimeSec - f1 * trailSpanSec);
    const alpha = (1 - f0) * (0.28 + midSmooth * 0.22);

    ctx.strokeStyle = `rgba(96, 165, 250, ${alpha.toFixed(3)})`;
    ctx.lineWidth = (1 - f0) * 14 + 2;
    ctx.beginPath();
    ctx.moveTo(p0.x - cameraX, p0.y - cameraY);
    ctx.lineTo(p1.x - cameraX, p1.y - cameraY);
    ctx.stroke();
  }
  ctx.restore();

  // 5. The 3D Iridescent Glass Marble (True Physical Rolling Rotation!)
  const spinAngle = marble.x / MARBLE_RADIUS + songTimeSec * 1.1;
  drawIridescentGlassMarble(
    ctx,
    marbleScreenX,
    marbleScreenY,
    spinAngle,
    energySmooth,
    marble.timeSinceHit,
    marble.lastHitKind,
    marble.motion === 'roll_rail' || marble.motion === 'halfpipe'
  );

  // 6. Subtle Ambient Luminous Dust Motes Shimmering in 2D Parallax
  ctx.save();
  for (let d = 0; d < 18; d++) {
    const dx = (((d * 193 - cameraX * 0.55 + timeSec * 10) % w) + w) % w;
    const dy = (((d * 157 - cameraY * 0.55) % h) + h) % h;
    const tw = 0.4 + 0.6 * Math.sin(timeSec * 2.0 + d * 1.9);
    const r = 1.6 + (d % 3) * 0.9 + highSmooth * 1.3;
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.24 + highSmooth * 0.42) * tw})`;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 7. Gentle Studio Edge Vignette & Optional Cinemascope Bars (zero text over video!)
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.36, w * 0.5, h * 0.5, w * 0.78);
  vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
  vig.addColorStop(1, 'rgba(15, 23, 42, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const barH = input.cinemascope ? 42 : 0;
  if (barH > 0) {
    ctx.fillStyle = '#070A12';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }
}
