import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GraduationCap,
  Keyboard,
  Sparkles,
  X,
} from 'lucide-react';
import { KeyboardLayout } from '../types/music';
import { getKeyLabel } from '../utils/keyboardMap';

export const TOUR_STORAGE_KEY = 'klasynth_tour_done_v1';

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  layout: KeyboardLayout;
  onToggleLayout: () => void;
}

interface TourStep {
  id: string;
  targetId: string | null;
  title: string;
  body: string;
  keys: Array<{ keycap: string; label: string }>;
  tip?: string;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  onClose,
  layout,
  onToggleLayout,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const isQwerty = layout === 'qwerty';
  const chordKeys = isQwerty ? 'Q W E R T Y' : 'A Z E R T Y';
  const melodyKeys = isQwerty ? 'A S D F G H J K' : 'Q S D F G H J K';
  const kSlash = getKeyLabel('Slash', layout);
  const kMinus = getKeyLabel('Minus', layout);
  const kBracketL = getKeyLabel('BracketLeft', layout);
  const kBracketR = getKeyLabel('BracketRight', layout);

  const steps = useMemo<TourStep[]>(
    () => [
      {
        id: 'welcome',
        targetId: null,
        title: 'Bienvenue dans KlaSynth !',
        body: 'En 1 minute, découvrez à quoi sert chaque bouton principal et quelle touche utiliser sur votre clavier (comme sur un vrai clavier d’ordinateur).',
        keys: [
          { keycap: 'Espace', label: 'Lecture / Pause' },
          { keycap: 'Entrée', label: 'Enregistrer' },
          { keycap: 'Shift', label: 'Annuler (appui rapide)' },
          { keycap: 'Échap', label: 'Fermer lecture / menu' },
        ],
        tip: 'Choisissez d’abord votre clavier (AZERTY ou QWERTY) ci-dessous.',
      },
      {
        id: 'instruments',
        targetId: 'instruments-deck',
        title: '1. Choisir vos instruments',
        body: 'Les 6 cartes colorées permettent de passer d’un instrument à l’autre en direct. Le bouton « 30 sons » ouvre toute la bibliothèque (Piano, Violon, Ukulélé, Batterie, Techno Boum-Boum…).',
        keys: [
          { keycap: '1 à 6', label: 'Choisir un instrument' },
          { keycap: '7', label: 'Bibliothèque 30 sons' },
          { keycap: 'N', label: 'Couper / remettre le son' },
        ],
      },
      {
        id: 'instrument-fx',
        targetId: 'instrument-fx-bar',
        title: '2. Volume & Effets par instrument',
        body: 'Dès que vous cliquez sur un instrument, ajustez facilement son volume ici et ajoutez Écho, Chœur, Rock ou Doux en 1 clic — indépendamment des autres pistes.',
        keys: [
          { keycap: 'Shift + ↑ / ↓', label: 'Monter / baisser le volume' },
          { keycap: kSlash, label: 'Réglages fins FX' },
        ],
      },
      {
        id: 'keyboard',
        targetId: 'keyboard-deck',
        title: '3. Jouer sans fausse note',
        body: 'Ligne du haut : 6 accords complets en 1 touche (+ Arpégiateur). Ligne du bas : 8 notes de mélodie (appui bref = note courte, appui long = note tenue), Batterie, Techno ou Bruitages.',
        keys: [
          { keycap: chordKeys, label: 'Accords / Combos' },
          { keycap: melodyKeys, label: 'Mélodie / Pads' },
          { keycap: 'V', label: 'Arpégiateur auto' },
        ],
      },
      {
        id: 'transport',
        targetId: 'transport-play-rec',
        title: '4. Lecture & Enregistrement',
        body: 'Lancez votre boucle avec Lecture, puis activez Rec (rouge) : chaque note que vous jouez s’enregistre automatiquement par-dessus votre musique !',
        keys: [
          { keycap: 'Espace', label: 'Lecture / Pause' },
          { keycap: 'Entrée', label: 'Enregistrer (Rec)' },
          { keycap: 'C', label: 'Métronome (clic)' },
        ],
      },
      {
        id: 'sequencer',
        targetId: 'sequencer-deck',
        title: '5. Boucle 16 temps, Pas à pas & Annuler',
        body: 'Vos notes remplissent ces 16 cases (avec Sections A, B, C, D pour des morceaux longs). Vous avez raté une note ? Un appui rapide sur Shift annule immédiatement la dernière action !',
        keys: [
          { keycap: 'Shift', label: 'Annuler dernière action' },
          { keycap: 'Shift + Entrée', label: 'Mode Pas à pas (calme)' },
          { keycap: '← → + L', label: 'Modifier une case' },
          { keycap: '⌫ / Suppr', label: 'Effacer piste / section' },
        ],
      },
      {
        id: 'lcd',
        targetId: 'btn-lcd',
        title: '6. Écran rétro Pocket Operator (LCD)',
        body: 'Pendant la lecture, votre musique s’anime sur un écran rétro et raconte sa propre histoire qui grandit avec vos notes !',
        keys: [
          { keycap: 'Échap', label: 'Fermer la fenêtre de lecture' },
          { keycap: 'Espace', label: 'Arrêter la musique' },
          { keycap: '← / →', label: 'Changer de héros' },
        ],
      },
      {
        id: 'midi-presets',
        targetId: 'top-left-tools',
        title: '7. Mode MIDI, Gammes & Rythmes tout prêts',
        body: 'Basculez en vue MIDI pour déplacer ou corriger chaque note visuellement, changez l’ambiance avec les Gammes, ou chargez un rythme tout prêt pour jouer tout de suite.',
        keys: [
          { keycap: 'Tab', label: 'Jouer ↔ Vue MIDI' },
          { keycap: `${kBracketL} / ${kBracketR}`, label: 'Changer de gamme' },
          { keycap: '8', label: 'Rythmes tout prêts' },
        ],
      },
      {
        id: 'studio-tools',
        targetId: 'top-studio-tools',
        title: '8. Morceaux WAV, Mixeur & Bruitages Micro',
        body: 'Sauvegardez vos créations et exportez-les en audio WAV, équilibrez tous les volumes dans le Mixeur, ou enregistrez vos propres bruitages (micro ou extrait vidéo).',
        keys: [
          { keycap: '9', label: 'Morceaux & Export WAV' },
          { keycap: '0', label: 'Mixeur général' },
          { keycap: kMinus, label: 'Studio Micro & Vidéo' },
        ],
      },
      {
        id: 'sync',
        targetId: 'btn-sync',
        title: '9. Synchro Téléphone ↔ PC — Vous êtes prêt !',
        body: 'Connectez votre téléphone et votre ordinateur avec un simple E-mail + Mot de passe pour retrouver vos morceaux partout. Vous pouvez relancer cette visite à tout moment depuis le bouton Aide (=).',
        keys: [
          { keycap: 'Shift + S', label: 'Ouvrir Sync PC ↔ Tél' },
          { keycap: '=', label: 'Aide & Relancer le tutoriel' },
        ],
      },
    ],
    [chordKeys, kBracketL, kBracketR, kMinus, kSlash, melodyKeys]
  );

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  const currentStep = steps[stepIndex] ?? steps[0];

