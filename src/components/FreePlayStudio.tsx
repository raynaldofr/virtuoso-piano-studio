import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Star,
  Usb,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Lesson, LessonProgressRecord, NoteSpec, PitchFrame } from '../types/music';
import { FREE_PLAY_SONGS } from '../data/curriculum';
import { livePitchEngine } from '../audio/pitchEngine';
import { midiEngine } from '../audio/midiEngine';
import { pianoSynth } from '../audio/pianoSynth';
import { identifyChordName, midiToNoteName } from '../audio/noteUtils';
import { PianoKeyboard } from './PianoKeyboard';

interface FreePlayStudioProps {
  micSensitivity: number;
  progressMap: Record<string, LessonProgressRecord>;
  onOpenCalibration: () => void;
  onStartSong: (lesson: Lesson) => void;
}

interface JamPreset {
  id: string;
  name: string;
  vibe: string;
  bpm: number;
  beatsPerBar: number;
  scaleName: string;
  /** Safe melody keys highlighted softly on the piano for free improvisation */
  scaleMidis: number[];
  chords: Array<{ label: string; midis: number[] }>;
}

const JAM_PRESETS: JamPreset[] = [
  {
    id: 'jam-ghibli',
    name: 'Ghibli Nostalgia',
    vibe: 'Joe Hisaishi · Fmaj7 – Em7 – Dm7 – Cmaj7',
    bpm: 78,
    beatsPerBar: 4,
    scaleName: 'C Mayor / A Minor (Semua Tuts Putih)',
    scaleMidis: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 79, 81],
    chords: [
      { label: 'Fmaj7', midis: [53, 57, 60, 64] },
      { label: 'Em7', midis: [52, 55, 59, 62] },
      { label: 'Dm7', midis: [50, 53, 57, 60] },
      { label: 'Cmaj7', midis: [48, 52, 55, 59] },
    ],
  },
  {
    id: 'jam-two-birds',
    name: 'Two Birds Waltz (3/4)',
    vibe: 'Indie Ballad · C – G/B – Am – F',
    bpm: 104,
    beatsPerBar: 3,
    scaleName: 'C Mayor Pentatonis (C–D–E–G–A)',
    scaleMidis: [60, 62, 64, 67, 69, 72, 74, 76, 79, 81],
    chords: [
      { label: 'C', midis: [48, 55, 60, 64] },
      { label: 'G/B', midis: [47, 55, 59, 62] },
      { label: 'Am', midis: [45, 52, 57, 60] },
      { label: 'F', midis: [53, 57, 60, 65] },
    ],
  },
  {
    id: 'jam-taylor',
    name: 'Taylor Swift Pop',
    vibe: 'Love Story Feel · D – A – Bm – G',
    bpm: 112,
    beatsPerBar: 4,
    scaleName: 'D Mayor (D–E–F♯–G–A–B–C♯)',
    scaleMidis: [62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81],
    chords: [
      { label: 'D', midis: [50, 57, 62, 66] },
      { label: 'A', midis: [45, 52, 57, 61] },
      { label: 'Bm', midis: [47, 54, 59, 62] },
      { label: 'G', midis: [43, 50, 55, 59] },
    ],
  },
  {
    id: 'jam-anime',
    name: 'Anime Emotional',
    vibe: 'Your Name / OST · F – G – Em – Am',
    bpm: 92,
    beatsPerBar: 4,
    scaleName: 'C Mayor / A Minor (Semua Tuts Putih)',
    scaleMidis: [60, 62, 64, 67, 69, 71, 72, 74, 76, 79, 81],
    chords: [
      { label: 'F', midis: [53, 57, 60, 65] },
      { label: 'G', midis: [55, 59, 62, 67] },
      { label: 'Em', midis: [52, 55, 59, 64] },
      { label: 'Am', midis: [45, 52, 57, 60] },
    ],
  },
];

