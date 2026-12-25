import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Disc3,
  FolderOpen,
  Grid2x2,
  HelpCircle,
  Keyboard,
  Mic,
  Pause,
  Piano,
  Play,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { getContrastText, PRESET_GROOVES, SCALES } from '../data/musicTheory';
import {
  ActiveDisplayInfo,
  AppViewMode,
  KeyboardLayout,
  PresetGroove,
  ScaleDefinition,
} from '../types/music';
import { PWAInstallButton } from './PWAInstallButton';

interface TopTransportDeckProps {
  scale: ScaleDefinition;
  onChangeScale: (scaleId: string) => void;
  activeColor: string;
  viewMode: AppViewMode;
  onChangeViewMode: (mode: AppViewMode) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  isRecording: boolean;
  onToggleRec: () => void;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
  keyboardLayout: KeyboardLayout;
  onToggleKeyboardLayout: () => void;
  activeDisplay: ActiveDisplayInfo;
  onLoadPreset: (preset: PresetGroove) => void;
  onOpenSongsExport: () => void;
  onOpenMixer: () => void;
  onOpenSampleStudio: () => void;
  onOpenGuide: () => void;
  customSampleCount: number;
}

export const TopTransportDeck: React.FC<TopTransportDeckProps> = ({
  scale,
  onChangeScale,
  activeColor,
  viewMode,
  onChangeViewMode,
  isPlaying,
  onTogglePlay,
  isRecording,
  onToggleRec,
  metronomeOn,
  onToggleMetronome,
  keyboardLayout,
  onToggleKeyboardLayout,
  activeDisplay,
  onLoadPreset,
  onOpenSongsExport,
  onOpenMixer,
  onOpenSampleStudio,
  onOpenGuide,
  customSampleCount,
}) => {
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const contrastText = getContrastText(activeColor);

  useEffect(() => {
    if (!presetMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setPresetMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [presetMenuOpen]);

  useEffect(() => {
    let rafId = 0;
    const waveColor = isRecording
      ? '#DC2626'
      : getContrastText(activeColor) === '#17212E'
        ? '#17212E'
        : activeColor;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(23, 33, 46, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const values = audioEngine.getWaveformValues();
          ctx.strokeStyle = waveColor;
          ctx.lineWidth = 2;
          ctx.beginPath();

          if (values && values.length > 0) {
            const slice = w / (values.length - 1);
            for (let i = 0; i < values.length; i++) {
              const v = values[i];
              const y = h / 2 - Math.max(-1, Math.min(1, v * 2.2)) * (h * 0.42);
              const x = i * slice;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          } else {
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isRecording, activeColor]);

  return (
    <header className="shrink-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl px-2 sm:px-3 py-1.5 [@media(max-height:500px)]:py-1 flex items-center justify-between gap-1 sm:gap-2 shadow-xs">
      {/* Zone Gauche : Mode Jouer/MIDI, Gamme, Rythmes, Morceaux/WAV */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
        <span className="text-sm sm:text-base font-bold tracking-tight text-[#17212E] whitespace-nowrap shrink-0 hidden lg:inline">
          KlaSynth
        </span>

        {/* Sélecteur simple : Clavier / Vue MIDI */}
        <div className="flex items-center bg-[#D2DCE6] p-0.5 rounded-lg border border-[#BDCAD7] shrink-0">
          <button
            type="button"
            onClick={() => onChangeViewMode('play')}
            title="Mode Clavier pour jouer en direct"
            className={`flex items-center gap-1 h-7 [@media(max-height:500px)]:h-6 px-1.5 sm:px-2 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'play'
                ? 'bg-[#17212E] text-white'
                : 'text-[#475569] hover:text-[#17212E]'
            }`}
          >
            <Piano className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Jouer</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('midi')}
            title="Voir et modifier les notes MIDI facilement"
            className={`flex items-center gap-1 h-7 [@media(max-height:500px)]:h-6 px-1.5 sm:px-2 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'midi'
                ? 'bg-[#17212E] text-white'
                : 'text-[#475569] hover:text-[#17212E]'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            <span>MIDI</span>
          </button>
        </div>

        <select
          id="scale-selector"
          value={scale.id}
          onChange={(e) => onChangeScale(e.target.value)}
          aria-label="Choisir la gamme"
          title="Changer la gamme (réaccorde automatiquement toutes les touches)"
          className="h-8 [@media(max-height:500px)]:h-7 bg-[#EFF3F7] hover:bg-[#E2EAF2] border border-[#BDCAD7] focus:border-[#17212E] focus:outline-none rounded-md px-1.5 text-[11px] sm:text-xs font-semibold text-[#17212E] cursor-pointer max-w-[96px] sm:max-w-[140px] truncate"
        >
          {SCALES.map((s) => (
            <option key={s.id} value={s.id} className="bg-[#EFF3F7] text-[#17212E]">
              {s.name} ({s.mood})
            </option>
          ))}
        </select>

        {/* Charger un rythme tout prêt */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setPresetMenuOpen((o) => !o)}
            title="Charger un rythme tout prêt"
            className="flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-1.5 sm:px-2 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Disc3
              className="w-3.5 h-3.5"
              style={{ color: contrastText === '#17212E' ? '#B45309' : activeColor }}
            />
            <span className="hidden xl:inline">Rythmes</span>
          </button>

          {presetMenuOpen && (
            <div className="absolute left-0 top-10 z-50 w-64 rounded-xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-xl p-1.5">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] border-b border-[#C2CFD9]">
                Choisir un rythme prêt à jouer
              </div>
              <div className="mt-1 space-y-0.5">
                {PRESET_GROOVES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onLoadPreset(preset);
                      setPresetMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#DCE4ED] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[#17212E] truncate">
                      {preset.name}
                    </span>
                    <span className="text-[11px] font-mono-tabular font-medium text-[#475569] shrink-0">
                      {preset.bpm} BPM
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Mes morceaux & Export WAV */}
        <button
          type="button"
          onClick={onOpenSongsExport}
          title="Sauvegarder plusieurs morceaux ou exporter en audio WAV"
          className="flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-1.5 sm:px-2 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#059669]" />
          <span className="hidden lg:inline">Morceaux · WAV</span>
          <span className="lg:hidden hidden md:inline">WAV</span>
        </button>

        {/* Mixeur volumes */}
        <button
          type="button"
          onClick={onOpenMixer}
          title="Régler le volume indépendant de chaque instrument"
          className="flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-1.5 sm:px-2 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-[#0284C7]" />
          <span className="hidden xl:inline">Mixeur</span>
        </button>

        {/* Studio Micro & Bruitages */}
        <button
          type="button"
          onClick={onOpenSampleStudio}
          title="Enregistrer un bruitage au micro ou importer un extrait audio"
          className="flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-1.5 sm:px-2 rounded-md bg-[#EFF3F7] hover:bg-[#FCE7F3] border border-[#EC4899]/60 text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Mic className="w-3.5 h-3.5 text-[#EC4899]" />
          <span className="hidden lg:inline">Bruitages</span>
          {customSampleCount > 0 && (
            <span className="font-mono-tabular text-[10px] font-bold px-1 rounded bg-[#EC4899] text-white">
              {customSampleCount}
            </span>
          )}
        </button>
      </div>

      {/* Zone Centrale : Écran d'affichage en direct */}
      <div
        className="flex-1 min-w-[68px] max-w-[260px] h-8 sm:h-9 [@media(max-height:500px)]:h-7 bg-[#D2DCE6] border rounded-lg px-1.5 sm:px-2 flex items-center justify-between gap-1.5 overflow-hidden transition-colors duration-200"
        style={{ borderColor: activeColor }}
      >
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span
            className="font-mono-tabular text-xs sm:text-sm font-bold leading-none px-1.5 py-0.5 rounded-md shrink-0"
            style={{ backgroundColor: activeColor, color: contrastText }}
          >
            {activeDisplay.primary}
          </span>
          <span className="text-[11px] font-medium text-[#17212E] truncate hidden md:inline">
            {activeDisplay.secondary}
          </span>
        </div>

        <canvas
          ref={canvasRef}
          width={64}
          height={24}
          className="w-[46px] sm:w-[64px] h-[22px] shrink-0 hidden md:block"
          aria-label="Visualisation sonore"
        />
      </div>

      {/* Zone Droite : Lecture, Enregistrer, Métronome, Clavier, Installer, Aide */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          title="Lancer ou mettre en pause la boucle (touche Espace)"
          className={`flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isPlaying
              ? 'bg-[#059669] text-white hover:bg-[#047857]'
              : 'bg-[#EFF3F7] text-[#17212E] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
          }`}
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
          <span className="hidden md:inline">{isPlaying ? 'Pause' : 'Lecture'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleRec}
          title="Enregistrer vos notes dans la boucle (touche Entrée)"
          className={`flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isRecording
              ? 'bg-[#DC2626] text-white shadow-[0_0_12px_rgba(220,38,38,0.35)]'
              : 'bg-[#EFF3F7] text-[#17212E] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
          }`}
        >
          <Circle
            className={`w-2.5 h-2.5 ${isRecording ? 'fill-white' : 'fill-[#DC2626] text-[#DC2626]'}`}
          />
          <span className="hidden lg:inline">{isRecording ? 'Enreg. actif' : 'Enregistrer'}</span>
          <span className="lg:hidden hidden sm:inline">Rec</span>
        </button>

        <button
          type="button"
          onClick={onToggleMetronome}
          title={metronomeOn ? 'Couper le métronome' : 'Activer le métronome (clic de rythme)'}
          aria-label="Métronome"
          className={`flex items-center justify-center h-8 w-8 [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:w-7 rounded-md border text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
            metronomeOn
              ? 'bg-[#17212E] border-[#17212E] text-white'
              : 'bg-[#EFF3F7] border-[#BDCAD7] text-[#475569] hover:text-[#17212E] hover:bg-[#DFE7EF]'
          }`}
        >
          {metronomeOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleKeyboardLayout}
          title="Basculer l'affichage des lettres entre QWERTY et AZERTY"
          className="flex items-center gap-1 h-8 [@media(max-height:500px)]:h-7 px-1.5 sm:px-2 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[10px] sm:text-[11px] font-mono-tabular font-bold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5 text-[#475569] hidden xl:block" />
          <span>{keyboardLayout.toUpperCase()}</span>
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onOpenGuide}
          title="Comment utiliser l'appli et carte des touches"
          className="flex items-center justify-center h-8 w-8 [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:w-7 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[#17212E] transition-colors shrink-0 cursor-pointer"
          aria-label="Aide"
        >
          <HelpCircle
            className="w-4 h-4"
            style={{ color: contrastText === '#17212E' ? '#B45309' : activeColor }}
          />
        </button>
      </div>
    </header>
  );
};
