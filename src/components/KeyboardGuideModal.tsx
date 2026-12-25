import React, { useEffect } from 'react';
import { BookOpen, Download, Keyboard, X } from 'lucide-react';
import { KeyboardLayout } from '../types/music';
import { downloadKlaSynthGuide } from '../utils/guideDownload';
import { getKeyLabel } from '../utils/keyboardMap';

interface KeyboardGuideModalProps {
  open: boolean;
  onClose: () => void;
  layout: KeyboardLayout;
  onToggleLayout: () => void;
}

export const KeyboardGuideModal: React.FC<KeyboardGuideModalProps> = ({
  open,
  onClose,
  layout,
  onToggleLayout,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;
      if (code === 'Escape' || code === 'Equal') {
        e.preventDefault();
        onClose();
        return;
      }
      if (code === 'KeyD') {
        e.preventDefault();
        downloadKlaSynthGuide();
        return;
      }
      if (code === 'KeyK' || code === 'Backquote') {
        e.preventDefault();
        onToggleLayout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onToggleLayout, open]);

  if (!open) return null;

  const isQwerty = layout === 'qwerty';
  const chordKeys = isQwerty ? ['Q', 'W', 'E', 'R', 'T', 'Y'] : ['A', 'Z', 'E', 'R', 'T', 'Y'];
  const melodyKeys = isQwerty
    ? ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K']
    : ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K'];
  const octaveKeys = isQwerty ? ['Z', 'X'] : ['W', 'X'];

  const kBracketL = getKeyLabel('BracketLeft', layout);
  const kBracketR = getKeyLabel('BracketRight', layout);
  const kMinus = getKeyLabel('Minus', layout);
  const kRevL = getKeyLabel('Comma', layout);
  const kRevR = getKeyLabel('Period', layout);
  const kFilL = getKeyLabel('Semicolon', layout);
  const kFilR = getKeyLabel('Quote', layout);
  const kLane = getKeyLabel('KeyM', layout);
  const kSlash = getKeyLabel('Slash', layout);
  const kBackquote = getKeyLabel('Backquote', layout);
  const kAddMidi = getKeyLabel('KeyA', layout);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] p-4 sm:p-5 shadow-2xl text-[#17212E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-[#0284C7]" />
            <div>
              <h2 className="text-base font-bold text-[#17212E]">
                Carte complète 100% Clavier &amp; Guide
              </h2>
              <p className="text-[11px] text-[#475569]">
                Tout piloter au clavier sans toucher l&apos;écran : création, lecture, effets, menus et retouche MIDI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLayout}
              title={`Basculer QWERTY / AZERTY (touche ${kBackquote} ou K)`}
              className="h-8 px-2.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-mono-tabular font-bold text-[#17212E] cursor-pointer"
            >
              Clavier : {layout.toUpperCase()} ({kBackquote})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
              aria-label="Fermer"
              title="Fermer (Échap ou =)"
            >
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                Échap
              </kbd>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Téléchargement du manuel complet */}
        <div className="mt-3 rounded-xl bg-[#E0F2FE] border border-[#0284C7]/60 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#0C4A6E]">
                Guide complet KlaSynth à télécharger
              </div>
              <p className="text-[11px] text-[#1E3A5F] leading-snug mt-0.5">
                Toutes les touches clavier, Volume &amp; Effets par instrument, Techno Boum-Boum, Studio Micro pro et 6 exemples de morceaux pas à pas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={downloadKlaSynthGuide}
            title="Télécharger le guide complet (touche D)"
            className="shrink-0 w-full sm:w-auto h-9 px-3.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Télécharger le guide</span>
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
              D
            </kbd>
          </button>
        </div>

        {/* Section 1 : Jeu musical */}
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-3 bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg px-3 py-2">
            <span className="text-xs font-bold text-[#0284C7] whitespace-nowrap">
              Accords en 1 touche
            </span>
            <div className="flex items-center gap-1">
              {chordKeys.map((k) => (
                <kbd
                  key={k}
                  className="font-mono-tabular text-xs font-bold w-7 h-7 rounded bg-[#E0F2FE] border border-[#0284C7]/60 text-[#0C4A6E] flex items-center justify-center"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg px-3 py-2">
            <div>
              <span className="text-xs font-bold text-[#059669] whitespace-nowrap">
                Mélodie / Batterie / Techno / Bruitages
              </span>
              <span className="block text-[10px] text-[#475569]">
                Appui court = note courte · Appui long = note tenue
              </span>
            </div>
            <div className="flex items-center gap-1">
              {melodyKeys.map((k) => (
                <kbd
                  key={k}
                  className="font-mono-tabular text-xs font-bold w-7 h-7 rounded bg-[#D1FAE5] border border-[#059669]/60 text-[#065F46] flex items-center justify-center"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        </div>

        {/* Section 2 : Rangée du haut (Instruments & tous les menus) */}
        <div className="mt-3">
          <div className="text-[11px] font-bold text-[#334155] mb-1.5">
            Rangée du haut : Instruments &amp; Menus (tout pilotable aux flèches + Entrée + Échap)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">1 à 6</div>
              <div className="text-[11px] text-[#475569]">6 instruments rapides</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#0284C7]">7</div>
              <div className="text-[11px] text-[#475569]">Bibliothèque 30 sons (Techno…)</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#B45309]">8</div>
              <div className="text-[11px] text-[#475569]">Rythmes tout prêts (6 styles)</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#059669]">9</div>
              <div className="text-[11px] text-[#475569]">Morceaux &amp; Export WAV</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#0284C7]">0</div>
              <div className="text-[11px] text-[#475569]">Mixeur volumes</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#EC4899]">{kMinus}</div>
              <div className="text-[11px] text-[#475569]">Studio Micro &amp; 7 effets</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#7C3AED]">{kSlash} · Shift+↓↑</div>
              <div className="text-[11px] text-[#475569]">Effets &amp; Volume instrument</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">
                Tab · {kBracketL} {kBracketR}
              </div>
              <div className="text-[11px] text-[#475569]">Jouer↔MIDI · Gammes</div>
            </div>
          </div>
        </div>

        {/* Section 3 : Transport, Boucle & Effets */}
        <div className="mt-3">
          <div className="text-[11px] font-bold text-[#334155] mb-1.5">
            Transport, Boucle 16 temps &amp; Effets en direct
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#059669]">Espace</div>
              <div className="text-[11px] text-[#475569]">Lecture / Pause</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#DC2626]">Entrée</div>
              <div className="text-[11px] text-[#475569]">Enregistrer (Rec)</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">C · V · N</div>
              <div className="text-[11px] text-[#475569]">Métronome · Arpège · Muet</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">B · ⌫ · Suppr</div>
              <div className="text-[11px] text-[#475569]">Annuler · Piste · Tout</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">← → · L · {kLane}</div>
              <div className="text-[11px] text-[#475569]">Case 1–16 · Cocher · Piste</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">
                ↑↓ · {kRevL}{kRevR} · {kFilL}{kFilR}
              </div>
              <div className="text-[11px] text-[#475569]">BPM · Réverbe · Filtre</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">U · I · O · P</div>
              <div className="text-[11px] text-[#475569]">Haché · Montée · Stylo</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">
                {octaveKeys[0]} · {octaveKeys[1]} · Échap
              </div>
              <div className="text-[11px] text-[#475569]">Octave −/+ · Tout stopper</div>
            </div>
          </div>
        </div>

        {/* Section 4 : Édition MIDI 100% Clavier */}
        <div className="mt-3 bg-[#EFF3F7] border border-[#C2CFD9] rounded-xl p-3">
          <div className="text-xs font-bold text-[#17212E] mb-1">
            En Mode MIDI (touche Tab) — Tout modifier au clavier :
          </div>
          <div className="text-[11px] text-[#334155] leading-relaxed">
            <strong>← → ↑ ↓</strong> déplacer le curseur sur la grille ·{' '}
            <strong>{kAddMidi}</strong> ajouter/choisir une note ·{' '}
            <strong>J / L</strong> (ou Shift+←→) déplacer plus tôt / plus tard ·{' '}
            <strong>K / I</strong> (ou Shift+↓↑) changer la note (grave/aigu) ·{' '}
            <strong>D</strong> durée · <strong>F</strong> écouter ·{' '}
            <strong>G</strong> copier · <strong>Suppr</strong> supprimer ·{' '}
            <strong>V</strong> basculer Toutes les pistes ↔ Grille des notes.
          </div>
        </div>
      </div>
    </div>
  );
};
