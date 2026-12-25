import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Tone from 'tone';
import { RotateCw, X } from 'lucide-react';
import { audioEngine, SampleStatusMap } from './audio/AudioEngine';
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
  SLOT_CODES,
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
  SavedSong,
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
import { InstrumentLibraryModal } from './components/InstrumentLibraryModal';
import { MixerModal } from './components/MixerModal';
import { SongsExportModal } from './components/SongsExportModal';
import { SampleStudioModal } from './components/SampleStudioModal';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_KEY = 'klasynth_state_v2';

interface SavedSession {
  scaleId: string;
  keyboardLayout: KeyboardLayout;
  bpm: number;
  reverb: number;
  filter: number;
  quickSlots: InstrumentId[];
  trackVolumes?: Partial<Record<InstrumentId, number>>;
  songName?: string;
  events: LooperNoteEvent[];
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
      songName: typeof parsed.songName === 'string' ? parsed.songName : 'Ma boucle',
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
  const [activeSampleLane, setActiveSampleLane] = useState<CustomSampleId>('sample_0');
  const [keyboardLayout, setKeyboardLayout] = useState<KeyboardLayout>(
    saved?.keyboardLayout ?? 'qwerty'
  );
  const [octaveShift, setOctaveShift] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);

  const [events, setEvents] = useState<LooperNoteEvent[]>(
    saved ? saved.events : DEFAULT_EVENTS
  );
  const [undoStack, setUndoStack] = useState<LooperNoteEvent[][]>([]);
  const [mutedTracks, setMutedTracks] = useState<Partial<Record<InstrumentId, boolean>>>({});
  const [trackVolumes, setTrackVolumes] = useState<Partial<Record<InstrumentId, number>>>(
    saved?.trackVolumes ?? {}
  );

  // Multi-song management & WAV export
  const [savedSongs, setSavedSongs] = useState<SavedSong[]>(() => loadSavedSongs());
  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [currentSongName, setCurrentSongName] = useState<string>(saved?.songName ?? 'Ma boucle');
  const [isExportingWav, setIsExportingWav] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);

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
  const [mixerOpen, setMixerOpen] = useState<boolean>(false);
  const [songsModalOpen, setSongsModalOpen] = useState<boolean>(false);
  const [sampleStudioOpen, setSampleStudioOpen] = useState<boolean>(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState<boolean>(false);
  const [librarySlotTarget, setLibrarySlotTarget] = useState<number | null>(null);
  const [sequencerCursorStep, setSequencerCursorStep] = useState<number>(0);
  const [portraitDismissed, setPortraitDismissed] = useState<boolean>(false);
  const [isNarrowPortrait, setIsNarrowPortrait] = useState<boolean>(false);

  const anyOverlayOpen =
    librarySlotTarget !== null ||
    mixerOpen ||
    songsModalOpen ||
    sampleStudioOpen ||
    guideOpen ||
    presetMenuOpen;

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
  const activeSampleLaneRef = useRef(activeSampleLane);
  const scaleIdRef = useRef(scaleId);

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
  activeSampleLaneRef.current = activeSampleLane;
  scaleIdRef.current = scaleId;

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
    setSongsModalOpen(false);
    setSampleStudioOpen(false);
    setGuideOpen(false);
    setPresetMenuOpen(false);
  }, []);

  // Preload active 6 favorite instruments + any instruments present in the saved loop + custom IndexedDB samples
  useEffect(() => {
    const initialSet = new Set<InstrumentId>(quickSlots);
    events.forEach((ev) => initialSet.add(ev.instrument));
    audioEngine.preloadInstruments(Array.from(initialSet));
    const unsub = audioEngine.subscribeStatus(setSampleStatus);

    // Sync persisted track volumes
    (Object.entries(trackVolumes) as Array<[InstrumentId, number]>).forEach(([id, vol]) => {
      if (typeof vol === 'number') audioEngine.setTrackVolume(id, vol);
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

  // Persist user preferences, quick slots, volumes & active loop in localStorage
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
        songName: currentSongName,
        events,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [scaleId, keyboardLayout, fx.bpm, fx.reverb, fx.filter, quickSlots, trackVolumes, currentSongName, events]);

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

  const recordEventIfArmed = useCallback((ev: Omit<LooperNoteEvent, 'id'>) => {
    if (!isRecordingRef.current || !isPlayingRef.current) return;
    const step = currentStepRef.current;

    setEvents((prev) => {
      const exists = prev.some(
        (item) =>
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
                !(item.step === step && item.instrument === ev.instrument && item.type === 'chord')
            )
          : prev;

      return [
        ...filtered,
        {
          ...ev,
          step,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        },
      ];
    });
  }, []);

  const playLooperEvent = useCallback((ev: LooperNoteEvent, time?: number) => {
    if (ev.type === 'drum') {
      audioEngine.triggerDrum(ev.notes[0] as DrumPadId, time);
    } else if (ev.type === 'sample') {
      const slotId = ev.notes[0] as CustomSampleId;
      const rate = ev.notes[1] ? Number(ev.notes[1]) || 1 : 1;
      audioEngine.triggerCustomSample(slotId, time, rate);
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
      if (inst === 'drums' || inst === 'sampler') return;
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
    currentStepRef.current = 0;

    repeatIdRef.current = Tone.getTransport().scheduleRepeat((time) => {
      const step = stepCounter % 16;
      stepCounter += 1;
      currentStepRef.current = step;

      if (metroRef.current && step % 4 === 0) {
        audioEngine.triggerMetronome(step === 0, time);
      }

      const stepEvents = eventsRef.current.filter((e) => e.step === step);
      let chordDisplayEvent: LooperNoteEvent | null = null;

      for (const ev of stepEvents) {
        if (mutedRef.current[ev.instrument]) continue;
        playLooperEvent(ev, time);
        if (ev.type === 'chord') {
          chordDisplayEvent = ev;
        }
      }

      Tone.getDraw().schedule(() => {
        setCurrentStep(step);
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
    setCurrentStep(0);
    currentStepRef.current = 0;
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

  const handleTogglePlay = useCallback(() => {
    if (isExportingWav) return;
    if (isPlayingRef.current) {
      stopTransport();
    } else {
      void startTransport();
    }
  }, [isExportingWav, startTransport, stopTransport]);

  const handleToggleRec = useCallback(() => {
    if (isExportingWav) return;
    if (!isPlayingRef.current) {
      setIsRecording(true);
      void startTransport();
    } else {
      setIsRecording((prev) => !prev);
    }
  }, [isExportingWav, startTransport]);

  // ---- WAV Stereo Audio Export ----
  const handleExportWav = useCallback(
    async (bars: number) => {
      if (isExportingWav || eventsRef.current.length === 0) return;

      stopTransport();
      setIsExportingWav(true);
      setExportProgress(2);

      await audioEngine.ensureStarted();
      const usedInsts = Array.from(new Set(eventsRef.current.map((e) => e.instrument)));
      audioEngine.preloadInstruments(usedInsts);
      audioEngine.setBpm(fx.bpm);
      audioEngine.setReverb(fx.reverb);
      audioEngine.setFilter(fx.filter);

      const totalSteps = bars * 16;
      const snapshotEvents = [...eventsRef.current];
      const snapshotMuted = { ...mutedRef.current };

      audioEngine.startWavCapture();

      let stepCounter = 0;
      let exportRepeatId: number | null = null;

      await new Promise<void>((resolve) => {
        exportRepeatId = Tone.getTransport().scheduleRepeat((time) => {
          if (stepCounter >= totalSteps) {
            if (exportRepeatId !== null) {
              Tone.getTransport().clear(exportRepeatId);
              exportRepeatId = null;
            }
            Tone.getDraw().schedule(() => {
              setExportProgress(98);
              window.setTimeout(() => {
                Tone.getTransport().stop();
                resolve();
              }, 450);
            }, time);
            return;
          }

          const step = stepCounter % 16;
          stepCounter += 1;

          for (const ev of snapshotEvents) {
            if (ev.step !== step || snapshotMuted[ev.instrument]) continue;
            playLooperEvent(ev, time);
          }

          const pct = Math.min(96, (stepCounter / totalSteps) * 96);
          Tone.getDraw().schedule(() => {
            setCurrentStep(step);
            setExportProgress(pct);
          }, time);
        }, '16n');

        Tone.getTransport().start('+0.05');
      });

      const wavBlob = audioEngine.stopWavCapture();
      const safeName = (currentSongName.trim() || 'klasynth-boucle')
        .toLowerCase()
        .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-')
        .replace(/^-+|-+$/g, '');
      triggerBlobDownload(wavBlob, `${safeName || 'klasynth-boucle'}.wav`);

      setExportProgress(100);
      setCurrentStep(0);
      window.setTimeout(() => {
        setIsExportingWav(false);
        setExportProgress(0);
      }, 400);
    },
    [currentSongName, fx.bpm, fx.filter, fx.reverb, isExportingWav, playLooperEvent, stopTransport]
  );

  // ---- Performance handlers ----
  const handlePressChord = useCallback(
    (chord: ChordSlot) => {
      void audioEngine.ensureStarted().then(() => {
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
          if (!heldChordsRef.current.some((c) => c.code === chord.code)) {
            heldChordsRef.current = [...heldChordsRef.current, chord];
          }
          arpCounterRef.current = 0;
          setCodePressed(chord.code, true);
          triggerArpStep(chord);
          return;
        }

        const baseNotes = inst === 'ukulele' ? chord.ukuleleNotes : chord.notes;
        const playedNotes = audioEngine.attackLiveChord(chord.code, inst, baseNotes, 0.82);

        if (cfg.sustained) {
          setCodePressed(chord.code, true);
        } else {
          flashCode(chord.code, 180);
        }

        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: inst,
          type: 'chord',
          notes: playedNotes,
          label: chord.symbol,
          fullLabel: `${chord.symbol} — ${chord.frenchName}`,
          duration: cfg.sustained ? '1n' : '2n',
          velocity: 0.78,
        });
      });
    },
    [flashCode, recordEventIfArmed, setCodePressed, triggerArpStep]
  );

  const handleReleaseChord = useCallback(
    (chord: ChordSlot) => {
      heldChordsRef.current = heldChordsRef.current.filter((c) => c.code !== chord.code);
      audioEngine.releaseLiveKey(chord.code);
      setCodePressed(chord.code, false);
    },
    [setCodePressed]
  );

  const handlePressMelody = useCallback(
    (slot: MelodySlot) => {
      void audioEngine.ensureStarted().then(() => {
        const inst = activeInstrumentRef.current;
        const cfg = getInstrumentById(inst);
        const userPitched = transposeNote(slot.note, octaveRef.current);

        const actualPlayed = audioEngine.attackLiveNote(slot.code, inst, userPitched, 0.88);

        if (cfg.sustained) {
          setCodePressed(slot.code, true);
        } else {
          flashCode(slot.code, 160);
        }

        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: slot.frenchLabel,
          secondary: `${actualPlayed} · ${cfg.shortName}`,
          instrumentName: cfg.name,
          timestamp: now,
        });

        recordEventIfArmed({
          step: currentStepRef.current,
          instrument: inst,
          type: 'note',
          notes: [actualPlayed],
          label: slot.frenchLabel,
          fullLabel: `${slot.frenchLabel} (${actualPlayed})`,
          duration: cfg.sustained ? '2n' : '4n',
          velocity: 0.82,
        });
      });
    },
    [flashCode, recordEventIfArmed, setCodePressed]
  );

  const handleReleaseMelody = useCallback(
    (slot: MelodySlot) => {
      audioEngine.releaseLiveKey(slot.code);
      setCodePressed(slot.code, false);
    },
    [setCodePressed]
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
    [flashCode, recordEventIfArmed]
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

  const handleTriggerCustomSample = useCallback(
    (slotId: CustomSampleId, code: string) => {
      void audioEngine.ensureStarted().then(() => {
        const rate = samplerRateRef.current;
        const ok = audioEngine.triggerCustomSample(slotId, undefined, rate);
        if (!ok) {
          setSampleStudioOpen(true);
          return;
        }
        flashCode(code, 160);
        const meta = customSamplesRef.current[slotId];
        const label = meta?.name ?? 'Bruitage';
        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: label.slice(0, 8),
          secondary: `Bruitage · ×${rate}`,
          instrumentName: 'Bruitages & Extraits',
          timestamp: now,
        });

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
    [flashCode, recordEventIfArmed]
  );

  // ---- Custom Sample Studio handlers ----
  const handleSaveSampleBlob = useCallback(
    async (slotId: CustomSampleId, blob: Blob, name: string, source: 'mic' | 'file') => {
      await audioEngine.ensureStarted();
      const durationSec = await audioEngine.loadCustomSampleFromBlob(slotId, blob);
      const slotCfg = CUSTOM_SAMPLE_SLOTS.find((s) => s.id === slotId)!;
      const record = {
        id: slotId,
        index: slotCfg.index,
        name: name.trim() || slotCfg.defaultName,
        durationSec,
        updatedAt: Date.now(),
        source,
        blob,
      };
      customBlobsRef.current[slotId] = blob;
      await saveStoredSample(record);
      setCustomSamples((prev) => ({ ...prev, [slotId]: recordToMeta(record) }));
      audioEngine.triggerCustomSample(slotId);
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

      setEvents((prev) => {
        setUndoStack((stack) => [...stack.slice(-24), prev]);

        if (inst === 'drums') {
          const exists = prev.some(
            (ev) => ev.step === step && ev.instrument === 'drums' && ev.notes[0] === activeDrumLane
          );
          if (exists) {
            return prev.filter(
              (ev) =>
                !(ev.step === step && ev.instrument === 'drums' && ev.notes[0] === activeDrumLane)
            );
          }
          const pad = DRUM_PADS.find((p) => p.id === activeDrumLane);
          audioEngine.triggerDrum(activeDrumLane);
          return [
            ...prev,
            {
              id: `${Date.now()}-${step}-${activeDrumLane}`,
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

        if (inst === 'sampler') {
          const exists = prev.some(
            (ev) => ev.step === step && ev.instrument === 'sampler' && ev.notes[0] === activeSampleLane
          );
          if (exists) {
            return prev.filter(
              (ev) =>
                !(ev.step === step && ev.instrument === 'sampler' && ev.notes[0] === activeSampleLane)
            );
          }
          const meta = customSamplesRef.current[activeSampleLane];
          if (!meta) {
            setSampleStudioOpen(true);
            return prev;
          }
          audioEngine.triggerCustomSample(activeSampleLane, undefined, samplerRateRef.current);
          return [
            ...prev,
            {
              id: `${Date.now()}-${step}-${activeSampleLane}`,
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

        const existingOnStep = prev.filter((ev) => ev.step === step && ev.instrument === inst);
        if (existingOnStep.length > 0) {
          return prev.filter((ev) => !(ev.step === step && ev.instrument === inst));
        }

        const cfg = getInstrumentById(inst);
        const tonicChord = scaleRef.current.chords[0];
        const rawNotes = inst === 'ukulele' ? tonicChord.ukuleleNotes : tonicChord.notes;
        const notes = cfg.octaveOffset
          ? rawNotes.map((n) => transposeNote(n, cfg.octaveOffset!))
          : rawNotes;

        audioEngine.triggerChord(inst, notes, cfg.sustained ? '2n' : '4n', undefined, 0.78, false);
        return [
          ...prev,
          {
            id: `${Date.now()}-${step}-${inst}`,
            step,
            instrument: inst,
            type: 'chord',
            notes,
            label: tonicChord.symbol,
            fullLabel: `${tonicChord.symbol} — ${tonicChord.frenchName}`,
            duration: cfg.sustained ? '2n' : '4n',
            velocity: 0.78,
          },
        ];
      });
    },
    [activeDrumLane, activeSampleLane]
  );

  // ---- MIDI Editor CRUD handlers ----
  const handleMidiAddEvent = useCallback((ev: Omit<LooperNoteEvent, 'id'>): string => {
    const id = `midi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setEvents((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return [...prev, { ...ev, id }];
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

  const handleResetVolumes = useCallback(() => {
    INSTRUMENTS.forEach((inst) => audioEngine.setTrackVolume(inst.id, 80));
    setTrackVolumes({});
  }, []);

  const handleClearTrack = useCallback((instId: InstrumentId) => {
    setEvents((prev) => {
      const hasTrack = prev.some((e) => e.instrument === instId);
      if (!hasTrack) return prev;
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return prev.filter((e) => e.instrument !== instId);
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setEvents((prev) => {
      if (prev.length === 0) return prev;
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return [];
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setEvents(previous);
      return stack.slice(0, -1);
    });
  }, []);

  // ---- Multi-Song Management ----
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
    },
    [currentSongId, currentSongName, events, fx.bpm, fx.filter, fx.reverb, quickSlots, savedSongs.length, scaleId, trackVolumes]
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
    INSTRUMENTS.forEach((inst) => {
      audioEngine.setTrackVolume(inst.id, song.trackVolumes?.[inst.id] ?? 80);
    });
    setMutedTracks({});
    setEvents(song.events);
    setCurrentSongId(song.id);
    setCurrentSongName(song.name);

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
    },
    [currentSongId]
  );

  const handleNewBlankSong = useCallback(() => {
    setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
    setEvents([]);
    setMutedTracks({});
    setCurrentSongId(null);
    setCurrentSongName(`Nouveau morceau ${savedSongs.length + 1}`);
  }, [savedSongs.length]);

  const handleLoadPreset = useCallback(
    (preset: PresetGroove) => {
      void audioEngine.ensureStarted().then(() => {
        const needed = Array.from(new Set(preset.events.map((e) => e.instrument)));
        audioEngine.preloadInstruments(needed);

        setUndoStack((stack) => [...stack.slice(-24), eventsRef.current]);
        setScaleId(preset.scaleId);
        setFx((prev) => ({ ...prev, bpm: preset.bpm }));
        setMutedTracks({});
        setCurrentSongId(null);
        setCurrentSongName(preset.name);
        setEvents(
          preset.events.map((ev, idx) => ({
            ...ev,
            id: `preset-${preset.id}-${idx}-${Date.now()}`,
          }))
        );

        const now = Date.now();
        lastLiveDisplayRef.current = now;
        setActiveDisplay({
          primary: preset.name,
          secondary: `${preset.bpm} BPM`,
          instrumentName: getInstrumentById(activeInstrumentRef.current).name,
          timestamp: now,
        });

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

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;

      // Ctrl+Z / Cmd+Z pour Annuler (sauf si saisie dans un champ texte)
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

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

      // Espace : Lecture / Pause
      if (code === 'Space') {
        e.preventDefault();
        const willPlay = !isPlayingRef.current;
        handleTogglePlay();
        flashDisplay(willPlay ? 'Lecture' : 'Pause', willPlay ? 'Boucle en cours' : 'Boucle en pause');
        return;
      }

      // Entrée : Enregistrer / Stop Enreg.
      if (code === 'Enter') {
        e.preventDefault();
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

      // C : Métronome On / Off
      if (code === 'KeyC') {
        e.preventDefault();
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

      // M : Changer la piste Batterie / Bruitage dans le séquenceur 16 pas
      if (code === 'KeyM') {
        e.preventDefault();
        if (activeInstrumentRef.current === 'drums') {
          const idx = DRUM_SEQUENCER_LANES.indexOf(activeDrumLaneRef.current);
          const nextLane = DRUM_SEQUENCER_LANES[(idx + 1) % DRUM_SEQUENCER_LANES.length];
          setActiveDrumLane(nextLane);
          const pad = DRUM_PADS.find((p) => p.id === nextLane);
          flashDisplay(pad?.shortName ?? nextLane, 'Piste batterie 16 temps');
        } else if (activeInstrumentRef.current === 'sampler') {
          const idx = CUSTOM_SAMPLE_SLOTS.findIndex((s) => s.id === activeSampleLaneRef.current);
          const nextSlot = CUSTOM_SAMPLE_SLOTS[(idx + 1) % CUSTOM_SAMPLE_SLOTS.length];
          setActiveSampleLane(nextSlot.id);
          const label = customSamplesRef.current[nextSlot.id]?.name ?? nextSlot.defaultName;
          flashDisplay(label.slice(0, 8), 'Piste bruitage 16 temps');
        }
        return;
      }

      // ← / → : Déplacer le curseur sur les 16 temps | L : Activer / Retirer la case
      if (code === 'ArrowLeft') {
        e.preventDefault();
        setSequencerCursorStep((prev) => (prev + 15) % 16);
        return;
      }
      if (code === 'ArrowRight') {
        e.preventDefault();
        setSequencerCursorStep((prev) => (prev + 1) % 16);
        return;
      }
      if (code === 'KeyL') {
        e.preventDefault();
        const step = sequencerCursorRef.current;
        handleStepClick(step);
        flashDisplay(`Temps ${step + 1}`, 'Case modifiée au clavier');
        return;
      }

      // ↑ / ↓ : Vitesse (BPM) +2 / -2
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        e.preventDefault();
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

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    closeAllOverlays,
    flashDisplay,
    handleClearAll,
    handleClearTrack,
    handleFilterRiseChange,
    handlePressChord,
    handlePressMelody,
    handleReleaseChord,
    handleReleaseMelody,
    handleStepClick,
    handleStutterChange,
    handleTogglePlay,
    handleToggleRec,
    handleTriggerCustomSample,
    handleTriggerDrum,
    handleTriggerDrumCombo,
    handleUndo,
    stopTransport,
  ]);

  const trackEventCounts = useMemo(() => {
    const counts: Partial<Record<InstrumentId, number>> = {};
    for (const ev of events) {
      counts[ev.instrument] = (counts[ev.instrument] || 0) + 1;
    }
    return counts;
  }, [events]);

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#D8E0E8] text-[#17212E] flex flex-col safe-pad gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-1">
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

      {/* ÉTAGE 1 — Commandes, Mode Jouer/MIDI, Morceaux/WAV, Mixeur, Bruitages & Transport */}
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
        customSampleCount={Object.keys(customSamples).length}
      />

      {/* ÉTAGE 2 — 6 Instruments rapides (1 à 6) + Bibliothèque de 29 vrais sons */}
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
          customSamples={customSamples}
          onAddEvent={handleMidiAddEvent}
          onUpdateEvent={handleMidiUpdateEvent}
          onDeleteEvent={handleMidiDeleteEvent}
          onDuplicateEvent={handleMidiDuplicateEvent}
          onPreviewEvent={handleMidiPreviewEvent}
        />
      ) : (
        <>
          {/* ÉTAGE 3 — Boucle 16 temps & Effets sonores */}
          <SequencerFxDeck
            activeInstrument={activeInstrument}
            keyboardLayout={keyboardLayout}
            activeDrumLane={activeDrumLane}
            onSelectDrumLane={setActiveDrumLane}
            activeSampleLane={activeSampleLane}
            onSelectSampleLane={setActiveSampleLane}
            customSamples={customSamples}
            currentStep={currentStep}
            cursorStep={sequencerCursorStep}
            onSelectCursorStep={setSequencerCursorStep}
            isPlaying={isPlaying}
            isRecording={isRecording}
            events={events}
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

          {/* ÉTAGE 4 — Accords (+ Arpégiateur) & Mélodie / Batterie / Bruitages */}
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
          />
        </>
      )}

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
        onExportWav={(bars) => void handleExportWav(bars)}
        eventCount={events.length}
      />

      <SampleStudioModal
        open={sampleStudioOpen}
        onClose={() => setSampleStudioOpen(false)}
        keyboardLayout={keyboardLayout}
        customSamples={customSamples}
        onSaveSampleBlob={handleSaveSampleBlob}
        onRenameSample={handleRenameSample}
        onDeleteSample={handleDeleteSample}
        onPreviewSample={(slotId) => {
          void audioEngine.ensureStarted().then(() => {
            audioEngine.triggerCustomSample(slotId, undefined, samplerPlaybackRate);
          });
        }}
        onActivateSamplerInstrument={handleActivateSamplerInstrument}
      />

      <KeyboardGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        layout={keyboardLayout}
        onToggleLayout={() =>
          setKeyboardLayout((prev) => (prev === 'qwerty' ? 'azerty' : 'qwerty'))
        }
      />

      <OfflineIndicator />
    </div>
  );
}
