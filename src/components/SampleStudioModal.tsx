import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Play, Sparkles, Square, Trash2, Upload, Volume2, X } from 'lucide-react';
import { CUSTOM_SAMPLE_SLOTS } from '../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  KeyboardLayout,
  SampleEffectPreset,
} from '../types/music';

const SAMPLE_EFFECT_OPTIONS: Array<{ id: SampleEffectPreset; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'echo', label: 'Écho' },
  { id: 'robot', label: 'Robot' },
  { id: 'radio', label: 'Radio' },
  { id: 'deep', label: 'Grave' },
  { id: 'chipmunk', label: 'Aigu' },
  { id: 'reverse', label: 'Inversé' },
];

interface SampleStudioModalProps {
  open: boolean;
  onClose: () => void;
  keyboardLayout: KeyboardLayout;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  onSaveSampleBlob: (
    slotId: CustomSampleId,
    blob: Blob,
    name: string,
    source: 'mic' | 'file'
  ) => Promise<void>;
  onRenameSample: (slotId: CustomSampleId, name: string) => void;
  onUpdateSampleSettings: (
    slotId: CustomSampleId,
    patch: { gain?: number; pitch?: number; effect?: SampleEffectPreset },
    preview?: boolean
  ) => void;
  onDeleteSample: (slotId: CustomSampleId) => void;
  onPreviewSample: (slotId: CustomSampleId) => void;
  onActivateSamplerInstrument: () => void;
}

