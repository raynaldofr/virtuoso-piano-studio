import { Hand, Lesson, LessonStep, NoteSpec } from '../types/music';
import { ParsedMidiFile, parseMidiFile } from '../audio/midiFileParser';
import { BUNDLED_MIDI_SONGS } from './bundledMidiSongs';

/**
 * Koleksi Lagu — full-length song collection grouped by category.
 *
 * The Klasik shelf ships complete public-domain pieces. Film soundtracks and
 * pop songs are still under copyright, so those shelves are filled by the
 * player importing MIDI files they own or have licensed (see importedSongs.ts).
 */

export type CollectionCategoryId =
  | 'pixar'
  | 'disney'
  | 'ghibli'
  | 'klasik'
  | 'rakyat-dunia'
  | 'pop-indo'
  | 'pop-internasional';

export interface CollectionCategory {
  id: CollectionCategoryId;
  title: string;
  emoji: string;
  description: string;
  /** True when the shelf ships built-in public-domain songs */
  hasBuiltIn: boolean;
}

export const COLLECTION_CATEGORIES: CollectionCategory[] = [
  {
    id: 'pixar',
    title: 'OST Pixar',
    emoji: '🎈',
    description: 'Tema film Pixar dari file MIDI milikmu',
    hasBuiltIn: false,
  },
  {
    id: 'disney',
    title: 'Disney',
    emoji: '🏰',
    description: 'Lagu-lagu Disney dari file MIDI milikmu',
    hasBuiltIn: false,
  },
  {
    id: 'ghibli',
    title: 'Studio Ghibli',
    emoji: '🍃',
    description: 'Musik film Ghibli dari file MIDI milikmu',
    hasBuiltIn: false,
  },
  {
    id: 'klasik',
    title: 'Klasik',
    emoji: '🎼',
    description: 'Karya klasik domain publik, versi lengkap siap dimainkan',
    hasBuiltIn: true,
  },
  {
    id: 'rakyat-dunia',
    title: 'Lagu Rakyat & Natal',
    emoji: '🎻',
    description: 'Lagu rakyat dan lagu Natal klasik dari berbagai negara, versi lengkap',
    hasBuiltIn: true,
  },
  {
    id: 'pop-indo',
    title: 'Pop Indonesia',
    emoji: '🇮🇩',
    description: 'Lagu pop Indonesia dari file MIDI milikmu',
    hasBuiltIn: false,
  },
  {
    id: 'pop-internasional',
    title: 'Pop Internasional',
    emoji: '🌍',
    description: 'Lagu pop dunia dari file MIDI milikmu',
    hasBuiltIn: false,
  },
];

export interface CollectionSong {
  id: string;
  title: string;
  composer: string;
  categoryId: CollectionCategoryId;
  durationSec: number;
  bpm: number;
  timeSignature: [number, number];
  hands: Lesson['hands'];
  source: 'built-in' | 'bundled-midi' | 'imported';
  /** Short note on what part of the work is included */
  editionNote?: string;
  /** Licence / transcription credit for bundled scores */
  credit?: string;
  /** Ready lesson (built-in & imported songs) */
  lesson?: Lesson;
  /** Bundled MIDI file served from /public, loaded when the song is opened */
  midiUrl?: string;
  /** Playback speed factor for bundled files whose score has no tempo mark */
  tempoScale?: number;
  importId?: string;
}

