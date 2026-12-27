import React, { useEffect, useState } from 'react';
import { Check, Laptop, RefreshCw, Speaker, Volume2, X } from 'lucide-react';
import { audioEngine, AudioOutputMode } from '../audio/AudioEngine';

interface AudioOutputModalProps {
  open: boolean;
  onClose: () => void;
}

interface OutputDeviceOption {
  deviceId: string;
  label: string;
}

export const AudioOutputModal: React.FC<AudioOutputModalProps> = ({ open, onClose }) => {
  const [mode, setMode] = useState<AudioOutputMode>(() => audioEngine.getOutputMode());
  const [masterVolume, setMasterVolume] = useState<number>(() => audioEngine.getMasterVolume());
  const [devices, setDevices] = useState<OutputDeviceOption[]>([]);
  const [selectedSink, setSelectedSink] = useState<string>(() => audioEngine.getAudioSinkId());
  const [feedback, setFeedback] = useState<string>('');

  const loadDevices = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outputs = list
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || (d.deviceId === 'default' ? 'Haut-parleurs par défaut' : `Sortie audio ${idx + 1}`),
        }));
      setDevices(outputs);
    } catch {
      setDevices([]);
    }
  };

  useEffect(() => {
    if (!open) return;
    setMode(audioEngine.getOutputMode());
    setMasterVolume(audioEngine.getMasterVolume());
    setSelectedSink(audioEngine.getAudioSinkId());
    setFeedback('');
    void loadDevices();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const handleMasterVolumeChange = (val: number) => {
    setMasterVolume(val);
    audioEngine.setMasterVolume(val);
  };

  const handleSelectMode = async (nextMode: AudioOutputMode) => {
    await audioEngine.setOutputMode(nextMode);
    setMode(nextMode);
    await audioEngine.playSynthTestChord();
    setFeedback(
      nextMode === 'media'
        ? 'Mode Compatible PC (comme YouTube) activé ! Accord test envoyé.'
        : 'Mode Direct haute qualité activé ! Accord test envoyé.'
    );
  };

  const handleChangeSink = async (deviceId: string) => {
    setSelectedSink(deviceId);
    const ok = await audioEngine.setAudioSinkId(deviceId);
    await audioEngine.playSynthTestChord();
    setFeedback(
      ok
        ? 'Sortie haut-parleur mise à jour — accord test envoyé.'
        : 'Sortie sélectionnée — essayez le bouton Tester le Piano.'
    );
  };

  const handleTestSynth = async () => {
    await audioEngine.playSynthTestChord();
    setFeedback('Accord Piano KlaSynth envoyé !');
  };

  const handleTestYoutubeMode = async () => {
    const ok = await audioEngine.playDirectHtmlBeep();
    setFeedback(
      ok
        ? 'Son test « mode YouTube » envoyé ! Si vous l’entendez, activez le Mode Compatible PC ci-dessous.'
        : 'Lecture bloquée par le navigateur — cliquez à nouveau.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/55 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] p-4 sm:p-5 shadow-2xl text-[#17212E] space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#C6D2DE]">
          <div className="flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-[#0284C7]" />
            <div>
              <h2 className="text-base font-bold leading-tight">Volume Studio &amp; Sortie Son PC</h2>
              <p className="text-[11px] text-[#475569]">
                Son clair anti-grésillement, amplification et choix du casque
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Amplification Studio (Volume général sans grésillement) */}
        <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="master-volume-range" className="text-xs font-bold text-[#17212E]">
              1. Volume général Studio (anti-saturation)
            </label>
            <span className="font-mono-tabular text-xs font-extrabold text-[#0284C7]">
              {masterVolume}%
            </span>
          </div>
          <input
            id="master-volume-range"
            type="range"
            min={50}
            max={200}
            step={5}
            value={masterVolume}
            onChange={(e) => handleMasterVolumeChange(Number(e.target.value))}
            className="w-full accent-[#0284C7] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] text-[#475569]">
            <span>Doux (50%)</span>
            <button
              type="button"
              onClick={() => handleMasterVolumeChange(140)}
              className="text-[#0284C7] font-bold hover:underline cursor-pointer"
            >
              Recommandé (140%)
            </button>
            <span>Fort (200%)</span>
          </div>
        </div>

        {/* Choix du mode de sortie audio */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#334155]">2. Mode de sortie audio</div>

          <button
            type="button"
            onClick={() => void handleSelectMode('direct')}
            className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
              mode === 'direct'
                ? 'bg-[#E0F2FE] border-[#0284C7] ring-1 ring-[#0284C7]'
                : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] border-[#BDCAD7]'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#17212E]">
                <Speaker className="w-3.5 h-3.5 text-[#059669]" />
                <span>Mode Direct Haute Qualité (recommandé)</span>
              </div>
              <p className="text-[11px] text-[#475569] leading-snug">
                Son le plus pur et sans grésillement sur PC, casque et téléphone.
              </p>
            </div>
            {mode === 'direct' && <Check className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => void handleSelectMode('media')}
            className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
              mode === 'media'
                ? 'bg-[#E0F2FE] border-[#0284C7] ring-1 ring-[#0284C7]'
                : 'bg-[#EFF3F7] hover:bg-[#DFE7EF] border-[#BDCAD7]'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0C4A6E]">
                <Laptop className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Mode Compatible PC (canal YouTube)</span>
              </div>
              <p className="text-[11px] text-[#334155] leading-snug">
                À activer uniquement si votre PC n&apos;émet aucun son en Mode Direct.
              </p>
            </div>
            {mode === 'media' && <Check className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />}
          </button>
        </div>

        {/* Sélecteur de haut-parleur (Chrome / Edge PC) */}
        {devices.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="audio-sink-select" className="text-xs font-bold text-[#334155]">
                3. Choisir vos haut-parleurs / casque
              </label>
              <button
                type="button"
                onClick={() => void loadDevices()}
                className="text-[10px] font-semibold text-[#0284C7] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                <span>Actualiser</span>
              </button>
            </div>
            <select
              id="audio-sink-select"
              value={selectedSink}
              onChange={(e) => void handleChangeSink(e.target.value)}
              className="w-full h-9 rounded-lg bg-[#EFF3F7] border border-[#BDCAD7] px-2.5 text-xs font-semibold text-[#17212E] cursor-pointer"
            >
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-[#475569] leading-snug">
              Astuce casque Bluetooth Windows : choisissez toujours <strong>Stereo / Casque</strong> (jamais <em>Mains libres / Hands-Free</em> qui fait grésiller).
            </p>
          </div>
        )}

        {/* Boutons de test immédiat */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleTestSynth()}
            className="h-9 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Tester le Piano
          </button>
          <button
            type="button"
            onClick={() => void handleTestYoutubeMode()}
            className="h-9 px-3 rounded-lg bg-[#17212E] hover:bg-[#273447] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Tester bip YouTube
          </button>
        </div>

        {feedback && (
          <div className="rounded-lg bg-[#EFF3F7] border border-[#BDCAD7] px-3 py-2 text-[11px] font-semibold text-[#17212E]">
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
};