export const SampleStudioModal: React.FC<SampleStudioModalProps> = ({
  open,
  onClose,
  keyboardLayout,
  customSamples,
  onSaveSampleBlob,
  onRenameSample,
  onUpdateSampleSettings,
  onDeleteSample,
  onPreviewSample,
  onActivateSamplerInstrument,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recordingSlot, setRecordingSlot] = useState<CustomSampleId | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<CustomSampleId | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const cleanupRecording = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecording();
      setRecordingSlot(null);
    }
  }, [cleanupRecording]);

  const startRecording = useCallback(
    async (slotId: CustomSampleId, defaultName: string) => {
      setErrorMsg(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('Le microphone n’est pas disponible sur ce navigateur.');
        return;
      }

      try {
        // Capture musicale propre (désactive la compression téléphonique qui dégrade le son sur Android)
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
              channelCount: 1,
              sampleRate: 48000,
            },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        streamRef.current = stream;

        // Live microphone meter
        const meterCtx = new AudioContext();
        audioCtxRef.current = meterCtx;
        const src = meterCtx.createMediaStreamSource(stream);
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const v = Math.abs(data[i] - 128) / 128;
            if (v > peak) peak = v;
          }
          setMicLevel(Math.min(100, Math.round(peak * 180)));
          rafRef.current = requestAnimationFrame(updateMeter);
        };
        rafRef.current = requestAnimationFrame(updateMeter);

        const preferredMime =
          typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
              ? 'audio/mp4'
              : undefined;

        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 192000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 192000 });

        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          const mime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: mime });
          cleanupRecording();
          setRecordingSlot(null);

          if (blob.size < 200) return;
          setBusySlot(slotId);
          try {
            const existingName = customSamples[slotId]?.name || defaultName;
            await onSaveSampleBlob(slotId, blob, existingName, 'mic');
          } catch {
            setErrorMsg('Impossible de décoder cet enregistrement audio. Essayez de nouveau.');
          } finally {
            setBusySlot(null);
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecordingSlot(slotId);
        setElapsedMs(0);

        const startedAt = Date.now();
        timerRef.current = window.setInterval(() => {
          const ms = Date.now() - startedAt;
          setElapsedMs(ms);
          if (ms >= 10000) {
            stopRecording();
          }
        }, 100);
      } catch {
        cleanupRecording();
        setErrorMsg(
          'Accès au microphone refusé. Autorisez le micro dans votre navigateur ou importez un fichier audio.'
        );
      }
    },
    [cleanupRecording, customSamples, onSaveSampleBlob, stopRecording]
  );

  useEffect(() => {
    if (!open && recordingSlot) {
      stopRecording();
    }
    return () => {
      cleanupRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Pilotage 100% clavier du Studio Micro & Bruitages
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;
      const target = e.target as HTMLElement | null;
      const isTyping = target && target.tagName === 'INPUT';

      if (code === 'Escape') {
        e.preventDefault();
        if (isTyping) {
          (target as HTMLInputElement).blur();
          return;
        }
        if (recordingSlot) {
          stopRecording();
        } else {
          onClose();
        }
        return;
      }

      if (isTyping) {
        if (code === 'Enter') {
          e.preventDefault();
          (target as HTMLInputElement).blur();
        }
        return;
      }

      if (code === 'Minus') {
        e.preventDefault();
        if (recordingSlot) stopRecording();
        onClose();
        return;
      }

      // Touches 1 à 8 ou flèches pour choisir l'emplacement 1 à 8
      if (code.startsWith('Digit')) {
        const num = Number(code.replace('Digit', ''));
        if (num >= 1 && num <= CUSTOM_SAMPLE_SLOTS.length) {
          e.preventDefault();
          setSelectedIndex(num - 1);
          return;
        }
      }
      if (code === 'ArrowRight') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % CUSTOM_SAMPLE_SLOTS.length);
        return;
      }
      if (code === 'ArrowLeft') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + CUSTOM_SAMPLE_SLOTS.length) % CUSTOM_SAMPLE_SLOTS.length);
        return;
      }
      if (code === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(CUSTOM_SAMPLE_SLOTS.length - 1, prev + 2));
        return;
      }
      if (code === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 2));
        return;
      }

      const slot = CUSTOM_SAMPLE_SLOTS[selectedIndex];
      if (!slot) return;

      // Entrée ou R : Démarrer / Arrêter le micro
      if (code === 'Enter' || code === 'KeyR') {
        e.preventDefault();
        if (recordingSlot) {
          stopRecording();
        } else if (!busySlot) {
          void startRecording(slot.id, slot.defaultName);
        }
        return;
      }

      // Espace ou P : Écouter le bruitage sélectionné
      if (code === 'Space' || code === 'KeyP') {
        e.preventDefault();
        if (customSamples[slot.id]) {
          onPreviewSample(slot.id);
        }
        return;
      }

      // I : Importer un fichier audio
      if (code === 'KeyI' && !recordingSlot && !busySlot) {
        e.preventDefault();
        fileInputsRef.current[slot.id]?.click();
        return;
      }

      // Suppr / Retour : Supprimer le bruitage
      if ((code === 'Delete' || code === 'Backspace') && customSamples[slot.id]) {
        e.preventDefault();
        onDeleteSample(slot.id);
        return;
      }

      // J : Activer l'instrument Bruitages et revenir jouer
      if (code === 'KeyJ') {
        e.preventDefault();
        if (recordingSlot) stopRecording();
        onActivateSamplerInstrument();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    busySlot,
    customSamples,
    onActivateSamplerInstrument,
    onClose,
    onDeleteSample,
    onPreviewSample,
    open,
    recordingSlot,
    selectedIndex,
    startRecording,
    stopRecording,
  ]);

  if (!open) return null;

  const handleImportFile = async (
    slotId: CustomSampleId,
    defaultName: string,
    file: File | undefined
  ) => {
    if (!file) return;
    setErrorMsg(null);
    setBusySlot(slotId);
    try {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 22) || defaultName;
      await onSaveSampleBlob(slotId, file, cleanName, 'file');
    } catch {
      setErrorMsg('Ce fichier audio n’a pas pu être lu. Utilisez un fichier MP3, WAV ou M4A.');
    } finally {
      setBusySlot(null);
    }
  };

  const loadedCount = Object.keys(customSamples).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mic className="w-5 h-5 text-[#EC4899] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Studio Bruitages &amp; Extraits ({loadedCount}/8 sons prêts)
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                Clavier : <strong className="text-[#17212E]">1–8 / ↑↓←→</strong> choisir ·{' '}
                <strong className="text-[#17212E]">Entrée</strong> micro ·{' '}
                <strong className="text-[#17212E]">Esp</strong> écouter ·{' '}
                <strong className="text-[#17212E]">I</strong> fichier ·{' '}
                <strong className="text-[#17212E]">J</strong> jouer
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onActivateSamplerInstrument();
                onClose();
              }}
              title="Activer l'instrument Bruitages et revenir jouer (touche J)"
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#EC4899] hover:bg-[#DB2777] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <span>Jouer mes bruitages</span>
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                J
              </kbd>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              title="Fermer (Échap)"
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
            >
              <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                Échap
              </kbd>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="shrink-0 mx-4 mt-3 px-3 py-2 rounded-lg bg-[#FEE2E2] border border-[#EF4444]/60 text-xs font-medium text-[#B91C1C]">
            {errorMsg}
          </div>
        )}

        {recordingSlot && (
          <div className="shrink-0 mx-4 mt-3 px-3 py-2.5 rounded-xl bg-[#FDF2F8] border border-[#EC4899] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] animate-pulse shrink-0" />
              <span className="text-xs font-bold text-[#17212E] whitespace-nowrap">
                Enregistrement… {(elapsedMs / 1000).toFixed(1)}s
              </span>
              <div className="flex-1 max-w-[160px] h-2 rounded-full bg-[#E6ECF2] overflow-hidden">
                <div
                  className="h-full bg-[#EC4899] transition-all duration-75"
                  style={{ width: `${Math.max(8, micLevel)}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={stopRecording}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer shrink-0"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Arrêter (Entrée)</span>
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 bg-[#D8E0E8]/60">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {CUSTOM_SAMPLE_SLOTS.map((slot, idx) => {
            const meta = customSamples[slot.id];
            const isRecThis = recordingSlot === slot.id;
            const isBusy = busySlot === slot.id;
            const isSelected = idx === selectedIndex;
            const keyLegend = keyboardLayout === 'qwerty' ? slot.qwertyLabel : slot.azertyLabel;

            return (
              <div
                key={slot.id}
                onClick={() => setSelectedIndex(idx)}
                className={`rounded-xl border p-2.5 flex flex-col gap-2 transition-all ${
                  isRecThis
                    ? 'bg-[#FDF2F8] border-[#EC4899]'
                    : meta
                      ? 'bg-[#EFF3F7] border-[#EC4899]/65'
                      : 'bg-[#EFF3F7] border-[#BDCAD7]'
                } ${isSelected ? 'ring-2 ring-[#17212E] ring-offset-1 ring-offset-[#D8E0E8]' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-[11px] font-bold px-1.5 h-6 rounded-md bg-[#EC4899] text-white flex items-center justify-center shrink-0">
                    {idx + 1} · {keyLegend}
                  </span>

                  <input
                    type="text"
                    value={meta?.name ?? slot.defaultName}
                    disabled={!meta}
                    onChange={(e) => onRenameSample(slot.id, e.target.value)}
                    placeholder={slot.defaultName}
                    className="flex-1 min-w-0 h-7 px-2 rounded bg-[#E6ECF2] disabled:bg-transparent border border-transparent focus:border-[#EC4899] focus:outline-none text-xs font-bold text-[#17212E] truncate"
                  />

                  {meta && (
                    <span className="font-mono-tabular text-[10px] font-semibold text-[#475569] shrink-0">
                      {meta.durationSec.toFixed(1)}s
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {isRecThis ? (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex-1 h-8 px-2 rounded-lg bg-[#DC2626] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop (Entrée)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(recordingSlot) || isBusy}
                      onClick={() => void startRecording(slot.id, slot.defaultName)}
                      className="flex-1 h-8 px-2 rounded-lg bg-[#E6ECF2] hover:bg-[#FCE7F3] border border-[#BDCAD7] hover:border-[#EC4899] disabled:opacity-45 text-xs font-semibold text-[#17212E] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Mic className="w-3.5 h-3.5 text-[#EC4899]" />
                      <span>{isBusy ? 'Chargement…' : 'Micro'}</span>
                      <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                        ↵
                      </kbd>
                    </button>
                  )}

                  <input
                    ref={(el) => {
                      fileInputsRef.current[slot.id] = el;
                    }}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleImportFile(slot.id, slot.defaultName, file);
                    }}
                  />
                  <button
                    type="button"
                    disabled={Boolean(recordingSlot) || isBusy}
                    onClick={() => fileInputsRef.current[slot.id]?.click()}
                    className="h-8 px-2.5 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] disabled:opacity-45 text-xs font-semibold text-[#17212E] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    title="Importer un fichier audio (touche I)"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Fichier</span>
                    <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                      I
                    </kbd>
                  </button>

                  {meta && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPreviewSample(slot.id)}
                        title="Écouter ce son (touche Espace)"
                        className="h-8 w-8 rounded-lg bg-[#059669] hover:bg-[#047857] text-white flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSample(slot.id)}
                        title="Supprimer ce son (touche Suppr)"
                        className="h-8 w-8 rounded-lg bg-[#E6ECF2] hover:bg-[#FEE2E2] border border-[#BDCAD7] hover:border-[#EF4444]/60 text-[#475569] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>

                {meta ? (
                  <div className="pt-1.5 border-t border-[#D2DCE6] space-y-1.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-[#334155]">Volume</span>
                          <span className="font-mono-tabular font-bold text-[#17212E]">
                            {meta.gain ?? 100}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={150}
                          value={meta.gain ?? 100}
                          onChange={(e) =>
                            onUpdateSampleSettings(slot.id, { gain: Number(e.target.value) }, false)
                          }
                          aria-label={`Volume ${meta.name}`}
                          className="hardware-fader w-full"
                        />
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-[#334155]">Hauteur</span>
                          <span className="font-mono-tabular font-bold text-[#17212E]">
                            ×{(meta.pitch ?? 1).toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={180}
                          value={Math.round((meta.pitch ?? 1) * 100)}
                          onChange={(e) =>
                            onUpdateSampleSettings(
                              slot.id,
                              { pitch: Number(e.target.value) / 100 },
                              false
                            )
                          }
                          aria-label={`Hauteur ${meta.name}`}
                          className="hardware-fader w-full"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <Sparkles className="w-3 h-3 text-[#EC4899] shrink-0" />
                      {SAMPLE_EFFECT_OPTIONS.map((opt) => {
                        const activeEff = (meta.effect ?? 'normal') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateSampleSettings(slot.id, { effect: opt.id }, true)
                            }
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                              activeEff
                                ? 'bg-[#EC4899] text-white'
                                : 'bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[#334155]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-[10px] text-[#556578]">
                    <Volume2 className="w-3 h-3 shrink-0" />
                    <span>Emplacement libre · Touche {keyLegend} en direct (nettoyage auto)</span>
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </div>
      </div>
    </div>
  );
};
