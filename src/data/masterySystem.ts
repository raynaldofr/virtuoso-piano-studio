import { LESSONS, getLessonsByLevel } from './curriculum';
import {
  AudienceMode,
  Lesson,
  LessonProgressRecord,
  PracticeMode,
  PracticeSessionRecord,
} from '../types/music';

export type LessonMasteryTier = 'unstarted' | 'learning' | 'passed' | 'fluent' | 'mastered';

export interface LessonMasteryInfo {
  tier: LessonMasteryTier;
  isMastered: boolean;
  attempts: number;
  bestAccuracy: number;
  bestTempoPercent: number;
  stars: number;
  /** Short status label tailored to kids or adult mode */
  badgeLabel: string;
  /** Guidance on what is still needed to reach Crown Mastery (👑) */
  nextStepHint: string;
}

export const LEVEL_GRADUATION_RULES = {
  requiredCompleted: 7, // out of 9 stages in the level
  requiredMastered: 4, // >= 4 stages repeated & mastered (Crown 👑)
  requiredStars: 16, // out of 27 max stars in the level
  bossMinAccuracy: 80,
  bossMinTempo: 85,
} as const;

/**
 * Evaluates a single lesson's 3-Tier Mastery & Repetition status.
 * True Mastery ('mastered' 👑) requires REPEATED practice (attempts >= 2),
 * accuracy >= 86%, and near-full/full tempo (>= 90%).
 */
export function getLessonMasteryInfo(
  rec: LessonProgressRecord | undefined,
  audienceMode: AudienceMode = 'adult'
): LessonMasteryInfo {
  const isKids = audienceMode === 'kids';

  if (!rec || rec.attempts <= 0) {
    return {
      tier: 'unstarted',
      isMastered: false,
      attempts: 0,
      bestAccuracy: 0,
      bestTempoPercent: 0,
      stars: 0,
      badgeLabel: isKids ? 'Misi Baru' : 'Belum Dimulai',
      nextStepHint: isKids
        ? 'Mainkan dengan santai di Mode Tunggu dulu ya!'
        : 'Mulai di Mode Tunggu untuk mengenali posisi jari.',
    };
  }

  if (!rec.completed) {
    return {
      tier: 'learning',
      isMastered: false,
      attempts: rec.attempts,
      bestAccuracy: rec.bestAccuracy,
      bestTempoPercent: rec.bestTempoPercent,
      stars: rec.stars,
      badgeLabel: isKids ? 'Sedang Latihan' : 'Perlu Latihan',
      nextStepHint: isKids
        ? 'Yuk coba lagi pelan-pelan sampai dapat Bintang ★!'
        : 'Capai akurasi minimal 60% untuk lulus tahap awal.',
    };
  }

  const hasRepetition = rec.attempts >= 2;
  const hasHighAcc = rec.bestAccuracy >= 86;
  const hasFullTempo = rec.bestTempoPercent >= 90;

  if (hasRepetition && hasHighAcc && hasFullTempo) {
    return {
      tier: 'mastered',
      isMastered: true,
      attempts: rec.attempts,
      bestAccuracy: rec.bestAccuracy,
      bestTempoPercent: rec.bestTempoPercent,
      stars: rec.stars,
      badgeLabel: isKids ? 'Mahkota Mahir!' : 'Mahir (Mastered)',
      nextStepHint: isKids
        ? 'Hebat! Memori jarimu sudah juara di lagu ini!'
        : 'Memori otot & tempo penuh sudah dikuasai secara konsisten.',
    };
  }

  if (rec.bestAccuracy >= 80 && rec.bestTempoPercent >= 80) {
    const missing: string[] = [];
    if (!hasRepetition) {
      missing.push(isKids ? 'ulangi 1x lagi' : `ulang 1x lagi (${rec.attempts}/2x)`);
    }
    if (!hasFullTempo) {
      missing.push(`tempo ≥ 90% (kini ${rec.bestTempoPercent}%)`);
    }
    if (!hasHighAcc) {
      missing.push(`akurasi ≥ 86% (kini ${rec.bestAccuracy}%)`);
    }
    return {
      tier: 'fluent',
      isMastered: false,
      attempts: rec.attempts,
      bestAccuracy: rec.bestAccuracy,
      bestTempoPercent: rec.bestTempoPercent,
      stars: rec.stars,
      badgeLabel: isKids ? 'Sudah Lancar' : 'Lancar',
      nextStepHint: isKids
        ? `Tinggal ${missing.join(' & ')} untuk dapat Mahkota Mahir!`
        : `Kunci Mahkota Mahir: ${missing.join(', ')}.`,
    };
  }

  return {
    tier: 'passed',
    isMastered: false,
    attempts: rec.attempts,
    bestAccuracy: rec.bestAccuracy,
    bestTempoPercent: rec.bestTempoPercent,
    stars: rec.stars,
    badgeLabel: isKids ? 'Kenal Nada' : 'Lulus Dasar',
    nextStepHint: isKids
      ? 'Ulangi lagi di tempo lebih cepat supaya dapat 2–3 Bintang!'
      : `Ulangi hingga akurasi ≥ 86% di tempo ≥ 90% (${rec.attempts}/2x latihan).`,
  };
}

