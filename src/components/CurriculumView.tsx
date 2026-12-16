import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Flame,
  Lock,
  Mic,
  Play,
  Star,
  Unlock,
} from 'lucide-react';
import { CURRICULUM_LEVELS, LESSONS, getLessonsByLevel } from '../data/curriculum';
import { Lesson, LessonProgressRecord, UserProfile } from '../types/music';
import { getRankFromXp } from '../audio/noteUtils';

interface CurriculumViewProps {
  profile: UserProfile | null;
  progressMap: Record<string, LessonProgressRecord>;
  unlockedLevel: number;
  freeAccessMode: boolean;
  onToggleFreeAccess: () => void;
  onStartLesson: (lesson: Lesson) => void;
  onOpenCalibration: () => void;
  onOpenStudio: () => void;
}

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  profile,
  progressMap,
  unlockedLevel,
  freeAccessMode,
  onToggleFreeAccess,
  onStartLesson,
  onOpenCalibration,
  onOpenStudio,
}) => {
  const totalXp = profile?.xp ?? Object.values(progressMap).reduce((sum, p) => sum + p.stars * 45, 0);
  const streakDays = profile?.streakDays ?? 0;
  const totalStars = Object.values(progressMap).reduce((sum, p) => sum + (p.stars || 0), 0);
  const maxStars = LESSONS.length * 3;
  const completedLessons = Object.values(progressMap).filter((p) => p.completed).length;

  const rank = useMemo(() => getRankFromXp(totalXp), [totalXp]);

  // Recommend next incomplete lesson in highest unlocked level
  const recommendedLesson = useMemo(() => {
    for (const lesson of LESSONS) {
      const levelAccessible = freeAccessMode || lesson.levelNumber <= unlockedLevel;
      if (levelAccessible && !progressMap[lesson.id]?.completed) {
        return lesson;
      }
    }
    return LESSONS[0];
  }, [freeAccessMode, progressMap, unlockedLevel]);

  return (
    <div>
      {/* Editorial Hero + Progress Card */}
      <section className="hero-section">
        <div className="hero-copy">
          <div>
            <div className="hero-kicker">Kurikulum Piano Live · Level 1 sampai 6</div>
            <h1 className="hero-title">
              Letakkan HP di atas piano Anda, dan mainkan lagu demi lagu hingga mahir.
            </h1>
            <p className="hero-lead">
              Mikrofon langsung mendeteksi setiap nada tunggal maupun akor dari piano akustik atau
              digital Anda secara real-time. Ikuti not balok berjalan, falling notes, kontrol tempo,
              dan mode tunggu yang menyesuaikan kecepatan jari Anda.
            </p>
          </div>

          <div className="hero-actions">
            <button
              type="button"
              id="hero-start-recommended-btn"
              className="btn btn-primary"
              onClick={() => onStartLesson(recommendedLesson)}
            >
              <Play size={16} />
              <span>
                {completedLessons > 0 ? 'Lanjutkan Latihan' : 'Mulai Level 1 Sekarang'}
              </span>
            </button>
            <button
              type="button"
              id="hero-calibrate-mic-btn"
              className="btn btn-secondary"
              onClick={onOpenCalibration}
            >
              <Mic size={16} />
              <span>Uji Mikrofon Piano</span>
            </button>
            <button
              type="button"
              id="hero-open-studio-btn"
              className="btn btn-ghost"
              onClick={onOpenStudio}
            >
              Studio Bebas
            </button>
          </div>
        </div>

        <aside className="hero-progress-card" aria-label="Ringkasan progres belajar">
          <div className="hero-progress-top">
            <div>
              <div className="rank-label">Peringkat Pianis</div>
              <div className="rank-title">{rank.title}</div>
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 999,
                background: 'rgba(217, 155, 56, 0.16)',
                color: '#e8b352',
                fontSize: '0.82rem',
                fontWeight: 700,
              }}
            >
              <Flame size={15} />
              <span className="mono">{streakDays} hari</span>
            </div>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.78rem',
                color: 'rgba(250, 247, 240, 0.7)',
              }}
            >
              <span className="mono">{totalXp} XP</span>
              <span>Menuju {rank.nextTitle}</span>
            </div>
            <div className="xp-bar-track">
              <div className="xp-bar-fill" style={{ width: `${rank.progressPercent}%` }} />
            </div>
          </div>

          <div className="progress-stats-row">
            <div>
              <div className="stat-item-value">Lv.{unlockedLevel}</div>
              <div className="stat-item-label">Level Terbuka</div>
            </div>
            <div>
              <div className="stat-item-value">
                {completedLessons}/{LESSONS.length}
              </div>
              <div className="stat-item-label">Materi Lulus</div>
            </div>
            <div>
              <div className="stat-item-value">
                {totalStars}/{maxStars}
              </div>
              <div className="stat-item-label">Bintang ★</div>
            </div>
          </div>

          <div className="continue-box">
            <div style={{ minWidth: 0 }}>
              <div className="continue-label">Rekomendasi Berikutnya</div>
              <div className="continue-title">
                Lv.{recommendedLesson.levelNumber} · {recommendedLesson.title}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={() => onStartLesson(recommendedLesson)}
            >
              Main
            </button>
          </div>
        </aside>
      </section>

      {/* Curriculum Level-by-Level Path */}
      <div className="section-header-row">
        <div>
          <h2 className="section-heading">Jalur Kurikulum Bertahap</h2>
          <p className="section-sub">
            Selesaikan minimal 2 pelajaran di setiap level untuk membuka level berikutnya, atau
            aktifkan akses bebas jika Anda sudah pernah belajar piano.
          </p>
        </div>

        <button
          type="button"
          id="toggle-free-access-btn"
          className={`toggle-pill ${freeAccessMode ? 'active' : ''}`}
          onClick={onToggleFreeAccess}
        >
          {freeAccessMode ? <Unlock size={15} /> : <Lock size={15} />}
          <span>{freeAccessMode ? 'Mode Akses Bebas: Aktif' : 'Buka Semua Level (Akses Bebas)'}</span>
        </button>
      </div>

      <div className="levels-stack">
        {CURRICULUM_LEVELS.map((level) => {
          const levelLessons = getLessonsByLevel(level.levelNumber);
          const isUnlocked = freeAccessMode || level.levelNumber <= unlockedLevel;
          const doneCount = levelLessons.filter((l) => progressMap[l.id]?.completed).length;

          return (
            <section
              key={level.levelNumber}
              className={`level-block ${isUnlocked ? '' : 'locked'}`}
              aria-labelledby={`level-heading-${level.levelNumber}`}
            >
              <div className="level-header">
                <div>
                  <div className="level-meta">
                    <span className="level-num-badge">{level.badgeLabel}</span>
                    {!isUnlocked && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: '0.78rem',
                          color: 'var(--ink-muted)',
                          fontWeight: 600,
                        }}
                      >
                        <Lock size={13} />
                        {level.unlockRequirementText}
                      </span>
                    )}
                  </div>
                  <h3 id={`level-heading-${level.levelNumber}`} className="level-title">
                    {level.title}
                  </h3>
                  <p className="level-desc">{level.description}</p>
                  <div className="skills-row">
                    {level.skillsGained.map((skill) => (
                      <span key={skill} className="skill-chip">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="level-completion-pill">
                  {doneCount} / {levelLessons.length} selesai
                </div>
              </div>

              <div className="lessons-grid">
                {levelLessons.map((lesson) => {
                  const rec = progressMap[lesson.id];
                  const stars = rec?.stars ?? 0;

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      id={`lesson-card-${lesson.id}`}
                      className={`lesson-card ${rec?.completed ? 'completed' : ''}`}
                      disabled={!isUnlocked}
                      onClick={() => onStartLesson(lesson)}
                    >
                      <div>
                        <div className="lesson-card-top">
                          <span className={`lesson-type-tag ${lesson.isSong ? 'song' : ''}`}>
                            {lesson.isSong ? '★ Lagu Terpandu' : `Materi ${level.levelNumber}.${lesson.orderInLevel}`}
                          </span>
                          {rec?.completed ? (
                            <CheckCircle2 size={16} color="var(--hand-right)" />
                          ) : !isUnlocked ? (
                            <Lock size={15} color="var(--ink-muted)" />
                          ) : null}
                        </div>

                        <div className="lesson-title">{lesson.title}</div>
                        <p className="lesson-subtitle">{lesson.subtitle}</p>
                      </div>

                      <div className="lesson-footer">
                        <div className="lesson-meta-inline">
                          <span className={`hand-dot ${lesson.hands}`}>
                            {lesson.hands === 'right'
                              ? 'Tangan Kanan'
                              : lesson.hands === 'left'
                                ? 'Tangan Kiri'
                                : '2 Tangan'}
                          </span>
                          <span>·</span>
                          <span className="mono">{lesson.bpm} BPM</span>
                        </div>

                        <div className="stars-row" aria-label={`${stars} dari 3 bintang`}>
                          {[1, 2, 3].map((i) => (
                            <Star
                              key={i}
                              size={14}
                              fill={i <= stars ? '#d99b38' : 'transparent'}
                              color={i <= stars ? '#b87b22' : '#c6bdb2'}
                            />
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
