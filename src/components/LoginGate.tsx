import React, { useState } from 'react';
import { LogIn } from 'lucide-react';
import { FREE_SECONDS_PER_DAY, isTrialBuild } from '../pro/config';

interface LoginGateProps {
  error: string | null;
  onLoginGoogle: () => Promise<unknown>;
  onTryWithoutLogin: () => void;
}

/** First screen of the installed app: Google sign-in is required to use it. */
export const LoginGate: React.FC<LoginGateProps> = ({ error, onLoginGoogle, onTryWithoutLogin }) => {
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    setBusy(true);
    try {
      await onLoginGoogle();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-gate">
      <img src="/icons/icon-192.png" alt="" width={96} height={96} />
      <h1>Virtuoso Piano</h1>
      <p>
        Belajar piano dengan deteksi nada langsung. Gratis {Math.round(FREE_SECONDS_PER_DAY / 60)}{' '}
        menit setiap hari, tanpa batas dengan PRO.
      </p>
      {error && (
        <div role="alert" className="alert-banner warning">
          {error}
        </div>
      )}
      <button
        type="button"
        id="gate-google-btn"
        className="btn btn-primary"
        disabled={busy}
        onClick={handleLogin}
      >
        <LogIn size={16} />
        <span>{busy ? 'Membuka Google...' : 'Masuk dengan Google (Gmail)'}</span>
      </button>
      {isTrialBuild && (
        <button type="button" id="gate-trial-btn" className="btn btn-secondary" onClick={onTryWithoutLogin}>
          Coba tanpa login (versi uji)
        </button>
      )}
    </main>
  );
};
