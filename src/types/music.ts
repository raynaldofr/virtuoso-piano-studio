export type Hand = 'right' | 'left';
export type HandsMode = 'right' | 'left' | 'both';
export type StageViewMode = 'hybrid' | 'staff' | 'falling';
export type InputMode = 'mic' | 'midi' | 'touch';
export type PracticeMode = 'wait' | 'rhythm';
export type AppTab = 'journey' | 'songs' | 'collection' | 'studio' | 'profile' | 'admin';
export type PinAccountStatus = 'pending' | 'approved' | 'declined';
export type AudienceMode = 'kids' | 'adult';
export type LessonPhase = 'technique' | 'rhythm' | 'song' | 'exam';

export interface NoteSpec {
  /** Standard MIDI note number (Middle C = C4 = 60) */
  midi: number;
  hand: Hand;
  /** Standard piano finger number: 1 (thumb) to 5 (pinky) */
  finger?: 1 | 2 | 3 | 4 | 5;
  /** Duration in beats; defaults to parent step durationBeats */
  durationBeats?: number;
}

export interface LessonStep {
  /** Start beat from 0 */
  beat: number;
  /** Step duration in beats (quarter note = 1) */
  durationBeats: number;
  /** Target notes the player must play at this step (1 = single note, 2+ = chord/two-hand) */
  notes: NoteSpec[];
  /** Optional chord symbol displayed above staff (e.g. "C", "Am", "G7") */
  chordLabel?: string;
  /** Optional soft backing accompaniment MIDI notes (played in demo/rhythm mode) */
  backingNotes?: number[];
}

export interface Lesson {
  id: string;
  levelNumber: number;
  orderInLevel: number;
  isSong: boolean;
  /** Structured pedagogical stage within the level */
  phase?: LessonPhase;
  /** Final graduation exam / Boss Stage for the level */
  isBossExam?: boolean;
  /** Optional playful title shown when Kids Mode is active */
  kidsTitle?: string;
  /** True for unlocked Free-Play Repertoire (Anime, Ghibli, Taylor Swift, Indie Pop) */
  isFreePlaySong?: boolean;
  /** Optional style tag for Free-Play filtering (e.g. 'Ghibli', 'Pop', 'Anime', 'Ballad') */
  styleTag?: 'Ghibli' | 'Pop' | 'Anime' | 'Ballad' | 'Klasik';
  title: string;
  subtitle: string;
  composer: string;
  category: string;
  bpm: number;
  timeSignature: [number, number];
  keySignature: string;
  hands: HandsMode;
  difficultyLabel: 'Pemula' | 'Dasar' | 'Menengah' | 'Lanjutan' | 'Mahir';
  estimatedMinutes: number;
  /** Suggested visible keyboard range */
  minMidi: number;
  maxMidi: number;
  /** Explicit starting hand placement coaching text */
  handPositionHint?: string;
  introSummary: string;
  introTips: string[];
  steps: LessonStep[];
}

export interface CurriculumLevel {
  levelNumber: number;
  title: string;
  kidsIslandTitle?: string;
  kidsMascotId?: 'cat' | 'bunny' | 'dolphin' | 'panda' | 'owl' | 'dragon';
  subtitle: string;
  badgeLabel: string;
  description: string;
  skillsGained: string[];
  /** Minimum lessons from previous level required to unlock (0 for level 1) */
  unlockRequirementText: string;
}

export interface DetectedNote {
  midi: number;
  name: string;
  frequency: number;
  cents: number;
  confidence: number;
  isOnset: boolean;
}

export interface PitchFrame {
  /** Primary monophonic pitch detected via YIN (null if silent or ambiguous) */
  primary: DetectedNote | null;
  /** All active sounding MIDI notes detected via hybrid YIN + polyphonic FFT harmonic templates */
  activeNotes: DetectedNote[];
  /** Quick lookup set of active MIDI numbers */
  activeMidis: number[];
  /** Real-time normalized microphone input volume (0 to 1) */
  rmsLevel: number;
  /** Whether sound exceeds noise gate */
  isSounding: boolean;
  /** Recognized chord name if >= 2 notes are sounding (e.g. "C Major", "Am7") */
  chordName: string | null;
  timestamp: number;
}

export interface CalibrationResult {
  ambientRms: number;
  noiseFloorDb: number;
  quality: 'ideal' | 'moderate' | 'noisy';
  message: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  xp: number;
  streakDays: number;
  lastPracticeDate: string;
  unlockedLevel: number;
  freeAccessMode: boolean;
  preferredViewMode: StageViewMode;
  preferredInputMode: InputMode;
  micSensitivity: number;
  createdAt: string;
  updatedAt: string;
}

export interface LessonProgressRecord {
  id?: string;
  ownerId: string;
  lessonId: string;
  levelNumber: number;
  bestAccuracy: number;
  bestScore: number;
  stars: number;
  completed: boolean;
  attempts: number;
  bestTempoPercent: number;
  updatedAt: string;
}

export interface PracticeSessionRecord {
  id?: string;
  ownerId: string;
  lessonId: string;
  lessonTitle: string;
  levelNumber: number;
  accuracy: number;
  score: number;
  stars: number;
  maxCombo: number;
  tempoPercent: number;
  inputMode: InputMode;
  durationSec: number;
  playedAt: string;
}

export interface SessionSummary {
  lesson: Lesson;
  accuracy: number;
  score: number;
  stars: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  missCount: number;
  tempoPercent: number;
  practiceMode?: PracticeMode;
  weakBars?: [number, number] | null;
  inputMode: InputMode;
  durationSec: number;
  xpEarned: number;
  isNewBest: boolean;
}

/** Super Admin-only registry entry in /pianoPinAccounts/{usernameKey} */
export interface PinAccountRecord {
  accountId: string;
  usernameKey: string;
  displayName: string;
  authKey: string;
  status: PinAccountStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string;
  reviewedBy: string;
}

/** Capability-keyed status lookup doc in /pianoPinAuth/{authKey} */
export interface PinAuthRecord {
  accountId: string;
  usernameKey: string;
  displayName: string;
  status: PinAccountStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

/** Capability-keyed cloud workspace doc in /pianoPinWorkspaces/{authKey} */
export interface PinWorkspaceRecord {
  uid: string;
  usernameKey: string;
  displayName: string;
  xp: number;
  streakDays: number;
  lastPracticeDate: string;
  unlockedLevel: number;
  freeAccessMode: boolean;
  preferredViewMode: StageViewMode;
  preferredInputMode: InputMode;
  micSensitivity: number;
  progressMap: Record<string, LessonProgressRecord>;
  recentSessions: PracticeSessionRecord[];
  completedLessonsCount: number;
  totalStars: number;
  createdAt: string;
  approvedAt: string;
  updatedAt: string;
}

/** Active PIN login session persisted locally on device */
export interface ActivePinSession {
  authKey: string;
  accountId: string;
  usernameKey: string;
  displayName: string;
}

/** Unified user row for Super Admin User & Progress Dashboard */
export interface AdminUserOverview {
  id: string;
  accountType: 'gmail' | 'pin';
  displayName: string;
  identifier: string; // email for gmail, @usernameKey for pin
  usernameKey?: string;
  authKey?: string;
  photoURL?: string;
  status: 'active' | PinAccountStatus;
  joinedAt: string;
  approvedAt?: string;
  lastPracticeDate: string;
  unlockedLevel: number;
  xp: number;
  streakDays: number;
  completedLessonsCount: number;
  totalStars: number;
  totalSessionsCount: number;
  progressMap: Record<string, LessonProgressRecord>;
  recentSessions: PracticeSessionRecord[];
}
