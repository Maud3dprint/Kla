import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Cloud,
  Disc3,
  FolderOpen,
  Grid2x2,
  HelpCircle,
  Keyboard,
  Loader2,
  Mic,
  PanelRight,
  Pause,
  Piano,
  Play,
  Sliders,
  Tv,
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
import { getKeyLabel } from '../utils/keyboardMap';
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
  presetMenuOpen: boolean;
  onSetPresetMenuOpen: (open: boolean) => void;
  onLoadPreset: (preset: PresetGroove) => void;
  onOpenSongsExport: () => void;
  onOpenMixer: () => void;
  onOpenSampleStudio: () => void;
  onOpenGuide: () => void;
  onOpenPocketLcd: () => void;
  onOpenCloudSync: () => void;
  onOpenAudioOutput: () => void;
  isCloudConnected: boolean;
  isCloudSyncing: boolean;
  hasPendingRemoteSync: boolean;
  desktopSidebarOpen: boolean;
  onToggleDesktopSidebar: () => void;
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
  presetMenuOpen,
  onSetPresetMenuOpen,
  onLoadPreset,
  onOpenSongsExport,
  onOpenMixer,
  onOpenSampleStudio,
  onOpenGuide,
  onOpenPocketLcd,
  onOpenCloudSync,
  onOpenAudioOutput,
  isCloudConnected,
  isCloudSyncing,
  hasPendingRemoteSync,
  desktopSidebarOpen,
  onToggleDesktopSidebar,
  customSampleCount,
}) => {
  const [presetCursor, setPresetCursor] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const contrastText = getContrastText(activeColor);

  const kTab = getKeyLabel('Tab', keyboardLayout);
  const kBracketL = getKeyLabel('BracketLeft', keyboardLayout);
  const kBracketR = getKeyLabel('BracketRight', keyboardLayout);
  const kMinus = getKeyLabel('Minus', keyboardLayout);
  const kBackquote = getKeyLabel('Backquote', keyboardLayout);

  useEffect(() => {
    if (!presetMenuOpen) return;
    setPresetCursor(0);

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onSetPresetMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [presetMenuOpen, onSetPresetMenuOpen]);

  // Navigation 100% clavier dans le menu Rythmes tout prêts
  useEffect(() => {
    if (!presetMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;

      if (code === 'Escape' || code === 'Digit8') {
        e.preventDefault();
        onSetPresetMenuOpen(false);
        return;
      }
      if (code === 'ArrowDown') {
        e.preventDefault();
        setPresetCursor((prev) => (prev + 1) % PRESET_GROOVES.length);
        return;
      }
      if (code === 'ArrowUp') {
        e.preventDefault();
        setPresetCursor((prev) => (prev - 1 + PRESET_GROOVES.length) % PRESET_GROOVES.length);
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        const chosen = PRESET_GROOVES[presetCursor];
        if (chosen) {
          onLoadPreset(chosen);
          onSetPresetMenuOpen(false);
        }
        return;
      }
      if (code.startsWith('Digit')) {
        const num = Number(code.replace('Digit', ''));
        if (num >= 1 && num <= PRESET_GROOVES.length) {
          e.preventDefault();
          onLoadPreset(PRESET_GROOVES[num - 1]);
          onSetPresetMenuOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presetMenuOpen, presetCursor, onLoadPreset, onSetPresetMenuOpen]);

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
    <header className="shrink-0 bg-[#E6ECF2] border border-[#BDCAD7] rounded-xl px-2 sm:px-2.5 [@media(max-height:540px)]:px-1.5 py-1.5 [@media(max-height:540px)]:py-1 flex items-center justify-between gap-1 sm:gap-1.5 shadow-xs">
      {/* Zone Gauche : Mode Jouer/MIDI, Gamme, Rythmes, Morceaux/WAV, Mixeur, Bruitages */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <span className="text-sm font-bold tracking-tight text-[#17212E] whitespace-nowrap shrink-0 hidden xl:inline landscape-hide">
          KlaSynth
        </span>

        {/* Groupe Mode Jouer/MIDI, Gamme, Rythmes (cible tutoriel) */}
        <div data-tour-id="top-left-tools" className="flex items-center gap-1 shrink-0">
        {/* Sélecteur simple : Clavier / Vue MIDI (touche Tab) */}
        <div
          className="flex items-center bg-[#D2DCE6] p-0.5 rounded-lg border border-[#BDCAD7] shrink-0"
          title={`Basculer Jouer ↔ MIDI (touche ${kTab})`}
        >
          <button
            type="button"
            onClick={() => onChangeViewMode('play')}
            title={`Mode Clavier pour jouer en direct (touche ${kTab})`}
            className={`flex items-center gap-1 h-7 [@media(max-height:540px)]:h-6 px-1.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'play'
                ? 'bg-[#17212E] text-white'
                : 'text-[#475569] hover:text-[#17212E]'
            }`}
          >
            <Piano className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3" />
            <span className="hidden md:inline landscape-hide">Jouer</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('midi')}
            title={`Voir et modifier les notes MIDI au clavier (touche ${kTab})`}
            className={`flex items-center gap-1 h-7 [@media(max-height:540px)]:h-6 px-1.5 rounded-md text-[11px] [@media(max-height:540px)]:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'midi'
                ? 'bg-[#17212E] text-white'
                : 'text-[#475569] hover:text-[#17212E]'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3" />
            <span>MIDI</span>
            <kbd
              className={`font-mono-tabular text-[9px] font-bold px-1 rounded hidden lg:inline landscape-hide ${
                viewMode === 'midi' ? 'bg-white/20 text-white' : 'bg-[#EFF3F7] text-[#334155]'
              }`}
            >
              {kTab}
            </kbd>
          </button>
        </div>

        <select
          id="scale-selector"
          value={scale.id}
          onChange={(e) => {
            onChangeScale(e.target.value);
            e.currentTarget.blur();
          }}
          aria-label="Choisir la gamme"
          title={`Changer la gamme : touches ${kBracketL} et ${kBracketR}`}
          className="h-8 [@media(max-height:540px)]:h-6 bg-[#EFF3F7] hover:bg-[#E2EAF2] border border-[#BDCAD7] focus:border-[#17212E] focus:outline-none rounded-md px-1 text-[11px] [@media(max-height:540px)]:text-[10px] font-semibold text-[#17212E] cursor-pointer max-w-[92px] sm:max-w-[126px] [@media(max-height:540px)]:max-w-[86px] truncate"
        >
          {SCALES.map((s) => (
            <option key={s.id} value={s.id} className="bg-[#EFF3F7] text-[#17212E]">
              {s.name} ({s.mood})
            </option>
          ))}
        </select>

        {/* Charger un rythme tout prêt (touche 8) */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => onSetPresetMenuOpen(!presetMenuOpen)}
            title="Charger un rythme tout prêt (touche 8, puis ↑↓ et Entrée)"
            className={`flex items-center gap-0.5 sm:gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              presetMenuOpen
                ? 'bg-[#17212E] border-[#17212E] text-white'
                : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] border-[#BDCAD7] text-[#17212E]'
            }`}
          >
            <Disc3
              className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3"
              style={{
                color: presetMenuOpen
                  ? '#FFFFFF'
                  : contrastText === '#17212E'
                    ? '#B45309'
                    : activeColor,
              }}
            />
            <span className="hidden xl:inline landscape-hide">Rythmes</span>
            <kbd
              className={`font-mono-tabular text-[9px] font-bold px-1 rounded ${
                presetMenuOpen ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#334155]'
              }`}
            >
              8
            </kbd>
          </button>

          {presetMenuOpen && (
            <div className="absolute left-0 top-9 z-50 w-72 rounded-xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-xl p-1.5">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] border-b border-[#C2CFD9] flex items-center justify-between gap-2">
                <span>Rythmes prêts à jouer</span>
                <span className="font-mono-tabular text-[10px] text-[#334155]">↑↓ · Entrée · Échap</span>
              </div>
              <div className="mt-1 space-y-0.5">
                {PRESET_GROOVES.map((preset, idx) => {
                  const isFocused = idx === presetCursor;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onMouseEnter={() => setPresetCursor(idx)}
                      onClick={() => {
                        onLoadPreset(preset);
                        onSetPresetMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isFocused
                          ? 'bg-[#17212E] text-white'
                          : 'hover:bg-[#DCE4ED] text-[#17212E]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <kbd
                          className={`font-mono-tabular text-[10px] font-bold w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                            isFocused ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#334155]'
                          }`}
                        >
                          {idx + 1}
                        </kbd>
                        <span className="text-xs font-semibold truncate">{preset.name}</span>
                      </span>
                      <span
                        className={`text-[11px] font-mono-tabular font-medium shrink-0 ${
                          isFocused ? 'text-white/80' : 'text-[#475569]'
                        }`}
                      >
                        {preset.bpm} BPM
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        </div>

        {/* Groupe Studio : WAV, Mixeur, Bruitages (cible tutoriel) */}
        <div data-tour-id="top-studio-tools" className="flex items-center gap-1 shrink-0">
        {/* Mes morceaux & Export WAV (touche 9) */}
        <button
          type="button"
          onClick={onOpenSongsExport}
          title="Sauvegarder des morceaux ou exporter en audio WAV (touche 9)"
          className="flex items-center gap-0.5 sm:gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#059669]" />
          <span className="hidden lg:inline landscape-hide">WAV</span>
          <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
            9
          </kbd>
        </button>

        {/* Mixeur volumes (touche 0) */}
        <button
          type="button"
          onClick={onOpenMixer}
          title="Régler le volume de chaque instrument au clavier (touche 0)"
          className="flex items-center gap-0.5 sm:gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#0284C7]" />
          <span className="hidden xl:inline landscape-hide">Mixeur</span>
          <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
            0
          </kbd>
        </button>

        {/* Studio Micro & Bruitages (touche -) */}
        <button
          type="button"
          onClick={onOpenSampleStudio}
          title={`Enregistrer un bruitage au micro ou importer un extrait (touche ${kMinus})`}
          className="flex items-center gap-0.5 sm:gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#FCE7F3] border border-[#EC4899]/60 text-xs font-semibold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Mic className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#EC4899]" />
          <span className="hidden xl:inline landscape-hide">Bruitages</span>
          {customSampleCount > 0 && (
            <span className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#EC4899] text-white">
              {customSampleCount}
            </span>
          )}
          <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#FCE7F3] text-[#9D174D]">
            {kMinus}
          </kbd>
        </button>
        </div>
      </div>

      {/* Zone Centrale : Écran d'affichage en direct (cliquable pour régler la sortie Son PC) */}
      <button
        type="button"
        onClick={onOpenAudioOutput}
        title="Sortie Son & Dépannage PC (Mode Compatible YouTube / choix des haut-parleurs)"
        className="flex-1 min-w-[52px] max-w-[230px] h-8 [@media(max-height:540px)]:h-6 bg-[#D2DCE6] hover:bg-[#C6D4E2] border rounded-lg px-1.5 flex items-center justify-between gap-1 overflow-hidden transition-colors duration-200 cursor-pointer text-left"
        style={{ borderColor: activeColor }}
      >
        <div className="flex items-center gap-1 min-w-0 truncate">
          <span
            className="font-mono-tabular text-xs [@media(max-height:540px)]:text-[10px] font-bold leading-none px-1.5 py-0.5 rounded shrink-0"
            style={{ backgroundColor: activeColor, color: contrastText }}
          >
            {activeDisplay.primary}
          </span>
          <span className="text-[11px] font-medium text-[#17212E] truncate hidden md:inline landscape-hide">
            {activeDisplay.secondary}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <canvas
            ref={canvasRef}
            width={64}
            height={24}
            className="w-[46px] sm:w-[56px] h-[20px] shrink-0 hidden lg:block landscape-hide"
            aria-label="Visualisation sonore"
          />
          <Volume2 className="w-3 h-3 text-[#475569] hidden sm:block landscape-hide" />
        </div>
      </button>

      {/* Zone Droite : LCD, Lecture (Esp), Rec (↵), Métronome (C), Clavier, Installer, Aide (=) */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          data-tour-id="btn-lcd"
          onClick={onOpenPocketLcd}
          title="Écran rétro Pocket Operator : votre musique raconte une histoire qui grandit avec vos notes (Shift + L)"
          className="flex items-center gap-0.5 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md bg-[#E1ECD4] hover:bg-[#D1E2BD] border border-[#7C9A6E] text-xs font-bold text-[#1B2518] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Tv className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#2B4223]" />
          <span className="text-[10px] font-mono-tabular">LCD</span>
        </button>

        <div data-tour-id="transport-play-rec" className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          title="Lancer ou mettre en pause la boucle (touche Espace)"
          className={`flex items-center gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 sm:px-2 [@media(max-height:540px)]:px-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isPlaying
              ? 'bg-[#059669] text-white hover:bg-[#047857]'
              : 'bg-[#EFF3F7] text-[#17212E] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
          }`}
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 fill-current" />
          )}
          <span className="hidden md:inline landscape-hide">{isPlaying ? 'Pause' : 'Lecture'}</span>
          <kbd
            className={`font-mono-tabular text-[9px] font-bold px-1 rounded ${
              isPlaying ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#334155]'
            }`}
          >
            Esp
          </kbd>
        </button>

        <button
          type="button"
          onClick={onToggleRec}
          title="Enregistrer vos notes dans la boucle (touche Entrée)"
          className={`flex items-center gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 sm:px-2 [@media(max-height:540px)]:px-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isRecording
              ? 'bg-[#DC2626] text-white shadow-[0_0_12px_rgba(220,38,38,0.35)]'
              : 'bg-[#EFF3F7] text-[#17212E] border border-[#BDCAD7] hover:bg-[#DFE7EF]'
          }`}
        >
          <Circle
            className={`w-2.5 h-2.5 ${isRecording ? 'fill-white' : 'fill-[#DC2626] text-[#DC2626]'}`}
          />
          <span className="hidden lg:inline landscape-hide">{isRecording ? 'Enreg.' : 'Rec'}</span>
          <kbd
            className={`font-mono-tabular text-[9px] font-bold px-1 rounded ${
              isRecording ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#334155]'
            }`}
          >
            ↵
          </kbd>
        </button>

        <button
          type="button"
          onClick={onToggleMetronome}
          title={
            metronomeOn
              ? 'Couper le métronome (touche C)'
              : 'Activer le métronome / clic de rythme (touche C)'
          }
          aria-label="Métronome"
          className={`flex items-center justify-center gap-0.5 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md border text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
            metronomeOn
              ? 'bg-[#17212E] border-[#17212E] text-white'
              : 'bg-[#EFF3F7] border-[#BDCAD7] text-[#475569] hover:text-[#17212E] hover:bg-[#DFE7EF]'
          }`}
        >
          {metronomeOn ? (
            <Volume2 className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3" />
          )}
          <kbd
            className={`font-mono-tabular text-[9px] font-bold px-1 rounded ${
              metronomeOn ? 'bg-white/20 text-white' : 'bg-[#D8E0E8] text-[#334155]'
            }`}
          >
            C
          </kbd>
        </button>
        </div>

        <button
          type="button"
          onClick={onToggleKeyboardLayout}
          title={`Basculer QWERTY ↔ AZERTY (touche ${kBackquote})`}
          className="flex items-center gap-0.5 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[10px] font-mono-tabular font-bold text-[#17212E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5 text-[#475569] hidden xl:block landscape-hide" />
          <span className="landscape-hide">{keyboardLayout.toUpperCase()}</span>
          <span className="hidden [@media(max-height:540px)]:inline">
            {keyboardLayout === 'qwerty' ? 'QW' : 'AZ'}
          </span>
        </button>

        <button
          type="button"
          data-tour-id="btn-sync"
          onClick={onOpenCloudSync}
          title={
            isCloudConnected
              ? 'Synchronisation PC ↔ Téléphone active (Shift + S)'
              : 'Connecter votre ordinateur et votre téléphone sans Google (Shift + S)'
          }
          className={`relative flex items-center gap-1 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md border text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            hasPendingRemoteSync
              ? 'bg-[#059669] border-[#047857] text-white'
              : isCloudConnected
                ? 'bg-[#E0F2FE] hover:bg-[#BAE6FD] border-[#0284C7]/60 text-[#0369A1]'
                : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] border-[#BDCAD7] text-[#17212E]'
          }`}
        >
          {isCloudSyncing ? (
            <Loader2 className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 animate-spin" />
          ) : (
            <Cloud className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3" />
          )}
          <span className="hidden lg:inline landscape-hide">Sync</span>
          {isCloudConnected && !hasPendingRemoteSync && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0"
              aria-hidden="true"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          title={
            desktopSidebarOpen
              ? 'Masquer le panneau latéral Studio PC'
              : 'Afficher le panneau latéral Studio PC (Mixeur + Morceaux + Sync)'
          }
          className={`hidden xl:flex [@media(max-height:540px)]:hidden items-center gap-1 h-8 px-2 rounded-md border text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            desktopSidebarOpen
              ? 'bg-[#17212E] border-[#17212E] text-white'
              : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] border-[#BDCAD7] text-[#17212E]'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span>Studio</span>
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onOpenGuide}
          title="Carte complète du clavier et guide téléchargeable (touche =)"
          className="flex items-center justify-center gap-0.5 h-8 [@media(max-height:540px)]:h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[#17212E] transition-colors shrink-0 cursor-pointer"
          aria-label="Aide"
        >
          <HelpCircle
            className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3"
            style={{ color: contrastText === '#17212E' ? '#B45309' : activeColor }}
          />
          <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
            =
          </kbd>
        </button>
      </div>
    </header>
  );
};
