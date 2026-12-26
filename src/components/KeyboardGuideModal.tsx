import React, { useEffect } from 'react';
import { BookOpen, Download, GraduationCap, Keyboard, Music2, X } from 'lucide-react';
import { KeyboardLayout } from '../types/music';
import { downloadKlaSynthGuide } from '../utils/guideDownload';
import { downloadKlaSynthTutorials } from '../utils/tutorialsBookletDownload';
import { getKeyLabel } from '../utils/keyboardMap';

interface KeyboardGuideModalProps {
  open: boolean;
  onClose: () => void;
  onRestartTour: () => void;
  layout: KeyboardLayout;
  onToggleLayout: () => void;
}

export const KeyboardGuideModal: React.FC<KeyboardGuideModalProps> = ({
  open,
  onClose,
  onRestartTour,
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
      if (code === 'KeyT') {
        e.preventDefault();
        onRestartTour();
        return;
      }
      if (code === 'KeyD') {
        e.preventDefault();
        downloadKlaSynthGuide();
        return;
      }
      if (code === 'KeyM' || e.key.toLowerCase() === 'm') {
        e.preventDefault();
        downloadKlaSynthTutorials();
        return;
      }
      if (code === 'KeyK' || code === 'Backquote') {
        e.preventDefault();
        onToggleLayout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onRestartTour, onToggleLayout, open]);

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
  const kChain = getKeyLabel('Backslash', layout);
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

        {/* Tutoriel interactif + Téléchargement du manuel complet */}
        <div className="mt-3 rounded-xl bg-[#E0F2FE] border border-[#0284C7]/60 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#0C4A6E]">
                Tutoriel interactif &amp; Guide complet KlaSynth
              </div>
              <p className="text-[11px] text-[#1E3A5F] leading-snug mt-0.5">
                Relancez la visite guidée pas à pas des boutons principaux ou téléchargez le manuel complet (touches clavier naturelles : <strong>Shift</strong> annuler, <strong>Entrée</strong> enregistrer, <strong>Échap</strong> fermer la lecture).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={onRestartTour}
              title="Relancer le tutoriel interactif de démarrage (touche T)"
              className="flex-1 sm:flex-initial h-9 px-3 rounded-lg bg-[#17212E] hover:bg-[#273447] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Relancer le tutoriel</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                T
              </kbd>
            </button>
            <button
              type="button"
              onClick={downloadKlaSynthGuide}
              title="Télécharger le guide complet (touche D)"
              className="flex-1 sm:flex-initial h-9 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Guide</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                D
              </kbd>
            </button>
          </div>
        </div>

        {/* Cahier de 5 Tutos progressifs + Grand Medley Remix */}
        <div className="mt-2.5 rounded-xl bg-[#FDF2F8] border border-[#EC4899]/50 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Music2 className="w-5 h-5 text-[#DB2777] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#831843]">
                Cahier de 5 Tutos progressifs &amp; Grand Medley Remix
              </div>
              <p className="text-[11px] text-[#9D174D] leading-snug mt-0.5">
                Du niveau 1 facile (<em>Hymne à la Joie</em>) au niveau 5 maître (<strong>Medley Mistral Gagnant × Sweet Dreams × La Bonne du Curé</strong>) avec cases à cocher, grilles de batterie et bascule AZERTY/QWERTY.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={downloadKlaSynthTutorials}
            title="Télécharger le cahier des 5 tutos et du medley (touche M)"
            className="w-full sm:w-auto h-9 px-3.5 rounded-lg bg-[#DB2777] hover:bg-[#BE185D] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Télécharger les 5 Tutos</span>
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
              M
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
                Appui bref = note très brève (dont Stylophone) · Appui long = note tenue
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
              <div className="text-[11px] text-[#475569]">Morceaux &amp; WAV (1× à 8×)</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#0284C7]">0</div>
              <div className="text-[11px] text-[#475569]">Mixeur volumes</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#EC4899]">{kMinus}</div>
              <div className="text-[11px] text-[#475569]">Micro · Vidéo/Audio · Découpe</div>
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

        {/* Section 3 : Transport, Sections A/B/C/D, Boucle & Effets */}
        <div className="mt-3">
          <div className="text-[11px] font-bold text-[#334155] mb-1.5">
            Transport, Mode Sections (A / B / C / D), Boucle 16 temps &amp; Effets
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <div className="bg-[#E1ECD4] border border-[#7C9A6E] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#1B2518]">Espace · Shift+L</div>
              <div className="text-[11px] text-[#2B4223]">Lecture + Écran Pocket LCD</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#DC2626]">Entrée</div>
              <div className="text-[11px] text-[#475569]">Rec direct · Shift+↵ Pas à pas</div>
            </div>
            <div className="bg-[#FEF3C7] border border-[#F59E0B]/70 rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#92400E]">
                Shift+{kLane} · Shift+Esp
              </div>
              <div className="text-[11px] text-[#78350F]">Durée ¼–4t · Silence (Pas à pas)</div>
            </div>
            <div className="bg-[#E0F2FE] border border-[#0284C7]/60 rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#0C4A6E]">
                Shift+←→ · {kChain} · Shift+C
              </div>
              <div className="text-[11px] text-[#1E3A5F]">Sections A–D · A→D · Copier</div>
            </div>
            <div className="bg-[#FEF2F2] border border-[#EF4444]/40 rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">Shift · B · ⌫ · Suppr</div>
              <div className="text-[11px] text-[#475569]">Annuler (Shift) · Piste · Sec</div>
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
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">
                C · V · N · {octaveKeys[0]}/{octaveKeys[1]}
              </div>
              <div className="text-[11px] text-[#475569]">Clic · Arpège · Muet · Oct</div>
            </div>
          </div>
        </div>

        {/* Section 4 : Écran rétro Pocket Operator & Édition MIDI */}
        <div className="mt-3 bg-[#E1ECD4] border border-[#7C9A6E] rounded-xl p-3">
          <div className="text-xs font-bold text-[#1B2518] mb-1">
            Écran rétro Pocket Operator — Histoire musicale (s&apos;ouvre à la lecture · bouton LCD ou Shift+L) :
          </div>
          <div className="text-[11px] text-[#2B4223] leading-relaxed">
            Chaque musique crée <strong>sa propre histoire animée</strong> (toujours la même quand vous la réécoutez !) qui <strong>grandit et change selon ce qui se passe dans le morceau</strong> : calme ou rapide, batterie, Techno, accords, mélodies, bruitages (bulles BD) et chapitres A→B→C→D (rencontre d&apos;un ami, fusée, OVNI &amp; vache, Boss Boombox, pluie de pizzas, feu d&apos;artifice…). Contrôles :{' '}
            <strong>← / →</strong> essayer un autre héros · <strong>R</strong> héros auto du morceau ·{' '}
            <strong>Espace</strong> arrêter · <strong>Échap</strong> revenir au synthé sans couper le son.
          </div>
        </div>

        <div className="mt-2.5 bg-[#E0F2FE] border border-[#0284C7]/60 rounded-xl p-3">
          <div className="text-xs font-bold text-[#0C4A6E] mb-1">
            Version Ordinateur &amp; Synchronisation Téléphone ↔ PC (bouton Sync ou Shift+S) :
          </div>
          <div className="text-[11px] text-[#1E3A5F] leading-relaxed">
            Sur ordinateur (Windows / Mac / Linux), KlaSynth affiche le <strong>Panneau Studio PC</strong> (mixeur direct 6 pistes, morceaux en 1 clic et synchro) et peut s&apos;installer en vraie appli via <strong>Appli PC</strong>. Pour passer du téléphone à l&apos;ordinateur <strong>sans connexion Google</strong>, créez un simple compte <strong>E-mail + Mot de passe</strong> dans <strong>Sync</strong> (ou utilisez le transfert hors ligne par fichier <strong>.klasynth</strong>).
          </div>
        </div>

        <div className="mt-2.5 bg-[#EFF3F7] border border-[#C2CFD9] rounded-xl p-3">
          <div className="text-xs font-bold text-[#17212E] mb-1">
            En Mode MIDI (touche Tab) — Tout modifier au clavier (par section A / B / C / D) :
          </div>
          <div className="text-[11px] text-[#334155] leading-relaxed">
            <strong>← → ↑ ↓</strong> déplacer le curseur ·{' '}
            <strong>{kAddMidi}</strong> ajouter/choisir une note ·{' '}
            <strong>J / L</strong> (ou Shift+←→) plus tôt / plus tard ·{' '}
            <strong>K / I</strong> (ou Shift+↓↑) grave / aigu ·{' '}
            <strong>D</strong> durée (de Très brève à Très longue) · <strong>F</strong> écouter ·{' '}
            <strong>G</strong> copier · <strong>Suppr</strong> supprimer ·{' '}
            <strong>{kChain}</strong> enchaîner A→D · <strong>Shift+C</strong> copier section ·{' '}
            <strong>V</strong> Toutes les pistes ↔ Grille.
          </div>
        </div>
      </div>
    </div>
  );
};
