import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Eye,
  Gauge,
  Hand as HandIcon,
  Headphones,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sliders,
  Sparkles,
  Star,
  Usb,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AudienceMode,
  HandsMode,
  InputMode,
  Lesson,
  LessonProgressRecord,
  PitchFrame,
  PracticeMode,
  SessionSummary,
  StageViewMode,
} from '../types/music';
import { QWERTY_TO_MIDI, midiToNoteName } from '../audio/noteUtils';
import { pianoSynth } from '../audio/pianoSynth';
import { livePitchEngine, matchTargetNotes } from '../audio/pitchEngine';
import { midiEngine } from '../audio/midiEngine';
import { getBeatsPerBar, getTotalBeats } from '../data/curriculum';
import { ScrollingGrandStaff, StepStatus } from './ScrollingGrandStaff';
import { FallingNotesCanvas } from './FallingNotesCanvas';
import { PianoKeyboard } from './PianoKeyboard';
import { HandPositionGuide, computeDualHandGuidance } from './HandPositionGuide';
import { CelebrationConfetti, MiloCatMascot } from './KidsMascot';

interface PianoStageProps {
  lesson: Lesson;
  audienceMode: AudienceMode;
  previousProgress?: LessonProgressRecord;
  initialTempoPercent?: number;
  initialPracticeMode?: PracticeMode;
  autoStartDemo?: boolean;
  initialViewMode: StageViewMode;
  initialInputMode: InputMode;
  micSensitivity: number;
  bestPreviousScore: number;
  hasNextLesson: boolean;
  isSignedIn: boolean;
  isGuest: boolean;
  firebaseReady: boolean;
  onExit: () => void;
  onCompleteSession: (
    summary: SessionSummary,
    options?: { forceGuestSave?: boolean }
  ) => Promise<{ savedToCloud: boolean; savedLocally: boolean }>;
  onNextLesson: () => void;
  onOpenCalibration: () => void;
  onChangeViewPreference: (mode: StageViewMode) => void;
  onChangeInputPreference: (mode: InputMode) => void;
  onSignInPrompt: () => Promise<void>;
}

const TEMPO_PRESETS = [60, 75, 90, 100, 115];

