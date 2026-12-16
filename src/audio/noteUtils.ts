const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const BLACK_KEY_PC = new Set([1, 3, 6, 8, 10]);

/** Maps pitch class (0..11) to diatonic letter index within octave (C=0, D=1, E=2, F=3, G=4, A=5, B=6) */
const PC_TO_DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] as const;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidiFloat(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function frequencyToNoteInfo(freq: number): {
  midi: number;
  name: string;
  cents: number;
} {
  const exact = frequencyToMidiFloat(freq);
  const midi = Math.round(exact);
  const cents = Math.round((exact - midi) * 100);
  return {
    midi,
    name: midiToNoteName(midi),
    cents,
  };
}

export function midiToNoteName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_SHARP[pc]}${octave}`;
}

export function midiToPitchClassName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  return NOTE_NAMES_SHARP[pc];
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return BLACK_KEY_PC.has(pc);
}

/**
 * Returns diatonic staff step relative to C4 (Middle C = 0).
 * E4 (bottom line of treble clef) = 2.
 * F5 (top line of treble clef) = 10.
 * A3 (top line of bass clef) = -2.
 * G2 (bottom line of bass clef) = -10.
 */
export function midiToDiatonicStep(midi: number): {
  stepFromC4: number;
  isSharp: boolean;
} {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const diatonicInOctave = PC_TO_DIATONIC[pc];
  const stepFromC4 = (octave - 4) * 7 + diatonicInOctave;
  return {
    stepFromC4,
    isSharp: BLACK_KEY_PC.has(pc),
  };
}

/**
 * Computes piano keyboard layout coordinates normalized to [0..1] across [minMidi..maxMidi].
 * Ensures both FallingNotesCanvas and PianoKeyboard align pixel-for-pixel.
 */
export interface KeyGeometry {
  midi: number;
  isBlack: boolean;
  /** Left position in normalized [0..1] units of keyboard width */
  left: number;
  /** Width in normalized [0..1] units */
  width: number;
  /** Center X in normalized [0..1] units */
  center: number;
  label: string;
}

export function buildKeyboardLayout(minMidi: number, maxMidi: number): {
  keys: KeyGeometry[];
  whiteCount: number;
  byMidi: Map<number, KeyGeometry>;
} {
  // Ensure keyboard starts and ends on white keys for clean framing
  let start = minMidi;
  let end = maxMidi;
  if (isBlackKey(start)) start -= 1;
  if (isBlackKey(end)) end += 1;

  const whiteMidis: number[] = [];
  for (let m = start; m <= end; m++) {
    if (!isBlackKey(m)) whiteMidis.push(m);
  }
  const whiteCount = Math.max(whiteMidis.length, 1);
  const whiteWidth = 1 / whiteCount;
  const blackWidth = whiteWidth * 0.62;

  const whiteIndexMap = new Map<number, number>();
  whiteMidis.forEach((m, idx) => whiteIndexMap.set(m, idx));

  const keys: KeyGeometry[] = [];
  const byMidi = new Map<number, KeyGeometry>();

  // Slight realistic offsets for black keys inside piano groups (C#, D#, F#, G#, A#)
  const blackOffsetFactor: Record<number, number> = {
    1: -0.06, // C# slightly left
    3: 0.06, // D# slightly right
    6: -0.07, // F# slightly left
    8: 0.0, // G# centered
    10: 0.07, // A# slightly right
  };

  for (let m = start; m <= end; m++) {
    const black = isBlackKey(m);
    if (!black) {
      const idx = whiteIndexMap.get(m)!;
      const left = idx * whiteWidth;
      const geom: KeyGeometry = {
        midi: m,
        isBlack: false,
        left,
        width: whiteWidth,
        center: left + whiteWidth / 2,
        label: midiToNoteName(m),
      };
      keys.push(geom);
      byMidi.set(m, geom);
    } else {
      const prevWhiteIdx = whiteIndexMap.get(m - 1) ?? 0;
      const pc = ((m % 12) + 12) % 12;
      const nudge = (blackOffsetFactor[pc] ?? 0) * whiteWidth;
      const center = (prevWhiteIdx + 1) * whiteWidth + nudge;
      const left = center - blackWidth / 2;
      const geom: KeyGeometry = {
        midi: m,
        isBlack: true,
        left,
        width: blackWidth,
        center,
        label: midiToNoteName(m),
      };
      keys.push(geom);
      byMidi.set(m, geom);
    }
  }

  return { keys, whiteCount, byMidi };
}

interface ChordTemplate {
  suffix: string;
  intervals: number[];
}

const CHORD_TEMPLATES: ChordTemplate[] = [
  { suffix: ' Major', intervals: [0, 4, 7] },
  { suffix: 'm', intervals: [0, 3, 7] },
  { suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { suffix: 'm7', intervals: [0, 3, 7, 10] },
  { suffix: '7', intervals: [0, 4, 7, 10] },
  { suffix: 'dim', intervals: [0, 3, 6] },
  { suffix: 'aug', intervals: [0, 4, 8] },
  { suffix: 'sus2', intervals: [0, 2, 7] },
  { suffix: 'sus4', intervals: [0, 5, 7] },
  { suffix: 'add9', intervals: [0, 2, 4, 7] },
  { suffix: '5 (Power)', intervals: [0, 7] },
];

/**
 * Identifies a chord name from a set of sounding MIDI notes (supports inversions).
 */
export function identifyChordName(midis: number[]): string | null {
  if (midis.length < 2) return null;
  const sorted = [...new Set(midis)].sort((a, b) => a - b);
  const pcs = [...new Set(sorted.map((m) => ((m % 12) + 12) % 12))];
  if (pcs.length < 2) return null;

  const bassPc = ((sorted[0] % 12) + 12) % 12;

  // Prefer matches rooted on the lowest note first, then inversions
  const candidateRoots = [bassPc, ...pcs.filter((p) => p !== bassPc)];

  for (const root of candidateRoots) {
    const intervals = pcs
      .map((p) => (p - root + 12) % 12)
      .sort((a, b) => a - b);

    for (const tmpl of CHORD_TEMPLATES) {
      if (
        tmpl.intervals.length === intervals.length &&
        tmpl.intervals.every((iv, idx) => iv === intervals[idx])
      ) {
        const rootName = NOTE_NAMES_SHARP[root];
        const slash = root !== bassPc ? `/${NOTE_NAMES_SHARP[bassPc]}` : '';
        return `${rootName}${tmpl.suffix}${slash}`;
      }
    }
  }

  return null;
}

/** Computer QWERTY keyboard mapping to 1.5 octaves (C4 to E5) for desktop testing */
export const QWERTY_TO_MIDI: Record<string, number> = {
  z: 48, // C3
  x: 50, // D3
  c: 52, // E3
  v: 53, // F3
  b: 55, // G3
  n: 57, // A3
  m: 59, // B3
  a: 60, // C4 (Middle C)
  w: 61, // C#4
  s: 62, // D4
  e: 63, // D#4
  d: 64, // E4
  f: 65, // F4
  t: 66, // F#4
  g: 67, // G4
  y: 68, // G#4
  h: 69, // A4
  u: 70, // A#4
  j: 71, // B4
  k: 72, // C5
  o: 73, // C#5
  l: 74, // D5
  p: 75, // D#5
  ';': 76, // E5
};

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}d` : `${rem}d`;
}

export function getRankFromXp(xp: number): {
  title: string;
  nextTitle: string;
  nextThreshold: number;
  progressPercent: number;
} {
  const ranks = [
    { min: 0, title: 'Pemula' },
    { min: 250, title: 'Pelajar Piano' },
    { min: 700, title: 'Pianis Muda' },
    { min: 1500, title: 'Musisi Studio' },
    { min: 2800, title: 'Pianis Konser' },
    { min: 4500, title: 'Virtuoso' },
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
      nextTitle: 'Mastery Penuh',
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
