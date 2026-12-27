import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Tone from 'tone';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Cloud, RefreshCw, RotateCw, X } from 'lucide-react';
import { audioEngine, SampleStatusMap } from './audio/AudioEngine';
import { auth } from './firebase';
import {
  ARP_MODES,
  CUSTOM_SAMPLE_SLOTS,
  DEFAULT_QUICK_SLOTS,
  DRUM_PADS,
  DRUM_SEQUENCER_LANES,
  getInstrumentById,
  getScaleById,
  INSTRUMENTS,
  PRESET_GROOVES,
  SCALES,
  SECTIONS,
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
  MelodySlot,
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
import { triggerBlobDownload } from './utils/wavExport';
import { TopTransportDeck } from './components/TopTransportDeck';
import { InstrumentTrackDeck } from './components/InstrumentTrackDeck';
import { SequencerFxDeck } from './components/SequencerFxDeck';
import { PerformanceKeyboardDeck } from './components/PerformanceKeyboardDeck';
import { MidiEditorView } from './components/MidiEditorView';
import { KeyboardGuideModal } from './components/KeyboardGuideModal';
import { OnboardingTour, TOUR_STORAGE_KEY } from './components/OnboardingTour';
import { AudioOutputModal } from './components/AudioOutputModal';
import { InstrumentLibraryModal } from './components/InstrumentLibraryModal';
import { DEFAULT_TRACK_FX, InstrumentFxModal } from './components/InstrumentFxModal';
import { MixerModal } from './components/MixerModal';
import { SongsExportModal } from './components/SongsExportModal';
import { SampleStudioModal } from './components/SampleStudioModal';
import { PocketLcdModal } from './components/PocketLcdModal';
import { PocketVisualPulse, STORY_HEROES } from './components/pocketLcdStory';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CloudSyncModal } from './components/CloudSyncModal';
import { DesktopStudioSidebar } from './components/DesktopStudioSidebar';
import {
  deleteSongFromCloud,
  ensureUserProfile,
  getSavedDeviceLabel,
  pushWorkspaceToCloud,
  RemoteWorkspaceSnapshot,
  saveSongToCloud,
  subscribeCloudSongs,
  subscribeCloudWorkspace,
  WorkspaceSyncPayload,
} from './utils/cloudSync';

const STORAGE_KEY = 'klasynth_state_v2';

interface SavedSession {
  scaleId: string;
  keyboardLayout: KeyboardLayout;
  bpm: number;
  reverb: number;
  filter: number;
  quickSlots: InstrumentId[];
  trackVolumes?: Partial<Record<InstrumentId, number>>;
  trackFx?: Partial<Record<InstrumentId, TrackFxSettings>>;
  songName?: string;
  chainSections?: boolean;
  autoOpenLcdOnPlay?: boolean;
  events: LooperNoteEvent[];
}

function getEventSection(ev: Pick<LooperNoteEvent, 'section'>): SectionId {
  return ev.section ?? 'A';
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

    return {
      scaleId: typeof parsed.scaleId === 'string' ? parsed.scaleId : 'a-minor',
      keyboardLayout: parsed.keyboardLayout === 'azerty' ? 'azerty' : 'qwerty',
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
      autoOpenLcdOnPlay: parsed.autoOpenLcdOnPlay !== false,
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return null;
  }
}

