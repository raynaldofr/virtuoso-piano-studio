import React from 'react';
import {
  Award,
  Clock,
  Flame,
  KeyRound,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Star,
  UserCheck,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ActivePinSession,
  LessonProgressRecord,
  PracticeSessionRecord,
  UserProfile,
} from '../types/music';
import { CURRICULUM_LEVELS, getLessonsByLevel } from '../data/curriculum';
import { formatDuration, getRankFromXp } from '../audio/noteUtils';

interface ProfileViewProps {
  user: User | null;
  pinSession: ActivePinSession | null;
  isPinUser: boolean;
  isSuperAdmin: boolean;
  pendingPinCount: number;
  isGuest: boolean;
  guestName: string;
  profile: UserProfile | null;
  firebaseReady: boolean;
  progressMap: Record<string, LessonProgressRecord>;
  sessions: PracticeSessionRecord[];
  micSensitivity: number;
  onChangeMicSensitivity: (val: number) => void;
  onLoginGoogle: () => void;
  onOpenAuthModal: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  onResetGuest: () => void;
  onOpenSetupGuide: () => void;
}

function formatJoinDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  pinSession,
  isPinUser,
  isSuperAdmin,
  pendingPinCount,
  isGuest,
  guestName,
  profile,
  firebaseReady,
  progressMap,
  sessions,
  micSensitivity,
  onChangeMicSensitivity,
  onLoginGoogle,
  onOpenAuthModal,
  onOpenAdmin,
  onLogout,
  onResetGuest,
  onOpenSetupGuide,
}) => {
  const xp = profile?.xp ?? Object.values(progressMap).reduce((s, p) => s + p.stars * 45, 0);
  const rank = getRankFromXp(xp);
  const totalStars = Object.values(progressMap).reduce((s, p) => s + p.stars, 0);

  return (
    <div>
      <div className="section-header-row">
        <div>
          <h1 className="section-heading" style={{ fontSize: '1.85rem' }}>
            Profil Pianis & Riwayat Latihan
          </h1>
          <p className="section-sub">
            {user
              ? 'Semua progres level, bintang lagu, dan riwayat sesi Anda tersinkron di akun Google.'
              : isPinUser
                ? 'Akun Nama + PIN Anda aktif dan terverifikasi — semua progres tersimpan permanen di cloud.'
                : isGuest
                  ? 'Anda sedang berada di Mode Tamu lokal — progres hanya tersimpan di perangkat ini.'
                  : 'Masuk dengan Akun Nama + PIN (tanpa Gmail) atau Google (Gmail) agar progres tersimpan permanen di cloud.'}
          </p>
        </div>
      </div>

      <div className="profile-grid">
        {/* Left: Account & Settings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="studio-card">
            {user ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Pianis'}
                      style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      className="user-avatar"
                      style={{ width: 54, height: 54, fontSize: '1.2rem' }}
                    >
                      {(user.displayName || 'P')[0]}
                    </div>
                  )}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{profile?.displayName || user.displayName}</span>
                      {isSuperAdmin && <span className="pill-role-tag admin">Super Admin</span>}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                      {user.email}
                    </div>
                    {profile?.createdAt && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                        Bergabung: {formatJoinDate(profile.createdAt)}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    marginBottom: 16,
                  }}
                >
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{xp}</div>
                    <div className="summary-stat-lbl">Total XP</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{profile?.streakDays ?? 0}</div>
                    <div className="summary-stat-lbl">Hari Streak</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{totalStars}</div>
                    <div className="summary-stat-lbl">Bintang ★</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      id="profile-open-admin-btn"
                      className="btn btn-accent"
                      style={{ width: '100%' }}
                      onClick={onOpenAdmin}
                    >
                      <ShieldCheck size={16} />
                      <span>
                        Buka Panel Super Admin
                        {pendingPinCount > 0 ? ` (${pendingPinCount} Pengajuan Baru)` : ''}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    id="profile-logout-btn"
                    className="btn btn-secondary"
                    style={{ width: '100%' }}
                    onClick={onLogout}
                  >
                    <LogOut size={15} />
                    <span>Keluar dari Akun Google</span>
                  </button>
                </div>
              </div>
            ) : isPinUser && pinSession ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                  <div
                    className="user-avatar"
                    style={{
                      width: 54,
                      height: 54,
                      fontSize: '1.2rem',
                      background: 'var(--accent-brass-soft)',
                      color: 'var(--accent-brass)',
                    }}
                  >
                    <KeyRound size={24} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1.08rem' }}>
                      {profile?.displayName || pinSession.displayName}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--accent-brass)', fontWeight: 600 }}>
                      Akun Nama + PIN (@{pinSession.usernameKey}) · Cloud Aktif
                    </div>
                    {profile?.createdAt && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                        Bergabung: {formatJoinDate(profile.createdAt)}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    marginBottom: 16,
                  }}
                >
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{xp}</div>
                    <div className="summary-stat-lbl">Total XP</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{profile?.streakDays ?? 0}</div>
                    <div className="summary-stat-lbl">Hari Streak</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{totalStars}</div>
                    <div className="summary-stat-lbl">Bintang ★</div>
                  </div>
                </div>

                <button
                  type="button"
                  id="profile-pin-logout-btn"
                  className="btn btn-secondary"
                  style={{ width: '100%' }}
                  onClick={onLogout}
                >
                  <LogOut size={15} />
                  <span>Keluar dari Akun PIN</span>
                </button>
              </div>
            ) : isGuest ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                  <div
                    className="user-avatar"
                    style={{
                      width: 54,
                      height: 54,
                      fontSize: '1.2rem',
                      background: 'var(--hand-right-soft)',
                      color: 'var(--hand-right)',
                    }}
                  >
                    <UserCheck size={24} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1.08rem' }}>{guestName}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--hand-right)', fontWeight: 600 }}>
                      Mode Tamu (Lokal) · Hanya di Perangkat Ini
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    marginBottom: 16,
                  }}
                >
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{xp}</div>
                    <div className="summary-stat-lbl">Total XP</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{profile?.streakDays ?? 0}</div>
                    <div className="summary-stat-lbl">Hari Streak</div>
                  </div>
                  <div className="summary-stat-box">
                    <div className="summary-stat-val">{totalStars}</div>
                    <div className="summary-stat-lbl">Bintang ★</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={onOpenAuthModal}
                  >
                    <KeyRound size={15} />
                    <span>Buat / Masuk Akun Nama + PIN (Cloud)</span>
                  </button>
                  <button
                    type="button"
                    id="profile-upgrade-google-btn"
                    className="btn btn-secondary"
                    onClick={onLoginGoogle}
                  >
                    <LogIn size={15} />
                    <span>Masuk dengan Google (Gmail)</span>
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flex: 1 }}
                      onClick={onResetGuest}
                    >
                      <RotateCcw size={14} />
                      <span>Reset Tamu</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flex: 1 }}
                      onClick={onLogout}
                    >
                      <LogOut size={14} />
                      <span>Keluar Tamu</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <Award size={22} color="var(--accent-brass)" />
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Masuk untuk Menyimpan Progres</h2>
                </div>
                <p
                  style={{
                    margin: '0 0 16px',
                    fontSize: '0.88rem',
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.55,
                  }}
                >
                  Pilih <strong>Akun Nama + PIN</strong> (tanpa Gmail, perlu approval Admin) atau{' '}
                  <strong>Google (Gmail)</strong> agar progres latihan tersimpan permanen di cloud
                  dan bisa dibuka dari HP, iPad, maupun laptop.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <button
                    type="button"
                    id="profile-pin-signin-btn"
                    className="btn btn-primary"
                    onClick={onOpenAuthModal}
                  >
                    <KeyRound size={16} />
                    <span>Masuk / Daftar Nama + PIN (Tanpa Gmail)</span>
                  </button>
                  <button
                    type="button"
                    id="profile-google-signin-btn"
                    className="btn btn-secondary"
                    onClick={onLoginGoogle}
                  >
                    <LogIn size={16} />
                    <span>Masuk dengan Google (Gmail)</span>
                  </button>
                  {!firebaseReady && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={onOpenSetupGuide}
                    >
                      Lihat panduan aktivasi Database Cloud
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Acoustic Sensitivity Settings */}
          <section className="studio-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Sliders size={16} color="var(--accent-brass)" />
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Pengaturan Mikrofon Piano</h2>
            </div>

            <label
              htmlFor="profile-mic-sensitivity"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.85rem',
                marginBottom: 8,
              }}
            >
              <span>Sensitivitas Deteksi Nada</span>
              <strong className="mono">{Math.round(micSensitivity * 100)}%</strong>
            </label>
            <input
              id="profile-mic-sensitivity"
              type="range"
              min={0.4}
              max={2.0}
              step={0.05}
              value={micSensitivity}
              onChange={(e) => onChangeMicSensitivity(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--accent-brass)' }}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.75rem',
                color: 'var(--ink-muted)',
                marginTop: 4,
              }}
            >
              <span>Ruangan Ramai</span>
              <span>Normal</span>
              <span>Piano Pelan / Jauh</span>
            </div>
          </section>
        </div>

        {/* Right: Level Mastery + Practice Session History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="studio-card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Penguasaan per Level</h2>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: 'var(--accent-brass)',
                }}
              >
                <Flame size={15} />
                {rank.title}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {CURRICULUM_LEVELS.map((lvl) => {
                const items = getLessonsByLevel(lvl.levelNumber);
                const done = items.filter((l) => progressMap[l.id]?.completed).length;
                const pct = Math.round((done / Math.max(1, items.length)) * 100);
                return (
                  <div key={lvl.levelNumber}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.84rem',
                        marginBottom: 5,
                      }}
                    >
                      <span>
                        <strong>Level {lvl.levelNumber}</strong> · {lvl.title}
                      </span>
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        {done}/{items.length} ({pct}%)
                      </span>
                    </div>
                    <div
                      style={{
                        height: 8,
                        borderRadius: 999,
                        background: 'var(--bg-surface-subtle)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${pct}%`,
                          background: pct === 100 ? 'var(--hand-right)' : 'var(--accent-brass)',
                          borderRadius: 999,
                          transition: 'width 300ms ease',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="studio-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Clock size={16} color="var(--ink-secondary)" />
              <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Riwayat Sesi Latihan Terbaru</h2>
            </div>

            {sessions.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
                Belum ada riwayat sesi tersimpan. Selesaikan satu pelajaran atau lagu untuk melihat
                catatan akurasi Anda di sini.
              </p>
            ) : (
              <div className="session-list">
                {sessions.slice(0, 12).map((s, idx) => (
                  <div key={s.id || `${s.playedAt}-${idx}`} className="session-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{s.lessonTitle}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                        Level {s.levelNumber} · Tempo {s.tempoPercent}% ·{' '}
                        {s.inputMode === 'mic'
                          ? 'Mic Live'
                          : s.inputMode === 'midi'
                            ? 'MIDI'
                            : 'Layar'}{' '}
                        · {formatDuration(s.durationSec)}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                        {s.accuracy}% · {s.score} pts
                      </div>
                      <div className="stars-row" style={{ justifyContent: 'flex-end', marginTop: 2 }}>
                        {[1, 2, 3].map((i) => (
                          <Star
                            key={i}
                            size={12}
                            fill={i <= s.stars ? '#d99b38' : 'transparent'}
                            color={i <= s.stars ? '#b87b22' : '#c6bdb2'}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
