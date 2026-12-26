import { encodeStereoPcmToWav } from './wavExport';

/**
 * Decodes an audio OR video file (MP3, WAV, M4A, OGG, MP4, WebM, MOV screen recordings)
 * directly on-device using the browser's WebAudio decoder.
 */
export async function decodeMediaFileToAudioBuffer(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    // Pass a copy so decodeAudioData never detaches caller buffers
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    void ctx.close();
  }
}

/**
 * Computes normalized [0..1] amplitude peaks across `barCount` bins for waveform display.
 */
export function computeWaveformPeaks(buffer: AudioBuffer, barCount = 64): number[] {
  const len = buffer.length;
  if (len === 0) return Array(barCount).fill(0.1);

  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const blockSize = Math.max(1, Math.floor(len / barCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(len, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 64));
    let localPeak = 0;
    for (let s = start; s < end; s += step) {
      const amp = Math.max(Math.abs(ch0[s]), Math.abs(ch1[s]));
      if (amp > localPeak) localPeak = amp;
    }
    peaks.push(localPeak);
    if (localPeak > maxPeak) maxPeak = localPeak;
  }

  return peaks.map((p) => Math.max(0.06, Math.min(1, p / maxPeak)));
}

/**
 * Extracts `[startSec, endSec]` from an AudioBuffer, applies gentle anti-click fades
 * and studio peak normalization, and encodes it into a crisp 16-bit PCM WAV Blob.
 */
export function sliceAndEncodeWavBlob(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number
): Blob {
  const sr = buffer.sampleRate;
  const totalSec = buffer.duration;
  const safeStart = Math.max(0, Math.min(totalSec - 0.05, startSec));
  const safeEnd = Math.max(safeStart + 0.05, Math.min(totalSec, endSec));
  // Cap clip length at 12 seconds to keep sampler playback snappy & IndexedDB light
  const clampedEnd = Math.min(safeEnd, safeStart + 12);

  const startSample = Math.floor(safeStart * sr);
  const endSample = Math.min(buffer.length, Math.ceil(clampedEnd * sr));
  const sliceLen = Math.max(1, endSample - startSample);

  const srcL = buffer.getChannelData(0);
  const srcR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : srcL;

  const outL = new Float32Array(sliceLen);
  const outR = new Float32Array(sliceLen);

  let peak = 0;
  for (let i = 0; i < sliceLen; i++) {
    const l = srcL[startSample + i] ?? 0;
    const r = srcR[startSample + i] ?? 0;
    outL[i] = l;
    outR[i] = r;
    const a = Math.max(Math.abs(l), Math.abs(r));
    if (a > peak) peak = a;
  }

  // Peak normalize cleanly to ~0.92 (-0.7 dBFS)
  const gain = peak > 0.005 ? Math.min(5, 0.92 / peak) : 1;
  const fadeSamples = Math.min(Math.floor(sr * 0.005), Math.floor(sliceLen / 6));

  for (let i = 0; i < sliceLen; i++) {
    let env = 1;
    if (fadeSamples > 0) {
      if (i < fadeSamples) env = i / fadeSamples;
      else if (i >= sliceLen - fadeSamples) env = (sliceLen - 1 - i) / fadeSamples;
    }
    outL[i] = Math.max(-1, Math.min(1, outL[i] * gain * env));
    outR[i] = Math.max(-1, Math.min(1, outR[i] * gain * env));
  }

  return encodeStereoPcmToWav([outL], [outR], sr);
}

/**
 * Previews only `[startSec, endSec]` of an AudioBuffer and returns a stop function.
 */
export function playAudioBufferSlice(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number,
  onEnded?: () => void
): () => void {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);

  const safeStart = Math.max(0, Math.min(buffer.duration - 0.05, startSec));
  const duration = Math.max(0.05, Math.min(buffer.duration - safeStart, endSec - safeStart));

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      src.stop();
    } catch {
      // Already stopped
    }
    void ctx.close();
    onEnded?.();
  };

  src.onended = () => {
    stop();
  };

  src.start(0, safeStart, duration);
  return stop;
}
