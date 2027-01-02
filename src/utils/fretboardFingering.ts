/**
 * Universal human-playability solver for ALL instruments in KlaSynth:
 * - Fretted strings (Guitar, Ukulele, Bass): strict fret-span + 4-finger limits + smooth neck continuity
 * - Bowed strings (Violin, Cello): double-stop max (2 notes), adjacent strings only, max 3–4 semitone stretch
 * - Kalimba (17 tines): 2-thumb physical rule (1 per thumb side, or adjacent thumb glissando)
 * - Piano / Keyboards / Harp / Mallets: 2-hand split with max 1-octave (12 semitones) span & max 4 notes per hand
 * - Monophonic winds / solo (Flute, Sax, Trumpet, Trombone, Stylophone): 1 note at a time
 */

import { InstrumentId } from '../types/music';

export type StringInstrumentKind = 'guitar' | 'ukulele' | 'bass' | 'violin' | 'cello';

export interface SolvedFretNote {
  /** 0-based index into the provided `openStrings` array */
  stringIndex: number;
  fret: number;
  midi: number;
  /** True if this note had to be shifted by an octave to stay physically playable */
  octaveAdjusted: boolean;
}

export interface SolveStepOptions {
  /** MIDI pitch of each open string (high-to-low order) */
  openStrings: number[];
  /** Maximum fret available on this instrument */
  maxFret: number;
  /** Instrument family for ergonomic stretch rules */
  instrumentKind: StringInstrumentKind;
  /** Optional previous hand fret anchor (for smooth, minimal-jump position tracking) */
  prevHandFret?: number | null;
}

export const MONOPHONIC_INSTRUMENTS = new Set<InstrumentId>([
  'flute',
  'sax',
  'trumpet',
  'trombone',
  'stylophone',
]);

export function isMonophonicInstrument(id: InstrumentId): boolean {
  return MONOPHONIC_INSTRUMENTS.has(id);
}

/**
 * Maximum humanly playable fret span between the lowest and highest fretted (non-open) notes.
 * Open strings (fret 0) require zero fingers and do NOT restrict span.
 * Near the nut (frets 1..4), physical fret spacing is widest, so span is stricter.
 */
export function getMaxPlayableFretSpan(
  minFretted: number,
  kind: StringInstrumentKind
): number {
  if (kind === 'bass') {
    // Bass frets are significantly wider
    return minFretted <= 4 ? 2 : 3;
  }
  if (kind === 'ukulele') {
    // Ukulele frets are narrower
    return minFretted <= 2 ? 3 : 4;
  }
  if (kind === 'violin' || kind === 'cello') {
    // Bowed neck positions: max 3–4 semitones between simultaneous fingers
    return minFretted <= 4 ? 3 : 4;
  }
  // Guitar: frets 1..4 are widest (max 3-fret span, e.g. 1..4); frets 5+ allow up to 4-fret span
  return minFretted <= 4 ? 3 : 4;
}

/** Maximum simultaneous notes physically playable/idiomatic on a stringed instrument */
function getMaxSimultaneousNotes(kind: StringInstrumentKind, stringCount: number): number {
  if (kind === 'violin' || kind === 'cello') return 2; // Double-stops on bowed strings
  if (kind === 'bass') return 2; // Realistic bass dyads / octaves
  return Math.min(stringCount, 5);
}

/** Estimate minimum left-hand fingers needed (allows 1 index barré on minFret for fretted instruments) */
function estimateFingersNeeded(
  positions: Array<{ stringIndex: number; fret: number }>,
  kind: StringInstrumentKind
): number {
  const fretted = positions.filter((p) => p.fret > 0);
  if (fretted.length <= 1) return fretted.length;

  let minFret = Infinity;
  for (const p of fretted) {
    if (p.fret < minFret) minFret = p.fret;
  }

  let atMinCount = 0;
  let aboveMinCount = 0;
  let minStr = Infinity;
  let maxStr = -Infinity;
  for (const p of fretted) {
    if (p.fret === minFret) {
      atMinCount += 1;
      if (p.stringIndex < minStr) minStr = p.stringIndex;
      if (p.stringIndex > maxStr) maxStr = p.stringIndex;
    } else {
      aboveMinCount += 1;
    }
  }

  // Bowed strings can only barre 2 adjacent strings (fifth)
  const allowBarre = kind !== 'violin' && kind !== 'cello';
  const hasOpenBetweenBarre =
    atMinCount >= 2 &&
    positions.some(
      (p) => p.fret === 0 && p.stringIndex > minStr && p.stringIndex < maxStr
    );

  if (allowBarre && atMinCount >= 2 && !hasOpenBetweenBarre) {
    return 1 + aboveMinCount;
  }
  return atMinCount + aboveMinCount;
}

