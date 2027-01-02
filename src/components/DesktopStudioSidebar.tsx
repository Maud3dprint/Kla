import React from 'react';
import {
  Cloud,
  CloudOff,
  FilePlus2,
  FolderOpen,
  Laptop,
  Loader2,
  RefreshCw,
  Save,
  Sliders,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getContrastText, getInstrumentById, getScaleById } from '../data/musicTheory';
import { InstrumentId, SavedSong } from '../types/music';
import { RemoteWorkspaceSnapshot } from '../utils/cloudSync';

interface DesktopStudioSidebarProps {
  deviceLabel: string;
  isCloudConnected: boolean;
  cloudEmail: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncMessage: string;
  pendingRemoteWorkspace: RemoteWorkspaceSnapshot | null;
  onOpenCloudSync: () => void;
  onPushNow: () => void;
  onPullRemoteWorkspace: () => void;
  quickSlots: InstrumentId[];
  activeSlotIndex: number;
  onSelectSlot: (slotIndex: number) => void;
  trackVolumes: Partial<Record<InstrumentId, number>>;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  trackEventCounts: Partial<Record<InstrumentId, number>>;
  onChangeVolume: (id: InstrumentId, vol: number) => void;
  onToggleMute: (id: InstrumentId) => void;
  songs: SavedSong[];
  currentSongId: string | null;
  currentSongName: string;
  onSaveCurrentSong: () => void;
  onNewBlankSong: () => void;
  onLoadSong: (song: SavedSong) => void;
  onOpenSongsModal: () => void;
}