const REFERENCE_CHORDS: Array<{ label: string; midis: number[]; description: string }> = [
  { label: 'C Major', midis: [60, 64, 67], description: 'C4 – E4 – G4 (Jari Kanan 1–3–5)' },
  { label: 'G Major', midis: [55, 59, 62], description: 'G3 – B3 – D4 (Jari 1–3–5)' },
  { label: 'A Minor', midis: [57, 60, 64], description: 'A3 – C4 – E4 (Jari 1–3–5)' },
  { label: 'Fmaj7', midis: [53, 57, 60, 64], description: 'F3–A3–C4–E4 (Warna khas Studio Ghibli!)' },
  { label: 'Em7', midis: [52, 55, 59, 62], description: 'E3–G3–B3–D4 (Nostalgia Ghibli / Anime)' },
  { label: 'Dm7', midis: [50, 53, 57, 60], description: 'D3–F3–A3–C4 (Jazz & Ballad hangat)' },
  { label: 'D Major', midis: [62, 66, 69], description: 'D4–F♯4–A4 (Akor utama Love Story)' },
  { label: 'Bm', midis: [59, 62, 66], description: 'B3–D4–F♯4 (Pop Taylor Swift & Anime)' },
];

const STYLE_FILTERS = ['Semua', 'Ghibli', 'Pop', 'Ballad', 'Anime'] as const;

