import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Layers,
  LayoutList,
  Music,
  Piano,
  Plus,
  Sliders,
  Sparkles,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatScaleDisplayName,
  getChordPrimaryLabel,
  getChordSecondaryLabel,
  getInstrumentById,
  INSTRUMENT_CATEGORIES,
  INSTRUMENTS,
  PRESET_GROOVES,
  transposeNote,
} from '../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  FxState,
  InstrumentId,
  KeyboardLayout,
  LooperNoteEvent,
  NoteNotation,
  PresetGroove,
  ScaleDefinition,
  SectionId,
  TrackFxSettings,
} from '../types/music';
import { FlChannelRack } from './flMidi/FlChannelRack';
import { FlMixer } from './flMidi/FlMixer';
import { FlPianoRoll } from './flMidi/FlPianoRoll';
import { FlPlaylist } from './flMidi/FlPlaylist';

type FlWindowId = 'channel_rack' | 'piano_roll' | 'playlist' | 'mixer';

interface MidiEditorViewProps {
  scale: ScaleDefinition;
  activeInstrument: InstrumentId;
  quickSlots: InstrumentId[];
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  arrangement: SectionId[];
  activeSection: SectionId;
  playingSection: SectionId;
  playingOrderIdx: number;
  chainSections: boolean;
  sectionCounts: Record<SectionId, number>;
  onSelectSection: (section: SectionId) => void;
  onAddSection: () => void;
  onDuplicateSection: (section: SectionId) => void;
  onDeleteSection: (section: SectionId) => void;
  onSetSectionLabel: (section: SectionId, label: string) => void;
  onChangeArrangement: (next: SectionId[]) => void;
  onEnsureChainEnabled: () => void;
  onToggleChainSections: () => void;
  onCopySectionToNext: () => void;
  onOpenArranger: () => void;
  onOpenLibrary: () => void;
  onOpenInstrumentFx: () => void;
  keyboardLayout: KeyboardLayout;
  noteNotation: NoteNotation;
  keyboardActive: boolean;
  onSelectInstrument: (id: InstrumentId) => void;
  events: LooperNoteEvent[];
  currentStep: number;
  isPlaying: boolean;
  mutedTracks: Partial<Record<InstrumentId, boolean>>;
  trackVolumes: Partial<Record<InstrumentId, number>>;
  trackFx: Partial<Record<InstrumentId, TrackFxSettings>>;
  fx: FxState;
  onToggleMute: (id: InstrumentId) => void;
  onSoloTrack: (id: InstrumentId) => void;
  onChangeVolume: (id: InstrumentId, volume: number) => void;
  onResetVolumes: () => void;
  onChangeTrackFx: (id: InstrumentId, next: TrackFxSettings) => void;
  onChangeBpm: (bpm: number) => void;
  onChangeReverb: (reverb: number) => void;
  onChangeFilter: (filter: number) => void;
  onToggleStyloGlide: () => void;
  onToggleStyloVibrato: () => void;
  onClearTrack: (id: InstrumentId) => void;
  onUndo: () => void;
  canUndo: boolean;
  onLoadPreset: (preset: PresetGroove) => void;
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
  onAddEvent: (ev: Omit<LooperNoteEvent, 'id'>) => string;
  onUpdateEvent: (id: string, patch: Partial<LooperNoteEvent>) => void;
  onDeleteEvent: (id: string) => void;
  onDuplicateEvent: (id: string) => void;
  onBatchUpdateEvents: (updater: (prev: LooperNoteEvent[]) => LooperNoteEvent[]) => void;
  onPreviewEvent: (ev: LooperNoteEvent) => void;
  onImportMidiFile?: (file: File) => Promise<string | null>;
  onExportMidi?: () => void;
  onOpenTablature?: (instId: InstrumentId) => void;
  onReassignTrackInstrument?: (fromId: InstrumentId, toId: InstrumentId) => void;
}

