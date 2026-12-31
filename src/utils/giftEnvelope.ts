import QRCode from 'qrcode';

export type GiftEnvelopeTheme = 'bordeaux' | 'midnight' | 'linen' | 'emerald';
export type GiftMelodyId = 'musicbox' | 'birthday' | 'serenade';

export interface GiftEnvelopeConfig {
  to: string;
  from: string;
  occasion: string;
  title: string;
  message: string;
  /** Public base URL where the published app is hosted */
  envelopeHostUrl?: string;
  phoneUrl: string;
  pcUrl: string;
  theme: GiftEnvelopeTheme;
  melody: GiftMelodyId;
}

export interface GiftMelodyPreset {
  id: GiftMelodyId;
  label: string;
  subtitle: string;
  instrument: 'harp' | 'piano' | 'vibraphone' | 'guitar_nylon';
  notes: Array<{ note: string; delayMs: number; duration: string; velocity: number }>;
}

export const GIFT_MELODY_PRESETS: GiftMelodyPreset[] = [
  {
    id: 'musicbox',
    label: 'Boîte à musique magique',
    subtitle: 'Arpège cristallin doux et lumineux',
    instrument: 'harp',
    notes: [
      { note: 'C5', delayMs: 0, duration: '4n', velocity: 0.72 },
      { note: 'E5', delayMs: 170, duration: '4n', velocity: 0.74 },
      { note: 'G5', delayMs: 340, duration: '4n', velocity: 0.78 },
      { note: 'B5', delayMs: 520, duration: '2n', velocity: 0.8 },
      { note: 'A5', delayMs: 780, duration: '4n', velocity: 0.75 },
      { note: 'G5', delayMs: 960, duration: '4n', velocity: 0.74 },
      { note: 'E5', delayMs: 1140, duration: '4n', velocity: 0.72 },
      { note: 'D5', delayMs: 1320, duration: '4n', velocity: 0.72 },
      { note: 'C5', delayMs: 1560, duration: '2n', velocity: 0.76 },
      { note: 'E5', delayMs: 1620, duration: '2n', velocity: 0.7 },
      { note: 'G5', delayMs: 1680, duration: '2n', velocity: 0.75 },
      { note: 'C6', delayMs: 1760, duration: '1n', velocity: 0.82 },
    ],
  },
  {
    id: 'birthday',
    label: 'Joyeux Anniversaire',
    subtitle: 'Version douce boîte à musique',
    instrument: 'vibraphone',
    notes: [
      { note: 'G4', delayMs: 0, duration: '8n', velocity: 0.74 },
      { note: 'G4', delayMs: 240, duration: '8n', velocity: 0.72 },
      { note: 'A4', delayMs: 440, duration: '4n', velocity: 0.8 },
      { note: 'G4', delayMs: 800, duration: '4n', velocity: 0.78 },
      { note: 'C5', delayMs: 1160, duration: '4n', velocity: 0.84 },
      { note: 'B4', delayMs: 1520, duration: '2n', velocity: 0.82 },
      { note: 'G4', delayMs: 2100, duration: '8n', velocity: 0.74 },
      { note: 'G4', delayMs: 2340, duration: '8n', velocity: 0.72 },
      { note: 'A4', delayMs: 2540, duration: '4n', velocity: 0.8 },
      { note: 'G4', delayMs: 2900, duration: '4n', velocity: 0.78 },
      { note: 'D5', delayMs: 3260, duration: '4n', velocity: 0.86 },
      { note: 'C5', delayMs: 3640, duration: '2n', velocity: 0.88 },
    ],
  },
  {
    id: 'serenade',
    label: 'Sérénade Acoustique',
    subtitle: 'Accords chaleureux à la guitare douce',
    instrument: 'guitar_nylon',
    notes: [
      { note: 'C4', delayMs: 0, duration: '2n', velocity: 0.74 },
      { note: 'E4', delayMs: 150, duration: '2n', velocity: 0.72 },
      { note: 'G4', delayMs: 300, duration: '2n', velocity: 0.76 },
      { note: 'C5', delayMs: 460, duration: '2n', velocity: 0.8 },
      { note: 'A3', delayMs: 840, duration: '2n', velocity: 0.74 },
      { note: 'E4', delayMs: 990, duration: '2n', velocity: 0.72 },
      { note: 'A4', delayMs: 1140, duration: '2n', velocity: 0.78 },
      { note: 'C5', delayMs: 1300, duration: '2n', velocity: 0.8 },
      { note: 'F3', delayMs: 1680, duration: '2n', velocity: 0.74 },
      { note: 'C4', delayMs: 1830, duration: '2n', velocity: 0.74 },
      { note: 'A4', delayMs: 1980, duration: '2n', velocity: 0.78 },
      { note: 'G4', delayMs: 2240, duration: '2n', velocity: 0.78 },
      { note: 'C4', delayMs: 2560, duration: '1n', velocity: 0.78 },
      { note: 'G4', delayMs: 2630, duration: '1n', velocity: 0.76 },
      { note: 'E5', delayMs: 2720, duration: '1n', velocity: 0.84 },
    ],
  },
];