export interface LevelReadinessReport {
  levelNumber: number;
  totalLessons: number;
  completedCount: number;
  requiredCompleted: number;
  completedOk: boolean;

  masteredCount: number;
  requiredMastered: number;
  masteredOk: boolean;

  earnedStars: number;
  maxStars: number;
  requiredStars: number;
  starsOk: boolean;

  bossLesson: Lesson | undefined;
  bossUnlocked: boolean;
  bossPassed: boolean;
  bossBestAccuracy: number;
  bossBestTempo: number;

  isGraduated: boolean;
  overallReadinessPercent: number;
}

/**
 * Evaluates all 4 Graduation & Mastery criteria for a curriculum level:
 * 1. Coverage: >= 7 of 9 lessons completed
 * 2. Repetition & Muscle Memory: >= 4 lessons Mastered (Crown: >= 2 attempts, >= 86% acc, >= 90% tempo)
 * 3. Consistency: >= 16 stars earned in the level
 * 4. Graduation Boss Exam (Stage #9): passed with >= 80% accuracy at >= 85% tempo
 */
export function evaluateLevelReadiness(
  levelNumber: number,
  progressMap: Record<string, LessonProgressRecord>
): LevelReadinessReport {
  const lessons = getLessonsByLevel(levelNumber);
  const totalLessons = lessons.length;

  let completedCount = 0;
  let masteredCount = 0;
  let earnedStars = 0;
  let nonBossCompleted = 0;

  for (const lesson of lessons) {
    const rec = progressMap[lesson.id];
    const m = getLessonMasteryInfo(rec);
    if (rec?.completed) {
      completedCount += 1;
      if (!lesson.isBossExam) nonBossCompleted += 1;
    }
    if (m.isMastered) masteredCount += 1;
    earnedStars += rec?.stars ?? 0;
  }

  const bossLesson = lessons.find((l) => l.isBossExam) ?? lessons[lessons.length - 1];
  const bossRec = bossLesson ? progressMap[bossLesson.id] : undefined;

  // Boss exam opens once student completes >= 6 of the first 8 stages and earns >= 2 Mastery Crowns
  const bossUnlocked = nonBossCompleted >= 6 && masteredCount >= 2;
  const bossPassed = Boolean(
    bossRec?.completed &&
      bossRec.bestAccuracy >= LEVEL_GRADUATION_RULES.bossMinAccuracy &&
      bossRec.bestTempoPercent >= LEVEL_GRADUATION_RULES.bossMinTempo &&
      bossRec.stars >= 2
  );

  const completedOk = completedCount >= LEVEL_GRADUATION_RULES.requiredCompleted;
  const masteredOk = masteredCount >= LEVEL_GRADUATION_RULES.requiredMastered;
  const starsOk = earnedStars >= LEVEL_GRADUATION_RULES.requiredStars;

  const isGraduated = completedOk && masteredOk && starsOk && bossPassed;

  const p1 = Math.min(1, completedCount / LEVEL_GRADUATION_RULES.requiredCompleted);
  const p2 = Math.min(1, masteredCount / LEVEL_GRADUATION_RULES.requiredMastered);
  const p3 = Math.min(1, earnedStars / LEVEL_GRADUATION_RULES.requiredStars);
  const p4 = bossPassed ? 1 : bossRec?.completed ? 0.5 : 0;
  const overallReadinessPercent = Math.round(((p1 + p2 + p3 + p4) / 4) * 100);

  return {
    levelNumber,
    totalLessons,
    completedCount,
    requiredCompleted: LEVEL_GRADUATION_RULES.requiredCompleted,
    completedOk,
    masteredCount,
    requiredMastered: LEVEL_GRADUATION_RULES.requiredMastered,
    masteredOk,
    earnedStars,
    maxStars: totalLessons * 3,
    requiredStars: LEVEL_GRADUATION_RULES.requiredStars,
    starsOk,
    bossLesson,
    bossUnlocked,
    bossPassed,
    bossBestAccuracy: bossRec?.bestAccuracy ?? 0,
    bossBestTempo: bossRec?.bestTempoPercent ?? 0,
    isGraduated,
    overallReadinessPercent,
  };
}

