import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mic, Sliders, X } from 'lucide-react';
import { CalibrationResult, PitchFrame } from '../types/music';
import { livePitchEngine } from '../audio/pitchEngine';

interface CalibrationModalProps {
  open: boolean;
  micSensitivity: number;
  onChangeSensitivity: (val: number) => void;
  onClose: () => void;
}

export const CalibrationModal: React.FC<CalibrationModalProps> = ({
  open,
  micSensitivity,
  onChangeSensitivity,
  onClose,
}) => {
  const [micReady, setMicReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<PitchFrame | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [calProgress, setCalProgress] = useState(0);
  const [result, setResult] = useState<CalibrationResult | null>(null);

  useEffect(() => {
    if (!open) return;

    let mounted = true;
    const wasAlreadyRunning = livePitchEngine.isRunning();
    const unsub = livePitchEngine.subscribe((f) => {
      if (mounted) setFrame(f);
    });

    setError(null);
    livePitchEngine
      .start()
      .then(() => {
        if (mounted) setMicReady(true);
      })
      .catch((err) => {
        if (mounted) {
          setMicReady(false);
          setError(
            err instanceof Error
              ? err.message
              : 'Gagal membuka mikrofon. Pastikan izin mikrofon aktif di browser Anda.'
          );
        }
      });

    return () => {
      mounted = false;
      unsub();
      if (!wasAlreadyRunning) {
        livePitchEngine.stop();
      }
    };
  }, [open]);

  if (!open) return null;

  const runCalibration = async () => {
    setCalibrating(true);
    setCalProgress(0);
    setResult(null);
    try {
      const res = await livePitchEngine.calibrateRoomNoise((pct) => setCalProgress(pct));
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kalibrasi gagal.');
    } finally {
      setCalibrating(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cal-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <div className="hero-kicker">Deteksi Nada Piano Live</div>
            <h2 id="cal-modal-title" className="modal-title" style={{ marginTop: 4 }}>
              Kalibrasi Mikrofon Ruangan
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          Letakkan HP/tablet terbuka di atas sandaran partitur piano Anda. Klik{' '}
          <strong>Kalibrasi 2 Detik</strong> saat ruangan diam agar aplikasi memisahkan suara piano
          dari kebisingan AC atau kipas.
        </p>

        {error && (
          <div role="alert" className="alert-banner warning" style={{ marginBottom: 14 }}>
            <span>{error}</span>
          </div>
        )}

        {/* Live Test Monitor */}
        <div
          style={{
            background: '#191614',
            color: '#faf7f0',
            borderRadius: 14,
            padding: '16px 18px',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', color: 'rgba(250,247,240,0.72)' }}>
              <Mic size={14} color={micReady ? '#2ca87e' : '#e25d5f'} />
              {micReady ? 'Coba tekan satu tuts piano sekarang' : 'Menunggu izin mikrofon...'}
            </span>
            <span className="mono" style={{ fontSize: '0.8rem', color: 'rgba(250,247,240,0.65)' }}>
              {frame?.primary ? `${frame.primary.frequency.toFixed(1)} Hz` : '—'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.2rem', fontWeight: 600, color: '#e8b352', minWidth: 80 }}>
              {frame?.chordName || frame?.primary?.name || '—'}
            </div>

            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(250,247,240,0.6)', marginBottom: 5 }}>
                Level Suara Masuk
              </div>
              <div style={{ height: 10, borderRadius: 999, background: 'rgba(250,247,240,0.12)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.round((frame?.rmsLevel ?? 0) * 100)}%`,
                    background: frame?.isSounding ? '#2ca87e' : '#847a6e',
                    transition: 'width 60ms linear',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Calibration Action & Result */}
        <div style={{ marginBottom: 16 }}>
          <button
            type="button"
            id="run-room-calibration-btn"
            className="btn btn-accent"
            style={{ width: '100%' }}
            disabled={!micReady || calibrating}
            onClick={runCalibration}
          >
            <Sliders size={16} />
            <span>
              {calibrating
                ? `Mengukur kebisingan ruangan... ${calProgress}%`
                : 'Kalibrasi Kebisingan Ruangan (2 Detik)'}
            </span>
          </button>

          {result && (
            <div
              style={{
                marginTop: 10,
                padding: '10px 14px',
                borderRadius: 10,
                background:
                  result.quality === 'ideal'
                    ? 'var(--hand-right-soft)'
                    : 'var(--accent-brass-soft)',
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Noise floor: {result.noiseFloorDb} dB</strong> — {result.message}
              </div>
            </div>
          )}
        </div>

        {/* Sensitivity slider */}
        <div style={{ marginBottom: 18 }}>
          <label
            htmlFor="cal-mic-sensitivity"
            style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 6 }}
          >
            <span>Sensitivitas Mikrofon</span>
            <strong className="mono">{Math.round(micSensitivity * 100)}%</strong>
          </label>
          <input
            id="cal-mic-sensitivity"
            type="range"
            min={0.4}
            max={1.8}
            step={0.05}
            value={micSensitivity}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              livePitchEngine.setSensitivity(v);
              onChangeSensitivity(v);
            }}
            style={{ width: '100%', accentColor: 'var(--accent-brass)' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Selesai & Siap Bermain
          </button>
        </div>
      </div>
    </div>
  );
};
