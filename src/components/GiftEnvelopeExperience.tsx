import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  Laptop,
  Music2,
  Play,
  RotateCcw,
  Share2,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { InstrumentId } from '../types/music';
import {
  generateGiftQrDataUrl,
  getGiftMelodyPreset,
  GiftEnvelopeConfig,
  GiftEnvelopeTheme,
  isSameAppOriginUrl,
} from '../utils/giftEnvelope';

interface GiftEnvelopeExperienceProps {
  config: GiftEnvelopeConfig;
  isPreview?: boolean;
  onEnterStudio: () => void;
  onStartGuidedGame: () => void;
  onBackToBuilder?: () => void;
}

type RevealStage = 'wrapped' | 'unwrapped' | 'opening' | 'opened';

interface ThemePalette {
  name: string;
  pageBg: string;
  envelopeBack: string;
  envelopePocket: string;
  envelopeSide: string;
  envelopeFlap: string;
  envelopeBorder: string;
  linerBg: string;
  linerStroke: string;
  ribbonColor: string;
  ribbonLight: string;
  ribbonEdge: string;
  sealBg: string;
  sealDark: string;
  sealRing: string;
  sealText: string;
  frontInk: string;
  frontMuted: string;
  ctaBg: string;
  ctaText: string;
  cardAccent: string;
  cardBorder: string;
  confettiColors: string[];
}

export const GIFT_THEME_PALETTES: Record<GiftEnvelopeTheme, ThemePalette> = {
  bordeaux: {
    name: 'Bordeaux & Or',
    pageBg: 'radial-gradient(circle at 50% 22%, #FBF7F0 0%, #EFE6D8 56%, #E0D2BE 100%)',
    envelopeBack: '#531522',
    envelopePocket: '#782132',
    envelopeSide: '#661A2A',
    envelopeFlap: '#8B283B',
    envelopeBorder: '#430E19',
    linerBg: '#F6E7C8',
    linerStroke: '#C99E4E',
    ribbonColor: '#D6B16A',
    ribbonLight: '#EFE0B9',
    ribbonEdge: '#A97E36',
    sealBg: '#B88D44',
    sealDark: '#8A6424',
    sealRing: '#F1DCAA',
    sealText: '#47101C',
    frontInk: '#FDF7EC',
    frontMuted: '#EBD7B4',
    ctaBg: '#6B1C2C',
    ctaText: '#FFFDF8',
    cardAccent: '#782132',
    cardBorder: '#DEC8AD',
    confettiColors: ['#D6B16A', '#8B283B', '#EFE0B9', '#FFFDF8', '#B88D44'],
  },
  midnight: {
    name: 'Bleu Nuit & Or',
    pageBg: 'radial-gradient(circle at 50% 22%, #F5F7FA 0%, #E4EBF4 56%, #D2DCE8 100%)',
    envelopeBack: '#101D30',
    envelopePocket: '#1B2E4B',
    envelopeSide: '#15253D',
    envelopeFlap: '#233B5F',
    envelopeBorder: '#0A1320',
    linerBg: '#EBF0F8',
    linerStroke: '#C39B4F',
    ribbonColor: '#D9B56C',
    ribbonLight: '#F3E4BF',
    ribbonEdge: '#A67F38',
    sealBg: '#C49A4E',
    sealDark: '#8E6B28',
    sealRing: '#F4DFB0',
    sealText: '#101D30',
    frontInk: '#F8FAFC',
    frontMuted: '#CBD5E1',
    ctaBg: '#1B2E4B',
    ctaText: '#FFFFFF',
    cardAccent: '#1B2E4B',
    cardBorder: '#C3D0E0',
    confettiColors: ['#D9B56C', '#233B5F', '#F3E4BF', '#93C5FD', '#B48D44'],
  },
  linen: {
    name: 'Crème & Cachet Rouge',
    pageBg: 'radial-gradient(circle at 50% 22%, #FCF9F4 0%, #F1EBE1 56%, #E3D9CA 100%)',
    envelopeBack: '#D8CEBC',
    envelopePocket: '#F6F0E5',
    envelopeSide: '#EBE1D0',
    envelopeFlap: '#FBF7EF',
    envelopeBorder: '#C2B39A',
    linerBg: '#8F2632',
    linerStroke: '#DFBA7A',
    ribbonColor: '#9E2A36',
    ribbonLight: '#C55561',
    ribbonEdge: '#731923',
    sealBg: '#9E2A36',
    sealDark: '#6E1821',
    sealRing: '#E3A1A7',
    sealText: '#FFF8F0',
    frontInk: '#261E18',
    frontMuted: '#6A5B4E',
    ctaBg: '#8C232E',
    ctaText: '#FFFDF8',
    cardAccent: '#8C232E',
    cardBorder: '#D6C8B3',
    confettiColors: ['#9E2A36', '#C9A25B', '#E3A1A7', '#785E3B', '#E8D8BC'],
  },
  emerald: {
    name: 'Émeraude & Or',
    pageBg: 'radial-gradient(circle at 50% 22%, #F6FAF7 0%, #E5EFE8 56%, #D3E2D8 100%)',
    envelopeBack: '#103227',
    envelopePocket: '#194939',
    envelopeSide: '#143D2F',
    envelopeFlap: '#1F5A47',
    envelopeBorder: '#0B241B',
    linerBg: '#F4EBD7',
    linerStroke: '#C79F52',
    ribbonColor: '#D7B36B',
    ribbonLight: '#F1E2BC',
    ribbonEdge: '#A37E38',
    sealBg: '#C49B4F',
    sealDark: '#8B6827',
    sealRing: '#F2DEAF',
    sealText: '#0F2E23',
    frontInk: '#F4FAF6',
    frontMuted: '#CBE3D5',
    ctaBg: '#164234',
    ctaText: '#FFFDF8',
    cardAccent: '#164234',
    cardBorder: '#C1D5C8',
    confettiColors: ['#D7B36B', '#1F5A47', '#F1E2BC', '#86EFAC', '#B58D43'],
  },
};

