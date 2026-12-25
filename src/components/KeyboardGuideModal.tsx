import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { KeyboardLayout } from '../types/music';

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
  if (!open) return null;

  const isQwerty = layout === 'qwerty';
  const chordKeys = isQwerty ? ['Q', 'W', 'E', 'R', 'T', 'Y'] : ['A', 'Z', 'E', 'R', 'T', 'Y'];
  const melodyKeys = isQwerty
    ? ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K']
    : ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K'];
  const octaveKeys = isQwerty ? ['Z', 'X'] : ['W', 'X'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] p-5 shadow-2xl text-[#17212E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-[#0284C7]" />
            <h2 className="text-base font-bold text-[#17212E]">Comment jouer facilement</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLayout}
              className="h-8 px-2.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-mono-tabular font-bold text-[#17212E] cursor-pointer"
            >
              Clavier : {layout.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode d'emploi ultra simple en 3 étapes */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2.5">
            <div className="text-xs font-bold text-[#0284C7]">Étape 1 · Instrument</div>
            <p className="mt-1 text-[11px] text-[#334155] leading-relaxed">
              Appuyez sur <strong className="text-[#17212E]">1 à 6</strong> pour choisir votre instrument rapide, ou ouvrez la bibliothèque de 28 sons.
            </p>
          </div>
          <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2.5">
            <div className="text-xs font-bold text-[#059669]">Étape 2 · Jouer juste</div>
            <p className="mt-1 text-[11px] text-[#334155] leading-relaxed">
              Ligne du haut = <strong className="text-[#17212E]">Accords complets</strong>. Ligne du bas ={' '}
              <strong className="text-[#17212E]">Mélodie</strong>. Impossible de faire une fausse note !
            </p>
          </div>
          <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2.5">
            <div className="text-xs font-bold text-[#DC2626]">Étape 3 · Faire une boucle</div>
            <p className="mt-1 text-[11px] text-[#334155] leading-relaxed">
              Appuyez sur <strong className="text-[#17212E]">Espace</strong> (Lecture) puis{' '}
              <strong className="text-[#17212E]">Entrée</strong> (Enregistrer) pour superposer vos instruments.
            </p>
          </div>
        </div>

        {/* Raccourcis du clavier Bluetooth */}
        <div className="mt-4 space-y-2">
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
            <span className="text-xs font-bold text-[#059669] whitespace-nowrap">
              Mélodie / Batterie
            </span>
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">Espace</div>
              <div className="text-[11px] text-[#475569]">Lecture / Pause</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#DC2626]">Entrée</div>
              <div className="text-[11px] text-[#475569]">Enregistrer la boucle</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">U · I (maintenir)</div>
              <div className="text-[11px] text-[#475569]">Effet haché · Montée</div>
            </div>
            <div className="bg-[#EFF3F7] border border-[#C2CFD9] rounded-lg p-2">
              <div className="font-mono-tabular text-xs font-bold text-[#17212E]">
                {octaveKeys[0]} · {octaveKeys[1]} / Retour
              </div>
              <div className="text-[11px] text-[#475569]">Grave-Aigu / Effacer piste</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