/**
 * Computes highest unlocked curriculum level (1..6) using the strict 4-Check Mastery Gate.
 */
export function computeCurriculumUnlockedLevel(
  progressMap: Record<string, LessonProgressRecord>
): number {
  let unlocked = 1;
  for (let lvl = 1; lvl <= 5; lvl++) {
    const report = evaluateLevelReadiness(lvl, progressMap);
    if (report.isGraduated) {
      unlocked = lvl + 1;
    } else {
      break;
    }
  }
  return Math.max(1, Math.min(6, unlocked));
}

/**
 * Determines whether an individual lesson card is unlocked on the step-by-step path.
 */
export function isLessonUnlockedInPath(
  lesson: Lesson,
  progressMap: Record<string, LessonProgressRecord>,
  unlockedLevel: number,
  freeAccessMode: boolean
): { unlocked: boolean; lockReason: string } {
  if (freeAccessMode || lesson.isFreePlaySong) {
    return { unlocked: true, lockReason: '' };
  }

  if (lesson.levelNumber > unlockedLevel) {
    return {
      unlocked: false,
      lockReason: `Lulus Evaluasi Kemahiran Level ${lesson.levelNumber - 1} terlebih dahulu`,
    };
  }

  const levelLessons = getLessonsByLevel(lesson.levelNumber);

  if (lesson.isBossExam) {
    const report = evaluateLevelReadiness(lesson.levelNumber, progressMap);
    if (report.bossUnlocked || progressMap[lesson.id]?.attempts) {
      return { unlocked: true, lockReason: '' };
    }
    return {
      unlocked: false,
      lockReason: `Selesaikan minimal 6 materi (${Math.min(6, report.completedCount)}/6) & raih 2 Mahkota Mahir (${Math.min(2, report.masteredCount)}/2) di Level ${lesson.levelNumber}`,
    };
  }

  // First 2 stages in an unlocked level are immediately playable
  if (lesson.orderInLevel <= 2) {
    return { unlocked: true, lockReason: '' };
  }

  const prevStage = levelLessons.find((l) => l.orderInLevel === lesson.orderInLevel - 1);
  if (prevStage && progressMap[prevStage.id]?.completed) {
    return { unlocked: true, lockReason: '' };
  }

  const completedEarlier = levelLessons.filter(
    (l) => l.orderInLevel < lesson.orderInLevel && progressMap[l.id]?.completed
  ).length;
  if (completedEarlier >= lesson.orderInLevel - 2) {
    return { unlocked: true, lockReason: '' };
  }

  return {
    unlocked: false,
    lockReason: `Selesaikan tahap sebelumnya (${prevStage?.title || 'materi awal'}) dulu`,
  };
}

export interface SmartCoachPrescription {
  kicker: string;
  headline: string;
  reason: string;
  targetLesson: Lesson;
  suggestedTempo: number;
  suggestedMode: PracticeMode;
  actionLabel: string;
}

/**
 * Virtual Piano Teacher that analyzes the player's exact weak spots, repetition counts,
 * and graduation readiness to prescribe the single most helpful next practice action.
 */
