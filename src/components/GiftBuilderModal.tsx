import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Gift,
  Laptop,
  Music2,
  Play,
  RotateCcw,
  Share2,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import {
  buildReadyToSendGiftMessage,
  createDefaultGiftConfig,
  encodeGiftEnvelopeToUrl,
  getCleanCurrentAppUrl,
  getGiftMelodyPreset,
  GIFT_MELODY_PRESETS,
  GiftEnvelopeConfig,
  GiftEnvelopeTheme,
  GiftMelodyId,
  isAiStudioPreviewUrl,
  loadSavedGiftDraft,
  saveGiftDraft,
} from '../utils/giftEnvelope';
import { GIFT_THEME_PALETTES } from './GiftEnvelopeExperience';

interface GiftBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onPreviewGift: (config: GiftEnvelopeConfig) => void;
}

const THEME_OPTIONS: Array<{
  id: GiftEnvelopeTheme;
  label: string;
  swatch: string;
  accent: string;
}> = [
  { id: 'bordeaux', label: 'Bordeaux & Or', swatch: '#782132', accent: '#D6B16A' },
  { id: 'midnight', label: 'Bleu Nuit & Or', swatch: '#1B2E4B', accent: '#D9B56C' },
  { id: 'linen', label: 'Crème & Rouge', swatch: '#F6F0E5', accent: '#9E2A36' },
  { id: 'emerald', label: 'Émeraude & Or', swatch: '#194939', accent: '#D7B36B' },
];

const OCCASION_SUGGESTIONS: Array<{ label: string; suggestedMelody?: GiftMelodyId }> = [
  { label: 'Joyeux Noël', suggestedMelody: 'musicbox' },
  { label: 'Joyeux Anniversaire', suggestedMelody: 'birthday' },
  { label: 'Surprise musicale', suggestedMelody: 'serenade' },
  { label: 'Cadeau spécial' },
];