interface ConfettiPiece {
  id: number;
  leftPct: number;
  widthPx: number;
  heightPx: number;
  color: string;
  delayMs: number;
  durationMs: number;
  driftPx: number;
  spinDeg: number;
}

const MINI_TRY_INSTRUMENTS: Array<{ id: InstrumentId; label: string }> = [
  { id: 'harp', label: 'Harpe' },
  { id: 'piano', label: 'Piano' },
  { id: 'guitar_nylon', label: 'Guitare' },
  { id: 'kalimba', label: 'Kalimba' },
];

const MINI_TRY_NOTES = [
  { note: 'C4', label: 'Do', sub: 'Doux' },
  { note: 'E4', label: 'Mi', sub: 'Lumineux' },
  { note: 'G4', label: 'Sol', sub: 'Chaleureux' },
  { note: 'C5', label: 'Do aigu', sub: 'Étincelant' },
];

const FLOATING_NOTES = [
  { symbol: '♪', leftPct: 26, delayMs: 80, durMs: 2200, driftPx: -26 },
  { symbol: '♫', leftPct: 44, delayMs: 240, durMs: 2400, driftPx: 14 },
  { symbol: '♪', leftPct: 58, delayMs: 400, durMs: 2100, driftPx: -12 },
  { symbol: '♫', leftPct: 72, delayMs: 560, durMs: 2500, driftPx: 28 },
  { symbol: '♪', leftPct: 36, delayMs: 740, durMs: 2300, driftPx: -18 },
];

