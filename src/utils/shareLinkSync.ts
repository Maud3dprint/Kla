import QRCode from 'qrcode';
import {
  DEFAULT_QUICK_SLOTS,
  INSTRUMENTS,
  isValidSectionId,
  normalizeSectionsList,
  SCALES,
} from '../data/musicTheory';
import {
  InstrumentId,
  LooperNoteEvent,
  SectionId,
  TrackFxSettings,
} from '../types/music';
import { parseProjectFileText, WorkspaceSyncPayload } from './cloudSync';

export const SHARE_HASH_PREFIX = '#klasynth=';
const MAX_QR_URL_LENGTH = 2300;
const EVENT_TYPES: LooperNoteEvent['type'][] = ['chord', 'note', 'drum', 'techno', 'sample'];

interface CompactWorkspacePayload {
  v: 1;
  n: string;
  s: string;
  b: number;
  r: number;
  f: number;
  q: number[];
  c?: 1;
  sc?: string[];
  sl?: Record<string, string>;
  ar?: string[];
  vl?: Record<string, number>;
  fx?: Record<string, [number, number, number, number]>;
  e: [number, string, number, number, string[], string, string, number][];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function compressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buffer = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buffer = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

function packWorkspace(payload: WorkspaceSyncPayload): CompactWorkspacePayload {
  const instIds = INSTRUMENTS.map((i) => i.id);
  const instToIdx = (id: InstrumentId): number => {
    const idx = instIds.indexOf(id);
    return idx >= 0 ? idx : 0;
  };

  const vl: Record<string, number> = {};
  for (const [k, val] of Object.entries(payload.trackVolumes ?? {})) {
    if (typeof val === 'number' && Math.round(val) !== 80) {
      const idx = instIds.indexOf(k as InstrumentId);
      if (idx >= 0) vl[String(idx)] = Math.max(0, Math.min(100, Math.round(val)));
    }
  }

  const fx: Record<string, [number, number, number, number]> = {};
  for (const [k, f] of Object.entries(payload.trackFx ?? {})) {
    if (f && (f.echo !== 0 || f.chorus !== 0 || f.drive !== 0 || f.tone !== 100)) {
      const idx = instIds.indexOf(k as InstrumentId);
      if (idx >= 0) {
        fx[String(idx)] = [
          Math.round(f.echo),
          Math.round(f.chorus),
          Math.round(f.drive),
          Math.round(f.tone),
        ];
      }
    }
  }

  const packedEvents: CompactWorkspacePayload['e'] = payload.events.slice(0, 1024).map((ev) => [
    Math.max(0, Math.min(15, Math.round(ev.step))),
    ev.section ?? 'A',
    instToIdx(ev.instrument),
    Math.max(0, EVENT_TYPES.indexOf(ev.type)),
    ev.notes.slice(0, 6),
    ev.label.slice(0, 18),
    ev.duration || '8n',
    Number((ev.velocity ?? 0.8).toFixed(2)),
  ]);

  const compact: CompactWorkspacePayload = {
    v: 1,
    n: (payload.songName.trim() || 'Ma boucle').slice(0, 80),
    s: payload.scaleId,
    b: Math.max(60, Math.min(165, Math.round(payload.bpm))),
    r: Math.max(0, Math.min(100, Math.round(payload.reverb))),
    f: Math.max(0, Math.min(100, Math.round(payload.filter))),
    q: (payload.quickSlots.length === 6 ? payload.quickSlots : DEFAULT_QUICK_SLOTS).map(instToIdx),
    e: packedEvents,
  };

  if (payload.chainSections) compact.c = 1;
  if (payload.sections && payload.sections.length > 0) {
    const isDefault =
      payload.sections.length === 4 &&
      payload.sections[0] === 'A' &&
      payload.sections[1] === 'B' &&
      payload.sections[2] === 'C' &&
      payload.sections[3] === 'D';
    if (!isDefault) compact.sc = payload.sections.slice(0, 64);
  }
  if (payload.sectionLabels && Object.keys(payload.sectionLabels).length > 0) {
    compact.sl = payload.sectionLabels as Record<string, string>;
  }
  if (payload.arrangement && payload.arrangement.length > 0) {
    compact.ar = payload.arrangement.slice(0, 64);
  }
  if (Object.keys(vl).length > 0) compact.vl = vl;
  if (Object.keys(fx).length > 0) compact.fx = fx;

  return compact;
}

function unpackWorkspace(data: CompactWorkspacePayload): WorkspaceSyncPayload | null {
  if (!data || data.v !== 1 || !Array.isArray(data.e)) return null;
  const instIds = INSTRUMENTS.map((i) => i.id);
  const idxToInst = (idx: unknown): InstrumentId => {
    const n = typeof idx === 'number' ? idx : Number(idx);
    return Number.isInteger(n) && n >= 0 && n < instIds.length ? instIds[n] : 'piano';
  };

  const quickSlots: InstrumentId[] =
    Array.isArray(data.q) && data.q.length === 6
      ? data.q.map(idxToInst)
      : [...DEFAULT_QUICK_SLOTS];

  const trackVolumes: Partial<Record<InstrumentId, number>> = {};
  if (data.vl && typeof data.vl === 'object') {
    for (const [k, v] of Object.entries(data.vl)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        trackVolumes[idxToInst(k)] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
  }

  const trackFx: Partial<Record<InstrumentId, TrackFxSettings>> = {};
  if (data.fx && typeof data.fx === 'object') {
    for (const [k, arr] of Object.entries(data.fx)) {
      if (Array.isArray(arr) && arr.length === 4) {
        trackFx[idxToInst(k)] = {
          echo: Math.max(0, Math.min(100, Number(arr[0]) || 0)),
          chorus: Math.max(0, Math.min(100, Number(arr[1]) || 0)),
          drive: Math.max(0, Math.min(100, Number(arr[2]) || 0)),
          tone: Math.max(0, Math.min(100, Number(arr[3]) ?? 100)),
        };
      }
    }
  }

  const now = Date.now();
  const events: LooperNoteEvent[] = [];
  data.e.forEach((tuple, idx) => {
    if (!Array.isArray(tuple) || tuple.length < 5) return;
    const notes = Array.isArray(tuple[4])
      ? tuple[4].filter((n): n is string => typeof n === 'string').slice(0, 8)
      : [];
    if (notes.length === 0) return;
    const section: SectionId = isValidSectionId(tuple[1]) ? tuple[1] : 'A';
    const typeIdx = typeof tuple[3] === 'number' ? tuple[3] : 1;
    const type = EVENT_TYPES[typeIdx] ?? 'note';
    const label = typeof tuple[5] === 'string' && tuple[5] ? tuple[5] : notes[0];
    events.push({
      id: `qr-${now}-${idx}`,
      step: Math.max(0, Math.min(15, Math.round(Number(tuple[0]) || 0))),
      section,
      instrument: idxToInst(tuple[2]),
      type,
      notes,
      label,
      fullLabel: label,
      duration: typeof tuple[6] === 'string' && tuple[6] ? tuple[6] : '8n',
      velocity:
        typeof tuple[7] === 'number' && Number.isFinite(tuple[7])
          ? Math.max(0.1, Math.min(1, tuple[7]))
          : 0.8,
    });
  });

  const arrangement: SectionId[] = Array.isArray(data.ar)
    ? data.ar.filter((s): s is SectionId => isValidSectionId(s)).slice(0, 64)
    : [];
  const rawSections = Array.isArray(data.sc)
    ? data.sc.filter((s): s is SectionId => isValidSectionId(s)).slice(0, 64)
    : undefined;
  const sections = normalizeSectionsList(rawSections, events, arrangement);

  const sectionLabels: Partial<Record<SectionId, string>> = {};
  if (data.sl && typeof data.sl === 'object') {
    for (const [k, v] of Object.entries(data.sl)) {
      if (isValidSectionId(k) && typeof v === 'string' && v.trim()) {
        sectionLabels[k] = v.trim().slice(0, 24);
      }
    }
  }

  const scaleId = SCALES.some((s) => s.id === data.s) ? data.s : 'a-minor';

  return {
    songName: typeof data.n === 'string' && data.n.trim() ? data.n.trim().slice(0, 100) : 'Morceau reçu',
    scaleId,
    bpm: typeof data.b === 'number' ? Math.max(60, Math.min(165, Math.round(data.b))) : 86,
    reverb: typeof data.r === 'number' ? Math.max(0, Math.min(100, Math.round(data.r))) : 32,
    filter: typeof data.f === 'number' ? Math.max(0, Math.min(100, Math.round(data.f))) : 100,
    quickSlots,
    trackVolumes,
    trackFx,
    chainSections: Boolean(data.c),
    sections,
    sectionLabels,
    arrangement,
    events,
  };
}

export async function encodeWorkspaceToShareToken(
  payload: WorkspaceSyncPayload
): Promise<string> {
  const compact = packWorkspace(payload);
  const rawBytes = new TextEncoder().encode(JSON.stringify(compact));
  const compressed = await compressDeflateRaw(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return `z1_${bytesToBase64Url(compressed)}`;
  }
  return `p1_${bytesToBase64Url(rawBytes)}`;
}

export function extractShareToken(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const hashIdx = trimmed.indexOf('#klasynth=');
  if (hashIdx >= 0) {
    return trimmed.slice(hashIdx + '#klasynth='.length).split(/[&\s]/)[0] || null;
  }
  const paramIdx = trimmed.indexOf('klasynth=');
  if (paramIdx >= 0) {
    return trimmed.slice(paramIdx + 'klasynth='.length).split(/[&\s]/)[0] || null;
  }
  if (/^(z1_|p1_)[A-Za-z0-9_-]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function decodeShareInputToWorkspace(
  rawInput: string
): Promise<WorkspaceSyncPayload | null> {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Also support pasting raw .klasynth.json text directly
  if (trimmed.startsWith('{')) {
    return parseProjectFileText(trimmed);
  }

  const token = extractShareToken(trimmed);
  if (!token) return null;

  try {
    let jsonBytes: Uint8Array | null = null;
    if (token.startsWith('z1_')) {
      const compressed = base64UrlToBytes(token.slice(3));
      jsonBytes = await decompressDeflateRaw(compressed);
    } else if (token.startsWith('p1_')) {
      jsonBytes = base64UrlToBytes(token.slice(3));
    }
    if (!jsonBytes) return null;
    const jsonText = new TextDecoder().decode(jsonBytes);
    const parsed = JSON.parse(jsonText) as CompactWorkspacePayload;
    return unpackWorkspace(parsed);
  } catch {
    return null;
  }
}

export function buildShareUrl(token: string): string {
  if (typeof window === 'undefined') return `${SHARE_HASH_PREFIX}${token}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${SHARE_HASH_PREFIX}${token}`;
}

export async function generateShareQrDataUrl(url: string): Promise<string | null> {
  if (!url || url.length > MAX_QR_URL_LENGTH) {
    return null;
  }
  try {
    return await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 220,
      color: {
        dark: '#17212E',
        light: '#FFFFFF',
      },
    });
  } catch {
    return null;
  }
}
