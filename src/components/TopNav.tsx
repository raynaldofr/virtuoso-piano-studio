import React from 'react';
import {
  BookOpen,
  Download,
  LogIn,
  Music,
  Radio,
  Sliders,
  User as UserIcon,
} from 'lucide-react';
import { AppTab, UserProfile } from '../types/music';
import { User } from 'firebase/auth';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  profile: UserProfile | null;
  isInstalled: boolean;
  onLoginClick: () => void;
  onOpenCalibration: () => void;
  onOpenInstall: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onSelectTab,
  user,
  profile,
  isInstalled,
  onLoginClick,
  onOpenCalibration,
  onOpenInstall,
}) => {
  const displayName = profile?.displayName || user?.displayName || 'Akun';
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
            </button>
          ) : (
            <button
              type="button"
              id="nav-google-login-btn"
              className="btn btn-primary btn-sm"
              onClick={onLoginClick}
            >
              <LogIn size={14} />
              <span>Masuk Google</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
