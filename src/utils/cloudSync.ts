import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_QUICK_SLOTS,
  INSTRUMENTS,
  isValidSectionId,
  normalizeSectionsList,
  SCALES,
} from '../data/musicTheory';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  InstrumentId,
  LooperNoteEvent,
  SavedSong,
  SectionId,
  TrackFxSettings,
} from '../types/music';
import { triggerBlobDownload } from './wavExport';

const DEVICE_LABEL_KEY = 'klasynth_device_label_v1';
const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

export interface WorkspaceSyncPayload {
  songName: string;
  scaleId: string;
  bpm: number;
  reverb: number;
  filter: number;
  quickSlots: InstrumentId[];
  trackVolumes: Partial<Record<InstrumentId, number>>;
  trackFx: Partial<Record<InstrumentId, TrackFxSettings>>;
  chainSections: boolean;
  sections?: SectionId[];
  sectionLabels?: Partial<Record<SectionId, string>>;
  arrangement?: SectionId[];
  events: LooperNoteEvent[];
}

export interface RemoteWorkspaceSnapshot extends WorkspaceSyncPayload {
  deviceLabel: string;
  clientRev: number;
  updatedAtMs: number;
}

export function detectDefaultDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Appareil';
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return 'Téléphone Android';
  if (/iphone|ipod/.test(ua)) return 'iPhone';
  if (/ipad/.test(ua)) return 'iPad';
  if (/macintosh|mac os x/.test(ua)) return 'Mac';
  if (/windows/.test(ua)) return 'PC Windows';
  if (/linux/.test(ua)) return 'PC Linux';
  return window.innerWidth >= 1024 ? 'Ordinateur' : 'Téléphone';
}

export function getSavedDeviceLabel(): string {
  try {
    const stored = localStorage.getItem(DEVICE_LABEL_KEY);
    if (stored && stored.trim().length > 0) {
      return stored.trim().slice(0, 64);
    }
  } catch {
    // Ignore storage errors
  }
  return detectDefaultDeviceLabel();
}

export function saveDeviceLabel(label: string): string {
  const cleaned = label.trim().slice(0, 64) || detectDefaultDeviceLabel();
  try {
    localStorage.setItem(DEVICE_LABEL_KEY, cleaned);
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'song'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (cleaned.length >= 1 && VALID_ID_RE.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeScaleId(raw: unknown): string {
  if (typeof raw === 'string' && VALID_ID_RE.test(raw) && SCALES.some((s) => s.id === raw)) {
    return raw;
  }
  return 'a-minor';
}

function sanitizeQuickSlots(slots: unknown): InstrumentId[] {
  if (
    Array.isArray(slots) &&
    slots.length === 6 &&
    slots.every((id) => typeof id === 'string' && INSTRUMENTS.some((i) => i.id === id))
  ) {
    return slots as InstrumentId[];
  }
  return [...DEFAULT_QUICK_SLOTS];
}

function sanitizeTrackVolumes(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 35) break;
    if (INSTRUMENTS.some((i) => i.id === k) && typeof v === 'number' && Number.isFinite(v)) {
      out[k] = clampNum(v, 0, 100, 80);
      count += 1;
    }
  }
  return out;
}

function sanitizeTrackFx(raw: unknown): Record<string, TrackFxSettings> {
  const out: Record<string, TrackFxSettings> = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 35) break;
    if (INSTRUMENTS.some((i) => i.id === k) && v && typeof v === 'object') {
      const f = v as Partial<TrackFxSettings>;
      out[k] = {
        echo: clampNum(f.echo, 0, 100, 0),
        chorus: clampNum(f.chorus, 0, 100, 0),
        drive: clampNum(f.drive, 0, 100, 0),
        tone: clampNum(f.tone, 0, 100, 100),
      };
      count += 1;
    }
  }
  return out;
}

function sanitizeSections(
  raw: unknown,
  events: LooperNoteEvent[],
  arrangement?: SectionId[]
): SectionId[] {
  const input = Array.isArray(raw)
    ? raw.filter((s): s is SectionId => isValidSectionId(s)).slice(0, 64)
    : undefined;
  return normalizeSectionsList(input, events, arrangement).slice(0, 64);
}

function sanitizeSectionLabels(raw: unknown): Partial<Record<SectionId, string>> {
  const out: Partial<Record<SectionId, string>> = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 64) break;
    if (isValidSectionId(k) && typeof v === 'string') {
      const cleaned = v.trim().slice(0, 24);
      if (cleaned.length > 0) {
        out[k] = cleaned;
        count += 1;
      }
    }
  }
  return out;
}