export const DesktopStudioSidebar: React.FC<DesktopStudioSidebarProps> = ({
  deviceLabel,
  isCloudConnected,
  cloudEmail,
  syncStatus,
  syncMessage,
  pendingRemoteWorkspace,
  onOpenCloudSync,
  onPushNow,
  onPullRemoteWorkspace,
  quickSlots,
  activeSlotIndex,
  onSelectSlot,
  trackVolumes,
  mutedTracks,
  trackEventCounts,
  onChangeVolume,
  onToggleMute,
  songs,
  currentSongId,
  currentSongName,
  onSaveCurrentSong,
  onNewBlankSong,
  onLoadSong,
  onOpenSongsModal,
}) => {
  return (
    <aside
      aria-label="Panneau Studio Ordinateur"
      className="hidden xl:flex [@media(max-height:540px)]:hidden w-[276px] shrink-0 flex-col gap-2 [@media(max-height:740px)]:gap-1.5 min-h-0 overflow-hidden"
    >
      {/* Carte 1 : Connexion & Synchro Ordinateur <-> Téléphone */}
      <div className="shrink-0 rounded-xl bg-[#E6ECF2] border border-[#BDCAD7] p-2.5 [@media(max-height:740px)]:p-2 space-y-2 [@media(max-height:740px)]:space-y-1.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Laptop className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span className="text-xs font-bold text-[#17212E] truncate">Studio Ordinateur</span>
          </div>
          <span className="text-[10px] font-semibold text-[#475569] truncate max-w-[110px]">
            {deviceLabel}
          </span>
        </div>

        <div className="rounded-lg bg-[#EFF3F7] border border-[#BDCAD7] p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {isCloudConnected ? (
                <Cloud className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              )}
              <span className="text-[11px] font-bold text-[#17212E] truncate">
                {isCloudConnected ? cloudEmail || 'Cloud connecté' : 'Synchro Tél ↔ PC'}
              </span>
            </div>
            {syncStatus === 'syncing' && (
              <Loader2 className="w-3 h-3 animate-spin text-[#0284C7] shrink-0" />
            )}
          </div>

          <div className="text-[10px] text-[#475569] truncate">
            {isCloudConnected
              ? syncMessage || 'Synchronisé avec votre téléphone'
              : 'Connectez votre compte Email pour relier votre téléphone'}
          </div>

          {pendingRemoteWorkspace && (
            <button
              type="button"
              onClick={onPullRemoteWorkspace}
              className="w-full h-7 px-2 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span className="truncate">
                Charger ({pendingRemoteWorkspace.deviceLabel})
              </span>
            </button>
          )}

          <div className="flex items-center gap-1.5">
            {isCloudConnected && (
              <button
                type="button"
                onClick={onPushNow}
                disabled={syncStatus === 'syncing'}
                title="Envoyer la boucle actuelle vers votre téléphone"
                className="flex-1 h-7 px-2 rounded-md bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-55 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Sync</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCloudSync}
              className={`h-7 px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                isCloudConnected
                  ? 'bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[#17212E]'
                  : 'flex-1 bg-[#17212E] hover:bg-[#334155] text-white'
              }`}
            >
              <span>{isCloudConnected ? 'Compte' : 'Relier mon téléphone'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Carte 2 : Mini Mixeur Live 6 pistes */}
      <div className="shrink-0 rounded-xl bg-[#E6ECF2] border border-[#BDCAD7] p-2.5 [@media(max-height:740px)]:p-2 space-y-1.5 [@media(max-height:740px)]:space-y-1 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#0284C7]" />
            <span className="text-xs font-bold text-[#17212E]">Mixeur Direct (6 pistes)</span>
          </div>
          <span className="text-[10px] font-mono-tabular text-[#475569]">1–6</span>
        </div>

        <div className="space-y-1 [@media(max-height:740px)]:space-y-0.5">
          {quickSlots.map((instId, idx) => {
            const inst = getInstrumentById(instId);
            const vol = trackVolumes[instId] ?? 80;
            const isMuted = !!mutedTracks[instId];
            const count = trackEventCounts[instId] || 0;
            const isActive = idx === activeSlotIndex;
            const contrast = getContrastText(inst.accentColor);

            return (
              <div
                key={`desk-mix-${idx}-${instId}`}
                onClick={() => onSelectSlot(idx)}
                className={`rounded-lg px-2 py-1 [@media(max-height:740px)]:py-0.5 border transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#EFF3F7] border-[#17212E]/60'
                    : 'bg-[#EFF3F7]/75 border-[#C6D2DE] hover:bg-[#EFF3F7]'
                } ${isMuted ? 'opacity-55' : ''}`}
              >
                <span
                  style={{ backgroundColor: inst.accentColor, color: contrast }}
                  className="font-mono-tabular text-[9px] font-bold w-4 h-4 rounded flex items-center justify-center shrink-0"
                >
                  {idx + 1}
                </span>
                <div className="w-[68px] min-w-0 shrink-0">
                  <div className="text-[10px] font-bold text-[#17212E] truncate leading-tight">
                    {inst.shortName}
                  </div>
                  <div className="text-[9px] text-[#556578] leading-tight">
                    {count > 0 ? `${count} note${count > 1 ? 's' : ''}` : 'Prêt'}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={vol}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onChangeVolume(instId, Number(e.target.value))}
                  aria-label={`Volume ${inst.name}`}
                  className="hardware-fader flex-1 min-w-0"
                />
                <span className="font-mono-tabular text-[9px] font-bold text-[#334155] w-6 text-right shrink-0">
                  {vol}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMute(instId);
                  }}
                  title={isMuted ? `Remettre ${inst.name}` : `Couper ${inst.name}`}
                  className={`w-5 h-5 rounded flex items-center justify-center shrink-0 cursor-pointer border ${
                    isMuted
                      ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#EF4444]/50'
                      : 'bg-[#E6ECF2] text-[#475569] border-[#BDCAD7] hover:text-[#17212E]'
                  }`}
                >
                  {isMuted ? <VolumeX className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Carte 3 : Bibliothèque Rapide des Morceaux */}
      <div className="flex-1 min-h-0 rounded-xl bg-[#E6ECF2] border border-[#BDCAD7] p-2.5 [@media(max-height:740px)]:p-2 flex flex-col gap-1.5 shadow-xs overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <FolderOpen className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            <span className="text-xs font-bold text-[#17212E] truncate">
              Mes morceaux ({songs.length})
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onNewBlankSong}
              title="Démarrer un nouveau morceau vierge"
              className="h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[10px] font-bold text-[#17212E] flex items-center gap-0.5 cursor-pointer"
            >
              <FilePlus2 className="w-2.5 h-2.5 text-[#0284C7]" />
              <span>Nouveau</span>
            </button>
            <button
              type="button"
              onClick={onSaveCurrentSong}
              title={`Sauvegarder « ${currentSongName} »`}
              className="h-6 px-2 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-2.5 h-2.5" />
              <span>Sauver</span>
            </button>
            <button
              type="button"
              onClick={onOpenSongsModal}
              title="Ouvrir gestion complète & export WAV (touche 9)"
              className="h-6 px-1.5 rounded-md bg-[#EFF3F7] hover:bg-[#DFE7EF] border border-[#BDCAD7] text-[10px] font-bold text-[#17212E] cursor-pointer"
            >
              WAV
            </button>
          </div>
        </div>

        <div className="shrink-0 text-[10px] text-[#475569] flex items-center justify-between gap-1 px-0.5">
          <span className="truncate">
            En cours : <strong className="text-[#17212E]">{currentSongName}</strong>
          </span>
          {!currentSongId && (
            <span className="px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] font-semibold shrink-0">
              Vierge
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
          {songs.length === 0 ? (
            <div className="rounded-lg bg-[#EFF3F7] border border-dashed border-[#BDCAD7] p-3 text-center text-[11px] text-[#475569]">
              Cliquez sur <strong>Sauver</strong> pour garder votre morceau ici et le retrouver sur
              votre téléphone.
            </div>
          ) : (
            songs.map((song) => {
              const isCurrent = song.id === currentSongId;
              const scaleName = getScaleById(song.scaleId).name;
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => onLoadSong(song)}
                  className={`w-full text-left rounded-lg border px-2 py-1.5 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#E0F2FE] border-[#0284C7]'
                      : 'bg-[#EFF3F7] border-[#C6D2DE] hover:bg-[#DFE7EF]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-[#17212E] truncate">{song.name}</div>
                  <div className="text-[10px] text-[#475569] truncate">
                    {scaleName} · {song.bpm} BPM · {song.events.length} notes
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
};