function isErgonomicallyPlayable(
  positions: Array<{ stringIndex: number; fret: number }>,
  kind: StringInstrumentKind
): boolean {
  // Bowed strings (violin/cello): simultaneous notes MUST sit on adjacent strings so the bow can touch both!
  if ((kind === 'violin' || kind === 'cello') && positions.length >= 2) {
    if (positions.length > 2) return false;
    if (Math.abs(positions[0].stringIndex - positions[1].stringIndex) !== 1) {
      return false;
    }
  }

  let minFretted = Infinity;
  let maxFretted = -Infinity;
  let frettedCount = 0;

  for (const p of positions) {
    if (p.fret > 0) {
      frettedCount += 1;
      if (p.fret < minFretted) minFretted = p.fret;
      if (p.fret > maxFretted) maxFretted = p.fret;
    }
  }

  if (frettedCount >= 2) {
    const span = maxFretted - minFretted;
    const maxSpan = getMaxPlayableFretSpan(minFretted, kind);
    if (span > maxSpan) return false;
  }

  if (estimateFingersNeeded(positions, kind) > 4) {
    return false;
  }

  return true;
}

function scoreVoicing(
  positions: SolvedFretNote[],
  kind: StringInstrumentKind,
  prevHandFret: number | null
): number {
  let minFretted = Infinity;
  let maxFretted = -Infinity;
  let frettedSum = 0;
  let frettedCount = 0;
  let openCount = 0;
  let octaveShiftCount = 0;

  for (const p of positions) {
    if (p.octaveAdjusted) octaveShiftCount += 1;
    if (p.fret === 0) {
      openCount += 1;
    } else {
      frettedCount += 1;
      frettedSum += p.fret;
      if (p.fret < minFretted) minFretted = p.fret;
      if (p.fret > maxFretted) maxFretted = p.fret;
    }
  }

  const span = frettedCount >= 2 ? maxFretted - minFretted : 0;
  const avgFret = frettedCount > 0 ? frettedSum / frettedCount : 0;
  const fingers = estimateFingersNeeded(positions, kind);

  // Prefer adjacent/nearby strings for multi-note grips
  let stringGapPenalty = 0;
  if (positions.length >= 2) {
    const sortedStrings = positions.map((p) => p.stringIndex).sort((a, b) => a - b);
    for (let i = 1; i < sortedStrings.length; i++) {
      const gap = sortedStrings[i] - sortedStrings[i - 1] - 1;
      if (gap > 0) stringGapPenalty += gap * 0.65;
    }
  }

  // Prefer natural pitch order matching physical string order (skip re-entrant ukulele G4)
  let crossingPenalty = 0;
  if (kind !== 'ukulele' && positions.length >= 2) {
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const a = positions[i];
        const b = positions[j];
        if (
          (a.stringIndex < b.stringIndex && a.midi < b.midi) ||
          (a.stringIndex > b.stringIndex && a.midi > b.midi)
        ) {
          crossingPenalty += 1.4;
        }
      }
    }
  }

  let score = 0;
  // 1. Strongly prefer tight, comfortable finger stretches
  score += span * 2.2;
  if (span >= 4) score += 4.5;
  if (span === 3 && minFretted <= 3) score += 1.5;

  // 2. Prefer lower/mid neck positions and open strings (strong 1st-position bias on Ukulele frets 0..4)
  score += avgFret * 0.75;
  if (kind === 'ukulele' && maxFretted > 4) score += (maxFretted - 4) * 3.5;
  if (maxFretted > 9) score += (maxFretted - 9) * 0.85;
  score -= openCount * 0.9;

  // 3. Prefer fewer fingers & cleaner grips
  score += fingers * 0.55;
  score += stringGapPenalty + crossingPenalty;

  // 4. Penalize octave shifts so exact pitches always win when playable
  score += octaveShiftCount * 14;

  // 5. Smooth hand-position continuity across consecutive steps
  if (prevHandFret !== null && frettedCount > 0) {
    const handCenter = (minFretted + maxFretted) / 2;
    score += Math.min(8, Math.abs(handCenter - prevHandFret) * 0.38);
  }

  return score;
}

