import React, { useEffect, useState } from 'react';
import { Check, Music, Sparkles, Volume2, X } from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import {
  getInstrumentById,
  INSTRUMENT_CATEGORIES,
  INSTRUMENTS,
} from '../data/musicTheory';
import { InstrumentId } from '../types/music';
import { ParsedMidiPreview } from '../utils/midiFileCodec';

interface MidiImportPickerModalProps {
  preview: ParsedMidiPreview | null;
  onCancel: () => void;
  onConfirm: (trackInstrumentMap: Record<string, InstrumentId>) => void;
}

export const MidiImportPickerModal: React.FC<MidiImportPickerModalProps> = ({
  preview,
  onCancel,
  onConfirm,
}) => {
  const [mapping, setMapping] = useState<Record<string, InstrumentId>>({});
  const [allInstrument, setAllInstrument] = useState<string>('');

  useEffect(() => {
    if (!preview) return;
    const initial: Record<string, InstrumentId> = {};
    const toPreload = new Set<InstrumentId>();
    preview.tracks.forEach((t) => {
      initial[t.trackKey] = t.suggestedInstrument;
      toPreload.add(t.suggestedInstrument);
    });
    setMapping(initial);
    setAllInstrument('');
    audioEngine.preloadInstruments(Array.from(toPreload));
  }, [preview]);

  const previewInstrumentSound = (instId: InstrumentId) => {
    void audioEngine.ensureStarted().then(() => {
      audioEngine.preloadInstruments([instId]);
      if (instId === 'drums') {
        audioEngine.triggerDrum('kick');
      } else if (instId === 'techno_kick') {
        audioEngine.triggerTechno('kick909');
      } else {
        audioEngine.triggerNote(instId, 'C4', '4n', undefined, 0.82, true);
      }
    });
  };

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, preview]);

  if (!preview) return null;

  const melodicInstruments = INSTRUMENTS.filter((i) => i.kind === 'melodic');

  const handleApplyAllMelodic = (instId: InstrumentId) => {
    setAllInstrument(instId);
    audioEngine.preloadInstruments([instId]);
    setMapping((prev) => {
      const next = { ...prev };
      preview.tracks.forEach((t) => {
        if (!t.isDrums || preview.tracks.length === 1) {
          next[t.trackKey] = instId;
        }
      });
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/70 backdrop-blur-sm p-3 sm:p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#1E242C] border border-[#3B4758] shadow-2xl text-[#E6EDF5] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="shrink-0 px-4 py-3 bg-[#252C36] border-b border-[#364150] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Music className="w-5 h-5 text-[#FF8A1E] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                Choisir les instruments · {preview.songName}
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                {preview.tracks.length} piste{preview.tracks.length > 1 ? 's' : ''} ·{' '}
                {preview.totalNotes} notes · {preview.bpm} BPM
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Annuler l'import MIDI"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#323C4B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corps */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Choix rapide en 1 clic : tout jouer avec un seul instrument */}
          <div className="rounded-xl bg-[#252D38] border border-[#FF8A1E]/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF8A1E] shrink-0" />
              <span className="text-xs font-bold text-[#F1F5F9]">
                Tout jouer avec le même instrument :
              </span>
            </div>
            <select
              value={allInstrument}
              onChange={(e) => {
                if (e.target.value) {
                  handleApplyAllMelodic(e.target.value as InstrumentId);
                }
              }}
              aria-label="Choisir un instrument pour tout le fichier MIDI"
              className="h-8 px-2.5 rounded-lg bg-[#171B21] border border-[#465569] text-xs font-bold text-[#FFE0B2] cursor-pointer"
            >
              <option value="">Choisir un instrument…</option>
              {melodicInstruments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
          </div>

          {/* Liste simple par piste détectée */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-[#94A3B8]">
              Ou choisissez un instrument différent par piste :
            </div>
            {preview.tracks.map((track) => {
              const chosenId = mapping[track.trackKey] ?? track.suggestedInstrument;
              const chosenCfg = getInstrumentById(chosenId);

              return (
                <div
                  key={track.trackKey}
                  className="rounded-xl bg-[#181C22] border border-[#303A48] px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-7 rounded-sm shrink-0"
                      style={{ backgroundColor: chosenCfg.accentColor }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {track.trackLabel}
                      </div>
                      <div className="text-[10px] text-[#8B9BB0] font-mono-tabular">
                        {track.noteCount} note{track.noteCount > 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => previewInstrumentSound(chosenId)}
                      title={`Écouter le son de ${chosenCfg.name}`}
                      aria-label={`Écouter ${chosenCfg.name}`}
                      className="w-8 h-8 rounded-lg bg-[#252C36] hover:bg-[#323C4B] border border-[#435164] flex items-center justify-center text-[#FFE0B2] cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <select
                      value={chosenId}
                      onChange={(e) => {
                        const nextId = e.target.value as InstrumentId;
                        audioEngine.preloadInstruments([nextId]);
                        setMapping((prev) => ({
                          ...prev,
                          [track.trackKey]: nextId,
                        }));
                      }}
                      aria-label={`Instrument pour ${track.trackLabel}`}
                      className="h-8 px-2.5 rounded-lg bg-[#252C36] border border-[#435164] text-xs font-bold text-[#E6EDF5] cursor-pointer max-w-[190px]"
                    >
                      {INSTRUMENT_CATEGORIES.map((cat) => {
                        const items = INSTRUMENTS.filter(
                          (i) => i.category === cat.id && i.id !== 'sampler'
                        );
                        if (items.length === 0) return null;
                        return (
                          <optgroup key={cat.id} label={cat.label}>
                            {items.map((inst) => (
                              <option key={inst.id} value={inst.id}>
                                {inst.name}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions bas */}
        <div className="shrink-0 px-4 py-3 bg-[#232932] border-t border-[#364150] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-3.5 rounded-lg bg-[#2C3440] hover:bg-[#384352] text-xs font-semibold text-[#CBD5E1] cursor-pointer transition-colors"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => onConfirm(mapping)}
            className="h-9 px-4 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>Jouer avec ces instruments</span>
          </button>
        </div>
      </div>
    </div>
  );
};