  // Mesure dynamique du bouton ou panneau ciblé pour placer le halo lumineux
  useEffect(() => {
    if (!open) return;

    const measure = () => {
      if (!currentStep.targetId) {
        setRect(null);
        return;
      }
      const el = document.querySelector(`[data-tour-id="${currentStep.targetId}"]`);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect(null);
        return;
      }
      const pad = 5;
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      });
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [currentStep.targetId, open, stepIndex]);

  // Navigation 100 % clavier dans le tutoriel (Entrée / → suivant, ← précédent, Échap fermer)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (stepIndex >= steps.length - 1) {
          onClose();
        } else {
          setStepIndex((prev) => prev + 1);
        }
        return;
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open, stepIndex, steps.length]);

  if (!open) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  // Position intelligente de la bulle explicative (jamais coupée sur téléphone paysage ou PC)
  let cardPositionClass = 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2';
  let cardStyle: React.CSSProperties | undefined;

  if (rect && typeof window !== 'undefined') {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const spaceBelow = vh - (rect.top + rect.height);
    const spaceAbove = rect.top;
    const cardMaxWidth = Math.min(440, vw - 24);
    const idealLeft = Math.max(
      12,
      Math.min(vw - cardMaxWidth - 12, rect.left + rect.width / 2 - cardMaxWidth / 2)
    );

    if (spaceBelow >= 210) {
      cardPositionClass = '';
      cardStyle = {
        top: Math.min(vh - 205, rect.top + rect.height + 12),
        left: idealLeft,
        width: cardMaxWidth,
      };
    } else if (spaceAbove >= 210) {
      cardPositionClass = '';
      cardStyle = {
        bottom: Math.min(vh - 16, vh - rect.top + 12),
        left: idealLeft,
        width: cardMaxWidth,
      };
    } else {
      // Sur petit écran paysage si la zone ciblée est haute (ex: clavier), centrer proprement
      cardPositionClass = 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2';
      cardStyle = { width: cardMaxWidth };
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Guide interactif de démarrage KlaSynth"
    >
      {/* Voile d'arrière-plan ou halo projecteur autour du bouton ciblé */}
      {rect ? (
        <div
          className="fixed rounded-xl pointer-events-none transition-all duration-200 border-2 border-[#38BDF8]"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow:
              '0 0 0 9999px rgba(15, 23, 42, 0.64), 0 0 0 4px rgba(56, 189, 248, 0.35)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[#0F172A]/65 backdrop-blur-[2px]" />
      )}

      {/* Carte d'apprentissage interactive */}
      <div
        className={`fixed z-[75] w-[calc(100vw-24px)] max-w-[440px] max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#E6ECF2] border-2 border-[#0284C7] shadow-2xl text-[#17212E] p-3.5 sm:p-4 space-y-2.5 transition-all duration-200 ${cardPositionClass}`}
        style={cardStyle}
      >
        {/* Barre de progression + fermer */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              {isFirst ? <Sparkles className="w-3.5 h-3.5" /> : <GraduationCap className="w-3.5 h-3.5" />}
            </span>
            <span className="font-mono-tabular text-[11px] font-bold text-[#0369A1]">
              Étape {stepIndex + 1} / {steps.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLayout}
              title="Adapter les touches affichées (AZERTY ou QWERTY)"
              className="flex items-center gap-1 h-6 px-2 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[10px] font-mono-tabular font-bold text-[#17212E] cursor-pointer"
            >
              <Keyboard className="w-3 h-3 text-[#0284C7]" />
              <span>{layout.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Passer le tutoriel (Échap)"
              className="flex items-center gap-1 h-6 px-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] text-[10px] font-semibold cursor-pointer"
            >
              <span>Passer</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Barre visuelle de progression */}
        <div className="w-full h-1.5 rounded-full bg-[#CBD5E1] overflow-hidden">
          <div
            className="h-full bg-[#0284C7] transition-all duration-200"
            style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
          />
        </div>

        {/* Titre + Explication claire */}
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-bold text-[#17212E] leading-snug">
            {currentStep.title}
          </h3>
          <p className="text-xs text-[#334155] leading-relaxed">{currentStep.body}</p>
        </div>

        {/* Raccourcis clavier associés */}
        <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-2 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#475569]">
            Touches clavier ({layout.toUpperCase()})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {currentStep.keys.map((item) => (
              <div
                key={`${currentStep.id}-${item.keycap}`}
                className="flex items-center justify-between gap-2 bg-[#E6ECF2] border border-[#C6D2DE] rounded-lg px-2 py-1"
              >
                <span className="text-[11px] font-medium text-[#334155] truncate">
                  {item.label}
                </span>
                <kbd className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#17212E] text-white whitespace-nowrap shrink-0">
                  {item.keycap}
                </kbd>
              </div>
            ))}
          </div>
          {currentStep.tip && (
            <div className="text-[10px] font-semibold text-[#0369A1] pt-0.5">{currentStep.tip}</div>
          )}
        </div>

        {/* Boutons Précédent / Suivant */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#EFF3F7] hover:bg-[#DFE7EF] disabled:opacity-40 border border-[#BDCAD7] text-xs font-semibold text-[#17212E] cursor-pointer disabled:cursor-default"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Précédent</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onClose();
              } else {
                setStepIndex((prev) => prev + 1);
              }
            }}
            className="flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            {isLast ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>C&apos;est parti !</span>
              </>
            ) : (
              <>
                <span>{isFirst ? 'Commencer' : 'Suivant'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
              ↵
            </kbd>
          </button>
        </div>
      </div>
    </div>
  );
};
