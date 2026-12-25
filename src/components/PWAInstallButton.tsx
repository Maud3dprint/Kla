import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Installer KlaSynth sur votre téléphone"
        className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden lg:inline">Installer</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title="Installer l'application sur téléphone"
        className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[#17212E] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#0284C7]" />
        <span className="hidden lg:inline">Installer</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/55 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] p-5 shadow-2xl text-[#17212E]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#C6D2DE]">
              <h3 className="text-base font-bold">Installer KlaSynth sur votre téléphone</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-md text-[#4A5A6B] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-sm text-[#334155] leading-relaxed">
              {isIOS ? (
                <>
                  <p>
                    1. Appuyez sur le bouton <strong className="text-[#17212E]">Partager</strong> dans la barre Safari.
                  </p>
                  <p>
                    2. Faites défiler et choisissez{' '}
                    <strong className="text-[#17212E]">Sur l&apos;écran d&apos;accueil</strong>.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    1. Sur Android (Chrome), ouvrez le menu <strong className="text-[#17212E]">⋮</strong> en haut à droite.
                  </p>
                  <p>
                    2. Appuyez sur <strong className="text-[#17212E]">Installer l&apos;application</strong> ou{' '}
                    <strong className="text-[#17212E]">Ajouter à l&apos;écran d&apos;accueil</strong>.
                  </p>
                </>
              )}
              <p className="text-xs text-[#4A5A6B] pt-1">
                Une fois ouverte une première fois, l&apos;appli met en cache les sons d&apos;instruments pour fonctionner
                en plein écran paysage et même hors ligne.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full h-10 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
