export type Hand = 'right' | 'left';
export type HandsMode = 'right' | 'left' | 'both';
export type StageViewMode = 'hybrid' | 'staff' | 'falling';
export type InputMode = 'mic' | 'midi' | 'touch';
export type PracticeMode = 'wait' | 'rhythm';
export type AppTab = 'journey' | 'songs' | 'studio' | 'profile';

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
  inputMode: InputMode;
  durationSec: number;
  xpEarned: number;
  isNewBest: boolean;
}
