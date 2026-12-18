import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Mic, Music2, Play, RotateCcw, Trophy, Usb, X, Zap } from 'lucide-react';
import { AudienceMode, Hand, InputMode } from '../types/music';
import { midiEngine } from '../audio/midiEngine';
import { livePitchEngine } from '../audio/pitchEngine';
import { pianoSynth } from '../audio/pianoSynth';
import { QWERTY_TO_MIDI, midiToDiatonicStep, midiToNoteName } from '../audio/noteUtils';
import { PianoKeyboard } from './PianoKeyboard';
import { MiloCatMascot } from './KidsMascot';

interface NoteCatcherGameProps {
  open: boolean;
  audienceMode: AudienceMode;
  unlockedLevel: number;
  preferredInputMode: InputMode;
  micSensitivity: number;
  onClose: () => void;
}

type DrillTier = 'c5finger' | 'octave' | 'grandstaff';

interface TargetNoteChallenge {
  midi: number;
  hand: Hand;
  finger: 1 | 2 | 3 | 4 | 5;
  solfege: string;
}

const SOLFEGE_BY_PC: Record<number, string> = {
  0: 'Do',
  2: 'Re',
  4: 'Mi',
  5: 'Fa',
  7: 'Sol',
  9: 'La',
  11: 'Si',
};

const POOL_C_FIVE: TargetNoteChallenge[] = [
  { midi: 60, hand: 'right', finger: 1, solfege: 'Do' },
  { midi: 62, hand: 'right', finger: 2, solfege: 'Re' },
  { midi: 64, hand: 'right', finger: 3, solfege: 'Mi' },
  { midi: 65, hand: 'right', finger: 4, solfege: 'Fa' },
  { midi: 67, hand: 'right', finger: 5, solfege: 'Sol' },
];

const POOL_OCTAVE: TargetNoteChallenge[] = [
  ...POOL_C_FIVE,
  { midi: 69, hand: 'right', finger: 3, solfege: 'La' },
  { midi: 71, hand: 'right', finger: 4, solfege: 'Si' },
  { midi: 72, hand: 'right', finger: 5, solfege: 'Do Tinggi' },
];

const POOL_GRAND_STAFF: TargetNoteChallenge[] = [
  { midi: 48, hand: 'left', finger: 5, solfege: 'Do Bass' },
  { midi: 50, hand: 'left', finger: 4, solfege: 'Re Bass' },
  { midi: 52, hand: 'left', finger: 3, solfege: 'Mi Bass' },
  { midi: 53, hand: 'left', finger: 2, solfege: 'Fa Bass' },
  { midi: 55, hand: 'left', finger: 1, solfege: 'Sol Bass' },
  ...POOL_OCTAVE,
];

const HIGH_SCORE_KEY = 'virtuoso_note_catcher_best_v1';

function readHighScore(): number {
  try {
    return Math.max(0, parseInt(window.localStorage.getItem(HIGH_SCORE_KEY) || '0', 10) || 0);
  } catch {
    return 0;
  }
}

function writeHighScore(val: number): void {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(val));
  } catch {
    // Ignore storage quota errors
  }
}

