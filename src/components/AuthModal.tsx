import React, { useState } from 'react';
import { Cloud, LogIn, UserCheck, X } from 'lucide-react';

interface AuthModalProps {
  open: boolean;
  onLoginGoogle: () => Promise<void>;
  onLoginGuest: (nickname: string) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onLoginGoogle,
  onLoginGuest,
  onClose,
}) => {
  const [guestName, setGuestName] = useState('Tamu Pianis');
  const [busyGoogle, setBusyGoogle] = useState(false);

  if (!open) return null;

  const handleGoogle = async () => {
    setBusyGoogle(true);
    try {
      await onLoginGoogle();
      onClose();
    } finally {
      setBusyGoogle(false);
    }
  };

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLoginGuest(guestName.trim() || 'Tamu Pianis');
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="modal-card" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <div>
            <div className="hero-kicker">Pilih Cara Masuk</div>
            <h2 id="auth-modal-title" className="modal-title" style={{ marginTop: 4 }}>
              Masuk ke Virtuoso Piano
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

        {/* Option 1: Google Sign-In */}
        <div
          style={{
            padding: 16,
            borderRadius: 14,
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Cloud size={16} color="var(--accent-brass)" />
            <strong style={{ fontSize: '0.94rem' }}>Masuk dengan Google (Gmail)</strong>
          </div>
          <p
            style={{
              margin: '0 0 12px',
              fontSize: '0.83rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.5,
            }}
          >
            Progres level, skor lagu, XP, dan riwayat latihan tersimpan di cloud dan otomatis
            sinkron di HP, tablet, dan laptop.
          </p>
          <button
            type="button"
            id="auth-modal-google-btn"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busyGoogle}
            onClick={handleGoogle}
          >
            <LogIn size={16} />
            <span>{busyGoogle ? 'Membuka Google Sign-In...' : 'Masuk dengan Google (Gmail)'}</span>
          </button>
        </div>

        {/* Option 2: Guest Login (No Gmail needed) */}
        <form
          onSubmit={handleGuestSubmit}
          style={{
            padding: 16,
            borderRadius: 14,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <UserCheck size={16} color="var(--hand-right)" />
            <strong style={{ fontSize: '0.94rem' }}>Masuk sebagai Tamu (Guest)</strong>
          </div>
          <p
            style={{
              margin: '0 0 12px',
              fontSize: '0.83rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.5,
            }}
          >
            Langsung latihan tanpa login Gmail. Progres, bintang, dan level terbuka tetap disimpan
            di perangkat ini.
          </p>

          <label
            htmlFor="guest-nickname-input"
            style={{
              display: 'block',
              fontSize: '0.78rem',
              fontWeight: 600,
              color: 'var(--ink-secondary)',
              marginBottom: 5,
            }}
          >
            Nama Panggilan (Opsional)
          </label>
          <input
            id="guest-nickname-input"
            type="text"
            maxLength={40}
            className="search-input"
            style={{ width: '100%', minWidth: 0, marginBottom: 10 }}
            placeholder="Contoh: Tamu Pianis"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />

          <button
            type="submit"
            id="auth-modal-guest-btn"
            className="btn btn-emerald"
            style={{ width: '100%' }}
          >
            <UserCheck size={16} />
            <span>Lanjut sebagai Tamu (Tanpa Gmail)</span>
          </button>
        </form>
      </div>
    </div>
  );
};