export const MidiEditorView: React.FC<MidiEditorViewProps> = ({
  scale,
  activeInstrument,
  quickSlots,
  sections,
  sectionLabels,
  arrangement,
  activeSection,
  playingSection,
  playingOrderIdx,
  chainSections,
  sectionCounts,
  onSelectSection,
  onAddSection,
  onDuplicateSection,
  onDeleteSection,
  onSetSectionLabel,
  onChangeArrangement,
  onEnsureChainEnabled,
  onToggleChainSections,
  onOpenLibrary,
  noteNotation,
  keyboardActive,
  onSelectInstrument,
  events: allEvents,
  currentStep,
  isPlaying,
  mutedTracks,
  trackVolumes,
  trackFx,
  fx,
  onToggleMute,
  onSoloTrack,
  onChangeVolume,
  onResetVolumes,
  onChangeTrackFx,
  onChangeBpm,
  onChangeReverb,
  onChangeFilter,
  onToggleStyloGlide,
  onToggleStyloVibrato,
  onClearTrack,
  onUndo,
  canUndo,
  onLoadPreset,
  customSamples,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onBatchUpdateEvents,
  onPreviewEvent,
  onImportMidiFile,
  onExportMidi,
  onOpenTablature,
  onReassignTrackInstrument,
}) => {
  const [activeWindow, setActiveWindow] = useState<FlWindowId>('channel_rack');
  const [browserOpen, setBrowserOpen] = useState<boolean>(false);
  const [browserTab, setBrowserTab] = useState<'instruments' | 'patterns' | 'chords'>('instruments');
  const [hintText, setHintText] = useState<string>(
    'Mode MIDI façon FL Studio · Channel Rack, Piano Roll, Playlist et Mixeur'
  );
  const midiInputRef = useRef<HTMLInputElement | null>(null);

  // Events in the currently selected pattern/section
  const sectionEvents = useMemo(
    () => allEvents.filter((ev) => (ev.section ?? 'A') === activeSection),
    [allEvents, activeSection]
  );

  // All instruments shown in Channel Rack & Mixer: 6 quick slots + active + any instrument present in the song
  const channelIds = useMemo<InstrumentId[]>(() => {
    const ordered: InstrumentId[] = [];
    const seen = new Set<InstrumentId>();
    const add = (id: InstrumentId) => {
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    };
    quickSlots.forEach(add);
    add(activeInstrument);
    allEvents.forEach((ev) => add(ev.instrument));
    return ordered;
  }, [activeInstrument, allEvents, quickSlots]);

  const activeSecIndex = Math.max(0, sections.indexOf(activeSection));
  const activeRole = sectionLabels[activeSection];

  // Authentic FL Studio window keyboard shortcuts (F5 Playlist, F6 Channel Rack, F7 Piano Roll, F9 Mixer, V toggle)
  useEffect(() => {
    if (!keyboardActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'))
      ) {
        return;
      }
      if (e.code === 'F5') {
        e.preventDefault();
        setActiveWindow('playlist');
      } else if (e.code === 'F6') {
        e.preventDefault();
        setActiveWindow('channel_rack');
      } else if (e.code === 'F7') {
        e.preventDefault();
        setActiveWindow('piano_roll');
      } else if (e.code === 'F9') {
        e.preventDefault();
        setActiveWindow('mixer');
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        setActiveWindow((prev) => (prev === 'piano_roll' ? 'channel_rack' : 'piano_roll'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardActive]);

  const handlePrevPattern = () => {
    const prevIdx = (activeSecIndex - 1 + sections.length) % sections.length;
    onSelectSection(sections[prevIdx]);
  };

  const handleNextPattern = () => {
    const nextIdx = (activeSecIndex + 1) % sections.length;
    onSelectSection(sections[nextIdx]);
  };

  const handleInsertBrowserChord = (chordIdx: number) => {
    const chord = scale.chords[chordIdx];
    if (!chord) return;
    const inst =
      activeInstrument === 'drums' ||
      activeInstrument === 'techno_kick' ||
      activeInstrument === 'sampler'
        ? 'piano'
        : activeInstrument;
    const cfg = getInstrumentById(inst);
    const base = inst === 'ukulele' ? chord.ukuleleNotes : chord.notes;
    const notes = cfg.octaveOffset ? base.map((n) => transposeNote(n, cfg.octaveOffset!)) : base;
    // Pick the first free 4-step beat slot (0, 4, 8, 12) so building a 4-chord progression takes 4 clicks!
    const occupiedBeats = new Set(
      sectionEvents.filter((e) => e.instrument === inst).map((e) => Math.floor(e.step / 4) * 4)
    );
    const targetStep = [0, 4, 8, 12].find((s) => !occupiedBeats.has(s)) ?? 0;

    onSelectInstrument(inst);
    const ev: Omit<LooperNoteEvent, 'id'> = {
      step: targetStep,
      section: activeSection,
      instrument: inst,
      type: 'chord',
      notes,
      label: chord.symbol,
      fullLabel: `${chord.symbol} — ${chord.frenchName}`,
      duration: '4n',
      velocity: 0.8,
    };
    const id = onAddEvent(ev);
    onPreviewEvent({ ...ev, id });
    setHintText(
      `Accord ${chord.symbol} ajouté sur ${cfg.shortName} au temps ${targetStep + 1} (Pattern ${activeSection})`
    );
  };

  return (
    <section
      aria-label="Studio MIDI façon FL Studio"
      className="flex-1 min-h-0 flex flex-col rounded-xl overflow-hidden border border-[#343E4B] bg-[#1B1F25] text-[#E6EDF5] shadow-lg"
    >
      {/* BARRE SUPÉRIEURE FL STUDIO (Toolbar DAW) */}
      <div className="shrink-0 bg-[#232932] border-b border-[#364150] px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
        {/* Zone gauche : Navigateur + PAT/SONG + Sélecteur Pattern + BPM */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setBrowserOpen((v) => !v)}
            onMouseEnter={() =>
              setHintText('Navigateur FL : parcourir les 30 instruments, rythmes prêts et accords')
            }
            className={`h-7 px-2 rounded border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              browserOpen
                ? 'bg-[#364150] border-[#FF8A1E] text-[#FF8A1E]'
                : 'bg-[#2B323D] hover:bg-[#353E4C] border-[#3F4B5C] text-[#CBD5E1]'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Navigateur</span>
          </button>

          {/* Switch PAT / SONG iconique de FL Studio */}
          <div
            className="flex items-center bg-[#181C22] p-0.5 rounded border border-[#364150]"
            onMouseEnter={() =>
              setHintText(
                'PAT : boucle uniquement la Pattern choisie · SONG : joue toute la Playlist'
              )
            }
          >
            <button
              type="button"
              onClick={() => {
                if (chainSections) onToggleChainSections();
              }}
              className={`h-6 px-2 rounded-xs font-mono-tabular text-[10px] font-extrabold tracking-wide cursor-pointer transition-colors ${
                !chainSections
                  ? 'bg-[#FF8A1E] text-[#171B20]'
                  : 'text-[#8B9BB0] hover:text-white'
              }`}
            >
              PAT
            </button>
            <button
              type="button"
              onClick={() => {
                if (!chainSections) onToggleChainSections();
              }}
              className={`h-6 px-2 rounded-xs font-mono-tabular text-[10px] font-extrabold tracking-wide cursor-pointer transition-colors ${
                chainSections
                  ? 'bg-[#7EE787] text-[#132618]'
                  : 'text-[#8B9BB0] hover:text-white'
              }`}
            >
              SONG
            </button>
          </div>

          {/* Sélecteur de Pattern FL Studio (< Pat 1 · A > +) */}
          <div className="flex items-center bg-[#181C22] rounded border border-[#364150] overflow-hidden">
            <button
              type="button"
              onClick={handlePrevPattern}
              title="Pattern précédente"
              className="w-6 h-7 flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#2B333E] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={activeSection}
              onChange={(e) => onSelectSection(e.target.value)}
              aria-label="Choisir la Pattern active"
              className="h-7 px-1.5 bg-transparent text-[11px] font-mono-tabular font-bold text-[#FF8A1E] cursor-pointer focus:outline-none"
            >
              {sections.map((sec, idx) => (
                <option key={sec} value={sec} className="bg-[#232932] text-[#E6EDF5]">
                  Pat {idx + 1} · {sec}
                  {sectionLabels[sec] ? ` (${sectionLabels[sec]})` : ''} [{sectionCounts[sec] ?? 0}]
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleNextPattern}
              title="Pattern suivante"
              className="w-6 h-7 flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#2B333E] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onAddSection}
              onMouseEnter={() => setHintText('Créer une nouvelle Pattern vide')}
              title="Nouvelle Pattern"
              className="w-6 h-7 border-l border-[#303946] flex items-center justify-center text-[#7EE787] hover:bg-[#2B333E] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateSection(activeSection)}
              onMouseEnter={() =>
                setHintText(`Dupliquer Pattern ${activeSection} vers une nouvelle lettre`)
              }
              title="Dupliquer cette Pattern"
              className="w-6 h-7 border-l border-[#303946] flex items-center justify-center text-[#CBD5E1] hover:bg-[#2B333E] cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>
          </div>

          {/* Afficheur BPM LCD FL Studio */}
          <div
            className="flex items-center bg-[#14181D] rounded border border-[#364150] h-7 px-1 gap-0.5"
            onMouseEnter={() => setHintText('Tempo du morceau en battements par minute (BPM)')}
          >
            <button
              type="button"
              onClick={() => onChangeBpm(Math.max(60, fx.bpm - 2))}
              className="w-5 h-5 rounded-xs hover:bg-[#2A323D] text-[#94A3B8] hover:text-white text-xs font-bold cursor-pointer"
            >
              −
            </button>
            <span className="px-1 font-mono-tabular text-[11px] font-extrabold text-[#FF8A1E]">
              {fx.bpm}
              <span className="text-[9px] text-[#8B9BB0] ml-0.5">BPM</span>
            </span>
            <button
              type="button"
              onClick={() => onChangeBpm(Math.min(165, fx.bpm + 2))}
              className="w-5 h-5 rounded-xs hover:bg-[#2A323D] text-[#94A3B8] hover:text-white text-xs font-bold cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* Zone centre : Les 4 fenêtres phares de FL Studio */}
        <div className="flex items-center bg-[#181C22] p-0.5 rounded-md border border-[#364150]">
          {[
            {
              id: 'channel_rack' as const,
              label: 'Channel Rack',
              icon: LayoutList,
              keyHint: 'F6',
              tip: 'Séquenceur à pas FL Studio : toutes vos pistes et rythmes (F6)',
            },
            {
              id: 'piano_roll' as const,
              label: 'Piano Roll',
              icon: Piano,
              keyHint: 'F7',
              tip: 'Éditeur de notes complet : clavier, accords, durée et vélocité (F7)',
            },
            {
              id: 'playlist' as const,
              label: 'Playlist',
              icon: Layers,
              keyHint: 'F5',
              tip: 'Arrangeur de morceau : assemblez vos Patterns mesure par mesure (F5)',
            },
            {
              id: 'mixer' as const,
              label: 'Mixeur',
              icon: Sliders,
              keyHint: 'F9',
              tip: 'Console de mixage FL : faders, VU-mètres et Rack d’effets (F9)',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeWindow === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveWindow(tab.id)}
                onMouseEnter={() => setHintText(tab.tip)}
                className={`h-7 px-2.5 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#364150] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] border border-[#FF8A1E]/70'
                    : 'text-[#94A3B8] hover:text-white border border-transparent'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#FF8A1E]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Zone droite : Fichiers .mid + Instrument actif + Annuler */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {onImportMidiFile && (
            <>
              <input
                ref={midiInputRef}
                type="file"
                accept=".mid,.midi,audio/midi,audio/x-midi"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  void onImportMidiFile(file).then((msg) => {
                    if (msg) setHintText(msg);
                  });
                }}
              />
              <button
                type="button"
                onClick={() => midiInputRef.current?.click()}
                onMouseEnter={() =>
                  setHintText('Ouvrir un fichier MIDI (.mid) directement dans le studio')
                }
                className="h-7 px-2 rounded bg-[#2B323D] hover:bg-[#364150] border border-[#3F4B5C] text-[11px] font-semibold text-[#7EE787] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                title="Importer un fichier MIDI (.mid)"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Importer .mid</span>
              </button>
            </>
          )}

          {onExportMidi && (
            <button
              type="button"
              onClick={() => {
                onExportMidi();
                setHintText('Fichier MIDI (.mid) téléchargé !');
              }}
              disabled={allEvents.length === 0}
              onMouseEnter={() =>
                setHintText('Télécharger ce morceau en fichier MIDI (.mid) pour FL Studio ou autre')
              }
              className={`h-7 px-2 rounded border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                allEvents.length > 0
                  ? 'bg-[#2B323D] hover:bg-[#364150] border-[#3F4B5C] text-[#4EA8DE] cursor-pointer'
                  : 'bg-[#1D2229] border-[#2C3440] text-[#556477] cursor-not-allowed'
              }`}
              title="Exporter en fichier MIDI (.mid)"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Exporter .mid</span>
            </button>
          )}

          {onOpenTablature && (
            <button
              type="button"
              onClick={() => onOpenTablature(activeInstrument)}
              onMouseEnter={() =>
                setHintText('Afficher, copier ou télécharger la tablature de chaque instrument')
              }
              className="h-7 px-2 rounded bg-[#2B323D] hover:bg-[#364150] border border-[#3F4B5C] text-[11px] font-semibold text-[#FFE0B2] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              title="Sortir la tablature"
            >
              <FileText className="w-3.5 h-3.5 text-[#FF8A1E]" />
              <span className="hidden sm:inline">Tablature</span>
            </button>
          )}

          <div className="flex items-center bg-[#181C22] rounded border border-[#364150] px-1.5 h-7 gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: getInstrumentById(activeInstrument).accentColor }}
            />
            <select
              value={activeInstrument}
              onChange={(e) => onSelectInstrument(e.target.value as InstrumentId)}
              aria-label="Instrument actif"
              className="bg-transparent text-[11px] font-bold text-[#E6EDF5] cursor-pointer focus:outline-none max-w-[120px]"
            >
              {channelIds.map((id) => {
                const cfg = getInstrumentById(id);
                return (
                  <option key={id} value={id} className="bg-[#232932] text-[#E6EDF5]">
                    {cfg.shortName}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            onMouseEnter={() => setHintText('Annuler la dernière modification MIDI (Ctrl+Z)')}
            className={`h-7 px-2 rounded border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              canUndo
                ? 'bg-[#2B323D] hover:bg-[#364150] border-[#3F4B5C] text-[#E6EDF5] cursor-pointer'
                : 'bg-[#1D2229] border-[#2C3440] text-[#556477] cursor-not-allowed'
            }`}
            title="Annuler (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Annuler</span>
          </button>
        </div>
      </div>

      {/* Barre d'indice FL Studio (Hint Panel ultra-lisible) */}
      <div className="shrink-0 h-6 px-3 bg-[#171B21] border-b border-[#2B333E] flex items-center justify-between gap-2 text-[10px]">
        <span className="text-[#AEBCCE] truncate">{hintText}</span>
        <span className="font-mono-tabular text-[#7E8FA5] shrink-0 hidden sm:inline">
          {chainSections ? 'SONG' : 'PAT'} · {activeSection}
          {activeRole ? ` (${activeRole})` : ''} · {scale.name}
        </span>
      </div>

      {/* Corps principal : Navigateur FL optionnel à gauche + Fenêtre active */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Navigateur FL Studio (Sons, Rythmes, Accords) */}
        {browserOpen && (
          <aside className="w-[220px] shrink-0 bg-[#1D2229] border-r border-[#343E4B] flex flex-col overflow-hidden z-20">
            <div className="px-2.5 py-1.5 bg-[#232932] border-b border-[#343E4B] flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#F1F5F9]">Navigateur FL</span>
              <button
                type="button"
                onClick={() => setBrowserOpen(false)}
                aria-label="Fermer le navigateur"
                className="p-0.5 text-[#8B9BB0] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Sous-onglets Navigateur */}
            <div className="grid grid-cols-3 bg-[#181C22] p-1 gap-0.5 border-b border-[#2D3540]">
              {[
                { id: 'instruments' as const, label: 'Sons' },
                { id: 'patterns' as const, label: 'Rythmes' },
                { id: 'chords' as const, label: 'Accords' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBrowserTab(t.id)}
                  className={`h-6 rounded-xs text-[10px] font-bold cursor-pointer transition-colors ${
                    browserTab === t.id
                      ? 'bg-[#364150] text-[#FF8A1E]'
                      : 'text-[#8B9BB0] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {browserTab === 'instruments' &&
                INSTRUMENT_CATEGORIES.map((cat) => {
                  const items = INSTRUMENTS.filter((i) => i.category === cat.id);
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="text-[10px] font-bold text-[#7E8FA5] px-1">
                        {cat.label}
                      </div>
                      <div className="space-y-0.5">
                        {items.map((inst) => {
                          const isCurrent = inst.id === activeInstrument;
                          return (
                            <button
                              key={inst.id}
                              type="button"
                              onClick={() => {
                                onSelectInstrument(inst.id);
                                setHintText(`Instrument sélectionné : ${inst.name}`);
                              }}
                              className={`w-full px-2 py-1 rounded text-left text-[11px] flex items-center gap-2 cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-[#323D4C] text-white font-bold'
                                  : 'hover:bg-[#272E38] text-[#CBD5E1]'
                              }`}
                            >
                              <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{ backgroundColor: inst.accentColor }}
                              />
                              <span className="truncate">{inst.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

              {browserTab === 'patterns' && (
                <div className="space-y-1.5">
                  <div className="text-[10px] text-[#8B9BB0] px-1">
                    Cliquer pour charger un modèle complet dans le studio :
                  </div>
                  {PRESET_GROOVES.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onLoadPreset(preset);
                        setHintText(`Modèle « ${preset.name} » chargé`);
                      }}
                      className="w-full text-left p-2 rounded bg-[#232A33] hover:bg-[#2E3846] border border-[#323C4A] cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] font-bold text-[#F1F5F9] flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-[#FF8A1E] shrink-0" />
                        <span className="truncate">{preset.name}</span>
                      </div>
                      <div className="text-[10px] text-[#8B9BB0] mt-0.5">{preset.style}</div>
                    </button>
                  ))}
                </div>
              )}

              {browserTab === 'chords' && (
                <div className="space-y-1.5">
                  <div className="text-[10px] text-[#8B9BB0] px-1">
                    Accords de la gamme{' '}
                    <strong className="text-[#7EE787]">
                      {formatScaleDisplayName(scale, noteNotation)}
                    </strong>{' '}
                    (clic = poser sur la piste) :
                  </div>
                  {scale.chords.map((chord, idx) => (
                    <button
                      key={chord.symbol}
                      type="button"
                      onClick={() => handleInsertBrowserChord(idx)}
                      className="w-full px-2.5 py-2 rounded bg-[#232A33] hover:bg-[#2F3B4A] border border-[#343F4E] flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <div className="text-left min-w-0">
                        <div className="text-xs font-extrabold text-[#7EE787]">
                          {getChordPrimaryLabel(chord, noteNotation)}{' '}
                          <span className="text-[10px] font-medium text-[#94A3B8]">
                            ({chord.roman})
                          </span>
                        </div>
                        <div className="text-[10px] text-[#CBD5E1] truncate">
                          {getChordSecondaryLabel(chord, noteNotation)} · {chord.frenchName}
                        </div>
                      </div>
                      <Music className="w-3.5 h-3.5 text-[#FF8A1E] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Fenêtre active FL Studio */}
        {activeWindow === 'channel_rack' && (
          <FlChannelRack
            channelIds={channelIds}
            activeInstrument={activeInstrument}
            activeSection={activeSection}
            scale={scale}
            events={sectionEvents}
            currentStep={currentStep}
            isPlaying={isPlaying}
            mutedTracks={mutedTracks}
            trackVolumes={trackVolumes}
            customSamples={customSamples}
            onSelectInstrument={onSelectInstrument}
            onOpenPianoRoll={(id) => {
              onSelectInstrument(id);
              setActiveWindow('piano_roll');
            }}
            onOpenTrackFx={(id) => {
              onSelectInstrument(id);
              setActiveWindow('mixer');
            }}
            onOpenAddInstrument={onOpenLibrary}
            onToggleMute={onToggleMute}
            onSoloTrack={onSoloTrack}
            onChangeVolume={onChangeVolume}
            onAddEvent={onAddEvent}
            onDeleteEvent={onDeleteEvent}
            onBatchUpdateEvents={onBatchUpdateEvents}
            onClearTrack={onClearTrack}
            onPreviewEvent={onPreviewEvent}
            onOpenTablature={onOpenTablature}
            onReassignTrackInstrument={onReassignTrackInstrument}
            onHint={setHintText}
          />
        )}

        {activeWindow === 'piano_roll' && (
          <FlPianoRoll
            activeInstrument={activeInstrument}
            activeSection={activeSection}
            scale={scale}
            noteNotation={noteNotation}
            events={sectionEvents}
            currentStep={currentStep}
            isPlaying={isPlaying}
            customSamples={customSamples}
            onAddEvent={onAddEvent}
            onUpdateEvent={onUpdateEvent}
            onDeleteEvent={onDeleteEvent}
            onBatchUpdateEvents={onBatchUpdateEvents}
            onClearTrack={onClearTrack}
            onPreviewEvent={onPreviewEvent}
            onHint={setHintText}
          />
        )}

        {activeWindow === 'playlist' && (
          <FlPlaylist
            sections={sections}
            sectionLabels={sectionLabels}
            sectionCounts={sectionCounts}
            arrangement={arrangement}
            activeSection={activeSection}
            playingSection={playingSection}
            playingOrderIdx={playingOrderIdx}
            chainSections={chainSections}
            isPlaying={isPlaying}
            currentStep={currentStep}
            bpm={fx.bpm}
            allEvents={allEvents}
            onSelectSection={onSelectSection}
            onAddSection={onAddSection}
            onDuplicateSection={onDuplicateSection}
            onDeleteSection={onDeleteSection}
            onSetSectionLabel={onSetSectionLabel}
            onChangeArrangement={onChangeArrangement}
            onEnsureChainEnabled={onEnsureChainEnabled}
            onOpenChannelRack={(sec) => {
              onSelectSection(sec);
              setActiveWindow('channel_rack');
            }}
            onHint={setHintText}
          />
        )}

        {activeWindow === 'mixer' && (
          <FlMixer
            channelIds={channelIds}
            activeInstrument={activeInstrument}
            events={sectionEvents}
            currentStep={currentStep}
            isPlaying={isPlaying}
            trackVolumes={trackVolumes}
            mutedTracks={mutedTracks}
            trackFx={trackFx}
            fx={fx}
            onSelectInstrument={onSelectInstrument}
            onChangeVolume={onChangeVolume}
            onToggleMute={onToggleMute}
            onSoloTrack={onSoloTrack}
            onChangeTrackFx={onChangeTrackFx}
            onChangeReverb={onChangeReverb}
            onChangeFilter={onChangeFilter}
            onResetVolumes={onResetVolumes}
            onToggleStyloGlide={onToggleStyloGlide}
            onToggleStyloVibrato={onToggleStyloVibrato}
            onHint={setHintText}
          />
        )}
      </div>
    </section>
  );
};