export const GiftBuilderModal: React.FC<GiftBuilderModalProps> = ({
  open,
  onClose,
  onPreviewGift,
}) => {
  const [config, setConfig] = useState<GiftEnvelopeConfig>(() => loadSavedGiftDraft());
  const [copiedMode, setCopiedMode] = useState<'message' | 'link' | null>(null);
  const [copyFallbackHint, setCopyFallbackHint] = useState<string | null>(null);
  const [auditioningId, setAuditioningId] = useState<GiftMelodyId | null>(null);
  const auditionTimersRef = useRef<number[]>([]);
  const linkInputRef = useRef<HTMLInputElement | null>(null);
  const msgTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const stopAudition = useCallback(() => {
    auditionTimersRef.current.forEach((id) => window.clearTimeout(id));
    auditionTimersRef.current = [];
    setAuditioningId(null);
  }, []);

  useEffect(() => {
    if (!open) {
      stopAudition();
      return;
    }
    const currentUrl = getCleanCurrentAppUrl();
    setConfig((prev) => ({
      ...prev,
      envelopeHostUrl: prev.envelopeHostUrl?.trim() || currentUrl,
      phoneUrl: prev.phoneUrl.trim() || currentUrl,
      pcUrl: prev.pcUrl.trim() || currentUrl,
    }));
  }, [open, stopAudition]);

  useEffect(() => {
    return () => {
      auditionTimersRef.current.forEach((id) => window.clearTimeout(id));
      auditionTimersRef.current = [];
    };
  }, []);

  const updateField = <K extends keyof GiftEnvelopeConfig>(
    key: K,
    value: GiftEnvelopeConfig[K]
  ) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      saveGiftDraft(next);
      return next;
    });
  };

  const handleAuditionMelody = (id: GiftMelodyId) => {
    if (auditioningId === id) {
      stopAudition();
      return;
    }
    stopAudition();
    setAuditioningId(id);
    const preset = getGiftMelodyPreset(id);

    const run = () => {
      const lastDelay = preset.notes.reduce((m, n) => Math.max(m, n.delayMs), 0);
      preset.notes.forEach((item) => {
        const tId = window.setTimeout(() => {
          audioEngine.triggerNote(
            preset.instrument,
            item.note,
            item.duration,
            undefined,
            item.velocity
          );
        }, item.delayMs);
        auditionTimersRef.current.push(tId);
      });
      const endId = window.setTimeout(() => {
        setAuditioningId(null);
      }, lastDelay + 850);
      auditionTimersRef.current.push(endId);
    };

    if (audioEngine.isReady()) {
      run();
    } else {
      void audioEngine
        .ensureStarted()
        .then(run)
        .catch(() => setAuditioningId(null));
    }
  };

  const giftUrl = useMemo(() => encodeGiftEnvelopeToUrl(config), [config]);
  const giftUrlIsPrivatePreview = useMemo(() => isAiStudioPreviewUrl(giftUrl), [giftUrl]);
  const readyMessage = useMemo(
    () => buildReadyToSendGiftMessage(config, giftUrl),
    [config, giftUrl]
  );
  const previewPalette = GIFT_THEME_PALETTES[config.theme] ?? GIFT_THEME_PALETTES.bordeaux;

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyText = async (text: string, mode: 'message' | 'link') => {
    setCopyFallbackHint(null);
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      ta.style.opacity = '0.01';
      ta.style.userSelect = 'text';
      ta.style.setProperty('-webkit-user-select', 'text');
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        document.body.removeChild(ta);
      }
    }

    if (copied) {
      setCopiedMode(mode);
      window.setTimeout(() => {
        setCopiedMode((prev) => (prev === mode ? null : prev));
      }, 2400);
    } else {
      // If iframe blocks clipboard API, directly select the visible input so user can Ctrl+C / Copier
      if (mode === 'link' && linkInputRef.current) {
        linkInputRef.current.focus();
        linkInputRef.current.select();
      } else if (mode === 'message' && msgTextareaRef.current) {
        msgTextareaRef.current.focus();
        msgTextareaRef.current.select();
      }
      setCopyFallbackHint(
        'Le navigateur bloque la copie automatique ici : le texte vient d’être sélectionné en bleu, fais Ctrl+C (ou appui long → Copier).'
      );
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) {
      await copyText(readyMessage, 'message');
      return;
    }
    try {
      await navigator.share({
        title: `${config.title || 'Joyeux Noël futur artiste'} — KlaSynth`,
        text: `${config.title || 'Joyeux Noël futur artiste'} ! Monte le son et ouvre cette enveloppe numérique pour découvrir tes deux accès (téléphone et ordinateur) :`,
        url: giftUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleReset = () => {
    stopAudition();
    const fresh = createDefaultGiftConfig();
    setConfig(fresh);
    saveGiftDraft(fresh);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#17212E]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 select-text"
      role="dialog"
      aria-modal="true"
      aria-label="Préparer l'enveloppe cadeau numérique"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopAudition();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl text-[#FFFDF8] flex items-center justify-center shrink-0 transition-colors"
              style={{ backgroundColor: previewPalette.ctaBg }}
            >
              <Gift className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#17212E] truncate">
                Atelier Emballage Cadeau Numérique
              </h2>
              <p className="text-xs text-[#475569] truncate">
                Papier, ruban, musique d’ouverture et les deux accès (téléphone & ordinateur)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopAudition();
              onClose();
            }}
            aria-label="Fermer"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Live Miniature Envelope Preview Banner */}
          <div
            className="rounded-2xl p-4 sm:p-5 border border-[#E2D6C5] flex flex-col md:flex-row items-center gap-5"
            style={{ background: previewPalette.pageBg }}
          >
            {/* Mini Tactile Envelope */}
            <div
              onClick={() => {
                stopAudition();
                onPreviewGift(config);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  stopAudition();
                  onPreviewGift(config);
                }
              }}
              title="Cliquer pour tester l'ouverture complète en grand"
              className="relative w-[220px] aspect-[1.52/1] rounded-xl shadow-lg overflow-hidden shrink-0 cursor-pointer border transition-transform hover:scale-[1.03]"
              style={{
                backgroundColor: previewPalette.envelopePocket,
                borderColor: previewPalette.envelopeBorder,
              }}
            >
              <svg
                viewBox="0 0 220 145"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full"
                aria-hidden="true"
              >
                <polygon points="0,0 110,78 0,145" fill={previewPalette.envelopeSide} />
                <polygon points="220,0 110,78 220,145" fill={previewPalette.envelopeSide} />
                <polygon points="0,145 110,66 220,145" fill={previewPalette.envelopePocket} />
                <polygon points="0,0 220,0 110,82" fill={previewPalette.envelopeFlap} />
                {/* Cross ribbon */}
                <rect
                  x="103"
                  y="0"
                  width="14"
                  height="145"
                  fill={previewPalette.ribbonColor}
                />
                <rect
                  x="0"
                  y="66"
                  width="220"
                  height="14"
                  fill={previewPalette.ribbonColor}
                />
                {/* Center wax seal / bow hint */}
                <circle
                  cx="110"
                  cy="73"
                  r="17"
                  fill={previewPalette.sealBg}
                  stroke={previewPalette.sealRing}
                  strokeWidth="2"
                />
              </svg>
              <Music2
                className="w-4 h-4 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ color: previewPalette.sealText }}
              />
              <div
                className="absolute inset-x-2 bottom-2 text-center font-gift-serif italic text-[11px] truncate"
                style={{ color: previewPalette.frontInk }}
              >
                {config.to || 'Futur artiste'}
              </div>
            </div>

            <div className="flex-1 min-w-0 text-center md:text-left space-y-2">
              <div className="text-xs font-semibold text-[#57534E]">
                Aperçu en direct · {previewPalette.name} ·{' '}
                {getGiftMelodyPreset(config.melody).label}
              </div>
              <div className="font-gift-serif text-xl font-semibold text-[#1C1917] leading-snug">
                {config.title || 'Joyeux Noël futur artiste'}
              </div>
              <p className="text-xs text-[#44403C] leading-relaxed">
                En ouvrant ton lien, il devra d’abord <strong>dénouer le ruban</strong>, puis{' '}
                <strong>briser le cachet de cire</strong> pour lancer la musique, essayer 4 notes
                directement sur la carte et découvrir ses deux accès.
              </p>
            </div>
          </div>

          {/* Theme + Melody Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Style Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#334155]">
                  1. Papier & cachet de cire
                </label>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#17212E] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Réinitialiser</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = config.theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('theme', opt.id)}
                      className={`min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                        active
                          ? 'bg-white border-[#17212E] ring-2 ring-[#17212E]/15'
                          : 'bg-white/75 border-[#CBD5E1] hover:bg-white'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: opt.swatch,
                          borderColor: opt.accent,
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: opt.accent }}
                        />
                      </span>
                      <span className="text-xs font-semibold text-[#17212E] truncate">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Opening Melody Picker with live audition! */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#334155]">
                2. Musique jouée à l’ouverture du cachet
              </label>

              <div className="space-y-2">
                {GIFT_MELODY_PRESETS.map((m) => {
                  const active = config.melody === m.id;
                  const playing = auditioningId === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-all ${
                        active
                          ? 'bg-white border-[#17212E] ring-2 ring-[#17212E]/12'
                          : 'bg-white/75 border-[#CBD5E1] hover:bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => updateField('melody', m.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#17212E] truncate">{m.label}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{m.subtitle}</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          updateField('melody', m.id);
                          handleAuditionMelody(m.id);
                        }}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                          playing
                            ? 'bg-[#17212E] text-white'
                            : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] text-[#17212E]'
                        }`}
                      >
                        {playing ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>Écouter</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Occasion quick choices + Recipient & Sender */}
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#334155]">
                3. Occasion (affichée sur l’enveloppe)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {OCCASION_SUGGESTIONS.map((item) => {
                  const active = config.occasion.trim() === item.label;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        updateField('occasion', item.label);
                        if (item.suggestedMelody) {
                          updateField('melody', item.suggestedMelody);
                        }
                      }}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#17212E] border-[#17212E] text-white'
                          : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="gift-to" className="block text-xs font-bold text-[#334155]">
                  Surnom ou prénom sur l’enveloppe
                </label>
                <input
                  id="gift-to"
                  type="text"
                  maxLength={60}
                  value={config.to}
                  onChange={(e) => updateField('to', e.target.value)}
                  placeholder="Futur artiste"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#17212E] focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="gift-from" className="block text-xs font-bold text-[#334155]">
                  Signature (facultatif — laisser vide pour ne rien afficher)
                </label>
                <input
                  id="gift-from"
                  type="text"
                  maxLength={60}
                  value={config.from}
                  onChange={(e) => updateField('from', e.target.value)}
                  placeholder="Laisser vide si pas besoin"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#17212E] focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gift-title" className="block text-xs font-bold text-[#334155]">
                Titre sur l’enveloppe et la carte
              </label>
              <input
                id="gift-title"
                type="text"
                maxLength={90}
                value={config.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="Joyeux Noël futur artiste"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#17212E] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gift-message" className="block text-xs font-bold text-[#334155]">
                Ton mot personnalisé (s’affiche dès que le cachet est brisé)
              </label>
              <textarea
                id="gift-message"
                rows={4}
                maxLength={650}
                value={config.message}
                onChange={(e) => updateField('message', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm leading-relaxed text-[#17212E] focus:outline-none focus:border-[#0284C7] resize-y"
              />
            </div>
          </div>

          {/* The Two Addresses : Phone & Computer + Public Envelope Host */}
          <div className="rounded-2xl bg-white border border-[#CBD5E1] p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#17212E]">
                4. Les adresses publiques de ton application
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Colle ci-dessous la <strong>vraie adresse publiée</strong> de KlaSynth (celle
                donnée après avoir cliqué sur « Publier » — sans « ais-dev- » ni « ais-pre- »).
              </p>
            </div>

            {giftUrlIsPrivatePreview && (
              <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B] p-3.5 text-xs text-[#78350F] space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-[#92400E]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Attention : ce lien est encore une adresse d’aperçu privée AI Studio !</span>
                </div>
                <p className="leading-relaxed">
                  Les adresses en <span className="font-mono-tabular font-semibold">ais-dev-…</span>{' '}
                  ou <span className="font-mono-tabular font-semibold">ais-pre-…</span> affichent{' '}
                  <strong>« Page introuvable »</strong> sur le téléphone de quelqu’un d’autre.
                  Pour que ça marche : ouvre l’adresse donnée par <strong>Publier</strong> (ou
                  colle-la dans le champ ci-dessous) avant de copier ton lien cadeau.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="gift-host-url" className="block text-xs font-bold text-[#334155]">
                Adresse publique publiée (celle qui ouvre l’enveloppe cadeau)
              </label>
              <input
                id="gift-host-url"
                type="url"
                value={config.envelopeHostUrl ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setConfig((prev) => {
                    const next: GiftEnvelopeConfig = {
                      ...prev,
                      envelopeHostUrl: val,
                      phoneUrl: isAiStudioPreviewUrl(prev.phoneUrl) || prev.phoneUrl === prev.envelopeHostUrl ? val : prev.phoneUrl,
                      pcUrl: isAiStudioPreviewUrl(prev.pcUrl) || prev.pcUrl === prev.envelopeHostUrl ? val : prev.pcUrl,
                    };
                    saveGiftDraft(next);
                    return next;
                  });
                }}
                placeholder="Colle ici ton adresse publiée (ex : https://klasynth-….a.run.app)"
                className="w-full h-11 px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono-tabular text-[#17212E] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="gift-phone-url"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#334155]"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#782132]" />
                  <span>Adresse Téléphone (révélée dedans)</span>
                </label>
                <input
                  id="gift-phone-url"
                  type="url"
                  value={config.phoneUrl}
                  onChange={(e) => updateField('phoneUrl', e.target.value)}
                  placeholder="https://…"
                  className="w-full h-11 px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono-tabular text-[#17212E] focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="gift-pc-url"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#334155]"
                >
                  <Laptop className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Adresse Ordinateur (révélée dedans)</span>
                </label>
                <input
                  id="gift-pc-url"
                  type="url"
                  value={config.pcUrl}
                  onChange={(e) => updateField('pcUrl', e.target.value)}
                  placeholder="https://…"
                  className="w-full h-11 px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono-tabular text-[#17212E] focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>
          </div>

          {/* Ready-to-send Short Link & SMS / WhatsApp message preview */}
          <div className="rounded-2xl bg-[#EFF3F7] border border-[#CBD5E1] p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="gift-final-link" className="text-xs font-bold text-[#17212E]">
                  Lien direct de l’enveloppe cadeau (court et cliquable)
                </label>
                {!giftUrlIsPrivatePreview && (
                  <a
                    href={giftUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[#0369A1] hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Vérifier ce lien</span>
                  </a>
                )}
              </div>
              <input
                id="gift-final-link"
                ref={linkInputRef}
                type="text"
                readOnly
                value={giftUrl}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#D8E0E8] text-xs font-mono-tabular text-[#0369A1] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gift-final-msg" className="block text-xs font-bold text-[#17212E]">
                Message complet prêt à envoyer (SMS, WhatsApp, Messenger)
              </label>
              <textarea
                id="gift-final-msg"
                ref={msgTextareaRef}
                readOnly
                rows={4}
                value={readyMessage}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="w-full rounded-xl bg-white border border-[#D8E0E8] p-3 text-xs leading-relaxed text-[#334155] resize-none focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            {copyFallbackHint && (
              <p className="text-xs font-semibold text-[#B45309]">{copyFallbackHint}</p>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-5 py-4 bg-white border-t border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              stopAudition();
              onPreviewGift(config);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5EFE4] hover:bg-[#EAE0D0] border border-[#D7CBB8] text-[#1C1917] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Eye className="w-4 h-4 shrink-0" />
            <span>Tester l’ouverture cadeau</span>
          </button>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={() => void copyText(giftUrl, 'link')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#CBD5E1] text-[#17212E] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              {copiedMode === 'link' ? (
                <>
                  <Check className="w-4 h-4 text-[#059669]" />
                  <span>Lien copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copier le lien</span>
                </>
              )}
            </button>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                <span>Envoyer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void copyText(readyMessage, 'message')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110 whitespace-nowrap"
              style={{ backgroundColor: previewPalette.ctaBg }}
            >
              {copiedMode === 'message' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Message copié !</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copier le message + lien</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
