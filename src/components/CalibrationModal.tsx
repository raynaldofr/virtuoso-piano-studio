import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mic, RefreshCw, Sliders, X } from 'lucide-react';
import { CalibrationResult, PitchFrame } from '../types/music';
import { AudioInputDeviceInfo, livePitchEngine } from '../audio/pitchEngine';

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
  const [audioSuspended, setAudioSuspended] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<PitchFrame | null>(null);
  const [devices, setDevices] = useState<AudioInputDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    livePitchEngine.getSelectedDeviceId() || ''
  );
  const [calibrating, setCalibrating] = useState(false);
  const [calProgress, setCalProgress] = useState(0);
  const [result, setResult] = useState<CalibrationResult | null>(null);

  useEffect(() => {
    if (!open) return;

    let mounted = true;
    const wasAlreadyRunning = livePitchEngine.isRunning();
    const unsub = livePitchEngine.subscribe((f) => {
      if (mounted) {
        setFrame(f);
        setAudioSuspended(livePitchEngine.getAudioState() === 'suspended');
      }
    });

    setError(null);
    livePitchEngine
      .start(selectedDeviceId || null)
      .then(async () => {
        if (!mounted) return;
        setMicReady(true);
        setAudioSuspended(livePitchEngine.getAudioState() === 'suspended');
        const list = await livePitchEngine.listAudioInputs();
        if (mounted) setDevices(list);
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
  }, [open, selectedDeviceId]);

  if (!open) return null;

  const handleWakeMic = async () => {
    setError(null);
    try {
      if (!livePitchEngine.isRunning()) {
        await livePitchEngine.start(selectedDeviceId || null);
      } else {
        await livePitchEngine.resumeIfSuspended();
      }
      setMicReady(true);
      setAudioSuspended(livePitchEngine.getAudioState() === 'suspended');
      const list = await livePitchEngine.listAudioInputs();
      setDevices(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan mikrofon.');
    }
  };

  const runCalibration = async () => {
    setCalibrating(true);
    setCalProgress(0);
    setResult(null);
    try {
      await livePitchEngine.resumeIfSuspended();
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
            <div className="hero-kicker">Deteksi Nada Piano Live · Pre-Amp Boost</div>
            <h2 id="cal-modal-title" className="modal-title" style={{ marginTop: 4 }}>
              Kalibrasi & Uji Mikrofon Piano
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          Letakkan HP/iPad di atas piano (jika kabel USB-C piano tercolok ke iPad,{' '}
          <strong>cabut dulu</strong> agar iPad tidak memindahkan jalur mikrofon). Coba tekan 1 tuts
          piano untuk melihat nada & bar volume naik.
        </p>

        {error && (
          <div role="alert" className="alert-banner warning" style={{ marginBottom: 14 }}>
            <span>{error}</span>
          </div>
        )}

        {audioSuspended && (
          <div className="alert-banner warning" style={{ marginBottom: 14 }}>
            <span>Audio mikrofon iPad sedang tidur (paused).</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleWakeMic}>
              <RefreshCw size={14} />
              Aktifkan Sekarang
            </button>
          </div>
        )}

        {/* Audio Input Device Selector (crucial when USB-C cable or headset is attached) */}
        {devices.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <label
              htmlFor="cal-audio-device"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 5, color: 'var(--ink-secondary)' }}
            >
              Sumber Mikrofon Aktif
            </label>
            <select
              id="cal-audio-device"
              className="search-input"
              style={{ width: '100%', padding: '8px 12px', fontSize: '0.85rem' }}
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
            >
              <option value="">Default Sistem (Otomatis)</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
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
              <Mic size={14} color={micReady && !audioSuspended ? '#2ca87e' : '#e25d5f'} />
              {micReady && !audioSuspended
                ? 'Mikrofon aktif — tekan satu tuts piano Anda'
                : 'Ketuk Aktifkan Mic untuk mulai'}
            </span>
            <span className="mono" style={{ fontSize: '0.8rem', color: 'rgba(250,247,240,0.65)' }}>
              {frame?.primary ? `${frame.primary.frequency.toFixed(1)} Hz` : '—'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.2rem', fontWeight: 600, color: '#e8b352', minWidth: 84 }}>
              {frame?.chordName || frame?.primary?.name || '—'}
            </div>

            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'rgba(250,247,240,0.6)', marginBottom: 5 }}>
                <span>Level Suara (Pre-Amp Boost)</span>
                <span className="mono">{Math.round((frame?.rmsLevel ?? 0) * 100)}%</span>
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

        {/* Sensitivity / Pre-Amp Boost Slider */}
        <div style={{ marginBottom: 18 }}>
          <label
            htmlFor="cal-mic-sensitivity"
            style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 6 }}
          >
            <span>Penguatan Mikrofon (Pre-Amp Boost)</span>
            <strong className="mono">{Math.round(micSensitivity * 100)}%</strong>
          </label>
          <input
            id="cal-mic-sensitivity"
            type="range"
            min={0.4}
            max={2.0}
            step={0.05}
            value={micSensitivity}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              livePitchEngine.setSensitivity(v);
              onChangeSensitivity(v);
            }}
            style={{ width: '100%', accentColor: 'var(--accent-brass)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 4 }}>
            <span>Ruangan Ramai (40%)</span>
            <span>Standar Boost (100%)</span>
            <span>Maksimal / Piano Pelan (200%)</span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={handleWakeMic}>
            <RefreshCw size={15} />
            Restart Mic
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Selesai & Siap Bermain
          </button>
        </div>
      </div>
    </div>
  );
};