export function songFromLesson(
  lesson: Lesson,
  categoryId: CollectionCategoryId,
  source: CollectionSong['source'],
  extra?: Partial<CollectionSong>
): CollectionSong {
  return {
    id: lesson.id,
    title: lesson.title,
    composer: lesson.composer,
    categoryId,
    durationSec: lessonDurationSec(lesson),
    bpm: lesson.bpm,
    timeSignature: lesson.timeSignature,
    hands: lesson.hands,
    source,
    lesson,
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Shared step builder
// ---------------------------------------------------------------------------

interface TimedNote {
  midi: number;
  hand: Hand;
  beat: number;
  dur: number;
}

/** Merge timed notes into practice steps; notes closer than `mergeBeats` share a step. */
export function timedNotesToSteps(notes: TimedNote[], mergeBeats = 0.001): LessonStep[] {
  const sorted = [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  const groups: TimedNote[][] = [];
  for (const n of sorted) {
    const last = groups[groups.length - 1];
    if (last && n.beat - last[0].beat <= mergeBeats) {
      if (!last.some((x) => x.midi === n.midi)) last.push(n);
    } else {
      groups.push([n]);
    }
  }

  return groups.map((group, i) => {
    const beat = group[0].beat;
    const next = groups[i + 1];
    const longest = Math.max(...group.map((n) => n.dur));
    const durationBeats = next ? Math.max(0.05, next[0].beat - beat) : longest;
    return {
      beat: round4(beat),
      durationBeats: round4(durationBeats),
      notes: group.map(
        (n): NoteSpec => ({ midi: n.midi, hand: n.hand, durationBeats: round4(n.dur) })
      ),
    };
  });
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" → 60, "F#5" → 78, "Bb3" → 58 */
export function noteNameToMidi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Nama not tidak valid: ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + NOTE_INDEX[m[1]] + acc;
}

/**
 * Parse a compact voice string such as "D5/1 G4/.5 r/1 C4+E4/2".
 * Each token is pitch(es)/beats; "r" is a rest; "+" stacks a chord.
 */
function voice(src: string, hand: Hand, startBeat = 0): { notes: TimedNote[]; end: number } {
  let beat = startBeat;
  const notes: TimedNote[] = [];
  for (const tok of src.trim().split(/\s+/)) {
    const [pitch, durStr] = tok.split('/');
    const dur = Number(durStr);
    if (!Number.isFinite(dur) || dur <= 0) throw new Error(`Durasi tidak valid: ${tok}`);
    if (pitch !== 'r') {
      for (const p of pitch.split('+')) {
        notes.push({ midi: noteNameToMidi(p), hand, beat, dur });
      }
    }
    beat += dur;
  }
  return { notes, end: beat };
}

/** Lay out sections in order (repeats included); each section has a right & left voice. */
function arrange(
  sections: Record<string, { rh: string; lh: string }>,
  order: string[]
): TimedNote[] {
  const out: TimedNote[] = [];
  let beat = 0;
  for (const key of order) {
    const sec = sections[key];
    const rh = voice(sec.rh, 'right', beat);
    const lh = voice(sec.lh, 'left', beat);
    out.push(...rh.notes, ...lh.notes);
    beat = Math.max(rh.end, lh.end);
  }
  return out;
}

interface BuildMeta {
  id: string;
  title: string;
  subtitle: string;
  composer: string;
  categoryLabel: string;
  bpm: number;
  timeSignature: [number, number];
  keySignature: string;
  difficultyLabel: Lesson['difficultyLabel'];
  introSummary: string;
  introTips: string[];
  handPositionHint?: string;
}

function buildLesson(meta: BuildMeta, steps: LessonStep[]): Lesson {
  const allMidis = steps.flatMap((s) => s.notes.map((n) => n.midi));
  const hasLeft = steps.some((s) => s.notes.some((n) => n.hand === 'left'));
  const hasRight = steps.some((s) => s.notes.some((n) => n.hand === 'right'));
  const totalBeats = steps.length
    ? steps[steps.length - 1].beat + steps[steps.length - 1].durationBeats
    : 4;
  return {
    id: meta.id,
    levelNumber: 4,
    orderInLevel: 500,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Klasik',
    title: meta.title,
    subtitle: meta.subtitle,
    composer: meta.composer,
    category: `Koleksi · ${meta.categoryLabel}`,
    bpm: meta.bpm,
    timeSignature: meta.timeSignature,
    keySignature: meta.keySignature,
    hands: hasLeft && hasRight ? 'both' : hasLeft ? 'left' : 'right',
    difficultyLabel: meta.difficultyLabel,
    estimatedMinutes: Math.max(1, Math.round(((totalBeats / meta.bpm) * 60 * 3) / 60)),
    minMidi: allMidis.length ? Math.min(...allMidis) : 48,
    maxMidi: allMidis.length ? Math.max(...allMidis) : 84,
    handPositionHint: meta.handPositionHint,
    introSummary: meta.introSummary,
    introTips: meta.introTips,
    steps,
  };
}

export function lessonDurationSec(lesson: Lesson): number {
  if (lesson.steps.length === 0) return 0;
  const last = lesson.steps[lesson.steps.length - 1];
  const totalBeats = last.beat + last.durationBeats;
  return (totalBeats / lesson.bpm) * 60;
}

// ---------------------------------------------------------------------------
// Klasik — complete public-domain pieces
// ---------------------------------------------------------------------------

function minuetInG(): Lesson {
  const sections = {
    A: {
      rh: `D5/1 G4/.5 A4/.5 B4/.5 C5/.5  D5/1 G4/1 G4/1
           E5/1 C5/.5 D5/.5 E5/.5 F#5/.5  G5/1 G4/1 G4/1
           C5/1 D5/.5 C5/.5 B4/.5 A4/.5  B4/1 C5/.5 B4/.5 A4/.5 G4/.5
           F#4/1 G4/.5 A4/.5 B4/.5 G4/.5  A4/3
           D5/1 G4/.5 A4/.5 B4/.5 C5/.5  D5/1 G4/1 G4/1
           E5/1 C5/.5 D5/.5 E5/.5 F#5/.5  G5/1 G4/1 G4/1
           C5/1 D5/.5 C5/.5 B4/.5 A4/.5  B4/1 C5/.5 B4/.5 A4/.5 G4/.5
           A4/1 B4/.5 A4/.5 G4/.5 F#4/.5  G4/3`,
      lh: `G3+B3/2 A3/1  B3/3  C4/3  B3/3  A3/3  G3/3  D4/1 B3/1 G3/1  D4/1 D3/.5 C4/.5 B3/.5 A3/.5
           B3/2 A3/1  G3/1 B3/1 G3/1  C4/3  B3/1 C4/.5 B3/.5 A3/.5 G3/.5
           A3/2 F#3/1  G3/2 B3/1  C4/1 D4/1 D3/1  G3/2 G2/1`,
    },
    B: {
      rh: `B5/1 G5/.5 A5/.5 B5/.5 G5/.5  A5/1 D5/.5 E5/.5 F#5/.5 D5/.5
           G5/1 E5/.5 F#5/.5 G5/.5 D5/.5  C#5/1 B4/.5 C#5/.5 A4/1
           A4/.5 B4/.5 C#5/.5 D5/.5 E5/.5 F#5/.5  G5/1 F#5/1 E5/1
           F#5/1 A4/1 C#5/1  D5/3
           D5/1 G4/.5 F#4/.5 G4/1  E5/1 G4/.5 F#4/.5 G4/1
           D5/1 C5/1 B4/1  A4/.5 G4/.5 F#4/.5 G4/.5 A4/1
           D4/.5 E4/.5 F#4/.5 G4/.5 A4/.5 B4/.5  C5/1 B4/1 A4/1
           B4/.5 D5/.5 G4/1 F#4/1  G4/3`,
      lh: `G3/3  F#3/3  E3/2 G3/1  A3/2 A2/1
           A3/3  B3/1 D4/1 C#4/1  D4/1 F#3/1 A3/1  D4/1 D3/1 C4/1
           B3/3  C4/3  B3/1 A3/1 G3/1  D3/3
           F#3/3  E3/2 F#3/1  G3/1 B2/1 D3/1  G2/3`,
    },
  };
  const steps = timedNotesToSteps(arrange(sections, ['A', 'A', 'B', 'B']));
  return buildLesson(
    {
      id: 'koleksi-klasik-minuet-g',
      title: 'Minuet in G Mayor, BWV Anh. 114',
      subtitle: 'Versi lengkap 32 birama dengan semua pengulangan (A-A-B-B)',
      composer: 'Christian Petzold (Notebook for Anna Magdalena Bach)',
      categoryLabel: 'Klasik',
      bpm: 120,
      timeSignature: [3, 4],
      keySignature: 'G Mayor',
      difficultyLabel: 'Menengah',
      handPositionHint: 'Tangan kanan mulai di G4 dengan jempol, tangan kiri di G3.',
      introSummary:
        'Minuet barok paling terkenal, dimainkan penuh dari awal sampai akhir termasuk tanda ulang.',
      introTips: [
        'Jaga ketukan 3/4 yang ringan, tekanan di ketukan pertama.',
        'Bagian B pindah sebentar ke D Mayor, perhatikan C#.',
      ],
    },
    steps
  );
}

function preludeInC(): Lesson {
  // Each bar: five-note chord voiced n1 n2 (left) n3 n4 n5 (right),
  // played as n1 n2 n3 n4 n5 n3 n4 n5 twice in sixteenths.
  const bars: string[][] = [
    ['C4', 'E4', 'G4', 'C5', 'E5'],
    ['C4', 'D4', 'A4', 'D5', 'F5'],
    ['B3', 'D4', 'G4', 'D5', 'F5'],
    ['C4', 'E4', 'G4', 'C5', 'E5'],
    ['C4', 'E4', 'A4', 'E5', 'A5'],
    ['C4', 'D4', 'F#4', 'A4', 'D5'],
    ['B3', 'D4', 'G4', 'D5', 'G5'],
    ['B3', 'C4', 'E4', 'G4', 'C5'],
    ['A3', 'C4', 'E4', 'G4', 'C5'],
    ['D3', 'A3', 'D4', 'F#4', 'C5'],
    ['G3', 'B3', 'D4', 'G4', 'B4'],
    ['G3', 'Bb3', 'E4', 'G4', 'C#5'],
    ['F3', 'A3', 'D4', 'A4', 'D5'],
    ['F3', 'Ab3', 'D4', 'F4', 'B4'],
    ['E3', 'G3', 'C4', 'G4', 'C5'],
    ['E3', 'F3', 'A3', 'C4', 'F4'],
    ['D3', 'F3', 'A3', 'C4', 'F4'],
    ['G2', 'D3', 'G3', 'B3', 'F4'],
    ['C3', 'E3', 'G3', 'C4', 'E4'],
    ['C3', 'G3', 'Bb3', 'C4', 'E4'],
    ['F2', 'F3', 'A3', 'C4', 'E4'],
    ['F#2', 'C3', 'A3', 'C4', 'Eb4'],
    ['Ab2', 'F3', 'B3', 'C4', 'D4'],
    ['G2', 'F3', 'G3', 'B3', 'D4'],
    ['G2', 'E3', 'G3', 'C4', 'E4'],
    ['G2', 'D3', 'G3', 'C4', 'F4'],
    ['G2', 'D3', 'G3', 'B3', 'F4'],
    ['G2', 'Eb3', 'A3', 'C4', 'F#4'],
    ['G2', 'E3', 'G3', 'C4', 'G4'],
    ['G2', 'D3', 'G3', 'C4', 'F4'],
    ['G2', 'D3', 'G3', 'B3', 'F4'],
    ['C2', 'C3', 'G3', 'Bb3', 'E4'],
  ];

  const notes: TimedNote[] = [];
  const s = 0.25;
  bars.forEach((chord, barIdx) => {
    const base = barIdx * 4;
    const [n1, n2, n3, n4, n5] = chord.map(noteNameToMidi);
    for (const half of [0, 2]) {
      const b = base + half;
      notes.push({ midi: n1, hand: 'left', beat: b, dur: 2 });
      notes.push({ midi: n2, hand: 'left', beat: b + s, dur: 7 * s });
      [n3, n4, n5, n3, n4, n5].forEach((m, i) =>
        notes.push({ midi: m, hand: 'right', beat: b + (i + 2) * s, dur: s })
      );
    }
  });

  // Coda: bars 33–35
  let b = bars.length * 4;
  notes.push({ midi: noteNameToMidi('C2'), hand: 'left', beat: b, dur: 4 });
  notes.push({ midi: noteNameToMidi('C3'), hand: 'left', beat: b + s, dur: 15 * s });
  ['F3', 'A3', 'C4', 'F4', 'C4', 'A3', 'C4', 'A3', 'F3', 'A3', 'F3', 'D3', 'F3', 'D3'].forEach(
    (n, i) => notes.push({ midi: noteNameToMidi(n), hand: 'right', beat: b + (i + 2) * s, dur: s })
  );
  b += 4;
  notes.push({ midi: noteNameToMidi('C2'), hand: 'left', beat: b, dur: 4 });
  notes.push({ midi: noteNameToMidi('B2'), hand: 'left', beat: b + s, dur: 15 * s });
  ['G4', 'B4', 'D5', 'F5', 'D5', 'B4', 'D5', 'B4', 'G4', 'B4', 'D4', 'F4', 'E4', 'D4'].forEach(
    (n, i) => notes.push({ midi: noteNameToMidi(n), hand: 'right', beat: b + (i + 2) * s, dur: s })
  );
  b += 4;
  notes.push({ midi: noteNameToMidi('C2'), hand: 'left', beat: b, dur: 4 });
  notes.push({ midi: noteNameToMidi('C3'), hand: 'left', beat: b, dur: 4 });
  ['E4', 'G4', 'C5'].forEach((n) =>
    notes.push({ midi: noteNameToMidi(n), hand: 'right', beat: b, dur: 4 })
  );

  return buildLesson(
    {
      id: 'koleksi-klasik-prelude-c',
      title: 'Prelude No. 1 in C Mayor, BWV 846',
      subtitle: 'Versi lengkap 35 birama dari Well-Tempered Clavier, Buku I',
      composer: 'Johann Sebastian Bach',
      categoryLabel: 'Klasik',
      bpm: 66,
      timeSignature: [4, 4],
      keySignature: 'C Mayor',
      difficultyLabel: 'Lanjutan',
      handPositionHint:
        'Tangan kiri memegang dua not bawah tiap birama, tangan kanan memutar tiga not atas.',
      introSummary:
        'Seluruh prelude Bach dari birama pertama sampai akor penutup, dengan pola arpeggio aslinya.',
      introTips: [
        'Setiap birama memakai satu bentuk akor, hafalkan bentuknya dulu.',
        'Tahan not bas tangan kiri selama setengah birama.',
      ],
    },
    timedNotesToSteps(notes)
  );
}

function odeToJoy(): Lesson {
  const A1 = 'E4/1 E4/1 F4/1 G4/1  G4/1 F4/1 E4/1 D4/1  C4/1 C4/1 D4/1 E4/1';
  const sections = {
    A: { rh: `${A1}  E4/1.5 D4/.5 D4/2`, lh: 'C3+G3/4 G2+G3/4 C3+G3/4 G2+G3/4' },
    A2: { rh: `${A1}  D4/1.5 C4/.5 C4/2`, lh: 'C3+G3/4 G2+G3/4 C3+G3/4 G2/2 C3/2' },
    B: {
      rh: 'D4/1 D4/1 E4/1 C4/1  D4/1 E4/.5 F4/.5 E4/1 C4/1  D4/1 E4/.5 F4/.5 E4/1 D4/1  C4/1 D4/1 G3/2',
      lh: 'G2+G3/4 C3+G3/4 G2+G3/4 C3/2 G2/2',
    },
  };
  return buildLesson(
    {
      id: 'koleksi-klasik-ode-to-joy',
      title: 'Ode to Joy — Tema Lengkap',
      subtitle: 'Tema utama Simfoni No. 9 lengkap dengan bagian tengah dan pengulangan',
      composer: 'Ludwig van Beethoven',
      categoryLabel: 'Klasik',
      bpm: 108,
      timeSignature: [4, 4],
      keySignature: 'C Mayor',
      difficultyLabel: 'Dasar',
      handPositionHint: 'Tangan kanan di posisi C (C4–G4), tangan kiri di C3.',
      introSummary: 'Tema "Ode an die Freude" utuh: A, A, lalu B–A dua kali seperti di simfoni.',
      introTips: ['Perhatikan ritme titik di akhir tiap frasa.', 'Bagian B turun ke G3, ibu jari geser sebentar.'],
    },
    timedNotesToSteps(arrange(sections, ['A', 'A2', 'B', 'A2', 'B', 'A2']))
  );
}

function brahmsLullaby(): Lesson {
  const verse = {
    rh: `E4/.5 E4/.5  G4/2 E4/.5 E4/.5  G4/2 E4/.5 G4/.5  C5/1 B4/1.5 A4/.5
         A4/1 G4/1 D4/.5 E4/.5  F4/1 D4/1 D4/.5 E4/.5  F4/2 D4/.5 F4/.5
         B4/.5 A4/.5 G4/1 B4/1  C5/2 C4/.5 C4/.5  C5/2 A4/.5 F4/.5
         G4/2 E4/.5 C4/.5  F4/1 G4/1 A4/1  G4/2 C4/.5 C4/.5
         C5/2 A4/.5 F4/.5  G4/2 E4/.5 C4/.5  F4/1 E4/1 D4/1  C4/2`,
    lh: `r/1  C3+G3/3  C3+G3/3  G2+F3/3  C3+E3/3  G2+F3/3  G2+F3/3  G2+F3/3
         C3+E3/3  F2+C3/3  C3+G3/3  G2+F3/3  C3+E3/3  F2+C3/3  C3+G3/3  G2+F3/3  C3+E3/2`,
  };
  return buildLesson(
    {
      id: 'koleksi-klasik-brahms-lullaby',
      title: 'Wiegenlied (Lullaby), Op. 49 No. 4',
      subtitle: 'Lagu nina bobo Brahms lengkap, dua bait',
      composer: 'Johannes Brahms',
      categoryLabel: 'Klasik',
      bpm: 84,
      timeSignature: [3, 4],
      keySignature: 'C Mayor',
      difficultyLabel: 'Dasar',
      handPositionHint: 'Tangan kanan sekitar C4–C5, tangan kiri menahan akor di C3.',
      introSummary: 'Melodi nina bobo yang lembut, dimainkan dua bait penuh.',
      introTips: ['Mainkan selembut mungkin, seperti bernyanyi.', 'Tangan kiri cukup menahan akor tiap birama.'],
    },
    timedNotesToSteps(arrange({ V: verse }, ['V', 'V']))
  );
}

function twinkleTheme(): Lesson {
  const sections = {
    A: {
      rh: `C4/1 C4/1 G4/1 G4/1  A4/1 A4/1 G4/2  F4/1 F4/1 E4/1 E4/1  D4/1 D4/1 C4/2`,
      lh: `C3/2 E3/2  F3/2 E3/2  D3/2 C3/2  G2/2 C3/2`,
    },
    B: {
      rh: `G4/1 G4/1 F4/1 F4/1  E4/1 E4/1 D4/2  G4/1 G4/1 F4/1 F4/1  E4/1 E4/1 D4/2`,
      lh: `E3/2 D3/2  C3/2 G2/2  E3/2 D3/2  C3/2 G2/2`,
    },
  };
  return buildLesson(
    {
      id: 'koleksi-klasik-twinkle-mozart',
      title: 'Ah, vous dirai-je, Maman — Tema',
      subtitle: 'Tema lengkap yang dipakai Mozart untuk 12 Variasi K. 265',
      composer: 'W. A. Mozart (lagu rakyat Prancis)',
      categoryLabel: 'Klasik',
      bpm: 100,
      timeSignature: [2, 4],
      keySignature: 'C Mayor',
      difficultyLabel: 'Pemula',
      handPositionHint: 'Tangan kanan di posisi C (C4–G4), tangan kiri bergerak di sekitar C3.',
      introSummary: 'Tema utuh dengan pengulangan: A A, lalu B A dua kali.',
      introTips: ['Lompatan C ke G pakai jari 1 ke 5.', 'Jaga semua not sama panjang.'],
    },
    timedNotesToSteps(arrange(sections, ['A', 'A', 'B', 'A', 'B', 'A']))
  );
}

/** Load (or return) the playable lesson for any collection song. */
export async function resolveCollectionLesson(song: CollectionSong): Promise<Lesson> {
  if (song.lesson) return song.lesson;
  if (!song.midiUrl) throw new Error('Lagu ini tidak punya data not');
  const res = await fetch(song.midiUrl);
  if (!res.ok) throw new Error(`Gagal memuat lagu (${res.status})`);
  const lesson = midiFileToLesson(parseMidiFile(await res.arrayBuffer()), {
    id: song.id,
    title: song.title,
    categoryId: song.categoryId,
  });
  if (song.tempoScale) lesson.bpm = Math.round(lesson.bpm * song.tempoScale);
  lesson.composer = song.composer;
  lesson.subtitle = song.editionNote ?? lesson.subtitle;
  lesson.introSummary = `${song.title} versi lengkap, diputar dengan tempo dan panjang aslinya.`;
  song.lesson = lesson;
  return lesson;
}

let builtInCache: CollectionSong[] | null = null;

export function getBuiltInCollectionSongs(): CollectionSong[] {
  if (builtInCache) return builtInCache;
  const entries: Array<[Lesson, string]> = [
    [twinkleTheme(), 'Tema lengkap dengan semua pengulangan'],
    [odeToJoy(), 'Tema lengkap, aransemen piano dua tangan'],
    [brahmsLullaby(), 'Dua bait lengkap'],
    [minuetInG(), 'Karya lengkap dengan pengulangan'],
    [preludeInC(), 'Karya lengkap 35 birama'],
  ];
  builtInCache = [
    ...entries.map(([lesson, editionNote]) =>
      songFromLesson(lesson, 'klasik', 'built-in', { editionNote })
    ),
    ...BUNDLED_MIDI_SONGS.map(
      (m): CollectionSong => ({ ...m, source: 'bundled-midi' })
    ),
  ];
  return builtInCache;
}

// ---------------------------------------------------------------------------
// Imported MIDI → Lesson
// ---------------------------------------------------------------------------

function foldIntoRange(midi: number, low = 36, high = 96): number {
  let m = midi;
  while (m < low) m += 12;
  while (m > high) m -= 12;
  return m;
}

export function midiFileToLesson(
  parsed: ParsedMidiFile,
  opts: { id: string; title: string; categoryId: CollectionCategoryId }
): Lesson {
  if (parsed.notes.length === 0) throw new Error('File MIDI ini tidak berisi not yang bisa dimainkan');

  const bpm = Math.min(240, Math.max(30, parsed.initialBpm || 120));
  const beatsPerSec = bpm / 60;

  // Hand assignment: with exactly two melodic tracks treat the higher one as right hand,
  // otherwise split around middle C.
  const tracks = [...new Set(parsed.notes.map((n) => n.track))];
  let handOf: (n: { midi: number; track: number }) => Hand = (n) => (n.midi >= 60 ? 'right' : 'left');
  if (tracks.length === 2) {
    const avg = (t: number) => {
      const ns = parsed.notes.filter((n) => n.track === t);
      return ns.reduce((s, n) => s + n.midi, 0) / ns.length;
    };
    const rightTrack = avg(tracks[0]) >= avg(tracks[1]) ? tracks[0] : tracks[1];
    handOf = (n) => (n.track === rightTrack ? 'right' : 'left');
  } else if (tracks.length === 1) {
    // A single narrow-range line is a melody: keep it all in the right hand
    const pitches = parsed.notes.map((n) => n.midi);
    if (Math.max(...pitches) - Math.min(...pitches) <= 24) handOf = () => 'right';
  }

  // Beats are derived from real seconds at the opening tempo, so any tempo changes
  // in the file are preserved and the song keeps its original length.
  const timed: TimedNote[] = parsed.notes.map((n) => ({
    midi: foldIntoRange(n.midi),
    hand: handOf(n),
    beat: n.startSec * beatsPerSec,
    dur: Math.max(0.1, n.durationSec * beatsPerSec),
  }));

  const steps = timedNotesToSteps(timed, 0.035 * beatsPerSec);
  const cat = COLLECTION_CATEGORIES.find((c) => c.id === opts.categoryId);
  const lesson = buildLesson(
    {
      id: opts.id,
      title: opts.title,
      subtitle: `Diimpor dari file MIDI · ${parsed.notes.length} not`,
      composer: 'File MIDI milikmu',
      categoryLabel: cat?.title ?? 'Impor',
      bpm,
      timeSignature: parsed.timeSignature,
      keySignature: '—',
      difficultyLabel: 'Lanjutan',
      introSummary:
        'Lagu ini diputar dari file MIDI yang kamu impor, dengan panjang dan tempo sesuai file aslinya.',
      introTips: [
        'Tekan Demo untuk mendengarkan versi lengkapnya dulu.',
        'Pakai Loop A-B dan tempo lebih pelan untuk berlatih bagian sulit.',
      ],
    },
    steps
  );
  lesson.styleTag = undefined;
  return lesson;
}