export const GiftEnvelopeExperience: React.FC<GiftEnvelopeExperienceProps> = ({
  config,
  isPreview = false,
  onEnterStudio,
  onStartGuidedGame,
  onBackToBuilder,
}) => {
  const [stage, setStage] = useState<RevealStage>('wrapped');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isMelodyPlaying, setIsMelodyPlaying] = useState<boolean>(false);
  const [phoneQr, setPhoneQr] = useState<string | null>(null);
  const [pcQr, setPcQr] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'phone' | 'pc' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [tryInstrument, setTryInstrument] = useState<InstrumentId>('harp');
  const [activeTryNote, setActiveTryNote] = useState<string | null>(null);

  const stageTimersRef = useRef<number[]>([]);
  const melodyTimersRef = useRef<number[]>([]);
  const palette = GIFT_THEME_PALETTES[config.theme] ?? GIFT_THEME_PALETTES.bordeaux;
  const melodyPreset = useMemo(() => getGiftMelodyPreset(config.melody), [config.melody]);

  const sameUrls = useMemo(() => {
    const a = config.phoneUrl.trim().replace(/\/$/, '');
    const b = config.pcUrl.trim().replace(/\/$/, '');
    return a === b;
  }, [config.phoneUrl, config.pcUrl]);

  const phoneIsCurrentApp = useMemo(
    () => isSameAppOriginUrl(config.phoneUrl),
    [config.phoneUrl]
  );
  const pcIsCurrentApp = useMemo(() => isSameAppOriginUrl(config.pcUrl), [config.pcUrl]);

  const confettiPieces = useMemo<ConfettiPiece[]>(() => {
    return Array.from({ length: 34 }, (_, i) => {
      const seed = (i * 37 + 13) % 100;
      const driftSign = i % 2 === 0 ? 1 : -1;
      return {
        id: i,
        leftPct: 3 + ((i * 2.95 + (seed % 7)) % 94),
        widthPx: i % 3 === 0 ? 10 : 7,
        heightPx: i % 3 === 0 ? 6 : 12,
        color: palette.confettiColors[i % palette.confettiColors.length],
        delayMs: (i % 10) * 75,
        durationMs: 2300 + (i % 5) * 320,
        driftPx: driftSign * (16 + (seed % 48)),
        spinDeg: driftSign * (240 + (seed % 280)),
      };
    });
  }, [palette.confettiColors]);

  useEffect(() => {
    let active = true;
    void generateGiftQrDataUrl(config.phoneUrl).then((data) => {
      if (active) setPhoneQr(data);
    });
    if (sameUrls) {
      setPcQr(null);
    } else {
      void generateGiftQrDataUrl(config.pcUrl).then((data) => {
        if (active) setPcQr(data);
      });
    }
    return () => {
      active = false;
    };
  }, [config.phoneUrl, config.pcUrl, sameUrls]);

  const stopMelodyPlayback = useCallback(() => {
    melodyTimersRef.current.forEach((id) => window.clearTimeout(id));
    melodyTimersRef.current = [];
    setIsMelodyPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stageTimersRef.current.forEach((id) => window.clearTimeout(id));
      stageTimersRef.current = [];
      melodyTimersRef.current.forEach((id) => window.clearTimeout(id));
      melodyTimersRef.current = [];
    };
  }, []);

  const playRibbonShimmer = useCallback(() => {
    if (!soundEnabled) return;
    const run = () => {
      audioEngine.triggerNote('harp', 'G5', '4n', undefined, 0.55);
      const tId = window.setTimeout(() => {
        audioEngine.triggerNote('harp', 'C6', '4n', undefined, 0.6);
      }, 110);
      stageTimersRef.current.push(tId);
    };
    if (audioEngine.isReady()) {
      run();
    } else {
      void audioEngine.ensureStarted().then(run).catch(() => {});
    }
  }, [soundEnabled]);

  const playGiftMelody = useCallback(
    (forcePlay = false) => {
      if (!forcePlay && !soundEnabled) return;
      stopMelodyPlayback();
      setIsMelodyPlaying(true);

      const run = () => {
        const lastDelay = melodyPreset.notes.reduce((m, n) => Math.max(m, n.delayMs), 0);
        melodyPreset.notes.forEach((item) => {
          const tId = window.setTimeout(() => {
            audioEngine.triggerNote(
              melodyPreset.instrument,
              item.note,
              item.duration,
              undefined,
              item.velocity
            );
          }, item.delayMs);
          melodyTimersRef.current.push(tId);
        });
        const endId = window.setTimeout(() => {
          setIsMelodyPlaying(false);
        }, lastDelay + 900);
        melodyTimersRef.current.push(endId);
      };

      if (audioEngine.isReady()) {
        run();
      } else {
        void audioEngine
          .ensureStarted()
          .then(run)
          .catch(() => {
            setIsMelodyPlaying(false);
          });
      }
    },
    [melodyPreset, soundEnabled, stopMelodyPlayback]
  );

  const handleUntieRibbon = useCallback(() => {
    if (stage !== 'wrapped') return;
    playRibbonShimmer();
    setStage('unwrapped');
  }, [playRibbonShimmer, stage]);

  const handleBreakSealAndOpen = useCallback(() => {
    if (stage !== 'unwrapped' && stage !== 'wrapped') return;
    setStage('opening');
    setConfettiKey((k) => k + 1);
    playGiftMelody(false);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const delay = reducedMotion ? 120 : 1680;
    const tId = window.setTimeout(() => {
      setStage('opened');
    }, delay);
    stageTimersRef.current.push(tId);
  }, [playGiftMelody, stage]);

  const handleEnvelopeTap = useCallback(() => {
    if (stage === 'wrapped') {
      handleUntieRibbon();
    } else if (stage === 'unwrapped') {
      handleBreakSealAndOpen();
    }
  }, [handleBreakSealAndOpen, handleUntieRibbon, stage]);

  const handleReplay = useCallback(() => {
    stageTimersRef.current.forEach((id) => window.clearTimeout(id));
    stageTimersRef.current = [];
    stopMelodyPlayback();
    setStage('wrapped');
  }, [stopMelodyPlayback]);

  const handlePlayMiniNote = useCallback(
    (note: string) => {
      setActiveTryNote(note);
      const tId = window.setTimeout(() => {
        setActiveTryNote((prev) => (prev === note ? null : prev));
      }, 280);
      stageTimersRef.current.push(tId);

      const trigger = () => {
        audioEngine.triggerNote(tryInstrument, note, '2n', undefined, 0.84);
      };
      if (audioEngine.isReady()) {
        trigger();
      } else {
        void audioEngine.ensureStarted().then(trigger).catch(() => {});
      }
    },
    [tryInstrument]
  );

  const handleCopyUrl = useCallback(async (url: string, target: 'phone' | 'pc') => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setCopiedTarget(target);
    const tId = window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === target ? null : prev));
    }, 2200);
    stageTimersRef.current.push(tId);
  }, []);

  const handleSharePcLink = useCallback(async () => {
    const text = `Voici mon lien ordinateur pour ouvrir KlaSynth :\n${config.pcUrl}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'KlaSynth — Accès Ordinateur',
          text: 'Mon accès KlaSynth sur ordinateur',
          url: config.pcUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await handleCopyUrl(text, 'pc');
    setShareFeedback('Lien ordinateur copié : colle-le dans un mail ou message vers ton PC.');
    const tId = window.setTimeout(() => setShareFeedback(null), 3500);
    stageTimersRef.current.push(tId);
  }, [config.pcUrl, handleCopyUrl]);

  const ribbonVisible = stage === 'wrapped';
  const isOpeningOrOpen = stage === 'opening' || stage === 'opened';

  return (
    <div
      className="fixed inset-0 z-[90] overflow-y-auto select-text"
      style={{ background: palette.pageBg }}
      role="dialog"
      aria-modal="true"
      aria-label={`Enveloppe cadeau pour ${config.to}`}
    >
      {/* Celebratory paper confetti rendered strictly on wax seal opening */}
      {confettiKey > 0 && isOpeningOrOpen && (
        <div
          key={confettiKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-30"
        >
          {confettiPieces.map((piece) => (
            <span
              key={piece.id}
              className="gift-confetti-piece absolute top-0 rounded-[2px]"
              style={
                {
                  left: `${piece.leftPct}%`,
                  width: `${piece.widthPx}px`,
                  height: `${piece.heightPx}px`,
                  backgroundColor: piece.color,
                  '--gift-delay': `${piece.delayMs}ms`,
                  '--gift-dur': `${piece.durationMs}ms`,
                  '--gift-drift': `${piece.driftPx}px`,
                  '--gift-spin': `${piece.spinDeg}deg`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Minimal top utility bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-8 py-3.5">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#44403C]">
          <Music2 className="w-4 h-4 shrink-0" style={{ color: palette.cardAccent }} />
          <span className="font-semibold tracking-tight text-[#1C1917] whitespace-nowrap">
            KlaSynth
          </span>
          <span aria-hidden="true" className="text-[#A8A29E]">
            ·
          </span>
          <span className="truncate text-[#57534E]">{config.occasion || 'Enveloppe cadeau'}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {stage !== 'opened' && (
            <button
              type="button"
              onClick={() => {
                setSoundEnabled((prev) => {
                  const next = !prev;
                  if (!next) stopMelodyPlayback();
                  return next;
                });
              }}
              className="min-h-[40px] px-3 rounded-lg bg-white/85 hover:bg-white border border-black/10 text-xs font-semibold text-[#292524] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              title={soundEnabled ? 'Couper la musique d’ouverture' : 'Activer la musique d’ouverture'}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#78716C]" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? 'Musique active' : 'Silencieux'}</span>
            </button>
          )}

          {isPreview && onBackToBuilder && (
            <button
              type="button"
              onClick={() => {
                stopMelodyPlayback();
                onBackToBuilder();
              }}
              className="min-h-[40px] px-3.5 rounded-lg bg-[#1C1917] hover:bg-[#292524] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Modifier l’enveloppe</span>
            </button>
          )}
        </div>
      </header>

      {/* ===================================================================
          STAGES 1–3 : TACTILE 2-STEP UNBOXING RITUAL (RIBBON -> WAX SEAL -> OPEN)
         =================================================================== */}
      {stage !== 'opened' && (
        <main className="min-h-[calc(100dvh-72px)] flex flex-col items-center justify-center px-4 pb-10 pt-2">
          <div className="w-full max-w-xl flex flex-col items-center">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#57534E] mb-1.5">
              <span>{config.occasion || 'Cadeau spécial'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {stage === 'wrapped'
                  ? 'Étape 1 sur 2'
                  : stage === 'unwrapped'
                    ? 'Étape 2 sur 2'
                    : 'Ouverture en musique'}
              </span>
            </div>

            <h1 className="font-gift-serif text-3xl sm:text-4xl font-semibold text-[#1C1917] text-center text-balance mb-7 sm:mb-9">
              {config.title || config.to}
            </h1>

            {/* 3D Artisan Paper Envelope */}
            <div className="gift-perspective w-full max-w-[490px] mx-auto relative">
              {/* Rising golden music notes during opening */}
              {stage === 'opening' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-6 inset-x-0 h-32 z-40 overflow-visible"
                >
                  {FLOATING_NOTES.map((n, idx) => (
                    <span
                      key={idx}
                      className="gift-note-rise absolute bottom-4 font-gift-serif text-2xl sm:text-3xl font-bold"
                      style={
                        {
                          left: `${n.leftPct}%`,
                          color: palette.ribbonColor,
                          textShadow: '0 2px 8px rgba(0,0,0,0.18)',
                          '--note-delay': `${n.delayMs}ms`,
                          '--note-dur': `${n.durMs}ms`,
                          '--note-drift': `${n.driftPx}px`,
                        } as React.CSSProperties
                      }
                    >
                      {n.symbol}
                    </span>
                  ))}
                </div>
              )}

              <div
                role="button"
                tabIndex={0}
                onClick={handleEnvelopeTap}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleEnvelopeTap();
                  }
                }}
                aria-label={
                  stage === 'wrapped'
                    ? 'Cliquer pour dénouer le ruban satiné'
                    : 'Cliquer pour briser le cachet de cire et ouvrir le cadeau'
                }
                className="gift-envelope-float relative w-full aspect-[1.52/1] cursor-pointer group focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B88D44]/40 rounded-2xl hover:-translate-y-0.5"
              >
                {/* Inner Back Wall with Ornate Gold-Foil Decorative Liner */}
                <div
                  className="absolute inset-0 rounded-2xl shadow-2xl overflow-hidden border"
                  style={{
                    backgroundColor: palette.envelopeBack,
                    borderColor: palette.envelopeBorder,
                  }}
                >
                  {/* Decorative stationery liner visible as flap lifts */}
                  <svg
                    viewBox="0 0 490 322"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full opacity-90 pointer-events-none"
                    aria-hidden="true"
                  >
                    <defs>
                      <pattern
                        id="giftLinerPattern"
                        width="28"
                        height="28"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M14 2 L26 14 L14 26 L2 14 Z"
                          fill="none"
                          stroke={palette.linerStroke}
                          strokeOpacity="0.34"
                          strokeWidth="0.9"
                        />
                        <circle
                          cx="14"
                          cy="14"
                          r="1.8"
                          fill={palette.linerStroke}
                          fillOpacity="0.35"
                        />
                      </pattern>
                    </defs>
                    <rect x="8" y="8" width="474" height="306" rx="10" fill={palette.linerBg} />
                    <rect
                      x="8"
                      y="8"
                      width="474"
                      height="306"
                      rx="10"
                      fill="url(#giftLinerPattern)"
                    />
                  </svg>
                </div>

                {/* Rising Heavy Ivory Invitation Card peeking & sliding out */}
                <div
                  className={`gift-card-slide absolute left-[7%] right-[7%] top-[9%] bottom-[9%] rounded-xl bg-[#FFFDF8] border border-[#E5DAC8] shadow-md px-5 py-4 flex flex-col items-center justify-start text-center z-10 ${
                    isOpeningOrOpen
                      ? '-translate-y-[48%] opacity-100 shadow-2xl'
                      : stage === 'unwrapped'
                        ? 'translate-y-[3%] opacity-100'
                        : 'translate-y-[7%] opacity-95'
                  }`}
                >
                  <div className="w-full h-full rounded-lg border border-[#E5DAC8]/80 px-3 py-3 flex flex-col items-center">
                    <div
                      className="text-[11px] font-semibold tracking-wide mb-1"
                      style={{ color: palette.cardAccent }}
                    >
                      KlaSynth · {melodyPreset.label}
                    </div>
                    <div className="font-gift-serif text-lg sm:text-xl font-semibold text-[#1C1917] leading-snug">
                      {config.title}
                    </div>
                    <div className="w-12 h-px bg-[#D6C7B0] my-2" />
                    <p className="text-xs text-[#57534E] line-clamp-2 max-w-[30ch]">
                      {config.message}
                    </p>
                  </div>
                </div>

                {/* Envelope Front Pocket Folds (Left, Right, Bottom with subtle cotton grain) */}
                <svg
                  viewBox="0 0 490 322"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full rounded-2xl pointer-events-none z-20"
                  aria-hidden="true"
                >
                  <polygon
                    points="0,0 247,172 0,322"
                    fill={palette.envelopeSide}
                    stroke={palette.envelopeBorder}
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                  <polygon
                    points="490,0 243,172 490,322"
                    fill={palette.envelopeSide}
                    stroke={palette.envelopeBorder}
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                  <polygon
                    points="0,322 245,146 490,322"
                    fill={palette.envelopePocket}
                    stroke={palette.envelopeBorder}
                    strokeOpacity="0.32"
                    strokeWidth="1"
                  />
                  {/* Delicate gold inner trim along bottom pocket fold */}
                  <polyline
                    points="16,314 245,158 474,314"
                    fill="none"
                    stroke={palette.ribbonColor}
                    strokeOpacity="0.32"
                    strokeWidth="1"
                  />
                </svg>

                {/* Subtle cotton paper grain overlay */}
                <div
                  aria-hidden="true"
                  className="gift-paper-grain absolute inset-0 rounded-2xl pointer-events-none z-20 opacity-60"
                />

                {/* Collector's musical stamp top-right */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-3.5 right-3.5 z-30 rounded-md border px-2 py-1 text-[9px] font-mono-tabular uppercase tracking-wider transition-opacity duration-500 ${
                    isOpeningOrOpen ? 'opacity-0' : 'opacity-80'
                  }`}
                  style={{
                    borderColor: `${palette.ribbonColor}88`,
                    color: palette.frontMuted,
                    backgroundColor: `${palette.envelopeBack}55`,
                  }}
                >
                  Studio · 2 Accès
                </div>

                {/* Front Pocket Calligraphy */}
                <div
                  className={`absolute inset-x-6 bottom-5 z-20 flex flex-col items-center text-center pointer-events-none transition-opacity duration-500 ${
                    isOpeningOrOpen ? 'opacity-15' : 'opacity-100'
                  }`}
                >
                  <span
                    className="font-gift-serif italic text-base sm:text-lg"
                    style={{ color: palette.frontInk }}
                  >
                    {config.from.trim() ? `De la part de ${config.from.trim()}` : config.to}
                  </span>
                </div>

                {/* Top Triangular Flap (rotates open in 3D!) */}
                <div
                  className={`gift-flap absolute inset-x-0 top-0 h-[57%] z-30 pointer-events-none ${
                    isOpeningOrOpen ? 'gift-flap-open' : ''
                  }`}
                >
                  <svg
                    viewBox="0 0 490 184"
                    preserveAspectRatio="none"
                    className="w-full h-full drop-shadow-md"
                    aria-hidden="true"
                  >
                    <path
                      d="M 2,2 Q 2,0 16,0 L 474,0 Q 488,0 488,2 L 251,177 Q 245,182 239,177 Z"
                      fill={palette.envelopeFlap}
                      stroke={palette.envelopeBorder}
                      strokeOpacity="0.38"
                      strokeWidth="1.2"
                    />
                    {/* Fine gold foil v-edge detail */}
                    <path
                      d="M 24,10 L 245,168 L 466,10"
                      fill="none"
                      stroke={palette.ribbonColor}
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                  </svg>
                </div>

                {/* Embossed Scalloped Wax Seal (revealed clearly once ribbon is untied!) */}
                <div
                  className={`absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 z-40 transition-all duration-600 ${
                    isOpeningOrOpen
                      ? 'scale-125 opacity-0 -translate-y-12'
                      : stage === 'unwrapped'
                        ? 'scale-105 opacity-100 group-hover:scale-110'
                        : 'scale-95 opacity-90'
                  }`}
                >
                  <div className="relative w-[84px] h-[84px] sm:w-[92px] sm:h-[92px] flex items-center justify-center">
                    {/* Scalloped organic wax medallion SVG */}
                    <svg
                      viewBox="0 0 100 100"
                      className="w-full h-full drop-shadow-lg"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id="waxGloss" cx="35%" cy="30%" r="70%">
                          <stop offset="0%" stopColor={palette.sealRing} stopOpacity="0.55" />
                          <stop offset="52%" stopColor={palette.sealBg} stopOpacity="1" />
                          <stop offset="100%" stopColor={palette.sealDark} stopOpacity="1" />
                        </radialGradient>
                      </defs>
                      <path
                        d="M50 4 C57 4 61 9 67 10 C74 11 80 12 85 18 C89 23 88 29 91 36 C94 42 97 47 95 54 C93 61 90 66 88 73 C86 80 82 86 75 89 C69 92 63 91 56 94 C50 97 44 96 38 93 C31 90 24 90 19 85 C13 80 12 73 9 66 C6 60 3 54 5 47 C7 40 9 35 12 28 C14 21 18 15 25 12 C31 9 37 10 43 7 C46 5 48 4 50 4 Z"
                        fill="url(#waxGloss)"
                        stroke={palette.sealDark}
                        strokeWidth="1.5"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="33"
                        fill="none"
                        stroke={palette.sealRing}
                        strokeOpacity="0.72"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="28"
                        fill="none"
                        stroke={palette.sealDark}
                        strokeOpacity="0.45"
                        strokeWidth="1"
                      />
                    </svg>
                    <Music2
                      className="w-7 h-7 sm:w-8 sm:h-8 absolute"
                      style={{ color: palette.sealText }}
                      strokeWidth={2.2}
                    />
                  </div>
                </div>

                {/* Sculpted Satin Cross-Ribbon & Double-Loop Bow (Step 1: Unties smoothly!) */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-40 overflow-hidden rounded-2xl transition-all duration-700 ${
                    ribbonVisible
                      ? 'opacity-100 scale-100'
                      : 'opacity-0 scale-110 -translate-y-3'
                  }`}
                >
                  {/* Vertical satin band */}
                  <div
                    className="absolute left-1/2 top-0 bottom-0 w-7 -translate-x-1/2 border-x"
                    style={{
                      background: `linear-gradient(90deg, ${palette.ribbonEdge} 0%, ${palette.ribbonColor} 28%, ${palette.ribbonLight} 52%, ${palette.ribbonColor} 78%, ${palette.ribbonEdge} 100%)`,
                      borderColor: palette.ribbonEdge,
                    }}
                  />
                  {/* Horizontal satin band */}
                  <div
                    className="absolute top-[52%] left-0 right-0 h-7 -translate-y-1/2 border-y"
                    style={{
                      background: `linear-gradient(180deg, ${palette.ribbonEdge} 0%, ${palette.ribbonColor} 28%, ${palette.ribbonLight} 52%, ${palette.ribbonColor} 78%, ${palette.ribbonEdge} 100%)`,
                      borderColor: palette.ribbonEdge,
                    }}
                  />

                  {/* Sculpted Satin Bow Knot in the center */}
                  <svg
                    viewBox="0 0 160 120"
                    className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 w-32 sm:w-36 h-auto drop-shadow-md transition-transform duration-300 group-hover:scale-105"
                  >
                    {/* Flowing ribbon tails */}
                    <path
                      d="M74 62 C64 80 54 96 42 112 L56 108 L63 116 C70 100 76 82 80 65 Z"
                      fill={palette.ribbonColor}
                      stroke={palette.ribbonEdge}
                      strokeWidth="1.2"
                    />
                    <path
                      d="M86 62 C96 80 106 96 118 112 L104 108 L97 116 C90 100 84 82 80 65 Z"
                      fill={palette.ribbonColor}
                      stroke={palette.ribbonEdge}
                      strokeWidth="1.2"
                    />
                    {/* Left bow loop */}
                    <path
                      d="M78 56 C56 26 16 28 18 54 C20 76 56 76 78 60 Z"
                      fill={palette.ribbonLight}
                      stroke={palette.ribbonEdge}
                      strokeWidth="1.4"
                    />
                    <path
                      d="M76 57 C58 38 30 42 32 55 C34 66 58 66 76 59 Z"
                      fill={palette.ribbonEdge}
                      fillOpacity="0.32"
                    />
                    {/* Right bow loop */}
                    <path
                      d="M82 56 C104 26 144 28 142 54 C140 76 104 76 82 60 Z"
                      fill={palette.ribbonLight}
                      stroke={palette.ribbonEdge}
                      strokeWidth="1.4"
                    />
                    <path
                      d="M84 57 C102 38 130 42 128 55 C126 66 102 66 84 59 Z"
                      fill={palette.ribbonEdge}
                      fillOpacity="0.32"
                    />
                    {/* Center knot */}
                    <rect
                      x="68"
                      y="46"
                      width="24"
                      height="24"
                      rx="8"
                      fill={palette.ribbonColor}
                      stroke={palette.ribbonEdge}
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* Primary Thumb-Friendly Action CTA */}
            <div className="mt-8 sm:mt-10 flex flex-col items-center gap-2.5 w-full max-w-sm">
              {stage === 'wrapped' ? (
                <button
                  type="button"
                  onClick={handleUntieRibbon}
                  className="w-full min-h-[52px] px-7 py-3.5 rounded-xl font-semibold text-base shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: palette.ctaBg,
                    color: palette.ctaText,
                  }}
                >
                  Dénouer le ruban satiné
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBreakSealAndOpen}
                  disabled={stage === 'opening'}
                  className="w-full min-h-[52px] px-7 py-3.5 rounded-xl font-semibold text-base shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70 whitespace-nowrap"
                  style={{
                    backgroundColor: palette.ctaBg,
                    color: palette.ctaText,
                  }}
                >
                  {stage === 'opening'
                    ? 'Ouverture du cadeau en musique…'
                    : 'Briser le cachet de cire'}
                </button>
              )}

              <p className="text-xs text-[#57534E] text-center">
                {stage === 'wrapped'
                  ? 'Monte un peu le son, puis touche le nœud du ruban'
                  : stage === 'unwrapped'
                    ? 'Le ruban est ouvert — touche le cachet de cire pour révéler ta surprise'
                    : `Mélodie en cours : ${melodyPreset.label}`}
              </p>
            </div>
          </div>
        </main>
      )}

      {/* ===================================================================
          STAGE 4 : REVEALED MUSICAL KEEPSAKE CARD
         =================================================================== */}
      {stage === 'opened' && (
        <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-2 pb-14 gift-card-reveal">
          <article
            className="rounded-3xl bg-[#FFFDF8] border shadow-xl overflow-hidden"
            style={{ borderColor: palette.cardBorder }}
          >
            {/* Music Box Player Ribbon Bar */}
            <div className="px-6 sm:px-10 py-3.5 bg-[#FAF6EE] border-b border-[#EDE4D5] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-end gap-[3px] h-4 w-5 shrink-0" aria-hidden="true">
                  {[0, 1, 2, 3].map((bar) => (
                    <span
                      key={bar}
                      className={`w-[3px] rounded-full ${isMelodyPlaying ? 'gift-eq-bar' : ''}`}
                      style={{
                        height: bar % 2 === 0 ? '14px' : '10px',
                        backgroundColor: palette.cardAccent,
                        animationDelay: `${bar * 120}ms`,
                        opacity: isMelodyPlaying ? 1 : 0.4,
                      }}
                    />
                  ))}
                </div>
                <div className="text-xs sm:text-sm text-[#44403C] truncate">
                  <span className="font-semibold text-[#1C1917]">{melodyPreset.label}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#A8A29E]">
                    ·
                  </span>
                  <span className="text-[#57534E]">{melodyPreset.subtitle}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isMelodyPlaying) {
                    stopMelodyPlayback();
                  } else {
                    setSoundEnabled(true);
                    playGiftMelody(true);
                  }
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-white hover:bg-[#F5EFE4] border border-[#DDD0BC] text-xs font-semibold text-[#1C1917] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {isMelodyPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Arrêter</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Réécouter la musique</span>
                  </>
                )}
              </button>
            </div>

            {/* Personal Dedication Letter */}
            <div className="px-6 sm:px-10 pt-8 sm:pt-10 pb-8 border-b border-[#EDE4D5]">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#78716C] mb-3">
                <span className="font-semibold" style={{ color: palette.cardAccent }}>
                  {config.occasion || 'Joyeux Noël'}
                </span>
                {config.from.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>De la part de {config.from.trim()}</span>
                  </>
                )}
              </div>

              <h1 className="font-gift-serif text-3xl sm:text-4xl font-semibold text-[#1C1917] leading-tight text-balance">
                {config.title || config.to}
              </h1>

              <div className="mt-5 text-[15px] sm:text-base leading-relaxed text-[#292524] whitespace-pre-line max-w-[66ch]">
                {config.message}
              </div>

              {config.from.trim() && (
                <div className="mt-5 font-gift-serif italic text-lg text-[#57534E]">
                  — {config.from.trim()}
                </div>
              )}

              {/* Quiet 4-item gift highlights strip */}
              <div className="mt-7 pt-6 border-t border-[#EFE7D8] grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <div className="text-sm font-bold text-[#1C1917]">30+ vrais instruments</div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    Piano, guitare, ukulélé, kalimba, batterie et voix au micro
                  </p>
                </div>
                <div>
                  <div className="text-sm font-bold text-[#1C1917]">Mode Jeu 36 niveaux</div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    Apprends chaque bouton pas à pas avec démos guidées
                  </p>
                </div>
                <div>
                  <div className="text-sm font-bold text-[#1C1917]">Manche & Tablatures</div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    Cordes et cases en direct, export PDF et Guitar Pro
                  </p>
                </div>
                <div>
                  <div className="text-sm font-bold text-[#1C1917]">Assistant IA intégré</div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    Pose une question à tout moment pour connaître les touches
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Mini-Instrument Tryout right inside the gift card! */}
            <div className="px-6 sm:px-10 py-6 bg-[#FFFDF8] border-b border-[#EDE4D5]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#1C1917]">
                    Fais sonner ton cadeau dès maintenant
                  </h2>
                  <p className="text-xs text-[#57534E]">
                    Touche ces 4 notes pour entendre un avant-goût de tes instruments
                  </p>
                </div>

                {/* Instrument selector segmented buttons */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4EFE5] border border-[#E5DAC8] self-start sm:self-auto">
                  {MINI_TRY_INSTRUMENTS.map((inst) => {
                    const active = tryInstrument === inst.id;
                    return (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => setTryInstrument(inst.id)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-[#1C1917] shadow-xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        {inst.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                {MINI_TRY_NOTES.map((item) => {
                  const pressed = activeTryNote === item.note;
                  return (
                    <button
                      key={item.note}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        handlePlayMiniNote(item.note);
                      }}
                      className={`min-h-[68px] sm:min-h-[76px] rounded-xl border px-3 py-2.5 text-left flex flex-col justify-between cursor-pointer transition-all select-none ${
                        pressed
                          ? 'translate-y-0.5 shadow-inner text-white'
                          : 'bg-[#FAF6EE] hover:bg-[#F3EBD9] border-[#E0D2BC] text-[#1C1917]'
                      }`}
                      style={
                        pressed
                          ? {
                              backgroundColor: palette.ctaBg,
                              borderColor: palette.ctaBg,
                            }
                          : undefined
                      }
                    >
                      <span
                        className={`text-base sm:text-lg font-bold leading-none ${
                          pressed ? 'text-white' : 'text-[#1C1917]'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          pressed ? 'text-white/85' : 'text-[#6B5D51]'
                        }`}
                      >
                        {item.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dual Access Section : Phone & Computer */}
            <div className="px-6 sm:px-10 py-7 sm:py-8 bg-[#FAF6EE]/70">
              <div className="mb-5">
                <h2 className="text-lg sm:text-xl font-bold text-[#1C1917]">
                  Tes deux accès : Téléphone et Ordinateur
                </h2>
                <p className="text-sm text-[#57534E] mt-1">
                  {sameUrls
                    ? 'Une même adresse s’adapte automatiquement à ton téléphone comme à ton ordinateur — utilise les boutons ou le QR code ci-dessous.'
                    : 'Voici tes deux adresses dédiées : une pour jouer sur ton téléphone et une pour ton ordinateur.'}
                </p>
              </div>

              {shareFeedback && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-sm font-medium text-[#065F46]">
                  {shareFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                {/* 1. ACCÈS TÉLÉPHONE */}
                <section
                  aria-label="Accès Téléphone"
                  className="rounded-2xl bg-white border border-[#E5DAC8] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${palette.cardAccent}14`,
                          color: palette.cardAccent,
                        }}
                      >
                        <Smartphone className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#1C1917]">Adresse Téléphone</h3>
                        <p className="text-xs text-[#57534E]">
                          Tactile ou clavier Bluetooth · mode paysage
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF6EE] border border-[#E8DEC9] px-3 py-2.5 text-xs font-mono-tabular text-[#292524] break-all">
                      {config.phoneUrl}
                    </div>

                    {phoneQr && (
                      <div className="mt-4 flex items-center gap-3.5">
                        <img
                          src={phoneQr}
                          alt="QR code pour ouvrir KlaSynth sur téléphone"
                          className="w-24 h-24 rounded-xl border border-[#E5DAC8] bg-[#FFFDF8] p-1 shrink-0"
                        />
                        <p className="text-xs leading-relaxed text-[#57534E]">
                          Tu ouvres cette carte sur ton ordinateur ? Scanne ce QR code avec
                          l’appareil photo de ton téléphone pour l’ouvrir tout de suite.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    {phoneIsCurrentApp ? (
                      <button
                        type="button"
                        onClick={() => {
                          stopMelodyPlayback();
                          onEnterStudio();
                        }}
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110 whitespace-nowrap"
                        style={{
                          backgroundColor: palette.ctaBg,
                          color: palette.ctaText,
                        }}
                      >
                        <Smartphone className="w-4 h-4 shrink-0" />
                        <span>Ouvrir sur Téléphone</span>
                      </button>
                    ) : (
                      <a
                        href={config.phoneUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:brightness-110 whitespace-nowrap"
                        style={{
                          backgroundColor: palette.ctaBg,
                          color: palette.ctaText,
                        }}
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>Ouvrir sur Téléphone</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(config.phoneUrl, 'phone')}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5EFE4] hover:bg-[#EAE0D0] border border-[#DDD0BC] text-[#1C1917] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {copiedTarget === 'phone' ? (
                        <>
                          <Check className="w-4 h-4 text-[#059669]" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                </section>

                {/* 2. ACCÈS ORDINATEUR */}
                <section
                  aria-label="Accès Ordinateur"
                  className="rounded-2xl bg-white border border-[#E5DAC8] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-[#0284C7]/12 text-[#0369A1] flex items-center justify-center shrink-0">
                        <Laptop className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#1C1917]">Adresse Ordinateur</h3>
                        <p className="text-xs text-[#57534E]">
                          Clavier AZERTY complet · mixeur · MIDI · vidéo
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F4F7FA] border border-[#D9E2EC] px-3 py-2.5 text-xs font-mono-tabular text-[#1E293B] break-all">
                      {config.pcUrl}
                    </div>

                    {pcQr ? (
                      <div className="mt-4 flex items-center gap-3.5">
                        <img
                          src={pcQr}
                          alt="QR code pour l'adresse ordinateur de KlaSynth"
                          className="w-24 h-24 rounded-xl border border-[#D9E2EC] bg-[#FFFDF8] p-1 shrink-0"
                        />
                        <p className="text-xs leading-relaxed text-[#57534E]">
                          Tu ouvres ce message sur ton téléphone ? Clique sur « M’envoyer sur PC »
                          ou copie ce lien pour l’ouvrir sur ton ordinateur.
                        </p>
                      </div>
                    ) : (
                      <p className="mt-4 text-xs leading-relaxed text-[#57534E]">
                        Tu ouvres cette carte sur ton téléphone ? Clique sur « M’envoyer sur PC »
                        pour te transférer le lien par mail ou message, puis ouvre-le sur ton
                        ordinateur pour jouer au clavier AZERTY.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    {pcIsCurrentApp ? (
                      <button
                        type="button"
                        onClick={() => {
                          stopMelodyPlayback();
                          onEnterStudio();
                        }}
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#17212E] hover:bg-[#273549] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Laptop className="w-4 h-4 shrink-0" />
                        <span>Ouvrir sur Ordinateur</span>
                      </button>
                    ) : (
                      <a
                        href={config.pcUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#17212E] hover:bg-[#273549] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>Ouvrir sur Ordinateur</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleSharePcLink()}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#CBD5E1] text-[#17212E] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {copiedTarget === 'pc' ? (
                        <>
                          <Check className="w-4 h-4 text-[#059669]" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-4 h-4" />
                          <span>M’envoyer sur PC</span>
                        </>
                      )}
                    </button>
                  </div>
                </section>
              </div>
            </div>

            {/* Bottom Start Guide CTA */}
            <div className="px-6 sm:px-10 py-6 bg-[#FFFDF8] border-t border-[#EDE4D5] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    stopMelodyPlayback();
                    onStartGuidedGame();
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Gamepad2 className="w-4 h-4 shrink-0" />
                  <span>Commencer par le Mode Jeu (Niveau 1)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopMelodyPlayback();
                    onEnterStudio();
                  }}
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-[#F5EFE4] hover:bg-[#EAE0D0] border border-[#DDD0BC] text-[#1C1917] text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap"
                >
                  Entrer dans le Studio
                </button>
              </div>

              <button
                type="button"
                onClick={handleReplay}
                className="min-h-[44px] px-3 text-xs font-semibold text-[#57534E] hover:text-[#1C1917] flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Remballer et revoir</span>
              </button>
            </div>
          </article>
        </main>
      )}
    </div>
  );
};
