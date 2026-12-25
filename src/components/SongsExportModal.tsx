import React, { useState } from 'react';
import {
  Check,
  Download,
  FilePlus2,
  FolderOpen,
  Loader2,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { getScaleById } from '../data/musicTheory';
import { SavedSong } from '../types/music';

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
  onExportWav: (bars: number) => void;
  eventCount: number;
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
  onExportWav,
  eventCount,
}) => {
  const [exportBars, setExportBars] = useState<number>(2);
  const [justSaved, setJustSaved] = useState(false);

  if (!open) return null;

  const triggerSave = (asNew: boolean) => {
    onSaveCurrentSong(asNew);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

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
                Enregistrez plusieurs créations sur votre appareil ou téléchargez votre boucle en audio
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4 bg-[#D8E0E8]/60">
          {/* Bloc 1 : Sauvegarder le morceau en cours */}
          <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#17212E]">Morceau en cours</span>
              <button
                type="button"
                onClick={() => {
                  onNewBlankSong();
                }}
                className="flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[11px] font-semibold text-[#17212E] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Nouveau morceau vide</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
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
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{justSaved ? 'Sauvegardé !' : 'Sauvegarder'}</span>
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
                </div>
                <div className="text-[11px] text-[#475569]">
                  Enregistre le son réel de votre boucle (instruments, effets et bruitages inclus)
                </div>
              </div>

              <div className="flex items-center gap-1 bg-[#DCE4ED] p-0.5 rounded-lg border border-[#BDCAD7]">
                {[1, 2, 4].map((bars) => (
                  <button
                    key={bars}
                    type="button"
                    disabled={isExportingWav}
                    onClick={() => setExportBars(bars)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      exportBars === bars
                        ? 'bg-[#17212E] text-white'
                        : 'text-[#475569] hover:text-[#17212E]'
                    }`}
                  >
                    {bars} {bars > 1 ? 'boucles' : 'boucle'}
                  </button>
                ))}
              </div>
            </div>

            {isExportingWav ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0284C7]">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Capture audio haute qualité en cours…
                  </span>
                  <span className="font-mono-tabular">{Math.round(exportProgress)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#DCE4ED] overflow-hidden">
                  <div
                    className="h-full bg-[#0284C7] transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(4, exportProgress))}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={eventCount === 0}
                onClick={() => onExportWav(exportBars)}
                className="w-full h-9 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                <span>
                  {eventCount === 0
                    ? 'Ajoutez au moins un son dans la boucle pour exporter'
                    : `Exporter « ${currentSongName.trim() || 'Mon morceau'} » en WAV`}
                </span>
              </button>
            )}
          </div>

          {/* Bloc 3 : Liste des morceaux sauvegardés */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#334155]">
              Morceaux enregistrés ({songs.length})
            </div>

            {songs.length === 0 ? (
              <div className="rounded-xl bg-[#EFF3F7] border border-dashed border-[#BDCAD7] p-4 text-center text-xs text-[#475569]">
                Aucun morceau sauvegardé pour l&apos;instant. Donnez un nom ci-dessus et cliquez sur « Sauvegarder ».
              </div>
            ) : (
              <div className="space-y-1.5">
                {songs.map((song) => {
                  const isCurrent = song.id === currentSongId;
                  const scaleName = getScaleById(song.scaleId).name;
                  return (
                    <div
                      key={song.id}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                        isCurrent
                          ? 'bg-[#E0F2FE] border-[#0284C7]'
                          : 'bg-[#EFF3F7] border-[#BDCAD7]'
                      }`}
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
                          title={`Supprimer ${song.name}`}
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
