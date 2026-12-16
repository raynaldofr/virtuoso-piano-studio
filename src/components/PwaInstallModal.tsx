import React from 'react';
import { Download, Monitor, Smartphone, Tablet, X } from 'lucide-react';

interface PwaInstallModalProps {
  open: boolean;
  canNativeInstall: boolean;
  isIos: boolean;
  onTriggerInstall: () => Promise<boolean>;
  onClose: () => void;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  open,
  canNativeInstall,
  isIos,
  onTriggerInstall,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pwa-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <div className="hero-kicker">HP · Tablet · Web Desktop</div>
            <h2 id="pwa-modal-title" className="modal-title" style={{ marginTop: 4 }}>
              Install Virtuoso Piano Studio
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 16px', fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          Install aplikasi ini langsung ke layar utama HP, iPad/tablet, atau komputer Anda agar
          tampil layar penuh (fullscreen) tanpa address bar saat diletakkan di atas piano.
        </p>

        {canNativeInstall ? (
          <button
            type="button"
            id="pwa-confirm-install-btn"
            className="btn btn-primary"
            style={{ width: '100%', marginBottom: 16 }}
            onClick={async () => {
              const accepted = await onTriggerInstall();
              if (accepted) onClose();
            }}
          >
            <Download size={16} />
            <span>Install ke Perangkat Sekarang</span>
          </button>
        ) : null}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="session-row" style={{ alignItems: 'flex-start' }}>
            <Smartphone size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
              <strong>Android (Chrome / Edge):</strong> Ketuk menu <strong>⋮</strong> di pojok kanan
              atas browser, lalu pilih <strong>Install app</strong> atau{' '}
              <strong>Tambahkan ke layar utama</strong>.
            </div>
          </div>

          <div
            className="session-row"
            style={{
              alignItems: 'flex-start',
              borderColor: isIos ? 'var(--accent-brass)' : undefined,
            }}
          >
            <Tablet size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
              <strong>iPhone & iPad (Safari):</strong> Ketuk ikon <strong>Share (Bagikan)</strong>{' '}
              di bilah Safari, gulir ke bawah, lalu ketuk <strong>Add to Home Screen</strong>.
            </div>
          </div>

          <div className="session-row" style={{ alignItems: 'flex-start' }}>
            <Monitor size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
              <strong>Komputer / Laptop (Chrome / Edge):</strong> Klik ikon{' '}
              <strong>Install</strong> di sisi kanan kolom alamat browser.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