export function getSmartCoachPrescription(
  progressMap: Record<string, LessonProgressRecord>,
  unlockedLevel: number,
  freeAccessMode: boolean,
  audienceMode: AudienceMode
): SmartCoachPrescription {
  const isKids = audienceMode === 'kids';
  const focusLevel = Math.max(1, Math.min(6, unlockedLevel));
  const levelLessons = getLessonsByLevel(focusLevel);
  const readiness = evaluateLevelReadiness(focusLevel, progressMap);

  // 1. Check if user started a lesson in current level that hasn't reached 60% pass yet
  const struggling = levelLessons.find((l) => {
    const r = progressMap[l.id];
    const access = isLessonUnlockedInPath(l, progressMap, unlockedLevel, freeAccessMode);
    return access.unlocked && r && r.attempts > 0 && !r.completed;
  });
  if (struggling) {
    return {
      kicker: isKids ? 'Misi Pendampingan Milo' : 'Rekomendasi Guru Virtual · Penguatan Dasar',
      headline: isKids
        ? `Yuk taklukkan "${struggling.kidsTitle || struggling.title}" pelan-pelan!`
        : `Lancarkan kembali: ${struggling.title}`,
      reason: isKids
        ? 'Jangan buru-buru ya! Kita main di Mode Tunggu Tempo 70% supaya jarimu hafal letak tutsnya.'
        : 'Materi ini sudah dicoba namun belum mencapai batas lulus 60%. Latih di Mode Tunggu pada Tempo 70% agar posisi jari stabil.',
      targetLesson: struggling,
      suggestedTempo: 70,
      suggestedMode: 'wait',
      actionLabel: isKids ? 'Ayo Latih Pelan (70%)' : 'Latih Ulang (Tempo 70%)',
    };
  }

  // 2. Make sure at least 6 core stages (out of first 8) are completed before pushing purely repetition
  const nextCoreUncompleted = levelLessons.find((l) => {
    if (l.isBossExam) return false;
    const access = isLessonUnlockedInPath(l, progressMap, unlockedLevel, freeAccessMode);
    return access.unlocked && !progressMap[l.id]?.completed;
  });

  if (nextCoreUncompleted && readiness.completedCount < 6) {
    return {
      kicker: isKids ? `Petualangan Pulau ${focusLevel}` : `Tahap Berikutnya · Level ${focusLevel}`,
      headline: isKids
        ? nextCoreUncompleted.kidsTitle || nextCoreUncompleted.title
        : nextCoreUncompleted.title,
      reason: isKids
        ? `Selesaikan misi ke-${nextCoreUncompleted.orderInLevel} ini untuk membuka lagu seru berikutnya!`
        : `Lanjutkan tahapan ${focusLevel}.${nextCoreUncompleted.orderInLevel} (${nextCoreUncompleted.category}) untuk memperluas penguasaan teknik Level ${focusLevel}.`,
      targetLesson: nextCoreUncompleted,
      suggestedTempo: 85,
      suggestedMode: 'wait',
      actionLabel: isKids ? 'Mainkan Misi Ini!' : 'Mulai Materi Ini',
    };
  }

  // 3. Enforce Repetition & Fluency! Need >= 4 Mastery Crowns in this level
  if (!readiness.masteredOk) {
    const candidateToMaster = levelLessons
      .filter((l) => !l.isBossExam && progressMap[l.id]?.completed)
      .find((l) => !getLessonMasteryInfo(progressMap[l.id]).isMastered);

    if (candidateToMaster) {
      const rec = progressMap[candidateToMaster.id]!;
      const onlyOneTry = rec.attempts < 2;
      return {
        kicker: isKids
          ? `Misi Mahkota Mahir (${readiness.masteredCount}/${readiness.requiredMastered})`
          : `Pengulangan Memori Otot (${readiness.masteredCount}/${readiness.requiredMastered} Mahir)`,
        headline: isKids
          ? `Ulangi "${candidateToMaster.kidsTitle || candidateToMaster.title}" raih Mahkota!`
          : `Ulangi hingga Mahir: ${candidateToMaster.title}`,
        reason: onlyOneTry
          ? isKids
            ? 'Kamu baru main 1 kali! Yuk main 1x lagi di Tempo 100% supaya jarimu benar-benar pintar dan dapat Mahkota Mahir!'
            : `Baru dimainkan 1 kali (akurasi ${rec.bestAccuracy}%). Ulangi minimal 2x pada Tempo ≥ 90% & Akurasi ≥ 86% untuk mengunci memori otot.`
          : isKids
            ? `Tingkatkan akurasimu dari ${rec.bestAccuracy}% ke 86%+ di Tempo 90–100% untuk merebut Mahkota Mahir!`
            : `Rekor saat ini ${rec.bestAccuracy}% pada Tempo ${rec.bestTempoPercent}%. Tingkatkan ke Akurasi ≥ 86% & Tempo ≥ 90% di Mode Irama.`,
        targetLesson: candidateToMaster,
        suggestedTempo: 100,
        suggestedMode: 'rhythm',
        actionLabel: isKids ? 'Rebut Mahkota Mahir!' : 'Ulangi di Mode Irama 100%',
      };
    }
  }

  // 4. Complete remaining core lesson if needed for 7/9 coverage or 16 stars
  if ((!readiness.completedOk || !readiness.starsOk) && nextCoreUncompleted) {
    return {
      kicker: isKids ? 'Misi Tambah Bintang' : `Pelengkap Kelulusan Level ${focusLevel}`,
      headline: isKids
        ? nextCoreUncompleted.kidsTitle || nextCoreUncompleted.title
        : nextCoreUncompleted.title,
      reason: isKids
        ? `Kumpulkan bintang tambahan (${readiness.earnedStars}/${readiness.requiredStars} ★) sebelum melawan Ujian Pulau!`
        : `Genapkan syarat cakupan materi (${readiness.completedCount}/${readiness.requiredCompleted}) dan bintang (${readiness.earnedStars}/${readiness.requiredStars} ★).`,
      targetLesson: nextCoreUncompleted,
      suggestedTempo: 90,
      suggestedMode: 'wait',
      actionLabel: isKids ? 'Mainkan Lagu Ini!' : 'Mainkan Sekarang',
    };
  }

  if (!readiness.starsOk) {
    const lowStarLesson = levelLessons
      .filter((l) => progressMap[l.id]?.completed && (progressMap[l.id]?.stars ?? 0) < 3)
      .sort((a, b) => (progressMap[a.id]?.stars ?? 0) - (progressMap[b.id]?.stars ?? 0))[0];
    if (lowStarLesson) {
      return {
        kicker: isKids ? 'Upgrade Bintang Emas!' : 'Peningkatan Bintang & Ketepatan',
        headline: isKids
          ? `Naikkan Bintang di "${lowStarLesson.kidsTitle || lowStarLesson.title}"`
          : `Tingkatkan Skor Bintang: ${lowStarLesson.title}`,
        reason: isKids
          ? `Kamu butuh ${readiness.requiredStars - readiness.earnedStars} bintang lagi untuk lulus Pulau ${focusLevel}!`
          : `Kumpulkan minimal ${readiness.requiredStars} bintang di Level ${focusLevel} (saat ini ${readiness.earnedStars} ★) sebelum naik level.`,
        targetLesson: lowStarLesson,
        suggestedTempo: 100,
        suggestedMode: 'rhythm',
        actionLabel: isKids ? 'Kejar 3 Bintang!' : 'Perbaiki Bintang',
      };
    }
  }

  // 5. Challenge the Level Boss Exam!
  if (readiness.bossLesson && !readiness.bossPassed) {
    return {
      kicker: isKids ? `UJIAN PULAU ${focusLevel} TERBUKA!` : `Ujian Kelulusan Level ${focusLevel}`,
      headline: isKids
        ? readiness.bossLesson.kidsTitle || readiness.bossLesson.title
        : `Ujian Naik Level: ${readiness.bossLesson.title}`,
      reason: isKids
        ? 'Semua latihanmu sudah mantap! Raih minimal 2 Bintang (Akurasi ≥ 80% & Tempo ≥ 85%) untuk membuka Pulau berikutnya!'
        : `Tuntaskan Ujian Level ${focusLevel} dengan Akurasi ≥ 80% pada Tempo ≥ 85% (minimal ★★) untuk membuka Level ${Math.min(6, focusLevel + 1)}.`,
      targetLesson: readiness.bossLesson,
      suggestedTempo: 90,
      suggestedMode: 'rhythm',
      actionLabel: isKids ? 'Mulai Ujian Pulau!' : 'Ikuti Ujian Naik Level',
    };
  }

  // Fallback: unmastered song anywhere in curriculum
  const anyUnmastered =
    LESSONS.find((l) => l.levelNumber <= unlockedLevel && !getLessonMasteryInfo(progressMap[l.id]).isMastered) ||
    LESSONS[0];

  return {
    kicker: isKids ? 'Tantangan Juara' : ' penyempurnaan Repertoar',
    headline: isKids ? anyUnmastered.kidsTitle || anyUnmastered.title : anyUnmastered.title,
    reason: isKids
      ? 'Ayo kumpulkan semua Mahkota Mahir di setiap pulau!'
      : 'Sempurnakan seluruh repertoar Anda hingga meraih 3 Bintang dan Mahkota Mahir.',
    targetLesson: anyUnmastered,
    suggestedTempo: 100,
    suggestedMode: 'rhythm',
    actionLabel: isKids ? 'Ayo Main!' : 'Latih Sekarang',
  };
}