export const FreePlayStudio: React.FC<FreePlayStudioProps> = ({
  micSensitivity,
  progressMap,
  onOpenCalibration,
  onStartSong,
}) => {
  const [micEnabled, setMicEnabled] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [midiConnected, setMidiConnected] = useState(false);
  const [midiDeviceName, setMidiDeviceName] = useState('');
  const [sustainDown, setSustainDown] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [pitchFrame, setPitchFrame] = useState<PitchFrame | null>(null);
  const [touchMidis, setTouchMidis] = useState<number[]>([]);
  const [midiMidis, setMidiMidis] = useState<number[]>([]);
  const [selectedChord, setSelectedChord] = useState<(typeof REFERENCE_CHORDS)[number] | null>(null);
  const [noteHistory, setNoteHistory] = useState<string[]>([]);
  const [styleFilter, setStyleFilter] = useState<(typeof STYLE_FILTERS)[number]>('Semua');

  // Jam Backing Looper State
  const [activeJam, setActiveJam] = useState<JamPreset>(JAM_PRESETS[0]);
  const [jamPlaying, setJamPlaying] = useState(false);
  const [jamChordIndex, setJamChordIndex] = useState(0);
  const [jamBeatInBar, setJamBeatInBar] = useState(0);
  const jamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    livePitchEngine.setSensitivity(micSensitivity);
  }, [micSensitivity]);

  useEffect(() => {
    pianoSynth.setMuted(!speakerOn);
  }, [speakerOn]);

  useEffect(() => {
    const unsubPitch = livePitchEngine.subscribe((frame) => {
      setPitchFrame(frame);
      if (frame.primary && frame.primary.isOnset) {
        const label = frame.chordName || frame.primary.name;
        setNoteHistory((prev) => {
          if (prev[0] === label) return prev;
          return [label, ...prev].slice(0, 14);
        });
      }
    });

    // Auto-connect Web MIDI silently if supported (e.g. MIDI Web Browser on iPad or Chrome Desktop/Android)
    let unsubMidiNotes = () => {};
    let unsubMidiDevices = () => {};
    let unsubMidiPedal = () => {};
    if (midiEngine.isSupported()) {
      midiEngine
        .connect()
        .then((devs) => {
          setMidiConnected(devs.length > 0);
          setMidiDeviceName(devs[0]?.name || '');
          unsubMidiDevices = midiEngine.subscribeDevices((d) => {
            setMidiConnected(d.length > 0);
            setMidiDeviceName(d[0]?.name || '');
          });
          unsubMidiPedal = midiEngine.subscribePedal((down) => {
            setSustainDown(down);
            pianoSynth.setSustainPedal(down);
          });
          unsubMidiNotes = midiEngine.subscribeNotes((midi, vel, isOn) => {
            setMidiMidis(midiEngine.getActiveMidis());
            if (isOn) {
              pianoSynth.playNote(midi, { velocity: Math.max(0.35, vel) });
              const label = midiToNoteName(midi);
              setNoteHistory((prev) => [label, ...prev].slice(0, 14));
            } else {
              pianoSynth.releaseNote(midi);
            }
          });
        })
        .catch(() => {});
    }

    return () => {
      unsubPitch();
      unsubMidiNotes();
      unsubMidiDevices();
      unsubMidiPedal();
      livePitchEngine.stop();
      pianoSynth.stopAll();
    };
  }, []);

  // Backing Track Jam Looper Engine
  useEffect(() => {
    if (!jamPlaying) {
      if (jamTimerRef.current !== null) {
        window.clearInterval(jamTimerRef.current);
        jamTimerRef.current = null;
      }
      return;
    }

    pianoSynth.unlock();
    pianoSynth.setMuted(false);
    setSpeakerOn(true);

    let beatCursor = 0;
    const msPerBeat = (60 / activeJam.bpm) * 1000;

    const triggerBeat = () => {
      const barIdx = Math.floor(beatCursor / activeJam.beatsPerBar) % activeJam.chords.length;
      const beatInBar = beatCursor % activeJam.beatsPerBar;
      const chord = activeJam.chords[barIdx];

      setJamChordIndex(barIdx);
      setJamBeatInBar(beatInBar);

      if (beatInBar === 0) {
        // Warm arpeggiated chord roll on beat 1
        chord.midis.forEach((m, idx) => {
          setTimeout(() => {
            pianoSynth.playNote(m, {
              velocity: idx === 0 ? 0.56 : 0.42,
              durationSec: (activeJam.beatsPerBar * msPerBeat) / 1000,
              isBacking: true,
            });
          }, idx * 24);
        });
      } else {
        // Soft rhythmic pulse on beats 2..n
        const upper = chord.midis.slice(1);
        upper.forEach((m) => {
          pianoSynth.playNote(m, {
            velocity: 0.28,
            durationSec: msPerBeat / 1000,
            isBacking: true,
          });
        });
      }

      beatCursor += 1;
    };

    triggerBeat();
    jamTimerRef.current = window.setInterval(triggerBeat, msPerBeat);

    return () => {
      if (jamTimerRef.current !== null) {
        window.clearInterval(jamTimerRef.current);
        jamTimerRef.current = null;
      }
    };
  }, [activeJam, jamPlaying]);

  const toggleMic = async () => {
    setMicError(null);
    if (micEnabled) {
      livePitchEngine.stop();
      setMicEnabled(false);
      setPitchFrame(null);
    } else {
      try {
        await livePitchEngine.start();
        setMicEnabled(true);
        setSpeakerOn(false);
      } catch (err) {
        setMicError(
          err instanceof Error ? err.message : 'Gagal mengakses mikrofon browser Anda.'
        );
      }
    }
  };

  const combinedMidis = useMemo(() => {
    const set = new Set<number>([...touchMidis, ...midiMidis]);
    if (micEnabled && pitchFrame) {
      pitchFrame.activeMidis.forEach((m) => set.add(m));
    }
    return [...set].sort((a, b) => a - b);
  }, [micEnabled, midiMidis, pitchFrame, touchMidis]);

  const detectedChord = useMemo(() => {
    if (combinedMidis.length >= 2) {
      return identifyChordName(combinedMidis) || pitchFrame?.chordName || null;
    }
    return null;
  }, [combinedMidis, pitchFrame]);

  // Highlight either selected reference chord OR active Jam Looper safe melody scale!
  const keyboardTargetSpecs: NoteSpec[] = useMemo(() => {
    if (selectedChord) {
      return selectedChord.midis.map((midi) => ({
        midi,
        hand: midi < 60 ? 'left' : 'right',
      }));
    }
    if (jamPlaying) {
      const activeChord = activeJam.chords[jamChordIndex];
      const specs: NoteSpec[] = [];
      activeChord.midis.forEach((m) => specs.push({ midi: m, hand: 'left' }));
      activeJam.scaleMidis.forEach((m) => specs.push({ midi: m, hand: 'right' }));
      return specs;
    }
    return [];
  }, [activeJam, jamChordIndex, jamPlaying, selectedChord]);

  const filteredSongs = useMemo(() => {
    if (styleFilter === 'Semua') return FREE_PLAY_SONGS;
    return FREE_PLAY_SONGS.filter((s) => s.styleTag === styleFilter);
  }, [styleFilter]);

  const primaryNote = pitchFrame?.primary;
  const cents = primaryNote?.cents ?? 0;
  const needleLeftPct = Math.max(4, Math.min(96, 50 + cents));

  return (
    <div>
      <div className="section-header-row">
        <div>
          <h1 className="section-heading" style={{ fontSize: '1.85rem' }}>
            Mode Bebas — Anime, Ghibli, Pop & Jam Studio
          </h1>
          <p className="section-sub">
            Mainkan langsung lagu Studio Ghibli, Taylor Swift, Two Birds on a Wire, & Anime tanpa
            kunci level — atau improvisasi bebas dengan iringan akor live di piano Roland Anda.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {midiConnected && (
            <span
              className="skill-chip"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'var(--hand-left-soft)',
                color: 'var(--hand-left)',
                fontWeight: 700,
              }}
            >
              <Usb size={14} />
              MIDI: {midiDeviceName || 'Terhubung'}
              {sustainDown ? ' · Pedal ON' : ''}
            </span>
          )}

          <button
            type="button"
            id="studio-toggle-mic-btn"
            className={`btn ${micEnabled ? 'btn-emerald' : 'btn-primary'}`}
            onClick={toggleMic}
          >
            {micEnabled ? <Mic size={16} /> : <MicOff size={16} />}
            <span>{micEnabled ? 'Mic Live: Aktif' : 'Aktifkan Mic Live'}</span>
          </button>

          <button type="button" className="btn btn-secondary" onClick={onOpenCalibration}>
            <Sliders size={15} />
            <span>Kalibrasi</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setSpeakerOn((s) => !s)}
          >
            {speakerOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{speakerOn ? 'Suara: On' : 'Suara: Off'}</span>
          </button>
        </div>
      </div>

      {micError && (
        <div role="alert" className="alert-banner warning">
          <span>{micError}</span>
        </div>
      )}

      {/* ===================================================================
          SECTION 1: KOLEKSI LAGU BEBAS (GHIBLI, TAYLOR SWIFT, TWO BIRDS, ANIME)
         =================================================================== */}
      <section className="studio-card" style={{ marginBottom: 22 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <div className="hero-kicker" style={{ marginBottom: 3 }}>
              Mode Bebas · Semua Langsung Terbuka + Posisi Jari 1–5
            </div>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
              Lagu Piano Anime, Studio Ghibli, Taylor Swift & Ballad
            </h2>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STYLE_FILTERS.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`filter-chip ${styleFilter === tag ? 'active' : ''}`}
                onClick={() => setStyleFilter(tag)}
              >
                {tag === 'Pop' ? 'Taylor Swift / Pop' : tag === 'Ballad' ? 'Two Birds / Ballad' : tag}
              </button>
            ))}
          </div>
        </div>

        <div className="lessons-grid">
          {filteredSongs.map((song) => {
            const rec = progressMap[song.id];
            const stars = rec?.stars ?? 0;
            return (
              <button
                key={song.id}
                type="button"
                id={`free-song-card-${song.id}`}
                className={`lesson-card ${rec?.completed ? 'completed' : ''}`}
                onClick={() => {
                  setJamPlaying(false);
                  onStartSong(song);
                }}
              >
                <div>
                  <div className="lesson-card-top">
                    <span className="lesson-type-tag song">
                      ★ {song.styleTag || 'Bebas'} · {song.difficultyLabel}
                    </span>
                    <Play size={15} color="var(--accent-brass)" />
                  </div>
                  <div className="lesson-title">{song.title}</div>
                  <p className="lesson-subtitle">
                    {song.composer} — {song.subtitle}
                  </p>
                </div>

                <div className="lesson-footer">
                  <div className="lesson-meta-inline">
                    <span className="hand-dot both">2 Tangan</span>
                    <span>·</span>
                    <span className="mono">{song.bpm} BPM</span>
                    <span>·</span>
                    <span className="mono">
                      {song.timeSignature[0]}/{song.timeSignature[1]}
                    </span>
                  </div>
                  <div className="stars-row">
                    {[1, 2, 3].map((i) => (
                      <Star
                        key={i}
                        size={13}
                        fill={i <= stars ? '#d99b38' : 'transparent'}
                        color={i <= stars ? '#b87b22' : '#c6bdb2'}
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ===================================================================
          SECTION 2: JAM BACKING LOOPER (IMPROVISASI BEBAS) + LIVE TUNER
         =================================================================== */}
      <div className="studio-grid">
        {/* Jam Backing Looper */}
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div className="hero-kicker">Improvisasi Bebas di Piano Roland</div>
              <h2 style={{ margin: '3px 0 0', fontSize: '1.12rem', fontWeight: 700 }}>
                Iringan Akor Otomatis (Jam Looper)
              </h2>
            </div>

            <button
              type="button"
              id="studio-jam-toggle-btn"
              className={`btn ${jamPlaying ? 'btn-accent' : 'btn-primary'} btn-sm`}
              onClick={() => {
                setSelectedChord(null);
                setJamPlaying((p) => !p);
              }}
            >
              {jamPlaying ? <Pause size={15} /> : <Play size={15} />}
              <span>{jamPlaying ? 'Stop Iringan' : 'Putar Iringan'}</span>
            </button>
          </div>

          <div className="chord-chip-grid" style={{ marginTop: 12 }}>
            {JAM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="chord-preset-btn"
                style={
                  activeJam.id === preset.id
                    ? { background: 'var(--ink-primary)', color: 'var(--ink-inverse)' }
                    : undefined
                }
                onClick={() => {
                  setActiveJam(preset);
                  setJamChordIndex(0);
                }}
              >
                {preset.name}
              </button>
            ))}
          </div>

          {/* Active Chord Progression Strip */}
          <div className="jam-progression-strip">
            {activeJam.chords.map((ch, idx) => {
              const isCurrent = jamPlaying && jamChordIndex === idx;
              return (
                <div key={`${ch.label}-${idx}`} className={`jam-chord-tile ${isCurrent ? 'active' : ''}`}>
                  <div className="jam-chord-name">{ch.label}</div>
                  {isCurrent && (
                    <div className="jam-beat-dots">
                      {Array.from({ length: activeJam.beatsPerBar }).map((_, b) => (
                        <span key={b} className={b === jamBeatInBar ? 'lit' : ''} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 10,
              fontSize: '0.82rem',
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Sparkles size={14} color="var(--accent-brass)" />
            <span>
              <strong>Tangga Nada Aman (Hijau di Keyboard):</strong> {activeJam.scaleName} — semua
              tuts hijau cocok untuk melodi bebas!
            </span>
          </div>
        </section>

        {/* Real-time Tuner, Chord Recognizer & Quick Chord Reference */}
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>
              Detektor Nada & Akor Live
            </h2>
            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              {midiConnected ? 'MIDI Roland Aktif' : micEnabled ? 'Mic Live Aktif' : 'Tuts / MIDI / Mic'}
            </span>
          </div>

          <div className="tuner-display" style={{ marginTop: 12 }}>
            <div>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'rgba(250,247,240,0.6)' }}>
                {detectedChord ? 'Akor Terdeteksi' : 'Nada Utama'}
              </div>
              <div className="tuner-note-big" style={{ fontSize: '2.5rem' }}>
                {detectedChord
                  ? detectedChord
                  : primaryNote
                    ? primaryNote.name
                    : combinedMidis.length > 0
                      ? midiToNoteName(combinedMidis[0])
                      : '—'}
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'rgba(250,247,240,0.72)' }}>
                <span className="mono">
                  {primaryNote ? `${primaryNote.frequency.toFixed(1)} Hz` : 'MIDI / Live'}
                </span>
                <span className="mono">
                  {primaryNote ? `${cents > 0 ? '+' : ''}${cents} cents` : 'A4 = 440 Hz'}
                </span>
              </div>

              <div className="cents-bar">
                <div className="cents-center-mark" />
                {primaryNote && (
                  <div
                    className="cents-needle"
                    style={{
                      left: `${needleLeftPct}%`,
                      background:
                        Math.abs(cents) <= 12
                          ? '#2ca87e'
                          : Math.abs(cents) <= 25
                            ? '#d99b38'
                            : '#e25d5f',
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Quick Reference Chords */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Music2 size={13} />
                Referensi Cepat Akor Pop & Ghibli:
              </span>
              {selectedChord && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSelectedChord(null)}
                >
                  Tutup
                </button>
              )}
            </div>
            <div className="chord-chip-grid" style={{ marginTop: 8 }}>
              {REFERENCE_CHORDS.map((ch) => (
                <button
                  key={ch.label}
                  type="button"
                  className="chord-preset-btn"
                  style={{
                    padding: '6px 10px',
                    fontSize: '0.78rem',
                    ...(selectedChord?.label === ch.label
                      ? { background: 'var(--ink-primary)', color: 'var(--ink-inverse)' }
                      : {}),
                  }}
                  onClick={() => {
                    setJamPlaying(false);
                    setSelectedChord(ch);
                    pianoSynth.unlock();
                    ch.midis.forEach((m, i) => {
                      setTimeout(() => {
                        pianoSynth.playNote(m, { velocity: 0.65, durationSec: 1.4 });
                      }, i * 35);
                    });
                  }}
                >
                  {ch.label}
                </button>
              ))}
            </div>
            {selectedChord && (
              <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                <strong>{selectedChord.label}:</strong> {selectedChord.description}
              </div>
            )}
          </div>

          {noteHistory.length > 0 && (
            <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {noteHistory.slice(0, 10).map((n, idx) => (
                <span
                  key={`${n}-${idx}`}
                  className="skill-chip mono"
                  style={{
                    fontSize: '0.7rem',
                    background: idx === 0 ? 'var(--accent-brass-soft)' : undefined,
                    color: idx === 0 ? '#8a5a12' : undefined,
                  }}
                >
                  {n}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3-Octave Playable Acoustic Piano (C3 – C6) */}
      <div
        style={{
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-md)',
          border: '1px solid var(--border-strong)',
        }}
      >
        <PianoKeyboard
          minMidi={48}
          maxMidi={84}
          targetNotes={keyboardTargetSpecs}
          pressedMidis={combinedMidis}
          showLabels
          showFingerGuides={false}
          onKeyDown={(midi) => {
            pianoSynth.unlock();
            pianoSynth.playNote(midi, { velocity: 0.78 });
            setTouchMidis((prev) => [...new Set([...prev, midi])]);
            const name = midiToNoteName(midi);
            setNoteHistory((prev) => [name, ...prev].slice(0, 14));
          }}
          onKeyUp={(midi) => {
            pianoSynth.releaseNote(midi);
            setTouchMidis((prev) => prev.filter((m) => m !== midi));
          }}
        />
      </div>
    </div>
  );
};