interface CandidatePos {
  stringIndex: number;
  fret: number;
  midi: number;
  octaveAdjusted: boolean;
}

function getCandidatesForMidi(
  rawMidi: number,
  openStrings: number[],
  maxFret: number,
  allowOctaveVariants: boolean,
  kind: StringInstrumentKind
): CandidatePos[] {
  const minOpen = Math.min(...openStrings);
  const rawMaxPlayable = Math.max(...openStrings) + maxFret;
  // Standard soprano ukulele (G4-C4-E4-A4): frets 0..4 already span a full chromatic octave+ (C4..C#5 = 60..73).
  // Fold notes above C#5 into 1st position so arpeggios/chords use all 4 strings on frets 0..4 instead of shooting up string A (frets 5..12).
  const maxPlayable = kind === 'ukulele' ? Math.min(rawMaxPlayable, 73) : rawMaxPlayable;

  let baseMidi = rawMidi;
  let forcedShift = false;
  while (baseMidi < minOpen) {
    baseMidi += 12;
    forcedShift = true;
  }
  while (baseMidi > maxPlayable) {
    baseMidi -= 12;
    forcedShift = true;
  }

  const targetMidis: Array<{ midi: number; shifted: boolean }> = [
    { midi: baseMidi, shifted: forcedShift },
  ];

  if (allowOctaveVariants) {
    if (baseMidi - 12 >= minOpen) {
      targetMidis.push({ midi: baseMidi - 12, shifted: true });
    }
    if (baseMidi + 12 <= maxPlayable) {
      targetMidis.push({ midi: baseMidi + 12, shifted: true });
    }
  }

  const out: CandidatePos[] = [];
  const seen = new Set<string>();
  for (const t of targetMidis) {
    for (let s = 0; s < openStrings.length; s++) {
      const fret = t.midi - openStrings[s];
      if (fret < 0 || fret > maxFret) continue;
      const key = `${s}:${fret}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        stringIndex: s,
        fret,
        midi: t.midi,
        octaveAdjusted: t.shifted,
      });
    }
  }
  return out;
}

/** Exact backtracking search for a playable assignment of ALL given target MIDI notes */
function searchExactPlayableVoicing(
  midis: number[],
  openStrings: number[],
  maxFret: number,
  kind: StringInstrumentKind,
  prevHandFret: number | null,
  allowOctaveVariants: boolean
): { positions: SolvedFretNote[]; score: number } | null {
  if (midis.length === 0 || midis.length > openStrings.length) return null;

  const candidateLists = midis.map((m) =>
    getCandidatesForMidi(m, openStrings, maxFret, allowOctaveVariants, kind)
  );
  if (candidateLists.some((list) => list.length === 0)) return null;

  // Order notes with fewest candidate positions first for super-fast pruning
  const order = candidateLists
    .map((list, idx) => ({ idx, len: list.length }))
    .sort((a, b) => a.len - b.len)
    .map((x) => x.idx);

  let bestPositions: SolvedFretNote[] | null = null;
  let bestScore = Infinity;

  const usedStrings = new Set<number>();
  const current: SolvedFretNote[] = [];

  const dfs = (depth: number, curMinFret: number, curMaxFret: number) => {
    if (depth === order.length) {
      if (!isErgonomicallyPlayable(current, kind)) return;
      const sc = scoreVoicing(current, kind, prevHandFret);
      if (sc < bestScore) {
        bestScore = sc;
        bestPositions = current.slice();
      }
      return;
    }

    const candidates = candidateLists[order[depth]];
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (usedStrings.has(cand.stringIndex)) continue;

      let nextMin = curMinFret;
      let nextMax = curMaxFret;
      if (cand.fret > 0) {
        if (cand.fret < nextMin) nextMin = cand.fret;
        if (cand.fret > nextMax) nextMax = cand.fret;
        if (nextMin < Infinity && nextMax > -Infinity) {
          const span = nextMax - nextMin;
          if (span > getMaxPlayableFretSpan(nextMin, kind)) {
            continue; // Immediate ergonomic prune!
          }
        }
      }

      usedStrings.add(cand.stringIndex);
      current.push(cand);
      dfs(depth + 1, nextMin, nextMax);
      current.pop();
      usedStrings.delete(cand.stringIndex);
    }
  };

  dfs(0, Infinity, -Infinity);

  if (!bestPositions) return null;
  return { positions: bestPositions, score: bestScore };
}

/** Prioritize melody (highest) + bass (lowest) + inner voices when reducing an overcrowded chord */
function prioritizeNotes(uniqueMidis: number[], maxCount: number): number[] {
  if (uniqueMidis.length <= maxCount) return uniqueMidis;
  const sorted = [...uniqueMidis].sort((a, b) => a - b);
  if (maxCount === 1) return [sorted[sorted.length - 1]];
  const result: number[] = [sorted[0], sorted[sorted.length - 1]];
  const middle = sorted.slice(1, -1);
  while (result.length < maxCount && middle.length > 0) {
    const midIdx = Math.floor(middle.length / 2);
    result.push(middle.splice(midIdx, 1)[0]);
  }
  return result.sort((a, b) => a - b);
}

/**
 * Solve a 100% humanly playable fretboard/fingerboard voicing for simultaneous MIDI notes.
 */
export function solvePlayableStepFingering(
  rawMidis: number[],
  opts: SolveStepOptions
): SolvedFretNote[] {
  const { openStrings, maxFret, instrumentKind, prevHandFret = null } = opts;
  if (rawMidis.length === 0 || openStrings.length === 0) return [];

  const maxNotes = getMaxSimultaneousNotes(instrumentKind, openStrings.length);
  const uniqueMidis = prioritizeNotes(
    Array.from(new Set(rawMidis.map((m) => Math.round(m)))).sort((a, b) => a - b),
    maxNotes
  );

  // Pass 1: Exact pitches, 100% ergonomically playable
  const exact = searchExactPlayableVoicing(
    uniqueMidis,
    openStrings,
    maxFret,
    instrumentKind,
    prevHandFret,
    false
  );
  if (exact) {
    return exact.positions.sort((a, b) => a.stringIndex - b.stringIndex);
  }

  // Pass 2: Same pitch classes with octave adjustment so every note sits under one hand
  if (uniqueMidis.length >= 2) {
    const octaveAdjusted = searchExactPlayableVoicing(
      uniqueMidis,
      openStrings,
      maxFret,
      instrumentKind,
      prevHandFret,
      true
    );
    if (octaveAdjusted) {
      return octaveAdjusted.positions.sort((a, b) => a.stringIndex - b.stringIndex);
    }
  }

  // Pass 3: Largest physically playable subset (prioritizing top melody & bottom bass)
  for (let targetSize = uniqueMidis.length - 1; targetSize >= 1; targetSize--) {
    let bestSubsetResult: { positions: SolvedFretNote[]; score: number } | null = null;
    const subsets: number[][] = [];

    const buildSubsets = (start: number, chosen: number[]) => {
      if (chosen.length === targetSize) {
        subsets.push(chosen.slice());
        return;
      }
      for (let i = start; i <= uniqueMidis.length - (targetSize - chosen.length); i++) {
        chosen.push(uniqueMidis[i]);
        buildSubsets(i + 1, chosen);
        chosen.pop();
      }
    };
    buildSubsets(0, []);

    const highest = uniqueMidis[uniqueMidis.length - 1];
    const lowest = uniqueMidis[0];

    for (const sub of subsets) {
      const res =
        searchExactPlayableVoicing(sub, openStrings, maxFret, instrumentKind, prevHandFret, false) ??
        searchExactPlayableVoicing(sub, openStrings, maxFret, instrumentKind, prevHandFret, true);
      if (!res) continue;

      let priorityBonus = 0;
      if (sub.includes(highest)) priorityBonus -= 2.5;
      if (sub.includes(lowest)) priorityBonus -= 1.5;
      const totalScore = res.score + priorityBonus;

      if (!bestSubsetResult || totalScore < bestSubsetResult.score) {
        bestSubsetResult = { positions: res.positions, score: totalScore };
      }
    }

    if (bestSubsetResult) {
      return bestSubsetResult.positions.sort((a, b) => a.stringIndex - b.stringIndex);
    }
  }

  return [];
}

/** Compute the center fret of a solved voicing to pass as `prevHandFret` for the next step */
export function getHandCenterFret(positions: Array<{ fret: number }>): number | null {
  let minF = Infinity;
  let maxF = -Infinity;
  for (const p of positions) {
    if (p.fret > 0) {
      if (p.fret < minF) minF = p.fret;
      if (p.fret > maxF) maxF = p.fret;
    }
  }
  if (minF === Infinity) return null;
  return (minF + maxF) / 2;
}

// ---- Kalimba 17-key 2-thumb ergonomic rule ----

export interface KalimbaTineCandidate {
  index: number; // 0..16 left-to-right physical position (8 = center C4)
  midi: number;
  side: 'G' | 'C' | 'D';
}

/**
 * Filter simultaneous Kalimba notes to a physically playable 2-thumb combination:
 * - Max 1 non-adjacent tine per thumb (Left = indices 0..7, Center = 8, Right = indices 9..16)
 * - Allows a natural 2–3 adjacent-tine thumb glissando on one side
 * - Never asks one thumb to pluck 2 separated tines at the same instant!
 */
export function solvePlayableKalimbaTines<T extends KalimbaTineCandidate>(
  candidates: T[]
): T[] {
  if (candidates.length <= 1) return candidates;

  // Deduplicate by tine index
  const uniqueMap = new Map<number, T>();
  for (const c of candidates) {
    if (!uniqueMap.has(c.index)) uniqueMap.set(c.index, c);
  }
  const unique = Array.from(uniqueMap.values());
  if (unique.length <= 1) return unique;

  // Check if all chosen tines form a single contiguous thumb glissando of length <= 3 on one side
  const sortedByIdx = [...unique].sort((a, b) => a.index - b.index);
  if (sortedByIdx.length <= 3) {
    const isContiguous = sortedByIdx.every(
      (t, i) => i === 0 || t.index === sortedByIdx[i - 1].index + 1
    );
    const leftSide = sortedByIdx.every((t) => t.index <= 8);
    const rightSide = sortedByIdx.every((t) => t.index >= 8);
    if (isContiguous && (leftSide || rightSide)) {
      return sortedByIdx;
    }
  }

  // Otherwise pick at most 1 primary tine for Left thumb (G/C) + 1 primary tine for Right thumb (D/C)
  // keeping highest melody note and strongest bass/harmony note
  const byPitchDesc = [...unique].sort((a, b) => b.midi - a.midi);
  const top = byPitchDesc[0];

  // Try to pair `top` with a note on the opposite thumb side (or adjacent tine for a glissando)
  const topSide: 'G' | 'D' = top.side === 'D' ? 'D' : 'G';
  const partner = byPitchDesc.slice(1).find((c) => {
    if (c.index === top.index) return false;
    if (Math.abs(c.index - top.index) === 1) return true; // Adjacent glissando
    if (topSide === 'G') return c.side === 'D' || (top.side !== 'C' && c.side === 'C');
    return c.side === 'G' || (top.side !== 'C' && c.side === 'C');
  });

  return partner ? [top, partner].sort((a, b) => a.index - b.index) : [top];
}

// ---- Piano / Keyboard / Harp / Accordion 2-hand realistic span rule ----

export interface SolvedKeyboardHands {
  leftHand: number[];
  rightHand: number[];
  allPlayable: number[];
}

/** Trim a single hand's simultaneous notes so span <= maxSpanSemitones (12 = 1 octave) and <= 4 notes */
function fitSingleHandSpan(
  sortedMidis: number[],
  maxSpanSemitones: number,
  anchor: 'high' | 'low',
  maxNotesPerHand = 4
): number[] {
  if (sortedMidis.length === 0) return [];
  const unique = Array.from(new Set(sortedMidis)).sort((a, b) => a - b);
  if (unique.length === 1) return unique;

  // Keep the anchor note (highest for right-hand melody, lowest for left-hand bass)
  // and bring/filter remaining notes to stay strictly within maxSpanSemitones
  const anchorMidi = anchor === 'high' ? unique[unique.length - 1] : unique[0];
  const fitted: number[] = [];

  for (const m of unique) {
    let candidate = m;
    if (anchor === 'high') {
      while (anchorMidi - candidate > maxSpanSemitones) candidate += 12;
      if (candidate > anchorMidi) continue;
    } else {
      while (candidate - anchorMidi > maxSpanSemitones) candidate -= 12;
      if (candidate < anchorMidi) continue;
    }
    if (!fitted.includes(candidate)) {
      fitted.push(candidate);
    }
  }

  fitted.sort((a, b) => a - b);
  if (fitted.length <= maxNotesPerHand) return fitted;
  return prioritizeNotes(fitted, maxNotesPerHand);
}

/**
 * Split simultaneous notes across Left Hand & Right Hand on Piano / Keyboard / Accordion / Harp
 * ensuring EACH hand never exceeds a comfortable 1-octave (12 semitones) reach and max 4 notes.
 */
export function solvePlayableKeyboardHands(
  rawMidis: number[],
  maxHandSpan = 12
): SolvedKeyboardHands {
  const unique = Array.from(new Set(rawMidis.map((m) => Math.round(m)))).sort((a, b) => a - b);
  if (unique.length === 0) {
    return { leftHand: [], rightHand: [], allPlayable: [] };
  }

  // If all notes already fit comfortably in one hand (<= 1 octave), assign by Middle C (60)
  if (unique[unique.length - 1] - unique[0] <= maxHandSpan) {
    const avg = unique.reduce((s, n) => s + n, 0) / unique.length;
    if (avg >= 58) {
      const rightHand = fitSingleHandSpan(unique, maxHandSpan, 'high', 4);
      return { leftHand: [], rightHand, allPlayable: rightHand };
    }
    const leftHand = fitSingleHandSpan(unique, maxHandSpan, 'low', 4);
    return { leftHand, rightHand: [], allPlayable: leftHand };
  }

  // Find the cleanest natural split point between Left Hand and Right Hand
  let bestSplit = 1;
  let bestCost = Infinity;
  for (let split = 1; split < unique.length; split++) {
    const lh = unique.slice(0, split);
    const rh = unique.slice(split);
    const lhSpan = lh[lh.length - 1] - lh[0];
    const rhSpan = rh[rh.length - 1] - rh[0];
    const overflow = Math.max(0, lhSpan - maxHandSpan) * 10 + Math.max(0, rhSpan - maxHandSpan) * 10;
    const gapBonus = Math.min(8, (rh[0] - lh[lh.length - 1]) * 0.4);
    const midCBias = Math.abs((lh[lh.length - 1] + rh[0]) / 2 - 60) * 0.12;
    const cost = overflow + lhSpan * 0.25 + rhSpan * 0.25 + midCBias - gapBonus;
    if (cost < bestCost) {
      bestCost = cost;
      bestSplit = split;
    }
  }

  const leftHand = fitSingleHandSpan(unique.slice(0, bestSplit), maxHandSpan, 'low', 4);
  const rightHand = fitSingleHandSpan(unique.slice(bestSplit), maxHandSpan, 'high', 4);
  const allPlayable = Array.from(new Set([...leftHand, ...rightHand])).sort((a, b) => a - b);

  return { leftHand, rightHand, allPlayable };
}
