import React, { useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Mic,
  Play,
  Repeat,
  Sparkles,
  Star,
  Target,
  Trophy,
  Unlock,
} from 'lucide-react';
import { CURRICULUM_LEVELS, LESSONS, getLessonsByLevel } from '../data/curriculum';
import {
  evaluateDailyQuests,
  evaluateLevelReadiness,
  getAudienceRankFromXp,
  getLessonMasteryInfo,
  getSmartCoachPrescription,
  isLessonUnlockedInPath,
} from '../data/masterySystem';
import {
  AudienceMode,
  Lesson,
  LessonProgressRecord,
  PracticeMode,
  PracticeSessionRecord,
  UserProfile,
} from '../types/music';
import { KidsIslandBadge, MiloCatMascot } from './KidsMascot';
import { MiniGameLaunchBanner } from './NoteCatcherGame';

export interface StartLessonLaunchOptions {
  suggestedTempo?: number;
  suggestedMode?: PracticeMode;
  /** Open the stage and immediately play the whole song as a listening demo */
  autoStartDemo?: boolean;
}

interface CurriculumViewProps {
  audienceMode: AudienceMode;
  onChangeAudienceMode: (mode: AudienceMode) => void;
  profile: UserProfile | null;
  progressMap: Record<string, LessonProgressRecord>;
  sessions: PracticeSessionRecord[];
  unlockedLevel: number;
  freeAccessMode: boolean;
  onToggleFreeAccess: () => void;
  onStartLesson: (lesson: Lesson, options?: StartLessonLaunchOptions) => void;
  onOpenCalibration: () => void;
  onOpenStudio: () => void;
  onOpenMiniGame: () => void;
}

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  audienceMode,
  onChangeAudienceMode,
  profile,
  progressMap,
  sessions,
  unlockedLevel,
  freeAccessMode,
  onToggleFreeAccess,
  onStartLesson,
  onOpenCalibration,
  onOpenStudio,
  onOpenMiniGame,
}) => {
  const isKids = audienceMode === 'kids';

  const curriculumProgressVals = useMemo(
    () => LESSONS.map((l) => progressMap[l.id]).filter(Boolean) as LessonProgressRecord[],
    [progressMap]
  );

  const totalXp =
    profile?.xp ??
    Object.values(progressMap).reduce((sum, p) => sum + (p.stars || 0) * 45, 0);
  const streakDays = profile?.streakDays ?? 0;
  const totalStars = curriculumProgressVals.reduce((sum, p) => sum + (p.stars || 0), 0);
  const maxStars = LESSONS.length * 3;
  const completedLessons = curriculumProgressVals.filter((p) => p.completed).length;
  const totalCrowns = curriculumProgressVals.filter(
    (p) => getLessonMasteryInfo(p, audienceMode).isMastered
  ).length;

  const rank = useMemo(
    () => getAudienceRankFromXp(totalXp, audienceMode),
    [audienceMode, totalXp]
  );

  const coach = useMemo(
    () => getSmartCoachPrescription(progressMap, unlockedLevel, freeAccessMode, audienceMode),
    [audienceMode, freeAccessMode, progressMap, unlockedLevel]
  );

  const dailyQuests = useMemo(
    () => evaluateDailyQuests(sessions, progressMap, audienceMode),
    [audienceMode, progressMap, sessions]
  );

  return (
    <div>
      {/* Quick Family Mode Selector Strip (Kids Colorful Adventure vs Adult Conservatory) */}
      <div className="family-theme-banner">
        <div className="family-theme-info">
          {isKids ? (
            <MiloCatMascot mood="cheer" size={44} />
          ) : (
            <span className="family-theme-icon" aria-hidden="true">
              🎹
            </span>
          )}
          <div>
            <strong>
              {isKids
                ? 'Mode Anak-Anak Aktif: Dunia Petualangan Musik Milo!'
                : 'Mode Studio Konser (Remaja & Dewasa) Aktif'}
            </strong>
            <span>
              {isKids
                ? 'Tuts berwarna pelangi Do-Re-Mi, Pulau Petualangan, Misi Harian & Ujian Bintang!'
                : 'Ingin tampilan ceria penuh warna Do-Re-Mi untuk buah hati Anda? Beralih kapan saja dengan 1 klik.'}
            </span>
          </div>
        </div>

        <div className="family-theme-switch" role="group" aria-label="Pilih tema usia">
          <button
            type="button"
            id="banner-switch-kids-btn"
            className={`family-switch-btn ${isKids ? 'active-kids' : ''}`}
            onClick={() => onChangeAudienceMode('kids')}
          >
            <span>🐱 Anak-Anak</span>
          </button>
          <button
            type="button"
            id="banner-switch-adult-btn"
            className={`family-switch-btn ${!isKids ? 'active-adult' : ''}`}
            onClick={() => onChangeAudienceMode('adult')}
          >
            <span>🎼 Dewasa</span>
          </button>
        </div>
      </div>

      {/* Editorial / Adventure Hero + Smart Virtual Coach Card */}
      <section className="hero-section">
        <div className="hero-copy">
          <div>
            <div className="hero-kicker">
              {isKids
                ? 'Petualangan 6 Pulau · 54 Misi & Lagu Seru!'
                : 'Kurikulum Kemahiran Mendalam · 6 Level · 54 Tahapan'}
            </div>
            <h1 className="hero-title">
              {isKids
                ? 'Ayo mainkan lagu-lagu seru di pianomu dan kumpulkan Mahkota Mahir!'
                : 'Kuasai piano secara mendalam, berulang, dan menyenangkan dari nol hingga mahir.'}
            </h1>
            <p className="hero-lead">
              {isKids
                ? 'Taruh iPad atau HP di atas piano, tekan tuts yang menyala warna-warni, ulangi lagu favoritmu sampai lancar, dan buka Pulau Petualangan baru bersama Milo!'
                : 'Setiap level dirancang dengan 9 tahapan bertahap—teknik jari, ritme, lagu populer & Nusantara, pengulangan memori otot (Mahkota Mahir), hingga Ujian Kelulusan Level.'}
            </p>
          </div>

          {/* Smart Virtual Coach Prescription Box */}
          <div className="smart-coach-card">
            <div className="smart-coach-top">
              <span className="smart-coach-kicker">
                <Sparkles size={13} />
                <span>{coach.kicker}</span>
              </span>
              <span className="mono smart-coach-prescription-tag">
                {coach.suggestedMode === 'rhythm' ? 'Mode Irama' : 'Mode Tunggu'} · Tempo{' '}
                {coach.suggestedTempo}%
              </span>
            </div>
            <div className="smart-coach-headline">{coach.headline}</div>
            <p className="smart-coach-reason">{coach.reason}</p>

            <div className="hero-actions" style={{ marginTop: 10 }}>
              <button
                type="button"
                id="hero-start-recommended-btn"
                className="btn btn-primary"
                onClick={() =>
                  onStartLesson(coach.targetLesson, {
                    suggestedTempo: coach.suggestedTempo,
                    suggestedMode: coach.suggestedMode,
                  })
                }
              >
                <Play size={16} />
                <span>{coach.actionLabel}</span>
              </button>
              <button
                type="button"
                id="hero-calibrate-mic-btn"
                className="btn btn-secondary"
                onClick={onOpenCalibration}
              >
                <Mic size={16} />
                <span>{isKids ? 'Tes Suara Piano' : 'Uji Mikrofon'}</span>
              </button>
              <button
                type="button"
                id="hero-open-studio-btn"
                className="btn btn-ghost"
                onClick={onOpenStudio}
              >
                {isKids ? 'Lagu Ghibli & Pop' : 'Mode Bebas'}
              </button>
            </div>
          </div>
        </div>

        <aside className="hero-progress-card" aria-label="Ringkasan progres belajar">
          <div className="hero-progress-top">
            <div>
              <div className="rank-label">{isKids ? 'Gelar Petualang' : 'Peringkat Pianis'}</div>
              <div className="rank-title">{rank.title}</div>
            </div>
            <div className="hero-streak-pill">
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
                color: 'rgba(250, 247, 240, 0.75)',
              }}
            >
              <span className="mono">{totalXp} XP</span>
              <span>Menuju {rank.nextTitle}</span>
            </div>
            <div className="xp-bar-track">
              <div className="xp-bar-fill" style={{ width: `${rank.progressPercent}%` }} />
            </div>
          </div>

          <div className="progress-stats-row four-cols">
            <div>
              <div className="stat-item-value">
                {isKids ? `P.${unlockedLevel}` : `Lv.${unlockedLevel}`}
              </div>
              <div className="stat-item-label">{isKids ? 'Pulau Aktif' : 'Level Aktif'}</div>
            </div>
            <div>
              <div className="stat-item-value">
                {completedLessons}/{LESSONS.length}
              </div>
              <div className="stat-item-label">Materi Lulus</div>
            </div>
            <div>
              <div className="stat-item-value" style={{ color: '#f4c152' }}>
                {totalCrowns}
              </div>
              <div className="stat-item-label">Mahkota 👑</div>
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
              <div className="continue-label">
                {isKids ? 'Misi Selanjutnya' : 'Fokus Latihan Saat Ini'}
              </div>
              <div className="continue-title">
                Lv.{coach.targetLesson.levelNumber} ·{' '}
                {isKids
                  ? coach.targetLesson.kidsTitle || coach.targetLesson.title
                  : coach.targetLesson.title}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={() =>
                onStartLesson(coach.targetLesson, {
                  suggestedTempo: coach.suggestedTempo,
                  suggestedMode: coach.suggestedMode,
                })
              }
            >
              Main
            </button>
          </div>
        </aside>
      </section>

      {/* Daily Quests + 45-Second Sight-Reading Mini-Game Row */}
      <section className="gamification-hub-section" aria-label="Misi harian dan mini-game">
        <div className="daily-quests-grid">
          {dailyQuests.map((q) => {
            const pct = Math.round((q.current / Math.max(1, q.target)) * 100);
            return (
              <div
                key={q.id}
                className={`quest-card ${q.completed ? 'completed' : ''}`}
              >
                <div className="quest-card-top">
                  <span className="quest-icon-badge">
                    {q.completed ? <CheckCircle2 size={15} /> : <Target size={15} />}
                  </span>
                  <span className="quest-reward-tag">{q.rewardLabel}</span>
                </div>
                <strong className="quest-title">{q.title}</strong>
                <span className="quest-desc">{q.description}</span>
                <div className="quest-progress-row">
                  <div className="quest-bar-track">
                    <div className="quest-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="mono quest-counter">
                    {q.current}/{q.target}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <MiniGameLaunchBanner audienceMode={audienceMode} onOpenGame={onOpenMiniGame} />
      </section>

      {/* Curriculum Level-by-Level Mastery Path */}
      <div className="section-header-row">
        <div>
          <h2 className="section-heading">
            {isKids
              ? 'Peta 6 Pulau Petualangan Piano'
              : 'Jalur Kurikulum & Evaluasi Kemahiran Bertahap'}
          </h2>
          <p className="section-sub">
            {isKids
              ? 'Selesaikan misi satu per satu, ulangi lagu favoritmu untuk merebut Mahkota Mahir 👑, lalu menangkan Ujian Pulau untuk membuka Pulau berikutnya!'
              : 'Setiap level mengecek cakupan latihan (7/9 materi), pengulangan memori otot (4 Mahkota Mahir 👑), perolehan 16★, serta kelulusan Ujian Naik Level.'}
          </p>
        </div>

        <button
          type="button"
          id="toggle-free-access-btn"
          className={`toggle-pill ${freeAccessMode ? 'active' : ''}`}
          onClick={onToggleFreeAccess}
        >
          {freeAccessMode ? <Unlock size={15} /> : <Lock size={15} />}
          <span>
            {freeAccessMode ? 'Mode Akses Bebas: Aktif' : 'Buka Semua Level (Khusus Mahir)'}
          </span>
        </button>
      </div>

      <div className="levels-stack">
        {CURRICULUM_LEVELS.map((level) => {
          const levelLessons = getLessonsByLevel(level.levelNumber);
          const isLevelUnlocked = freeAccessMode || level.levelNumber <= unlockedLevel;
          const readiness = evaluateLevelReadiness(level.levelNumber, progressMap);

          return (
            <section
              key={level.levelNumber}
              className={`level-block level-theme-${level.levelNumber} ${
                isLevelUnlocked ? '' : 'locked'
              }`}
              aria-labelledby={`level-heading-${level.levelNumber}`}
            >
              <div className="level-header">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  {isKids && (
                    <KidsIslandBadge
                      mascotId={level.kidsMascotId}
                      levelNumber={level.levelNumber}
                    />
                  )}
                  <div>
                    <div className="level-meta">
                      <span className="level-num-badge">{level.badgeLabel}</span>
                      {readiness.isGraduated && (
                        <span className="level-graduated-pill">
                          <Trophy size={12} />
                          <span>{isKids ? 'Pulau Tamat!' : 'Lulus Kemahiran'}</span>
                        </span>
                      )}
                      {!isLevelUnlocked && (
                        <span className="level-lock-note">
                          <Lock size={13} />
                          <span>{level.unlockRequirementText}</span>
                        </span>
                      )}
                    </div>
                    <h3 id={`level-heading-${level.levelNumber}`} className="level-title">
                      {isKids && level.kidsIslandTitle ? level.kidsIslandTitle : level.title}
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
                </div>

                <div className="level-summary-pills">
                  <div className="level-completion-pill">
                    {readiness.completedCount} / {levelLessons.length} lulus
                  </div>
                  <div className="level-crown-pill">
                    <Crown size={13} />
                    <span>
                      {readiness.masteredCount} / {readiness.requiredMastered} Mahir
                    </span>
                  </div>
                </div>
              </div>

              {/* 9 Progressive Stage Cards */}
              <div className="lessons-grid">
                {levelLessons.map((lesson) => {
                  const rec = progressMap[lesson.id];
                  const stars = rec?.stars ?? 0;
                  const mastery = getLessonMasteryInfo(rec, audienceMode);
                  const pathAccess = isLessonUnlockedInPath(
                    lesson,
                    progressMap,
                    unlockedLevel,
                    freeAccessMode
                  );

                  const phaseTag = lesson.isBossExam
                    ? isKids
                      ? `🏆 UJIAN PULAU ${level.levelNumber}`
                      : `🏆 UJIAN LEVEL ${level.levelNumber}`
                    : lesson.phase === 'rhythm'
                      ? `♪ Ritme ${level.levelNumber}.${lesson.orderInLevel}`
                      : lesson.isSong
                        ? `★ Lagu ${level.levelNumber}.${lesson.orderInLevel}`
                        : `Teknik ${level.levelNumber}.${lesson.orderInLevel}`;

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      id={`lesson-card-${lesson.id}`}
                      className={`lesson-card ${rec?.completed ? 'completed' : ''} ${
                        mastery.isMastered ? 'mastered-crown' : ''
                      } ${lesson.isBossExam ? 'boss-exam-card' : ''} ${
                        !pathAccess.unlocked ? 'path-locked' : ''
                      }`}
                      disabled={!pathAccess.unlocked}
                      title={!pathAccess.unlocked ? pathAccess.lockReason : mastery.nextStepHint}
                      onClick={() => onStartLesson(lesson)}
                    >
                      <div>
                        <div className="lesson-card-top">
                          <span
                            className={`lesson-type-tag ${
                              lesson.isBossExam
                                ? 'exam'
                                : lesson.isSong
                                  ? 'song'
                                  : lesson.phase === 'rhythm'
                                    ? 'rhythm'
                                    : ''
                            }`}
                          >
                            {phaseTag}
                          </span>

                          {mastery.isMastered ? (
                            <span className="crown-badge" title="Mahkota Mahir Terkunci!">
                              <Crown size={13} />
                              <span>Mahir</span>
                            </span>
                          ) : rec?.completed ? (
                            <CheckCircle2 size={16} color="var(--hand-right)" />
                          ) : !pathAccess.unlocked ? (
                            <Lock size={15} color="var(--ink-muted)" />
                          ) : null}
                        </div>

                        <div className="lesson-title">
                          {isKids && lesson.kidsTitle ? lesson.kidsTitle : lesson.title}
                        </div>
                        <p className="lesson-subtitle">
                          {!pathAccess.unlocked ? pathAccess.lockReason : lesson.subtitle}
                        </p>

                        {/* Repetition & Mastery Progress Micro-Bar */}
                        {pathAccess.unlocked && rec && rec.attempts > 0 && (
                          <div className="lesson-mastery-hint">
                            <Repeat size={11} />
                            <span className="mono">
                              {rec.attempts}x main · {rec.bestAccuracy}% · Tempo{' '}
                              {rec.bestTempoPercent}%
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="lesson-footer">
                        <div className="lesson-meta-inline">
                          <span className={`hand-dot ${lesson.hands}`}>
                            {lesson.hands === 'right'
                              ? 'Kanan'
                              : lesson.hands === 'left'
                                ? 'Kiri'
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

              {/* 4-Check Level Mastery & Graduation Gate Panel */}
              {level.levelNumber <= 6 && (
                <div className={`level-readiness-gate ${readiness.isGraduated ? 'graduated' : ''}`}>
                  <div className="readiness-gate-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Award
                        size={17}
                        color={readiness.isGraduated ? 'var(--hand-right)' : 'var(--accent-brass)'}
                      />
                      <strong>
                        {readiness.isGraduated
                          ? isKids
                            ? `Selamat! Kamu Lulus Pulau ${level.levelNumber}!`
                            : `Evaluasi Level ${level.levelNumber} Tuntas — Siap di Level Berikutnya`
                          : isKids
                            ? `Syarat Membuka Pulau ${Math.min(6, level.levelNumber + 1)} (Kesiapan ${readiness.overallReadinessPercent}%)`
                            : `Syarat Kelulusan & Kesiapan Naik Level (${readiness.overallReadinessPercent}%)`}
                      </strong>
                    </div>
                    <div className="readiness-overall-bar">
                      <div
                        className="readiness-overall-fill"
                        style={{ width: `${readiness.overallReadinessPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="readiness-checks-grid">
                    <div className={`readiness-check-item ${readiness.completedOk ? 'ok' : ''}`}>
                      <span className="check-dot">{readiness.completedOk ? '✓' : '1'}</span>
                      <div>
                        <strong>
                          Materi Lulus ({readiness.completedCount}/{readiness.requiredCompleted})
                        </strong>
                        <span>Tuntaskan minimal 7 dari 9 tahap</span>
                      </div>
                    </div>

                    <div className={`readiness-check-item ${readiness.masteredOk ? 'ok' : ''}`}>
                      <span className="check-dot">{readiness.masteredOk ? '✓' : '2'}</span>
                      <div>
                        <strong>
                          Latihan Berulang ({readiness.masteredCount}/{readiness.requiredMastered}{' '}
                          Mahir 👑)
                        </strong>
                        <span>Ulangi ≥ 2x dengan Akurasi ≥ 86% & Tempo ≥ 90%</span>
                      </div>
                    </div>

                    <div className={`readiness-check-item ${readiness.starsOk ? 'ok' : ''}`}>
                      <span className="check-dot">{readiness.starsOk ? '✓' : '3'}</span>
                      <div>
                        <strong>
                          Koleksi Bintang ({readiness.earnedStars}/{readiness.requiredStars} ★)
                        </strong>
                        <span>Kumpulkan minimal 16 Bintang di level ini</span>
                      </div>
                    </div>

                    <div className={`readiness-check-item ${readiness.bossPassed ? 'ok' : ''}`}>
                      <span className="check-dot">{readiness.bossPassed ? '✓' : '4'}</span>
                      <div>
                        <strong>
                          Ujian Level {level.levelNumber} ({readiness.bossPassed ? 'Lulus' : 'Belum'})
                        </strong>
                        <span>
                          {readiness.bossLesson?.title} ≥ 80% di Tempo ≥ 85%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
