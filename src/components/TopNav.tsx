import React from 'react';
import {
  BookOpen,
  Download,
  KeyRound,
  LogIn,
  Music,
  Radio,
  ShieldCheck,
  Sliders,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { AppTab, UserProfile } from '../types/music';
import { User } from 'firebase/auth';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  isPinUser: boolean;
  isSuperAdmin: boolean;
  pendingPinCount: number;
  isGuest: boolean;
  guestName: string;
  profile: UserProfile | null;
  isInstalled: boolean;
  onOpenAuthModal: () => void;
  onOpenCalibration: () => void;
  onOpenInstall: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onSelectTab,
  user,
  isPinUser,
  isSuperAdmin,
  pendingPinCount,
  isGuest,
  guestName,
  profile,
  isInstalled,
  onOpenAuthModal,
  onOpenCalibration,
  onOpenInstall,
}) => {
  const displayName = profile?.displayName || user?.displayName || guestName || 'Akun';
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="top-nav">
      <div className="top-nav-inner">
        <button
          type="button"
          id="nav-brand-btn"
          className="brand-mark"
          onClick={() => onSelectTab('journey')}
        >
          <img
            src="/icons/icon-192.png"
            alt="Virtuoso Piano Studio"
            className="brand-icon"
          />
          <div>
            <div className="brand-title">Virtuoso Piano</div>
            <div className="brand-subtitle">Deteksi Nada Live · Kurikulum Bertahap</div>
          </div>
        </button>

        <nav className="nav-tabs" aria-label="Navigasi utama">
          <button
            type="button"
            id="nav-tab-journey"
            className={`nav-tab ${activeTab === 'journey' ? 'active' : ''}`}
            onClick={() => onSelectTab('journey')}
          >
            <BookOpen size={15} />
            <span>Kurikulum</span>
          </button>
          <button
            type="button"
            id="nav-tab-songs"
            className={`nav-tab ${activeTab === 'songs' ? 'active' : ''}`}
            onClick={() => onSelectTab('songs')}
          >
            <Music size={15} />
            <span>Lagu Terpandu</span>
          </button>
          <button
            type="button"
            id="nav-tab-studio"
            className={`nav-tab ${activeTab === 'studio' ? 'active' : ''}`}
            onClick={() => onSelectTab('studio')}
          >
            <Radio size={15} />
            <span>Studio Live</span>
          </button>
          <button
            type="button"
            id="nav-tab-profile"
            className={`nav-tab ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => onSelectTab('profile')}
          >
            <UserIcon size={15} />
            <span>Progres</span>
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              id="nav-tab-admin"
              className={`nav-tab admin-tab ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => onSelectTab('admin')}
            >
              <ShieldCheck size={15} />
              <span>Admin</span>
              {pendingPinCount > 0 && (
                <span className="admin-nav-badge" aria-label={`${pendingPinCount} pengajuan baru`}>
                  {pendingPinCount}
                </span>
              )}
            </button>
          )}
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            id="nav-calibrate-btn"
            className="btn btn-secondary btn-sm"
            onClick={onOpenCalibration}
            title="Kalibrasi mikrofon piano live"
          >
            <Sliders size={14} />
            <span className="hide-xs">Cek Mic</span>
          </button>

          {!isInstalled && (
            <button
              type="button"
              id="nav-install-pwa-btn"
              className="btn btn-secondary btn-sm"
              onClick={onOpenInstall}
              title="Install ke HP, Tablet, atau Desktop"
            >
              <Download size={14} />
              <span>Install</span>
            </button>
          )}

          {user ? (
            <button
              type="button"
              id="nav-user-profile-btn"
              className="user-pill"
              onClick={() => onSelectTab('profile')}
            >
              {user.photoURL ? (
                <img src={user.photoURL} alt={displayName} className="user-avatar" />
              ) : (
                <span className="user-avatar">{initials || 'P'}</span>
              )}
              <span>{displayName.split(' ')[0]}</span>
              {isSuperAdmin && (
                <span className="pill-role-tag admin">Admin</span>
              )}
            </button>
          ) : isPinUser ? (
            <button
              type="button"
              id="nav-pin-profile-btn"
              className="user-pill"
              onClick={() => onSelectTab('profile')}
              title="Akun Nama + PIN aktif · Progres tersimpan di cloud"
            >
              <span
                className="user-avatar"
                style={{ background: 'var(--accent-brass-soft)', color: 'var(--accent-brass)' }}
              >
                <KeyRound size={14} />
              </span>
              <span>{displayName.split(' ')[0]}</span>
              <span className="pill-role-tag pin">PIN</span>
            </button>
          ) : isGuest ? (
            <button
              type="button"
              id="nav-guest-profile-btn"
              className="user-pill"
              onClick={() => onSelectTab('profile')}
              title="Mode Tamu aktif (klik untuk lihat profil atau pindah ke Akun PIN/Gmail)"
            >
              <span
                className="user-avatar"
                style={{ background: 'var(--hand-right-soft)', color: 'var(--hand-right)' }}
              >
                <UserCheck size={14} />
              </span>
              <span>{guestName.split(' ')[0]}</span>
              <span className="pill-role-tag">Tamu</span>
            </button>
          ) : (
            <button
              type="button"
              id="nav-login-btn"
              className="btn btn-primary btn-sm"
              onClick={onOpenAuthModal}
            >
              <LogIn size={14} />
              <span>Masuk / Daftar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