export const NoteCatcherGame: React.FC<NoteCatcherGameProps> = ({
  open,
  audienceMode,
  unlockedLevel,
  preferredInputMode,
  micSensitivity,
  onClose,
}) => {
  const isKids = audienceMode === 'kids';

  const [tier, setTier] = useState<DrillTier>(() =>
    unlockedLevel >= 3 ? 'grandstaff' : unlockedLevel >= 2 ? 'octave' : 'c5finger'
  );
  const [inputMode, setInputMode] = useState<InputMode>(preferredInputMode);
  const [showHintLabel, setShowHintLabel] = useState<boolean>(true);

  const [running, setRunning] = useState<boolean>(false);
  const [finished, setFinished] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(45);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [hits, setHits] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => readHighScore());
  const [flashTone, setFlashTone] = useState<'hit' | 'wrong' | null>(null);

  const [pressedMidis, setPressedMidis] = useState<number[]>([]);
  const [midiConnectedCount, setMidiConnectedCount] = useState<number>(0);

  const pool = useMemo(() => {
    if (tier === 'grandstaff') return POOL_GRAND_STAFF;
    if (tier === 'octave') return POOL_OCTAVE;
    return POOL_C_FIVE;
  }, [tier]);

  const [target, setTarget] = useState<TargetNoteChallenge>(() => POOL_C_FIVE[0]);
  const targetRef = useRef<TargetNoteChallenge>(target);
  targetRef.current = target;

  const runningRef = useRef<boolean>(running);
  runningRef.current = running;
  const lastHitTimeRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);

  const pickNextTarget = useCallback(
    (excludeMidi?: number) => {
      const candidates = pool.filter((c) => c.midi !== excludeMidi);
      const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
      setTarget(chosen);
      targetRef.current = chosen;
    },
    [pool]
  );

  const handleDetectedMidi = useCallback(
    (midi: number) => {
      if (!runningRef.current) return;
      const now = performance.now();
      if (now - lastHitTimeRef.current < 160) return;

      if (midi === targetRef.current.midi) {
        lastHitTimeRef.current = now;
        const nextCombo = comboRef.current + 1;
        comboRef.current = nextCombo;
        const gained = 100 + Math.min(150, nextCombo * 15);
        const nextScore = scoreRef.current + gained;
        scoreRef.current = nextScore;

        setCombo(nextCombo);
        setScore(nextScore);
        setHits((h) => h + 1);
        setFlashTone('hit');
        if (nextScore > highScore) {
          setHighScore(nextScore);
          writeHighScore(nextScore);
        }
        window.setTimeout(() => setFlashTone(null), 260);
        pickNextTarget(midi);
      } else {
        comboRef.current = 0;
        setCombo(0);
        setFlashTone('wrong');
        window.setTimeout(() => setFlashTone(null), 260);
      }
    },
    [highScore, pickNextTarget]
  );

  // Connect MIDI + Mic + QWERTY while modal is open
  useEffect(() => {
    if (!open) return;

    livePitchEngine.setSensitivity(micSensitivity);

    let unsubMidi = () => {};
    let unsubMidiState = () => {};
    if (midiEngine.isSupported()) {
      void midiEngine
        .connect()
        .then((devs) => setMidiConnectedCount(devs.length))
        .catch(() => {});
      unsubMidiState = midiEngine.subscribeDevices((devs) => setMidiConnectedCount(devs.length));
      unsubMidi = midiEngine.subscribeNotes((midi, velocity, isNoteOn) => {
        setPressedMidis(midiEngine.getActiveMidis());
        if (isNoteOn) {
          pianoSynth.unlock();
          pianoSynth.playNote(midi, { velocity: Math.max(0.35, velocity) });
          handleDetectedMidi(midi);
        } else {
          pianoSynth.releaseNote(midi);
        }
      });
    }

    let unsubMic = () => {};
    if (inputMode === 'mic') {
      void livePitchEngine.start().catch(() => {});
      unsubMic = livePitchEngine.subscribe((frame) => {
        setPressedMidis(frame.activeMidis);
        if (frame.primary && frame.primary.confidence >= 0.78) {
          handleDetectedMidi(frame.primary.midi);
        }
      });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const mapped = QWERTY_TO_MIDI[e.key.toLowerCase()];
      if (mapped !== undefined) {
        pianoSynth.unlock();
        pianoSynth.playNote(mapped, { velocity: 0.8 });
        setPressedMidis([mapped]);
        handleDetectedMidi(mapped);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = QWERTY_TO_MIDI[e.key.toLowerCase()];
      if (mapped !== undefined) {
        pianoSynth.releaseNote(mapped);
        setPressedMidis([]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      unsubMidi();
      unsubMidiState();
      unsubMic();
      livePitchEngine.stop();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleDetectedMidi, inputMode, micSensitivity, open]);

  // Countdown timer
  useEffect(() => {
    if (!open || !running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          setFinished(true);
          pianoSynth.playSuccessChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, running]);

  if (!open) return null;

  const startGame = () => {
    pianoSynth.unlock();
    pianoSynth.setMuted(inputMode === 'mic');
    scoreRef.current = 0;
    comboRef.current = 0;
    setScore(0);
    setCombo(0);
    setHits(0);
    setSecondsLeft(45);
    setFinished(false);
    setRunning(true);
    pickNextTarget();
  };

  // Compute target note Y on mini Grand/Single Staff SVG
  const { stepFromC4 } = midiToDiatonicStep(target.midi);
  const isBass = target.hand === 'left';
  // Treble lines: E4(2)=110, G4(4)=96, B4(6)=82, D5(8)=68, F5(10)=54 (7px per step)
  // Bass lines: G2(-10)=110, B2(-8)=96, D3(-6)=82, F3(-4)=68, A3(-2)=54
  const noteY = isBass ? 54 - (stepFromC4 - -2) * 7 : 110 - (stepFromC4 - 2) * 7;
  const noteName = midiToNoteName(target.midi);
  const solfege = SOLFEGE_BY_PC[((target.midi % 12) + 12) % 12] || target.solfege;

  const minMidi = tier === 'grandstaff' ? 48 : 60;
  const maxMidi = 74;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="mini-game-title">
      <div className="modal-card" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {isKids && <MiloCatMascot mood={combo >= 5 ? 'cheer' : 'happy'} size={48} />}
            <div>
              <div className="hero-kicker">
                {isKids ? 'Mini-Game Arcade Musik!' : 'Latihan Refleks Sight-Reading · 45 Detik'}
              </div>
              <h2 id="mini-game-title" className="modal-title" style={{ marginTop: 3 }}>
                {isKids ? 'Tangkap Nada Kilat bersama Milo!' : 'Tantangan Baca Cepat Not Balok'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => {
              setRunning(false);
              onClose();
            }}
            aria-label="Tutup permainan"
          >
            <X size={18} />
          </button>
        </div>

        {/* Game Controls Strip */}
        <div className="minigame-controls-row">
          <div className="filter-bar" style={{ margin: 0 }}>
            <button
              type="button"
              className={`filter-chip ${tier === 'c5finger' ? 'active' : ''}`}
              onClick={() => {
                setTier('c5finger');
                setTarget(POOL_C_FIVE[0]);
              }}
            >
              5 Jari (C4–G4)
            </button>
            <button
              type="button"
              className={`filter-chip ${tier === 'octave' ? 'active' : ''}`}
              onClick={() => {
                setTier('octave');
                setTarget(POOL_OCTAVE[0]);
              }}
            >
              1 Oktaf (C4–C5)
            </button>
            <button
              type="button"
              className={`filter-chip ${tier === 'grandstaff' ? 'active' : ''}`}
              onClick={() => {
                setTier('grandstaff');
                setTarget(POOL_GRAND_STAFF[0]);
              }}
            >
              2 Kunci (Treble + Bass)
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`filter-chip ${inputMode === 'midi' ? 'active' : ''}`}
              onClick={() => setInputMode('midi')}
              title="Gunakan Piano Roland MIDI"
            >
              <Usb size={13} />
              <span>MIDI{midiConnectedCount > 0 ? ` (${midiConnectedCount})` : ''}</span>
            </button>
            <button
              type="button"
              className={`filter-chip ${inputMode === 'mic' ? 'active' : ''}`}
              onClick={() => setInputMode('mic')}
              title="Gunakan Mikrofon Live"
            >
              <Mic size={13} />
              <span>Mic</span>
            </button>
            <button
              type="button"
              className={`filter-chip ${inputMode === 'touch' ? 'active' : ''}`}
              onClick={() => setInputMode('touch')}
            >
              <Music2 size={13} />
              <span>Layar</span>
            </button>
            <button
              type="button"
              className={`filter-chip ${showHintLabel ? 'active' : ''}`}
              onClick={() => setShowHintLabel((v) => !v)}
            >
              {showHintLabel ? 'Petunjuk: ON' : 'Petunjuk: OFF'}
            </button>
          </div>
        </div>

        {/* Live Scoreboard */}
        <div className="minigame-scoreboard">
          <div className="minigame-stat">
            <span className="minigame-stat-lbl">Sisa Waktu</span>
            <strong className="mono">{secondsLeft}d</strong>
          </div>
          <div className="minigame-stat">
            <span className="minigame-stat-lbl">Skor</span>
            <strong className="mono">{score}</strong>
          </div>
          <div className="minigame-stat">
            <span className="minigame-stat-lbl">Kombo</span>
            <strong className="mono" style={{ color: 'var(--accent-brass)' }}>
              <Flame size={14} style={{ verticalAlign: '-2px' }} /> {combo}x
            </strong>
          </div>
          <div className="minigame-stat">
            <span className="minigame-stat-lbl">Rekor Terbaik</span>
            <strong className="mono" style={{ color: 'var(--hand-right)' }}>
              <Trophy size={14} style={{ verticalAlign: '-2px' }} /> {highScore}
            </strong>
          </div>
        </div>

        {/* Interactive Flash Staff Card */}
        <div className={`minigame-stage-card ${flashTone ? `flash-${flashTone}` : ''}`}>
          {!running && !finished ? (
            <div style={{ textAlign: 'center', padding: '14px 10px' }}>
              <p style={{ margin: '0 0 14px', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                {isKids
                  ? 'Tekan tuts piano yang sesuai dengan gambar not secepat mungkin! Bisa pakai Piano Roland MIDI, Mikrofon, atau sentuh tuts di bawah!'
                  : 'Uji kecepatan mata membaca not balok langsung ke jari Anda dalam 45 detik. Matikan "Petunjuk" untuk tantangan sight-reading murni!'}
              </p>
              <button
                type="button"
                id="start-note-catcher-btn"
                className="btn btn-primary"
                onClick={startGame}
              >
                <Play size={16} />
                <span>{isKids ? 'Mulai Tangkap Nada! (45 Detik)' : 'Mulai Tantangan 45 Detik'}</span>
              </button>
            </div>
          ) : finished ? (
            <div style={{ textAlign: 'center', padding: '14px 10px' }}>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: 6 }}>
                {isKids
                  ? `hore! Kamu berhasil menangkap ${hits} Nada!`
                  : `Selesai! ${hits} Nada Tepat dalam 45 Detik`}
              </div>
              <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                Skor Akhir: <strong className="mono">{score}</strong> · Rekor Terbaik:{' '}
                <strong className="mono">{highScore}</strong>
              </p>
              <button type="button" className="btn btn-primary" onClick={startGame}>
                <RotateCcw size={15} />
                <span>Main Lagi & Pecahkan Rekor!</span>
              </button>
            </div>
          ) : (
            <div className="minigame-active-note-row">
              <svg width="260" height="150" viewBox="0 0 260 150" aria-label={`Target nada ${noteName}`}>
                <rect x="0" y="0" width="260" height="150" rx="14" fill="#fbf8f1" />
                {[0, 1, 2, 3, 4].map((i) => {
                  const ly = 54 + i * 14;
                  return (
                    <line
                      key={i}
                      x1="24"
                      y1={ly}
                      x2="236"
                      y2={ly}
                      stroke="#5a5046"
                      strokeWidth="1.3"
                    />
                  );
                })}

                {/* Clef symbol */}
                <text
                  x="34"
                  y={isBass ? 96 : 104}
                  fontSize={isBass ? '42' : '56'}
                  fontFamily="serif"
                  fill="#1f1b18"
                >
                  {isBass ? '𝄢' : '𝄞'}
                </text>

                {/* Middle C ledger line when needed */}
                {!isBass && stepFromC4 === 0 && (
                  <line x1="126" y1={124} x2="170" y2={124} stroke="#1f1b18" strokeWidth="1.8" />
                )}

                {/* Notehead & stem */}
                <g transform={`translate(148, ${noteY})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx="10"
                    ry="7.5"
                    transform="rotate(-16)"
                    fill={isBass ? '#275b8c' : '#1d7a5a'}
                  />
                  <line
                    x1="9"
                    y1="0"
                    x2="9"
                    y2="-38"
                    stroke={isBass ? '#275b8c' : '#1d7a5a'}
                    strokeWidth="2.2"
                  />
                </g>
              </svg>

              <div className="minigame-prompt-side">
                <span className={`pill-role-tag ${isBass ? 'admin' : 'pin'}`}>
                  {isBass ? 'Tangan Kiri (Bass)' : 'Tangan Kanan (Treble)'}
                </span>
                {showHintLabel ? (
                  <>
                    <div className="minigame-big-note">
                      {noteName} <span className="minigame-solfege">({solfege})</span>
                    </div>
                    <div style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
                      Gunakan <strong>Jari {target.finger}</strong>
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: 8 }}>
                    Baca posisi garis/spasi & tekan tutsnya!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Interactive Mini Keyboard for touch/visual confirmation */}
        <div style={{ borderRadius: 14, overflow: 'hidden', marginTop: 12 }}>
          <PianoKeyboard
            minMidi={minMidi}
            maxMidi={maxMidi}
            targetNotes={
              running && showHintLabel
                ? [{ midi: target.midi, hand: target.hand, finger: target.finger }]
                : []
            }
            pressedMidis={pressedMidis}
            showLabels={showHintLabel}
            audienceMode={audienceMode}
            onKeyDown={(midi) => {
              pianoSynth.unlock();
              pianoSynth.playNote(midi, { velocity: 0.8 });
              setPressedMidis([midi]);
              if (!running && !finished) {
                startGame();
              } else {
                handleDetectedMidi(midi);
              }
            }}
            onKeyUp={(midi) => {
              pianoSynth.releaseNote(midi);
              setPressedMidis([]);
            }}
          />
        </div>
      </div>
    </div>
  );
};

export const MiniGameLaunchBanner: React.FC<{
  audienceMode: AudienceMode;
  onOpenGame: () => void;
}> = ({ audienceMode, onOpenGame }) => {
  const isKids = audienceMode === 'kids';
  return (
    <div className="minigame-banner-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="minigame-icon-circle">
          <Zap size={20} />
        </div>
        <div>
          <strong style={{ fontSize: '0.96rem', display: 'block' }}>
            {isKids
              ? 'Game Seru: Tangkap Nada Kilat 45 Detik!'
              : 'Latihan Refleks Sight-Reading (45 Detik)'}
          </strong>
          <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
            {isKids
              ? 'Adu cepat tekan tuts Do-Re-Mi pakai piano asli atau layar & pecahkan rekormu!'
              : 'Percepat refleks membaca not balok ke jari menggunakan piano MIDI, mikrofon, atau layar.'}
          </span>
        </div>
      </div>
      <button
        type="button"
        id="open-note-catcher-btn"
        className="btn btn-accent btn-sm"
        onClick={onOpenGame}
      >
        <Play size={14} />
        <span>{isKids ? 'Main Game!' : 'Mulai Drill'}</span>
      </button>
    </div>
  );
};
