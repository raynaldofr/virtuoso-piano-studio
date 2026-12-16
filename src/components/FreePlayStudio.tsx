import React, { useEffect, useMemo, useState } from 'react';
import { Mic, MicOff, Sliders, Volume2, VolumeX } from 'lucide-react';
import { NoteSpec, PitchFrame } from '../types/music';
import { livePitchEngine } from '../audio/pitchEngine';
import { pianoSynth } from '../audio/pianoSynth';
import { identifyChordName, midiToNoteName } from '../audio/noteUtils';
import { PianoKeyboard } from './PianoKeyboard';

interface FreePlayStudioProps {
  micSensitivity: number;
  onOpenCalibration: () => void;
}

const REFERENCE_CHORDS: Array<{ label: string; midis: number[]; description: string }> = [
  { label: 'C Major', midis: [60, 64, 67], description: 'C4 – E4 – G4 (Akor dasar cerah)' },
  { label: 'G Major', midis: [55, 59, 62], description: 'G3 – B3 – D4 (Dominan terang)' },
  { label: 'A Minor', midis: [57, 60, 64], description: 'A3 – C4 – E4 (Relatif minor hangat)' },
  { label: 'F Major', midis: [53, 57, 60], description: 'F3 – A3 – C4 (Subdominan luas)' },
  { label: 'D Minor', midis: [50, 53, 57], description: 'D3 – F3 – A3 (Minor liris)' },
  { label: 'E Minor', midis: [52, 55, 59], description: 'E3 – G3 – B3 (Minor lembut)' },
  { label: 'Cmaj7', midis: [48, 64, 67, 71], description: 'C3 + E4–G4–B4 (Jazz hangat)' },
  { label: 'Am7', midis: [45, 60, 64, 67], description: 'A2 + C4–E4–G4 (Pop R&B halus)' },
  { label: 'Dm7', midis: [50, 65, 69, 72], description: 'D3 + F4–A4–C5 (II dalam Jazz II–V–I)' },
  { label: 'G7', midis: [55, 59, 62, 65], description: 'G3 – B3 – D4 – F4 (Resolusi ke C)' },
];