export function getGiftMelodyPreset(id: GiftMelodyId): GiftMelodyPreset {
  return GIFT_MELODY_PRESETS.find((m) => m.id === id) ?? GIFT_MELODY_PRESETS[0];
}

export const GIFT_DRAFT_STORAGE_KEY = 'klasynth_gift_draft_v5';
export const GIFT_QUERY_PARAM = 'cadeau';
export const GIFT_HASH_PREFIX = '#cadeau=';

interface CompactGiftPayload {
  v: 2;
  t?: string;
  f?: string;
  o?: string;
  h?: string;
  m?: string;
  p?: string;
  c?: string;
  th?: GiftEnvelopeTheme;
  ml?: GiftMelodyId;
}

const VALID_THEMES: GiftEnvelopeTheme[] = ['bordeaux', 'midnight', 'linen', 'emerald'];
const VALID_MELODIES: GiftMelodyId[] = ['musicbox', 'birthday', 'serenade'];

/** True when a URL is an internal AI Studio editor/preview host (not directly openable by external visitors) */
export function isAiStudioPreviewUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(withProto).hostname.toLowerCase();
    return host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
  } catch {
    return false;
  }
}

export function isPrivateDevPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  return isAiStudioPreviewUrl(window.location.href);
}

export function getCleanCurrentAppUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return window.location.origin;
  }
}

