import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Tone from 'tone';
import { getRedirectResult, onAuthStateChanged, User } from 'firebase/auth';
import { Cloud, RefreshCw, RotateCw, X } from 'lucide-react';
import { audioEngine, SampleStatusMap } from './audio/AudioEngine';
import { auth } from './firebase';
import {
  ARP_MODES,
  buildChordPinchPairs,
  CUSTOM_SAMPLE_SLOTS,
  DEFAULT_QUICK_SLOTS,
  DEFAULT_SECTIONS,
  DRUM_PADS,
  DRUM_SEQUENCER_LANES,
  formatNoteLabel,
  getChordPrimaryLabel,
  getChordSecondaryLabel,
  getInstrumentById,
  getMelodyPrimaryLabel,
  getNextSectionId,
  getScaleById,
  INSTRUMENTS,
  isValidSectionId,
  MELODY_DOUBLE_MODES,
  normalizeSectionsList,
  resolveMelodyDoubleNotes,
  SCALES,
  SLOT_CODES,
  STEP_REC_OPTIONS,
  TECHNO_PADS,
  TECHNO_SEQUENCER_LANES,
  transposeNote,
} from './data/musicTheory';
import {
  ActiveDisplayInfo,
  AppViewMode,
  ArpMode,
  ChordSlot,
  CustomSampleId,
  CustomSampleMeta,
  DrumPadId,
  FxState,
  InstrumentId,
  KeyboardLayout,
  LooperNoteEvent,
  MelodyDoubleMode,
  MelodySlot,
  NoteNotation,
  PresetGroove,
  SampleEffectPreset,
  SavedSong,
  SectionId,
  StepRecSpan,
  TechnoPadId,
  TrackFxSettings,
} from './types/music';
import {
  deleteStoredSample,
  loadAllStoredSamples,
  recordToMeta,
  saveStoredSample,
} from './utils/sampleStorage';
import { createSongId, loadSavedSongs, persistSavedSongs } from './utils/songStorage';
import { isMuteKeyEvent } from './utils/keyboardMap';
import { triggerBlobDownload } from './utils/wavExport';
import {
  buildImportedSongFromMapping,
  exportSongToMidiBlob,
  ParsedMidiPreview,
  parseMidiFilePreview,
} from './utils/midiFileCodec';
import { TopTransportDeck } from './components/TopTransportDeck';
import { InstrumentTrackDeck } from './components/InstrumentTrackDeck';
import { SequencerFxDeck } from './components/SequencerFxDeck';
import { PerformanceKeyboardDeck } from './components/PerformanceKeyboardDeck';
import { MidiEditorView } from './components/MidiEditorView';
import { KeyboardGuideModal } from './components/KeyboardGuideModal';
import { PresetGroovesModal } from './components/PresetGroovesModal';
import { OnboardingTour, TOUR_STORAGE_KEY } from './components/OnboardingTour';
import { AudioOutputModal } from './components/AudioOutputModal';
import { InstrumentLibraryModal } from './components/InstrumentLibraryModal';
import { DEFAULT_TRACK_FX, InstrumentFxModal } from './components/InstrumentFxModal';
import { MixerModal } from './components/MixerModal';
import { SongsExportModal } from './components/SongsExportModal';
import { SampleStudioModal } from './components/SampleStudioModal';
import { PocketLcdModal } from './components/PocketLcdModal';
import { TablatureModal } from './components/TablatureModal';
import { MidiImportPickerModal } from './components/MidiImportPickerModal';
import { GuidedGameBar } from './components/GuidedGameBar';
import { GuidedGameWorkspace } from './components/GuidedGameWorkspace';
import { AiCoachContextSnapshot, AiCoachDrawer } from './components/AiCoachDrawer';
import {
  getGameChapter,
  GUIDED_GAME_LESSONS,
  GUIDED_GAME_STORAGE_KEY,
  GameLessonId,
} from './data/guidedGameLessons';
import { PocketVisualPulse, STORY_HEROES } from './components/pocketLcdStory';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CloudSyncModal } from './components/CloudSyncModal';
import { DesktopStudioSidebar } from './components/DesktopStudioSidebar';
import { SongArrangerModal } from './components/SongArrangerModal';
import {
  deleteSongFromCloud,
  ensureUserProfile,
  fetchWorkspaceFromCloud,
  formatCloudErrorMessage,
  getSavedDeviceLabel,
  pushWorkspaceToCloud,
  RemoteWorkspaceSnapshot,
  saveSongToCloud,
  subscribeCloudSongs,
  subscribeCloudWorkspace,
  WorkspaceSyncPayload,
} from './utils/cloudSync';
import { decodeShareInputToWorkspace, extractShareToken } from './utils/shareLinkSync';
import { RealInstrumentBoard } from './components/RealInstrumentBoard';
import {
  extractArpeggioChordSymbol,
  getDefaultRealInstrumentView,
  midiToFrenchNote,
  noteNameToMidi,
  REAL_INSTRUMENT_MODE_KEY,
  RealInstrumentView,
} from './utils/realInstrumentGuide';

const STORAGE_KEY = 'klasynth_state_v2';

interface SavedSession {
  scaleId: string;
  keyboardLayout: KeyboardLayout;
  noteNotation?: NoteNotation;
  bpm: number;
  reverb: number;
  filter: number;
  quickSlots: InstrumentId[];
  trackVolumes?: Partial<Record<InstrumentId, number>>;
  trackFx?: Partial<Record<InstrumentId, TrackFxSettings>>;
  songName?: string;
  chainSections?: boolean;
  sections?: SectionId[];
  sectionLabels?: Partial<Record<SectionId, string>>;
  arrangement?: SectionId[];
  autoOpenLcdOnPlay?: boolean;
  events: LooperNoteEvent[];
}

function getEventSection(ev: Pick<LooperNoteEvent, 'section'>): SectionId {
  return ev.section ?? 'A';
}

function resolvePlaybackSequence(
  sectionsList: SectionId[],
  allEvents: LooperNoteEvent[],
  arrangementList: SectionId[],
  fallbackSection: SectionId
): SectionId[] {
  const validArr = arrangementList.filter((s) => sectionsList.includes(s));
  if (validArr.length > 0) return validArr;
  const nonEmpty = sectionsList.filter((s) =>
    allEvents.some((e) => getEventSection(e) === s)
  );
  if (nonEmpty.length > 0) return nonEmpty;
  return [sectionsList.includes(fallbackSection) ? fallbackSection : sectionsList[0] ?? 'A'];
}

function isValidInstrumentId(value: unknown): value is InstrumentId {
  return typeof value === 'string' && INSTRUMENTS.some((i) => i.id === value);
}

function loadSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (!parsed || typeof parsed !== 'object') return null;

    const validSlots =
      Array.isArray(parsed.quickSlots) &&
      parsed.quickSlots.length === 6 &&
      parsed.quickSlots.every(isValidInstrumentId)
        ? parsed.quickSlots
        : DEFAULT_QUICK_SLOTS;

    const parsedEvents = Array.isArray(parsed.events) ? parsed.events : [];
    const parsedArrangement = Array.isArray(parsed.arrangement)
      ? parsed.arrangement.filter((s): s is SectionId => isValidSectionId(s))
      : [];
    const parsedSections = normalizeSectionsList(
      Array.isArray(parsed.sections) ? parsed.sections : undefined,
      parsedEvents,
      parsedArrangement
    );
    const parsedSectionLabels: Partial<Record<SectionId, string>> = {};
    if (parsed.sectionLabels && typeof parsed.sectionLabels === 'object') {
      for (const [k, v] of Object.entries(parsed.sectionLabels)) {
        if (isValidSectionId(k) && typeof v === 'string' && v.trim().length > 0) {
          parsedSectionLabels[k] = v.trim().slice(0, 24);
        }
      }
    }

    return {
      scaleId: typeof parsed.scaleId === 'string' ? parsed.scaleId : 'a-minor',
      keyboardLayout: parsed.keyboardLayout === 'azerty' ? 'azerty' : 'qwerty',
      noteNotation: parsed.noteNotation === 'en' ? 'en' : 'fr',
      bpm: typeof parsed.bpm === 'number' ? parsed.bpm : 86,
      reverb: typeof parsed.reverb === 'number' ? parsed.reverb : 32,
      filter: typeof parsed.filter === 'number' ? parsed.filter : 100,
      quickSlots: validSlots,
      trackVolumes:
        parsed.trackVolumes && typeof parsed.trackVolumes === 'object'
          ? parsed.trackVolumes
          : {},
      trackFx:
        parsed.trackFx && typeof parsed.trackFx === 'object'
          ? parsed.trackFx
          : {},
      songName: typeof parsed.songName === 'string' ? parsed.songName : 'Ma boucle',
      chainSections: Boolean(parsed.chainSections),
      sections: parsedSections,
      sectionLabels: parsedSectionLabels,
      arrangement: parsedArrangement,
      autoOpenLcdOnPlay: parsed.autoOpenLcdOnPlay !== false,
      events: parsedEvents,
    };
  } catch {
    return null;
  }
}

const DRUM_COMBOS: Array<{ pads: DrumPadId[]; label: string }> = [
  { pads: ['kick', 'hihat'], label: 'Base rythme' },
  { pads: ['snare', 'clap'], label: 'Temps fort' },
  { pads: ['kick', 'tomLow'], label: 'Double basse' },
  { pads: ['hihat', 'openhat'], label: 'Charley double' },
  { pads: ['tomMid', 'tomLow'], label: 'Descente toms' },
  { pads: ['perc', 'clap'], label: 'Accent percu' },
];

const TECHNO_COMBOS: Array<{ pads: TechnoPadId[]; label: string }> = [
  { pads: ['kick909', 'hatoff'], label: 'Boum + Hat' },
  { pads: ['kick909', 'clap909'], label: 'Boum + Clap' },
  { pads: ['hardkick', 'rumble'], label: 'Hard + Rumble' },
  { pads: ['kick909', 'subbass'], label: 'Double Boum' },
  { pads: ['kick909', 'acidzap'], label: 'Acid Drop' },
  { pads: ['hardkick', 'ride909'], label: 'Club Ride' },
];

const SAMPLER_RATES = [1, 1.25, 1.5, 0.8, 0.62];