export const PianoStage: React.FC<PianoStageProps> = ({
  lesson,
  audienceMode,
  previousProgress,
  initialTempoPercent,
  initialPracticeMode,
  autoStartDemo,
  initialViewMode,
  initialInputMode,
  micSensitivity,
  bestPreviousScore,
  hasNextLesson,
  isSignedIn,
  isGuest,
  firebaseReady,
  onExit,
  onCompleteSession,
  onNextLesson,
  onOpenCalibration,
  onChangeViewPreference,
  onChangeInputPreference,
  onSignInPrompt,
}) => {
  const isKids = audienceMode === 'kids';
  const displayLessonTitle = isKids && lesson.kidsTitle ? lesson.kidsTitle : lesson.title;

  // Visual & Practice Settings
  const [viewMode, setViewMode] = useState<StageViewMode>(initialViewMode);
  const [inputMode, setInputMode] = useState<InputMode>(initialInputMode);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>(initialPracticeMode ?? 'wait');
  const [handFilter, setHandFilter] = useState<HandsMode>(
    lesson.hands === 'both' ? 'both' : lesson.hands
  );
  const [tempoPercent, setTempoPercent] = useState<number>(initialTempoPercent ?? 100);
  const [autoTempo, setAutoTempo] = useState<boolean>(false);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(true);
  const [showNoteNames, setShowNoteNames] = useState<boolean>(
    isKids || lesson.levelNumber <= 3 || Boolean(lesson.isFreePlaySong)
  );
  const [showHandGuide, setShowHandGuide] = useState<boolean>(true);
  const [speakerMuted, setSpeakerMuted] = useState<boolean>(initialInputMode === 'mic');

  // Loop A-B state in beats: [startBeat, endBeat]
  const [loopRange, setLoopRange] = useState<[number, number] | null>(null);
  const [loopAnchorBar, setLoopAnchorBar] = useState<number | null>(null);

  // Playback lifecycle
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);

  // Live musical state
  const [currentBeat, setCurrentBeat] = useState<number>(0);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [stepStatuses, setStepStatuses] = useState<StepStatus[]>(() =>
    lesson.steps.map(() => 'pending')
  );
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [perfectCount, setPerfectCount] = useState<number>(0);
  const [goodCount, setGoodCount] = useState<number>(0);
  const [missCount, setMissCount] = useState<number>(0);
  const [feedbackPopup, setFeedbackPopup] = useState<{
    id: number;
    label: string;
    tone: 'perfect' | 'good' | 'miss';
  } | null>(null);

  // Live Input signals
  const [micActive, setMicActive] = useState<boolean>(false);
  const [micSuspended, setMicSuspended] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [midiDeviceCount, setMidiDeviceCount] = useState<number>(0);
  const [midiDeviceName, setMidiDeviceName] = useState<string>('');
  const [sustainDown, setSustainDown] = useState<boolean>(false);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [pitchFrame, setPitchFrame] = useState<PitchFrame | null>(null);
  const [touchMidis, setTouchMidis] = useState<number[]>([]);
  const [midiMidis, setMidiMidis] = useState<number[]>([]);
  const [demoMidis, setDemoMidis] = useState<number[]>([]);

  // Post-session summary
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [savingCloud, setSavingCloud] = useState<boolean>(false);
  const [savedToCloud, setSavedToCloud] = useState<boolean>(false);
  const [savedLocally, setSavedLocally] = useState<boolean>(false);

  // Refs for smooth 60fps animation loop without stale closures
  const beatRef = useRef<number>(0);
  const stepIdxRef = useRef<number>(0);
  const statusesRef = useRef<StepStatus[]>(lesson.steps.map(() => 'pending'));
  const slowStepsRef = useRef<Set<number>>(new Set());
  const waitingSinceRef = useRef<number>(0);
  const lastHitAtRef = useRef<number>(0);
  const lastHitMidisRef = useRef<number[]>([]);
  const lastMetronomeBeatRef = useRef<number>(-1);
  const lastBackingStepRef = useRef<number>(-1);
  const sessionStartTimeRef = useRef<number>(0);
  const finishedRef = useRef<boolean>(false);
  const statsRef = useRef({ score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0 });
  const pitchFrameRef = useRef<PitchFrame | null>(null);
  const touchMidisRef = useRef<number[]>([]);
  const midiMidisRef = useRef<number[]>([]);

  const totalBeats = useMemo(() => getTotalBeats(lesson), [lesson]);
  const beatsPerBar = getBeatsPerBar(lesson);
  const totalBars = Math.max(1, Math.ceil(totalBeats / beatsPerBar));
  const effectiveBpm = Math.round((lesson.bpm * tempoPercent) / 100);

  // Compute keyboard framing slightly padded around lesson's note range
  const { minMidi, maxMidi } = useMemo(() => {
    const allMidis = lesson.steps.flatMap((s) => s.notes.map((n) => n.midi));
    const low = Math.min(lesson.minMidi, ...allMidis);
    const high = Math.max(lesson.maxMidi, ...allMidis);
    const span = high - low;
    if (span < 14) {
      return { minMidi: Math.max(36, low - 2), maxMidi: Math.min(96, low + 14) };
    }
    return { minMidi: Math.max(36, low - 1), maxMidi: Math.min(96, high + 1) };
  }, [lesson]);

  // Reset state whenever lesson or prescribed launch options change
  useEffect(() => {
    setHandFilter(lesson.hands === 'both' ? 'both' : lesson.hands);
    setPracticeMode(initialPracticeMode ?? 'wait');
    setTempoPercent(initialTempoPercent ?? 100);
    setShowNoteNames(isKids || lesson.levelNumber <= 3 || Boolean(lesson.isFreePlaySong));
    setLoopRange(null);
    setLoopAnchorBar(null);
    setShowIntro(true);
    setSummary(null);
    setSavedToCloud(false);
    resetProgressState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, initialPracticeMode, initialTempoPercent, isKids]);

  // Keep synth mute state synced (during demo mode always unmute so user hears the demo!)
  useEffect(() => {
    pianoSynth.setMuted(isDemoMode ? false : speakerMuted);
  }, [speakerMuted, isDemoMode]);

  // Keep pitch engine sensitivity updated
  useEffect(() => {
    livePitchEngine.setSensitivity(micSensitivity);
  }, [micSensitivity]);

  const getFilteredTargetNotes = useCallback(
    (stepIndex: number) => {
      const step = lesson.steps[stepIndex];
      if (!step) return [];
      if (handFilter === 'both') return step.notes;
      return step.notes.filter((n) => n.hand === handFilter);
    },
    [lesson.steps, handFilter]
  );

  const resetProgressState = useCallback(
    (overrideLoop?: [number, number] | null) => {
      const effectiveLoop = overrideLoop !== undefined ? overrideLoop : loopRange;
      const startBeat = effectiveLoop ? effectiveLoop[0] : 0;
      const firstIdx = Math.max(
        0,
        lesson.steps.findIndex((s) => s.beat >= startBeat - 0.001)
      );
      beatRef.current = startBeat;
      stepIdxRef.current = firstIdx;
      statusesRef.current = lesson.steps.map((_, i) => (i < firstIdx ? 'hit' : 'pending'));
      slowStepsRef.current.clear();
      waitingSinceRef.current = 0;
      lastHitAtRef.current = 0;
      lastHitMidisRef.current = [];
      lastMetronomeBeatRef.current = -1;
      lastBackingStepRef.current = -1;
      finishedRef.current = false;
      statsRef.current = { score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0 };

      setCurrentBeat(startBeat);
      setActiveStepIndex(firstIdx);
      setStepStatuses([...statusesRef.current]);
      setScore(0);
      setCombo(0);
      setPerfectCount(0);
      setGoodCount(0);
      setMissCount(0);
      setDemoMidis([]);
      setFeedbackPopup(null);
    },
    [lesson.steps, loopRange]
  );

  const triggerFeedback = useCallback((label: string, tone: 'perfect' | 'good' | 'miss') => {
    setFeedbackPopup({ id: performance.now(), label, tone });
  }, []);

  // Microphone & MIDI input subscriptions
  useEffect(() => {
    let active = true;
    const unsubPitch = livePitchEngine.subscribe((frame) => {
      if (!active) return;
      pitchFrameRef.current = frame;
      setPitchFrame(frame);
      setMicSuspended(livePitchEngine.getAudioState() === 'suspended');
    });

    const startMicIfNeeded = async () => {
      if (inputMode === 'mic') {
        setMicError(null);
        try {
          await livePitchEngine.start();
          if (active) {
            setMicActive(true);
            setMicSuspended(livePitchEngine.getAudioState() === 'suspended');
          }
        } catch (err) {
          if (active) {
            setMicActive(false);
            setMicSuspended(false);
            setMicError(
              err instanceof Error
                ? err.message
                : 'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser atau pindah ke Piano Layar.'
            );
          }
        }
      } else {
        livePitchEngine.stop();
        if (active) {
          setMicActive(false);
          setMicSuspended(false);
          pitchFrameRef.current = null;
          setPitchFrame(null);
        }
      }
    };

    void startMicIfNeeded();

    return () => {
      active = false;
      unsubPitch();
      livePitchEngine.stop();
      pianoSynth.stopAll();
    };
  }, [inputMode]);

  useEffect(() => {
    if (inputMode !== 'midi') {
      midiMidisRef.current = [];
      setMidiMidis([]);
      setMidiError(null);
      setSustainDown(false);
      pianoSynth.setSustainPedal(false);
      return;
    }

    let active = true;
    let unsubNotes = () => {};
    let unsubDevices = () => {};
    let unsubPedal = () => {};
    setMidiError(null);

    midiEngine
      .connect()
      .then((devices) => {
        if (!active) return;
        setMidiDeviceCount(devices.length);
        setMidiDeviceName(devices[0]?.name || '');
        unsubDevices = midiEngine.subscribeDevices((d) => {
          setMidiDeviceCount(d.length);
          setMidiDeviceName(d[0]?.name || '');
        });
        unsubPedal = midiEngine.subscribePedal((down) => {
          setSustainDown(down);
          pianoSynth.setSustainPedal(down);
        });
        unsubNotes = midiEngine.subscribeNotes((midi, velocity, isOn) => {
          const next = midiEngine.getActiveMidis();
          midiMidisRef.current = next;
          setMidiMidis(next);
          if (isOn) {
            pianoSynth.playNote(midi, { velocity: Math.max(0.35, velocity) });
          } else {
            pianoSynth.releaseNote(midi);
          }
        });
      })
      .catch((err) => {
        if (!active) return;
        setMidiDeviceCount(0);
        setMidiDeviceName('');
        setMidiError(err instanceof Error ? err.message : 'MIDI tidak tersedia di browser ini.');
      });

    return () => {
      active = false;
      unsubNotes();
      unsubDevices();
      unsubPedal();
      pianoSynth.setSustainPedal(false);
    };
  }, [inputMode]);

  // Desktop QWERTY piano keyboard support (always available for fast testing!)
  useEffect(() => {
    const heldKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space' && !showIntro && !summary) {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }

      const k = e.key.toLowerCase();
      const midi = QWERTY_TO_MIDI[k];
      if (midi !== undefined && !heldKeys.has(k)) {
        heldKeys.add(k);
        pianoSynth.playNote(midi, { velocity: 0.78 });
        touchMidisRef.current = [...new Set([...touchMidisRef.current, midi])];
        setTouchMidis(touchMidisRef.current);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const midi = QWERTY_TO_MIDI[k];
      if (midi !== undefined) {
        heldKeys.delete(k);
        pianoSynth.releaseNote(midi);
        touchMidisRef.current = touchMidisRef.current.filter((m) => m !== midi);
        setTouchMidis(touchMidisRef.current);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [showIntro, summary]);

  const handleVirtualKeyDown = useCallback((midi: number) => {
    pianoSynth.unlock();
    pianoSynth.playNote(midi, { velocity: 0.8 });
    touchMidisRef.current = [...new Set([...touchMidisRef.current, midi])];
    setTouchMidis(touchMidisRef.current);
  }, []);

  const handleVirtualKeyUp = useCallback((midi: number) => {
    pianoSynth.releaseNote(midi);
    touchMidisRef.current = touchMidisRef.current.filter((m) => m !== midi);
    setTouchMidis(touchMidisRef.current);
  }, []);

  const finishLesson = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setIsPlaying(false);
    setIsDemoMode(false);
    setDemoMidis([]);

    const { score: finalScore, maxCombo: finalMaxCombo, perfect, good, miss } = statsRef.current;
    const judgedTotal = Math.max(1, perfect + good + miss);
    const accuracy = Math.min(100, Math.round(((perfect + good * 0.75) / judgedTotal) * 100));
    const rawStars = accuracy >= 92 ? 3 : accuracy >= 78 ? 2 : accuracy >= 60 ? 1 : 0;
    // 3rd star requires near-real tempo (>= 85%) so players build true fluency
    const stars = rawStars === 3 && tempoPercent < 85 ? 2 : rawStars;
    const durationSec = Math.max(
      5,
      Math.round((performance.now() - (sessionStartTimeRef.current || performance.now())) / 1000)
    );
    const xpEarned = Math.round(
      35 + stars * 30 + Math.floor(accuracy * 0.5) + lesson.levelNumber * 12
    );

    // Identify weakest 2-bar span (missed notes weight 2, hesitant >1.8s steps weight 1)
    const barIssues = new Map<number, number>();
    lesson.steps.forEach((step, idx) => {
      const barNum = Math.min(totalBars, Math.max(1, Math.floor(step.beat / beatsPerBar) + 1));
      let weight = 0;
      if (statusesRef.current[idx] === 'miss') weight += 2;
      if (slowStepsRef.current.has(idx)) weight += 1;
      if (weight > 0) {
        barIssues.set(barNum, (barIssues.get(barNum) ?? 0) + weight);
      }
    });
    let worstBar = 0;
    let worstWeight = 0;
    barIssues.forEach((w, b) => {
      if (w > worstWeight) {
        worstWeight = w;
        worstBar = b;
      }
    });
    const weakBars: [number, number] | null =
      worstBar > 0 ? [worstBar, Math.min(totalBars, worstBar + 1)] : null;

    const sessionSummary: SessionSummary = {
      lesson,
      accuracy,
      score: finalScore,
      stars,
      maxCombo: finalMaxCombo,
      perfectCount: perfect,
      goodCount: good,
      missCount: miss,
      tempoPercent,
      practiceMode,
      weakBars,
      inputMode,
      durationSec,
      xpEarned,
      isNewBest: finalScore > bestPreviousScore,
    };

    setSummary(sessionSummary);
    pianoSynth.playSuccessChime();

    // Auto-save to Firestore if signed in (Gmail / PIN), or to device if in Guest mode
    if (isSignedIn || isGuest) {
      setSavingCloud(true);
      try {
        const res = await onCompleteSession(sessionSummary);
        setSavedToCloud(res.savedToCloud);
        setSavedLocally(res.savedLocally);
      } catch (err) {
        console.error('Failed saving session:', err);
      } finally {
        setSavingCloud(false);
      }
    }
  }, [
    beatsPerBar,
    bestPreviousScore,
    inputMode,
    isGuest,
    isSignedIn,
    lesson,
    onCompleteSession,
    practiceMode,
    tempoPercent,
    totalBars,
  ]);

  const startPractice = useCallback(
    (demo = false, overrideLoop?: [number, number] | null) => {
      pianoSynth.unlock();
      if (!demo && inputMode === 'mic') {
        void livePitchEngine
          .start()
          .then(() => {
            setMicActive(true);
            setMicSuspended(livePitchEngine.getAudioState() === 'suspended');
          })
          .catch(() => {});
      }
      setShowIntro(false);
      setSummary(null);
      setSavedToCloud(false);
      setSavedLocally(false);
      setIsDemoMode(demo);
      resetProgressState(overrideLoop);
      sessionStartTimeRef.current = performance.now();

      if (demo || practiceMode === 'rhythm') {
        // Play musical count-in before scrolling
        setIsPlaying(false);
        let beatNum = beatsPerBar;
        setCountInBeat(beatNum);
        const msPerBeat = (60 / effectiveBpm) * 1000;
        pianoSynth.playMetronomeClick(true);

        const tick = () => {
          beatNum -= 1;
          if (beatNum > 0) {
            setCountInBeat(beatNum);
            pianoSynth.playMetronomeClick(false);
            setTimeout(tick, msPerBeat);
          } else {
            setCountInBeat(null);
            sessionStartTimeRef.current = performance.now();
            setIsPlaying(true);
          }
        };
        setTimeout(tick, msPerBeat);
      } else {
        setCountInBeat(null);
        setIsPlaying(true);
      }
    },
    [beatsPerBar, effectiveBpm, inputMode, practiceMode, resetProgressState]
  );

  // Collection "Dengar lengkap": start the full-song demo once when the stage opens
  const startPracticeRef = useRef(startPractice);
  startPracticeRef.current = startPractice;
  useEffect(() => {
    if (!autoStartDemo) return;
    const timer = setTimeout(() => startPracticeRef.current(true), 0);
    return () => clearTimeout(timer);
  }, [autoStartDemo, lesson.id]);

  const handleDrillWeakBars = useCallback(
    (barStart: number, barEnd: number) => {
      const nextLoop: [number, number] = [
        Math.max(0, (barStart - 1) * beatsPerBar),
        Math.min(totalBeats, barEnd * beatsPerBar),
      ];
      setLoopRange(nextLoop);
      setLoopAnchorBar(null);
      setTempoPercent(75);
      setAutoTempo(true);
      startPractice(false, nextLoop);
    },
    [beatsPerBar, startPractice, totalBeats]
  );

  // Combine currently sounding MIDI notes from active input(s)
  const getCombinedSoundingMidis = useCallback((): number[] => {
    const out = new Set<number>();
    if (inputMode === 'mic' && pitchFrameRef.current) {
      pitchFrameRef.current.activeMidis.forEach((m) => out.add(m));
    }
    midiMidisRef.current.forEach((m) => out.add(m));
    touchMidisRef.current.forEach((m) => out.add(m));
    return [...out];
  }, [inputMode]);

  // Main 60fps Interactive Stage Engine (Demo / Wait Mode / Flow Rhythm Mode)
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastTime = performance.now();
    const beatsPerSecond = effectiveBpm / 60;

    const frameLoop = (now: number) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      const loopEnd = loopRange ? loopRange[1] : totalBeats;
      const loopStart = loopRange ? loopRange[0] : 0;

      // Advance loop back to A when looping (+ Auto-Tempo speed ramp if accurate!)
      if (loopRange && beatRef.current >= loopEnd) {
        if (autoTempo && !isDemoMode && tempoPercent < 100) {
          const loopSteps = lesson.steps.filter((s) => s.beat >= loopStart && s.beat < loopEnd);
          const loopHit = loopSteps.filter((_, idx) => {
            const realIdx = lesson.steps.indexOf(loopSteps[idx]);
            return statusesRef.current[realIdx] === 'hit';
          }).length;
          if (loopSteps.length > 0 && loopHit / loopSteps.length >= 0.88) {
            const nextTempo = Math.min(100, tempoPercent + 10);
            setTempoPercent(nextTempo);
            triggerFeedback(`TEMPO NAIK → ${nextTempo}%`, 'perfect');
          }
        }
        beatRef.current = loopStart;
        const restartIdx = Math.max(
          0,
          lesson.steps.findIndex((s) => s.beat >= loopStart - 0.001)
        );
        stepIdxRef.current = restartIdx;
        lastBackingStepRef.current = restartIdx - 1;
        lastMetronomeBeatRef.current = Math.floor(loopStart) - 1;
        statusesRef.current = lesson.steps.map((s, i) =>
          s.beat >= loopStart && s.beat < loopEnd ? 'pending' : statusesRef.current[i]
        );
        setStepStatuses([...statusesRef.current]);
        setActiveStepIndex(restartIdx);
      }

      // Skip steps that have no notes for the currently selected isolated hand
      while (
        stepIdxRef.current < lesson.steps.length &&
        !isDemoMode &&
        getFilteredTargetNotes(stepIdxRef.current).length === 0
      ) {
        const skippedStep = lesson.steps[stepIdxRef.current];
        if (beatRef.current >= skippedStep.beat) {
          // Play the isolated opposite hand softly as accompaniment!
          if (!speakerMuted && lastBackingStepRef.current < stepIdxRef.current) {
            skippedStep.notes.forEach((n) =>
              pianoSynth.playNote(n.midi, {
                velocity: 0.48,
                durationSec: (n.durationBeats ?? skippedStep.durationBeats) / beatsPerSecond,
                isBacking: true,
              })
            );
            lastBackingStepRef.current = stepIdxRef.current;
          }
          stepIdxRef.current += 1;
          setActiveStepIndex(stepIdxRef.current);
        } else {
          break;
        }
      }

      const activeIdx = stepIdxRef.current;
      const activeStep = lesson.steps[activeIdx];

      // Metronome click in Demo or Rhythm mode
      if ((isDemoMode || practiceMode === 'rhythm') && metronomeOn) {
        const wholeBeat = Math.floor(beatRef.current);
        if (wholeBeat > lastMetronomeBeatRef.current && wholeBeat >= 0) {
          lastMetronomeBeatRef.current = wholeBeat;
          pianoSynth.playMetronomeClick(wholeBeat % beatsPerBar === 0);
        }
      }

      if (isDemoMode) {
        // DEMO VIDEO MODE: Auto-plays every step cleanly with animated piano keys
        beatRef.current += dt * beatsPerSecond;
        // Play every step whose beat has passed this frame, so fast passages
        // (dense full-length songs) keep exact time instead of lagging one step per frame.
        let demoStep = lesson.steps[stepIdxRef.current];
        let playedAny = false;
        while (demoStep && beatRef.current >= demoStep.beat) {
          const step = demoStep;
          setDemoMidis(step.notes.map((n) => n.midi));
          step.notes.forEach((n) =>
            pianoSynth.playNote(n.midi, {
              velocity: n.hand === 'right' ? 0.78 : 0.62,
              durationSec: (n.durationBeats ?? step.durationBeats) / beatsPerSecond,
            })
          );
          if (step.backingNotes) {
            step.backingNotes.forEach((bm) =>
              pianoSynth.playNote(bm, {
                velocity: 0.42,
                durationSec: step.durationBeats / beatsPerSecond,
                isBacking: true,
              })
            );
          }
          statusesRef.current[stepIdxRef.current] = 'hit';
          stepIdxRef.current += 1;
          playedAny = true;
          if (loopRange && demoStep.beat >= loopRange[1]) break;
          demoStep = lesson.steps[stepIdxRef.current];
        }
        if (playedAny) {
          setStepStatuses([...statusesRef.current]);
          setActiveStepIndex(stepIdxRef.current);
        }

        setCurrentBeat(beatRef.current);
        if (!loopRange && beatRef.current >= totalBeats + 0.5) {
          setIsPlaying(false);
          setIsDemoMode(false);
          setDemoMidis([]);
          return;
        }
        rafId = requestAnimationFrame(frameLoop);
        return;
      }

      const soundingMidis = getCombinedSoundingMidis();
      const targetSpecs = activeStep ? getFilteredTargetNotes(activeIdx) : [];
      const targetMidis = targetSpecs.map((n) => n.midi);
      const isAcousticMic = inputMode === 'mic' && touchMidisRef.current.length === 0;

      if (practiceMode === 'wait') {
        // ============================================================
        // WAIT MODE: Glides to target note, pauses until player hits it!
        // ============================================================
        if (activeStep && beatRef.current < activeStep.beat) {
          beatRef.current = Math.min(activeStep.beat, beatRef.current + dt * beatsPerSecond * 1.15);
        }

        if (activeStep && beatRef.current >= activeStep.beat - 0.01) {
          if (waitingSinceRef.current === 0) {
            waitingSinceRef.current = now;
            // Play opposite hand / backing notes softly on arrival if not muted
            if (!speakerMuted && lastBackingStepRef.current < activeIdx) {
              const otherHandNotes = activeStep.notes.filter(
                (n) => handFilter !== 'both' && n.hand !== handFilter
              );
              otherHandNotes.forEach((n) =>
                pianoSynth.playNote(n.midi, {
                  velocity: 0.45,
                  durationSec: (n.durationBeats ?? activeStep.durationBeats) / beatsPerSecond,
                  isBacking: true,
                })
              );
              activeStep.backingNotes?.forEach((bm) =>
                pianoSynth.playNote(bm, {
                  velocity: 0.35,
                  durationSec: activeStep.durationBeats / beatsPerSecond,
                  isBacking: true,
                })
              );
              lastBackingStepRef.current = activeIdx;
            }
          }

          const { matched } = matchTargetNotes(soundingMidis, targetMidis, isAcousticMic);

          // Prevent instant double-trigger when consecutive steps share identical notes on acoustic sustain
          const sameAsPrev =
            targetMidis.length === lastHitMidisRef.current.length &&
            targetMidis.every((m) => lastHitMidisRef.current.includes(m));
          const minReattackMs = sameAsPrev ? (isAcousticMic ? 260 : 140) : 105;
          const hasFreshOnset =
            !isAcousticMic ||
            !sameAsPrev ||
            Boolean(
              pitchFrameRef.current?.activeNotes.some(
                (n) => targetMidis.includes(n.midi) && n.isOnset
              )
            ) ||
            now - lastHitAtRef.current > 460;

          if (matched && now - lastHitAtRef.current >= minReattackMs && hasFreshOnset) {
            const waitMs = now - waitingSinceRef.current;
            const isPerfect = waitMs < 950;
            if (waitMs > 1800) {
              slowStepsRef.current.add(activeIdx);
            }

            statusesRef.current[activeIdx] = 'hit';
            setStepStatuses([...statusesRef.current]);

            statsRef.current.combo += 1;
            statsRef.current.maxCombo = Math.max(
              statsRef.current.maxCombo,
              statsRef.current.combo
            );
            const nextCombo = statsRef.current.combo;
            const isMilestone = nextCombo > 0 && nextCombo % 10 === 0;
            if (isPerfect) {
              statsRef.current.perfect += 1;
              statsRef.current.score += 100 + nextCombo * 5;
              triggerFeedback(
                isMilestone
                  ? isKids
                    ? `KOMBO ${nextCombo}x! 🔥`
                    : `KOMBO ${nextCombo}x!`
                  : isKids
                    ? 'HEBAT! ⭐'
                    : 'PERFECT',
                'perfect'
              );
            } else {
              statsRef.current.good += 1;
              statsRef.current.score += 75 + nextCombo * 3;
              triggerFeedback(isKids ? 'BAGUS! ✨' : 'TEPAT', 'good');
            }

            setScore(statsRef.current.score);
            setCombo(statsRef.current.combo);
            setPerfectCount(statsRef.current.perfect);
            setGoodCount(statsRef.current.good);

            lastHitAtRef.current = now;
            lastHitMidisRef.current = targetMidis;
            waitingSinceRef.current = 0;

            stepIdxRef.current += 1;
            setActiveStepIndex(stepIdxRef.current);
          }
        } else if (!activeStep) {
          beatRef.current += dt * beatsPerSecond;
        }
      } else {
        // ============================================================
        // RHYTHM FLOW MODE: Continuous playhead + real-time timing score
        // ============================================================
        beatRef.current += dt * beatsPerSecond;

        if (activeStep) {
          const beatDelta = beatRef.current - activeStep.beat;
          const timeDeltaMs = (beatDelta / beatsPerSecond) * 1000;

          // Backing accompaniment playback at beat crossing
          if (!speakerMuted && beatDelta >= 0 && lastBackingStepRef.current < activeIdx) {
            activeStep.backingNotes?.forEach((bm) =>
              pianoSynth.playNote(bm, {
                velocity: 0.36,
                durationSec: activeStep.durationBeats / beatsPerSecond,
                isBacking: true,
              })
            );
            const otherHandNotes = activeStep.notes.filter(
              (n) => handFilter !== 'both' && n.hand !== handFilter
            );
            otherHandNotes.forEach((n) =>
              pianoSynth.playNote(n.midi, {
                velocity: 0.45,
                durationSec: (n.durationBeats ?? activeStep.durationBeats) / beatsPerSecond,
                isBacking: true,
              })
            );
            lastBackingStepRef.current = activeIdx;
          }

          // Timing window: [-260ms, +320ms]
          if (timeDeltaMs >= -260 && timeDeltaMs <= 320) {
            const { matched } = matchTargetNotes(soundingMidis, targetMidis, isAcousticMic);
            if (matched && now - lastHitAtRef.current >= 95) {
              const absErr = Math.abs(timeDeltaMs);
              const isPerfect = absErr <= 145;
              statusesRef.current[activeIdx] = 'hit';
              setStepStatuses([...statusesRef.current]);

              statsRef.current.combo += 1;
              statsRef.current.maxCombo = Math.max(
                statsRef.current.maxCombo,
                statsRef.current.combo
              );
              const nextCombo = statsRef.current.combo;
              const isMilestone = nextCombo > 0 && nextCombo % 10 === 0;
              if (isPerfect) {
                statsRef.current.perfect += 1;
                statsRef.current.score += 120 + nextCombo * 8;
                triggerFeedback(
                  isMilestone
                    ? isKids
                      ? `KOMBO ${nextCombo}x! 🔥`
                      : `KOMBO ${nextCombo}x!`
                    : isKids
                      ? 'HEBAT! ⭐'
                      : 'PERFECT',
                  'perfect'
                );
              } else {
                statsRef.current.good += 1;
                statsRef.current.score += 80 + nextCombo * 4;
                triggerFeedback(isKids ? 'BAGUS! ✨' : 'GOOD', 'good');
              }

              setScore(statsRef.current.score);
              setCombo(statsRef.current.combo);
              setPerfectCount(statsRef.current.perfect);
              setGoodCount(statsRef.current.good);

              lastHitAtRef.current = now;
              lastHitMidisRef.current = targetMidis;
              stepIdxRef.current += 1;
              setActiveStepIndex(stepIdxRef.current);
            }
          } else if (timeDeltaMs > 320) {
            // Missed step
            statusesRef.current[activeIdx] = 'miss';
            setStepStatuses([...statusesRef.current]);
            statsRef.current.combo = 0;
            statsRef.current.miss += 1;
            setCombo(0);
            setMissCount(statsRef.current.miss);
            triggerFeedback(isKids ? 'COBA LAGI' : 'TERLEWAT', 'miss');
            stepIdxRef.current += 1;
            setActiveStepIndex(stepIdxRef.current);
          }
        }
      }

      setCurrentBeat(beatRef.current);

      // Check completion (only when not looping)
      if (!loopRange && stepIdxRef.current >= lesson.steps.length && beatRef.current >= totalBeats - 0.15) {
        void finishLesson();
        return;
      }

      rafId = requestAnimationFrame(frameLoop);
    };

    rafId = requestAnimationFrame(frameLoop);
    return () => cancelAnimationFrame(rafId);
  }, [
    autoTempo,
    beatsPerBar,
    effectiveBpm,
    finishLesson,
    getCombinedSoundingMidis,
    getFilteredTargetNotes,
    handFilter,
    inputMode,
    isDemoMode,
    isKids,
    isPlaying,
    lesson.steps,
    loopRange,
    metronomeOn,
    practiceMode,
    speakerMuted,
    tempoPercent,
    totalBeats,
    triggerFeedback,
  ]);

  // Real-time Dual-Hand & Finger Positioning guidance (tracks active step & upcoming Thumb-Under/shifts)
  const handGuidance = useMemo(
    () => computeDualHandGuidance(lesson, showIntro ? 0 : activeStepIndex, handFilter),
    [activeStepIndex, handFilter, lesson, showIntro]
  );

  // Interactive click-to-seek along the progress bar so players can jump straight to any bar/chorus
  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetBeat = ratio * totalBeats;
    let nextIdx = lesson.steps.findIndex((s) => s.beat >= targetBeat - 0.05);
    if (nextIdx === -1) nextIdx = Math.max(0, lesson.steps.length - 1);

    const snappedBeat = lesson.steps[nextIdx]?.beat ?? targetBeat;
    beatRef.current = snappedBeat;
    stepIdxRef.current = nextIdx;
    lastBackingStepRef.current = nextIdx - 1;
    lastMetronomeBeatRef.current = Math.floor(snappedBeat) - 1;
    waitingSinceRef.current = 0;
    statusesRef.current = lesson.steps.map((_, i) => (i < nextIdx ? 'hit' : 'pending'));
    setCurrentBeat(snappedBeat);
    setActiveStepIndex(nextIdx);
    setStepStatuses([...statusesRef.current]);
  };

  // Live combined pressed keys for visual display
  const activeStep = lesson.steps[activeStepIndex];
  const currentTargetNotes = useMemo(() => {
    if (isDemoMode || !activeStep) return [];
    return getFilteredTargetNotes(activeStepIndex);
  }, [activeStep, activeStepIndex, getFilteredTargetNotes, isDemoMode]);

  const combinedDetectedMidis = useMemo(() => {
    if (isDemoMode) return demoMidis;
    const set = new Set<number>();
    if (inputMode === 'mic' && pitchFrame) {
      pitchFrame.activeMidis.forEach((m) => set.add(m));
    }
    midiMidis.forEach((m) => set.add(m));
    touchMidis.forEach((m) => set.add(m));
    return [...set];
  }, [demoMidis, inputMode, isDemoMode, midiMidis, pitchFrame, touchMidis]);

  const { wrongMidis } = useMemo(() => {
    if (isDemoMode || currentTargetNotes.length === 0) {
      return { wrongMidis: [] as number[] };
    }
    return matchTargetNotes(
      combinedDetectedMidis,
      currentTargetNotes.map((n) => n.midi),
      inputMode === 'mic' && touchMidis.length === 0
    );
  }, [combinedDetectedMidis, currentTargetNotes, inputMode, isDemoMode, touchMidis.length]);

  const handleToggleLoop = () => {
    const currentBar = Math.min(totalBars, Math.max(1, Math.floor(currentBeat / beatsPerBar) + 1));
    if (loopRange) {
      setLoopRange(null);
      setLoopAnchorBar(null);
    } else if (loopAnchorBar === null) {
      setLoopAnchorBar(currentBar);
    } else {
      const startBar = Math.min(loopAnchorBar, currentBar);
      const endBar = Math.max(loopAnchorBar, currentBar, startBar + 1);
      setLoopRange([(startBar - 1) * beatsPerBar, Math.min(totalBeats, endBar * beatsPerBar)]);
      setLoopAnchorBar(null);
    }
  };

  const judgedTotal = perfectCount + goodCount + missCount;
  const liveAccuracy =
    judgedTotal > 0 ? Math.round(((perfectCount + goodCount * 0.75) / judgedTotal) * 100) : 100;
  const progressPercent = Math.min(100, Math.round((currentBeat / Math.max(1, totalBeats)) * 100));

  const targetHintLabel = useMemo(() => {
    if (isDemoMode) return 'Mode Demo Video — dengarkan & perhatikan posisi jari';
    if (!activeStep) return 'Selesai!';
    const names = currentTargetNotes.map((n) => midiToNoteName(n.midi)).join(' + ');
    if (activeStep.chordLabel && currentTargetNotes.length >= 2) {
      return `Mainkan Akor ${activeStep.chordLabel} (${names})`;
    }
    return names ? `Mainkan nada ${names}` : 'Siap mengikuti irama';
  }, [activeStep, currentTargetNotes, isDemoMode]);

  return (
    <div className="stage-shell" id="piano-concert-stage">
      {/* Top Bar */}
      <header className="stage-topbar">
        <div className="stage-left-group">
          <button
            type="button"
            id="stage-exit-btn"
            className="stage-btn"
            onClick={() => {
              pianoSynth.stopAll();
              livePitchEngine.stop();
              onExit();
            }}
          >
            <ArrowLeft size={16} />
            <span>Keluar</span>
          </button>

          <div className="stage-title-wrap">
            <h1 className="stage-lesson-title">{displayLessonTitle}</h1>
            <div className="stage-lesson-meta">
              <span>{isKids ? `Pulau ${lesson.levelNumber}` : `Level ${lesson.levelNumber}`}</span>
              <span>•</span>
              <span className="mono">{effectiveBpm} BPM</span>
              <span>•</span>
              <span>{lesson.keySignature}</span>
            </div>
          </div>
        </div>

        <div className="stage-right-group">
          {/* Live Pitch & Volume Tuner Pill */}
          <div className="pitch-pill" title="Deteksi nada live dari piano Anda">
            {inputMode === 'mic' ? (
              micActive ? (
                <Mic size={15} color="#2ca87e" />
              ) : (
                <MicOff size={15} color="#e25d5f" />
              )
            ) : inputMode === 'midi' ? (
              <Usb size={15} color="#4686c2" />
            ) : (
              <Music2 size={15} color="#d99b38" />
            )}

            <span className="pitch-pill-note">
              {pitchFrame?.chordName
                ? pitchFrame.chordName
                : pitchFrame?.primary
                  ? pitchFrame.primary.name
                  : combinedDetectedMidis.length > 0
                    ? midiToNoteName(combinedDetectedMidis[0])
                    : '—'}
            </span>

            {inputMode === 'mic' && (
              <div className="pitch-vu-track">
                <div
                  className="pitch-vu-fill"
                  style={{ width: `${Math.round((pitchFrame?.rmsLevel ?? 0) * 100)}%` }}
                />
              </div>
            )}
          </div>

          {sustainDown && <span className="pedal-pill">Pedal ON</span>}

          <div className="stage-metrics">
            <div>
              <span className="stage-metric-val">{score}</span>
              <span className="stage-metric-lbl">Skor</span>
            </div>
            <div>
              <span className="stage-metric-val">{liveAccuracy}%</span>
              <span className="stage-metric-lbl">Akurasi</span>
            </div>
            <div>
              <span className="stage-metric-val">{combo}x</span>
              <span className="stage-metric-lbl">Kombo</span>
            </div>
          </div>
        </div>
      </header>

      {/* Interactive Practice Controls Bar */}
      <div className="stage-controls">
        <div className="control-cluster">
          <button
            type="button"
            id="stage-play-pause-btn"
            className={`stage-btn ${isPlaying && !isDemoMode ? 'active-emerald' : 'active'}`}
            onClick={() => {
              if (showIntro) {
                startPractice(false);
              } else if (isDemoMode) {
                startPractice(false);
              } else {
                setIsPlaying((p) => !p);
              }
            }}
          >
            {isPlaying && !isDemoMode ? <Pause size={15} /> : <Play size={15} />}
            <span>{isPlaying && !isDemoMode ? 'Jeda' : 'Mainkan'}</span>
          </button>

          <button
            type="button"
            id="stage-restart-btn"
            className="stage-btn"
            onClick={() => startPractice(false)}
            title="Ulangi dari awal"
          >
            <RotateCcw size={15} />
          </button>

          <button
            type="button"
            id="stage-demo-btn"
            className={`stage-btn ${isDemoMode ? 'active' : ''}`}
            onClick={() => {
              if (isDemoMode) {
                setIsDemoMode(false);
                setIsPlaying(false);
                setDemoMidis([]);
              } else {
                startPractice(true);
              }
            }}
          >
            <Headphones size={15} />
            <span>{isDemoMode ? 'Stop Demo' : 'Demo'}</span>
          </button>
        </div>

        <div className="control-divider" />

        {/* Practice Mode: Wait vs Rhythm */}
        <div className="control-cluster">
          <div className="segmented" role="group" aria-label="Mode latihan">
            <button
              type="button"
              className={practiceMode === 'wait' ? 'active' : ''}
              onClick={() => setPracticeMode('wait')}
              title="Mode Tunggu: partitur menunggu sampai nada benar ditekan"
            >
              Tunggu
            </button>
            <button
              type="button"
              className={practiceMode === 'rhythm' ? 'active' : ''}
              onClick={() => setPracticeMode('rhythm')}
              title="Mode Irama: berjalan terus mengikuti ketukan tempo"
            >
              Irama
            </button>
          </div>
        </div>

        {/* Visual View Mode: Hybrid / Not Balok / Falling Notes */}
        <div className="control-cluster">
          <div className="segmented" role="group" aria-label="Tampilan partitur">
            <button
              type="button"
              className={viewMode === 'hybrid' ? 'active' : ''}
              onClick={() => {
                setViewMode('hybrid');
                onChangeViewPreference('hybrid');
              }}
            >
              Hybrid
            </button>
            <button
              type="button"
              className={viewMode === 'staff' ? 'active' : ''}
              onClick={() => {
                setViewMode('staff');
                onChangeViewPreference('staff');
              }}
            >
              Balok
            </button>
            <button
              type="button"
              className={viewMode === 'falling' ? 'active' : ''}
              onClick={() => {
                setViewMode('falling');
                onChangeViewPreference('falling');
              }}
            >
              Falling
            </button>
          </div>
        </div>

        {/* Input Source Switcher */}
        <div className="control-cluster">
          <div className="segmented" role="group" aria-label="Sumber input piano">
            <button
              type="button"
              className={inputMode === 'mic' ? 'active' : ''}
              onClick={() => {
                setInputMode('mic');
                setSpeakerMuted(true);
                onChangeInputPreference('mic');
                void livePitchEngine
                  .start()
                  .then(() => {
                    setMicActive(true);
                    setMicSuspended(livePitchEngine.getAudioState() === 'suspended');
                  })
                  .catch(() => {});
              }}
              title="Deteksi nada live dari mikrofon"
            >
              Mic
            </button>
            <button
              type="button"
              className={inputMode === 'midi' ? 'active' : ''}
              onClick={() => {
                setInputMode('midi');
                setSpeakerMuted(false);
                onChangeInputPreference('midi');
              }}
              title={midiDeviceName || 'Hubungkan piano digital USB / Bluetooth MIDI'}
            >
              MIDI{midiDeviceCount > 0 ? ` (${midiDeviceCount})` : ''}
            </button>
            <button
              type="button"
              className={inputMode === 'touch' ? 'active' : ''}
              onClick={() => {
                setInputMode('touch');
                setSpeakerMuted(false);
                onChangeInputPreference('touch');
              }}
            >
              Layar
            </button>
          </div>

          {inputMode === 'mic' && (
            <button
              type="button"
              className="stage-btn"
              onClick={onOpenCalibration}
              title="Kalibrasi mikrofon ruangan"
            >
              <Sliders size={13} />
              <span>Kalib</span>
            </button>
          )}
        </div>

        <div className="control-divider" />

        {/* Tempo, Hand Isolation, Loop, Metronome, Speaker */}
        <div className="control-cluster">
          <button
            type="button"
            className="stage-btn mono"
            onClick={() => {
              const idx = TEMPO_PRESETS.indexOf(tempoPercent);
              const next = TEMPO_PRESETS[(idx + 1) % TEMPO_PRESETS.length];
              setTempoPercent(next);
            }}
            title="Klik untuk ganti kecepatan tempo"
          >
            {tempoPercent}%
          </button>

          <button
            type="button"
            className={`stage-btn ${autoTempo ? 'active' : ''}`}
            onClick={() => {
              setAutoTempo((prev) => {
                const next = !prev;
                if (next && tempoPercent >= 100) {
                  setTempoPercent(70);
                }
                return next;
              });
            }}
            title="Auto-Tempo: mulai pelan 70%, otomatis naik +10% setiap loop akurat ≥ 88%"
          >
            <Gauge size={13} />
            <span>Auto</span>
          </button>

          {lesson.hands === 'both' && (
            <div className="segmented" role="group" aria-label="Isolasi tangan">
              <button
                type="button"
                className={handFilter === 'both' ? 'active' : ''}
                onClick={() => setHandFilter('both')}
                title="Mainkan kedua tangan"
              >
                2 Tgn
              </button>
              <button
                type="button"
                className={handFilter === 'right' ? 'active' : ''}
                onClick={() => setHandFilter('right')}
              >
                Kanan
              </button>
              <button
                type="button"
                className={handFilter === 'left' ? 'active' : ''}
                onClick={() => setHandFilter('left')}
              >
                Kiri
              </button>
            </div>
          )}

          <button
            type="button"
            className={`stage-btn ${loopRange || loopAnchorBar !== null ? 'active' : ''}`}
            onClick={handleToggleLoop}
            title="Loop bagian sulit (A-B)"
          >
            <Repeat size={13} />
            <span>
              {loopRange
                ? `B${Math.floor(loopRange[0] / beatsPerBar) + 1}–${Math.ceil(loopRange[1] / beatsPerBar)}`
                : loopAnchorBar !== null
                  ? `Set B`
                  : 'Loop'}
            </span>
          </button>

          <button
            type="button"
            id="stage-toggle-hand-guide-btn"
            className={`stage-btn ${showHandGuide ? 'active-emerald' : ''}`}
            onClick={() => setShowHandGuide((v) => !v)}
            title="Tampilkan / sembunyikan panduan posisi jari & tangan"
          >
            <HandIcon size={13} />
            <span>Jari</span>
          </button>

          <button
            type="button"
            className={`stage-btn ${showNoteNames ? 'active-blue' : ''}`}
            onClick={() => setShowNoteNames((v) => !v)}
            title="Tampilkan / sembunyikan huruf nada"
          >
            <Eye size={13} />
            <span>Nada</span>
          </button>

          <button
            type="button"
            className={`stage-btn ${metronomeOn ? 'active-emerald' : ''}`}
            onClick={() => setMetronomeOn((v) => !v)}
            title="Metronom ketukan"
          >
            <span>Metro</span>
          </button>

          <button
            type="button"
            className="stage-btn"
            onClick={() => setSpeakerMuted((m) => !m)}
            title={
              speakerMuted
                ? 'Suara piano aplikasi dimatikan (ideal untuk piano asli via mikrofon)'
                : 'Suara piano aplikasi aktif'
            }
          >
            {speakerMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        </div>
      </div>

      {/* Inline Mic Error / iPad Wake / MIDI Roland Status Banners */}
      {micError && inputMode === 'mic' && (
        <div
          role="alert"
          style={{
            background: '#4a1b1d',
            color: '#ffdedf',
            padding: '8px 14px',
            fontSize: '0.82rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span>{micError}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="stage-btn active"
              onClick={() => {
                setMicError(null);
                void livePitchEngine
                  .start()
                  .then(() => {
                    setMicActive(true);
                    setMicSuspended(false);
                  })
                  .catch((e) =>
                    setMicError(e instanceof Error ? e.message : 'Gagal mengakses mikrofon.')
                  );
              }}
            >
              Coba Lagi Mic
            </button>
            <button
              type="button"
              className="stage-btn"
              onClick={() => {
                setInputMode('touch');
                setSpeakerMuted(false);
                setMicError(null);
              }}
            >
              Gunakan Piano Layar
            </button>
          </div>
        </div>
      )}

      {!micError && micSuspended && inputMode === 'mic' && (
        <div
          role="alert"
          style={{
            background: '#3d2c14',
            color: '#fae4bc',
            padding: '8px 14px',
            fontSize: '0.82rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span>Mikrofon iPad sedang mode hemat (suspended). Ketuk tombol di kanan agar deteksi nada live aktif.</span>
          <button
            type="button"
            className="stage-btn active"
            onClick={() => {
              void livePitchEngine.resumeIfSuspended().then((ok) => {
                setMicSuspended(!ok);
                setMicActive(ok);
              });
            }}
          >
            Aktifkan Mikrofon Sekarang
          </button>
        </div>
      )}

      {inputMode === 'midi' && midiError && (
        <div
          role="alert"
          style={{
            background: '#3b2517',
            color: '#fde6cc',
            padding: '9px 14px',
            fontSize: '0.81rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            lineHeight: 1.45,
          }}
        >
          <span style={{ flex: 1, minWidth: 240 }}>{midiError}</span>
          <button
            type="button"
            className="stage-btn active-emerald"
            onClick={() => {
              setInputMode('mic');
              setSpeakerMuted(true);
              setMidiError(null);
              onChangeInputPreference('mic');
              void livePitchEngine.start().catch(() => {});
            }}
          >
            Pakai Mic Live (Boost)
          </button>
        </div>
      )}

      {inputMode === 'midi' && !midiError && midiDeviceCount === 0 && (
        <div
          role="status"
          style={{
            background: '#1c2b3a',
            color: '#d6e9fb',
            padding: '8px 14px',
            fontSize: '0.81rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span>
            Menunggu piano MIDI... Pastikan kabel USB data tercolok dan di piano Roland ubah{' '}
            <strong>USB Driver → GENERIC</strong> (lalu restart piano).
          </span>
          <button
            type="button"
            className="stage-btn active-blue"
            onClick={() => {
              void midiEngine
                .rescan()
                .then((devs) => {
                  setMidiDeviceCount(devs.length);
                  setMidiDeviceName(devs[0]?.name || '');
                })
                .catch((err) =>
                  setMidiError(err instanceof Error ? err.message : 'Scan MIDI gagal.')
                );
            }}
          >
            Scan Ulang MIDI
          </button>
        </div>
      )}

      {/* Main Interactive Visual Viewport */}
      <div className="stage-viewport">
        {feedbackPopup && (
          <div key={feedbackPopup.id} className={`feedback-badge ${feedbackPopup.tone}`}>
            {feedbackPopup.label}
          </div>
        )}

        {countInBeat !== null && (
          <div className="countin-overlay">
            <div className="countin-number">{countInBeat}</div>
            <div className="countin-caption">Siapkan jari Anda di piano...</div>
          </div>
        )}

        {(viewMode === 'hybrid' || viewMode === 'staff') && (
          <div className={`staff-container mode-${viewMode}`}>
            <ScrollingGrandStaff
              lesson={lesson}
              currentBeat={currentBeat}
              stepStatuses={stepStatuses}
              activeStepIndex={activeStepIndex}
              showNoteNames={showNoteNames}
              detectedMidis={combinedDetectedMidis}
              loopRange={loopRange}
              handFilter={handFilter}
            />
          </div>
        )}

        {/* Non-overlapping Docked Dual-Hand & Live Coaching Strip */}
        {!showIntro && !summary && (
          showHandGuide ? (
            <HandPositionGuide
              guidance={handGuidance}
              variant="stage"
              promptLabel={targetHintLabel}
            />
          ) : (
            <div className="stage-prompt-strip">
              <Sparkles size={14} color="#d99b38" />
              <span>{targetHintLabel}</span>
            </div>
          )
        )}

        {(viewMode === 'hybrid' || viewMode === 'falling') && (
          <div className="falling-container">
            <FallingNotesCanvas
              lesson={lesson}
              currentBeat={currentBeat}
              stepStatuses={stepStatuses}
              activeStepIndex={activeStepIndex}
              minMidi={minMidi}
              maxMidi={maxMidi}
              detectedMidis={combinedDetectedMidis}
              showNoteNames={showNoteNames}
              handFilter={handFilter}
              audienceMode={audienceMode}
            />
          </div>
        )}
      </div>

      {/* Interactive Click-to-Seek Progress Scrubber */}
      <div
        className="stage-progress-track clickable"
        role="slider"
        aria-label="Lompat ke posisi lagu"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        title="Klik garis ini untuk melompat langsung ke bagian / birama tertentu"
        onClick={handleSeekClick}
      >
        <div className="stage-progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>

      {/* Sculpted Acoustic Piano Keyboard with Live Hand-Zone Brackets & Kids Rainbow Solfege */}
      <PianoKeyboard
        minMidi={minMidi}
        maxMidi={maxMidi}
        targetNotes={currentTargetNotes}
        pressedMidis={combinedDetectedMidis}
        wrongMidis={wrongMidis}
        handGuidance={handGuidance}
        showLabels={showNoteNames}
        showFingerGuides={showHandGuide}
        audienceMode={audienceMode}
        onKeyDown={handleVirtualKeyDown}
        onKeyUp={handleVirtualKeyUp}
      />

      {/* Pre-Lesson Briefing Modal */}
      {showIntro && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {isKids && <MiloCatMascot mood="happy" size={48} />}
                <div>
                  <div className="hero-kicker">
                    {lesson.isFreePlaySong
                      ? `Mode Bebas · ${lesson.category}`
                      : lesson.isBossExam
                        ? isKids
                          ? `🏆 Ujian Kelulusan Pulau ${lesson.levelNumber}`
                          : `🏆 Ujian Kelulusan Level ${lesson.levelNumber}`
                        : isKids
                          ? `Pulau ${lesson.levelNumber} · Tahap ${lesson.levelNumber}.${lesson.orderInLevel}`
                          : `Level ${lesson.levelNumber} · ${lesson.category}`}
                  </div>
                  <h2 className="modal-title" style={{ marginTop: 4 }}>
                    {displayLessonTitle}
                  </h2>
                </div>
              </div>
              <span className="level-completion-pill">
                {effectiveBpm} BPM ({tempoPercent}%)
              </span>
            </div>

            <HandPositionGuide
              guidance={handGuidance}
              variant="briefing"
              handPositionHint={lesson.handPositionHint}
            />

            <p
              style={{
                margin: '0 0 10px',
                color: 'var(--ink-secondary)',
                lineHeight: 1.55,
                fontSize: '0.88rem',
              }}
            >
              {lesson.introSummary}
            </p>

            <ul className="tips-list">
              {lesson.introTips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                marginBottom: 18,
                fontSize: '0.84rem',
              }}
            >
              <div>
                <strong>Sumber Deteksi:</strong>{' '}
                {inputMode === 'mic'
                  ? 'Mikrofon Live (Piano Asli)'
                  : inputMode === 'midi'
                    ? 'Digital Piano MIDI'
                    : 'Piano Layar / Keyboard'}
                {' · '}
                <span className="mono">
                  {practiceMode === 'rhythm' ? 'Mode Irama' : 'Mode Tunggu'}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenCalibration}
              >
                <Sliders size={14} />
                Kalibrasi Mic
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => startPractice(true)}
              >
                <Headphones size={16} />
                {isKids ? 'Dengar Contoh Lagu' : 'Tonton & Dengar Demo'}
              </button>
              <button
                type="button"
                id="stage-start-lesson-btn"
                className="btn btn-primary"
                onClick={() => startPractice(false)}
              >
                <Play size={16} />
                {isKids ? 'Ayo Mainkan Sekarang!' : 'Mulai Bermain Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Performance Summary Modal */}
      {summary &&
        (() => {
          const projectedAttempts = Math.max(
            previousProgress?.attempts ?? 0,
            (previousProgress?.attempts ?? 0) + 1
          );
          const projectedBestAcc = Math.max(previousProgress?.bestAccuracy ?? 0, summary.accuracy);
          const projectedBestTempo = Math.max(
            previousProgress?.bestTempoPercent ?? 0,
            summary.accuracy >= 60 ? summary.tempoPercent : 0
          );
          const isNowMastered =
            !lesson.isFreePlaySong &&
            projectedAttempts >= 2 &&
            projectedBestAcc >= 86 &&
            projectedBestTempo >= 90;

          let coachVerdictTitle = '';
          let coachVerdictBody = '';
          if (lesson.isFreePlaySong) {
            coachVerdictTitle = isKids
              ? 'Lagu Bebas Berhasil Dimainkan!'
              : 'Evaluasi Repertoar Mode Bebas';
            coachVerdictBody =
              summary.accuracy >= 88
                ? 'Permainan sangat bersih dan ekspresif! Coba naikkan tempo atau mainkan dengan 2 tangan penuh.'
                : 'Ulangi bagian reff dengan tempo 75–85% agar perpindahan jari semakin mulus.';
          } else if (isNowMastered) {
            coachVerdictTitle = isKids
              ? 'HORE! Mahkota Mahir 👑 Terkunci!'
              : 'Mahkota Mahir 👑 Terkunci (Memori Otot Lulus)';
            coachVerdictBody = isKids
              ? `Hebat sekali! Kamu sudah berlatih ${projectedAttempts}x dengan akurasi terbaik ${projectedBestAcc}% di tempo ${projectedBestTempo}%. Kamu siap lanjut ke misi berikutnya!`
              : `Penguasaan terverifikasi (${projectedAttempts}x latihan · Akurasi terbaik ${projectedBestAcc}% · Tempo ${projectedBestTempo}%). Memori jari Anda sudah stabil!`;
          } else if (summary.accuracy < 60) {
            coachVerdictTitle = isKids
              ? 'Kata Milo: Kita Pelan-Pelan Dulu Yuk!'
              : 'Saran Guru: Turunkan Tempo & Latih Ulang';
            coachVerdictBody = isKids
              ? 'Belum mencapai 60%, tapi tidak apa-apa! Ayo ulangi dengan Mode Tunggu atau latih birama sulit di bawah pelan-pelan.'
              : 'Akurasi masih di bawah 60%. Gunakan Mode Tunggu di tempo 70–75% untuk memastikan posisi jari benar sebelum menaikkan kecepatan.';
          } else if (projectedAttempts < 2) {
            coachVerdictTitle = isKids
              ? 'Lulus Tahap 1! Ulangi 1x Lagi untuk Mahkota 👑'
              : 'Tahap 1 Lulus — Ulangi 1x Lagi untuk Mahkota Mahir 👑';
            coachVerdictBody = isKids
              ? 'Jari-jarimu mulai hafal! Mainkan 1 kali lagi di Tempo 90–100% supaya Mahkota Mahir 👑 menjadi milikmu!'
              : 'Satu kali lulus baru mengenalkan pola nada. Ulangi minimal 1x lagi (Akurasi ≥ 86% & Tempo ≥ 90%) untuk mengunci memori otot & meraih Mahkota Mahir 👑.';
          } else if (projectedBestTempo < 90) {
            coachVerdictTitle = isKids
              ? 'Tinggal Naikkan Kecepatan ke 90–100%!'
              : 'Hampir Mahir — Tingkatkan Tempo ke ≥ 90%';
            coachVerdictBody = `Anda sudah berlatih ${projectedAttempts}x (akurasi terbaik ${projectedBestAcc}%), namun tempo terbaik baru ${projectedBestTempo}%. Mainkan di Tempo 90–100% untuk meraih Mahkota Mahir 👑 & Bintang ke-3!`;
          } else {
            coachVerdictTitle = isKids
              ? 'Sedikit Lagi Menuju Mahkota Mahir 👑!'
              : 'Pertajam Akurasi ke ≥ 86% untuk Mahkota Mahir 👑';
            coachVerdictBody = `Anda sudah ${projectedAttempts}x berlatih di tempo ${projectedBestTempo}%, dengan akurasi terbaik ${projectedBestAcc}%. Capai akurasi ≥ 86% agar Mahkota Mahir 👑 terkunci!`;
          }

          return (
            <div className="modal-backdrop">
              <div className="modal-card" style={{ position: 'relative', overflow: 'hidden' }}>
                {(summary.stars === 3 || isNowMastered) && <CelebrationConfetti />}

                <div style={{ textAlign: 'center', marginBottom: 14 }}>
                  {isKids && (
                    <div style={{ marginBottom: 6 }}>
                      <MiloCatMascot mood={summary.stars >= 2 ? 'cheer' : 'coach'} size={54} />
                    </div>
                  )}
                  <div
                    style={{
                      display: 'inline-flex',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    {[1, 2, 3].map((idx) => (
                      <Star
                        key={idx}
                        size={34}
                        fill={idx <= summary.stars ? '#d99b38' : 'transparent'}
                        color={idx <= summary.stars ? '#b87b22' : '#c9bfb3'}
                        strokeWidth={1.8}
                      />
                    ))}
                  </div>
                  <h2 className="modal-title">
                    {summary.stars === 3
                      ? isKids
                        ? 'Luar Biasa! Bintang Penuh!'
                        : 'Permainan Luar Biasa!'
                      : summary.stars === 2
                        ? isKids
                          ? 'Hebat Sekali — Ayo Kejar 3 Bintang!'
                          : 'Sangat Bagus — Terus Asah!'
                        : summary.stars === 1
                          ? 'Lulus! Siap Sempurnakan Lagi'
                          : 'Tetap Semangat — Coba Tempo Lebih Pelan'}
                  </h2>
                  <p
                    style={{
                      margin: '5px 0 0',
                      color: 'var(--ink-secondary)',
                      fontSize: '0.88rem',
                    }}
                  >
                    {displayLessonTitle} · Tempo {summary.tempoPercent}% · +{summary.xpEarned} XP
                    {summary.isNewBest ? ' · Rekor Baru!' : ''}
                  </p>
                </div>

                <div className="summary-stats-grid" style={{ margin: '14px 0' }}>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{summary.accuracy}%</div>
                    <div className="summary-stat-lbl">Akurasi</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{summary.score}</div>
                    <div className="summary-stat-lbl">Skor</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{summary.maxCombo}x</div>
                    <div className="summary-stat-lbl">Kombo Maks</div>
                  </div>
                </div>

                {/* Virtual Piano Coach Mastery & Weak-Bar Evaluation Box */}
                <div className={`coach-summary-box ${isNowMastered ? 'mastered' : ''}`}>
                  <div className="coach-summary-header">
                    <span className="coach-summary-title">
                      <Crown size={15} />
                      <span>{coachVerdictTitle}</span>
                    </span>
                    {!lesson.isFreePlaySong && (
                      <span className="mono coach-attempt-pill">
                        Latihan ke-{projectedAttempts}
                      </span>
                    )}
                  </div>
                  <p className="coach-summary-body">{coachVerdictBody}</p>

                  <div className="coach-summary-actions">
                    {summary.weakBars && (
                      <button
                        type="button"
                        id="summary-drill-weak-bars-btn"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          handleDrillWeakBars(summary.weakBars![0], summary.weakBars![1])
                        }
                      >
                        <Repeat size={13} />
                        <span>
                          Latih Birama Sulit (B{summary.weakBars[0]}–B{summary.weakBars[1]} · Loop
                          75%)
                        </span>
                      </button>
                    )}

                    {practiceMode === 'wait' && summary.accuracy >= 78 && (
                      <button
                        type="button"
                        className="btn btn-accent btn-sm"
                        onClick={() => {
                          setPracticeMode('rhythm');
                          setTempoPercent((prev) => Math.max(90, prev));
                          setLoopRange(null);
                          startPractice(false, null);
                        }}
                      >
                        <Play size={13} />
                        <span>Uji di Mode Irama (≥90%)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Cloud / Guest Save status */}
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 12,
                    background:
                      savedToCloud || savedLocally
                        ? 'var(--hand-right-soft)'
                        : 'var(--accent-brass-soft)',
                    marginBottom: 16,
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: '0.82rem',
                  }}
                >
                  {savingCloud ? (
                    <span>Menyimpan progres Anda...</span>
                  ) : savedToCloud ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontWeight: 600,
                        color: 'var(--hand-right)',
                      }}
                    >
                      <CheckCircle2 size={15} />
                      Progres & kemahiran tersimpan otomatis di akun cloud Anda.
                    </span>
                  ) : savedLocally ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontWeight: 600,
                        color: 'var(--hand-right)',
                      }}
                    >
                      <CheckCircle2 size={15} />
                      Progres tersimpan di perangkat ini (Mode Tamu / Guest).
                    </span>
                  ) : (
                    <>
                      <span>
                        Simpan progres dengan <strong>Nama + PIN</strong>,{' '}
                        <strong>Mode Tamu</strong>, atau <strong>Google</strong>.
                      </span>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          onClick={async () => {
                            const res = await onCompleteSession(summary, { forceGuestSave: true });
                            setSavedLocally(res.savedLocally);
                          }}
                        >
                          Simpan sbg Tamu
                        </button>
                        <button
                          type="button"
                          className="btn btn-accent btn-sm"
                          onClick={async () => {
                            await onSignInPrompt();
                          }}
                        >
                          {firebaseReady ? 'Akun PIN / Google' : 'Masuk Akun'}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    justifyContent: 'space-between',
                  }}
                >
                  <button type="button" className="btn btn-ghost" onClick={onExit}>
                    {lesson.isFreePlaySong
                      ? 'Kembali ke Mode Bebas'
                      : isKids
                        ? 'Kembali ke Peta Pulau'
                        : 'Kembali ke Kurikulum'}
                  </button>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {summary.accuracy >= 85 && tempoPercent < 100 && (
                      <button
                        type="button"
                        className="btn btn-emerald"
                        onClick={() => {
                          setTempoPercent((prev) => Math.min(100, prev + 10));
                          setLoopRange(null);
                          startPractice(false, null);
                        }}
                      >
                        <Gauge size={15} />
                        Naik Tempo {Math.min(100, tempoPercent + 10)}%
                      </button>
                    )}
                    <button
                      type="button"
                      className={
                        !isNowMastered && !lesson.isFreePlaySong
                          ? 'btn btn-primary'
                          : 'btn btn-secondary'
                      }
                      onClick={() => {
                        setLoopRange(null);
                        startPractice(false, null);
                      }}
                    >
                      <RotateCcw size={15} />
                      {!isNowMastered && !lesson.isFreePlaySong
                        ? 'Ulangi & Lancarkan'
                        : 'Mainkan Lagi'}
                    </button>
                    {hasNextLesson && (
                      <button
                        type="button"
                        className={
                          isNowMastered || lesson.isFreePlaySong
                            ? 'btn btn-primary'
                            : 'btn btn-secondary'
                        }
                        onClick={onNextLesson}
                      >
                        {lesson.isFreePlaySong ? 'Lagu Berikutnya' : 'Tahap Berikutnya'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
