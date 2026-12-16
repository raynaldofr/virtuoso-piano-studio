import React from 'react';
import { ExternalLink, X } from 'lucide-react';

interface FirebaseSetupModalProps {
  open: boolean;
  onClose: () => void;
}

export const FirebaseSetupModal: React.FC<FirebaseSetupModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="setup-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <div className="hero-kicker">Aktivasi Login Gmail & Cloud Sync</div>
            <h2 id="setup-modal-title" className="modal-title" style={{ marginTop: 4 }}>
              Hubungkan Akun Google Anda
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          Seluruh sistem Login Google dan penyimpanan progres per pengguna sudah siap di dalam
          kode. Untuk mengaktifkannya memakai akun Google Anda (mis.{' '}
          <code>reimundoraynaldo@gmail.com</code>):
        </p>

        <ol className="tips-list" style={{ marginTop: 8 }}>
          <li>
            Buka{' '}
            <a
              href="https://console.firebase.google.com/?utm_source=antigravity"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--accent-brass)', fontWeight: 600 }}
            >
              Firebase Console <ExternalLink size={12} style={{ display: 'inline' }} />
            </a>{' '}
            → Buat project → aktifkan <strong>Authentication (Google Sign-In)</strong> dan{' '}
            <strong>Cloud Firestore</strong>.
          </li>
          <li>
            Daftarkan <strong>Web App</strong>, lalu salin konfigurasi SDK ke file{' '}
            <code>firebase-applet-config.json</code> (atau environment variables{' '}
            <code>VITE_FIREBASE_*</code>).
          </li>
          <li>
            Terapkan file <code>firestore.rules</code> yang sudah tersedia di repositori ini, lalu
            deploy ke hosting HTTPS (Cloud Run / Firebase Hosting / Vercel) agar mikrofon & install
            HP bekerja penuh.
          </li>
        </ol>

        <pre className="code-block">
{`// firebase-applet-config.json
{
  "apiKey": "AIza...",
  "authDomain": "project-anda.firebaseapp.com",
  "projectId": "project-anda",
  "storageBucket": "project-anda.firebasestorage.app",
  "messagingSenderId": "1234567890",
  "appId": "1:1234567890:web:abcdef",
  "firestoreDatabaseId": "(default)"
}`}
        </pre>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Mengerti, Lanjut Latihan
          </button>
        </div>
      </div>
    </div>
  );
};