function sanitizeArrangement(raw: unknown): SectionId[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is SectionId => isValidSectionId(s)).slice(0, 64);
}

function sanitizeEvents(raw: unknown): LooperNoteEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: LooperNoteEvent[] = [];
  for (const item of raw) {
    if (out.length >= 2048) break;
    if (!item || typeof item !== 'object') continue;
    const ev = item as Partial<LooperNoteEvent>;
    if (
      typeof ev.id !== 'string' ||
      typeof ev.step !== 'number' ||
      typeof ev.instrument !== 'string' ||
      !INSTRUMENTS.some((i) => i.id === ev.instrument) ||
      !Array.isArray(ev.notes) ||
      ev.notes.length === 0
    ) {
      continue;
    }
    const section: SectionId = isValidSectionId(ev.section) ? ev.section : 'A';
    const type =
      ev.type === 'chord' ||
      ev.type === 'note' ||
      ev.type === 'drum' ||
      ev.type === 'techno' ||
      ev.type === 'sample'
        ? ev.type
        : 'note';
    const cleanEv: LooperNoteEvent = {
      id: ev.id.slice(0, 64),
      step: clampNum(ev.step, 0, 15, 0),
      section,
      instrument: ev.instrument as InstrumentId,
      type,
      notes: ev.notes
        .filter((n): n is string => typeof n === 'string')
        .slice(0, 8)
        .map((n) => n.slice(0, 24)),
      label: typeof ev.label === 'string' ? ev.label.slice(0, 32) : 'Note',
      fullLabel: typeof ev.fullLabel === 'string' ? ev.fullLabel.slice(0, 64) : 'Note',
      duration: typeof ev.duration === 'string' ? ev.duration.slice(0, 16) : '8n',
      velocity:
        typeof ev.velocity === 'number' && Number.isFinite(ev.velocity)
          ? Math.max(0.1, Math.min(1, Number(ev.velocity.toFixed(2))))
          : 0.8,
    };
    if (cleanEv.notes.length > 0) {
      out.push(cleanEv);
    }
  }
  return out;
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  deviceLabel: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeName = (displayName.trim() || 'Mon Studio').slice(0, 64);
  const safeDevice = (deviceLabel.trim() || detectDefaultDeviceLabel()).slice(0, 64);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        displayName: safeName,
        lastDevice: safeDevice,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        lastDevice: safeDevice,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushWorkspaceToCloud(
  uid: string,
  payload: WorkspaceSyncPayload,
  deviceLabel: string,
  clientRev: number
): Promise<void> {
  const path = `users/${uid}/workspace/current`;
  const ref = doc(db, 'users', uid, 'workspace', 'current');
  const safeDevice = (deviceLabel.trim() || detectDefaultDeviceLabel()).slice(0, 64);
  const safeSongName = (payload.songName.trim() || 'Ma boucle').slice(0, 100);

  const cleanEvents = sanitizeEvents(payload.events);
  const cleanArrangement = sanitizeArrangement(payload.arrangement);
  const cleanSections = sanitizeSections(payload.sections, cleanEvents, cleanArrangement);

  const body = {
    songName: safeSongName,
    scaleId: sanitizeScaleId(payload.scaleId),
    bpm: clampNum(payload.bpm, 60, 165, 86),
    reverb: clampNum(payload.reverb, 0, 100, 32),
    filter: clampNum(payload.filter, 0, 100, 100),
    quickSlots: sanitizeQuickSlots(payload.quickSlots),
    trackVolumes: sanitizeTrackVolumes(payload.trackVolumes),
    trackFx: sanitizeTrackFx(payload.trackFx),
    chainSections: Boolean(payload.chainSections),
    sections: cleanSections,
    sectionLabels: sanitizeSectionLabels(payload.sectionLabels),
    arrangement: cleanArrangement,
    events: cleanEvents,
    deviceLabel: safeDevice,
    clientRev: Math.max(0, Math.floor(clientRev)),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...body,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, body);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSongToCloud(
  uid: string,
  song: SavedSong,
  deviceLabel: string
): Promise<string> {
  const safeSongId = sanitizeFirestoreId(song.id, 'song');
  const path = `users/${uid}/songs/${safeSongId}`;
  const ref = doc(db, 'users', uid, 'songs', safeSongId);
  const safeDevice = (deviceLabel.trim() || detectDefaultDeviceLabel()).slice(0, 64);

  const cleanEvents = sanitizeEvents(song.events);
  const cleanArrangement = sanitizeArrangement(song.arrangement);
  const cleanSections = sanitizeSections(song.sections, cleanEvents, cleanArrangement);

  const body = {
    name: (song.name.trim() || 'Ma boucle').slice(0, 100),
    scaleId: sanitizeScaleId(song.scaleId),
    bpm: clampNum(song.bpm, 60, 165, 86),
    reverb: clampNum(song.reverb, 0, 100, 32),
    filter: clampNum(song.filter, 0, 100, 100),
    quickSlots: sanitizeQuickSlots(song.quickSlots),
    trackVolumes: sanitizeTrackVolumes(song.trackVolumes),
    trackFx: sanitizeTrackFx(song.trackFx ?? {}),
    chainSections: Boolean(song.chainSections),
    sections: cleanSections,
    sectionLabels: sanitizeSectionLabels(song.sectionLabels),
    arrangement: cleanArrangement,
    events: cleanEvents,
    deviceLabel: safeDevice,
    updatedAtMs: typeof song.updatedAt === 'number' && song.updatedAt > 0 ? song.updatedAt : Date.now(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        songId: safeSongId,
        ...body,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, body);
    }
    return safeSongId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSongFromCloud(uid: string, songId: string): Promise<void> {
  const safeSongId = sanitizeFirestoreId(songId, 'song');
  const path = `users/${uid}/songs/${safeSongId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'songs', safeSongId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function parseRemoteWorkspaceDoc(data: Record<string, unknown>): RemoteWorkspaceSnapshot {
  const updatedAtObj = data.updatedAt as { toMillis?: () => number } | undefined;
  const ts =
    updatedAtObj && typeof updatedAtObj.toMillis === 'function'
      ? updatedAtObj.toMillis()
      : Date.now();
  const cleanEvents = sanitizeEvents(data.events);
  const cleanArrangement = sanitizeArrangement(data.arrangement);
  const cleanSections = sanitizeSections(data.sections, cleanEvents, cleanArrangement);
  return {
    songName: typeof data.songName === 'string' ? data.songName : 'Ma boucle',
    scaleId: sanitizeScaleId(data.scaleId),
    bpm: clampNum(data.bpm, 60, 165, 86),
    reverb: clampNum(data.reverb, 0, 100, 32),
    filter: clampNum(data.filter, 0, 100, 100),
    quickSlots: sanitizeQuickSlots(data.quickSlots),
    trackVolumes: sanitizeTrackVolumes(data.trackVolumes) as Partial<Record<InstrumentId, number>>,
    trackFx: sanitizeTrackFx(data.trackFx) as Partial<Record<InstrumentId, TrackFxSettings>>,
    chainSections: Boolean(data.chainSections),
    sections: cleanSections,
    sectionLabels: sanitizeSectionLabels(data.sectionLabels),
    arrangement: cleanArrangement,
    events: cleanEvents,
    deviceLabel: typeof data.deviceLabel === 'string' ? data.deviceLabel : 'Autre appareil',
    clientRev: typeof data.clientRev === 'number' ? data.clientRev : 0,
    updatedAtMs: ts,
  };
}

export async function fetchWorkspaceFromCloud(
  uid: string
): Promise<RemoteWorkspaceSnapshot | null> {
  const path = `users/${uid}/workspace/current`;
  const ref = doc(db, 'users', uid, 'workspace', 'current');
  try {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch {
      snap = await getDoc(ref);
    }
    if (!snap.exists()) return null;
    return parseRemoteWorkspaceDoc(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function formatCloudErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'Appareil hors ligne ou réseau instable. Vérifiez le Wi-Fi / 4G puis réessayez.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Accès Cloud refusé : vérifiez que vous êtes connecté avec le même compte vérifié (ou utilisez le QR Code).';
  }
  return 'Synchronisation Cloud interrompue. Réessayez ou utilisez le QR Code instantané.';
}

export function subscribeCloudWorkspace(
  uid: string,
  onUpdate: (snapshot: RemoteWorkspaceSnapshot | null) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/workspace/current`;
  const ref = doc(db, 'users', uid, 'workspace', 'current');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseRemoteWorkspaceDoc(snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeCloudSongs(
  uid: string,
  onUpdate: (songs: SavedSong[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/songs`;
  const q = query(
    collection(db, 'users', uid, 'songs'),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: SavedSong[] = snap.docs
        .map((d) => {
          const data = d.data();
          const cleanEvents = sanitizeEvents(data.events);
          const cleanArrangement = sanitizeArrangement(data.arrangement);
          const cleanSections = sanitizeSections(data.sections, cleanEvents, cleanArrangement);
          return {
            id: typeof data.songId === 'string' ? data.songId : d.id,
            name: typeof data.name === 'string' ? data.name : 'Sans titre',
            updatedAt:
              typeof data.updatedAtMs === 'number'
                ? data.updatedAtMs
                : data.updatedAt && typeof data.updatedAt.toMillis === 'function'
                  ? data.updatedAt.toMillis()
                  : Date.now(),
            scaleId: sanitizeScaleId(data.scaleId),
            bpm: clampNum(data.bpm, 60, 165, 86),
            reverb: clampNum(data.reverb, 0, 100, 32),
            filter: clampNum(data.filter, 0, 100, 100),
            quickSlots: sanitizeQuickSlots(data.quickSlots),
            trackVolumes: sanitizeTrackVolumes(data.trackVolumes) as Partial<
              Record<InstrumentId, number>
            >,
            trackFx: sanitizeTrackFx(data.trackFx) as Partial<
              Record<InstrumentId, TrackFxSettings>
            >,
            chainSections: Boolean(data.chainSections),
            sections: cleanSections,
            sectionLabels: sanitizeSectionLabels(data.sectionLabels),
            arrangement: cleanArrangement,
            events: cleanEvents,
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

// ---- Transfert Express par fichier .klasynth (100% hors-ligne / sans compte) ----
export interface KlasynthProjectFile {
  format: 'klasynth-project-v1';
  exportedAt: number;
  deviceLabel: string;
  workspace: WorkspaceSyncPayload;
}

export function exportProjectToFile(payload: WorkspaceSyncPayload, deviceLabel: string): void {
  const cleanEvents = sanitizeEvents(payload.events);
  const cleanArrangement = sanitizeArrangement(payload.arrangement);
  const cleanSections = sanitizeSections(payload.sections, cleanEvents, cleanArrangement);
  const data: KlasynthProjectFile = {
    format: 'klasynth-project-v1',
    exportedAt: Date.now(),
    deviceLabel,
    workspace: {
      songName: (payload.songName.trim() || 'Ma boucle').slice(0, 100),
      scaleId: sanitizeScaleId(payload.scaleId),
      bpm: clampNum(payload.bpm, 60, 165, 86),
      reverb: clampNum(payload.reverb, 0, 100, 32),
      filter: clampNum(payload.filter, 0, 100, 100),
      quickSlots: sanitizeQuickSlots(payload.quickSlots),
      trackVolumes: sanitizeTrackVolumes(payload.trackVolumes) as Partial<
        Record<InstrumentId, number>
      >,
      trackFx: sanitizeTrackFx(payload.trackFx) as Partial<Record<InstrumentId, TrackFxSettings>>,
      chainSections: Boolean(payload.chainSections),
      sections: cleanSections,
      sectionLabels: sanitizeSectionLabels(payload.sectionLabels),
      arrangement: cleanArrangement,
      events: cleanEvents,
    },
  };
  const safeName = (payload.songName.trim() || 'mon-projet')
    .toLowerCase()
    .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `${safeName || 'mon-projet'}.klasynth.json`);
}

export function parseProjectFileText(rawText: string): WorkspaceSyncPayload | null {
  try {
    const parsed = JSON.parse(rawText) as Partial<KlasynthProjectFile> &
      Partial<WorkspaceSyncPayload>;
    const src = parsed.workspace && typeof parsed.workspace === 'object' ? parsed.workspace : parsed;
    if (!src || !Array.isArray(src.events)) return null;
    const cleanEvents = sanitizeEvents(src.events);
    const cleanArrangement = sanitizeArrangement(src.arrangement);
    const cleanSections = sanitizeSections(src.sections, cleanEvents, cleanArrangement);
    return {
      songName: typeof src.songName === 'string' ? src.songName.slice(0, 100) : 'Morceau importé',
      scaleId: sanitizeScaleId(src.scaleId),
      bpm: clampNum(src.bpm, 60, 165, 86),
      reverb: clampNum(src.reverb, 0, 100, 32),
      filter: clampNum(src.filter, 0, 100, 100),
      quickSlots: sanitizeQuickSlots(src.quickSlots),
      trackVolumes: sanitizeTrackVolumes(src.trackVolumes) as Partial<Record<InstrumentId, number>>,
      trackFx: sanitizeTrackFx(src.trackFx) as Partial<Record<InstrumentId, TrackFxSettings>>,
      chainSections: Boolean(src.chainSections),
      sections: cleanSections,
      sectionLabels: sanitizeSectionLabels(src.sectionLabels),
      arrangement: cleanArrangement,
      events: cleanEvents,
    };
  } catch {
    return null;
  }
}
