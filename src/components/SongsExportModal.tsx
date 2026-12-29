import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  Loader2,
  Music,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getScaleById } from '../data/musicTheory';
import { SavedSong, SectionId } from '../types/music';

interface SongsExportModalProps {
  open: boolean;
  onClose: () => void;
  songs: SavedSong[];
  currentSongId: string | null;
  currentSongName: string;
  onChangeCurrentSongName: (name: string) => void;
  onSaveCurrentSong: (asNew: boolean) => void;
  onLoadSong: (song: SavedSong) => void;
  onDeleteSong: (songId: string) => void;
  onNewBlankSong: () => void;
  isExportingWav: boolean;
  exportProgress: number;
  exportError?: string;
  onExportWav: (cycles: number) => void;
  onCancelExportWav?: () => void;
  onImportMidiFile?: (file: File) => Promise<string | null>;
  onExportMidi?: () => void;
  onOpenTablature?: () => void;
  eventCount: number;
  bpm: number;
  activeSections: SectionId[];
}

function formatDuration(totalSec: number): string {
  const rounded = Math.max(1, Math.round(totalSec));
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}m${secs.toString().padStart(2, '0')}s`;
}

export const SongsExportModal: React.FC<SongsExportModalProps> = ({
  open,
  onClose,
  songs,
  currentSongId,
  currentSongName,
  onChangeCurrentSongName,
  onSaveCurrentSong,
  onLoadSong,
  onDeleteSong,
  onNewBlankSong,
  isExportingWav,
  exportProgress,
  exportError,
  onExportWav,
  onCancelExportWav,
  onImportMidiFile,
  onExportMidi,
  onOpenTablature,
  eventCount,
  bpm,
  activeSections,
}) => {
  const [exportBars, setExportBars] = useState<number>(2);
  const [justSaved, setJustSaved] = useState(false);
  const [midiNotice, setMidiNotice] = useState<string>('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const midiFileRef = useRef<HTMLInputElement | null>(null);

  const triggerSave = useCallback(
    (asNew: boolean) => {
      onSaveCurrentSong(asNew);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1600);
    },
    [onSaveCurrentSong]
  );

  useEffect(() => {
    if (open) setSelectedIndex(0);
  }, [open]);

  useEffect(() => {
    if (songs.length > 0 && selectedIndex >= songs.length) {
      setSelectedIndex(songs.length - 1);
    }
  }, [songs.length, selectedIndex]);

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
          nameInputRef.current?.blur();
        } else {
          onClose();
        }
        return;
      }

      if (isTyping) {
        if (code === 'Enter') {
          e.preventDefault();
          triggerSave(false);
          nameInputRef.current?.blur();
        }
        return;
      }

      if (code === 'Digit9') {
        e.preventDefault();
        onClose();
        return;
      }
      if (code === 'KeyR') {
        e.preventDefault();
        nameInputRef.current?.focus();
        nameInputRef.current?.select();
        return;
      }
      if (code === 'KeyS') {
        e.preventDefault();
        triggerSave(false);
        return;
      }
      if (code === 'KeyN') {
        e.preventDefault();
        onNewBlankSong();
        return;
      }
      if (code === 'KeyW') {
        e.preventDefault();
        if (!isExportingWav && eventCount > 0) {
          onExportWav(exportBars);
        }
        return;
      }
      if (code === 'Digit1' && !isExportingWav) {
        e.preventDefault();
        setExportBars(1);
        return;
      }
      if (code === 'Digit2' && !isExportingWav) {
        e.preventDefault();
        setExportBars(2);
        return;
      }
      if (code === 'Digit4' && !isExportingWav) {
        e.preventDefault();
        setExportBars(4);
        return;
      }
      if (code === 'Digit8' && !isExportingWav) {
        e.preventDefault();
        setExportBars(8);
        return;
      }

      if (songs.length === 0) return;

      if (code === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % songs.length);
        return;
      }
      if (code === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + songs.length) % songs.length);
        return;
      }
      if (code === 'Enter') {
        e.preventDefault();
        const chosen = songs[selectedIndex];
        if (chosen) {
          onLoadSong(chosen);
          onClose();
        }
        return;
      }
      if (code === 'Delete' || code === 'Backspace') {
        e.preventDefault();
        const chosen = songs[selectedIndex];
        if (chosen) {
          onDeleteSong(chosen.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    eventCount,
    exportBars,
    isExportingWav,
    onClose,
    onDeleteSong,
    onExportWav,
    onLoadSong,
    onNewBlankSong,
    open,
    selectedIndex,
    songs,
    triggerSave,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/50 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="w-5 h-5 text-[#059669] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Mes morceaux &amp; Export Audio WAV
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                Clavier : <strong className="text-[#17212E]">S</strong> sauver ·{' '}
                <strong className="text-[#17212E]">R</strong> renommer ·{' '}
                <strong className="text-[#17212E]">N</strong> nouveau ·{' '}
                <strong className="text-[#17212E]">W</strong> WAV ·{' '}
                <strong className="text-[#17212E]">↑↓ Entrée</strong> ouvrir
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            title="Fermer (Échap ou 9)"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer shrink-0"
          >
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
              Échap
            </kbd>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4 bg-[#D8E0E8]/60">
          {/* Bloc 1 : Sauvegarder le morceau en cours */}
          <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#17212E]">
                Morceau en cours{' '}
                <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155] ml-1">
                  R
                </kbd>
              </span>
              <button
                type="button"
                onClick={onNewBlankSong}
                title="Créer un nouveau morceau vide (touche N)"
                className="flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Nouveau vide</span>
                <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
                  N
                </kbd>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                ref={nameInputRef}
                type="text"
                value={currentSongName}
                onChange={(e) => onChangeCurrentSongName(e.target.value)}
                placeholder="Nom du morceau (ex : Ma mélodie d’été)"
                className="flex-1 h-9 px-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs sm:text-sm font-semibold text-[#17212E]"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => triggerSave(false)}
                  title="Sauvegarder (touche S)"
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{justSaved ? 'Sauvegardé !' : 'Sauvegarder'}</span>
                  <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                    S
                  </kbd>
                </button>
                {currentSongId && (
                  <button
                    type="button"
                    onClick={() => triggerSave(true)}
                    className="h-9 px-2.5 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] whitespace-nowrap cursor-pointer"
                  >
                    Copie
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bloc 2 : Exporter en fichier audio WAV */}
          <div className="rounded-xl bg-[#EFF3F7] border border-[#0284C7]/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-xs font-bold text-[#17212E]">
                  Télécharger en fichier audio (.WAV)
                  {activeSections.length > 1 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] text-[10px]">
                      {activeSections.length <= 8
                        ? `${activeSections.join(' → ')} (${activeSections.length * 16} temps)`
                        : `${activeSections.length} mesures · ${activeSections.slice(0, 6).join('→')}… (${activeSections.length * 16} temps)`}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#475569]">
                  Touches <strong className="text-[#17212E]">1, 2, 4, 8</strong> pour la durée ·{' '}
                  <strong className="text-[#17212E]">W</strong> pour lancer l&apos;export
                </div>
              </div>

              <div className="flex items-center gap-1 bg-[#DCE4ED] p-0.5 rounded-lg border border-[#BDCAD7]">
                {[1, 2, 4, 8].map((cycles) => {
                  const secPerBar = (60 / Math.max(60, bpm)) * 4;
                  const estSec = cycles * Math.max(1, activeSections.length) * secPerBar;
                  return (
                    <button
                      key={cycles}
                      type="button"
                      disabled={isExportingWav}
                      onClick={() => setExportBars(cycles)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        exportBars === cycles
                          ? 'bg-[#17212E] text-white'
                          : 'text-[#475569] hover:text-[#17212E]'
                      }`}
                    >
                      {cycles}× <span className="opacity-75 font-mono-tabular">({formatDuration(estSec)})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isExportingWav ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0284C7]">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Capture audio haute qualité en cours…
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular">{Math.round(exportProgress)}%</span>
                    {onCancelExportWav && (
                      <button
                        type="button"
                        onClick={onCancelExportWav}
                        className="px-2 py-0.5 rounded bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] text-[10px] font-bold cursor-pointer"
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#DCE4ED] overflow-hidden">
                  <div
                    className="h-full bg-[#0284C7] transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(4, exportProgress))}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {exportError && (
                  <div className="rounded-lg bg-[#FEE2E2] border border-[#EF4444]/40 px-2.5 py-1.5 text-[11px] font-medium text-[#991B1B]">
                    {exportError}
                  </div>
                )}
                <button
                  type="button"
                  disabled={eventCount === 0}
                  onClick={() => onExportWav(exportBars)}
                  title="Exporter en WAV (touche W)"
                  className="w-full h-9 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {eventCount === 0
                      ? 'Ajoutez au moins un son dans la boucle pour exporter'
                      : `Exporter « ${currentSongName.trim() || 'Mon morceau'} » en WAV`}
                  </span>
                  {eventCount > 0 && (
                    <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-white/20 text-white">
                      W
                    </kbd>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Bloc 2b : Importer / Exporter un fichier MIDI (.mid) en 1 clic */}
          {(onImportMidiFile || onExportMidi) && (
            <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="w-4 h-4 text-[#059669] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#17212E]">
                      Fichier MIDI (.mid)
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      Ouvrir un morceau .mid dans le Piano Roll ou exporter votre composition
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onImportMidiFile && (
                    <>
                      <input
                        ref={midiFileRef}
                        type="file"
                        accept=".mid,.midi,audio/midi,audio/x-midi"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          void onImportMidiFile(file).then((msg) => {
                            if (msg) setMidiNotice(msg);
                          });
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => midiFileRef.current?.click()}
                        className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Importer .mid</span>
                      </button>
                    </>
                  )}
                  {onExportMidi && (
                    <button
                      type="button"
                      disabled={eventCount === 0}
                      onClick={() => {
                        onExportMidi();
                        setMidiNotice('Fichier MIDI (.mid) téléchargé !');
                      }}
                      className="h-8 px-3 rounded-lg bg-[#17212E] hover:bg-[#334155] disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Exporter .mid</span>
                    </button>
                  )}
                  {onOpenTablature && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTablature();
                      }}
                      className="h-8 px-3 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Tablature</span>
                    </button>
                  )}
                </div>
              </div>

              {midiNotice && (
                <div className="text-[11px] font-semibold text-[#065F46] bg-[#D1FAE5] border border-[#10B981]/40 rounded-lg px-2.5 py-1.5">
                  {midiNotice}
                </div>
              )}
            </div>
          )}

          {/* Bloc 3 : Liste des morceaux sauvegardés */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#334155]">
              Morceaux enregistrés ({songs.length})
            </div>

            {songs.length === 0 ? (
              <div className="rounded-xl bg-[#EFF3F7] border border-dashed border-[#BDCAD7] p-4 text-center text-xs text-[#475569]">
                Aucun morceau sauvegardé pour l&apos;instant. Appuyez sur <strong>S</strong> pour sauvegarder.
              </div>
            ) : (
              <div className="space-y-1.5">
                {songs.map((song, idx) => {
                  const isCurrent = song.id === currentSongId;
                  const isFocused = idx === selectedIndex;
                  const scaleName = getScaleById(song.scaleId).name;
                  return (
                    <div
                      key={song.id}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-all ${
                        isCurrent
                          ? 'bg-[#E0F2FE] border-[#0284C7]'
                          : 'bg-[#EFF3F7] border-[#BDCAD7]'
                      } ${isFocused ? 'ring-2 ring-[#17212E] ring-offset-1 ring-offset-[#D8E0E8]' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onLoadSong(song);
                          onClose();
                        }}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-xs sm:text-sm font-bold text-[#17212E] truncate">
                          {song.name}
                        </div>
                        <div className="text-[11px] text-[#475569] truncate">
                          {scaleName} · {song.bpm} BPM · {song.events.length} notes
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSong(song);
                            onClose();
                          }}
                          className="h-7 px-2.5 rounded-md bg-[#17212E] hover:bg-[#334155] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Ouvrir
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSong(song.id)}
                          title={`Supprimer ${song.name} (Suppr)`}
                          className="h-7 w-7 rounded-md bg-[#E6ECF2] hover:bg-[#FEE2E2] border border-[#BDCAD7] hover:border-[#EF4444]/60 text-[#475569] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