export const FreePlayStudio: React.FC<FreePlayStudioProps> = ({
  micSensitivity,
  onOpenCalibration,
}) => {
  const [micEnabled, setMicEnabled] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [pitchFrame, setPitchFrame] = useState<PitchFrame | null>(null);
  const [touchMidis, setTouchMidis] = useState<number[]>([]);
  const [selectedChord, setSelectedChord] = useState<(typeof REFERENCE_CHORDS)[number] | null>(null);
  const [noteHistory, setNoteHistory] = useState<string[]>([]);

  useEffect(() => {
    livePitchEngine.setSensitivity(micSensitivity);
  }, [micSensitivity]);

  useEffect(() => {
    pianoSynth.setMuted(!speakerOn);
  }, [speakerOn]);

  useEffect(() => {
    const unsub = livePitchEngine.subscribe((frame) => {
      setPitchFrame(frame);
      if (frame.primary && frame.primary.isOnset) {
        const label = frame.chordName || frame.primary.name;
        setNoteHistory((prev) => {
          if (prev[0] === label) return prev;
          return [label, ...prev].slice(0, 14);
        });
      }
    });

    return () => {
      unsub();
      livePitchEngine.stop();
      pianoSynth.stopAll();
    };
  }, []);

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
    const set = new Set<number>(touchMidis);
    if (micEnabled && pitchFrame) {
      pitchFrame.activeMidis.forEach((m) => set.add(m));
    }
    return [...set].sort((a, b) => a - b);
  }, [micEnabled, pitchFrame, touchMidis]);

  const detectedChord = useMemo(() => {
    if (combinedMidis.length >= 2) {
      return identifyChordName(combinedMidis) || pitchFrame?.chordName || null;
    }
    return null;
  }, [combinedMidis, pitchFrame]);

  const targetChordSpecs: NoteSpec[] = useMemo(() => {
    if (!selectedChord) return [];
    return selectedChord.midis.map((midi) => ({
      midi,
      hand: midi < 60 ? 'left' : 'right',
    }));
  }, [selectedChord]);

  const primaryNote = pitchFrame?.primary;
  const cents = primaryNote?.cents ?? 0;
  const needleLeftPct = Math.max(4, Math.min(96, 50 + cents));

  return (
    <div>
      <div className="section-header-row">
        <div>
          <h1 className="section-heading" style={{ fontSize: '1.85rem' }}>
            Studio Piano Live & Pengenal Akor
          </h1>
          <p className="section-sub">
            Aktifkan mikrofon lalu mainkan piano asli Anda — aplikasi langsung menampilkan nada,
            frekuensi (Hz), akurasi stem (cents), dan nama akor secara real-time.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            id="studio-toggle-mic-btn"
            className={`btn ${micEnabled ? 'btn-emerald' : 'btn-primary'}`}
            onClick={toggleMic}
          >
            {micEnabled ? <Mic size={16} /> : <MicOff size={16} />}
            <span>{micEnabled ? 'Mikrofon Live: Aktif' : 'Aktifkan Mikrofon Live'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenCalibration}
          >
            <Sliders size={15} />
            <span>Kalibrasi</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setSpeakerOn((s) => !s)}
          >
            {speakerOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{speakerOn ? 'Suara Layar: On' : 'Suara Layar: Off'}</span>
          </button>
        </div>
      </div>

      {micError && (
        <div role="alert" className="alert-banner warning">
          <span>{micError}</span>
        </div>
      )}

      <div className="studio-grid">
        {/* Real-time Acoustic Tuner & Chord Recognizer */}
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>
              Detektor Nada & Akor Real-Time
            </h2>
            <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              {micEnabled ? 'Mendengarkan piano...' : 'Ketuk tuts atau nyalakan mikrofon'}
            </span>
          </div>

          <div className="tuner-display">
            <div>
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'rgba(250,247,240,0.6)' }}>
                {detectedChord ? 'Akor Terdeteksi' : 'Nada Utama'}
              </div>
              <div className="tuner-note-big">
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
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'rgba(250,247,240,0.72)' }}>
                <span className="mono">
                  {primaryNote ? `${primaryNote.frequency.toFixed(1)} Hz` : '0.0 Hz'}
                </span>
                <span className="mono">
                  {primaryNote
                    ? `${cents > 0 ? '+' : ''}${cents} cents`
                    : 'A4 = 440 Hz'}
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

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'rgba(250,247,240,0.5)' }}>
                <span>Flat (♭)</span>
                <span>In-Tune</span>
                <span>Sharp (♯)</span>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginBottom: 6 }}>
              Riwayat Nada / Akor Dimainkan:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 28 }}>
              {noteHistory.length === 0 ? (
                <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Belum ada nada masuk. Mainkan tuts di piano asli Anda atau klik tuts di bawah.
                </span>
              ) : (
                noteHistory.map((n, idx) => (
                  <span
                    key={`${n}-${idx}`}
                    className="skill-chip mono"
                    style={{
                      background: idx === 0 ? 'var(--accent-brass-soft)' : undefined,
                      color: idx === 0 ? '#8a5a12' : undefined,
                      fontWeight: 600,
                    }}
                  >
                    {n}
                  </span>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Interactive Chord Explorer */}
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>
              Panduan Visual Akor Piano
            </h2>
            {selectedChord && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedChord(null)}
              >
                Bersihkan
              </button>
            )}
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
            Klik salah satu akor untuk melihat letak tutsnya dan mendengar bunyinya.
          </p>

          <div className="chord-chip-grid">
            {REFERENCE_CHORDS.map((ch) => (
              <button
                key={ch.label}
                type="button"
                className="chord-preset-btn"
                style={
                  selectedChord?.label === ch.label
                    ? { background: 'var(--ink-primary)', color: 'var(--ink-inverse)' }
                    : undefined
                }
                onClick={() => {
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
            <div
              style={{
                marginTop: 14,
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.84rem',
              }}
            >
              <strong>{selectedChord.label}:</strong> {selectedChord.description}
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
          targetNotes={targetChordSpecs}
          pressedMidis={combinedMidis}
          showLabels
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
