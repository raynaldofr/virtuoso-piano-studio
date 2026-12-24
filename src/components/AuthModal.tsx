import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  PinLoginOutcome,
  PinRequestOutcome,
  SUPER_ADMIN_EMAIL,
  normalizeUsernameKey,
} from '../firebase/pinAuthService';
import { AudienceMode } from '../types/music';
import { MiloCatMascot } from './KidsMascot';

interface AuthModalProps {
  open: boolean;
  audienceMode: AudienceMode;
  /** Hides Nama + PIN and guest access (installed app). */
  googleOnly: boolean;
  onChangeAudienceMode: (mode: AudienceMode) => void;
  onLoginGoogle: (preferredMode?: AudienceMode) => Promise<void>;
  onRegisterPin: (
    name: string,
    pin: string,
    preferredMode?: AudienceMode
  ) => Promise<PinRequestOutcome>;
  onLoginPin: (
    name: string,
    pin: string,
    preferredMode?: AudienceMode
  ) => Promise<PinLoginOutcome>;
  onLoginGuest: (nickname: string, preferredMode?: AudienceMode) => void;
  onClose: () => void;
}

type ModalTab = 'pin' | 'google' | 'guest';
type PinMode = 'login' | 'register';

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  audienceMode,
  googleOnly,
  onChangeAudienceMode,
  onLoginGoogle,
  onRegisterPin,
  onLoginPin,
  onLoginGuest,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(googleOnly ? 'google' : 'pin');
  const [pinMode, setPinMode] = useState<PinMode>('login');
  const [selectedAudience, setSelectedAudience] = useState<AudienceMode>(audienceMode);

  // Nama + PIN fields
  const [accountName, setAccountName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busyPin, setBusyPin] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);

  const [pinFeedback, setPinFeedback] = useState<{
    tone: 'success' | 'pending' | 'error';
    title: string;
    message: string;
  } | null>(null);

  // Google & Guest fields
  const [guestName, setGuestName] = useState('Tamu Pianis');
  const [busyGoogle, setBusyGoogle] = useState(false);

  if (!open) return null;

  const usernamePreview = normalizeUsernameKey(accountName);

  const handleSelectAudience = (mode: AudienceMode) => {
    setSelectedAudience(mode);
    onChangeAudienceMode(mode);
  };

  const handlePinInputChange = (val: string, setter: (v: string) => void) => {
    const digitsOnly = val.replace(/[^0-9]/g, '').slice(0, 6);
    setter(digitsOnly);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinFeedback(null);

    const now = Date.now();
    if (pinMode === 'login' && cooldownUntil > now) {
      const waitSec = Math.ceil((cooldownUntil - now) / 1000);
      setPinFeedback({
        tone: 'error',
        title: 'Terlalu Banyak Percobaan',
        message: `Mohon tunggu ${waitSec} detik sebelum mencoba login PIN lagi.`,
      });
      return;
    }

    if (pinMode === 'register') {
      if (pinCode !== pinConfirm) {
        setPinFeedback({
          tone: 'error',
          title: 'PIN Tidak Cocok',
          message: 'Pastikan Konfirmasi PIN sama persis dengan PIN yang Anda buat.',
        });
        return;
      }

      setBusyPin(true);
      try {
        const res = await onRegisterPin(accountName, pinCode, selectedAudience);
        if (res.ok) {
          setPinFeedback({
            tone: 'success',
            title: 'Pengajuan Akun Terkirim!',
            message: `Akun "${res.displayName}" (@${res.usernameKey}) dengan tema ${
              selectedAudience === 'kids' ? 'Anak-Anak Ceria' : 'Studio Dewasa'
            } telah masuk ke antrean persetujuan Super Admin (${SUPER_ADMIN_EMAIL}). Setelah disetujui, langsung masuk pakai Nama & PIN ini.`,
          });
          setPinConfirm('');
          setPinMode('login');
        } else {
          setPinFeedback({
            tone: 'error',
            title: 'Gagal Mengajukan Akun',
            message: res.errorMessage || 'Periksa kembali Nama dan PIN Anda.',
          });
        }
      } finally {
        setBusyPin(false);
      }
      return;
    }

    // Login mode
    setBusyPin(true);
    try {
      const res = await onLoginPin(accountName, pinCode, selectedAudience);
      if (res.ok) {
        setFailedAttempts(0);
        setPinCode('');
        setPinConfirm('');
        setPinFeedback(null);
        onClose();
      } else if (res.status === 'pending') {
        setPinFeedback({
          tone: 'pending',
          title: 'Menunggu Persetujuan Super Admin',
          message:
            res.errorMessage ||
            `Akun Anda sedang ditinjau oleh Super Admin (${SUPER_ADMIN_EMAIL}).`,
        });
      } else {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        if (nextFails >= 5) {
          setCooldownUntil(Date.now() + 20_000);
          setFailedAttempts(0);
        }
        setPinFeedback({
          tone: 'error',
          title: res.status === 'declined' ? 'Akun Ditolak / Dinonaktifkan' : 'Login PIN Gagal',
          message: res.errorMessage || 'Nama atau PIN tidak cocok.',
        });
      }
    } finally {
      setBusyPin(false);
    }
  };

  const handleGoogle = async () => {
    setBusyGoogle(true);
    try {
      await onLoginGoogle(selectedAudience);
      onClose();
    } finally {
      setBusyGoogle(false);
    }
  };

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLoginGuest(guestName.trim() || 'Tamu Pianis', selectedAudience);
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="modal-card" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <div>
            <div className="hero-kicker">Pilih Usia & Cara Masuk</div>
            <h2 id="auth-modal-title" className="modal-title" style={{ marginTop: 4 }}>
              {selectedAudience === 'kids'
                ? 'Ayo Mulai Petualangan Piano!'
                : 'Masuk ke Virtuoso Piano'}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Age / Audience Mode Picker (Saved per user account!) */}
        <div className="audience-picker-section">
          <div className="audience-picker-label">
            1. Pilih Kategori Usia & Tampilan untuk Akun Ini:
          </div>
          <div className="audience-cards-grid" role="radiogroup" aria-label="Kategori usia pemain">
            <button
              type="button"
              id="auth-audience-kids-btn"
              role="radio"
              aria-checked={selectedAudience === 'kids'}
              className={`audience-choice-card kids ${selectedAudience === 'kids' ? 'selected' : ''}`}
              onClick={() => handleSelectAudience('kids')}
            >
              <MiloCatMascot mood={selectedAudience === 'kids' ? 'cheer' : 'happy'} size={42} />
              <div className="audience-choice-text">
                <strong>Anak-Anak (4–12 Thn)</strong>
                <span>Warna Pelangi Do-Re-Mi, Pulau Petualangan & Maskot Milo</span>
              </div>
            </button>

            <button
              type="button"
              id="auth-audience-adult-btn"
              role="radio"
              aria-checked={selectedAudience === 'adult'}
              className={`audience-choice-card adult ${selectedAudience === 'adult' ? 'selected' : ''}`}
              onClick={() => handleSelectAudience('adult')}
            >
              <span className="audience-adult-emblem" aria-hidden="true">
                🎼
              </span>
              <div className="audience-choice-text">
                <strong>Remaja & Dewasa</strong>
                <span>Studio Konser Elegan, Evaluasi Memori Jari & Repertoar</span>
              </div>
            </button>
          </div>
        </div>

        {/* 3-Tab Auth Mode Switcher */}
        {!googleOnly && (
        <div className="auth-tab-strip" role="tablist" aria-label="Metode masuk">
          <button
            type="button"
            role="tab"
            id="auth-tab-pin"
            aria-selected={activeTab === 'pin'}
            className={`auth-tab-btn ${activeTab === 'pin' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('pin');
              setPinFeedback(null);
            }}
          >
            <KeyRound size={14} />
            <span>Nama + PIN</span>
          </button>
          <button
            type="button"
            role="tab"
            id="auth-tab-google"
            aria-selected={activeTab === 'google'}
            className={`auth-tab-btn ${activeTab === 'google' ? 'active' : ''}`}
            onClick={() => setActiveTab('google')}
          >
            <Cloud size={14} />
            <span>Google (Gmail)</span>
          </button>
          <button
            type="button"
            role="tab"
            id="auth-tab-guest"
            aria-selected={activeTab === 'guest'}
            className={`auth-tab-btn ${activeTab === 'guest' ? 'active' : ''}`}
            onClick={() => setActiveTab('guest')}
          >
            <UserCheck size={14} />
            <span>Tamu Lokal</span>
          </button>
        </div>
        )}

        {/* TAB 1: Nama + PIN (Tanpa Gmail — Cloud Tersimpan, Approval Super Admin) */}
        {activeTab === 'pin' && (
          <form onSubmit={handlePinSubmit} className="auth-panel-box">
            <div className="auth-submode-row">
              <button
                type="button"
                id="pin-submode-login"
                className={`auth-submode-btn ${pinMode === 'login' ? 'active' : ''}`}
                onClick={() => {
                  setPinMode('login');
                  setPinFeedback(null);
                }}
              >
                <LogIn size={14} />
                <span>Masuk Akun PIN</span>
              </button>
              <button
                type="button"
                id="pin-submode-register"
                className={`auth-submode-btn ${pinMode === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setPinMode('register');
                  setPinFeedback(null);
                }}
              >
                <UserPlus size={14} />
                <span>Daftar Akun Baru</span>
              </button>
            </div>

            <p className="auth-panel-desc">
              {pinMode === 'login'
                ? 'Masuk tanpa Gmail menggunakan Nama dan PIN yang sudah disetujui Super Admin. Semua progres level, bintang, dan skor otomatis tersimpan di cloud.'
                : `Buat akun pribadi cukup dengan Nama dan PIN 4–6 angka. Pengajuan akan disetujui terlebih dahulu oleh Super Admin (${SUPER_ADMIN_EMAIL}).`}
            </p>

            {pinFeedback && (
              <div
                role="alert"
                className={`auth-feedback-box ${pinFeedback.tone}`}
                style={{ marginBottom: 12 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                  {pinFeedback.tone === 'success' ? (
                    <CheckCircle2 size={16} />
                  ) : pinFeedback.tone === 'pending' ? (
                    <Clock size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                  <span>{pinFeedback.title}</span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '0.8rem', lineHeight: 1.45 }}>
                  {pinFeedback.message}
                </p>
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="pin-account-name" className="auth-label">
                Nama Akun
              </label>
              <input
                id="pin-account-name"
                type="text"
                required
                minLength={3}
                maxLength={60}
                autoComplete="username"
                className="search-input"
                style={{ width: '100%', minWidth: 0 }}
                placeholder="Contoh: Budi Santoso"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
              />
              {usernamePreview.length >= 3 && (
                <div className="auth-field-hint mono">ID Akun: @{usernamePreview}</div>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="pin-code-input" className="auth-label">
                {pinMode === 'register'
                  ? 'Buat PIN (4–6 Digit Angka · Disarankan 6 Digit)'
                  : 'PIN (4–6 Digit Angka)'}
              </label>
              <div className="pin-input-wrap">
                <input
                  id="pin-code-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]{4,6}"
                  required
                  minLength={4}
                  maxLength={6}
                  autoComplete={pinMode === 'login' ? 'current-password' : 'new-password'}
                  className="search-input mono"
                  style={{ width: '100%', minWidth: 0, letterSpacing: '0.24em', paddingRight: 42 }}
                  placeholder="••••••"
                  value={pinCode}
                  onChange={(e) => handlePinInputChange(e.target.value, setPinCode)}
                />
                <button
                  type="button"
                  className="pin-eye-btn"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                >
                  {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {pinMode === 'register' && (
              <div className="auth-field">
                <label htmlFor="pin-confirm-input" className="auth-label">
                  Konfirmasi PIN
                </label>
                <input
                  id="pin-confirm-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]{4,6}"
                  required
                  minLength={4}
                  maxLength={6}
                  autoComplete="new-password"
                  className="search-input mono"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    letterSpacing: pinConfirm ? '0.24em' : 'normal',
                  }}
                  placeholder="Ulangi 4–6 angka PIN"
                  value={pinConfirm}
                  onChange={(e) => handlePinInputChange(e.target.value, setPinConfirm)}
                />
              </div>
            )}

            <button
              type="submit"
              id="auth-modal-pin-submit-btn"
              className={`btn ${pinMode === 'register' ? 'btn-accent' : 'btn-primary'}`}
              style={{ width: '100%', marginTop: 6 }}
              disabled={busyPin}
            >
              {pinMode === 'register' ? <UserPlus size={16} /> : <KeyRound size={16} />}
              <span>
                {busyPin
                  ? pinMode === 'register'
                    ? 'Mengirim Pengajuan...'
                    : 'Memverifikasi Nama & PIN...'
                  : pinMode === 'register'
                    ? 'Ajukan Pembuatan Akun (Perlu Approval Admin)'
                    : 'Masuk dengan Nama & PIN'}
              </span>
            </button>
          </form>
        )}

        {/* TAB 2: Google Sign-In (Gmail & Super Admin) */}
        {activeTab === 'google' && (
          <div className="auth-panel-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Cloud size={17} color="var(--accent-brass)" />
              <strong style={{ fontSize: '0.96rem' }}>Masuk dengan Google (Gmail)</strong>
            </div>
            <p className="auth-panel-desc">
              Progres level, skor lagu, XP, dan riwayat latihan tersimpan di cloud dan otomatis
              sinkron di HP, iPad, tablet, dan laptop tanpa perlu persetujuan manual.
            </p>
            <div className="auth-admin-note">
              <ShieldCheck size={15} color="var(--accent-brass)" />
              <span>
                Super Admin (<strong>{SUPER_ADMIN_EMAIL}</strong>) login lewat tombol Google ini
                untuk membuka <strong>Menu Admin</strong> (Approve/Decline akun & pantau progres
                user).
              </span>
            </div>
            <button
              type="button"
              id="auth-modal-google-btn"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 12 }}
              disabled={busyGoogle}
              onClick={handleGoogle}
            >
              <LogIn size={16} />
              <span>{busyGoogle ? 'Membuka Google Sign-In...' : 'Masuk dengan Google (Gmail)'}</span>
            </button>
          </div>
        )}

        {/* TAB 3: Quick Local Guest */}
        {activeTab === 'guest' && (
          <form onSubmit={handleGuestSubmit} className="auth-panel-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <UserCheck size={17} color="var(--hand-right)" />
              <strong style={{ fontSize: '0.96rem' }}>Mode Tamu Cepat (Lokal Perangkat)</strong>
            </div>
            <p className="auth-panel-desc">
              Cocok untuk langsung mencoba sebentar tanpa mendaftar. Catatan: progres Tamu hanya
              tersimpan di browser perangkat ini saja. Untuk simpan cloud antar perangkat tanpa
              Gmail, gunakan tab <strong>Nama + PIN</strong>.
            </p>

            <div className="auth-field">
              <label htmlFor="guest-nickname-input" className="auth-label">
                Nama Panggilan (Opsional)
              </label>
              <input
                id="guest-nickname-input"
                type="text"
                maxLength={40}
                className="search-input"
                style={{ width: '100%', minWidth: 0 }}
                placeholder="Contoh: Tamu Pianis"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
            </div>

            <button
              type="submit"
              id="auth-modal-guest-btn"
              className="btn btn-emerald"
              style={{ width: '100%', marginTop: 4 }}
            >
              <UserCheck size={16} />
              <span>Lanjut sebagai Tamu Lokal</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