export default function App() {
  const saved = useMemo(() => loadSavedSession(), []);

  const [scaleId, setScaleId] = useState<string>(saved?.scaleId ?? 'a-minor');
  const [quickSlots, setQuickSlots] = useState<InstrumentId[]>(
    saved?.quickSlots ?? DEFAULT_QUICK_SLOTS
  );
  const [activeSlotIndex, setActiveSlotIndex] = useState<number>(0);
  const activeInstrument = quickSlots[activeSlotIndex] ?? 'piano';

  const [viewMode, setViewMode] = useState<AppViewMode>('play');
  const [arpMode, setArpMode] = useState<ArpMode>('off');
  const [melodyDoubleMode, setMelodyDoubleMode] = useState<MelodyDoubleMode>('off');
  const [samplerPlaybackRate, setSamplerPlaybackRate] = useState<number>(1);

  const [activeDrumLane, setActiveDrumLane] = useState<DrumPadId>('kick');
  const [activeTechnoLane, setActiveTechnoLane] = useState<TechnoPadId>('kick909');
  const [activeSampleLane, setActiveSampleLane] = useState<CustomSampleId>('sample_0');
  const [keyboardLayout, setKeyboardLayout] = useState<KeyboardLayout>(
    saved?.keyboardLayout ?? 'qwerty'
  );
  const [noteNotation, setNoteNotation] = useState<NoteNotation>(
    saved?.noteNotation ?? 'fr'
  );
  const [octaveShift, setOctaveShift] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);

  // Mode Sections dynamiques (A, B, C, D, E, F… illimitées) + Arrangeur de morceau
  // Toujours démarrer sur un nouveau morceau vierge ; les anciens morceaux restent accessibles dans « Mes morceaux »
  const [sections, setSections] = useState<SectionId[]>(() => [...DEFAULT_SECTIONS]);
  const [sectionLabels, setSectionLabels] = useState<Partial<Record<SectionId, string>>>({});
  const [arrangement, setArrangement] = useState<SectionId[]>([]);
  const [activeSection, setActiveSection] = useState<SectionId>('A');
  const [playingSection, setPlayingSection] = useState<SectionId>('A');
  const [playingOrderIdx, setPlayingOrderIdx] = useState<number>(0);
  const [chainSections, setChainSections] = useState<boolean>(false);
  const [arrangerOpen, setArrangerOpen] = useState<boolean>(false);

  // Mode Pas à pas (enregistrement calme sans défilement)
  const [stepRecActive, setStepRecActive] = useState<boolean>(false);
  const [stepRecSpan, setStepRecSpan] = useState<StepRecSpan>(2); // ½ temps (2 cases) par défaut

  const [events, setEvents] = useState<LooperNoteEvent[]>([]);
  const [undoStack, setUndoStack] = useState<
    Array<LooperNoteEvent[] | { events: LooperNoteEvent[]; cursorStep: number; section: SectionId }>
  >([]);
  const [mutedTracks, setMutedTracks] = useState<Partial<Record<InstrumentId, boolean>>>({});
  const [trackVolumes, setTrackVolumes] = useState<Partial<Record<InstrumentId, number>>>(
    saved?.trackVolumes ?? {}
  );
  const [trackFx, setTrackFx] = useState<Partial<Record<InstrumentId, TrackFxSettings>>>({});

  // Multi-song management & WAV export
  const [savedSongs, setSavedSongs] = useState<SavedSong[]>(() => loadSavedSongs());
  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [currentSongName, setCurrentSongName] = useState<string>('Nouveau morceau');
  const [isExportingWav, setIsExportingWav] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportError, setExportError] = useState<string>('');
  const cancelExportRef = useRef<(() => void) | null>(null);

  // Custom microphone / imported audio samples
  const [customSamples, setCustomSamples] = useState<Partial<Record<CustomSampleId, CustomSampleMeta>>>({});
  const customBlobsRef = useRef<Partial<Record<CustomSampleId, Blob>>>({});

  const [fx, setFx] = useState<FxState>({
    bpm: 100,
    reverb: 24,
    filter: 100,
    stutterActive: false,
    filterRiseActive: false,
    styloGlide: true,
    styloVibrato: true,
  });

  const [sampleStatus, setSampleStatus] = useState<SampleStatusMap>(audioEngine.getStatus());
  const [pressedCodes, setPressedCodes] = useState<Set<string>>(() => new Set());
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TOUR_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [mixerOpen, setMixerOpen] = useState<boolean>(false);
  const [audioOutputOpen, setAudioOutputOpen] = useState<boolean>(false);
  const [instrumentFxOpen, setInstrumentFxOpen] = useState<boolean>(false);
  const [songsModalOpen, setSongsModalOpen] = useState<boolean>(false);
  const [sampleStudioOpen, setSampleStudioOpen] = useState<boolean>(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState<boolean>(false);
  const [pocketLcdOpen, setPocketLcdOpen] = useState<boolean>(false);
  const [heroOverrideIndex, setHeroOverrideIndex] = useState<number | null>(null);
  const [autoOpenLcdOnPlay, setAutoOpenLcdOnPlay] = useState<boolean>(
    saved?.autoOpenLcdOnPlay ?? true
  );
  const [pocketVisualPulse, setPocketVisualPulse] = useState<PocketVisualPulse>({
    step: 0,
    section: 'A',
    hasKick: false,
    hasSnare: false,
    hasChord: false,
    hasMelody: false,
    hasSample: false,
    hasTechno: false,
    hasStylo: false,
    hasStrings: false,
    pitchNorm: 0.5,
    noteLabel: '',
    sampleLabel: '',
    triggerId: 0,
  });
  const [librarySlotTarget, setLibrarySlotTarget] = useState<number | null>(null);
  const [sequencerCursorStep, setSequencerCursorStep] = useState<number>(0);
  const [portraitDismissed, setPortraitDismissed] = useState<boolean>(false);
  const [isNarrowPortrait, setIsNarrowPortrait] = useState<boolean>(false);

  // Desktop Studio Sidebar & Cross-Device Cloud Sync (PC <-> Phone sans Google)
  const [cloudSyncOpen, setCloudSyncOpen] = useState<boolean>(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(true);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isEmailVerified, setIsEmailVerified] = useState<boolean>(false);
  const [deviceLabel, setDeviceLabel] = useState<string>(() => getSavedDeviceLabel());
  const [autoCloudSync, setAutoCloudSync] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [cloudSongs, setCloudSongs] = useState<SavedSong[]>([]);
  const [lastRemoteWorkspace, setLastRemoteWorkspace] = useState<RemoteWorkspaceSnapshot | null>(
    null
  );
  const [pendingRemoteWorkspace, setPendingRemoteWorkspace] =
    useState<RemoteWorkspaceSnapshot | null>(null);
  const lastPushedRevRef = useRef<number>(0);
  const lastPushedHashRef = useRef<string>('');
  const lastAppliedRemoteRevRef = useRef<number>(0);
  const profileReadyUidRef = useRef<string | null>(null);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);
  const applyWorkspacePayloadRef = useRef<
    ((payload: WorkspaceSyncPayload, subtitle?: string) => void) | null
  >(null);

  const [tablatureOpen, setTablatureOpen] = useState<boolean>(false);
  const [tablatureInstrument, setTablatureInstrument] = useState<InstrumentId>('piano');
  const [pendingMidiPreview, setPendingMidiPreview] = useState<ParsedMidiPreview | null>(null);

  // ---- Mode Vrai Instrument (Manche Guitare/Ukulélé, Kalimba, Piano, Basse + repères sur touches, Shift + G) ----
  const [realInstrumentOpen, setRealInstrumentOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(REAL_INSTRUMENT_MODE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [realInstrumentView, setRealInstrumentView] = useState<RealInstrumentView>(() =>
    getDefaultRealInstrumentView(saved?.quickSlots?.[0] ?? DEFAULT_QUICK_SLOTS[0])
  );
  const [hoveredGuideCue, setHoveredGuideCue] = useState<{
    notes: string[];
    chordSymbol: string | null;
  } | null>(null);
  const [directBoardFlash, setDirectBoardFlash] = useState<{ note: string; at: number } | null>(
    null
  );
  const directBoardTimerRef = useRef<number | null>(null);

  // ---- Mode Jeu progressif en 15 niveaux / 5 mélodies (raccourci Shift + J) ----
  const [completedGameIds, setCompletedGameIds] = useState<GameLessonId[]>(() => {
    try {
      const raw = localStorage.getItem(GUIDED_GAME_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as GameLessonId[]) : [];
    } catch {
      return [];
    }
  });
  const [gameOpen, setGameOpen] = useState<boolean>(false);
  const [gameIndex, setGameIndex] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(GUIDED_GAME_STORAGE_KEY);
      const done: string[] = raw ? JSON.parse(raw) : [];
      const firstTodo = GUIDED_GAME_LESSONS.findIndex((l) => !done.includes(l.id));
      return firstTodo >= 0 ? firstTodo : 0;
    } catch {
      return 0;
    }
  });
  const [gameStepProgress, setGameStepProgress] = useState<number>(0);
  const [gameJustCompleted, setGameJustCompleted] = useState<boolean>(false);
  const gameOpenRef = useRef<boolean>(false);
  const gameIndexRef = useRef<number>(0);
  const gameStepProgressRef = useRef<number>(0);
  const gameCompletedRef = useRef<GameLessonId[]>(completedGameIds);
  const gameUniqueChordsRef = useRef<Set<string>>(new Set());
  const gameMelodyHitsRef = useRef<number>(0);
  const gameArpDoneRef = useRef<boolean>(false);
  const gameOctaveDoneRef = useRef<boolean>(false);
  const gameDirectBoardHitsRef = useRef<number>(0);
  const gameExploredSoundRef = useRef<boolean>(false);
  const [aiCoachOpen, setAiCoachOpen] = useState<boolean>(false);
  const gameBaseSectionsCountRef = useRef<number>(2);
  const gameVisitedSectionsRef = useRef<Set<SectionId>>(new Set(['A']));
  const gameBaseEventCountRef = useRef<number>(0);
  const gameBaseBpmRef = useRef<number>(88);
  const gameBaseReverbRef = useRef<number>(32);
  const gameBaseFilterRef = useRef<number>(100);
  const gameBaseOctaveRef = useRef<number>(0);
  const gameBaseScaleRef = useRef<string>('c-major');
  const gameBaseSlotRef = useRef<number>(0);
  const gameCurrentChapterRef = useRef<number | null>(null);
  const gameChapterEventsRef = useRef<Partial<Record<number, LooperNoteEvent[]>>>({});
  const gameAdvanceTimerRef = useRef<number | null>(null);
  gameOpenRef.current = gameOpen;
  gameIndexRef.current = gameIndex;
  gameStepProgressRef.current = gameStepProgress;
  gameCompletedRef.current = completedGameIds;

  const anyOverlayOpen =
    librarySlotTarget !== null ||
    mixerOpen ||
    instrumentFxOpen ||
    songsModalOpen ||
    sampleStudioOpen ||
    guideOpen ||
    tourOpen ||
    audioOutputOpen ||
    presetMenuOpen ||
    pocketLcdOpen ||
    cloudSyncOpen ||
    arrangerOpen ||
    tablatureOpen ||
    pendingMidiPreview !== null;

  const scale = useMemo(() => getScaleById(scaleId), [scaleId]);

  const [activeDisplay, setActiveDisplay] = useState<ActiveDisplayInfo>({
    primary: 'Am',
    secondary: 'La Mineur · Prêt',
    instrumentName: 'Piano à queue',
    timestamp: 0,
  });

  // Refs for sample-accurate Tone.Transport clock & arpeggiator
  const eventsRef = useRef(events);
  const mutedRef = useRef(mutedTracks);
  const metroRef = useRef(metronomeOn);
  const currentStepRef = useRef(0);
  const isPlayingRef = useRef(isPlaying);
  const isRecordingRef = useRef(isRecording);
  const activeInstrumentRef = useRef(activeInstrument);
  const quickSlotsRef = useRef(quickSlots);
  const scaleRef = useRef(scale);
  const octaveRef = useRef(octaveShift);
  const arpModeRef = useRef(arpMode);
  const melodyDoubleModeRef = useRef(melodyDoubleMode);
  const samplerRateRef = useRef(samplerPlaybackRate);
  const customSamplesRef = useRef(customSamples);
  const heldChordsRef = useRef<ChordSlot[]>([]);
  const arpCounterRef = useRef(0);
  const lastArpTriggerAtRef = useRef(0);
  const lastStepArpChordCodeRef = useRef<string | null>(null);
  const writeStepRecordEventRef = useRef<
    ((ev: Omit<LooperNoteEvent, 'id' | 'step' | 'section'>) => void) | null
  >(null);
  const lastLiveDisplayRef = useRef(0);
  const repeatIdRef = useRef<number | null>(null);
  const pressTimersRef = useRef<Record<string, number>>({});
  const viewModeRef = useRef(viewMode);
  const anyOverlayOpenRef = useRef(anyOverlayOpen);
  const activeSlotIndexRef = useRef(activeSlotIndex);
  const sequencerCursorRef = useRef(sequencerCursorStep);
  const activeDrumLaneRef = useRef(activeDrumLane);
  const activeTechnoLaneRef = useRef(activeTechnoLane);
  const activeSampleLaneRef = useRef(activeSampleLane);
  const trackVolumesRef = useRef(trackVolumes);
  const scaleIdRef = useRef(scaleId);
  const bpmRef = useRef(fx.bpm);
  const sectionsRef = useRef<SectionId[]>(sections);
  const arrangementRef = useRef<SectionId[]>(arrangement);
  const activeSectionRef = useRef<SectionId>(activeSection);
  const playingSectionRef = useRef<SectionId>(playingSection);
  const playingOrderIdxRef = useRef<number>(playingOrderIdx);
  const chainSectionsRef = useRef<boolean>(chainSections);
  const stepRecActiveRef = useRef<boolean>(stepRecActive);
  const stepRecSpanRef = useRef<StepRecSpan>(stepRecSpan);
  const autoOpenLcdOnPlayRef = useRef<boolean>(autoOpenLcdOnPlay);
  const pocketLcdOpenRef = useRef<boolean>(pocketLcdOpen);
  const keyboardLayoutRef = useRef<KeyboardLayout>(keyboardLayout);
  const noteNotationRef = useRef<NoteNotation>(noteNotation);
  const visualTriggerIdRef = useRef<number>(0);
  const liveHoldTrackerRef = useRef<Map<string, { startedAt: number; eventId: string | null }>>(
    new Map()
  );
  const pendingReleaseCodesRef = useRef<Set<string>>(new Set());
  const shiftTapStartedAtRef = useRef<number | null>(null);

  eventsRef.current = events;
  mutedRef.current = mutedTracks;
  metroRef.current = metronomeOn;
  isPlayingRef.current = isPlaying;
  isRecordingRef.current = isRecording;
  activeInstrumentRef.current = activeInstrument;
  quickSlotsRef.current = quickSlots;
  scaleRef.current = scale;
  octaveRef.current = octaveShift;
  arpModeRef.current = arpMode;
  melodyDoubleModeRef.current = melodyDoubleMode;
  samplerRateRef.current = samplerPlaybackRate;
  customSamplesRef.current = customSamples;
  viewModeRef.current = viewMode;
  anyOverlayOpenRef.current = anyOverlayOpen;
  activeSlotIndexRef.current = activeSlotIndex;
  sequencerCursorRef.current = sequencerCursorStep;
  activeDrumLaneRef.current = activeDrumLane;
  activeTechnoLaneRef.current = activeTechnoLane;
  activeSampleLaneRef.current = activeSampleLane;
  keyboardLayoutRef.current = keyboardLayout;
  noteNotationRef.current = noteNotation;
  trackVolumesRef.current = trackVolumes;
  scaleIdRef.current = scaleId;
  bpmRef.current = fx.bpm;
  sectionsRef.current = sections;
  arrangementRef.current = arrangement;
  activeSectionRef.current = activeSection;
  playingSectionRef.current = playingSection;
  playingOrderIdxRef.current = playingOrderIdx;
  chainSectionsRef.current = chainSections;
  stepRecActiveRef.current = stepRecActive;
  stepRecSpanRef.current = stepRecSpan;
  autoOpenLcdOnPlayRef.current = autoOpenLcdOnPlay;
  pocketLcdOpenRef.current = pocketLcdOpen;

  const getTargetSection = useCallback((): SectionId => {
    return isPlayingRef.current && chainSectionsRef.current
      ? playingSectionRef.current
      : activeSectionRef.current;
  }, []);

  const flashDisplay = useCallback((primary: string, secondary: string) => {
    const now = Date.now();
    lastLiveDisplayRef.current = now;
    setActiveDisplay({
      primary,
      secondary,
      instrumentName: getInstrumentById(activeInstrumentRef.current).name,
      timestamp: now,
    });
  }, []);

  const closeAllOverlays = useCallback(() => {
    setLibrarySlotTarget(null);
    setMixerOpen(false);
    setInstrumentFxOpen(false);
    setSongsModalOpen(false);
    setSampleStudioOpen(false);
    setGuideOpen(false);
    setTourOpen(false);
    setAudioOutputOpen(false);
    setPresetMenuOpen(false);
    setPocketLcdOpen(false);
    setCloudSyncOpen(false);
    setArrangerOpen(false);
    setTablatureOpen(false);
    setPendingMidiPreview(null);
  }, []);

  const handleCloseTour = useCallback(() => {
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
    setTourOpen(false);
  }, []);

  const handleRestartTour = useCallback(() => {
    closeAllOverlays();
    setViewMode('play');
    setTourOpen(true);
  }, [closeAllOverlays]);

  // Débloquer l'audio WebAudio dès le tout premier clic ou touche sur PC/mobile
  useEffect(() => {
    const unlockAudio = () => {
      if (!audioEngine.isReady()) {
        void audioEngine.ensureStarted();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Preload active 6 favorite instruments + any instruments present in the saved loop + custom IndexedDB samples
  useEffect(() => {
    const initialSet = new Set<InstrumentId>(quickSlots);
    events.forEach((ev) => initialSet.add(ev.instrument));
    audioEngine.preloadInstruments(Array.from(initialSet));
    const unsub = audioEngine.subscribeStatus(setSampleStatus);

    // Sync persisted track volumes & per-instrument FX
    (Object.entries(trackVolumes) as Array<[InstrumentId, number]>).forEach(([id, vol]) => {
      if (typeof vol === 'number') audioEngine.setTrackVolume(id, vol);
    });
    (Object.entries(trackFx) as Array<[InstrumentId, TrackFxSettings]>).forEach(([id, tfx]) => {
      if (tfx && typeof tfx === 'object') audioEngine.setTrackFx(id, tfx);
    });

    // Hydrate user's custom recorded/imported sound effects from IndexedDB
    void loadAllStoredSamples().then(async (records) => {
      const nextMeta: Partial<Record<CustomSampleId, CustomSampleMeta>> = {};
      for (const rec of records) {
        try {
          await audioEngine.loadCustomSampleFromBlob(rec.id, rec.blob);
          customBlobsRef.current[rec.id] = rec.blob;
          nextMeta[rec.id] = recordToMeta(rec);
        } catch {
          // Ignore corrupted sample
        }
      }
      if (Object.keys(nextMeta).length > 0) {
        setCustomSamples(nextMeta);
      }
    });

    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioEngine.loadInstrument(activeInstrument);
  }, [activeInstrument]);

  useEffect(() => {
    const checkOrientation = () => {
      setIsNarrowPortrait(window.innerWidth < 640 && window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  // Persist user preferences, quick slots, volumes, per-track FX & active loop in localStorage
  useEffect(() => {
    try {
      const payload: SavedSession = {
        scaleId,
        keyboardLayout,
        noteNotation,
        bpm: fx.bpm,
        reverb: fx.reverb,
        filter: fx.filter,
        quickSlots,
        trackVolumes,
        trackFx,
        songName: currentSongName,
        chainSections,
        sections,
        sectionLabels,
        arrangement,
        autoOpenLcdOnPlay,
        events,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    scaleId,
    keyboardLayout,
    noteNotation,
    fx.bpm,
    fx.reverb,
    fx.filter,
    quickSlots,
    trackVolumes,
    trackFx,
    currentSongName,
    chainSections,
    sections,
    sectionLabels,
    arrangement,
    autoOpenLcdOnPlay,
    events,
  ]);

  useEffect(() => {
    audioEngine.setBpm(fx.bpm);
  }, [fx.bpm]);

  useEffect(() => {
    audioEngine.setReverb(fx.reverb);
  }, [fx.reverb]);

  useEffect(() => {
    audioEngine.setFilter(fx.filter);
  }, [fx.filter]);

  useEffect(() => {
    audioEngine.setStyloGlide(fx.styloGlide);
  }, [fx.styloGlide]);

  useEffect(() => {
    audioEngine.setStyloVibrato(fx.styloVibrato);
  }, [fx.styloVibrato]);

  // Release any stuck held notes, arpeggios, or live punch FX if browser loses focus
  useEffect(() => {
    const onBlur = () => {
      heldChordsRef.current = [];
      audioEngine.releaseAllLive();
      audioEngine.setStutter(false);
      audioEngine.setFilterRise(false);
      setFx((prev) =>
        prev.stutterActive || prev.filterRiseActive
          ? { ...prev, stutterActive: false, filterRiseActive: false }
          : prev
      );
      setPressedCodes(new Set());
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);

  const setCodePressed = useCallback((code: string, pressed: boolean) => {
    setPressedCodes((prev) => {
      const has = prev.has(code);
      if (pressed && has) return prev;
      if (!pressed && !has) return prev;
      const next = new Set(prev);
      if (pressed) next.add(code);
      else next.delete(code);
      return next;
    });
  }, []);

  const flashCode = useCallback(
    (code: string, durationMs = 150) => {
      setCodePressed(code, true);
      if (pressTimersRef.current[code]) {
        window.clearTimeout(pressTimersRef.current[code]);
      }
      pressTimersRef.current[code] = window.setTimeout(() => {
        setCodePressed(code, false);
      }, durationMs);
    },
    [setCodePressed]
  );

  const msToMusicalDuration = useCallback((heldMs: number): string => {
    const stepMs = 60000 / Math.max(60, bpmRef.current) / 4; // durée d'un 16e de temps
    if (heldMs <= 115) return '32n';
    if (heldMs <= stepMs * 1.45) return '16n';
    if (heldMs <= stepMs * 2.8) return '8n';
    if (heldMs <= stepMs * 5.2) return '4n';
    if (heldMs <= stepMs * 9.5) return '2n';
    return '1n';
  }, []);

  const recordEventIfArmed = useCallback(
    (ev: Omit<LooperNoteEvent, 'id'>): string | null => {
      if (!isRecordingRef.current || !isPlayingRef.current) return null;
      const step = currentStepRef.current;
      const targetSection = ev.section ?? getTargetSection();
      const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setEvents((prev) => {
        const exists = prev.some(
          (item) =>
            getEventSection(item) === targetSection &&
            item.step === step &&
            item.instrument === ev.instrument &&
            item.label === ev.label &&
            item.notes[0] === ev.notes[0]
        );
        if (exists) return prev;

        setUndoStack((stack) => [...stack.slice(-24), prev]);

        const filtered =
          ev.type === 'chord'
            ? prev.filter(
                (item) =>
                  !(
                    getEventSection(item) === targetSection &&
                    item.step === step &&
                    item.instrument === ev.instrument &&
                    item.type === 'chord'
                  )
              )
            : prev;

        return [
          ...filtered,
          {
            ...ev,
            section: targetSection,
            step,
            id: newId,
          },
        ];
      });

      return newId;
    },
    [getTargetSection]
  );

  const updateRecordedHoldDuration = useCallback(
    (code: string) => {
      const tracked = liveHoldTrackerRef.current.get(code);
      if (!tracked) return;
      liveHoldTrackerRef.current.delete(code);
      if (!tracked.eventId) return;

      const heldMs = performance.now() - tracked.startedAt;
      const finalDuration = msToMusicalDuration(heldMs);
      if (finalDuration === '32n') return;

      const targetId = tracked.eventId;
      setEvents((prev) =>
        prev.map((ev) => (ev.id === targetId ? { ...ev, duration: finalDuration } : ev))
      );
    },
    [msToMusicalDuration]
  );

  const playLooperEvent = useCallback((ev: LooperNoteEvent, time?: number) => {
    if (ev.type === 'drum') {
      audioEngine.triggerDrum(ev.notes[0] as DrumPadId, time);
    } else if (ev.type === 'techno') {
      audioEngine.triggerTechno(ev.notes[0] as TechnoPadId, time);
    } else if (ev.type === 'sample') {
      const slotId = ev.notes[0] as CustomSampleId;
      const rate = ev.notes[1] ? Number(ev.notes[1]) || 1 : 1;
      const meta = customSamplesRef.current[slotId];
      audioEngine.triggerCustomSample(slotId, time, rate, {
        gain: meta?.gain,
        pitch: meta?.pitch,
        effect: meta?.effect,
      });
    } else if (ev.type === 'chord') {
      audioEngine.triggerChord(
        ev.instrument,
        ev.notes,
        ev.duration || '2n',
        time,
        ev.velocity ?? 0.78,
        false
      );
    } else if (ev.notes.length > 1) {
      audioEngine.triggerChord(
        ev.instrument,
        ev.notes,
        ev.duration || '8n',
        time,
        ev.velocity ?? 0.82,
        false
      );
    } else {
      audioEngine.triggerNote(
        ev.instrument,
        ev.notes[0],
        ev.duration || '8n',
        time,
        ev.velocity ?? 0.82,
        false
      );
    }
  }, []);

  // Arpeggiator / Auto-Rhythm step trigger (works in Live Rec AND calmly in Mode Pas à pas!)
  const triggerArpStep = useCallback(
    (chord: ChordSlot) => {
      const inst = activeInstrumentRef.current;
      if (inst === 'drums' || inst === 'techno_kick' || inst === 'sampler') return;
      const mode = arpModeRef.current;
      if (mode === 'off') return;

      lastArpTriggerAtRef.current = performance.now();
      const inStepRec = stepRecActiveRef.current && !isPlayingRef.current;
      const cfg = getInstrumentById(inst);
      const rawNotes = inst === 'ukulele' ? chord.ukuleleNotes : chord.notes;
      const notes = cfg.octaveOffset
        ? rawNotes.map((n) => transposeNote(n, cfg.octaveOffset!))
        : rawNotes;

      if (mode === 'pulse') {
        audioEngine.triggerChord(inst, notes, '8n', undefined, 0.76, false);
        const pulseEvent: Omit<LooperNoteEvent, 'id' | 'step' | 'section'> = {
          instrument: inst,
          type: 'chord',
          notes,
          label: chord.symbol,
          fullLabel: `${chord.symbol} — ${chord.frenchName}`,
          duration: '8n',
          velocity: 0.76,
        };
        if (inStepRec) {
          writeStepRecordEventRef.current?.(pulseEvent);
        } else {
          recordEventIfArmed({
            step: currentStepRef.current,
            ...pulseEvent,
          });
        }
        return;
      }

      if (mode === 'pinch') {
        const pairs = buildChordPinchPairs(notes);
        const pair = pairs[arpCounterRef.current % pairs.length];
        arpCounterRef.current += 1;
        if (pair.length > 1) {
          audioEngine.triggerChord(inst, pair, '8n', undefined, 0.8, false);
        } else if (pair[0]) {
          audioEngine.triggerNote(inst, pair[0], '8n', undefined, 0.82, false);
        }
        const pairLabel = pair.map((n) => n.replace(/[0-9]/g, '')).join('+');
        const pinchEvent: Omit<LooperNoteEvent, 'id' | 'step' | 'section'> = {
          instrument: inst,
          type: 'note',
          notes: pair,
          label: pairLabel,
          fullLabel: `${pair.join('+')} · Arpège ${chord.symbol}`,
          duration: '8n',
          velocity: 0.8,
        };
        if (inStepRec) {
          writeStepRecordEventRef.current?.(pinchEvent);
        } else {
          recordEventIfArmed({
            step: currentStepRef.current,
            ...pinchEvent,
          });
        }
        return;
      }

      const seq =
        mode === 'updown' && notes.length > 2
          ? [...notes, ...notes.slice(1, -1).reverse()]
          : notes;

      const note = seq[arpCounterRef.current % seq.length];
      arpCounterRef.current += 1;
      audioEngine.triggerNote(inst, note, '8n', undefined, 0.82, false);
      const arpEvent: Omit<LooperNoteEvent, 'id' | 'step' | 'section'> = {
        instrument: inst,
        type: 'note',
        notes: [note],
        label: note.replace(/[0-9]/g, ''),
        fullLabel: `${note} · Arpège ${chord.symbol}`,
        duration: '8n',
        velocity: 0.82,
      };
      if (inStepRec) {
        writeStepRecordEventRef.current?.(arpEvent);
      } else {
        recordEventIfArmed({
          step: currentStepRef.current,
          ...arpEvent,
        });
      }
    },
    [recordEventIfArmed]
  );

  // Run arpeggiator clock synced to BPM whenever arpMode !== 'off' (exact elapsed timing prevents double-triggers on short taps)
  useEffect(() => {
    if (arpMode === 'off') {
      heldChordsRef.current = [];
      lastStepArpChordCodeRef.current = null;
      return;
    }
    const timer = window.setInterval(() => {
      const held = heldChordsRef.current;
      if (held.length === 0) return;
      const inStepRec = stepRecActiveRef.current && !isPlayingRef.current;
      const beatMs = 60000 / bpmRef.current;
      const intervalMs = inStepRec
        ? stepRecSpanRef.current === 1
          ? Math.max(120, Math.round(beatMs / 4))
          : stepRecSpanRef.current === 2
            ? Math.max(130, Math.round(beatMs / 2))
            : Math.max(180, Math.round(beatMs))
        : Math.max(95, Math.round(beatMs / 2));

      if (performance.now() - lastArpTriggerAtRef.current < intervalMs - 8) return;
      const activeChord = held[held.length - 1];
      triggerArpStep(activeChord);
    }, 24);

    return () => window.clearInterval(timer);
  }, [arpMode, fx.bpm, triggerArpStep]);

  const startTransport = useCallback(async () => {
    await audioEngine.ensureStarted();
    audioEngine.setBpm(fx.bpm);
    audioEngine.setReverb(fx.reverb);
    audioEngine.setFilter(fx.filter);
    audioEngine.setStyloGlide(fx.styloGlide);
    audioEngine.setStyloVibrato(fx.styloVibrato);

    if (repeatIdRef.current !== null) {
      Tone.getTransport().clear(repeatIdRef.current);
      repeatIdRef.current = null;
    }

    let stepCounter = 0;
    let activeBarSection: SectionId = activeSectionRef.current;
    let activeOrderIdx = 0;
    currentStepRef.current = 0;
    playingSectionRef.current = activeBarSection;
    playingOrderIdxRef.current = 0;
    setPlayingSection(activeBarSection);
    setPlayingOrderIdx(0);

    repeatIdRef.current = Tone.getTransport().scheduleRepeat((time) => {
      const step = stepCounter % 16;
      const barIndex = Math.floor(stepCounter / 16);
      stepCounter += 1;
      currentStepRef.current = step;

      if (step === 0) {
        if (chainSectionsRef.current) {
          const seq = resolvePlaybackSequence(
            sectionsRef.current,
            eventsRef.current,
            arrangementRef.current,
            activeSectionRef.current
          );
          activeOrderIdx = barIndex % seq.length;
          activeBarSection = seq[activeOrderIdx];
        } else {
          activeBarSection = activeSectionRef.current;
          activeOrderIdx = 0;
        }
      } else if (!chainSectionsRef.current) {
        activeBarSection = activeSectionRef.current;
        activeOrderIdx = 0;
      }

      playingSectionRef.current = activeBarSection;
      playingOrderIdxRef.current = activeOrderIdx;

      if (metroRef.current && step % 4 === 0) {
        audioEngine.triggerMetronome(step === 0, time);
      }

      const stepEvents = eventsRef.current.filter(
        (e) => e.step === step && getEventSection(e) === activeBarSection && !mutedRef.current[e.instrument]
      );
      const lcdActive = pocketLcdOpenRef.current;
      let chordDisplayEvent: LooperNoteEvent | null = null;
      let hasKick = false;
      let hasSnare = false;
      let hasChord = false;
      let hasMelody = false;
      let hasSample = false;
      let hasTechno = false;
      let hasStylo = false;
      let hasStrings = false;
      let pitchNoteStr: string | null = null;
      let pulseLabel = '';
      let sampleLabel = '';

      // Deduplicate accidental stacked duplicates on the same step & micro-stagger simultaneous instruments
      // (imperceptible 0..7.5ms spread slashes phase-aligned peak transients by 4–6 dB across stacked tracks!)
      const seenEventKeys = new Set<string>();
      const instrumentOffsets = new Map<InstrumentId, number>();
      let melodicSlotCount = 0;

      for (const ev of stepEvents) {
        const dedupKey = `${ev.instrument}|${ev.type}|${ev.notes.join(',')}`;
        if (seenEventKeys.has(dedupKey)) continue;
        seenEventKeys.add(dedupKey);

        let staggerSec = instrumentOffsets.get(ev.instrument);
        if (staggerSec === undefined) {
          if (ev.type === 'drum' || ev.type === 'techno') {
            staggerSec = 0;
          } else if (ev.instrument === 'synth_bass' || ev.instrument === 'cello' || ev.instrument === 'trombone') {
            staggerSec = 0.001;
          } else {
            melodicSlotCount += 1;
            staggerSec = Math.min(0.0075, melodicSlotCount * 0.0015);
          }
          instrumentOffsets.set(ev.instrument, staggerSec);
        }

        playLooperEvent(ev, time + staggerSec);

        if (ev.type === 'chord') {
          chordDisplayEvent = ev;
        }

        if (lcdActive) {
          if (
            ev.instrument === 'stylophone' ||
            ev.instrument === 'synth_lead' ||
            ev.instrument === 'synth_square' ||
            ev.instrument === 'synth_brass'
          ) {
            hasStylo = true;
          }
          if (
            ev.instrument === 'violin' ||
            ev.instrument === 'strings' ||
            ev.instrument === 'cello' ||
            ev.instrument === 'harp' ||
            ev.instrument === 'choir'
          ) {
            hasStrings = true;
          }

          if (ev.type === 'drum') {
            const pad = ev.notes[0];
            if (pad === 'kick' || pad === 'tomLow') hasKick = true;
            else hasSnare = true;
            if (!pulseLabel) pulseLabel = ev.label;
          } else if (ev.type === 'techno') {
            hasTechno = true;
            const pad = ev.notes[0];
            if (pad === 'kick909' || pad === 'hardkick' || pad === 'subbass' || pad === 'rumble') {
              hasKick = true;
            } else {
              hasSnare = true;
            }
            if (!pulseLabel) pulseLabel = ev.label;
          } else if (ev.type === 'sample') {
            hasSample = true;
            sampleLabel = ev.label;
            pulseLabel = ev.label;
          } else if (ev.type === 'chord') {
            hasChord = true;
            if (!pitchNoteStr && ev.notes[0]) pitchNoteStr = ev.notes[0];
            if (!hasMelody) pulseLabel = ev.label;
          } else if (ev.type === 'note') {
            hasMelody = true;
            if (ev.notes[0]) pitchNoteStr = ev.notes[0];
            pulseLabel = ev.label;
          }
        }
      }

      let pulseSnapshot: PocketVisualPulse | null = null;
      if (lcdActive) {
        // Même sur un morceau 100% mélodique (sans batterie), donner un rebond propre sur les 4 temps
        if (!hasKick && step % 4 === 0) {
          const songHasPerc = eventsRef.current.some(
            (e) => (e.type === 'drum' || e.type === 'techno') && !mutedRef.current[e.instrument]
          );
          if (!songHasPerc && eventsRef.current.length > 0) {
            hasKick = true;
          }
        }

        let pitchNorm = 0.5;
        if (pitchNoteStr) {
          try {
            const midi = Tone.Frequency(pitchNoteStr).toMidi();
            pitchNorm = Math.max(0, Math.min(1, (midi - 48) / 36));
          } catch {
            pitchNorm = 0.5;
          }
        }

        visualTriggerIdRef.current += 1;
        pulseSnapshot = {
          step,
          section: activeBarSection,
          hasKick,
          hasSnare,
          hasChord,
          hasMelody,
          hasSample,
          hasTechno,
          hasStylo,
          hasStrings,
          pitchNorm,
          noteLabel: pulseLabel,
          sampleLabel,
          triggerId: visualTriggerIdRef.current,
        };
      }

      const drawSection = activeBarSection;
      const drawOrderIdx = activeOrderIdx;
      const drawChordEvent = chordDisplayEvent;
      const drawPulse = pulseSnapshot;
      Tone.getDraw().schedule(() => {
        setCurrentStep(step);
        setPlayingSection(drawSection);
        setPlayingOrderIdx(drawOrderIdx);
        if (drawPulse && pocketLcdOpenRef.current) {
          setPocketVisualPulse(drawPulse);
        }
        if (drawChordEvent && Date.now() - lastLiveDisplayRef.current > 700) {
          setActiveDisplay({
            primary: drawChordEvent.label,
            secondary: drawChordEvent.fullLabel,
            instrumentName: getInstrumentById(drawChordEvent.instrument).name,
            timestamp: Date.now(),
          });
        }
      }, time);
    }, '16n');

    Tone.getTransport().start('+0.06');
    setIsPlaying(true);
  }, [fx.bpm, fx.reverb, fx.filter, fx.styloGlide, fx.styloVibrato, playLooperEvent]);

  const stopTransport = useCallback(() => {
    if (audioEngine.isContextConfigured() || isPlayingRef.current || repeatIdRef.current !== null) {
      try {
        Tone.getTransport().stop();
        if (repeatIdRef.current !== null) {
          Tone.getTransport().clear(repeatIdRef.current);
          repeatIdRef.current = null;
        }
      } catch {
        // Ignore if transport not yet started
      }
    }
    audioEngine.stopAllSounds();
    setIsPlaying(false);
    setIsRecording(false);
    setPocketLcdOpen(false);
    setCurrentStep(0);
    currentStepRef.current = 0;
    playingOrderIdxRef.current = 0;
    setPlayingOrderIdx(0);
    playingSectionRef.current = activeSectionRef.current;
    setPlayingSection(activeSectionRef.current);
  }, []);

  useEffect(() => {
    return () => {
      if (audioEngine.isContextConfigured() || repeatIdRef.current !== null) {
        try {
          Tone.getTransport().stop();
          if (repeatIdRef.current !== null) {
            Tone.getTransport().clear(repeatIdRef.current);
          }
        } catch {
          // Ignore
        }
      }
      audioEngine.releaseAllLive();
    };
  }, []);

  const handleOpenPocketLcd = useCallback(() => {
    closeAllOverlays();
    setPocketLcdOpen(true);
    if (!isPlayingRef.current && eventsRef.current.length > 0) {
      void startTransport();
    }
  }, [closeAllOverlays, startTransport]);

  const handleTogglePlay = useCallback(() => {
    if (isExportingWav) return;
    if (isPlayingRef.current) {
      stopTransport();
    } else {
      if (eventsRef.current.length === 0 && !metroRef.current) {
        flashDisplay(
          'Grille vide',
          'Ouvrez un morceau dans Mes morceaux ou ajoutez un rythme'
        );
      }
      if (
        autoOpenLcdOnPlayRef.current &&
        eventsRef.current.length > 0 &&
        !stepRecActiveRef.current
      ) {
        setPocketLcdOpen(true);
      }
      void startTransport();
    }
  }, [flashDisplay, isExportingWav, startTransport, stopTransport]);

  const handleToggleRec = useCallback(() => {
    if (isExportingWav) return;
    if (stepRecActiveRef.current) {
      setStepRecActive(false);
      stepRecActiveRef.current = false;
    }
    if (!isPlayingRef.current) {
      setIsRecording(true);
      void startTransport();
    } else {
      setIsRecording((prev) => !prev);
    }
  }, [isExportingWav, startTransport]);

  // ---- Mode Pas à pas (enregistrement calme sans défilement) ----
  const advanceStepRecCursor = useCallback(
    (fromStep: number, fromSec: SectionId, span: StepRecSpan, label: string) => {
      const rawNext = fromStep + span;
      if (rawNext < 16) {
        setSequencerCursorStep(rawNext);
        sequencerCursorRef.current = rawNext;
        return;
      }
      const curSections = sectionsRef.current;
      const secIdx = curSections.indexOf(fromSec);
      if (secIdx >= 0 && secIdx < curSections.length - 1) {
        const nextSec = curSections[secIdx + 1];
        setActiveSection(nextSec);
        activeSectionRef.current = nextSec;
        setPlayingSection(nextSec);
        playingSectionRef.current = nextSec;
        setSequencerCursorStep(0);
        sequencerCursorRef.current = 0;
        flashDisplay(`${label} → Sec. ${nextSec}`, 'Suite sur la section suivante (case 1)');
      } else if (curSections.length < 64) {
        const nextSec = getNextSectionId(curSections);
        const updatedSections = [...curSections, nextSec];
        setSections(updatedSections);
        sectionsRef.current = updatedSections;
        setActiveSection(nextSec);
        activeSectionRef.current = nextSec;
        setPlayingSection(nextSec);
        playingSectionRef.current = nextSec;
        setChainSections(true);
        chainSectionsRef.current = true;
        setSequencerCursorStep(0);
        sequencerCursorRef.current = 0;
        flashDisplay(`${label} → Sec. ${nextSec}`, 'Nouvelle section créée automatiquement');
      } else {
        const wrapped = rawNext % 16;
        setSequencerCursorStep(wrapped);
        sequencerCursorRef.current = wrapped;
        flashDisplay(`${label} → Case ${wrapped + 1}`, 'Limite maximale de 64 sections atteinte');
      }
    },
    [flashDisplay]
  );

  const writeStepRecordEvent = useCallback(
    (ev: Omit<LooperNoteEvent, 'id' | 'step' | 'section'>) => {
      const step = sequencerCursorRef.current;
      const sec = activeSectionRef.current;
      const span = stepRecSpanRef.current;
      const opt = STEP_REC_OPTIONS.find((o) => o.span === span) ?? STEP_REC_OPTIONS[1];
      const duration =
        ev.type === 'drum' || ev.type === 'techno'
          ? '16n'
          : ev.type === 'sample'
            ? '4n'
            : opt.duration;
      const newId = `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setEvents((prev) => {
        setUndoStack((stack) => [
          ...stack.slice(-24),
          { events: prev, cursorStep: step, section: sec },
        ]);

        const cleaned =
          ev.type === 'note' || ev.type === 'chord'
            ? prev.filter(
                (item) =>
                  !(
                    getEventSection(item) === sec &&
                    item.step === step &&
                    item.instrument === ev.instrument
                  )
              )
            : prev.filter(
                (item) =>
                  !(
                    getEventSection(item) === sec &&
                    item.step === step &&
                    item.instrument === ev.instrument &&
                    item.notes[0] === ev.notes[0]
                  )
              );

        return [
          ...cleaned,
          {
            ...ev,
            id: newId,
            section: sec,
            step,
            duration,
          },
        ];
      });

      if (sec !== 'A' && !chainSectionsRef.current) {
        setChainSections(true);
        chainSectionsRef.current = true;
      }

      advanceStepRecCursor(step, sec, span, ev.label);
    },
    [advanceStepRecCursor]
  );
  writeStepRecordEventRef.current = writeStepRecordEvent;

  const writeStepRecordBatch = useCallback(
    (
      batch: Array<Omit<LooperNoteEvent, 'id' | 'step' | 'section'>>,
      displayLabel: string
    ) => {
      if (batch.length === 0) return;
      const step = sequencerCursorRef.current;
      const sec = activeSectionRef.current;
      const span = stepRecSpanRef.current;
      const opt = STEP_REC_OPTIONS.find((o) => o.span === span) ?? STEP_REC_OPTIONS[1];
      const baseTs = Date.now();

      setEvents((prev) => {
        setUndoStack((stack) => [
          ...stack.slice(-24),
          { events: prev, cursorStep: step, section: sec },
        ]);

        let cleaned = prev;
        const created: LooperNoteEvent[] = [];

        batch.forEach((ev, idx) => {
          const duration =
            ev.type === 'drum' || ev.type === 'techno'
              ? '16n'
              : ev.type === 'sample'
                ? '4n'
                : opt.duration;

          cleaned =
            ev.type === 'note' || ev.type === 'chord'
              ? cleaned.filter(
                  (item) =>
                    !(
                      getEventSection(item) === sec &&
                      item.step === step &&
                      item.instrument === ev.instrument
                    )
                )
              : cleaned.filter(
                  (item) =>
                    !(
                      getEventSection(item) === sec &&
                      item.step === step &&
                      item.instrument === ev.instrument &&
                      item.notes[0] === ev.notes[0]
                    )
                );

          created.push({
            ...ev,
            id: `step-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            section: sec,
            step,
            duration,
          });
        });

        return [...cleaned, ...created];
      });

      if (sec !== 'A' && !chainSectionsRef.current) {
        setChainSections(true);
        chainSectionsRef.current = true;
      }

      advanceStepRecCursor(step, sec, span, displayLabel);
    },
    [advanceStepRecCursor]
  );

  const handleStepRecRest = useCallback(() => {
    const step = sequencerCursorRef.current;
    const sec = activeSectionRef.current;
    const span = stepRecSpanRef.current;
    const opt = STEP_REC_OPTIONS.find((o) => o.span === span) ?? STEP_REC_OPTIONS[1];

    setUndoStack((stack) => [
      ...stack.slice(-24),
      { events: eventsRef.current, cursorStep: step, section: sec },
    ]);
    advanceStepRecCursor(step, sec, span, 'Silence');
    flashDisplay('Silence', `+${opt.shortLabel} (cases vides sautées)`);
  }, [advanceStepRecCursor, flashDisplay]);

  const handleToggleStepRec = useCallback(() => {
    lastStepArpChordCodeRef.current = null;
    setStepRecActive((prev) => {
      const next = !prev;
      stepRecActiveRef.current = next;
      if (next) {
        stopTransport();
        const opt =
          STEP_REC_OPTIONS.find((o) => o.span === stepRecSpanRef.current) ?? STEP_REC_OPTIONS[1];
        flashDisplay('Pas à pas', `Case ${sequencerCursorRef.current + 1} · ${opt.label}`);
      } else {
        flashDisplay('Direct', 'Mode Pas à pas désactivé');
      }
      return next;
    });
  }, [flashDisplay, stopTransport]);

  const handleChangeStepRecSpan = useCallback(
    (span: StepRecSpan) => {
      setStepRecSpan(span);
      stepRecSpanRef.current = span;
      const opt = STEP_REC_OPTIONS.find((o) => o.span === span);
      if (opt) {
        flashDisplay(opt.shortLabel, `Pas à pas · ${opt.label}`);
      }
    },
    [flashDisplay]
  );

  // ---- WAV Stereo Audio Export (multi-sections A→D, AudioWorklet + Cancel + Watchdog) ----
  const handleCancelExportWav = useCallback(() => {
    if (cancelExportRef.current) {
      cancelExportRef.current();
      cancelExportRef.current = null;
    } else {
      audioEngine.abortWavCapture();
      Tone.getTransport().stop();
      setIsExportingWav(false);
      setExportProgress(0);
    }
  }, []);

  const handleExportWav = useCallback(
    async (cycles: number) => {
      if (isExportingWav || eventsRef.current.length === 0) return;

      setExportError('');
      setIsExportingWav(true);
      setExportProgress(2);

      let exportRepeatId: number | null = null;
      let tailTimer: number | null = null;
      let watchdogTimer: number | null = null;
      let cancelled = false;

      const clearExportTimers = () => {
        if (exportRepeatId !== null) {
          try {
            Tone.getTransport().clear(exportRepeatId);
          } catch {
            // Ignore
          }
          exportRepeatId = null;
        }
        if (tailTimer !== null) {
          window.clearTimeout(tailTimer);
          tailTimer = null;
        }
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
      };

      try {
        // Start/configure desktop AudioContext FIRST before touching Tone.getTransport()
        await audioEngine.ensureStarted();
        stopTransport();

        const usedInsts = Array.from(new Set(eventsRef.current.map((e) => e.instrument)));
        audioEngine.preloadInstruments(usedInsts);
        audioEngine.setBpm(fx.bpm);
        audioEngine.setReverb(fx.reverb);
        audioEngine.setFilter(fx.filter);

        const snapshotEvents = [...eventsRef.current];
        const snapshotMuted = { ...mutedRef.current };
        const exportSections: SectionId[] = resolvePlaybackSequence(
          sectionsRef.current,
          snapshotEvents,
          arrangementRef.current,
          activeSectionRef.current
        );
        const totalSteps = cycles * exportSections.length * 16;

        // Clean transport position before scheduling export
        Tone.getTransport().stop();
        Tone.getTransport().cancel(0);
        Tone.getTransport().position = 0;

        await audioEngine.startWavCapture();

        let stepCounter = 0;
        const expectedDurationMs = Math.ceil(
          (totalSteps / 4) * (60 / Math.max(40, fx.bpm)) * 1000
        );

        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearExportTimers();
            try {
              Tone.getTransport().stop();
              Tone.getTransport().cancel(0);
            } catch {
              // Ignore
            }
            cancelExportRef.current = null;
            resolve();
          };

          cancelExportRef.current = () => {
            cancelled = true;
            audioEngine.abortWavCapture();
            finish();
          };

          // Safety watchdog so export can NEVER hang indefinitely even if OS audio pauses
          watchdogTimer = window.setTimeout(() => {
            finish();
          }, expectedDurationMs + 10000);

          exportRepeatId = Tone.getTransport().scheduleRepeat((time) => {
            if (settled) return;

            if (stepCounter >= totalSteps) {
              if (exportRepeatId !== null) {
                Tone.getTransport().clear(exportRepeatId);
                exportRepeatId = null;
              }
              setExportProgress(98);
              tailTimer = window.setTimeout(() => {
                finish();
              }, 450);
              return;
            }

            const barIdx = Math.floor(stepCounter / 16);
            const sec = exportSections[barIdx % exportSections.length];
            const step = stepCounter % 16;
            stepCounter += 1;

            const seenExportKeys = new Set<string>();
            const exportOffsets = new Map<InstrumentId, number>();
            let exportMelodicSlot = 0;

            for (const ev of snapshotEvents) {
              if (
                ev.step !== step ||
                getEventSection(ev) !== sec ||
                snapshotMuted[ev.instrument]
              ) {
                continue;
              }
              const dedupKey = `${ev.instrument}|${ev.type}|${ev.notes.join(',')}`;
              if (seenExportKeys.has(dedupKey)) continue;
              seenExportKeys.add(dedupKey);

              let staggerSec = exportOffsets.get(ev.instrument);
              if (staggerSec === undefined) {
                if (ev.type === 'drum' || ev.type === 'techno') {
                  staggerSec = 0;
                } else if (ev.instrument === 'synth_bass' || ev.instrument === 'cello' || ev.instrument === 'trombone') {
                  staggerSec = 0.001;
                } else {
                  exportMelodicSlot += 1;
                  staggerSec = Math.min(0.0075, exportMelodicSlot * 0.0015);
                }
                exportOffsets.set(ev.instrument, staggerSec);
              }
              playLooperEvent(ev, time + staggerSec);
            }

            // Throttle UI updates during WAV capture (every 2 steps) so React renders never interrupt audio capture
            if (step % 2 === 0 || stepCounter === totalSteps) {
              const pct = Math.min(96, Math.max(4, (stepCounter / totalSteps) * 96));
              setCurrentStep(step);
              setPlayingSection(sec);
              setExportProgress(pct);
            }
          }, '16n');

          Tone.getTransport().start('+0.06');
        });

        if (cancelled) {
          setExportProgress(0);
          return;
        }

        const wavBlob = await audioEngine.stopWavCapture();
        const safeName = (currentSongName.trim() || 'klasynth-boucle')
          .toLowerCase()
          .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-')
          .replace(/^-+|-+$/g, '');
        const ext = wavBlob.type.includes('webm')
          ? 'webm'
          : wavBlob.type.includes('mp4')
            ? 'm4a'
            : 'wav';
        triggerBlobDownload(wavBlob, `${safeName || 'klasynth-boucle'}.${ext}`);

        setExportProgress(100);
        flashDisplay('WAV prêt !', `${safeName || 'klasynth-boucle'}.${ext} téléchargé`);
        await new Promise((r) => window.setTimeout(r, 350));
      } catch (err) {
        console.error('WAV export failed:', err);
        audioEngine.abortWavCapture();
        setExportError(
          'Impossible de capturer le son pour le moment. Appuyez une fois sur Lecture puis relancez l’export.'
        );
      } finally {
        clearExportTimers();
        cancelExportRef.current = null;
        try {
          Tone.getTransport().stop();
        } catch {
          // Ignore
        }
        setCurrentStep(0);
        setPlayingSection(activeSectionRef.current);
        setIsExportingWav(false);
        setExportProgress(0);
      }
    },
    [
      currentSongName,
      flashDisplay,
      fx.bpm,
      fx.filter,
      fx.reverb,
      isExportingWav,
      playLooperEvent,
      stopTransport,
    ]
  );

  // ---- Standard MIDI (.mid) Export & Import (ultra-simple 1-click) ----
  const handleExportMidi = useCallback(() => {
    if (eventsRef.current.length === 0) return;
    const sequence = resolvePlaybackSequence(
      sectionsRef.current,
      eventsRef.current,
      arrangementRef.current,
      activeSectionRef.current
    );
    const blob = exportSongToMidiBlob({
      songName: currentSongName.trim() || 'KlaSynth',
      bpm: fx.bpm,
      events: eventsRef.current,
      sequence,
      mutedTracks: mutedRef.current,
    });
    const safeName = (currentSongName.trim() || 'klasynth-morceau')
      .toLowerCase()
      .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-')
      .replace(/^-+|-+$/g, '');
    triggerBlobDownload(blob, `${safeName || 'klasynth-morceau'}.mid`);
    flashDisplay('MIDI prêt !', `${safeName || 'klasynth-morceau'}.mid téléchargé`);
  }, [currentSongName, flashDisplay, fx.bpm]);

  const handleImportMidiFile = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        const buffer = await file.arrayBuffer();
        const preview = parseMidiFilePreview(buffer, file.name);
        setSongsModalOpen(false);
        setPendingMidiPreview(preview);
        flashDisplay(
          'Choisir les instruments',
          `« ${preview.songName} » · ${preview.tracks.length} piste${preview.tracks.length > 1 ? 's' : ''}`
        );
        return null;
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Fichier MIDI non reconnu.';
        flashDisplay('Erreur MIDI', reason);
        return `Erreur : ${reason}`;
      }
    },
    [flashDisplay]
  );

  const handleConfirmMidiImport = useCallback(
    (trackInstrumentMap: Record<string, InstrumentId>) => {
      if (!pendingMidiPreview) return;
      const parsed = buildImportedSongFromMapping(pendingMidiPreview, trackInstrumentMap);
      setPendingMidiPreview(null);
      stopTransport();

      setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
      setEvents(parsed.events);
      setSections(parsed.sections);
      sectionsRef.current = parsed.sections;
      setSectionLabels({});
      setArrangement([]);
      arrangementRef.current = [];
      setActiveSection('A');
      activeSectionRef.current = 'A';
      setPlayingSection('A');
      playingSectionRef.current = 'A';
      setCurrentSongId(null);
      setCurrentSongName(parsed.songName);

      const shouldChain = parsed.sections.some(
        (sec) => sec !== 'A' && parsed.events.some((e) => (e.section ?? 'A') === sec)
      );
      setChainSections(shouldChain);
      chainSectionsRef.current = shouldChain;

      setFx((prev) => ({ ...prev, bpm: parsed.bpm }));

      if (parsed.instrumentsUsed.length > 0) {
        setQuickSlots((prev) => {
          const next: InstrumentId[] = [...parsed.instrumentsUsed.slice(0, 6)];
          for (const slot of prev) {
            if (next.length >= 6) break;
            if (!next.includes(slot)) next.push(slot);
          }
          return next;
        });
        setActiveSlotIndex(0);
        void audioEngine.ensureStarted().then(() => {
          audioEngine.preloadInstruments(parsed.instrumentsUsed);
        });
      }

      flashDisplay(
        'MIDI chargé !',
        `« ${parsed.songName} » · ${parsed.noteCount} notes (${parsed.bpm} BPM)`
      );
    },
    [flashDisplay, pendingMidiPreview, stopTransport]
  );

  const handleReassignTrackInstrument = useCallback(
    (fromId: InstrumentId, toId: InstrumentId) => {
      if (fromId === toId) return;
      void audioEngine.ensureStarted();
      audioEngine.releaseAllLive();
      audioEngine.preloadInstruments([toId]);
      setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
      setEvents((prev) =>
        prev.map((ev) => (ev.instrument === fromId ? { ...ev, instrument: toId } : ev))
      );
      setQuickSlots((prev) => {
        const fromIdx = prev.indexOf(fromId);
        const toIdx = prev.indexOf(toId);
        if (fromIdx >= 0 && toIdx === -1) {
          const next = [...prev];
          next[fromIdx] = toId;
          return next;
        }
        return prev;
      });
      if (activeInstrumentRef.current === fromId) {
        const nextIdx = quickSlotsRef.current.indexOf(toId);
        if (nextIdx >= 0) {
          setActiveSlotIndex(nextIdx);
        }
      }
      const fromName = getInstrumentById(fromId).shortName;
      const toName = getInstrumentById(toId).name;
      flashDisplay(toName, `Piste « ${fromName} » jouée au ${toName}`);
    },
    [flashDisplay]
  );

  const handleOpenTablature = useCallback(
    (instId?: InstrumentId) => {
      closeAllOverlays();
      setTablatureInstrument(instId ?? activeInstrumentRef.current);
      setTablatureOpen(true);
    },
    [closeAllOverlays]
  );

  const handleRecoverAudio = useCallback(() => {
    setMutedTracks({});
    setFx((prev) => ({
      ...prev,
      filter: Math.max(prev.filter, 85),
      stutterActive: false,
      filterRiseActive: false,
    }));
    void audioEngine.recoverAudio().then(() => {
      audioEngine.setFilter(Math.max(fx.filter, 85));
      audioEngine.triggerNote('piano', 'C4', '8n', undefined, 0.72);
      flashDisplay('Son réactivé ✓', 'Audio prêt · Pistes démutées');
    });
  }, [flashDisplay, fx.filter]);

  // ---- Logique du Mode Jeu progressif (36 niveaux · 12 mélodies · validation manuelle) ----
  const resetGameLevelTrackers = useCallback(
    (nextIdx: number, options?: { forceFreshMelody?: boolean; keepCurrentCanvas?: boolean }) => {
      if (gameAdvanceTimerRef.current !== null) {
        window.clearTimeout(gameAdvanceTimerRef.current);
        gameAdvanceTimerRef.current = null;
      }
      const clampedIdx = Math.max(0, Math.min(GUIDED_GAME_LESSONS.length - 1, nextIdx));
      const lesson = GUIDED_GAME_LESSONS[clampedIdx];
      const chapter = getGameChapter(lesson.chapter);

      // Sécurité audio systématique entre chaque niveau : jamais de piste muette ni d'effet bloqué !
      setMutedTracks({});
      audioEngine.setStutter(false);
      audioEngine.setFilterRise(false);
      void audioEngine.ensureStarted();

      // Sauvegarder la mélodie du chapitre précédent si on change de chapitre
      if (
        gameCurrentChapterRef.current !== null &&
        gameCurrentChapterRef.current !== lesson.chapter
      ) {
        gameChapterEventsRef.current[gameCurrentChapterRef.current] = [...eventsRef.current];
      }

      const enteringDifferentChapter = gameCurrentChapterRef.current !== lesson.chapter;
      let nextEventsCount = eventsRef.current.length;

      if ((enteringDifferentChapter || options?.forceFreshMelody) && !options?.keepCurrentCanvas) {
        stopTransport();
        setViewMode('play');
        setScaleId(chapter.scaleId);
        setActiveSection('A');
        activeSectionRef.current = 'A';
        setChainSections(false);
        chainSectionsRef.current = false;
        setStepRecActive(false);
        stepRecActiveRef.current = false;
        setArpMode('off');
        arpModeRef.current = 'off';
        setOctaveShift(0);
        octaveRef.current = 0;
        setFx((prev) => ({
          ...prev,
          bpm: chapter.bpm,
          stutterActive: false,
          filterRiseActive: false,
        }));

        // Garantir les 6 instruments prévus pour ce chapitre (touche 2 = Batterie assurée !)
        const chapterSlotsCopy = [...chapter.chapterSlots];
        setQuickSlots(chapterSlotsCopy);
        quickSlotsRef.current = chapterSlotsCopy;

        const targetInst = lesson.preferredInstrument ?? chapter.startInstrument;
        const targetSlotIdx = Math.max(0, chapterSlotsCopy.indexOf(targetInst));
        setActiveSlotIndex(targetSlotIdx);
        activeSlotIndexRef.current = targetSlotIdx;
        audioEngine.preloadInstruments([targetInst, chapter.startInstrument, 'drums']);

        // Nouvelle mélodie tous les 3 niveaux : toile vierge si nouveau chapitre ou demande explicite
        const savedChapterEvents = options?.forceFreshMelody
          ? undefined
          : gameChapterEventsRef.current[lesson.chapter];
        if (savedChapterEvents && savedChapterEvents.length > 0) {
          setEvents(savedChapterEvents);
          nextEventsCount = savedChapterEvents.length;
        } else {
          setEvents([]);
          nextEventsCount = 0;
        }
        gameCurrentChapterRef.current = lesson.chapter;
      } else {
        // Même chapitre : on conserve la mélodie pour l'améliorer et on garantit toujours les instruments prévus
        gameCurrentChapterRef.current = lesson.chapter;
        if (lesson.id === 'L05_DRUMS_GROOVE') {
          if (quickSlotsRef.current[1] !== 'drums') {
            const fixedSlots = [...chapter.chapterSlots];
            setQuickSlots(fixedSlots);
            quickSlotsRef.current = fixedSlots;
          }
          setActiveSlotIndex(1);
          activeSlotIndexRef.current = 1;
          setActiveDrumLane('kick');
        } else if (lesson.preferredInstrument) {
          const prefIdx = quickSlotsRef.current.indexOf(lesson.preferredInstrument);
          if (prefIdx !== -1) {
            setActiveSlotIndex(prefIdx);
            activeSlotIndexRef.current = prefIdx;
          }
        }
      }

      setGameJustCompleted(false);
      setGameStepProgress(0);
      gameStepProgressRef.current = 0;
      gameUniqueChordsRef.current = new Set();
      gameMelodyHitsRef.current = 0;
      gameArpDoneRef.current = false;
      gameOctaveDoneRef.current = false;
      gameDirectBoardHitsRef.current = 0;
      gameExploredSoundRef.current = false;
      gameBaseEventCountRef.current = nextEventsCount;
      gameBaseBpmRef.current = enteringDifferentChapter ? chapter.bpm : bpmRef.current;
      gameBaseReverbRef.current = fx.reverb;
      gameBaseFilterRef.current = fx.filter;
      gameBaseOctaveRef.current = enteringDifferentChapter ? 0 : octaveRef.current;
      gameBaseScaleRef.current = enteringDifferentChapter ? chapter.scaleId : scaleIdRef.current;
      gameBaseSlotRef.current = activeSlotIndexRef.current;
      gameBaseSectionsCountRef.current = sectionsRef.current.length;
      gameVisitedSectionsRef.current = new Set([activeSectionRef.current]);
      setGameIndex(clampedIdx);
    },
    [fx.filter, fx.reverb, stopTransport]
  );

  // Validation 100% MANUELLE : l'objectif est marqué atteint mais on ne change JAMAIS de niveau tout seul !
  const markGameLessonDone = useCallback(
    (lessonId: GameLessonId, lessonIdx: number) => {
      if (gameCompletedRef.current.includes(lessonId)) return;
      setCompletedGameIds((prev) => {
        if (prev.includes(lessonId)) return prev;
        const next = [...prev, lessonId];
        try {
          localStorage.setItem(GUIDED_GAME_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
        return next;
      });
      const lesson = GUIDED_GAME_LESSONS[lessonIdx];
      setGameStepProgress(lesson.targetCount);
      setGameJustCompleted(true);
      flashDisplay(`Niveau ${lesson.number} ✓`, 'Testez librement puis Shift+N ou Niveau suivant');
    },
    [flashDisplay]
  );

  const advanceGameCounter = useCallback(
    (expectedId: GameLessonId, nextValue: number) => {
      if (!gameOpenRef.current) return;
      const idx = gameIndexRef.current;
      const lesson = GUIDED_GAME_LESSONS[idx];
      if (!lesson || lesson.id !== expectedId) return;
      if (gameCompletedRef.current.includes(expectedId)) return;
      const clamped = Math.min(lesson.targetCount, nextValue);
      setGameStepProgress(clamped);
      gameStepProgressRef.current = clamped;
      if (clamped >= lesson.targetCount) {
        markGameLessonDone(expectedId, idx);
      }
    },
    [markGameLessonDone]
  );

  const handleToggleGame = useCallback(() => {
    setGameOpen((prev) => {
      const next = !prev;
      if (next) {
        closeAllOverlays();
        setViewMode('play');
        const firstTodo = GUIDED_GAME_LESSONS.findIndex(
          (l) => !gameCompletedRef.current.includes(l.id)
        );
        const startIdx = firstTodo >= 0 ? firstTodo : 0;
        gameCurrentChapterRef.current = null;
        resetGameLevelTrackers(startIdx);
        flashDisplay('Mode Jeu', '36 niveaux progressifs · 12 mélodies');
      } else {
        if (gameAdvanceTimerRef.current !== null) {
          window.clearTimeout(gameAdvanceTimerRef.current);
          gameAdvanceTimerRef.current = null;
        }
        gameCurrentChapterRef.current = null;
        flashDisplay('Studio complet', 'Votre mélodie vous attend dans le studio');
      }
      return next;
    });
  }, [closeAllOverlays, flashDisplay, resetGameLevelTrackers]);

  const handleStartGameFromGuide = useCallback(
    (lessonIdx?: number) => {
      closeAllOverlays();
      setViewMode('play');
      const targetIdx =
        typeof lessonIdx === 'number'
          ? lessonIdx
          : (() => {
              const firstTodo = GUIDED_GAME_LESSONS.findIndex(
                (l) => !gameCompletedRef.current.includes(l.id)
              );
              return firstTodo >= 0 ? firstTodo : 0;
            })();
      gameCurrentChapterRef.current = null;
      resetGameLevelTrackers(targetIdx);
      setGameOpen(true);
      const lesson = GUIDED_GAME_LESSONS[targetIdx];
      if (lesson) {
        flashDisplay(`Jeu · Niv. ${lesson.number}`, lesson.title);
      }
    },
    [closeAllOverlays, flashDisplay, resetGameLevelTrackers]
  );

  const handleResetGameProgress = useCallback(() => {
    setCompletedGameIds([]);
    gameChapterEventsRef.current = {};
    gameCurrentChapterRef.current = null;
    try {
      localStorage.removeItem(GUIDED_GAME_STORAGE_KEY);
    } catch {
      // ignore
    }
    resetGameLevelTrackers(0, { forceFreshMelody: true });
    flashDisplay('Jeu relancé', 'Retour au Niveau 1 · Mélodie 1');
  }, [flashDisplay, resetGameLevelTrackers]);

  const handleClearCurrentGameMelody = useCallback(() => {
    stopTransport();
    setEvents([]);
    const lesson = GUIDED_GAME_LESSONS[gameIndexRef.current];
    if (lesson) {
      delete gameChapterEventsRef.current[lesson.chapter];
    }
    gameBaseEventCountRef.current = 0;
    flashDisplay('Toile vide', 'Vous pouvez rejouer cette mélodie à zéro');
  }, [flashDisplay, stopTransport]);

  // Suivi automatique temps réel des 36 niveaux (l'avancement vers le niveau suivant reste 100% manuel !)
  useEffect(() => {
    if (!gameOpen) return;
    const lesson = GUIDED_GAME_LESSONS[gameIndex];
    if (!lesson || completedGameIds.includes(lesson.id)) return;

    const addedEvents = Math.max(0, events.length - gameBaseEventCountRef.current);

    switch (lesson.id) {
      case 'L03_METRONOME_REC':
        if (addedEvents > 0) advanceGameCounter('L03_METRONOME_REC', addedEvents);
        break;
      case 'L04_GUITAR_BASE': {
        const melodicCount = events.filter(
          (e) => e.instrument !== 'drums' && e.instrument !== 'techno_kick'
        ).length;
        const added = Math.max(0, melodicCount - gameBaseEventCountRef.current);
        if (added > 0) advanceGameCounter('L04_GUITAR_BASE', added);
        break;
      }
      case 'L05_DRUMS_GROOVE': {
        const drumHits = events.filter(
          (e) => e.instrument === 'drums' || e.instrument === 'techno_kick'
        ).length;
        if (drumHits > 0) advanceGameCounter('L05_DRUMS_GROOVE', drumHits);
        break;
      }
      case 'L06_BASS_LAYER': {
        const bassHits = events.filter((e) => e.instrument === 'synth_bass').length;
        if (bassHits > 0) advanceGameCounter('L06_BASS_LAYER', bassHits);
        break;
      }
      case 'L09_OCTAVES': {
        if (octaveShift !== gameBaseOctaveRef.current) {
          gameOctaveDoneRef.current = true;
        }
        const score =
          (gameOctaveDoneRef.current ? 1 : 0) + (gameMelodyHitsRef.current > 0 ? 1 : 0);
        if (score > 0) advanceGameCounter('L09_OCTAVES', score);
        break;
      }
      case 'L10_SCALES': {
        const scaleChanged = scaleId !== gameBaseScaleRef.current ? 1 : 0;
        const played =
          gameUniqueChordsRef.current.size > 0 || gameMelodyHitsRef.current > 0 ? 1 : 0;
        if (scaleChanged + played > 0) advanceGameCounter('L10_SCALES', scaleChanged + played);
        break;
      }
      case 'L11_LIBRARY_30':
        if (librarySlotTarget !== null) advanceGameCounter('L11_LIBRARY_30', 1);
        break;
      case 'L13_BPM_REV_FILT': {
        const hasNote = addedEvents >= 1 ? 1 : 0;
        const changedFx =
          fx.bpm !== gameBaseBpmRef.current ||
          fx.reverb !== gameBaseReverbRef.current ||
          fx.filter !== gameBaseFilterRef.current
            ? 1
            : 0;
        if (hasNote + changedFx > 0) advanceGameCounter('L13_BPM_REV_FILT', hasNote + changedFx);
        break;
      }
      case 'L14_TRACK_FX':
        if (instrumentFxOpen) advanceGameCounter('L14_TRACK_FX', 1);
        break;
      case 'L15_MIXER_LIVE_FX':
        if (mixerOpen || fx.stutterActive || fx.filterRiseActive) {
          advanceGameCounter('L15_MIXER_LIVE_FX', 1);
        }
        break;
      case 'L16_SECTION_A': {
        const onA = events.filter((e) => (e.section ?? 'A') === 'A').length;
        if (onA > 0) advanceGameCounter('L16_SECTION_A', onA);
        break;
      }
      case 'L17_COPY_TO_B': {
        const onB = events.filter((e) => (e.section ?? 'A') === 'B').length;
        const score = (activeSection === 'B' || onB > 0 ? 1 : 0) + (onB > 0 ? 1 : 0);
        if (score > 0) advanceGameCounter('L17_COPY_TO_B', score);
        break;
      }
      case 'L18_ADD_C_CHAIN': {
        const addedSec = sections.length > gameBaseSectionsCountRef.current || sections.includes('C') ? 1 : 0;
        const chained = chainSections ? 1 : 0;
        if (addedSec + chained > 0) advanceGameCounter('L18_ADD_C_CHAIN', addedSec + chained);
        break;
      }
      case 'L19_LAYER_AB': {
        const instA = new Set(events.filter((e) => (e.section ?? 'A') === 'A').map((e) => e.instrument));
        const instB = new Set(events.filter((e) => (e.section ?? 'A') === 'B').map((e) => e.instrument));
        const score = (instA.size >= 1 ? 1 : 0) + (instB.size >= 2 ? 1 : 0);
        if (score > 0) advanceGameCounter('L19_LAYER_AB', score);
        break;
      }
      case 'L20_PRESETS_INSPIRE':
        if (presetMenuOpen || addedEvents >= 4) advanceGameCounter('L20_PRESETS_INSPIRE', 1);
        break;
      case 'L21_SONG_STRUCTURE': {
        gameVisitedSectionsRef.current.add(activeSection);
        const visited = gameVisitedSectionsRef.current.size >= 2 ? 1 : 0;
        const chained = chainSections ? 1 : 0;
        if (visited + chained > 0) advanceGameCounter('L21_SONG_STRUCTURE', visited + chained);
        break;
      }
      case 'L22_VOICE_OPEN':
        if (sampleStudioOpen) advanceGameCounter('L22_VOICE_OPEN', 1);
        break;
      case 'L23_VOICE_FX':
        if (sampleStudioOpen || activeInstrument === 'sampler') {
          advanceGameCounter('L23_VOICE_FX', 1);
        }
        break;
      case 'L24_VOICE_IN_LOOP':
        if (addedEvents > 0) advanceGameCounter('L24_VOICE_IN_LOOP', addedEvents);
        break;
      case 'L25_REAL_BOARD_ON':
        if (realInstrumentOpen) advanceGameCounter('L25_REAL_BOARD_ON', 1);
        break;
      case 'L27_TABLATURE_PDF_GP5':
        if (tablatureOpen) advanceGameCounter('L27_TABLATURE_PDF_GP5', 1);
        break;
      case 'L28_SAVE_AND_NAME':
        if (songsModalOpen) advanceGameCounter('L28_SAVE_AND_NAME', 1);
        break;
      case 'L29_VIDEO_SHOW':
        if (pocketLcdOpen) advanceGameCounter('L29_VIDEO_SHOW', 1);
        break;
      case 'L30_EXPORT_SYNC':
        if (cloudSyncOpen || songsModalOpen || pocketLcdOpen) {
          advanceGameCounter('L30_EXPORT_SYNC', 1);
        }
        break;
      case 'L31_MIDI_OPEN':
        if (viewMode === 'midi') advanceGameCounter('L31_MIDI_OPEN', 1);
        break;
      case 'L32_MIDI_EDIT_NOTES':
        if (viewMode === 'midi' && addedEvents > 0) {
          advanceGameCounter('L32_MIDI_EDIT_NOTES', addedEvents);
        }
        break;
      case 'L33_MIDI_TRACKS':
        if (viewMode === 'midi' && activeSlotIndex !== gameBaseSlotRef.current) {
          advanceGameCounter('L33_MIDI_TRACKS', 1);
        }
        break;
      case 'L34_MIDI_IMPORT':
      case 'L35_MIDI_SWAP_INST':
        if (viewMode === 'midi' || pendingMidiPreview !== null) {
          advanceGameCounter(lesson.id, 1);
        }
        break;
      case 'L36_MASTER_FINAL':
        if (
          addedEvents > 0 ||
          gameMelodyHitsRef.current > 0 ||
          gameUniqueChordsRef.current.size > 0 ||
          viewMode === 'midi' ||
          pocketLcdOpen
        ) {
          advanceGameCounter('L36_MASTER_FINAL', 1);
        }
        break;
      default:
        break;
    }
  }, [
    activeInstrument,
    activeSection,
    activeSlotIndex,
    advanceGameCounter,
    chainSections,
    cloudSyncOpen,
    completedGameIds,
    events,
    fx.bpm,
    fx.filter,
    fx.filterRiseActive,
    fx.reverb,
    fx.stutterActive,
    gameIndex,
    gameOpen,
    instrumentFxOpen,
    librarySlotTarget,
    mixerOpen,
    octaveShift,
    pendingMidiPreview,
    pocketLcdOpen,
    presetMenuOpen,
    realInstrumentOpen,
    sampleStudioOpen,
    scaleId,
    sections,
    songsModalOpen,
    tablatureOpen,
    viewMode,
  ]);

  // ---- Performance handlers ----
  const handlePressChord = useCallback(
    (chord: ChordSlot) => {
      pendingReleaseCodesRef.current.delete(chord.code);

      const executePress = () => {
        const alreadyReleased = pendingReleaseCodesRef.current.has(chord.code);
        const inst = activeInstrumentRef.current;
        const cfg = getInstrumentById(inst);

        const now = Date.now();
        const notation = noteNotationRef.current;
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: getChordPrimaryLabel(chord, notation),
          secondary: `${getChordSecondaryLabel(chord, notation)} · ${cfg.shortName}`,
          instrumentName: cfg.name,
          timestamp: now,
        });

        if (arpModeRef.current !== 'off') {
          const inStepRec = stepRecActiveRef.current && !isPlayingRef.current;
          if (!alreadyReleased && !heldChordsRef.current.some((c) => c.code === chord.code)) {
            heldChordsRef.current = [...heldChordsRef.current, chord];
          }
          if (inStepRec) {
            if (lastStepArpChordCodeRef.current !== chord.code) {
              arpCounterRef.current = 0;
              lastStepArpChordCodeRef.current = chord.code;
            }
          } else {
            arpCounterRef.current = 0;
          }
          if (!alreadyReleased) setCodePressed(chord.code, true);
          triggerArpStep(chord);
          if (gameOpenRef.current) {
            const curLessonId = GUIDED_GAME_LESSONS[gameIndexRef.current]?.id;
            if (curLessonId === 'L08_ARPEGGIO_TIP') {
              gameArpDoneRef.current = true;
              advanceGameCounter('L08_ARPEGGIO_TIP', gameStepProgressRef.current + 1);
            } else if (inStepRec && curLessonId === 'L07_STEP_REC') {
              advanceGameCounter('L07_STEP_REC', gameStepProgressRef.current + 1);
            }
          }
          return;
        }

        if (gameOpenRef.current) {
          const curId = GUIDED_GAME_LESSONS[gameIndexRef.current]?.id;
          gameUniqueChordsRef.current.add(chord.code);
          if (curId === 'L02_CHORDS_MELODY') {
            const score =
              Math.min(2, gameUniqueChordsRef.current.size) + Math.min(2, gameMelodyHitsRef.current);
            advanceGameCounter('L02_CHORDS_MELODY', score);
          } else if (curId === 'L10_SCALES') {
            const scaleChanged = scaleIdRef.current !== gameBaseScaleRef.current ? 1 : 0;
            advanceGameCounter('L10_SCALES', scaleChanged + 1);
          } else if (curId === 'L36_MASTER_FINAL') {
            advanceGameCounter('L36_MASTER_FINAL', 1);
          }
        }

        const baseNotes = inst === 'ukulele' ? chord.ukuleleNotes : chord.notes;
        const playedNotes = audioEngine.attackLiveChord(chord.code, inst, baseNotes, 0.82);
        if (alreadyReleased) {
          window.setTimeout(() => audioEngine.releaseLiveKey(chord.code), 180);
        } else {
          setCodePressed(chord.code, true);
        }

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          writeStepRecordEvent({
            instrument: inst,
            type: 'chord',
            notes: playedNotes,
            label: chord.symbol,
            fullLabel: `${chord.symbol} — ${chord.frenchName}`,
            duration: '8n',
            velocity: 0.78,
          });
          if (gameOpenRef.current && GUIDED_GAME_LESSONS[gameIndexRef.current]?.id === 'L07_STEP_REC') {
            const next = gameStepProgressRef.current + 1;
            advanceGameCounter('L07_STEP_REC', next);
          }
          return;
        }

        const eventId = recordEventIfArmed({
          step: currentStepRef.current,
          instrument: inst,
          type: 'chord',
          notes: playedNotes,
          label: chord.symbol,
          fullLabel: `${chord.symbol} — ${chord.frenchName}`,
          duration: '32n',
          velocity: 0.78,
        });
        if (!alreadyReleased) {
          liveHoldTrackerRef.current.set(chord.code, {
            startedAt: performance.now(),
            eventId,
          });
        }
      };

      if (audioEngine.isReady()) {
        executePress();
      } else {
        void audioEngine.ensureStarted().then(executePress);
      }
    },
    [advanceGameCounter, recordEventIfArmed, setCodePressed, triggerArpStep, writeStepRecordEvent]
  );

  const handleReleaseChord = useCallback(
    (chord: ChordSlot) => {
      pendingReleaseCodesRef.current.add(chord.code);
      heldChordsRef.current = heldChordsRef.current.filter((c) => c.code !== chord.code);
      audioEngine.releaseLiveKey(chord.code);
      setCodePressed(chord.code, false);
      updateRecordedHoldDuration(chord.code);
    },
    [setCodePressed, updateRecordedHoldDuration]
  );

  const handlePressMelody = useCallback(
    (slot: MelodySlot) => {
      pendingReleaseCodesRef.current.delete(slot.code);

      const executePress = () => {
        const alreadyReleased = pendingReleaseCodesRef.current.has(slot.code);
        const inst = activeInstrumentRef.current;
        const cfg = getInstrumentById(inst);
        const resolved = resolveMelodyDoubleNotes(
          slot,
          scaleRef.current,
          inst,
          octaveRef.current,
          melodyDoubleModeRef.current
        );

        const playedNotes =
          resolved.preOffsetNotes.length > 1
            ? audioEngine.attackLiveChord(slot.code, inst, resolved.preOffsetNotes, 0.84)
            : [audioEngine.attackLiveNote(slot.code, inst, resolved.preOffsetNotes[0], 0.88)];

        if (alreadyReleased) {
          window.setTimeout(() => audioEngine.releaseLiveKey(slot.code), 160);
        } else {
          setCodePressed(slot.code, true);
        }

        const now = Date.now();
        const notation = noteNotationRef.current;
        const primaryNote = playedNotes[0];
        const isDouble = playedNotes.length >= 2;
        const displayPrimary = isDouble
          ? `${formatNoteLabel(playedNotes[0], notation, false)} + ${formatNoteLabel(playedNotes[1], notation, false)}`
          : getMelodyPrimaryLabel(slot, notation);
        const displaySecondary = isDouble
          ? `${playedNotes.join(' + ')} · ${cfg.shortName}`
          : notation === 'en'
            ? `${primaryNote} (${formatNoteLabel(primaryNote, 'fr', false)}) · ${cfg.shortName}`
            : `${primaryNote} · ${cfg.shortName}`;

        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: displayPrimary,
          secondary: displaySecondary,
          instrumentName: cfg.name,
          timestamp: now,
        });

        if (gameOpenRef.current) {
          const activeLessonId = GUIDED_GAME_LESSONS[gameIndexRef.current]?.id;
          gameMelodyHitsRef.current += 1;
          if (activeLessonId === 'L01_FOUR_NOTES') {
            advanceGameCounter('L01_FOUR_NOTES', gameStepProgressRef.current + 1);
          } else if (activeLessonId === 'L02_CHORDS_MELODY') {
            const score =
              Math.min(2, gameUniqueChordsRef.current.size) +
              Math.min(2, gameMelodyHitsRef.current);
            advanceGameCounter('L02_CHORDS_MELODY', score);
          } else if (activeLessonId === 'L09_OCTAVES') {
            const score = (gameOctaveDoneRef.current ? 1 : 0) + 1;
            advanceGameCounter('L09_OCTAVES', score);
          } else if (activeLessonId === 'L10_SCALES') {
            const scaleChanged = scaleIdRef.current !== gameBaseScaleRef.current ? 1 : 0;
            advanceGameCounter('L10_SCALES', scaleChanged + 1);
          } else if (
            activeLessonId === 'L12_SPECIAL_INST' &&
            (inst === 'stylophone' || inst === 'techno_kick')
          ) {
            advanceGameCounter('L12_SPECIAL_INST', gameStepProgressRef.current + 1);
          } else if (activeLessonId === 'L26_REAL_BOARD_PLAY' && realInstrumentOpen) {
            advanceGameCounter('L26_REAL_BOARD_PLAY', gameStepProgressRef.current + 1);
          } else if (activeLessonId === 'L36_MASTER_FINAL') {
            advanceGameCounter('L36_MASTER_FINAL', 1);
          }
        }

        const eventLabel = isDouble
          ? `${formatNoteLabel(playedNotes[0], 'fr', false)}+${formatNoteLabel(playedNotes[1], 'fr', false)}`
          : slot.frenchLabel;
        const eventFullLabel = isDouble
          ? `${eventLabel} (${playedNotes.join(' + ')})`
          : `${slot.frenchLabel} (${primaryNote})`;

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          writeStepRecordEvent({
            instrument: inst,
            type: 'note',
            notes: playedNotes,
            label: eventLabel,
            fullLabel: eventFullLabel,
            duration: '8n',
            velocity: 0.82,
          });
          if (gameOpenRef.current && GUIDED_GAME_LESSONS[gameIndexRef.current]?.id === 'L07_STEP_REC') {
            advanceGameCounter('L07_STEP_REC', gameStepProgressRef.current + 1);
          }
          return;
        }

        const eventId = recordEventIfArmed({
          step: currentStepRef.current,
          instrument: inst,
          type: 'note',
          notes: playedNotes,
          label: eventLabel,
          fullLabel: eventFullLabel,
          duration: '32n',
          velocity: 0.82,
        });
        if (!alreadyReleased) {
          liveHoldTrackerRef.current.set(slot.code, {
            startedAt: performance.now(),
            eventId,
          });
        }
      };

      if (audioEngine.isReady()) {
        executePress();
      } else {
        void audioEngine.ensureStarted().then(executePress);
      }
    },
    [recordEventIfArmed, setCodePressed, writeStepRecordEvent]
  );

  const handleReleaseMelody = useCallback(
    (slot: MelodySlot) => {
      pendingReleaseCodesRef.current.add(slot.code);
      audioEngine.releaseLiveKey(slot.code);
      setCodePressed(slot.code, false);
      updateRecordedHoldDuration(slot.code);
    },
    [setCodePressed, updateRecordedHoldDuration]
  );

  const handleTriggerDrum = useCallback(
    (padId: DrumPadId, code: string) => {
      void audioEngine.ensureStarted().then(() => {
        audioEngine.triggerDrum(padId);
        flashCode(code, 140);

        const pad = DRUM_PADS.find((p) => p.id === padId);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: pad?.shortName ?? padId,
          secondary: pad?.name ?? 'Batterie',
          instrumentName: 'Batterie',
          timestamp: now,
        });

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          if (DRUM_SEQUENCER_LANES.includes(padId)) {
            setActiveDrumLane(padId);
          }
          writeStepRecordEvent({
            instrument: 'drums',
            type: 'drum',
            notes: [padId],
            label: pad?.shortName ?? padId,
            fullLabel: pad?.name ?? padId,
            duration: '16n',
          });
          return;
        }

        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: 'drums',
          type: 'drum',
          notes: [padId],
          label: pad?.shortName ?? padId,
          fullLabel: pad?.name ?? padId,
          duration: '16n',
        });
      });
    },
    [flashCode, recordEventIfArmed, writeStepRecordEvent]
  );

  const handleTriggerDrumCombo = useCallback(
    (comboIndex: number, code: string) => {
      const combo = DRUM_COMBOS[comboIndex];
      if (!combo) return;
      void audioEngine.ensureStarted().then(() => {
        const baseAt = Tone.immediate() + 0.018;
        combo.pads.forEach((padId, idx) => {
          audioEngine.triggerDrum(padId, baseAt + idx * 0.032);
        });
        flashCode(code, 150);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: combo.label,
          secondary: 'Batterie · Rythme double',
          instrumentName: 'Batterie',
          timestamp: now,
        });

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          const primaryLane = combo.pads.find((p) => DRUM_SEQUENCER_LANES.includes(p));
          if (primaryLane) {
            setActiveDrumLane(primaryLane);
          }
          writeStepRecordBatch(
            combo.pads.map((padId) => {
              const pad = DRUM_PADS.find((p) => p.id === padId);
              return {
                instrument: 'drums' as const,
                type: 'drum' as const,
                notes: [padId],
                label: pad?.shortName ?? padId,
                fullLabel: pad?.name ?? padId,
                duration: '16n',
              };
            }),
            combo.label
          );
          return;
        }

        combo.pads.forEach((padId) => {
          const pad = DRUM_PADS.find((p) => p.id === padId);
          recordEventIfArmed({
            step: currentStepRef.current,
            instrument: 'drums',
            type: 'drum',
            notes: [padId],
            label: pad?.shortName ?? padId,
            fullLabel: pad?.name ?? padId,
            duration: '16n',
          });
        });
      });
    },
    [flashCode, recordEventIfArmed, writeStepRecordBatch]
  );

  const handleTriggerTechno = useCallback(
    (padId: TechnoPadId, code: string) => {
      void audioEngine.ensureStarted().then(() => {
        audioEngine.triggerTechno(padId);
        flashCode(code, 140);

        const pad = TECHNO_PADS.find((p) => p.id === padId);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: pad?.shortName ?? padId,
          secondary: pad?.name ?? 'Techno Boum-Boum',
          instrumentName: 'Techno Boum-Boum',
          timestamp: now,
        });

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          if (TECHNO_SEQUENCER_LANES.includes(padId)) {
            setActiveTechnoLane(padId);
          }
          writeStepRecordEvent({
            instrument: 'techno_kick',
            type: 'techno',
            notes: [padId],
            label: pad?.shortName ?? padId,
            fullLabel: pad?.name ?? padId,
            duration: '16n',
          });
          return;
        }

        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: 'techno_kick',
          type: 'techno',
          notes: [padId],
          label: pad?.shortName ?? padId,
          fullLabel: pad?.name ?? padId,
          duration: '16n',
        });
      });
    },
    [flashCode, recordEventIfArmed, writeStepRecordEvent]
  );

  const handleTriggerTechnoCombo = useCallback(
    (comboIndex: number, code: string) => {
      const combo = TECHNO_COMBOS[comboIndex];
      if (!combo) return;
      void audioEngine.ensureStarted().then(() => {
        const baseAt = Tone.immediate() + 0.018;
        combo.pads.forEach((padId, idx) => {
          audioEngine.triggerTechno(padId, baseAt + idx * 0.026);
        });
        flashCode(code, 150);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: combo.label,
          secondary: 'Techno · Combo Club',
          instrumentName: 'Techno Boum-Boum',
          timestamp: now,
        });

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          const primaryLane = combo.pads.find((p) => TECHNO_SEQUENCER_LANES.includes(p));
          if (primaryLane) {
            setActiveTechnoLane(primaryLane);
          }
          writeStepRecordBatch(
            combo.pads.map((padId) => {
              const pad = TECHNO_PADS.find((p) => p.id === padId);
              return {
                instrument: 'techno_kick' as const,
                type: 'techno' as const,
                notes: [padId],
                label: pad?.shortName ?? padId,
                fullLabel: pad?.name ?? padId,
                duration: '16n',
              };
            }),
            combo.label
          );
          return;
        }

        combo.pads.forEach((padId) => {
          const pad = TECHNO_PADS.find((p) => p.id === padId);
          recordEventIfArmed({
            step: currentStepRef.current,
            instrument: 'techno_kick',
            type: 'techno',
            notes: [padId],
            label: pad?.shortName ?? padId,
            fullLabel: pad?.name ?? padId,
            duration: '16n',
          });
        });
      });
    },
    [flashCode, recordEventIfArmed, writeStepRecordBatch]
  );

  const handleFillTechno4x4 = useCallback(() => {
    void audioEngine.ensureStarted();
    const beatSteps = [0, 4, 8, 12];
    const kickPad = TECHNO_PADS.find((p) => p.id === 'kick909');
    const targetSection = getTargetSection();

    setEvents((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      const allPresent = beatSteps.every((step) =>
        prev.some(
          (ev) =>
            getEventSection(ev) === targetSection &&
            ev.instrument === 'techno_kick' &&
            ev.step === step &&
            ev.notes[0] === 'kick909'
        )
      );
      if (allPresent) {
        return prev.filter(
          (ev) =>
            !(
              getEventSection(ev) === targetSection &&
              ev.instrument === 'techno_kick' &&
              beatSteps.includes(ev.step) &&
              ev.notes[0] === 'kick909'
            )
        );
      }

      const toAdd: LooperNoteEvent[] = [];
      for (const step of beatSteps) {
        const exists = prev.some(
          (ev) =>
            getEventSection(ev) === targetSection &&
            ev.instrument === 'techno_kick' &&
            ev.step === step &&
            ev.notes[0] === 'kick909'
        );
        if (!exists) {
          toAdd.push({
            id: `${Date.now()}-t4x4-${targetSection}-${step}`,
            section: targetSection,
            step,
            instrument: 'techno_kick',
            type: 'techno',
            notes: ['kick909'],
            label: kickPad?.shortName ?? 'Boum 909',
            fullLabel: kickPad?.name ?? 'Boum 909 Club',
            duration: '16n',
          });
        }
      }
      audioEngine.triggerTechno('kick909');
      return [...prev, ...toAdd];
    });

    flashDisplay(`4× Boum (${targetSection})`, 'Temps 1 · 5 · 9 · 13 (Techno 4/4)');
  }, [flashDisplay, getTargetSection]);

  const handleTriggerCustomSample = useCallback(
    (slotId: CustomSampleId, code: string) => {
      void audioEngine.ensureStarted().then(() => {
        const rate = samplerRateRef.current;
        const meta = customSamplesRef.current[slotId];
        const ok = audioEngine.triggerCustomSample(slotId, undefined, rate, {
          gain: meta?.gain,
          pitch: meta?.pitch,
          effect: meta?.effect,
        });
        if (!ok) {
          setSampleStudioOpen(true);
          return;
        }
        flashCode(code, 160);
        const label = meta?.name ?? 'Bruitage';
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: label.slice(0, 8),
          secondary: `Bruitage · ×${rate}`,
          instrumentName: 'Bruitages & Extraits',
          timestamp: now,
        });

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          writeStepRecordEvent({
            instrument: 'sampler',
            type: 'sample',
            notes: [slotId, String(rate)],
            label,
            fullLabel: label,
            duration: '4n',
          });
          return;
        }

        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: 'sampler',
          type: 'sample',
          notes: [slotId, String(rate)],
          label,
          fullLabel: label,
          duration: '4n',
        });
      });
    },
    [flashCode, recordEventIfArmed, writeStepRecordEvent]
  );

  // ---- Custom Sample Studio handlers ----
  const handleSaveSampleBlob = useCallback(
    async (slotId: CustomSampleId, blob: Blob, name: string, source: 'mic' | 'file') => {
      await audioEngine.ensureStarted();
      const durationSec = await audioEngine.loadCustomSampleFromBlob(slotId, blob);
      const slotCfg = CUSTOM_SAMPLE_SLOTS.find((s) => s.id === slotId)!;
      const existing = customSamplesRef.current[slotId];
      const record = {
        id: slotId,
        index: slotCfg.index,
        name: name.trim() || slotCfg.defaultName,
        durationSec,
        updatedAt: Date.now(),
        source,
        gain: existing?.gain ?? 100,
        pitch: existing?.pitch ?? 1,
        effect: existing?.effect ?? ('normal' as SampleEffectPreset),
        blob,
      };
      customBlobsRef.current[slotId] = blob;
      await saveStoredSample(record);
      setCustomSamples((prev) => ({ ...prev, [slotId]: recordToMeta(record) }));
      audioEngine.triggerCustomSample(slotId, undefined, 1, {
        gain: record.gain,
        pitch: record.pitch,
        effect: record.effect,
      });
    },
    []
  );

  const handleRenameSample = useCallback((slotId: CustomSampleId, name: string) => {
    setCustomSamples((prev) => {
      const existing = prev[slotId];
      if (!existing) return prev;
      const updated = { ...existing, name };
      const blob = customBlobsRef.current[slotId];
      if (blob) {
        void saveStoredSample({ ...updated, blob });
      }
      return { ...prev, [slotId]: updated };
    });
  }, []);

  const handleUpdateSampleSettings = useCallback(
    (
      slotId: CustomSampleId,
      patch: { gain?: number; pitch?: number; effect?: SampleEffectPreset },
      preview = false
    ) => {
      setCustomSamples((prev) => {
        const existing = prev[slotId];
        if (!existing) return prev;
        const updated: CustomSampleMeta = {
          ...existing,
          gain: patch.gain ?? existing.gain ?? 100,
          pitch: patch.pitch ?? existing.pitch ?? 1,
          effect: patch.effect ?? existing.effect ?? 'normal',
        };
        const blob = customBlobsRef.current[slotId];
        if (blob) {
          void saveStoredSample({ ...updated, blob });
        }
        if (preview) {
          void audioEngine.ensureStarted().then(() => {
            audioEngine.triggerCustomSample(slotId, undefined, 1, {
              gain: updated.gain,
              pitch: updated.pitch,
              effect: updated.effect,
            });
          });
        }
        return { ...prev, [slotId]: updated };
      });
    },
    []
  );

  const handleDeleteSample = useCallback((slotId: CustomSampleId) => {
    audioEngine.removeCustomSample(slotId);
    delete customBlobsRef.current[slotId];
    void deleteStoredSample(slotId);
    setCustomSamples((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  }, []);

  const handleActivateSamplerInstrument = useCallback(() => {
    const existingIdx = quickSlotsRef.current.indexOf('sampler');
    if (existingIdx !== -1) {
      setActiveSlotIndex(existingIdx);
    } else {
      setQuickSlots((prev) => {
        const next = [...prev];
        next[activeSlotIndex] = 'sampler';
        return next;
      });
    }
  }, [activeSlotIndex]);

  // ---- Step Sequencer click ----
  const handleStepClick = useCallback(
    (step: number) => {
      void audioEngine.ensureStarted();
      const inst = activeInstrumentRef.current;
      const targetSection = getTargetSection();

      setEvents((prev) => {
        setUndoStack((stack) => [...stack.slice(-24), prev]);

        if (inst === 'drums') {
          const exists = prev.some(
            (ev) =>
              getEventSection(ev) === targetSection &&
              ev.step === step &&
              ev.instrument === 'drums' &&
              ev.notes[0] === activeDrumLane
          );
          if (exists) {
            return prev.filter(
              (ev) =>
                !(
                  getEventSection(ev) === targetSection &&
                  ev.step === step &&
                  ev.instrument === 'drums' &&
                  ev.notes[0] === activeDrumLane
                )
            );
          }
          const pad = DRUM_PADS.find((p) => p.id === activeDrumLane);
          audioEngine.triggerDrum(activeDrumLane);
          return [
            ...prev,
            {
              id: `${Date.now()}-${targetSection}-${step}-${activeDrumLane}`,
              section: targetSection,
              step,
              instrument: 'drums',
              type: 'drum',
              notes: [activeDrumLane],
              label: pad?.shortName ?? activeDrumLane,
              fullLabel: pad?.name ?? activeDrumLane,
              duration: '16n',
            },
          ];
        }

        if (inst === 'techno_kick') {
          const exists = prev.some(
            (ev) =>
              getEventSection(ev) === targetSection &&
              ev.step === step &&
              ev.instrument === 'techno_kick' &&
              ev.notes[0] === activeTechnoLane
          );
          if (exists) {
            return prev.filter(
              (ev) =>
                !(
                  getEventSection(ev) === targetSection &&
                  ev.step === step &&
                  ev.instrument === 'techno_kick' &&
                  ev.notes[0] === activeTechnoLane
                )
            );
          }
          const pad = TECHNO_PADS.find((p) => p.id === activeTechnoLane);
          audioEngine.triggerTechno(activeTechnoLane);
          return [
            ...prev,
            {
              id: `${Date.now()}-${targetSection}-${step}-${activeTechnoLane}`,
              section: targetSection,
              step,
              instrument: 'techno_kick',
              type: 'techno',
              notes: [activeTechnoLane],
              label: pad?.shortName ?? activeTechnoLane,
              fullLabel: pad?.name ?? activeTechnoLane,
              duration: '16n',
            },
          ];
        }

        if (inst === 'sampler') {
          const exists = prev.some(
            (ev) =>
              getEventSection(ev) === targetSection &&
              ev.step === step &&
              ev.instrument === 'sampler' &&
              ev.notes[0] === activeSampleLane
          );
          if (exists) {
            return prev.filter(
              (ev) =>
                !(
                  getEventSection(ev) === targetSection &&
                  ev.step === step &&
                  ev.instrument === 'sampler' &&
                  ev.notes[0] === activeSampleLane
                )
            );
          }
          const meta = customSamplesRef.current[activeSampleLane];
          if (!meta) {
            setSampleStudioOpen(true);
            return prev;
          }
          audioEngine.triggerCustomSample(activeSampleLane, undefined, samplerRateRef.current, {
            gain: meta.gain,
            pitch: meta.pitch,
            effect: meta.effect,
          });
          return [
            ...prev,
            {
              id: `${Date.now()}-${targetSection}-${step}-${activeSampleLane}`,
              section: targetSection,
              step,
              instrument: 'sampler',
              type: 'sample',
              notes: [activeSampleLane, String(samplerRateRef.current)],
              label: meta.name,
              fullLabel: meta.name,
              duration: '4n',
            },
          ];
        }

        const existingOnStep = prev.filter(
          (ev) =>
            getEventSection(ev) === targetSection &&
            ev.step === step &&
            ev.instrument === inst
        );
        if (existingOnStep.length > 0) {
          return prev.filter(
            (ev) =>
              !(
                getEventSection(ev) === targetSection &&
                ev.step === step &&
                ev.instrument === inst
              )
          );
        }

        const cfg = getInstrumentById(inst);
        const tonicChord = scaleRef.current.chords[0];
        const rawNotes = inst === 'ukulele' ? tonicChord.ukuleleNotes : tonicChord.notes;
        const notes = cfg.octaveOffset
          ? rawNotes.map((n) => transposeNote(n, cfg.octaveOffset!))
          : rawNotes;

        const stepDuration = inst === 'stylophone' ? '16n' : cfg.sustained ? '2n' : '4n';
        audioEngine.triggerChord(inst, notes, stepDuration, undefined, 0.78, false);
        return [
          ...prev,
          {
            id: `${Date.now()}-${targetSection}-${step}-${inst}`,
            section: targetSection,
            step,
            instrument: inst,
            type: 'chord',
            notes,
            label: tonicChord.symbol,
            fullLabel: `${tonicChord.symbol} — ${tonicChord.frenchName}`,
            duration: stepDuration,
            velocity: 0.78,
          },
        ];
      });
    },
    [activeDrumLane, activeSampleLane, activeTechnoLane, getTargetSection]
  );

  // ---- Mode Vrai Instrument : persistance, synchro auto instrument & jeu direct sur le manche/kalimba/piano ----
  useEffect(() => {
    try {
      localStorage.setItem(REAL_INSTRUMENT_MODE_KEY, realInstrumentOpen ? '1' : '0');
    } catch {
      // Ignore storage restrictions
    }
  }, [realInstrumentOpen]);

  useEffect(() => {
    if (
      activeInstrument === 'drums' ||
      activeInstrument === 'techno_kick' ||
      activeInstrument === 'sampler'
    ) {
      return;
    }
    setRealInstrumentView(getDefaultRealInstrumentView(activeInstrument));
  }, [activeInstrument]);

  useEffect(() => {
    return () => {
      if (directBoardTimerRef.current !== null) {
        window.clearTimeout(directBoardTimerRef.current);
      }
    };
  }, []);

  const handleToggleRealInstrument = useCallback(() => {
    setRealInstrumentOpen((prev) => {
      const next = !prev;
      if (next && viewModeRef.current === 'midi') {
        setViewMode('play');
      }
      flashDisplay(
        next ? 'Manche ON' : 'Manche OFF',
        next ? 'Repères cordes, cases, kalimba & piano actifs' : 'Vue clavier classique'
      );
      return next;
    });
  }, [flashDisplay]);

  const handleHoverGuideCue = useCallback((notes: string[], chordSymbol: string | null) => {
    if (notes.length === 0) {
      setHoveredGuideCue(null);
    } else {
      setHoveredGuideCue({ notes, chordSymbol });
    }
  }, []);

  const handlePlayDirectBoardNote = useCallback(
    (noteName: string, cueLabel: string) => {
      void audioEngine.ensureStarted().then(() => {
        const currentInst = activeInstrumentRef.current;
        const isPerc =
          currentInst === 'drums' || currentInst === 'techno_kick' || currentInst === 'sampler';
        const fallbackMap: Record<RealInstrumentView, InstrumentId> = {
          guitar: 'guitar',
          ukulele: 'ukulele',
          kalimba: 'kalimba',
          piano: 'piano',
          bass: 'synth_bass',
        };
        const playInst: InstrumentId = isPerc ? fallbackMap[realInstrumentView] : currentInst;
        const instInfo = getInstrumentById(playInst);
        const liveKey = `board-${noteName}-${Date.now()}`;

        const actualPlayed = audioEngine.attackLiveNote(liveKey, playInst, noteName, 0.86);
        window.setTimeout(() => {
          audioEngine.releaseLiveKey(liveKey);
        }, 420);

        setDirectBoardFlash({ note: noteName, at: Date.now() });
        if (directBoardTimerRef.current !== null) {
          window.clearTimeout(directBoardTimerRef.current);
        }
        directBoardTimerRef.current = window.setTimeout(() => {
          setDirectBoardFlash(null);
          directBoardTimerRef.current = null;
        }, 460);

        const midi = noteNameToMidi(noteName);
        const french = midi !== null ? midiToFrenchNote(midi) : noteName;
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: french,
          secondary: cueLabel,
          instrumentName: instInfo.name,
          timestamp: now,
        });

        if (
          gameOpenRef.current &&
          GUIDED_GAME_LESSONS[gameIndexRef.current]?.id === 'L26_REAL_BOARD_PLAY'
        ) {
          gameDirectBoardHitsRef.current += 1;
          advanceGameCounter('L26_REAL_BOARD_PLAY', gameDirectBoardHitsRef.current);
        }

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          writeStepRecordEvent({
            instrument: playInst,
            type: 'note',
            notes: [actualPlayed],
            label: french,
            fullLabel: `${french} (${cueLabel})`,
            duration: '8n',
            velocity: 0.84,
          });
          return;
        }

        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: playInst,
          type: 'note',
          notes: [actualPlayed],
          label: french,
          fullLabel: `${french} (${cueLabel})`,
          duration: '8n',
          velocity: 0.84,
        });
      });
    },
    [advanceGameCounter, realInstrumentView, recordEventIfArmed, writeStepRecordEvent]
  );

  // ---- MIDI Editor CRUD handlers ----
  const handleMidiAddEvent = useCallback((ev: Omit<LooperNoteEvent, 'id'>): string => {
    const id = `midi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const section = ev.section ?? activeSectionRef.current;
    setEvents((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return [...prev, { ...ev, section, id }];
    });
    return id;
  }, []);

  const handleMidiUpdateEvent = useCallback((id: string, patch: Partial<LooperNoteEvent>) => {
    setEvents((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return prev.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev));
    });
  }, []);

  const handleMidiDeleteEvent = useCallback((id: string) => {
    setEvents((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return prev.filter((ev) => ev.id !== id);
    });
  }, []);

  const handleMidiDuplicateEvent = useCallback((id: string) => {
    setEvents((prev) => {
      const target = prev.find((e) => e.id === id);
      if (!target) return prev;
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return [
        ...prev,
        {
          ...target,
          id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          step: (target.step + 1) % 16,
        },
      ];
    });
  }, []);

  const handleMidiPreviewEvent = useCallback(
    (ev: LooperNoteEvent) => {
      void audioEngine.ensureStarted().then(() => {
        playLooperEvent(ev);
      });
    },
    [playLooperEvent]
  );

  const handleMidiBatchUpdate = useCallback(
    (updater: (prev: LooperNoteEvent[]) => LooperNoteEvent[]) => {
      setEvents((prev) => {
        setUndoStack((stack) => [...stack.slice(-24), prev]);
        return updater(prev);
      });
    },
    []
  );

  const handleSoloTrack = useCallback((targetId: InstrumentId) => {
    setMutedTracks((prev) => {
      const ids = Array.from(
        new Set<InstrumentId>([
          ...quickSlotsRef.current,
          activeInstrumentRef.current,
          ...eventsRef.current.map((e) => e.instrument),
        ])
      );
      const otherIds = ids.filter((id) => id !== targetId);
      const isAlreadySolo =
        !prev[targetId] && otherIds.length > 0 && otherIds.every((id) => Boolean(prev[id]));
      if (isAlreadySolo) {
        return {};
      }
      const next: Partial<Record<InstrumentId, boolean>> = {};
      otherIds.forEach((id) => {
        next[id] = true;
      });
      next[targetId] = false;
      return next;
    });
  }, []);

  const handleSelectInstrumentFromMidi = useCallback((instId: InstrumentId) => {
    const idx = quickSlotsRef.current.indexOf(instId);
    if (idx !== -1) {
      setActiveSlotIndex(idx);
    } else {
      setQuickSlots((prev) => {
        const next = [...prev];
        next[activeSlotIndex] = instId;
        return next;
      });
    }
  }, [activeSlotIndex]);

  // ---- Track & Mixer handlers ----
  const handleChangeVolume = useCallback((id: InstrumentId, volume: number) => {
    audioEngine.setTrackVolume(id, volume);
    setTrackVolumes((prev) => ({ ...prev, [id]: volume }));
  }, []);

  const handleChangeTrackFx = useCallback((id: InstrumentId, next: TrackFxSettings) => {
    audioEngine.setTrackFx(id, next);
    setTrackFx((prev) => ({ ...prev, [id]: next }));
  }, []);

  const handleResetVolumes = useCallback(() => {
    INSTRUMENTS.forEach((inst) => audioEngine.setTrackVolume(inst.id, 80));
    setTrackVolumes({});
  }, []);

  // ---- Mode Sections dynamiques (A, B, C, D, E, F…) + Arrangeur ----
  const handleSelectSection = useCallback(
    (sec: SectionId) => {
      setActiveSection(sec);
      activeSectionRef.current = sec;
      if (!isPlayingRef.current || !chainSectionsRef.current) {
        setPlayingSection(sec);
        playingSectionRef.current = sec;
      }
      flashDisplay(`Section ${sec}`, '16 temps sélectionnés');
    },
    [flashDisplay]
  );

  const handleAddSection = useCallback((): SectionId => {
    const cur = sectionsRef.current;
    if (cur.length >= 64) {
      flashDisplay('Max 64', 'Limite de 64 sections atteinte');
      return cur[cur.length - 1] ?? 'A';
    }
    const nextSec = getNextSectionId(cur);
    const updated = [...cur, nextSec];
    setSections(updated);
    sectionsRef.current = updated;
    setActiveSection(nextSec);
    activeSectionRef.current = nextSec;
    if (!isPlayingRef.current) {
      setPlayingSection(nextSec);
      playingSectionRef.current = nextSec;
    }
    setChainSections(true);
    chainSectionsRef.current = true;
    flashDisplay(`Section ${nextSec}`, 'Nouvelle boucle de 16 temps créée');
    return nextSec;
  }, [flashDisplay]);

  const handleDuplicateSection = useCallback(
    (sourceSec: SectionId) => {
      const cur = sectionsRef.current;
      if (cur.length >= 64) {
        flashDisplay('Max 64', 'Limite de 64 sections atteinte');
        return;
      }
      const nextSec = getNextSectionId(cur);
      const updated = [...cur, nextSec];
      setSections(updated);
      sectionsRef.current = updated;

      setEvents((prev) => {
        const sourceEvents = prev.filter((ev) => getEventSection(ev) === sourceSec);
        setUndoStack((stack) => [...stack.slice(-24), prev]);
        const cloned = sourceEvents.map((ev, idx) => ({
          ...ev,
          id: `dup-${nextSec}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          section: nextSec,
        }));
        return [...prev, ...cloned];
      });

      setSectionLabels((prev) => {
        const srcLabel = prev[sourceSec];
        if (!srcLabel) return prev;
        return { ...prev, [nextSec]: `${srcLabel} 2`.slice(0, 24) };
      });

      setActiveSection(nextSec);
      activeSectionRef.current = nextSec;
      if (!isPlayingRef.current) {
        setPlayingSection(nextSec);
        playingSectionRef.current = nextSec;
      }
      setChainSections(true);
      chainSectionsRef.current = true;
      flashDisplay(`${sourceSec} → ${nextSec}`, 'Section dupliquée dans une nouvelle lettre');
    },
    [flashDisplay]
  );

  const handleDeleteSection = useCallback(
    (sec: SectionId) => {
      const cur = sectionsRef.current;
      if (cur.length <= 1) return;
      const idx = cur.indexOf(sec);
      if (idx === -1) return;
      const updated = cur.filter((s) => s !== sec);
      setSections(updated);
      sectionsRef.current = updated;

      setArrangement((prev) => {
        const cleaned = prev.filter((s) => s !== sec);
        arrangementRef.current = cleaned;
        return cleaned;
      });

      setSectionLabels((prev) => {
        if (!(sec in prev)) return prev;
        const copy = { ...prev };
        delete copy[sec];
        return copy;
      });

      setEvents((prev) => {
        const hasAny = prev.some((ev) => getEventSection(ev) === sec);
        if (!hasAny) return prev;
        setUndoStack((stack) => [...stack.slice(-24), prev]);
        return prev.filter((ev) => getEventSection(ev) !== sec);
      });

      if (activeSectionRef.current === sec) {
        const fallback = updated[Math.max(0, idx - 1)] ?? updated[0] ?? 'A';
        setActiveSection(fallback);
        activeSectionRef.current = fallback;
        setPlayingSection(fallback);
        playingSectionRef.current = fallback;
      }
      flashDisplay(`Sec. ${sec} suppr.`, 'Section retirée du morceau');
    },
    [flashDisplay]
  );

  const handleSetSectionLabel = useCallback((sec: SectionId, label: string) => {
    const cleaned = label.slice(0, 24);
    setSectionLabels((prev) => {
      const next = { ...prev };
      if (cleaned.trim().length === 0) {
        delete next[sec];
      } else {
        next[sec] = cleaned;
      }
      return next;
    });
  }, []);

  const handleToggleChainSections = useCallback(() => {
    setChainSections((prev) => {
      const next = !prev;
      chainSectionsRef.current = next;
      const arrLen = arrangementRef.current.length;
      const lastSec = sectionsRef.current[sectionsRef.current.length - 1] ?? 'D';
      flashDisplay(
        next ? (arrLen > 0 ? `Arr. (${arrLen})` : `A→${lastSec} ON`) : `Sec. ${activeSectionRef.current}`,
        next
          ? arrLen > 0
            ? `Lecture de l'arrangement (${arrLen} mesures)`
            : 'Enchaînement auto des sections'
          : 'Boucle sur la section active'
      );
      return next;
    });
  }, [flashDisplay]);

  const handleCopySectionToNext = useCallback(() => {
    const sourceSec =
      viewModeRef.current === 'midi' ? activeSectionRef.current : getTargetSection();
    const curSections = sectionsRef.current;
    const srcIdx = curSections.indexOf(sourceSec);

    let nextSec: SectionId;
    if (srcIdx >= 0 && srcIdx < curSections.length - 1) {
      nextSec = curSections[srcIdx + 1];
    } else if (curSections.length < 64) {
      nextSec = getNextSectionId(curSections);
      const updated = [...curSections, nextSec];
      setSections(updated);
      sectionsRef.current = updated;
    } else {
      nextSec = curSections[0] ?? 'A';
    }

    setEvents((prev) => {
      const sourceEvents = prev.filter((ev) => getEventSection(ev) === sourceSec);
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      const withoutTarget = prev.filter((ev) => getEventSection(ev) !== nextSec);
      const cloned = sourceEvents.map((ev, idx) => ({
        ...ev,
        id: `copy-${nextSec}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        section: nextSec,
      }));
      return [...withoutTarget, ...cloned];
    });

    setActiveSection(nextSec);
    activeSectionRef.current = nextSec;
    if (!isPlayingRef.current) {
      setPlayingSection(nextSec);
      playingSectionRef.current = nextSec;
    }
    setChainSections(true);
    chainSectionsRef.current = true;
    flashDisplay(`${sourceSec} → ${nextSec}`, 'Copié · Enchaînement des sections activé');
  }, [flashDisplay, getTargetSection]);

  const handleClearTrack = useCallback(
    (instId: InstrumentId) => {
      const targetSection =
        viewModeRef.current === 'midi' ? activeSectionRef.current : getTargetSection();
      setEvents((prev) => {
        const hasTrack = prev.some(
          (e) => e.instrument === instId && getEventSection(e) === targetSection
        );
        if (!hasTrack) return prev;
        setUndoStack((stack) => [...stack.slice(-24), prev]);
        return prev.filter(
          (e) => !(e.instrument === instId && getEventSection(e) === targetSection)
        );
      });
    },
    [getTargetSection]
  );

  const handleClearAll = useCallback(() => {
    const targetSection =
      viewModeRef.current === 'midi' ? activeSectionRef.current : getTargetSection();
    setEvents((prev) => {
      if (prev.length === 0) return prev;
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      const hasInSection = prev.some((e) => getEventSection(e) === targetSection);
      if (hasInSection) {
        return prev.filter((e) => getEventSection(e) !== targetSection);
      }
      return [];
    });
  }, [getTargetSection]);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      if (Array.isArray(previous)) {
        setEvents(previous);
      } else {
        setEvents(previous.events);
        setSequencerCursorStep(previous.cursorStep);
        sequencerCursorRef.current = previous.cursorStep;
        setActiveSection(previous.section);
        activeSectionRef.current = previous.section;
        if (!isPlayingRef.current) {
          setPlayingSection(previous.section);
          playingSectionRef.current = previous.section;
        }
      }
      return stack.slice(0, -1);
    });
  }, []);

  // ---- Multi-Song Management & Cloud Sync (PC <-> Téléphone) ----
  const isCloudVerified = Boolean(cloudUser && isEmailVerified);

  const currentWorkspacePayload = useMemo<WorkspaceSyncPayload>(
    () => ({
      songName: currentSongName,
      scaleId,
      bpm: fx.bpm,
      reverb: fx.reverb,
      filter: fx.filter,
      quickSlots,
      trackVolumes,
      trackFx,
      chainSections,
      sections,
      sectionLabels,
      arrangement,
      events,
    }),
    [
      arrangement,
      chainSections,
      currentSongName,
      events,
      fx.bpm,
      fx.filter,
      fx.reverb,
      quickSlots,
      scaleId,
      sectionLabels,
      sections,
      trackFx,
      trackVolumes,
    ]
  );

  // Auth listener (Google Popup/Redirect & Email/Password Firebase Auth)
  useEffect(() => {
    void getRedirectResult(auth).catch(() => {
      // Ignore redirect absence or cancellation
    });
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setIsEmailVerified(Boolean(user?.emailVerified));
      setAuthReady(true);
      if (!user) {
        profileReadyUidRef.current = null;
        setProfileReadyUid(null);
        setCloudSongs([]);
        setLastRemoteWorkspace(null);
        setPendingRemoteWorkspace(null);
        setSyncStatus('idle');
        setSyncMessage('');
      }
    });
    return unsub;
  }, []);

  // Instant zero-account sync via QR Code / Share Link (#klasynth=...)
  useEffect(() => {
    const consumeHashShare = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash;
      if (!hash || !extractShareToken(hash)) return;
      void decodeShareInputToWorkspace(hash).then((payload) => {
        if (!payload) return;
        applyWorkspacePayloadRef.current?.(payload, 'Reçu par QR Code / Lien');
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch {
          // Ignore history restriction
        }
      });
    };
    consumeHashShare();
    window.addEventListener('hashchange', consumeHashShare);
    return () => window.removeEventListener('hashchange', consumeHashShare);
  }, []);

  const handleRefreshEmailVerification = useCallback(async (): Promise<boolean> => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    const verified = Boolean(auth.currentUser?.emailVerified);
    if (verified && auth.currentUser) {
      // CRITICAL: force-refresh JWT so Firestore rules immediately see email_verified === true
      try {
        await auth.currentUser.getIdToken(true);
      } catch {
        // Ignore offline token refresh failure
      }
    }
    setIsEmailVerified(verified);
    setCloudUser(auth.currentUser);
    return verified;
  }, []);

  // Automatically detect when user returns to KlaSynth after clicking the verification link in their mail app
  useEffect(() => {
    if (!cloudUser || isEmailVerified) return;
    const onFocus = () => {
      void handleRefreshEmailVerification();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [cloudUser, handleRefreshEmailVerification, isEmailVerified]);

  // Live Firestore subscriptions when signed in & verified
  const verifiedUid = isCloudVerified ? cloudUser?.uid ?? null : null;
  useEffect(() => {
    if (!authReady || !verifiedUid) return;
    let cancelled = false;
    let unsubSongs: (() => void) | null = null;
    let unsubWorkspace: (() => void) | null = null;

    const displayName = cloudUser?.email?.split('@')[0] || 'Mon Studio';
    const initCloud = async () => {
      // Always force-refresh the ID token right after login/verification so Firestore never sees a stale unverified JWT
      try {
        await auth.currentUser?.getIdToken(true);
      } catch {
        // Continue with cached token if momentarily offline
      }
      if (cancelled) return;

      await ensureUserProfile(verifiedUid, displayName, deviceLabel);
      if (cancelled) return;

      profileReadyUidRef.current = verifiedUid;
      setProfileReadyUid(verifiedUid);
      setSyncStatus('synced');
      setSyncMessage('Connecté au cloud');

      unsubSongs = subscribeCloudSongs(
        verifiedUid,
        (remoteSongs) => {
          setCloudSongs(remoteSongs);
          setSavedSongs((localPrev) => {
            const map = new Map<string, SavedSong>();
            localPrev.forEach((s) => map.set(s.id, s));
            remoteSongs.forEach((rs) => {
              const existing = map.get(rs.id);
              if (!existing || rs.updatedAt >= existing.updatedAt) {
                map.set(rs.id, rs);
              }
            });
            const merged = Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
            persistSavedSongs(merged);
            return merged;
          });
        },
        () => {
          setSyncStatus('error');
          setSyncMessage('Synchronisation des morceaux momentanément indisponible');
        }
      );

      let initialWorkspaceSeen = false;
      unsubWorkspace = subscribeCloudWorkspace(
        verifiedUid,
        (remote) => {
          if (!remote) {
            initialWorkspaceSeen = true;
            return;
          }
          setLastRemoteWorkspace(remote);
          // Ne jamais recharger automatiquement un ancien morceau à l'ouverture :
          // on laisse toujours démarrer sur un nouveau morceau vierge.
          if (!initialWorkspaceSeen) {
            initialWorkspaceSeen = true;
            lastAppliedRemoteRevRef.current = Math.max(
              lastAppliedRemoteRevRef.current,
              remote.clientRev
            );
            lastPushedRevRef.current = Math.max(lastPushedRevRef.current, remote.clientRev);
            return;
          }

          const isFromOtherWrite =
            remote.clientRev !== lastPushedRevRef.current &&
            remote.clientRev > lastAppliedRemoteRevRef.current;

          if (!isFromOtherWrite) return;

          if (remote.clientRev > lastPushedRevRef.current) {
            setPendingRemoteWorkspace(remote);
          }
        },
        () => {
          setSyncStatus('error');
          setSyncMessage('Lecture cloud momentanément indisponible');
        }
      );
    };

    void initCloud().catch((err) => {
      if (!cancelled) {
        setSyncStatus('error');
        setSyncMessage(formatCloudErrorMessage(err));
      }
    });

    return () => {
      cancelled = true;
      unsubSongs?.();
      unsubWorkspace?.();
    };
  }, [authReady, cloudUser?.email, deviceLabel, verifiedUid]);

  const ensureCloudReady = useCallback(async (): Promise<boolean> => {
    if (!verifiedUid) return false;
    if (profileReadyUidRef.current === verifiedUid) return true;
    try {
      await auth.currentUser?.getIdToken(true);
      const displayName = cloudUser?.email?.split('@')[0] || 'Mon Studio';
      await ensureUserProfile(verifiedUid, displayName, deviceLabel);
      profileReadyUidRef.current = verifiedUid;
      setProfileReadyUid(verifiedUid);
      return true;
    } catch {
      return false;
    }
  }, [cloudUser?.email, deviceLabel, verifiedUid]);

  const handlePushWorkspaceNow = useCallback(async () => {
    if (!verifiedUid) return;
    setSyncStatus('syncing');
    setSyncMessage('Envoi vers le cloud…');
    const ready = await ensureCloudReady();
    if (!ready) {
      setSyncStatus('error');
      setSyncMessage('Impossible de joindre le cloud (vérifiez la connexion ou utilisez le QR Code)');
      return;
    }
    const rev = Date.now();
    lastPushedRevRef.current = rev;
    const snapshotHash = JSON.stringify(currentWorkspacePayload);
    try {
      await pushWorkspaceToCloud(verifiedUid, currentWorkspacePayload, deviceLabel, rev);
      lastPushedHashRef.current = snapshotHash;
      setSyncStatus('synced');
      setSyncMessage(
        `Envoyé à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
      );
      flashDisplay('Sync OK', 'Envoyé vers votre autre appareil');
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage(formatCloudErrorMessage(err));
    }
  }, [currentWorkspacePayload, deviceLabel, ensureCloudReady, flashDisplay, verifiedUid]);

  const handleFetchRemoteWorkspaceNow = useCallback(async () => {
    if (!verifiedUid) return;
    setSyncStatus('syncing');
    setSyncMessage('Récupération depuis le cloud…');
    const ready = await ensureCloudReady();
    if (!ready) {
      setSyncStatus('error');
      setSyncMessage('Impossible de joindre le cloud (vérifiez la connexion ou utilisez le QR Code)');
      return;
    }
    try {
      const remote = await fetchWorkspaceFromCloud(verifiedUid);
      if (!remote) {
        setSyncStatus('synced');
        setSyncMessage('Aucune session encore envoyée depuis l’autre appareil');
        return;
      }
      setLastRemoteWorkspace(remote);
      lastAppliedRemoteRevRef.current = Math.max(lastAppliedRemoteRevRef.current, remote.clientRev);
      lastPushedRevRef.current = Math.max(lastPushedRevRef.current, remote.clientRev);
      applyWorkspacePayloadRef.current?.(remote, `Reçu de ${remote.deviceLabel}`);
      setPendingRemoteWorkspace(null);
      setSyncStatus('synced');
      setSyncMessage(`Reçu de ${remote.deviceLabel}`);
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage(formatCloudErrorMessage(err));
    }
  }, [ensureCloudReady, verifiedUid]);

  // Debounced auto-sync (2.5s when idle, skipping no-op writes and never overwriting a non-empty cloud song with an empty device)
  useEffect(() => {
    if (!verifiedUid || profileReadyUid !== verifiedUid || !autoCloudSync || isPlaying || isRecording) {
      return;
    }
    // Ne jamais pousser automatiquement un nouveau morceau encore vide vers le cloud
    if (currentWorkspacePayload.events.length === 0) {
      return;
    }
    const hash = JSON.stringify(currentWorkspacePayload);
    if (hash === lastPushedHashRef.current) return;

    const timer = window.setTimeout(() => {
      if (profileReadyUidRef.current !== verifiedUid) return;
      const rev = Date.now();
      lastPushedRevRef.current = rev;
      setSyncStatus('syncing');
      void pushWorkspaceToCloud(verifiedUid, currentWorkspacePayload, deviceLabel, rev)
        .then(() => {
          lastPushedHashRef.current = hash;
          setSyncStatus('synced');
          setSyncMessage(
            `Sync auto (${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})`
          );
        })
        .catch(() => {
          setSyncStatus('error');
          setSyncMessage('En attente de réseau…');
        });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [
    autoCloudSync,
    currentWorkspacePayload,
    deviceLabel,
    isPlaying,
    isRecording,
    lastRemoteWorkspace,
    profileReadyUid,
    verifiedUid,
  ]);

  const applyWorkspacePayload = useCallback(
    (payload: WorkspaceSyncPayload, subtitle = 'Chargé') => {
      const needed = Array.from(
        new Set([...payload.quickSlots, ...payload.events.map((e) => e.instrument)])
      );
      audioEngine.preloadInstruments(needed);

      setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
      setScaleId(payload.scaleId);
      setQuickSlots(payload.quickSlots.length === 6 ? payload.quickSlots : DEFAULT_QUICK_SLOTS);
      setFx((prev) => ({
        ...prev,
        bpm: payload.bpm,
        reverb: payload.reverb,
        filter: payload.filter,
      }));
      setTrackVolumes(payload.trackVolumes ?? {});
      setTrackFx(payload.trackFx ?? {});
      INSTRUMENTS.forEach((inst) => {
        audioEngine.setTrackVolume(inst.id, payload.trackVolumes?.[inst.id] ?? 80);
        audioEngine.setTrackFx(inst.id, payload.trackFx?.[inst.id] ?? DEFAULT_TRACK_FX);
      });
      setMutedTracks({});
      setEvents(payload.events);
      setCurrentSongName(payload.songName);

      const nextArr = Array.isArray(payload.arrangement)
        ? payload.arrangement.filter((s): s is SectionId => isValidSectionId(s))
        : [];
      const nextSections = normalizeSectionsList(payload.sections, payload.events, nextArr);
      setSections(nextSections);
      sectionsRef.current = nextSections;
      setSectionLabels(payload.sectionLabels ?? {});
      setArrangement(nextArr);
      arrangementRef.current = nextArr;

      const hasMulti =
        new Set(payload.events.map((e) => getEventSection(e))).size > 1 || nextArr.length > 1;
      const nextChain = payload.chainSections ?? hasMulti;
      setChainSections(nextChain);
      chainSectionsRef.current = nextChain;
      const firstSec = nextSections[0] ?? 'A';
      setActiveSection(firstSec);
      activeSectionRef.current = firstSec;
      setPlayingSection(firstSec);
      playingSectionRef.current = firstSec;
      setPlayingOrderIdx(0);
      playingOrderIdxRef.current = 0;
      setHeroOverrideIndex(null);

      lastPushedHashRef.current = JSON.stringify(payload);
      flashDisplay(payload.songName.slice(0, 8), `${payload.bpm} BPM · ${subtitle}`);
    },
    [flashDisplay]
  );

  applyWorkspacePayloadRef.current = applyWorkspacePayload;

  const handlePullRemoteWorkspace = useCallback(() => {
    const target = pendingRemoteWorkspace ?? lastRemoteWorkspace;
    if (!target) return;
    lastAppliedRemoteRevRef.current = Math.max(lastAppliedRemoteRevRef.current, target.clientRev);
    lastPushedRevRef.current = Math.max(lastPushedRevRef.current, target.clientRev);
    applyWorkspacePayload(target, `Reçu de ${target.deviceLabel}`);
    setPendingRemoteWorkspace(null);
  }, [applyWorkspacePayload, lastRemoteWorkspace, pendingRemoteWorkspace]);

  const handleUploadAllLocalSongs = useCallback(async () => {
    if (!verifiedUid) return;
    setSyncStatus('syncing');
    setSyncMessage('Envoi de vos morceaux locaux…');
    const ready = await ensureCloudReady();
    if (!ready) {
      setSyncStatus('error');
      setSyncMessage('Impossible de joindre le cloud (réessayez ou reconnectez-vous)');
      return;
    }
    try {
      for (const song of savedSongs.slice(0, 50)) {
        await saveSongToCloud(verifiedUid, song, deviceLabel);
      }
      setSyncStatus('synced');
      setSyncMessage('Tous vos morceaux sont dans le cloud');
      flashDisplay('Cloud OK', `${savedSongs.length} morceaux synchronisés`);
    } catch {
      setSyncStatus('error');
      setSyncMessage('Certains morceaux n’ont pas pu être envoyés');
    }
  }, [deviceLabel, ensureCloudReady, flashDisplay, savedSongs, verifiedUid]);

  const handleSaveCurrentSong = useCallback(
    (asNew: boolean) => {
      const name = currentSongName.trim() || `Morceau ${savedSongs.length + 1}`;
      const id = !asNew && currentSongId ? currentSongId : createSongId();
      const entry: SavedSong = {
        id,
        name,
        updatedAt: Date.now(),
        scaleId,
        bpm: fx.bpm,
        reverb: fx.reverb,
        filter: fx.filter,
        quickSlots,
        trackVolumes,
        trackFx,
        chainSections,
        sections,
        sectionLabels,
        arrangement,
        events,
      };
      setSavedSongs((prev) => {
        const exists = prev.some((s) => s.id === id);
        const next = exists ? prev.map((s) => (s.id === id ? entry : s)) : [entry, ...prev];
        persistSavedSongs(next);
        return next;
      });
      setCurrentSongId(id);
      setCurrentSongName(name);

      if (verifiedUid && profileReadyUidRef.current === verifiedUid) {
        setSyncStatus('syncing');
        void saveSongToCloud(verifiedUid, entry, deviceLabel)
          .then(() => {
            setSyncStatus('synced');
            setSyncMessage(`« ${name} » sauvé dans le cloud`);
          })
          .catch(() => {
            setSyncStatus('error');
            setSyncMessage('Sauvé localement (cloud hors ligne)');
          });
      }
    },
    [
      arrangement,
      chainSections,
      currentSongId,
      currentSongName,
      deviceLabel,
      events,
      fx.bpm,
      fx.filter,
      fx.reverb,
      quickSlots,
      savedSongs.length,
      scaleId,
      sectionLabels,
      sections,
      trackFx,
      trackVolumes,
      verifiedUid,
    ]
  );

  const handleLoadSong = useCallback((song: SavedSong) => {
    const needed = Array.from(new Set([...song.quickSlots, ...song.events.map((e) => e.instrument)]));
    audioEngine.preloadInstruments(needed);

    setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
    setScaleId(song.scaleId);
    setQuickSlots(song.quickSlots.length === 6 ? song.quickSlots : DEFAULT_QUICK_SLOTS);
    setFx((prev) => ({
      ...prev,
      bpm: song.bpm,
      reverb: song.reverb,
      filter: song.filter,
    }));
    setTrackVolumes(song.trackVolumes ?? {});
    setTrackFx(song.trackFx ?? {});
    INSTRUMENTS.forEach((inst) => {
      audioEngine.setTrackVolume(inst.id, song.trackVolumes?.[inst.id] ?? 80);
      audioEngine.setTrackFx(inst.id, song.trackFx?.[inst.id] ?? DEFAULT_TRACK_FX);
    });
    setMutedTracks({});
    setEvents(song.events);
    setCurrentSongId(song.id);
    setCurrentSongName(song.name);

    const nextArr = Array.isArray(song.arrangement)
      ? song.arrangement.filter((s): s is SectionId => isValidSectionId(s))
      : [];
    const nextSections = normalizeSectionsList(song.sections, song.events, nextArr);
    setSections(nextSections);
    sectionsRef.current = nextSections;
    setSectionLabels(song.sectionLabels ?? {});
    setArrangement(nextArr);
    arrangementRef.current = nextArr;

    const hasMulti =
      new Set(song.events.map((e) => getEventSection(e))).size > 1 || nextArr.length > 1;
    const nextChain = song.chainSections ?? hasMulti;
    setChainSections(nextChain);
    chainSectionsRef.current = nextChain;
    const firstSec = nextSections[0] ?? 'A';
    setActiveSection(firstSec);
    activeSectionRef.current = firstSec;
    setPlayingSection(firstSec);
    playingSectionRef.current = firstSec;
    setPlayingOrderIdx(0);
    playingOrderIdxRef.current = 0;
    setHeroOverrideIndex(null);

    const now = Date.now();
    lastLiveDisplayRef.current = now;
    setActiveDisplay({
      primary: song.name.slice(0, 8),
      secondary: `${song.bpm} BPM · Chargé`,
      instrumentName: getInstrumentById(activeInstrumentRef.current).name,
      timestamp: now,
    });
  }, []);

  const handleDeleteSong = useCallback(
    (songId: string) => {
      setSavedSongs((prev) => {
        const next = prev.filter((s) => s.id !== songId);
        persistSavedSongs(next);
        return next;
      });
      if (currentSongId === songId) {
        setCurrentSongId(null);
      }
      if (verifiedUid && profileReadyUidRef.current === verifiedUid) {
        void deleteSongFromCloud(verifiedUid, songId).catch(() => {
          // Local delete already applied
        });
      }
    },
    [currentSongId, verifiedUid]
  );

  const handleNewBlankSong = useCallback(() => {
    stopTransport();
    setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
    setEvents([]);
    setMutedTracks({});
    setTrackFx({});
    INSTRUMENTS.forEach((inst) => {
      audioEngine.setTrackFx(inst.id, DEFAULT_TRACK_FX);
    });
    setFx((prev) => ({
      ...prev,
      bpm: 100,
      reverb: 24,
      filter: 100,
    }));
    setCurrentSongId(null);
    setCurrentSongName('Nouveau morceau');
    setSections([...DEFAULT_SECTIONS]);
    sectionsRef.current = [...DEFAULT_SECTIONS];
    setSectionLabels({});
    setArrangement([]);
    arrangementRef.current = [];
    setActiveSection('A');
    activeSectionRef.current = 'A';
    setPlayingSection('A');
    playingSectionRef.current = 'A';
    setPlayingOrderIdx(0);
    playingOrderIdxRef.current = 0;
    setChainSections(false);
    chainSectionsRef.current = false;
    flashDisplay('Nouveau', 'Grille vierge prête à composer');
  }, [flashDisplay, stopTransport]);

  const handleLoadPreset = useCallback(
    (preset: PresetGroove) => {
      void audioEngine.ensureStarted().then(() => {
        const needed = Array.from(new Set(preset.events.map((e) => e.instrument)));
        audioEngine.preloadInstruments(needed);

        // Si le rythme utilise Techno Boum-Boum, le rendre directement accessible sur la touche 6
        if (needed.includes('techno_kick')) {
          const existingIdx = quickSlotsRef.current.indexOf('techno_kick');
          if (existingIdx !== -1) {
            setActiveSlotIndex(existingIdx);
          } else {
            setQuickSlots((prev) => {
              const next = [...prev];
              next[5] = 'techno_kick';
              return next;
            });
            setActiveSlotIndex(5);
          }
        }

        const nextSections = normalizeSectionsList(undefined, preset.events);
        setSections(nextSections);
        sectionsRef.current = nextSections;
        setSectionLabels({});
        setArrangement([]);
        arrangementRef.current = [];

        const hasMulti = new Set(preset.events.map((e) => getEventSection(e))).size > 1;
        const nextChain = preset.chainSections ?? hasMulti;
        setChainSections(nextChain);
        chainSectionsRef.current = nextChain;
        setActiveSection('A');
        activeSectionRef.current = 'A';
        setPlayingSection('A');
        playingSectionRef.current = 'A';
        setPlayingOrderIdx(0);
        playingOrderIdxRef.current = 0;

        setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
        setScaleId(preset.scaleId);
        setFx((prev) => ({ ...prev, bpm: preset.bpm }));
        setMutedTracks({});
        setCurrentSongId(null);
        setCurrentSongName(preset.name);
        const loadedEvents = preset.events.map((ev, idx) => ({
          ...ev,
          id: `preset-${preset.id}-${idx}-${Date.now()}`,
        }));
        setEvents(loadedEvents);

        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: preset.name,
          secondary: `${preset.bpm} BPM${nextChain ? ' · A→B' : ''}`,
          instrumentName: getInstrumentById(activeInstrumentRef.current).name,
          timestamp: now,
        });

        setHeroOverrideIndex(null);
        if (autoOpenLcdOnPlayRef.current) {
          setPocketLcdOpen(true);
        }

        if (!isPlayingRef.current) {
          void startTransport();
        }
      });
    },
    [startTransport]
  );

  const handlePickInstrument = useCallback(
    (instrumentId: InstrumentId, slotIndex: number, replaceTrackNotes = true) => {
      void audioEngine.ensureStarted();
      audioEngine.loadInstrument(instrumentId);
      heldChordsRef.current = [];
      audioEngine.releaseAllLive();

      const prevSlots = quickSlotsRef.current;
      const previousId = prevSlots[slotIndex];
      const existingIndex = prevSlots.indexOf(instrumentId);
      const prevCfg = previousId ? getInstrumentById(previousId) : null;
      const nextCfg = getInstrumentById(instrumentId);

      // Si on remplace un instrument mélodique qui a déjà des notes (ex. piste MIDI ou boucle)
      // par un autre instrument mélodique non présent sur une autre touche, on bascule aussi le son de ses notes !
      let reassignedCount = 0;
      if (
        replaceTrackNotes &&
        previousId &&
        previousId !== instrumentId &&
        existingIndex === -1 &&
        prevCfg?.kind === 'melodic' &&
        nextCfg.kind === 'melodic'
      ) {
        const hasExistingNotes = eventsRef.current.some((ev) => ev.instrument === previousId);
        if (hasExistingNotes) {
          reassignedCount = eventsRef.current.filter((ev) => ev.instrument === previousId).length;
          setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
          setEvents((prev) =>
            prev.map((ev) => (ev.instrument === previousId ? { ...ev, instrument: instrumentId } : ev))
          );
        }
      }

      setQuickSlots((prev) => {
        const next = [...prev];
        const idx = next.indexOf(instrumentId);
        if (idx !== -1 && idx !== slotIndex) {
          next[idx] = next[slotIndex];
        }
        next[slotIndex] = instrumentId;
        return next;
      });
      setActiveSlotIndex(slotIndex);

      const now = Date.now();
      lastLiveDisplayRef.current = now;
      setActiveDisplay({
        primary: nextCfg.shortName,
        secondary:
          reassignedCount > 0 && prevCfg
            ? `${reassignedCount} notes de ${prevCfg.shortName} → ${nextCfg.name}`
            : nextCfg.description,
        instrumentName: nextCfg.name,
        timestamp: now,
      });
    },
    []
  );

  const handleStutterChange = useCallback((active: boolean) => {
    void audioEngine.ensureStarted().then(() => {
      audioEngine.setStutter(active);
      setFx((prev) => ({ ...prev, stutterActive: active }));
    });
  }, []);

  const handleFilterRiseChange = useCallback((active: boolean) => {
    void audioEngine.ensureStarted().then(() => {
      audioEngine.setFilterRise(active);
      setFx((prev) => ({ ...prev, filterRiseActive: active }));
    });
  }, []);

  // Clavier Bluetooth & PC 100% complet (position physique KeyboardEvent.code)
  useEffect(() => {
    const REPEATABLE_CODES = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'BracketLeft',
      'BracketRight',
      'Comma',
      'Period',
    ]);

    const isTextEntryElement = (el: HTMLElement | null): boolean => {
      if (!el) return false;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') {
        const t = (el as HTMLInputElement).type;
        return !['range', 'checkbox', 'radio', 'button', 'submit', 'color'].includes(t);
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;

      // Ctrl+Z / Cmd+Z pour Annuler (sauf si saisie dans un vrai champ texte — les curseurs BPM/Volume ne bloquent jamais les notes !)
      const target = e.target as HTMLElement | null;
      const isTyping = isTextEntryElement(target);

      // Appui rapide seul sur Shift = Annuler la dernière action (sans gêner Shift + autre touche)
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !anyOverlayOpenRef.current && !isTyping) {
          shiftTapStartedAtRef.current = performance.now();
        }
        return;
      }
      // Toute autre touche pressée annule la détection "Shift seul" (c'est une combinaison Shift+X)
      shiftTapStartedAtRef.current = null;

      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        if (!isTyping && code === 'KeyZ') {
          e.preventDefault();
          handleUndo();
          flashDisplay('Annuler', 'Dernière action annulée');
        }
        return;
      }
      if (e.altKey) return;

      // Quand une fenêtre / menu est ouvert, elle gère sa propre navigation clavier
      if (anyOverlayOpenRef.current) {
        return;
      }

      if (isTyping) return;
      if (e.repeat && !REPEATABLE_CODES.has(code)) return;

      // Échap : tout arrêter proprement (lecture + enregistrement + notes)
      if (code === 'Escape') {
        e.preventDefault();
        stopTransport();
        heldChordsRef.current = [];
        audioEngine.releaseAllLive();
        setPressedCodes(new Set());
        flashDisplay('Stop', 'Lecture et notes arrêtées');
        return;
      }

      // Tab : basculer Mode Jouer ↔ Mode MIDI
      if (code === 'Tab') {
        e.preventDefault();
        const nextMode: AppViewMode = viewModeRef.current === 'play' ? 'midi' : 'play';
        setViewMode(nextMode);
        flashDisplay(nextMode === 'midi' ? 'MIDI' : 'Jouer', nextMode === 'midi' ? 'Édition visuelle des notes' : 'Clavier en direct');
        return;
      }

      // Espace : Lecture / Pause (Shift + Espace en mode Pas à pas : Silence)
      if (code === 'Space') {
        e.preventDefault();
        if (
          e.shiftKey &&
          stepRecActiveRef.current &&
          !isPlayingRef.current &&
          viewModeRef.current === 'play'
        ) {
          handleStepRecRest();
          return;
        }
        const willPlay = !isPlayingRef.current;
        handleTogglePlay();
        flashDisplay(willPlay ? 'Lecture' : 'Pause', willPlay ? 'Boucle en cours' : 'Boucle en pause');
        return;
      }

      // Entrée : Enregistrer en direct | Shift + Entrée : Mode Pas à pas sans défilement
      if (code === 'Enter') {
        e.preventDefault();
        if (e.shiftKey && viewModeRef.current === 'play') {
          handleToggleStepRec();
          return;
        }
        const willRec = !isPlayingRef.current || !isRecordingRef.current;
        handleToggleRec();
        flashDisplay(willRec ? 'REC ●' : 'REC Off', willRec ? 'Enregistrement actif' : 'Enregistrement arrêté');
        return;
      }

      // Touches 1 à 6 (rangée du haut ou pavé numérique) -> sélectionne l'un des 6 instruments rapides
      const numpadSlotIdx =
        code.startsWith('Numpad') && code.length === 7
          ? Number(code.slice(6)) - 1
          : -1;
      const slotIdx =
        (SLOT_CODES as readonly string[]).indexOf(code) !== -1
          ? (SLOT_CODES as readonly string[]).indexOf(code)
          : numpadSlotIdx >= 0 && numpadSlotIdx <= 5
            ? numpadSlotIdx
            : -1;
      if (slotIdx !== -1) {
        e.preventDefault();
        void audioEngine.ensureStarted();
        heldChordsRef.current = [];
        audioEngine.releaseAllLive();
        setActiveSlotIndex(slotIdx);
        const picked = getInstrumentById(quickSlotsRef.current[slotIdx]);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: picked.shortName,
          secondary: picked.description,
          instrumentName: picked.name,
          timestamp: now,
        });
        return;
      }

      // Rangée du haut ou pavé numérique (7, 8, 9, 0, -, =, `) : tous les menus & fenêtres
      if (code === 'Digit7' || code === 'Numpad7') {
        e.preventDefault();
        closeAllOverlays();
        setLibrarySlotTarget(activeSlotIndexRef.current);
        return;
      }
      if (code === 'Digit8' || code === 'Numpad8') {
        e.preventDefault();
        closeAllOverlays();
        setPresetMenuOpen(true);
        return;
      }
      if (code === 'Digit9' || code === 'Numpad9') {
        e.preventDefault();
        closeAllOverlays();
        setSongsModalOpen(true);
        return;
      }
      if (code === 'Digit0' || code === 'Numpad0') {
        e.preventDefault();
        closeAllOverlays();
        setMixerOpen(true);
        return;
      }
      if (code === 'Minus') {
        e.preventDefault();
        closeAllOverlays();
        setSampleStudioOpen(true);
        return;
      }
      if (code === 'Equal') {
        e.preventDefault();
        closeAllOverlays();
        setGuideOpen(true);
        return;
      }
      // N (ou / en secours) : Effets & Volume fin de l'instrument actif
      if (code === 'KeyN' || code === 'Slash') {
        e.preventDefault();
        closeAllOverlays();
        setInstrumentFxOpen(true);
        return;
      }
      if (code === 'Backquote') {
        e.preventDefault();
        setKeyboardLayout((prev) => {
          const next = prev === 'qwerty' ? 'azerty' : 'qwerty';
          flashDisplay(next.toUpperCase(), 'Affichage du clavier changé');
          return next;
        });
        return;
      }

      // B (ou \ / * en secours) : Boucle complète (Enchaîner les sections A→D / Arrangeur)
      if (code === 'KeyB' || code === 'Backslash') {
        e.preventDefault();
        handleToggleChainSections();
        return;
      }

      // Shift + G : Activer / Désactiver le Mode Vrai Instrument (Manche Guitare/Ukulélé, Kalimba, Piano)
      if (code === 'KeyG' && e.shiftKey) {
        e.preventDefault();
        handleToggleRealInstrument();
        return;
      }

      // Shift + J : Activer / Désactiver le Mode Jeu progressif (10 niveaux)
      if (code === 'KeyJ' && e.shiftKey) {
        e.preventDefault();
        handleToggleGame();
        return;
      }

      // Shift + S : Ouvrir la fenêtre Synchronisation PC <-> Téléphone
      if (code === 'KeyS' && e.shiftKey) {
        e.preventDefault();
        closeAllOverlays();
        setCloudSyncOpen(true);
        return;
      }

      // C : Clic / Métronome On-Off | Shift+C : Copier la section vers la suivante
      if (code === 'KeyC') {
        e.preventDefault();
        if (e.shiftKey) {
          handleCopySectionToNext();
          return;
        }
        setMetronomeOn((prev) => {
          const next = !prev;
          flashDisplay(next ? 'Clic ON' : 'Clic OFF', next ? 'Métronome activé' : 'Métronome coupé');
          return next;
        });
        return;
      }

      // M (vraie touche M en AZERTY comme en QWERTY) : Muet (Couper / Remettre le son de l'instrument actif)
      if (!e.shiftKey && isMuteKeyEvent(e, keyboardLayoutRef.current)) {
        e.preventDefault();
        const inst = activeInstrumentRef.current;
        const cfg = getInstrumentById(inst);
        setMutedTracks((prev) => {
          const nextMuted = !prev[inst];
          flashDisplay(nextMuted ? 'Muet' : 'Actif', `${cfg.shortName} ${nextMuted ? 'coupé' : 'réactivé'}`);
          return { ...prev, [inst]: nextMuted };
        });
        return;
      }

      // O / P : Gamme précédente / suivante (juste à droite de la rangée d'accords)
      // Shift + P : Piste Batterie / Techno / Bruitage suivante
      if (code === 'KeyO' || code === 'KeyP') {
        e.preventDefault();
        if (code === 'KeyP' && e.shiftKey) {
          if (activeInstrumentRef.current === 'drums') {
            const idx = DRUM_SEQUENCER_LANES.indexOf(activeDrumLaneRef.current);
            const nextLane = DRUM_SEQUENCER_LANES[(idx + 1) % DRUM_SEQUENCER_LANES.length];
            setActiveDrumLane(nextLane);
            const pad = DRUM_PADS.find((p) => p.id === nextLane);
            flashDisplay(pad?.shortName ?? nextLane, 'Piste batterie 16 temps');
          } else if (activeInstrumentRef.current === 'techno_kick') {
            const idx = TECHNO_SEQUENCER_LANES.indexOf(activeTechnoLaneRef.current);
            const nextLane = TECHNO_SEQUENCER_LANES[(idx + 1) % TECHNO_SEQUENCER_LANES.length];
            setActiveTechnoLane(nextLane);
            const pad = TECHNO_PADS.find((p) => p.id === nextLane);
            flashDisplay(pad?.shortName ?? nextLane, 'Piste Techno 16 temps');
          } else if (activeInstrumentRef.current === 'sampler') {
            const idx = CUSTOM_SAMPLE_SLOTS.findIndex((s) => s.id === activeSampleLaneRef.current);
            const nextSlot = CUSTOM_SAMPLE_SLOTS[(idx + 1) % CUSTOM_SAMPLE_SLOTS.length];
            setActiveSampleLane(nextSlot.id);
            const label = customSamplesRef.current[nextSlot.id]?.name ?? nextSlot.defaultName;
            flashDisplay(label.slice(0, 8), 'Piste bruitage 16 temps');
          }
          return;
        }
        const idx = SCALES.findIndex((s) => s.id === scaleIdRef.current);
        const delta = code === 'KeyP' ? 1 : -1;
        const nextScale = SCALES[(idx + delta + SCALES.length) % SCALES.length];
        setScaleId(nextScale.id);
        flashDisplay(nextScale.name, `Gamme · ${nextScale.mood}`);
        return;
      }

      // En mode MIDI, MidiEditorView gère la grille, les flèches et les touches de retouche
      if (viewModeRef.current === 'midi') {
        return;
      }

      // ---- MODE JOUER : commandes de boucle, effets et jeu en direct ----

      // Retour : effacer piste active | Shift+Retour ou Suppr : tout effacer
      if (code === 'Delete' || (code === 'Backspace' && e.shiftKey)) {
        e.preventDefault();
        handleClearAll();
        flashDisplay('Vidé', 'Toute la boucle effacée');
        return;
      }
      if (code === 'Backspace') {
        e.preventDefault();
        const cfg = getInstrumentById(activeInstrumentRef.current);
        handleClearTrack(activeInstrumentRef.current);
        flashDisplay('Effacé', `Piste ${cfg.shortName} vidée`);
        return;
      }

      // V : Changer le mode Arpégiateur / Variation (Normal -> Arpège ↑ -> Arpège ↕ -> Rythme)
      if (code === 'KeyV') {
        e.preventDefault();
        const idx = ARP_MODES.findIndex((m) => m.id === arpModeRef.current);
        const next = ARP_MODES[(idx + 1) % ARP_MODES.length];
        setArpMode(next.id);
        flashDisplay(next.label, next.hint);
        return;
      }

      // Shift + D en mode Pas à pas : Durée des notes (¼t → ½t → 1t → 2t → 4t)
      if (code === 'KeyD' && e.shiftKey && stepRecActiveRef.current) {
        e.preventDefault();
        const idx = STEP_REC_OPTIONS.findIndex((o) => o.span === stepRecSpanRef.current);
        const nextOpt = STEP_REC_OPTIONS[(idx + 1) % STEP_REC_OPTIONS.length];
        handleChangeStepRecSpan(nextOpt.span);
        return;
      }

      // ← / → : Déplacer le curseur sur les 16 temps | Shift + ← / → : Section précédente / suivante | L : Cocher
      if (code === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) {
          const curSecs = sectionsRef.current;
          const idx = Math.max(0, curSecs.indexOf(activeSectionRef.current));
          const prevSec = curSecs[(idx + curSecs.length - 1) % curSecs.length] ?? 'A';
          handleSelectSection(prevSec);
          return;
        }
        setSequencerCursorStep((prev) => (prev + 15) % 16);
        return;
      }
      if (code === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) {
          const curSecs = sectionsRef.current;
          const idx = Math.max(0, curSecs.indexOf(activeSectionRef.current));
          const nextSec = curSecs[(idx + 1) % curSecs.length] ?? 'A';
          handleSelectSection(nextSec);
          return;
        }
        setSequencerCursorStep((prev) => (prev + 1) % 16);
        return;
      }
      if (code === 'KeyL') {
        e.preventDefault();
        if (e.shiftKey) {
          handleOpenPocketLcd();
          return;
        }
        const step = sequencerCursorRef.current;
        handleStepClick(step);
        flashDisplay(`Temps ${step + 1}`, 'Case modifiée au clavier');
        return;
      }

      // Shift + ↑ / ↓ : Volume direct de l'instrument actif ±5% | ↑ / ↓ : Vitesse (BPM) +2 / -2
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        e.preventDefault();
        if (e.shiftKey) {
          const inst = activeInstrumentRef.current;
          const cfg = getInstrumentById(inst);
          const currentVol = trackVolumesRef.current[inst] ?? 80;
          const nextVol = Math.max(0, Math.min(100, currentVol + (code === 'ArrowUp' ? 5 : -5)));
          handleChangeVolume(inst, nextVol);
          flashDisplay(`Vol ${nextVol}%`, `Volume · ${cfg.shortName}`);
          return;
        }
        const delta = code === 'ArrowUp' ? 2 : -2;
        setFx((prev) => {
          const bpm = Math.max(60, Math.min(165, prev.bpm + delta));
          flashDisplay(`${bpm} BPM`, 'Vitesse du rythme');
          return { ...prev, bpm };
        });
        return;
      }

      // ^ / $ (QWERTY [ / ]) : Réverbe -5% / +5%
      if (code === 'BracketLeft' || code === 'BracketRight') {
        e.preventDefault();
        const delta = code === 'BracketRight' ? 5 : -5;
        setFx((prev) => {
          const reverb = Math.max(0, Math.min(100, prev.reverb + delta));
          flashDisplay(`Rév ${reverb}%`, 'Réverbe & ambiance');
          return { ...prev, reverb };
        });
        return;
      }

      // ; / : (QWERTY , / .) : Filtre -5% / +5%
      if (code === 'Comma' || code === 'Period') {
        e.preventDefault();
        const delta = code === 'Period' ? 5 : -5;
        setFx((prev) => {
          const filter = Math.max(0, Math.min(100, prev.filter + delta));
          flashDisplay(`Fil ${filter}%`, 'Clarté du filtre');
          return { ...prev, filter };
        });
        return;
      }

      // U / I : Effets live à maintenir (Haché / Montée) · Shift+U / Shift+I : Stylophone Glissé / Vibrato
      if (code === 'KeyU') {
        e.preventDefault();
        if (e.shiftKey) {
          setFx((prev) => {
            const next = !prev.styloGlide;
            flashDisplay(next ? 'Glissé ON' : 'Glissé OFF', 'Stylophone · Notes glissées');
            return { ...prev, styloGlide: next };
          });
          return;
        }
        handleStutterChange(true);
        return;
      }
      if (code === 'KeyI') {
        e.preventDefault();
        if (e.shiftKey) {
          setFx((prev) => {
            const next = !prev.styloVibrato;
            flashDisplay(next ? 'Vibr. ON' : 'Vibr. OFF', 'Stylophone · Vibrato');
            return { ...prev, styloVibrato: next };
          });
          return;
        }
        handleFilterRiseChange(true);
        return;
      }
      if (code === 'KeyZ') {
        e.preventDefault();
        setOctaveShift((prev) => {
          const next = Math.max(-1, prev - 1);
          flashDisplay(`Oct ${next > 0 ? `+${next}` : next}`, 'Plus grave');
          return next;
        });
        return;
      }
      if (code === 'KeyX') {
        e.preventDefault();
        setOctaveShift((prev) => {
          const next = Math.min(1, prev + 1);
          flashDisplay(`Oct ${next > 0 ? `+${next}` : next}`, 'Plus aigu');
          return next;
        });
        return;
      }

      const chordIdx = scaleRef.current.chords.findIndex((c) => c.code === code);
      if (chordIdx !== -1) {
        e.preventDefault();
        if (activeInstrumentRef.current === 'drums') {
          handleTriggerDrumCombo(chordIdx, code);
        } else if (activeInstrumentRef.current === 'techno_kick') {
          handleTriggerTechnoCombo(chordIdx, code);
        } else if (activeInstrumentRef.current === 'sampler') {
          if (chordIdx === 5) {
            setSampleStudioOpen(true);
          } else {
            const rate = SAMPLER_RATES[chordIdx] ?? 1;
            setSamplerPlaybackRate(rate);
            flashDisplay(`×${rate}`, 'Vitesse des bruitages');
          }
        } else {
          handlePressChord(scaleRef.current.chords[chordIdx]);
        }
        return;
      }

      const melodyIdx = scaleRef.current.melody.findIndex((m) => m.code === code);
      if (melodyIdx !== -1) {
        e.preventDefault();
        if (activeInstrumentRef.current === 'drums') {
          const pad = DRUM_PADS[melodyIdx];
          if (pad) handleTriggerDrum(pad.id, code);
        } else if (activeInstrumentRef.current === 'techno_kick') {
          const pad = TECHNO_PADS[melodyIdx];
          if (pad) handleTriggerTechno(pad.id, code);
        } else if (activeInstrumentRef.current === 'sampler') {
          const slot = CUSTOM_SAMPLE_SLOTS[melodyIdx];
          if (slot) handleTriggerCustomSample(slot.id, code);
        } else {
          handlePressMelody(scaleRef.current.melody[melodyIdx]);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        const startedAt = shiftTapStartedAtRef.current;
        shiftTapStartedAtRef.current = null;
        if (startedAt !== null && performance.now() - startedAt < 550 && !anyOverlayOpenRef.current) {
          const target = e.target as HTMLElement | null;
          if (!isTextEntryElement(target)) {
            handleUndo();
            flashDisplay('Annuler', 'Dernière action annulée (Shift)');
          }
        }
        return;
      }
      if (code === 'KeyU') {
        handleStutterChange(false);
        return;
      }
      if (code === 'KeyI') {
        handleFilterRiseChange(false);
        return;
      }
      const chordSlot = scaleRef.current.chords.find((c) => c.code === code);
      if (chordSlot) {
        handleReleaseChord(chordSlot);
        return;
      }
      const melodySlot = scaleRef.current.melody.find((m) => m.code === code);
      if (melodySlot) {
        handleReleaseMelody(melodySlot);
      }
    };

    const onWindowBlur = () => {
      shiftTapStartedAtRef.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    closeAllOverlays,
    flashDisplay,
    handleChangeStepRecSpan,
    handleChangeVolume,
    handleClearAll,
    handleClearTrack,
    handleCopySectionToNext,
    handleFilterRiseChange,
    handleOpenPocketLcd,
    handlePressChord,
    handlePressMelody,
    handleReleaseChord,
    handleReleaseMelody,
    handleSelectSection,
    handleStepClick,
    handleStepRecRest,
    handleStutterChange,
    handleToggleChainSections,
    handleTogglePlay,
    handleToggleRealInstrument,
    handleToggleRec,
    handleToggleStepRec,
    handleTriggerCustomSample,
    handleTriggerDrum,
    handleTriggerDrumCombo,
    handleTriggerTechno,
    handleTriggerTechnoCombo,
    handleUndo,
    stopTransport,
  ]);

  const sectionCounts = useMemo<Record<SectionId, number>>(() => {
    const counts: Record<SectionId, number> = {};
    for (const sec of sections) {
      counts[sec] = 0;
    }
    for (const ev of events) {
      const sec = getEventSection(ev);
      counts[sec] = (counts[sec] ?? 0) + 1;
    }
    return counts;
  }, [events, sections]);

  const activeSections = useMemo<SectionId[]>(() => {
    return resolvePlaybackSequence(sections, events, arrangement, activeSection);
  }, [activeSection, arrangement, events, sections]);

  const displayedSection: SectionId = isPlaying && chainSections ? playingSection : activeSection;

  const trackEventCounts = useMemo(() => {
    const counts: Partial<Record<InstrumentId, number>> = {};
    for (const ev of events) {
      if (getEventSection(ev) !== displayedSection) continue;
      counts[ev.instrument] = (counts[ev.instrument] || 0) + 1;
    }
    return counts;
  }, [displayedSection, events]);

  // Notes & accord à illuminer en temps réel sur le Mode Vrai Instrument (jeu direct + suivi boucle/MIDI + survol)
  const liveGuideState = useMemo<{ notes: string[]; chordSymbol: string | null }>(() => {
    if (!realInstrumentOpen) return { notes: [], chordSymbol: null };

    const instInfo = getInstrumentById(activeInstrument);
    const liveNotes: string[] = [];
    let liveChordSymbol: string | null = null;
    const isMelodicActive =
      activeInstrument !== 'drums' &&
      activeInstrument !== 'techno_kick' &&
      activeInstrument !== 'sampler';

    if (isMelodicActive && pressedCodes.size > 0) {
      for (const chord of scale.chords) {
        if (pressedCodes.has(chord.code)) {
          liveChordSymbol = chord.symbol;
          const base = activeInstrument === 'ukulele' ? chord.ukuleleNotes : chord.notes;
          for (const n of base) {
            liveNotes.push(instInfo.octaveOffset ? transposeNote(n, instInfo.octaveOffset) : n);
          }
        }
      }
      for (const slot of scale.melody) {
        if (pressedCodes.has(slot.code)) {
          const resolved = resolveMelodyDoubleNotes(
            slot,
            scale,
            activeInstrument,
            octaveShift,
            melodyDoubleMode
          );
          for (const n of resolved.finalNotes) {
            liveNotes.push(n);
          }
        }
      }
    }

    if (directBoardFlash) {
      liveNotes.push(directBoardFlash.note);
    }

    if (liveNotes.length > 0) {
      return { notes: liveNotes, chordSymbol: liveChordSymbol };
    }

    if (isPlaying) {
      const stepEvents = events.filter(
        (ev) =>
          getEventSection(ev) === displayedSection &&
          ev.step === currentStep &&
          (ev.type === 'note' || ev.type === 'chord') &&
          !mutedTracks[ev.instrument]
      );
      if (stepEvents.length > 0) {
        const activeInstEvents = isMelodicActive
          ? stepEvents.filter((ev) => ev.instrument === activeInstrument)
          : [];
        const chosen = activeInstEvents.length > 0 ? activeInstEvents : stepEvents;
        const stepNotes: string[] = [];
        let stepChord: string | null = null;
        for (const ev of chosen) {
          if (ev.type === 'chord' && !stepChord) {
            stepChord = ev.label;
          } else if (ev.type === 'note' && !stepChord) {
            stepChord = extractArpeggioChordSymbol(ev.fullLabel);
          }
          for (const n of ev.notes) {
            stepNotes.push(n);
          }
        }
        return { notes: stepNotes, chordSymbol: stepChord };
      }
    }

    if (hoveredGuideCue && hoveredGuideCue.notes.length > 0) {
      return hoveredGuideCue;
    }

    return { notes: [], chordSymbol: null };
  }, [
    activeInstrument,
    currentStep,
    directBoardFlash,
    displayedSection,
    events,
    hoveredGuideCue,
    isPlaying,
    melodyDoubleMode,
    mutedTracks,
    octaveShift,
    pressedCodes,
    realInstrumentOpen,
    scale.chords,
    scale.melody,
  ]);

  const aiCoachContext = useMemo<AiCoachContextSnapshot>(() => {
    const curLesson = GUIDED_GAME_LESSONS[gameIndex];
    return {
      keyboardLayout,
      viewMode,
      gameOpen,
      gameLevelNumber: curLesson?.number,
      gameLevelTitle: curLesson?.title,
      activeInstrumentName: getInstrumentById(activeInstrument).name,
      activeSlotNumber: activeSlotIndex + 1,
      quickSlotsNames: quickSlots.map((id) => getInstrumentById(id).shortName),
      scaleName: `${scale.name} (${scale.mood})`,
      bpm: fx.bpm,
      activeSection,
      sectionsList: sections,
      arpMode,
      stepRecActive,
      realInstrumentOpen,
      hasEvents: events.length > 0,
    };
  }, [
    activeInstrument,
    activeSection,
    activeSlotIndex,
    arpMode,
    events.length,
    fx.bpm,
    gameIndex,
    gameOpen,
    keyboardLayout,
    quickSlots,
    realInstrumentOpen,
    scale.mood,
    scale.name,
    sections,
    stepRecActive,
    viewMode,
  ]);

  return (
    <>
      {gameOpen && viewMode !== 'midi' ? (
        <GuidedGameWorkspace
          currentIndex={gameIndex}
          completedIds={completedGameIds}
          stepProgress={gameStepProgress}
          justCompleted={gameJustCompleted}
          layout={keyboardLayout}
          noteNotation={noteNotation}
          scale={scale}
          scaleId={scaleId}
          activeInstrument={activeInstrument}
          activeSlotIndex={activeSlotIndex}
          quickSlots={quickSlots}
          pressedCodes={pressedCodes}
          isPlaying={isPlaying}
          isRecording={isRecording}
          metronomeOn={metronomeOn}
          currentStep={currentStep}
          activeDrumLane={activeDrumLane}
          events={events}
          stepRecActive={stepRecActive}
          stepRecSpan={stepRecSpan}
          sequencerCursorStep={sequencerCursorStep}
          arpMode={arpMode}
          octaveShift={octaveShift}
          fx={fx}
          sections={sections}
          activeSection={activeSection}
          chainSections={chainSections}
          realInstrumentOpen={realInstrumentOpen}
          realInstrumentView={realInstrumentView}
          mutedTracks={mutedTracks}
          directBoardFlash={directBoardFlash}
          hoveredGuideCue={hoveredGuideCue}
          onSelectLevel={(idx) => resetGameLevelTrackers(idx)}
          onNext={() =>
            resetGameLevelTrackers(Math.min(GUIDED_GAME_LESSONS.length - 1, gameIndex + 1))
          }
          onPrev={() => resetGameLevelTrackers(Math.max(0, gameIndex - 1))}
          onResetProgress={handleResetGameProgress}
          onExitToStudio={handleToggleGame}
          onClearCurrentMelody={handleClearCurrentGameMelody}
          onToggleLayout={() =>
            setKeyboardLayout((prev) => (prev === 'qwerty' ? 'azerty' : 'qwerty'))
          }
          onToggleNoteNotation={() =>
            setNoteNotation((prev) => (prev === 'fr' ? 'en' : 'fr'))
          }
          onSelectSlot={(idx) => {
            void audioEngine.ensureStarted();
            heldChordsRef.current = [];
            audioEngine.releaseAllLive();
            setActiveSlotIndex(idx);
          }}
          onSelectScale={(newId) => setScaleId(newId)}
          onPressChord={handlePressChord}
          onReleaseChord={handleReleaseChord}
          onPressMelody={handlePressMelody}
          onReleaseMelody={handleReleaseMelody}
          onTogglePlay={handleTogglePlay}
          onToggleRec={handleToggleRec}
          onToggleMetronome={() => setMetronomeOn((m) => !m)}
          onUndo={handleUndo}
          onStepClick={handleStepClick}
          onSelectDrumLane={setActiveDrumLane}
          onToggleStepRec={handleToggleStepRec}
          onChangeStepRecSpan={handleChangeStepRecSpan}
          onStepRecRest={handleStepRecRest}
          onCycleArp={() => {
            const idx = ARP_MODES.findIndex((m) => m.id === arpModeRef.current);
            const next = ARP_MODES[(idx + 1) % ARP_MODES.length];
            setArpMode(next.id);
          }}
          onOctaveDown={() => setOctaveShift((prev) => Math.max(-1, prev - 1))}
          onOctaveUp={() => setOctaveShift((prev) => Math.min(1, prev + 1))}
          onChangeFx={(patch) => setFx((prev) => ({ ...prev, ...patch }))}
          onSelectSection={handleSelectSection}
          onAddSection={handleAddSection}
          onCopySectionToNext={handleCopySectionToNext}
          onToggleChainSections={handleToggleChainSections}
          onToggleRealInstrument={handleToggleRealInstrument}
          onSelectRealInstrumentView={setRealInstrumentView}
          onPlayDirectBoardNote={handlePlayDirectBoardNote}
          onHoverGuideCue={handleHoverGuideCue}
          onOpenLibrary={() => setLibrarySlotTarget(activeSlotIndex)}
          onOpenMixer={() => setMixerOpen(true)}
          onOpenInstrumentFx={() => setInstrumentFxOpen(true)}
          onOpenPresets={() => setPresetMenuOpen(true)}
          onOpenSampleStudio={() => setSampleStudioOpen(true)}
          onOpenMidiMode={() => setViewMode('midi')}
          onOpenTablature={() => handleOpenTablature(activeInstrument)}
          onOpenSongsModal={() => setSongsModalOpen(true)}
          onOpenPocketLcd={handleOpenPocketLcd}
          onOpenCloudSync={() => {
            closeAllOverlays();
            setCloudSyncOpen(true);
          }}
          onStutterChange={handleStutterChange}
          onFilterRiseChange={handleFilterRiseChange}
          onRecoverAudio={handleRecoverAudio}
        />
      ) : (
    <div
      className={`h-dvh w-screen overflow-y-auto overflow-x-hidden sm:overflow-hidden [@media(max-height:360px)]:overflow-y-auto ${
        realInstrumentOpen ? '[@media(max-height:540px)]:overflow-y-auto' : ''
      } bg-[#D8E0E8] text-[#17212E] flex flex-col safe-pad`}
    >
      <div
        className={`flex-1 min-h-0 w-full max-w-[1640px] mx-auto flex flex-col gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-0.5 sm:overflow-hidden [@media(max-height:360px)]:overflow-visible ${
          realInstrumentOpen ? '[@media(max-height:540px)]:overflow-visible' : ''
        }`}
      >
        {isNarrowPortrait && !portraitDismissed && (
          <div className="shrink-0 bg-[#FEF3C7] border border-[#D97706]/50 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-[#17212E]">
            <div className="flex items-center gap-2 min-w-0">
              <RotateCw className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span className="truncate font-medium">
                Tournez votre téléphone en mode paysage pour la console complète.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPortraitDismissed(true)}
              className="p-1 text-[#475569] hover:text-[#17212E] cursor-pointer"
              aria-label="Masquer le conseil"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {pendingRemoteWorkspace && (
          <div className="shrink-0 bg-[#D1FAE5] border border-[#059669]/50 rounded-lg px-3 py-1 flex items-center justify-between gap-2 text-xs text-[#065F46]">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span className="truncate font-semibold">
                Nouvelle version reçue depuis <strong>{pendingRemoteWorkspace.deviceLabel}</strong> («{' '}
                {pendingRemoteWorkspace.songName} »)
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePullRemoteWorkspace}
                className="flex items-center gap-1 h-6 px-2.5 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Charger</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingRemoteWorkspace(null)}
                className="p-1 text-[#065F46]/70 hover:text-[#065F46] cursor-pointer"
                aria-label="Ignorer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ÉTAGE 1 — Commandes, Mode Jouer/MIDI, Morceaux/WAV, Mixeur, Bruitages, Sync & Transport */}
        <TopTransportDeck
          scale={scale}
          activeColor={getInstrumentById(activeInstrument).accentColor}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          onChangeScale={(newId) => {
            setScaleId(newId);
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
          }}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          isRecording={isRecording}
          onToggleRec={handleToggleRec}
          metronomeOn={metronomeOn}
          onToggleMetronome={() => setMetronomeOn((m) => !m)}
          keyboardLayout={keyboardLayout}
          onToggleKeyboardLayout={() =>
            setKeyboardLayout((prev) => (prev === 'qwerty' ? 'azerty' : 'qwerty'))
          }
          noteNotation={noteNotation}
          onToggleNoteNotation={() =>
            setNoteNotation((prev) => (prev === 'fr' ? 'en' : 'fr'))
          }
          activeDisplay={activeDisplay}
          presetMenuOpen={presetMenuOpen}
          onSetPresetMenuOpen={setPresetMenuOpen}
          onOpenSongsExport={() => setSongsModalOpen(true)}
          onOpenMixer={() => setMixerOpen(true)}
          onOpenSampleStudio={() => setSampleStudioOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
          realInstrumentOpen={realInstrumentOpen}
          onToggleRealInstrument={handleToggleRealInstrument}
          gameOpen={gameOpen}
          onToggleGame={handleToggleGame}
          onOpenPocketLcd={handleOpenPocketLcd}
          onOpenCloudSync={() => {
            closeAllOverlays();
            setCloudSyncOpen(true);
          }}
          onOpenAudioOutput={() => {
            closeAllOverlays();
            setAudioOutputOpen(true);
          }}
          isCloudConnected={isCloudVerified}
          isCloudSyncing={syncStatus === 'syncing'}
          hasPendingRemoteSync={Boolean(pendingRemoteWorkspace)}
          desktopSidebarOpen={desktopSidebarOpen}
          onToggleDesktopSidebar={() => setDesktopSidebarOpen((prev) => !prev)}
          customSampleCount={Object.keys(customSamples).length}
        />

        <GuidedGameBar
          open={gameOpen}
          currentIndex={gameIndex}
          completedIds={completedGameIds}
          stepProgress={gameStepProgress}
          justCompleted={gameJustCompleted}
          layout={keyboardLayout}
          onSelectLevel={(idx) => resetGameLevelTrackers(idx)}
          onNext={() => {
            setViewMode('play');
            resetGameLevelTrackers(Math.min(GUIDED_GAME_LESSONS.length - 1, gameIndex + 1));
          }}
          onPrev={() => {
            setViewMode('play');
            resetGameLevelTrackers(Math.max(0, gameIndex - 1));
          }}
          onResetProgress={handleResetGameProgress}
          onReturnToGameScreen={() => setViewMode('play')}
          onClose={() => setGameOpen(false)}
        />

        {/* Zone Principale : Console 4 étages + Panneau Studio Ordinateur (écrans PC >= 1280px) */}
        <div
          className={`flex-1 min-h-0 flex gap-2 sm:overflow-hidden [@media(max-height:360px)]:overflow-visible ${
            realInstrumentOpen ? '[@media(max-height:540px)]:overflow-visible' : ''
          }`}
        >
          <div
            className={`flex-1 min-w-0 min-h-0 flex flex-col gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-0.5 sm:overflow-hidden [@media(max-height:360px)]:overflow-visible ${
              realInstrumentOpen ? '[@media(max-height:540px)]:overflow-visible' : ''
            }`}
          >
            {viewMode === 'midi' ? (
              <MidiEditorView
                scale={scale}
                activeInstrument={activeInstrument}
                quickSlots={quickSlots}
                sections={sections}
                sectionLabels={sectionLabels}
                arrangement={arrangement}
                keyboardLayout={keyboardLayout}
                noteNotation={noteNotation}
                keyboardActive={!anyOverlayOpen}
                onSelectInstrument={handleSelectInstrumentFromMidi}
                events={events}
                currentStep={currentStep}
                isPlaying={isPlaying}
                activeSection={activeSection}
                playingSection={playingSection}
                playingOrderIdx={playingOrderIdx}
                chainSections={chainSections}
                sectionCounts={sectionCounts}
                onSelectSection={handleSelectSection}
                onAddSection={() => {
                  handleAddSection();
                }}
                onDuplicateSection={handleDuplicateSection}
                onDeleteSection={handleDeleteSection}
                onSetSectionLabel={handleSetSectionLabel}
                onChangeArrangement={(next) => {
                  setArrangement(next);
                  arrangementRef.current = next;
                }}
                onEnsureChainEnabled={() => {
                  setChainSections(true);
                  chainSectionsRef.current = true;
                }}
                onToggleChainSections={handleToggleChainSections}
                onCopySectionToNext={handleCopySectionToNext}
                onOpenArranger={() => {
                  closeAllOverlays();
                  setArrangerOpen(true);
                }}
                onOpenLibrary={() => setLibrarySlotTarget(activeSlotIndex)}
                onOpenInstrumentFx={() => setInstrumentFxOpen(true)}
                mutedTracks={mutedTracks}
                trackVolumes={trackVolumes}
                trackFx={trackFx}
                fx={fx}
                onToggleMute={(id) =>
                  setMutedTracks((prev) => ({ ...prev, [id]: !prev[id] }))
                }
                onSoloTrack={handleSoloTrack}
                onChangeVolume={handleChangeVolume}
                onResetVolumes={handleResetVolumes}
                onChangeTrackFx={handleChangeTrackFx}
                onChangeBpm={(bpm) => setFx((prev) => ({ ...prev, bpm }))}
                onChangeReverb={(reverb) => setFx((prev) => ({ ...prev, reverb }))}
                onChangeFilter={(filter) => setFx((prev) => ({ ...prev, filter }))}
                onToggleStyloGlide={() =>
                  setFx((prev) => ({ ...prev, styloGlide: !prev.styloGlide }))
                }
                onToggleStyloVibrato={() =>
                  setFx((prev) => ({ ...prev, styloVibrato: !prev.styloVibrato }))
                }
                onClearTrack={handleClearTrack}
                onUndo={handleUndo}
                canUndo={undoStack.length > 0}
                onLoadPreset={handleLoadPreset}
                customSamples={customSamples}
                onAddEvent={handleMidiAddEvent}
                onUpdateEvent={handleMidiUpdateEvent}
                onDeleteEvent={handleMidiDeleteEvent}
                onDuplicateEvent={handleMidiDuplicateEvent}
                onBatchUpdateEvents={handleMidiBatchUpdate}
                onPreviewEvent={handleMidiPreviewEvent}
                onImportMidiFile={handleImportMidiFile}
                onExportMidi={handleExportMidi}
                onOpenTablature={handleOpenTablature}
                onReassignTrackInstrument={handleReassignTrackInstrument}
              />
            ) : (
              <>
                {/* ÉTAGE 2 — 6 Instruments rapides (1 à 6), Volume direct, Effets rapides & Bibliothèque 30 sons */}
                <InstrumentTrackDeck
                  quickSlots={quickSlots}
                  activeSlotIndex={activeSlotIndex}
                  activeInstrument={activeInstrument}
                  keyboardLayout={keyboardLayout}
                  onSelectSlot={(idx) => {
                    void audioEngine.ensureStarted();
                    heldChordsRef.current = [];
                    audioEngine.releaseAllLive();
                    setActiveSlotIndex(idx);
                  }}
                  onOpenLibraryForSlot={(idx) => setLibrarySlotTarget(idx)}
                  sampleStatus={sampleStatus}
                  trackEventCounts={trackEventCounts}
                  mutedTracks={mutedTracks}
                  onToggleMute={(id) =>
                    setMutedTracks((prev) => ({ ...prev, [id]: !prev[id] }))
                  }
                  onClearTrack={handleClearTrack}
                  activeVolume={trackVolumes[activeInstrument] ?? 80}
                  onChangeActiveVolume={(vol) => handleChangeVolume(activeInstrument, vol)}
                  activeTrackFx={trackFx[activeInstrument] ?? DEFAULT_TRACK_FX}
                  onChangeActiveTrackFx={(next) => handleChangeTrackFx(activeInstrument, next)}
                  onOpenInstrumentFx={() => setInstrumentFxOpen(true)}
                  styloGlide={fx.styloGlide}
                  onToggleStyloGlide={() =>
                    setFx((prev) => ({ ...prev, styloGlide: !prev.styloGlide }))
                  }
                  styloVibrato={fx.styloVibrato}
                  onToggleStyloVibrato={() =>
                    setFx((prev) => ({ ...prev, styloVibrato: !prev.styloVibrato }))
                  }
                />

                {/* ÉTAGE 3 — Boucle 16 temps, Sections dynamiques, Arrangeur & Effets sonores */}
                <SequencerFxDeck
                  activeInstrument={activeInstrument}
                  keyboardLayout={keyboardLayout}
                  noteNotation={noteNotation}
                  sections={sections}
                  sectionLabels={sectionLabels}
                  arrangement={arrangement}
                  activeDrumLane={activeDrumLane}
                  onSelectDrumLane={setActiveDrumLane}
                  activeTechnoLane={activeTechnoLane}
                  onSelectTechnoLane={setActiveTechnoLane}
                  onFillTechno4x4={handleFillTechno4x4}
                  activeSampleLane={activeSampleLane}
                  onSelectSampleLane={setActiveSampleLane}
                  customSamples={customSamples}
                  currentStep={currentStep}
                  cursorStep={sequencerCursorStep}
                  onSelectCursorStep={setSequencerCursorStep}
                  isPlaying={isPlaying}
                  isRecording={isRecording}
                  stepRecActive={stepRecActive}
                  stepRecSpan={stepRecSpan}
                  onToggleStepRec={handleToggleStepRec}
                  onChangeStepRecSpan={handleChangeStepRecSpan}
                  onStepRecRest={handleStepRecRest}
                  events={events}
                  activeSection={activeSection}
                  playingSection={playingSection}
                  chainSections={chainSections}
                  sectionCounts={sectionCounts}
                  onSelectSection={handleSelectSection}
                  onAddSection={() => {
                    handleAddSection();
                  }}
                  onToggleChainSections={handleToggleChainSections}
                  onCopySectionToNext={handleCopySectionToNext}
                  onOpenArranger={() => {
                    closeAllOverlays();
                    setArrangerOpen(true);
                  }}
                  onStepClick={handleStepClick}
                  onUndo={handleUndo}
                  canUndo={undoStack.length > 0}
                  onClearActiveTrack={() => handleClearTrack(activeInstrument)}
                  onClearAll={handleClearAll}
                  fx={fx}
                  onChangeBpm={(bpm) => setFx((prev) => ({ ...prev, bpm }))}
                  onChangeReverb={(reverb) => setFx((prev) => ({ ...prev, reverb }))}
                  onChangeFilter={(filter) => setFx((prev) => ({ ...prev, filter }))}
                  onStutterChange={handleStutterChange}
                  onFilterRiseChange={handleFilterRiseChange}
                />

                {/* GUIDE VISUEL VRAI INSTRUMENT — Manche Guitare/Ukulélé/Basse, Kalimba 17 lames ou Piano en direct */}
                {realInstrumentOpen && (
                  <RealInstrumentBoard
                    view={realInstrumentView}
                    onChangeView={setRealInstrumentView}
                    activeNotes={liveGuideState.notes}
                    activeChordSymbol={liveGuideState.chordSymbol}
                    activeColor={getInstrumentById(activeInstrument).accentColor}
                    isPlaying={isPlaying}
                    noteNotation={noteNotation}
                    onPlayDirectNote={handlePlayDirectBoardNote}
                    onClose={() => setRealInstrumentOpen(false)}
                  />
                )}

                {/* ÉTAGE 4 — Accords (+ Arpégiateur) & Mélodie / Batterie / Techno / Bruitages */}
                <PerformanceKeyboardDeck
                  scale={scale}
                  activeInstrument={activeInstrument}
                  keyboardLayout={keyboardLayout}
                  noteNotation={noteNotation}
                  octaveShift={octaveShift}
                  onChangeOctave={(delta) =>
                    setOctaveShift((prev) => Math.max(-1, Math.min(1, prev + delta)))
                  }
                  arpMode={arpMode}
                  onChangeArpMode={(mode) => {
                    setArpMode(mode);
                    const info = ARP_MODES.find((m) => m.id === mode);
                    if (info) {
                      flashDisplay(`Accords : ${info.label}`, info.hint);
                    }
                  }}
                  melodyDoubleMode={melodyDoubleMode}
                  onChangeMelodyDoubleMode={(mode) => {
                    setMelodyDoubleMode(mode);
                    const info = MELODY_DOUBLE_MODES.find((m) => m.id === mode);
                    if (info) {
                      flashDisplay(`Mélodie : ${info.label}`, info.hint);
                    }
                  }}
                  samplerPlaybackRate={samplerPlaybackRate}
                  onChangeSamplerPlaybackRate={setSamplerPlaybackRate}
                  customSamples={customSamples}
                  onTriggerCustomSample={handleTriggerCustomSample}
                  onOpenSampleStudio={() => setSampleStudioOpen(true)}
                  pressedCodes={pressedCodes}
                  onPressChord={handlePressChord}
                  onReleaseChord={handleReleaseChord}
                  onPressMelody={handlePressMelody}
                  onReleaseMelody={handleReleaseMelody}
                  onTriggerDrum={handleTriggerDrum}
                  onTriggerDrumCombo={handleTriggerDrumCombo}
                  onTriggerTechno={handleTriggerTechno}
                  onTriggerTechnoCombo={handleTriggerTechnoCombo}
                  realInstrumentView={realInstrumentOpen ? realInstrumentView : null}
                  onHoverGuideCue={handleHoverGuideCue}
                />
              </>
            )}
          </div>

          {desktopSidebarOpen && (
            <DesktopStudioSidebar
              deviceLabel={deviceLabel}
              isCloudConnected={isCloudVerified}
              cloudEmail={cloudUser?.email ?? null}
              syncStatus={syncStatus}
              syncMessage={syncMessage}
              pendingRemoteWorkspace={pendingRemoteWorkspace}
              onOpenCloudSync={() => {
                closeAllOverlays();
                setCloudSyncOpen(true);
              }}
              onPushNow={() => void handlePushWorkspaceNow()}
              onPullRemoteWorkspace={handlePullRemoteWorkspace}
              quickSlots={quickSlots}
              activeSlotIndex={activeSlotIndex}
              onSelectSlot={(idx) => {
                void audioEngine.ensureStarted();
                heldChordsRef.current = [];
                audioEngine.releaseAllLive();
                setActiveSlotIndex(idx);
              }}
              trackVolumes={trackVolumes}
              mutedTracks={mutedTracks}
              trackEventCounts={trackEventCounts}
              onChangeVolume={handleChangeVolume}
              onToggleMute={(id) =>
                setMutedTracks((prev) => ({ ...prev, [id]: !prev[id] }))
              }
              songs={savedSongs}
              currentSongId={currentSongId}
              currentSongName={currentSongName}
              onSaveCurrentSong={() => handleSaveCurrentSong(false)}
              onNewBlankSong={handleNewBlankSong}
              onLoadSong={handleLoadSong}
              onOpenSongsModal={() => setSongsModalOpen(true)}
            />
          )}
        </div>
      </div>
    </div>
      )}

      <PresetGroovesModal
        open={presetMenuOpen}
        onClose={() => setPresetMenuOpen(false)}
        onLoadPreset={handleLoadPreset}
      />

      <InstrumentLibraryModal
        open={librarySlotTarget !== null}
        onClose={() => setLibrarySlotTarget(null)}
        targetSlotIndex={librarySlotTarget ?? activeSlotIndex}
        onChangeTargetSlot={(idx) => setLibrarySlotTarget(idx)}
        quickSlots={quickSlots}
        activeInstrument={activeInstrument}
        sampleStatus={sampleStatus}
        trackEventCounts={trackEventCounts}
        onPickInstrument={handlePickInstrument}
      />

      <InstrumentFxModal
        open={instrumentFxOpen}
        onClose={() => setInstrumentFxOpen(false)}
        quickSlots={quickSlots}
        activeSlotIndex={activeSlotIndex}
        onSelectSlot={(idx) => {
          void audioEngine.ensureStarted();
          heldChordsRef.current = [];
          audioEngine.releaseAllLive();
          setActiveSlotIndex(idx);
        }}
        activeInstrument={activeInstrument}
        keyboardLayout={keyboardLayout}
        volume={trackVolumes[activeInstrument] ?? 80}
        onChangeVolume={handleChangeVolume}
        fx={trackFx[activeInstrument] ?? DEFAULT_TRACK_FX}
        onChangeFx={handleChangeTrackFx}
        styloGlide={fx.styloGlide}
        onToggleStyloGlide={() =>
          setFx((prev) => ({ ...prev, styloGlide: !prev.styloGlide }))
        }
        styloVibrato={fx.styloVibrato}
        onToggleStyloVibrato={() =>
          setFx((prev) => ({ ...prev, styloVibrato: !prev.styloVibrato }))
        }
      />

      <MixerModal
        open={mixerOpen}
        onClose={() => setMixerOpen(false)}
        quickSlots={quickSlots}
        trackEventCounts={trackEventCounts}
        trackVolumes={trackVolumes}
        mutedTracks={mutedTracks}
        onChangeVolume={handleChangeVolume}
        onToggleMute={(id) =>
          setMutedTracks((prev) => ({ ...prev, [id]: !prev[id] }))
        }
        onClearTrack={handleClearTrack}
        onResetVolumes={handleResetVolumes}
      />

      <SongsExportModal
        open={songsModalOpen}
        onClose={() => setSongsModalOpen(false)}
        songs={savedSongs}
        currentSongId={currentSongId}
        currentSongName={currentSongName}
        onChangeCurrentSongName={setCurrentSongName}
        onSaveCurrentSong={handleSaveCurrentSong}
        onLoadSong={handleLoadSong}
        onDeleteSong={handleDeleteSong}
        onNewBlankSong={handleNewBlankSong}
        isExportingWav={isExportingWav}
        exportProgress={exportProgress}
        exportError={exportError}
        onExportWav={(cycles) => void handleExportWav(cycles)}
        onCancelExportWav={handleCancelExportWav}
        onImportMidiFile={handleImportMidiFile}
        onExportMidi={handleExportMidi}
        onOpenTablature={() => handleOpenTablature()}
        eventCount={events.length}
        bpm={fx.bpm}
        activeSections={activeSections}
      />

      <SampleStudioModal
        open={sampleStudioOpen}
        onClose={() => setSampleStudioOpen(false)}
        keyboardLayout={keyboardLayout}
        customSamples={customSamples}
        onSaveSampleBlob={handleSaveSampleBlob}
        onRenameSample={handleRenameSample}
        onUpdateSampleSettings={handleUpdateSampleSettings}
        onDeleteSample={handleDeleteSample}
        onPreviewSample={(slotId) => {
          void audioEngine.ensureStarted().then(() => {
            const meta = customSamplesRef.current[slotId];
            audioEngine.triggerCustomSample(slotId, undefined, 1, {
              gain: meta?.gain,
              pitch: meta?.pitch,
              effect: meta?.effect,
            });
          });
        }}
        onActivateSamplerInstrument={handleActivateSamplerInstrument}
        getSampleBlob={(slotId) => customBlobsRef.current[slotId]}
      />

      <PocketLcdModal
        open={pocketLcdOpen}
        isPlaying={isPlaying}
        bpm={fx.bpm}
        scaleId={scaleId}
        songName={currentSongName}
        events={events}
        chainSections={chainSections}
        playingSection={displayedSection}
        playbackSequence={activeSections}
        playingOrderIdx={playingOrderIdx}
        mutedTracks={mutedTracks}
        totalBars={activeSections.length}
        currentStep={currentStep}
        visualPulse={pocketVisualPulse}
        heroOverrideIndex={heroOverrideIndex}
        autoOpenOnPlay={autoOpenLcdOnPlay}
        onPrevHero={(curIdx) => {
          setHeroOverrideIndex((curIdx - 1 + STORY_HEROES.length) % STORY_HEROES.length);
        }}
        onNextHero={(curIdx) => {
          setHeroOverrideIndex((curIdx + 1) % STORY_HEROES.length);
        }}
        onSelectHero={(idx) => setHeroOverrideIndex(idx)}
        onResetHeroAuto={() => setHeroOverrideIndex(null)}
        onToggleAutoOpenOnPlay={() => setAutoOpenLcdOnPlay((prev) => !prev)}
        onStartPlayback={() => {
          if (!isPlayingRef.current) {
            handleTogglePlay();
          }
        }}
        onStopPlayback={stopTransport}
        onCloseKeepPlaying={() => setPocketLcdOpen(false)}
      />

      <SongArrangerModal
        open={arrangerOpen}
        onClose={() => setArrangerOpen(false)}
        sections={sections}
        sectionLabels={sectionLabels}
        sectionCounts={sectionCounts}
        arrangement={arrangement}
        activeSection={activeSection}
        playingSection={playingSection}
        playingOrderIdx={playingOrderIdx}
        chainSections={chainSections}
        isPlaying={isPlaying}
        bpm={fx.bpm}
        onTogglePlay={handleTogglePlay}
        onSelectSection={handleSelectSection}
        onAddSection={handleAddSection}
        onDuplicateSection={handleDuplicateSection}
        onDeleteSection={handleDeleteSection}
        onSetSectionLabel={handleSetSectionLabel}
        onChangeArrangement={(next) => {
          setArrangement(next);
          arrangementRef.current = next;
        }}
        onEnsureChainEnabled={() => {
          setChainSections(true);
          chainSectionsRef.current = true;
        }}
      />

      <CloudSyncModal
        open={cloudSyncOpen}
        onClose={() => setCloudSyncOpen(false)}
        user={cloudUser}
        authReady={authReady}
        isEmailVerified={isEmailVerified}
        onRefreshVerification={handleRefreshEmailVerification}
        deviceLabel={deviceLabel}
        onChangeDeviceLabel={setDeviceLabel}
        autoCloudSync={autoCloudSync}
        onToggleAutoCloudSync={() => setAutoCloudSync((prev) => !prev)}
        syncStatus={syncStatus}
        syncMessage={syncMessage}
        lastRemoteWorkspace={lastRemoteWorkspace}
        currentWorkspace={currentWorkspacePayload}
        localSongCount={savedSongs.length}
        cloudSongCount={cloudSongs.length}
        onPushNow={handlePushWorkspaceNow}
        onFetchRemoteNow={handleFetchRemoteWorkspaceNow}
        onPullRemoteWorkspace={handlePullRemoteWorkspace}
        onUploadAllLocalSongs={handleUploadAllLocalSongs}
        onImportProjectPayload={(payload) => {
          applyWorkspacePayload(payload, 'Importé');
          setCloudSyncOpen(false);
        }}
      />

      <KeyboardGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onRestartTour={handleRestartTour}
        onStartGame={handleStartGameFromGuide}
        completedGameIds={completedGameIds}
        layout={keyboardLayout}
        onToggleLayout={() =>
          setKeyboardLayout((prev) => (prev === 'qwerty' ? 'azerty' : 'qwerty'))
        }
      />

      <OnboardingTour
        open={tourOpen}
        onClose={handleCloseTour}
        layout={keyboardLayout}
        onToggleLayout={() =>
          setKeyboardLayout((prev) => (prev === 'qwerty' ? 'azerty' : 'qwerty'))
        }
      />

      <AudioOutputModal
        open={audioOutputOpen}
        onClose={() => setAudioOutputOpen(false)}
      />

      <TablatureModal
        open={tablatureOpen}
        onClose={() => setTablatureOpen(false)}
        initialInstrument={tablatureInstrument}
        quickSlots={quickSlots}
        songName={currentSongName}
        bpm={fx.bpm}
        scaleName={scale.name}
        sections={sections}
        sectionLabels={sectionLabels}
        events={events}
        customSamples={customSamples}
      />

      <MidiImportPickerModal
        preview={pendingMidiPreview}
        onCancel={() => setPendingMidiPreview(null)}
        onConfirm={handleConfirmMidiImport}
      />

      <AiCoachDrawer
        open={aiCoachOpen}
        onOpenChange={setAiCoachOpen}
        context={aiCoachContext}
      />

      <OfflineIndicator />
    </>
  );
}