export function sanitizeExternalUrl(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

export function stripQueryAndHash(raw: string): string {
  try {
    const withProto = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
    const parsed = new URL(withProto);
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return raw.trim().replace(/\/$/, '');
  }
}

export function createDefaultGiftConfig(baseUrl?: string): GiftEnvelopeConfig {
  const cleanUrl = baseUrl ? stripQueryAndHash(baseUrl) : getCleanCurrentAppUrl();
  return {
    to: 'Futur artiste',
    from: '',
    occasion: 'Joyeux Noël',
    title: 'Joyeux Noël futur artiste',
    message:
      'J’ai créé cette appli pour que tu puisses jouer de n’importe quel instrument.\n\nAmuse-toi bien !',
    envelopeHostUrl: cleanUrl,
    phoneUrl: cleanUrl,
    pcUrl: cleanUrl,
    theme: 'bordeaux',
    melody: 'musicbox',
  };
}

export function loadSavedGiftDraft(): GiftEnvelopeConfig {
  const currentUrl = getCleanCurrentAppUrl();
  const fallback = createDefaultGiftConfig(currentUrl);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(GIFT_DRAFT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GiftEnvelopeConfig>;
    // If user is now visiting from their real published domain, upgrade any old saved preview URL automatically
    const preferUrl = (saved?: string): string => {
      if (typeof saved !== 'string' || !saved.trim()) return currentUrl;
      if (isAiStudioPreviewUrl(saved) && !isAiStudioPreviewUrl(currentUrl)) {
        return currentUrl;
      }
      return saved.trim();
    };
    return {
      to: typeof parsed.to === 'string' && parsed.to.trim() ? parsed.to : fallback.to,
      from: typeof parsed.from === 'string' ? parsed.from : fallback.from,
      occasion:
        typeof parsed.occasion === 'string' && parsed.occasion.trim()
          ? parsed.occasion
          : fallback.occasion,
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : fallback.title,
      message:
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message
          : fallback.message,
      envelopeHostUrl: preferUrl(parsed.envelopeHostUrl),
      phoneUrl: preferUrl(parsed.phoneUrl),
      pcUrl: preferUrl(parsed.pcUrl),
      theme: VALID_THEMES.includes(parsed.theme as GiftEnvelopeTheme)
        ? (parsed.theme as GiftEnvelopeTheme)
        : fallback.theme,
      melody: VALID_MELODIES.includes(parsed.melody as GiftMelodyId)
        ? (parsed.melody as GiftMelodyId)
        : fallback.melody,
    };
  } catch {
    return fallback;
  }
}

export function saveGiftDraft(config: GiftEnvelopeConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GIFT_DRAFT_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUtf8(b64: string): string | null {
  try {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/** Pick the best public base host for the gift link (preferring any non-preview URL entered by the user) */
export function resolveGiftHostBaseUrl(config: GiftEnvelopeConfig, explicitBaseUrl?: string): string {
  const currentUrl = getCleanCurrentAppUrl();
  const candidates = [explicitBaseUrl, config.envelopeHostUrl, config.phoneUrl, config.pcUrl, currentUrl]
    .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    .map((u) => stripQueryAndHash(sanitizeExternalUrl(u, currentUrl)));

  const firstPublic = candidates.find((u) => !isAiStudioPreviewUrl(u));
  return (firstPublic || candidates[0] || currentUrl).replace(/\/$/, '');
}

export function encodeGiftEnvelopeToUrl(config: GiftEnvelopeConfig, baseUrl?: string): string {
  const originUrl = resolveGiftHostBaseUrl(config, baseUrl);
  const defaults = createDefaultGiftConfig(originUrl);

  const cleanPhone = sanitizeExternalUrl(config.phoneUrl, originUrl).replace(/\/$/, '');
  const cleanPc = sanitizeExternalUrl(config.pcUrl, originUrl).replace(/\/$/, '');

  const payload: CompactGiftPayload = { v: 2 };
  const trimTo = config.to.trim().slice(0, 60);
  const trimFrom = config.from.trim().slice(0, 60);
  const trimOccasion = config.occasion.trim().slice(0, 48);
  const trimTitle = config.title.trim().slice(0, 90);
  const trimMessage = config.message.trim().slice(0, 650);

  if (trimTo && trimTo !== defaults.to) payload.t = trimTo;
  if (trimFrom) payload.f = trimFrom;
  if (trimOccasion && trimOccasion !== defaults.occasion) payload.o = trimOccasion;
  if (trimTitle && trimTitle !== defaults.title) payload.h = trimTitle;
  if (trimMessage && trimMessage !== defaults.message) payload.m = trimMessage;
  if (config.theme !== defaults.theme) payload.th = config.theme;
  if (config.melody !== defaults.melody) payload.ml = config.melody;
  if (cleanPhone && cleanPhone !== originUrl && !isAiStudioPreviewUrl(cleanPhone)) {
    payload.p = cleanPhone.slice(0, 300);
  }
  if (cleanPc && cleanPc !== originUrl && !isAiStudioPreviewUrl(cleanPc)) {
    payload.c = cleanPc.slice(0, 300);
  }

  const hasCustomFields = Object.keys(payload).length > 1;
  if (!hasCustomFields) {
    return `${originUrl}/?${GIFT_QUERY_PARAM}=1`;
  }

  const token = utf8ToBase64Url(JSON.stringify(payload));
  return `${originUrl}/?${GIFT_QUERY_PARAM}=${token}`;
}

export function decodeGiftEnvelopeFromLocation(): GiftEnvelopeConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    let token = url.searchParams.get(GIFT_QUERY_PARAM);
    if (!token && url.hash.startsWith(GIFT_HASH_PREFIX)) {
      token = url.hash.slice(GIFT_HASH_PREFIX.length);
    }
    if (!token && /\/cadeau\/?$/i.test(url.pathname)) {
      token = '1';
    }
    if (!token) return null;

    const cleanOrigin = getCleanCurrentAppUrl();
    const defaults = createDefaultGiftConfig(cleanOrigin);
    if (token === '1' || token === 'true') {
      return defaults;
    }

    const jsonText = base64UrlToUtf8(token.trim());
    if (!jsonText) return defaults;

    const parsed = JSON.parse(jsonText) as Partial<CompactGiftPayload>;
    const theme: GiftEnvelopeTheme = VALID_THEMES.includes(parsed.th as GiftEnvelopeTheme)
      ? (parsed.th as GiftEnvelopeTheme)
      : defaults.theme;
    const melody: GiftMelodyId = VALID_MELODIES.includes(parsed.ml as GiftMelodyId)
      ? (parsed.ml as GiftMelodyId)
      : defaults.melody;

    return {
      to: typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim().slice(0, 60) : defaults.to,
      from: typeof parsed.f === 'string' ? parsed.f.trim().slice(0, 60) : '',
      occasion:
        typeof parsed.o === 'string' && parsed.o.trim()
          ? parsed.o.trim().slice(0, 48)
          : defaults.occasion,
      title:
        typeof parsed.h === 'string' && parsed.h.trim()
          ? parsed.h.trim().slice(0, 90)
          : defaults.title,
      message:
        typeof parsed.m === 'string' && parsed.m.trim()
          ? parsed.m.trim().slice(0, 650)
          : defaults.message,
      envelopeHostUrl: cleanOrigin,
      phoneUrl:
        typeof parsed.p === 'string' && parsed.p.trim()
          ? sanitizeExternalUrl(parsed.p, cleanOrigin)
          : cleanOrigin,
      pcUrl:
        typeof parsed.c === 'string' && parsed.c.trim()
          ? sanitizeExternalUrl(parsed.c, cleanOrigin)
          : cleanOrigin,
      theme,
      melody,
    };
  } catch {
    return null;
  }
}

export function clearGiftParamFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete(GIFT_QUERY_PARAM);
    if (url.hash.startsWith(GIFT_HASH_PREFIX)) {
      url.hash = '';
    }
    if (/\/cadeau\/?$/i.test(url.pathname)) {
      url.pathname = url.pathname.replace(/\/cadeau\/?$/i, '/');
    }
    const clean = url.pathname + (url.search ? url.search : '') + (url.hash ? url.hash : '');
    window.history.replaceState(null, '', clean || '/');
  } catch {
    // Ignore history API restrictions
  }
}

export function isSameAppOriginUrl(targetUrl: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const a = new URL(stripQueryAndHash(targetUrl));
    const b = new URL(stripQueryAndHash(window.location.href));
    return a.origin === b.origin && a.pathname.replace(/\/$/, '') === b.pathname.replace(/\/$/, '');
  } catch {
    return false;
  }
}

export function buildReadyToSendGiftMessage(config: GiftEnvelopeConfig, giftUrl: string): string {
  const headline =
    config.title.trim() || `${config.occasion.trim() || 'Joyeux Noël'} ${config.to.trim() || 'futur artiste'}`;
  const sender = config.from.trim();
  const sign = sender ? `\n\n— ${sender}` : '';
  return `${headline} !\n\nMonte un peu le son et clique sur cette enveloppe numérique pour dénouer le ruban, briser le cachet de cire et découvrir tes deux accès (téléphone et ordinateur) :\n${giftUrl}${sign}`;
}

export async function generateGiftQrDataUrl(url: string): Promise<string | null> {
  if (!url.trim()) return null;
  try {
    return await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
      color: {
        dark: '#1C1917',
        light: '#FFFDF8',
      },
    });
  } catch {
    return null;
  }
}
