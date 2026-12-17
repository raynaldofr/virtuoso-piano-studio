import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  Flame,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminUserOverview,
  PinAccountRecord,
} from '../types/music';
import {
  approvePinAccount,
  declinePinAccount,
  fetchAdminAllUsersOverview,
  resetPinAccountPin,
} from '../firebase/adminService';
import { ALL_PLAYABLE_LESSONS, CURRICULUM_LEVELS, getLessonsByLevel } from '../data/curriculum';
import { formatDuration, getRankFromXp } from '../audio/noteUtils';

interface AdminViewProps {
  adminEmail: string;
  pinAccounts: PinAccountRecord[];
}

type AdminSubTab = 'requests' | 'users';
type UserTypeFilter = 'all' | 'pin' | 'gmail';

function formatDateTimeId(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnlyId(iso?: string): string {
  if (!iso) return 'Belum latihan';
  const normalized = iso.length === 10 ? `${iso}T00:00:00` : iso;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const LESSON_TITLE_MAP = new Map(ALL_PLAYABLE_LESSONS.map((l) => [l.id, l.title]));

export const AdminView: React.FC<AdminViewProps> = ({ adminEmail, pinAccounts }) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('requests');
  const [users, setUsers] = useState<AdminUserOverview[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [declineNotes, setDeclineNotes] = useState<Record<string, string>>({});

  // User list filters & detail modal
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<UserTypeFilter>('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserOverview | null>(null);

  // Reset PIN inline modal state
  const [resetTarget, setResetTarget] = useState<PinAccountRecord | null>(null);
  const [resetNewPin, setResetNewPin] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 4500);
  };

  const loadAllUsers = useCallback(async () => {
    setLoadingUsers(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminAllUsersOverview();
      setUsers(data);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : String(err);
      if (text.includes('permission-denied') || text.includes('Missing or insufficient permissions')) {
        setErrorMsg(
          'Izin Super Admin belum aktif di Firestore Rules Firebase Console. Tempelkan HANYA blok "// --- BEGIN VIRTUOSO PIANO STUDIO RULES ---" sampai "// --- END VIRTUOSO PIANO STUDIO RULES ---" di atas default deny tanpa menghapus aturan /artifacts/... yang sudah ada, lalu klik Publish.'
        );
      } else {
        setErrorMsg(`Gagal memuat daftar user: ${text}`);
      }
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    void loadAllUsers();
  }, [loadAllUsers, pinAccounts.length]);

  const pendingRequests = useMemo(
    () => pinAccounts.filter((a) => a.status === 'pending'),
    [pinAccounts]
  );

  const declinedRequests = useMemo(
    () => pinAccounts.filter((a) => a.status === 'declined'),
    [pinAccounts]
  );

  const pinAccountByUsername = useMemo(
    () => new Map(pinAccounts.map((a) => [a.usernameKey, a])),
    [pinAccounts]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (typeFilter !== 'all' && u.accountType !== typeFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.identifier.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, typeFilter, users]);

  const totalCurriculumCount = useMemo(
    () => CURRICULUM_LEVELS.reduce((sum, lvl) => sum + getLessonsByLevel(lvl.levelNumber).length, 0),
    []
  );

  const kpis = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === 'active' || u.status === 'approved').length;
    const totalLessonsDone = users.reduce((sum, u) => sum + u.completedLessonsCount, 0);
    const totalSessions = users.reduce((sum, u) => sum + u.totalSessionsCount, 0);
    return {
      pending: pendingRequests.length,
      activeUsers,
      totalLessonsDone,
      totalSessions,
    };
  }, [pendingRequests.length, users]);

  const handleApprove = async (account: PinAccountRecord) => {
    setBusyKey(account.usernameKey);
    setErrorMsg(null);
    try {
      await approvePinAccount(account, adminEmail);
      showToast(`Akun "${account.displayName}" (@${account.usernameKey}) berhasil disetujui!`);
      await loadAllUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyetujui akun.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDecline = async (account: PinAccountRecord, customNote?: string) => {
    setBusyKey(account.usernameKey);
    setErrorMsg(null);
    try {
      const note = customNote ?? declineNotes[account.usernameKey] ?? '';
      await declinePinAccount(account, adminEmail, note);
      showToast(`Akun "${account.displayName}" ditolak / dinonaktifkan.`);
      setDeclineNotes((prev) => ({ ...prev, [account.usernameKey]: '' }));
      await loadAllUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menolak akun.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusyKey(resetTarget.usernameKey);
    setErrorMsg(null);
    try {
      await resetPinAccountPin(resetTarget, resetNewPin, adminEmail);
      showToast(`PIN untuk "${resetTarget.displayName}" berhasil diperbarui tanpa menghapus progres.`);
      setResetTarget(null);
      setResetNewPin('');
      await loadAllUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal reset PIN.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div id="super-admin-view">
      {/* Header */}
      <div className="section-header-row" style={{ marginBottom: 18 }}>
        <div>
          <div className="hero-kicker" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} />
            <span>Panel Super Admin · {adminEmail}</span>
          </div>
          <h1 className="section-heading" style={{ fontSize: '1.85rem', marginTop: 4 }}>
            Persetujuan Akun & Monitoring Progres User
          </h1>
          <p className="section-sub">
            Tinjau pengajuan akun Nama + PIN (tanpa Gmail), setujui atau tolak akses, serta pantau
            tanggal bergabung dan perkembangan latihan setiap siswa/user.
          </p>
        </div>

        <button
          type="button"
          id="admin-refresh-btn"
          className="btn btn-secondary btn-sm"
          onClick={() => void loadAllUsers()}
          disabled={loadingUsers}
        >
          <RefreshCw size={14} className={loadingUsers ? 'spin-icon' : ''} />
          <span>{loadingUsers ? 'Memuat...' : 'Muat Ulang Data'}</span>
        </button>
      </div>

      {/* Alerts / Toasts */}
      {toastMsg && (
        <div className="alert-banner success" role="status" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setToastMsg(null)}
            aria-label="Tutup"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="alert-banner warning" role="alert" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setErrorMsg(null)}
            aria-label="Tutup"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="admin-kpi-grid">
        <div className={`admin-kpi-card ${kpis.pending > 0 ? 'highlight' : ''}`}>
          <div className="admin-kpi-top">
            <span>Menunggu Approval</span>
            <Clock size={16} color={kpis.pending > 0 ? '#b87b22' : 'var(--ink-muted)'} />
          </div>
          <div className="admin-kpi-val">{kpis.pending}</div>
          <div className="admin-kpi-sub">Pengajuan akun Nama + PIN baru</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-top">
            <span>Total User Aktif</span>
            <Users size={16} color="var(--hand-right)" />
          </div>
          <div className="admin-kpi-val">{kpis.activeUsers}</div>
          <div className="admin-kpi-sub">Gabungan akun Gmail & PIN</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-top">
            <span>Materi Diselesaikan</span>
            <CheckCircle2 size={16} color="var(--accent-brass)" />
          </div>
          <div className="admin-kpi-val">{kpis.totalLessonsDone}</div>
          <div className="admin-kpi-sub">Akumulasi lulus semua user</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-top">
            <span>Total Sesi Latihan</span>
            <Flame size={16} color="var(--hand-left)" />
          </div>
          <div className="admin-kpi-val">{kpis.totalSessions}</div>
          <div className="admin-kpi-sub">Sesi terekam di database</div>
        </div>
      </div>

      {/* Admin Sub-Tabs */}
      <div className="admin-subtabs" role="tablist">
        <button
          type="button"
          id="admin-subtab-requests"
          role="tab"
          aria-selected={subTab === 'requests'}
          className={`filter-chip ${subTab === 'requests' ? 'active' : ''}`}
          onClick={() => setSubTab('requests')}
        >
          <UserCheck size={14} />
          <span>Pengajuan Akun Baru</span>
          {pendingRequests.length > 0 && (
            <span className="admin-nav-badge">{pendingRequests.length}</span>
          )}
        </button>

        <button
          type="button"
          id="admin-subtab-users"
          role="tab"
          aria-selected={subTab === 'users'}
          className={`filter-chip ${subTab === 'users' ? 'active' : ''}`}
          onClick={() => setSubTab('users')}
        >
          <Users size={14} />
          <span>Daftar User & Progres ({users.length})</span>
        </button>
      </div>

      {/* SECTION 1: Pending & Declined Account Requests */}
      {subTab === 'requests' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="studio-card">
            <div className="section-header-row" style={{ marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.12rem' }}>
                  Antrean Pengajuan Akun Nama + PIN ({pendingRequests.length})
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                  Akun baru tidak bisa masuk sebelum Anda klik <strong>Approve</strong>.
                </p>
              </div>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="admin-empty-box">
                <CheckCircle2 size={24} color="var(--hand-right)" />
                <div>
                  <strong>Tidak ada pengajuan baru saat ini.</strong>
                  <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                    Ketika ada siswa/user mendaftar lewat menu Nama + PIN, pengajuan akan langsung
                    muncul otomatis di sini secara real-time.
                  </p>
                </div>
              </div>
            ) : (
              <div className="admin-request-list">
                {pendingRequests.map((acc) => {
                  const isBusy = busyKey === acc.usernameKey;
                  return (
                    <div key={acc.usernameKey} className="admin-request-card">
                      <div className="admin-request-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '1.02rem' }}>{acc.displayName}</strong>
                          <span className="mono admin-id-pill">@{acc.usernameKey}</span>
                          <span className="status-badge pending">Menunggu Approval</span>
                        </div>
                        <div className="admin-request-meta">
                          <Calendar size={13} />
                          <span>Diajukan pada: {formatDateTimeId(acc.createdAt)}</span>
                        </div>
                        <input
                          type="text"
                          className="search-input"
                          style={{ width: '100%', maxWidth: 360, marginTop: 8, padding: '6px 10px', fontSize: '0.8rem' }}
                          placeholder="Catatan opsional jika menolak (contoh: Gunakan nama lengkap)"
                          value={declineNotes[acc.usernameKey] || ''}
                          onChange={(e) =>
                            setDeclineNotes((prev) => ({
                              ...prev,
                              [acc.usernameKey]: e.target.value,
                            }))
                          }
                        />
                      </div>

                      <div className="admin-request-actions">
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          disabled={isBusy}
                          onClick={() => void handleApprove(acc)}
                        >
                          <Check size={15} />
                          <span>{isBusy ? 'Memproses...' : 'Approve'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          disabled={isBusy}
                          onClick={() => void handleDecline(acc)}
                        >
                          <XCircle size={15} />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Declined / Revoked History */}
          {declinedRequests.length > 0 && (
            <section className="studio-card">
              <h2 style={{ margin: '0 0 12px', fontSize: '1.04rem' }}>
                Riwayat Ditolak / Dinonaktifkan ({declinedRequests.length})
              </h2>
              <div className="admin-request-list">
                {declinedRequests.map((acc) => {
                  const isBusy = busyKey === acc.usernameKey;
                  return (
                    <div key={acc.usernameKey} className="admin-request-card muted">
                      <div className="admin-request-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong>{acc.displayName}</strong>
                          <span className="mono admin-id-pill">@{acc.usernameKey}</span>
                          <span className="status-badge declined">Ditolak / Nonaktif</span>
                        </div>
                        <div className="admin-request-meta">
                          <span>Daftar: {formatDateTimeId(acc.createdAt)}</span>
                          {acc.reviewedAt && <span>• Ditinjau: {formatDateTimeId(acc.reviewedAt)}</span>}
                        </div>
                        {acc.adminNote && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                            Catatan: {acc.adminNote}
                          </div>
                        )}
                      </div>
                      <div className="admin-request-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isBusy}
                          onClick={() => void handleApprove(acc)}
                        >
                          <Check size={14} />
                          <span>Setujui Ulang</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SECTION 2: All Registered Users (Gmail + Approved PIN) & Progress */}
      {subTab === 'users' && (
        <section className="studio-card">
          <div className="admin-users-toolbar">
            <div className="admin-search-wrap">
              <Search size={15} color="var(--ink-muted)" />
              <input
                type="search"
                className="admin-search-input"
                placeholder="Cari nama user, email, atau @username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`filter-chip ${typeFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTypeFilter('all')}
              >
                Semua ({users.length})
              </button>
              <button
                type="button"
                className={`filter-chip ${typeFilter === 'pin' ? 'active' : ''}`}
                onClick={() => setTypeFilter('pin')}
              >
                <KeyRound size={13} />
                <span>Akun PIN ({users.filter((u) => u.accountType === 'pin').length})</span>
              </button>
              <button
                type="button"
                className={`filter-chip ${typeFilter === 'gmail' ? 'active' : ''}`}
                onClick={() => setTypeFilter('gmail')}
              >
                <Cloud size={13} />
                <span>Gmail ({users.filter((u) => u.accountType === 'gmail').length})</span>
              </button>
            </div>
          </div>

          {loadingUsers ? (
            <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem', padding: '12px 0' }}>
              Memuat data seluruh user dan progres latihan...
            </p>
          ) : filteredUsers.length === 0 ? (
            <div className="admin-empty-box">
              <Users size={22} color="var(--ink-muted)" />
              <div>
                <strong>Belum ada user yang cocok dengan filter.</strong>
                <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  User Gmail yang login dan user Nama + PIN yang sudah Anda Approve akan tampil
                  lengkap di sini beserta tanggal join dan progresnya.
                </p>
              </div>
            </div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-users-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Tipe & Status</th>
                    <th>Tanggal Join</th>
                    <th>Progres Kurikulum</th>
                    <th>Statistik</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const pct = Math.min(
                      100,
                      Math.round((u.completedLessonsCount / Math.max(1, totalCurriculumCount)) * 100)
                    );
                    const pinAcc = u.usernameKey ? pinAccountByUsername.get(u.usernameKey) : undefined;
                    const isBusy = u.usernameKey ? busyKey === u.usernameKey : false;

                    return (
                      <tr key={u.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {u.photoURL ? (
                              <img
                                src={u.photoURL}
                                alt={u.displayName}
                                className="user-avatar"
                                style={{ width: 34, height: 34 }}
                              />
                            ) : (
                              <span
                                className="user-avatar"
                                style={{
                                  width: 34,
                                  height: 34,
                                  background:
                                    u.accountType === 'pin'
                                      ? 'var(--accent-brass-soft)'
                                      : 'var(--hand-left-soft)',
                                  color:
                                    u.accountType === 'pin'
                                      ? 'var(--accent-brass)'
                                      : 'var(--hand-left)',
                                }}
                              >
                                {u.accountType === 'pin' ? (
                                  <KeyRound size={15} />
                                ) : (
                                  u.displayName[0]?.toUpperCase() || 'U'
                                )}
                              </span>
                            )}
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                                {u.displayName}
                              </div>
                              <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                                {u.identifier}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                            <span className={`pill-role-tag ${u.accountType === 'pin' ? 'pin' : 'admin'}`}>
                              {u.accountType === 'pin' ? 'Akun PIN' : 'Gmail'}
                            </span>
                            <span
                              className={`status-badge ${
                                u.status === 'declined' ? 'declined' : 'approved'
                              }`}
                            >
                              {u.status === 'declined' ? 'Nonaktif' : 'Aktif'}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                            {formatDateOnlyId(u.joinedAt)}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                            Latihan: {formatDateOnlyId(u.lastPracticeDate)}
                          </div>
                        </td>

                        <td style={{ minWidth: 170 }}>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: '0.78rem',
                              marginBottom: 4,
                            }}
                          >
                            <strong>Level {u.unlockedLevel} / 6</strong>
                            <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                              {u.completedLessonsCount} lulus ({pct}%)
                            </span>
                          </div>
                          <div className="admin-progress-track">
                            <div
                              className="admin-progress-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>

                        <td>
                          <div className="mono" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                            {u.xp} XP · {u.totalStars} ★
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                            {u.totalSessionsCount} sesi · {u.streakDays} hari streak
                          </div>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setSelectedUser(u)}
                            >
                              <Eye size={13} />
                              <span>Detail</span>
                            </button>

                            {pinAcc && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setResetTarget(pinAcc);
                                    setResetNewPin('');
                                  }}
                                  title="Reset PIN jika user lupa"
                                >
                                  <KeyRound size={13} />
                                  <span>Reset PIN</span>
                                </button>
                                {pinAcc.status === 'approved' ? (
                                  <button
                                    type="button"
                                    className="btn btn-danger-outline btn-sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleDecline(pinAcc, 'Dinonaktifkan oleh Super Admin')
                                    }
                                  >
                                    Nonaktifkan
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-emerald btn-sm"
                                    disabled={isBusy}
                                    onClick={() => void handleApprove(pinAcc)}
                                  >
                                    Aktifkan
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* User Progress Detail Modal */}
      {selectedUser && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <div>
                <div className="hero-kicker">
                  Detail Progres User · {selectedUser.accountType === 'pin' ? 'Akun PIN' : 'Akun Gmail'}
                </div>
                <h2 className="modal-title" style={{ marginTop: 4 }}>
                  {selectedUser.displayName}
                </h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                  <span className="mono">{selectedUser.identifier}</span> · Bergabung:{' '}
                  <strong>{formatDateTimeId(selectedUser.joinedAt)}</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setSelectedUser(null)}
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="summary-stats-grid" style={{ marginBottom: 16 }}>
              <div className="summary-stat-box">
                <div className="summary-stat-val">Level {selectedUser.unlockedLevel}</div>
                <div className="summary-stat-lbl">{getRankFromXp(selectedUser.xp).title}</div>
              </div>
              <div className="summary-stat-box">
                <div className="summary-stat-val">{selectedUser.xp} XP</div>
                <div className="summary-stat-lbl">{selectedUser.totalStars} Bintang ★</div>
              </div>
              <div className="summary-stat-box">
                <div className="summary-stat-val">{selectedUser.completedLessonsCount}</div>
                <div className="summary-stat-lbl">Pelajaran Lulus</div>
              </div>
            </div>

            {/* Per-level breakdown */}
            <h3 style={{ fontSize: '0.94rem', margin: '0 0 10px' }}>Progres per Level Kurikulum</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
              {CURRICULUM_LEVELS.map((lvl) => {
                const items = getLessonsByLevel(lvl.levelNumber);
                const done = items.filter((l) => selectedUser.progressMap[l.id]?.completed).length;
                const pct = Math.round((done / Math.max(1, items.length)) * 100);
                return (
                  <div key={lvl.levelNumber}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem',
                        marginBottom: 3,
                      }}
                    >
                      <span>
                        <strong>Level {lvl.levelNumber}</strong> · {lvl.title}
                      </span>
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        {done}/{items.length} ({pct}%)
                      </span>
                    </div>
                    <div className="admin-progress-track">
                      <div className="admin-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Played lessons list */}
            <h3 style={{ fontSize: '0.94rem', margin: '0 0 10px' }}>
              Pelajaran & Lagu yang Sudah Dimainkan ({Object.keys(selectedUser.progressMap).length})
            </h3>
            {Object.keys(selectedUser.progressMap).length === 0 ? (
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', margin: '0 0 16px' }}>
                User ini belum menyelesaikan pelajaran atau lagu apa pun.
              </p>
            ) : (
              <div className="session-list" style={{ marginBottom: 16, maxHeight: 190, overflowY: 'auto' }}>
                {Object.values(selectedUser.progressMap)
                  .sort((a, b) => String(b?.updatedAt || '').localeCompare(String(a?.updatedAt || '')))
                  .map((p) => (
                    <div key={p.lessonId} className="session-row">
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                          {LESSON_TITLE_MAP.get(p.lessonId) || p.lessonId}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                          Level {p.levelNumber} · {p.attempts}x main · Tempo maks {p.bestTempoPercent}%
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                          {p.bestAccuracy}% · {p.bestScore} pts
                        </div>
                        <div className="stars-row" style={{ justifyContent: 'flex-end', marginTop: 2 }}>
                          {[1, 2, 3].map((i) => (
                            <Star
                              key={i}
                              size={11}
                              fill={i <= p.stars ? '#d99b38' : 'transparent'}
                              color={i <= p.stars ? '#b87b22' : '#c6bdb2'}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {/* Recent sessions */}
            <h3 style={{ fontSize: '0.94rem', margin: '0 0 10px' }}>
              Riwayat Sesi Terbaru ({selectedUser.recentSessions.length})
            </h3>
            {selectedUser.recentSessions.length === 0 ? (
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', margin: 0 }}>
                Belum ada riwayat sesi terekam.
              </p>
            ) : (
              <div className="session-list" style={{ maxHeight: 170, overflowY: 'auto' }}>
                {selectedUser.recentSessions.slice(0, 10).map((s, idx) => (
                  <div key={s.id || `${s.playedAt}-${idx}`} className="session-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{s.lessonTitle}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                        {formatDateTimeId(s.playedAt)} · {String(s?.inputMode || 'mic').toUpperCase()} ·{' '}
                        {formatDuration(s.durationSec)}
                      </div>
                    </div>
                    <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                      {s.accuracy}% · {s.score} pts
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reset PIN Modal */}
      {resetTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <div>
                <div className="hero-kicker">Reset PIN User</div>
                <h2 className="modal-title" style={{ marginTop: 4 }}>
                  {resetTarget.displayName}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setResetTarget(null)}
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', margin: '0 0 12px', lineHeight: 1.5 }}>
              Masukkan PIN baru (4–6 digit angka) untuk <strong>@{resetTarget.usernameKey}</strong>.
              Seluruh XP, bintang, dan progres latihan akan tetap utuh.
            </p>
            <form onSubmit={handleResetPinSubmit}>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{4,6}"
                required
                minLength={4}
                maxLength={6}
                className="search-input mono"
                style={{ width: '100%', minWidth: 0, letterSpacing: '0.2em', marginBottom: 14 }}
                placeholder="PIN baru (4–6 angka)"
                value={resetNewPin}
                onChange={(e) => setResetNewPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setResetTarget(null)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={busyKey === resetTarget.usernameKey}
                >
                  Simpan PIN Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