const DEFAULT_EVENTS: LooperNoteEvent[] = PRESET_GROOVES[0].events.map((e, i) => ({
  ...e,
  id: `init-${i}`,
}));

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
  const [samplerPlaybackRate, setSamplerPlaybackRate] = useState<number>(1);

  const [activeDrumLane, setActiveDrumLane] = useState<DrumPadId>('kick');
  const [activeTechnoLane, setActiveTechnoLane] = useState<TechnoPadId>('kick909');
  const [activeSampleLane, setActiveSampleLane] = useState<CustomSampleId>('sample_0');
  const [keyboardLayout, setKeyboardLayout] = useState<KeyboardLayout>(
    saved?.keyboardLayout ?? 'qwerty'
  );
  const [octaveShift, setOctaveShift] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);

  // Mode Sections A / B / C / D (jusqu'à 64 temps enchaînés)
  const [activeSection, setActiveSection] = useState<SectionId>('A');
  const [playingSection, setPlayingSection] = useState<SectionId>('A');
  const [chainSections, setChainSections] = useState<boolean>(saved?.chainSections ?? false);

  // Mode Pas à pas (enregistrement calme sans défilement)
  const [stepRecActive, setStepRecActive] = useState<boolean>(false);
  const [stepRecSpan, setStepRecSpan] = useState<StepRecSpan>(2); // ½ temps (2 cases) par défaut

  const [events, setEvents] = useState<LooperNoteEvent[]>(
    saved ? saved.events : DEFAULT_EVENTS
  );
  const [undoStack, setUndoStack] = useState<
    Array<LooperNoteEvent[] | { events: LooperNoteEvent[]; cursorStep: number; section: SectionId }>
  >([]);
  const [mutedTracks, setMutedTracks] = useState<Partial<Record<InstrumentId, boolean>>>({});
  const [trackVolumes, setTrackVolumes] = useState<Partial<Record<InstrumentId, number>>>(
    saved?.trackVolumes ?? {}
  );
  const [trackFx, setTrackFx] = useState<Partial<Record<InstrumentId, TrackFxSettings>>>(
    saved?.trackFx ?? {}
  );

  // Multi-song management & WAV export
  const [savedSongs, setSavedSongs] = useState<SavedSong[]>(() => loadSavedSongs());
  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [currentSongName, setCurrentSongName] = useState<string>(saved?.songName ?? 'Ma boucle');
  const [isExportingWav, setIsExportingWav] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportError, setExportError] = useState<string>('');
  const cancelExportRef = useRef<(() => void) | null>(null);

  // Custom microphone / imported audio samples
  const [customSamples, setCustomSamples] = useState<Partial<Record<CustomSampleId, CustomSampleMeta>>>({});
  const customBlobsRef = useRef<Partial<Record<CustomSampleId, Blob>>>({});

  const [fx, setFx] = useState<FxState>({
    bpm: saved?.bpm ?? 86,
    reverb: saved?.reverb ?? 32,
    filter: saved?.filter ?? 100,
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
    cloudSyncOpen;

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
  const samplerRateRef = useRef(samplerPlaybackRate);
  const customSamplesRef = useRef(customSamples);
  const heldChordsRef = useRef<ChordSlot[]>([]);
  const arpCounterRef = useRef(0);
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
  const activeSectionRef = useRef<SectionId>(activeSection);
  const playingSectionRef = useRef<SectionId>(playingSection);
  const chainSectionsRef = useRef<boolean>(chainSections);
  const stepRecActiveRef = useRef<boolean>(stepRecActive);
  const stepRecSpanRef = useRef<StepRecSpan>(stepRecSpan);
  const autoOpenLcdOnPlayRef = useRef<boolean>(autoOpenLcdOnPlay);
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
  samplerRateRef.current = samplerPlaybackRate;
  customSamplesRef.current = customSamples;
  viewModeRef.current = viewMode;
  anyOverlayOpenRef.current = anyOverlayOpen;
  activeSlotIndexRef.current = activeSlotIndex;
  sequencerCursorRef.current = sequencerCursorStep;
  activeDrumLaneRef.current = activeDrumLane;
  activeTechnoLaneRef.current = activeTechnoLane;
  activeSampleLaneRef.current = activeSampleLane;
  trackVolumesRef.current = trackVolumes;
  scaleIdRef.current = scaleId;
  bpmRef.current = fx.bpm;
  activeSectionRef.current = activeSection;
  playingSectionRef.current = playingSection;
  chainSectionsRef.current = chainSections;
  stepRecActiveRef.current = stepRecActive;
  stepRecSpanRef.current = stepRecSpan;
  autoOpenLcdOnPlayRef.current = autoOpenLcdOnPlay;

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
        bpm: fx.bpm,
        reverb: fx.reverb,
        filter: fx.filter,
        quickSlots,
        trackVolumes,
        trackFx,
        songName: currentSongName,
        chainSections,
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
    fx.bpm,
    fx.reverb,
    fx.filter,
    quickSlots,
    trackVolumes,
    trackFx,
    currentSongName,
    chainSections,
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

  // Release any stuck held notes or arpeggios if browser loses focus
  useEffect(() => {
    const onBlur = () => {
      heldChordsRef.current = [];
      audioEngine.releaseAllLive();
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

  // Arpeggiator / Auto-Rhythm step trigger
  const triggerArpStep = useCallback(
    (chord: ChordSlot) => {
      const inst = activeInstrumentRef.current;
      if (inst === 'drums' || inst === 'techno_kick' || inst === 'sampler') return;
      const mode = arpModeRef.current;
      if (mode === 'off') return;

      const cfg = getInstrumentById(inst);
      const rawNotes = inst === 'ukulele' ? chord.ukuleleNotes : chord.notes;
      const notes = cfg.octaveOffset
        ? rawNotes.map((n) => transposeNote(n, cfg.octaveOffset!))
        : rawNotes;

      if (mode === 'pulse') {
        audioEngine.triggerChord(inst, notes, '8n', undefined, 0.76, false);
        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: inst,
          type: 'chord',
          notes,
          label: chord.symbol,
          fullLabel: `${chord.symbol} — ${chord.frenchName}`,
          duration: '8n',
          velocity: 0.76,
        });
        return;
      }

      const seq =
        mode === 'updown' && notes.length > 2
          ? [...notes, ...notes.slice(1, -1).reverse()]
          : notes;

      const note = seq[arpCounterRef.current % seq.length];
      arpCounterRef.current += 1;
      audioEngine.triggerNote(inst, note, '8n', undefined, 0.82, false);
      recordEventIfArmed({
        step: currentStepRef.current,
        instrument: inst,
        type: 'note',
        notes: [note],
        label: note.replace(/[0-9]/g, ''),
        fullLabel: `${note} · Arpège ${chord.symbol}`,
        duration: '8n',
        velocity: 0.82,
      });
    },
    [recordEventIfArmed]
  );

  // Run arpeggiator clock synced to BPM whenever arpMode !== 'off'
  useEffect(() => {
    if (arpMode === 'off') {
      heldChordsRef.current = [];
      return;
    }
    const intervalMs = Math.max(95, Math.round((60000 / fx.bpm) / 2));
    const timer = window.setInterval(() => {
      const held = heldChordsRef.current;
      if (held.length === 0) return;
      const activeChord = held[held.length - 1];
      triggerArpStep(activeChord);
    }, intervalMs);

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
    currentStepRef.current = 0;
    playingSectionRef.current = activeBarSection;
    setPlayingSection(activeBarSection);

    repeatIdRef.current = Tone.getTransport().scheduleRepeat((time) => {
      const step = stepCounter % 16;
      const barIndex = Math.floor(stepCounter / 16);
      stepCounter += 1;
      currentStepRef.current = step;

      if (step === 0) {
        if (chainSectionsRef.current) {
          const nonEmpty = SECTIONS.filter((s) =>
            eventsRef.current.some((e) => getEventSection(e) === s)
          );
          activeBarSection =
            nonEmpty.length > 0
              ? nonEmpty[barIndex % nonEmpty.length]
              : activeSectionRef.current;
        } else {
          activeBarSection = activeSectionRef.current;
        }
      } else if (!chainSectionsRef.current) {
        activeBarSection = activeSectionRef.current;
      }

      playingSectionRef.current = activeBarSection;

      if (metroRef.current && step % 4 === 0) {
        audioEngine.triggerMetronome(step === 0, time);
      }

      const stepEvents = eventsRef.current.filter(
        (e) => e.step === step && getEventSection(e) === activeBarSection
      );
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

      for (const ev of stepEvents) {
        if (mutedRef.current[ev.instrument]) continue;
        playLooperEvent(ev, time);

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
          chordDisplayEvent = ev;
          hasChord = true;
          if (!pitchNoteStr && ev.notes[0]) pitchNoteStr = ev.notes[0];
          if (!hasMelody) pulseLabel = ev.label;
        } else if (ev.type === 'note') {
          hasMelody = true;
          if (ev.notes[0]) pitchNoteStr = ev.notes[0];
          pulseLabel = ev.label;
        }
      }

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
      const pulseSnapshot: PocketVisualPulse = {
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

      const drawSection = activeBarSection;
      Tone.getDraw().schedule(() => {
        setCurrentStep(step);
        setPlayingSection(drawSection);
        setPocketVisualPulse(pulseSnapshot);
        if (chordDisplayEvent && Date.now() - lastLiveDisplayRef.current > 700) {
          setActiveDisplay({
            primary: chordDisplayEvent.label,
            secondary: chordDisplayEvent.fullLabel,
            instrumentName: getInstrumentById(chordDisplayEvent.instrument).name,
            timestamp: Date.now(),
          });
        }
      }, time);
    }, '16n');

    Tone.getTransport().start('+0.02');
    setIsPlaying(true);
  }, [fx.bpm, fx.reverb, fx.filter, fx.styloGlide, fx.styloVibrato, playLooperEvent]);

  const stopTransport = useCallback(() => {
    Tone.getTransport().stop();
    if (repeatIdRef.current !== null) {
      Tone.getTransport().clear(repeatIdRef.current);
      repeatIdRef.current = null;
    }
    setIsPlaying(false);
    setIsRecording(false);
    setPocketLcdOpen(false);
    setCurrentStep(0);
    currentStepRef.current = 0;
    playingSectionRef.current = activeSectionRef.current;
    setPlayingSection(activeSectionRef.current);
  }, []);

  useEffect(() => {
    return () => {
      Tone.getTransport().stop();
      if (repeatIdRef.current !== null) {
        Tone.getTransport().clear(repeatIdRef.current);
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
      if (
        autoOpenLcdOnPlayRef.current &&
        eventsRef.current.length > 0 &&
        !stepRecActiveRef.current
      ) {
        setPocketLcdOpen(true);
      }
      void startTransport();
    }
  }, [isExportingWav, startTransport, stopTransport]);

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
      const secIdx = SECTIONS.indexOf(fromSec);
      if (secIdx < SECTIONS.length - 1) {
        const nextSec = SECTIONS[secIdx + 1];
        setActiveSection(nextSec);
        activeSectionRef.current = nextSec;
        setPlayingSection(nextSec);
        playingSectionRef.current = nextSec;
        setSequencerCursorStep(0);
        sequencerCursorRef.current = 0;
        flashDisplay(`${label} → Sec. ${nextSec}`, 'Suite sur la section suivante (case 1)');
      } else {
        const wrapped = rawNext % 16;
        setSequencerCursorStep(wrapped);
        sequencerCursorRef.current = wrapped;
        flashDisplay(`${label} → Case ${wrapped + 1}`, 'Fin de la section D');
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
        const nonEmptySections = SECTIONS.filter((s) =>
          snapshotEvents.some((e) => getEventSection(e) === s)
        );
        const exportSections: SectionId[] =
          nonEmptySections.length > 0 ? nonEmptySections : ['A'];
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

            for (const ev of snapshotEvents) {
              if (
                ev.step !== step ||
                getEventSection(ev) !== sec ||
                snapshotMuted[ev.instrument]
              ) {
                continue;
              }
              playLooperEvent(ev, time);
            }

            // Update progress directly (never inside Tone.getDraw, which freezes in background tabs)
            const pct = Math.min(96, Math.max(4, (stepCounter / totalSteps) * 96));
            setCurrentStep(step);
            setPlayingSection(sec);
            setExportProgress(pct);
          }, '16n');

          Tone.getTransport().start('+0.05');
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

  // ---- Performance handlers ----
  const handlePressChord = useCallback(
    (chord: ChordSlot) => {
      pendingReleaseCodesRef.current.delete(chord.code);

      const executePress = () => {
        const alreadyReleased = pendingReleaseCodesRef.current.has(chord.code);
        const inst = activeInstrumentRef.current;
        const cfg = getInstrumentById(inst);

        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: chord.symbol,
          secondary: `${chord.frenchName} · ${cfg.shortName}`,
          instrumentName: cfg.name,
          timestamp: now,
        });

        if (arpModeRef.current !== 'off') {
          if (!alreadyReleased && !heldChordsRef.current.some((c) => c.code === chord.code)) {
            heldChordsRef.current = [...heldChordsRef.current, chord];
          }
          arpCounterRef.current = 0;
          if (!alreadyReleased) setCodePressed(chord.code, true);
          triggerArpStep(chord);
          return;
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
    [recordEventIfArmed, setCodePressed, triggerArpStep, writeStepRecordEvent]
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
        const userPitched = transposeNote(slot.note, octaveRef.current);

        const actualPlayed = audioEngine.attackLiveNote(slot.code, inst, userPitched, 0.88);
        if (alreadyReleased) {
          window.setTimeout(() => audioEngine.releaseLiveKey(slot.code), 160);
        } else {
          setCodePressed(slot.code, true);
        }

        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: slot.frenchLabel,
          secondary: `${actualPlayed} · ${cfg.shortName}`,
          instrumentName: cfg.name,
          timestamp: now,
        });

        if (stepRecActiveRef.current && !isPlayingRef.current) {
          writeStepRecordEvent({
            instrument: inst,
            type: 'note',
            notes: [actualPlayed],
            label: slot.frenchLabel,
            fullLabel: `${slot.frenchLabel} (${actualPlayed})`,
            duration: '8n',
            velocity: 0.82,
          });
          return;
        }

        const eventId = recordEventIfArmed({
          step: currentStepRef.current,
          instrument: inst,
          type: 'note',
          notes: [actualPlayed],
          label: slot.frenchLabel,
          fullLabel: `${slot.frenchLabel} (${actualPlayed})`,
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
        combo.pads.forEach((padId, idx) => {
          const offset = idx === 0 ? undefined : Tone.now() + 0.04;
          audioEngine.triggerDrum(padId, offset);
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
        flashCode(code, 150);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: combo.label,
          secondary: 'Batterie · Rythme double',
          instrumentName: 'Batterie',
          timestamp: now,
        });
      });
    },
    [flashCode, recordEventIfArmed]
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
        combo.pads.forEach((padId, idx) => {
          const offset = idx === 0 ? undefined : Tone.now() + 0.03;
          audioEngine.triggerTechno(padId, offset);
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
        flashCode(code, 150);
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: combo.label,
          secondary: 'Techno · Combo Club',
          instrumentName: 'Techno Boum-Boum',
          timestamp: now,
        });
      });
    },
    [flashCode, recordEventIfArmed]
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

  // ---- Mode Sections A / B / C / D ----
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

  const handleToggleChainSections = useCallback(() => {
    setChainSections((prev) => {
      const next = !prev;
      chainSectionsRef.current = next;
      flashDisplay(
        next ? 'A→D ON' : `Sec. ${activeSectionRef.current}`,
        next ? 'Enchaînement auto des sections' : 'Boucle sur la section active'
      );
      return next;
    });
  }, [flashDisplay]);

  const handleCopySectionToNext = useCallback(() => {
    const sourceSec =
      viewModeRef.current === 'midi' ? activeSectionRef.current : getTargetSection();
    const nextSec = SECTIONS[(SECTIONS.indexOf(sourceSec) + 1) % SECTIONS.length];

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
    flashDisplay(`${sourceSec} → ${nextSec}`, 'Copié · Enchaînement A→D activé');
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
      events,
    }),
    [
      chainSections,
      currentSongName,
      events,
      fx.bpm,
      fx.filter,
      fx.reverb,
      quickSlots,
      scaleId,
      trackFx,
      trackVolumes,
    ]
  );

  // Auth listener (Google & Email/Password Firebase Auth)
  useEffect(() => {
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

      unsubWorkspace = subscribeCloudWorkspace(
        verifiedUid,
        (remote) => {
          if (!remote) return;
          setLastRemoteWorkspace(remote);
          const isFromOtherWrite =
            remote.clientRev !== lastPushedRevRef.current &&
            remote.clientRev > lastAppliedRemoteRevRef.current;

          if (!isFromOtherWrite) return;

          // If THIS device currently has an empty loop (ex: fresh phone login) and the cloud has a real song,
          // load it automatically so the PC's song appears immediately on the phone!
          if (eventsRef.current.length === 0 && remote.events.length > 0) {
            lastAppliedRemoteRevRef.current = remote.clientRev;
            lastPushedRevRef.current = Math.max(lastPushedRevRef.current, remote.clientRev);
            applyWorkspacePayloadRef.current?.(remote, `Reçu de ${remote.deviceLabel}`);
            setPendingRemoteWorkspace(null);
            setSyncStatus('synced');
            setSyncMessage(`Reçu de ${remote.deviceLabel}`);
            return;
          }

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

    void initCloud().catch(() => {
      if (!cancelled) {
        setSyncStatus('error');
        setSyncMessage('Connexion cloud refusée ou hors ligne — cliquez sur Envoyer pour réessayer');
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
      setSyncMessage('Impossible de joindre le cloud (déconnectez-vous puis reconnectez-vous)');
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
    } catch {
      setSyncStatus('error');
      setSyncMessage('Échec de l’envoi (vérifiez votre connexion)');
    }
  }, [currentWorkspacePayload, deviceLabel, ensureCloudReady, flashDisplay, verifiedUid]);

  // Debounced auto-sync (2.5s when idle, skipping no-op writes and never overwriting a non-empty cloud song with an empty device)
  useEffect(() => {
    if (!verifiedUid || profileReadyUid !== verifiedUid || !autoCloudSync || isPlaying || isRecording) {
      return;
    }
    // Never overwrite a non-empty remote song on first login from an empty phone
    if (
      currentWorkspacePayload.events.length === 0 &&
      lastRemoteWorkspace &&
      lastRemoteWorkspace.events.length > 0
    ) {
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

      const hasMulti = new Set(payload.events.map((e) => getEventSection(e))).size > 1;
      const nextChain = payload.chainSections ?? hasMulti;
      setChainSections(nextChain);
      chainSectionsRef.current = nextChain;
      setActiveSection('A');
      activeSectionRef.current = 'A';
      setPlayingSection('A');
      playingSectionRef.current = 'A';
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

    const hasMulti = new Set(song.events.map((e) => getEventSection(e))).size > 1;
    const nextChain = song.chainSections ?? hasMulti;
    setChainSections(nextChain);
    chainSectionsRef.current = nextChain;
    setActiveSection('A');
    activeSectionRef.current = 'A';
    setPlayingSection('A');
    playingSectionRef.current = 'A';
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
    setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
    setEvents([]);
    setMutedTracks({});
    setCurrentSongId(null);
    setCurrentSongName(`Nouveau morceau ${savedSongs.length + 1}`);
    setActiveSection('A');
    activeSectionRef.current = 'A';
    setPlayingSection('A');
    playingSectionRef.current = 'A';
    setChainSections(false);
    chainSectionsRef.current = false;
  }, [savedSongs.length]);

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

        const hasMulti = new Set(preset.events.map((e) => getEventSection(e))).size > 1;
        const nextChain = preset.chainSections ?? hasMulti;
        setChainSections(nextChain);
        chainSectionsRef.current = nextChain;
        setActiveSection('A');
        activeSectionRef.current = 'A';
        setPlayingSection('A');
        playingSectionRef.current = 'A';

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

  const handlePickInstrument = useCallback((instrumentId: InstrumentId, slotIndex: number) => {
    void audioEngine.ensureStarted();
    audioEngine.loadInstrument(instrumentId);
    heldChordsRef.current = [];
    audioEngine.releaseAllLive();

    setQuickSlots((prev) => {
      const next = [...prev];
      const existingIndex = next.indexOf(instrumentId);
      if (existingIndex !== -1 && existingIndex !== slotIndex) {
        next[existingIndex] = next[slotIndex];
      }
      next[slotIndex] = instrumentId;
      return next;
    });
    setActiveSlotIndex(slotIndex);

    const cfg = getInstrumentById(instrumentId);
    const now = Date.now();
    lastLiveDisplayRef.current = now;
    setActiveDisplay({
      primary: cfg.shortName,
      secondary: cfg.description,
      instrumentName: cfg.name,
      timestamp: now,
    });
  }, []);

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
      'Comma',
      'Period',
      'Semicolon',
      'Quote',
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

      // Touches 1 à 6 -> sélectionne l'un des 6 instruments rapides
      const slotIdx = (SLOT_CODES as readonly string[]).indexOf(code);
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

      // Rangée du haut (7, 8, 9, 0, -, =, `) : tous les menus & fenêtres
      if (code === 'Digit7') {
        e.preventDefault();
        closeAllOverlays();
        setLibrarySlotTarget(activeSlotIndexRef.current);
        return;
      }
      if (code === 'Digit8') {
        e.preventDefault();
        closeAllOverlays();
        setPresetMenuOpen(true);
        return;
      }
      if (code === 'Digit9') {
        e.preventDefault();
        closeAllOverlays();
        setSongsModalOpen(true);
        return;
      }
      if (code === 'Digit0') {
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
      if (code === 'Slash') {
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

      // [ et ] : Gamme précédente / suivante
      if (code === 'BracketLeft' || code === 'BracketRight') {
        e.preventDefault();
        const idx = SCALES.findIndex((s) => s.id === scaleIdRef.current);
        const delta = code === 'BracketRight' ? 1 : -1;
        const nextScale = SCALES[(idx + delta + SCALES.length) % SCALES.length];
        setScaleId(nextScale.id);
        flashDisplay(nextScale.name, `Gamme · ${nextScale.mood}`);
        return;
      }

      // \ (AZERTY : *) : Activer / Couper l'enchaînement des sections A→D
      if (code === 'Backslash') {
        e.preventDefault();
        handleToggleChainSections();
        return;
      }

      // Shift + S : Ouvrir la fenêtre Synchronisation PC <-> Téléphone
      if (code === 'KeyS' && e.shiftKey) {
        e.preventDefault();
        closeAllOverlays();
        setCloudSyncOpen(true);
        return;
      }

      // C : Métronome On / Off | Shift+C : Copier la section vers la suivante (A→B→C→D)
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

      // B : Annuler la dernière action
      if (code === 'KeyB') {
        e.preventDefault();
        handleUndo();
        flashDisplay('Annuler', 'Retour en arrière');
        return;
      }

      // N : Couper / Remettre le son (Mute) de l'instrument actif
      if (code === 'KeyN') {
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

      // V : Changer le mode Arpégiateur (Normal -> Arpège ↑ -> Arpège ↕ -> Rythme)
      if (code === 'KeyV') {
        e.preventDefault();
        const idx = ARP_MODES.findIndex((m) => m.id === arpModeRef.current);
        const next = ARP_MODES[(idx + 1) % ARP_MODES.length];
        setArpMode(next.id);
        flashDisplay(next.label, next.hint);
        return;
      }

      // M : Changer la piste Batterie / Techno / Bruitage | Shift + M en mode Pas à pas : Durée ¼t→½t→1t→2t→4t
      if (code === 'KeyM') {
        e.preventDefault();
        if (e.shiftKey && stepRecActiveRef.current) {
          const idx = STEP_REC_OPTIONS.findIndex((o) => o.span === stepRecSpanRef.current);
          const nextOpt = STEP_REC_OPTIONS[(idx + 1) % STEP_REC_OPTIONS.length];
          handleChangeStepRecSpan(nextOpt.span);
          return;
        }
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

      // ← / → : Déplacer le curseur sur les 16 temps | Shift + ← / → : Section A/B/C/D | L : Cocher
      if (code === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) {
          const idx = SECTIONS.indexOf(activeSectionRef.current);
          const prevSec = SECTIONS[(idx + SECTIONS.length - 1) % SECTIONS.length];
          handleSelectSection(prevSec);
          return;
        }
        setSequencerCursorStep((prev) => (prev + 15) % 16);
        return;
      }
      if (code === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) {
          const idx = SECTIONS.indexOf(activeSectionRef.current);
          const nextSec = SECTIONS[(idx + 1) % SECTIONS.length];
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

      // , / . : Réverbe -5% / +5%
      if (code === 'Comma' || code === 'Period') {
        e.preventDefault();
        const delta = code === 'Period' ? 5 : -5;
        setFx((prev) => {
          const reverb = Math.max(0, Math.min(100, prev.reverb + delta));
          flashDisplay(`Rév ${reverb}%`, 'Réverbe & ambiance');
          return { ...prev, reverb };
        });
        return;
      }

      // ; / ' : Filtre -5% / +5%
      if (code === 'Semicolon' || code === 'Quote') {
        e.preventDefault();
        const delta = code === 'Quote' ? 5 : -5;
        setFx((prev) => {
          const filter = Math.max(0, Math.min(100, prev.filter + delta));
          flashDisplay(`Fil ${filter}%`, 'Clarté du filtre');
          return { ...prev, filter };
        });
        return;
      }

      if (code === 'KeyU') {
        e.preventDefault();
        handleStutterChange(true);
        return;
      }
      if (code === 'KeyI') {
        e.preventDefault();
        handleFilterRiseChange(true);
        return;
      }
      if (code === 'KeyO') {
        e.preventDefault();
        setFx((prev) => {
          const next = !prev.styloGlide;
          flashDisplay(next ? 'Glissé ON' : 'Glissé OFF', 'Stylophone · Notes glissées');
          return { ...prev, styloGlide: next };
        });
        return;
      }
      if (code === 'KeyP') {
        e.preventDefault();
        setFx((prev) => {
          const next = !prev.styloVibrato;
          flashDisplay(next ? 'Vibr. ON' : 'Vibr. OFF', 'Stylophone · Vibrato');
          return { ...prev, styloVibrato: next };
        });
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
    const counts: Record<SectionId, number> = { A: 0, B: 0, C: 0, D: 0 };
    for (const ev of events) {
      counts[getEventSection(ev)] += 1;
    }
    return counts;
  }, [events]);

  const activeSections = useMemo<SectionId[]>(() => {
    const nonEmpty = SECTIONS.filter((s) => sectionCounts[s] > 0);
    return nonEmpty.length > 0 ? nonEmpty : ['A'];
  }, [sectionCounts]);

  const displayedSection: SectionId = isPlaying && chainSections ? playingSection : activeSection;

  const trackEventCounts = useMemo(() => {
    const counts: Partial<Record<InstrumentId, number>> = {};
    for (const ev of events) {
      if (getEventSection(ev) !== displayedSection) continue;
      counts[ev.instrument] = (counts[ev.instrument] || 0) + 1;
    }
    return counts;
  }, [displayedSection, events]);

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#D8E0E8] text-[#17212E] flex flex-col safe-pad">
      <div className="flex-1 min-h-0 w-full max-w-[1640px] mx-auto flex flex-col gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-1 overflow-hidden">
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
          activeDisplay={activeDisplay}
          presetMenuOpen={presetMenuOpen}
          onSetPresetMenuOpen={setPresetMenuOpen}
          onLoadPreset={handleLoadPreset}
          onOpenSongsExport={() => setSongsModalOpen(true)}
          onOpenMixer={() => setMixerOpen(true)}
          onOpenSampleStudio={() => setSampleStudioOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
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

        {/* Zone Principale : Console 4 étages + Panneau Studio Ordinateur (écrans PC >= 1280px) */}
        <div className="flex-1 min-h-0 flex gap-2 overflow-hidden">
          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-1 overflow-hidden">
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

            {viewMode === 'midi' ? (
              <MidiEditorView
                scale={scale}
                activeInstrument={activeInstrument}
                keyboardLayout={keyboardLayout}
                keyboardActive={!anyOverlayOpen}
                onSelectInstrument={handleSelectInstrumentFromMidi}
                events={events}
                currentStep={currentStep}
                isPlaying={isPlaying}
                activeSection={activeSection}
                playingSection={playingSection}
                chainSections={chainSections}
                sectionCounts={sectionCounts}
                onSelectSection={handleSelectSection}
                onToggleChainSections={handleToggleChainSections}
                onCopySectionToNext={handleCopySectionToNext}
                customSamples={customSamples}
                onAddEvent={handleMidiAddEvent}
                onUpdateEvent={handleMidiUpdateEvent}
                onDeleteEvent={handleMidiDeleteEvent}
                onDuplicateEvent={handleMidiDuplicateEvent}
                onPreviewEvent={handleMidiPreviewEvent}
              />
            ) : (
              <>
                {/* ÉTAGE 3 — Boucle 16 temps, Sections A/B/C/D & Effets sonores */}
                <SequencerFxDeck
                  activeInstrument={activeInstrument}
                  keyboardLayout={keyboardLayout}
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
                  onToggleChainSections={handleToggleChainSections}
                  onCopySectionToNext={handleCopySectionToNext}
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

                {/* ÉTAGE 4 — Accords (+ Arpégiateur) & Mélodie / Batterie / Techno / Bruitages */}
                <PerformanceKeyboardDeck
                  scale={scale}
                  activeInstrument={activeInstrument}
                  keyboardLayout={keyboardLayout}
                  octaveShift={octaveShift}
                  onChangeOctave={(delta) =>
                    setOctaveShift((prev) => Math.max(-1, Math.min(1, prev + delta)))
                  }
                  arpMode={arpMode}
                  onChangeArpMode={setArpMode}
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
              onLoadSong={handleLoadSong}
              onOpenSongsModal={() => setSongsModalOpen(true)}
            />
          )}
        </div>
      </div>

      <InstrumentLibraryModal
        open={librarySlotTarget !== null}
        onClose={() => setLibrarySlotTarget(null)}
        targetSlotIndex={librarySlotTarget ?? activeSlotIndex}
        onChangeTargetSlot={(idx) => setLibrarySlotTarget(idx)}
        quickSlots={quickSlots}
        activeInstrument={activeInstrument}
        sampleStatus={sampleStatus}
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
        onResetHeroAuto={() => setHeroOverrideIndex(null)}
        onToggleAutoOpenOnPlay={() => setAutoOpenLcdOnPlay((prev) => !prev)}
        onStopPlayback={stopTransport}
        onCloseKeepPlaying={() => setPocketLcdOpen(false)}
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
        onPullRemoteWorkspace={handlePullRemoteWorkspace}
        onUploadAllLocalSongs={handleUploadAllLocalSongs}
        onImportProjectPayload={(payload) => {
          applyWorkspacePayload(payload, 'Fichier importé');
          setCloudSyncOpen(false);
        }}
      />

      <KeyboardGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onRestartTour={handleRestartTour}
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

      <OfflineIndicator />
    </div>
  );
}