export interface DailyQuestItem {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
  rewardLabel: string;
}

function localTodayPrefix(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSameLocalDay(isoTimestamp: string, todayYmd: string): boolean {
  if (!isoTimestamp) return false;
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp.startsWith(todayYmd);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}` === todayYmd;
}

/**
 * Computes 3 motivating Daily Quests from today's practice sessions & mastery repetitions.
 */
export function evaluateDailyQuests(
  sessions: PracticeSessionRecord[],
  progressMap: Record<string, LessonProgressRecord>,
  audienceMode: AudienceMode
): DailyQuestItem[] {
  const isKids = audienceMode === 'kids';
  const today = localTodayPrefix();
  const todaySessions = sessions.filter((s) => isSameLocalDay(s.playedAt, today));

  const repeatedToday = todaySessions.filter(
    (s) => (progressMap[s.lessonId]?.attempts ?? 0) >= 2
  ).length;

  const highAccToday = todaySessions.filter((s) => s.accuracy >= 85).length;

  return [
    {
      id: 'q-warmup',
      title: isKids ? 'Pemanasan Jari Ceria' : 'Target Rutin Harian',
      description: isKids
        ? 'Mainkan 2 lagu atau latihan hari ini'
        : 'Selesaikan minimal 2 sesi latihan hari ini',
      current: Math.min(2, todaySessions.length),
      target: 2,
      completed: todaySessions.length >= 2,
      rewardLabel: isKids ? '+Bintang Semangat' : 'Disiplin Harian',
    },
    {
      id: 'q-repeat',
      title: isKids ? 'Jurus Ulang Sampai Mahir' : 'Pengulangan Memori Otot',
      description: isKids
        ? 'Ulangi 1 lagu yang sudah pernah kamu mainkan'
        : 'Latih ulang 1 materi (≥ 2x percobaan) hari ini',
      current: Math.min(1, repeatedToday),
      target: 1,
      completed: repeatedToday >= 1,
      rewardLabel: isKids ? '+Stiker Tekun' : 'Memori Jari',
    },
    {
      id: 'q-accuracy',
      title: isKids ? 'Nada Tepat Sasaran!' : 'Presisi & Tempo',
      description: isKids
        ? 'Capai akurasi minimal 85% di satu lagu hari ini'
        : 'Raih akurasi ≥ 85% dalam sesi latihan hari ini',
      current: Math.min(1, highAccToday),
      target: 1,
      completed: highAccToday >= 1,
      rewardLabel: isKids ? '+Trofi Kilau' : 'Presisi Tinggi',
    },
  ];
}

export interface AchievementBadge {
  id: string;
  iconKey:
    | 'spark'
    | 'repeat'
    | 'crown'
    | 'flame'
    | 'tempo'
    | 'hands'
    | 'chord'
    | 'perfect'
    | 'exam'
    | 'star50'
    | 'anime'
    | 'virtuoso';
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
}

export function evaluateAchievements(
  progressMap: Record<string, LessonProgressRecord>,
  sessions: PracticeSessionRecord[],
  streakDays: number,
  unlockedLevel: number,
  audienceMode: AudienceMode
): AchievementBadge[] {
  const isKids = audienceMode === 'kids';
  const records = Object.values(progressMap);
  const completedCount = records.filter((r) => r.completed).length;
  const maxAttemptsOnOne = records.reduce((m, r) => Math.max(m, r.attempts || 0), 0);
  const masteredCount = records.filter((r) => getLessonMasteryInfo(r).isMastered).length;
  const totalStars = records.reduce((s, r) => s + (r.stars || 0), 0);
  const maxAccuracy = records.reduce((m, r) => Math.max(m, r.bestAccuracy || 0), 0);
  const maxCombo = sessions.reduce((m, s) => Math.max(m, s.maxCombo || 0), 0);
  const fullTempo90Count = records.filter(
    (r) => r.completed && r.bestTempoPercent >= 100 && r.bestAccuracy >= 90
  ).length;
  const twoHandDone = LESSONS.filter(
    (l) => l.hands === 'both' && progressMap[l.id]?.completed
  ).length;
  const freePlayDone = records.filter(
    (r) => r.lessonId.startsWith('free-') && r.completed
  ).length;

  return [
    {
      id: 'ach-first-note',
      iconKey: 'spark',
      title: isKids ? 'Penemu Nada Pertama' : 'Langkah Pertama Middle C',
      description: isKids ? 'Menyelesaikan latihan pertamamu!' : 'Menyelesaikan materi pertama hingga lulus.',
      unlocked: completedCount >= 1,
      progressText: `${Math.min(1, completedCount)}/1`,
    },
    {
      id: 'ach-repeater',
      iconKey: 'repeat',
      title: isKids ? 'Juara Pantang Menyerah' : 'Dedikasi Pengulangan',
      description: isKids
        ? 'Mengulang 1 materi minimal 3 kali sampai hafal'
        : 'Melatih ulang satu materi ≥ 3 kali untuk memori otot.',
      unlocked: maxAttemptsOnOne >= 3,
      progressText: `${Math.min(3, maxAttemptsOnOne)}/3x`,
    },
    {
      id: 'ach-crowns-5',
      iconKey: 'crown',
      title: isKids ? 'Kolektor 5 Mahkota' : '5 Mahkota Kemahiran',
      description: isKids
        ? 'Mengunci 5 Mahkota Mahir dari latihan berulang'
        : 'Menguasai 5 materi pada Tempo ≥ 90% & Akurasi ≥ 86% (≥ 2x ulang).',
      unlocked: masteredCount >= 5,
      progressText: `${Math.min(5, masteredCount)}/5`,
    },
    {
      id: 'ach-tempo-master',
      iconKey: 'tempo',
      title: isKids ? 'Roket Tempo 100%' : 'Presisi Tempo Penuh',
      description: isKids
        ? 'Lulus 3 lagu dengan kecepatan penuh 100% & akurasi 90%+'
        : 'Menuntaskan 3 materi pada Tempo 100% dengan Akurasi ≥ 90%.',
      unlocked: fullTempo90Count >= 3,
      progressText: `${Math.min(3, fullTempo90Count)}/3`,
    },
    {
      id: 'ach-combo-25',
      iconKey: 'flame',
      title: isKids ? 'Kombo Kilat 25x!' : 'Konsentrasi 25x Kombo',
      description: isKids
        ? '25 nada berturut-turut tepat tanpa terlewat!'
        : 'Mencapai 25 kombo beruntun dalam satu sesi.',
      unlocked: maxCombo >= 25,
      progressText: `${Math.min(25, maxCombo)}/25x`,
    },
    {
      id: 'ach-level1-grad',
      iconKey: 'exam',
      title: isKids ? 'Pahlawan Pulau 1' : 'Lulusan Evaluasi Level 1',
      description: isKids
        ? 'Lulus Ujian Pulau 1 & membuka Pulau 2!'
        : 'Menuntaskan seluruh syarat kemahiran Level 1 & lulus ujian.',
      unlocked: unlockedLevel >= 2,
      progressText: unlockedLevel >= 2 ? 'Lulus' : 'Lv.1',
    },
    {
      id: 'ach-two-hands',
      iconKey: 'hands',
      title: isKids ? 'Jagoan Dua Tangan' : 'Sinkronisasi Dua Tangan',
      description: isKids
        ? 'Lulus 3 lagu menggunakan Tangan Kiri & Kanan bersamaan'
        : 'Menyelesaikan 3 repertoar koordinasi dua tangan.',
      unlocked: twoHandDone >= 3,
      progressText: `${Math.min(3, twoHandDone)}/3`,
    },
    {
      id: 'ach-chords',
      iconKey: 'chord',
      title: isKids ? 'Penyihir Akor Harmoni' : 'Penguasaan Akor Pop',
      description: isKids
        ? 'Lulus latihan Tiga Akor Dasar & Progresi Pop 4 Akor'
        : 'Menuntaskan materi Tiga Akor Dasar dan Progresi Pop 4 Akor.',
      unlocked: Boolean(
        progressMap['l3-three-chords']?.completed && progressMap['l3-pop-progression']?.completed
      ),
      progressText:
        (progressMap['l3-three-chords']?.completed ? 1 : 0) +
        (progressMap['l3-pop-progression']?.completed ? 1 : 0) +
        '/2',
    },
    {
      id: 'ach-streak-3',
      iconKey: 'flame',
      title: isKids ? 'Sahabat Piano 3 Hari' : 'Streak Latihan 3 Hari',
      description: isKids
        ? 'Berlatih 3 hari berturut-turut tanpa bolong'
        : 'Menjaga konsistensi latihan 3 hari berturut-turut.',
      unlocked: streakDays >= 3,
      progressText: `${Math.min(3, streakDays)}/3 hr`,
    },
    {
      id: 'ach-perfect-98',
      iconKey: 'perfect',
      title: isKids ? 'Bintang Sempurna!' : 'Akurasi Konser 98%+',
      description: isKids
        ? 'Meraih akurasi 98–100% pada sebuah lagu'
        : 'Mencapai akurasi nyaris sempurna (≥ 98%) pada satu materi.',
      unlocked: maxAccuracy >= 98,
      progressText: `${Math.min(98, maxAccuracy)}/98%`,
    },
    {
      id: 'ach-anime-pop',
      iconKey: 'anime',
      title: isKids ? 'Petualang Lagu Ghibli & Pop' : 'Eksplorasi Repertoar Bebas',
      description: isKids
        ? 'Memainkan 2 lagu seru di Mode Bebas (Ghibli / Pop / Anime)'
        : 'Menyelesaikan 2 aransemen di koleksi Mode Bebas.',
      unlocked: freePlayDone >= 2,
      progressText: `${Math.min(2, freePlayDone)}/2`,
    },
    {
      id: 'ach-stars-50',
      iconKey: 'star50',
      title: isKids ? 'Maestro 50 Bintang!' : 'Kolektor 50 Bintang',
      description: isKids
        ? 'Mengumpulkan 50 Bintang Emas di perjalanan pianomu!'
        : 'Meraih total 50 bintang dari seluruh kurikulum & lagu.',
      unlocked: totalStars >= 50,
      progressText: `${Math.min(50, totalStars)}/50 ★`,
    },
  ];
}

export function getAudienceRankFromXp(
  xp: number,
  audienceMode: AudienceMode
): {
  title: string;
  nextTitle: string;
  nextThreshold: number;
  progressPercent: number;
} {
  const ranks =
    audienceMode === 'kids'
      ? [
          { min: 0, title: 'Penjelajah Nada' },
          { min: 350, title: 'Ksatria Melodi' },
          { min: 950, title: 'Kapten Irama' },
          { min: 1900, title: 'Bintang Panggung' },
          { min: 3400, title: 'Pahlawan Konser' },
          { min: 5500, title: 'Maestro Cilik' },
        ]
      : [
          { min: 0, title: 'Pemula' },
          { min: 350, title: 'Pelajar Piano' },
          { min: 950, title: 'Pianis Muda' },
          { min: 1900, title: 'Musisi Studio' },
          { min: 3400, title: 'Pianis Konser' },
          { min: 5500, title: 'Virtuoso' },
        ];

  let idx = 0;
  for (let i = 0; i < ranks.length; i++) {
    if (xp >= ranks[i].min) idx = i;
  }

  const current = ranks[idx];
  const next = ranks[Math.min(idx + 1, ranks.length - 1)];
  if (idx === ranks.length - 1) {
    return {
      title: current.title,
      nextTitle: audienceMode === 'kids' ? 'Juara Tertinggi!' : 'Mastery Penuh',
      nextThreshold: current.min,
      progressPercent: 100,
    };
  }
  const span = next.min - current.min;
  const pct = Math.min(100, Math.round(((xp - current.min) / span) * 100));
  return {
    title: current.title,
    nextTitle: next.title,
    nextThreshold: next.min,
    progressPercent: pct,
  };
}
