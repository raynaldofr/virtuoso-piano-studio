import { Hand, Lesson, LessonStep, NoteSpec } from '../types/music';

interface RawEvent {
  notes: Array<[number, Hand, (1 | 2 | 3 | 4 | 5)?]>;
  dur: number;
  chord?: string;
  backing?: number[];
}

function buildSteps(events: RawEvent[]): LessonStep[] {
  let beat = 0;
  return events.map((ev) => {
    const step: LessonStep = {
      beat,
      durationBeats: ev.dur,
      notes: ev.notes.map(([midi, hand, finger]): NoteSpec => ({
        midi,
        hand,
        finger,
        durationBeats: ev.dur,
      })),
      chordLabel: ev.chord,
      backingNotes: ev.backing,
    };
    beat += ev.dur;
    return step;
  });
}

// MIDI Pitch Constants
const D2 = 38, E2 = 40, F2 = 41, G2 = 43, A2 = 45, Bb2 = 46, B2 = 47;
const C3 = 48, Cs3 = 49, D3 = 50, Eb3 = 51, E3 = 52, F3 = 53, Fs3 = 54, G3 = 55, A3 = 57, Bb3 = 58, B3 = 59;
const C4 = 60, Cs4 = 61, D4 = 62, Eb4 = 63, E4 = 64, F4 = 65, Fs4 = 66, G4 = 67, A4 = 69, Bb4 = 70, B4 = 71;
const C5 = 72, Cs5 = 73, D5 = 74, Eb5 = 75, E5 = 76, F5 = 77, Fs5 = 78, G5 = 79, A5 = 81;

void [D2, Bb2, Cs3, Eb3, Cs4, Eb4, F5, Fs5];

/**
 * Mode Bebas — Koleksi Lagu Anime, Studio Ghibli, Taylor Swift, & Indie Pop Ballad.
 * Semua lagu di daftar ini selalu terbuka (tanpa kunci level) dan dilengkapi penomoran jari 1–5
 * serta panduan posisi tangan lengkap.
 */
export const FREE_PLAY_SONGS: Lesson[] = [
  // -------------------------------------------------------------------------
  // 1. STUDIO GHIBLI — ONE SUMMER'S DAY (SPIRITED AWAY INSPIRED)
  // -------------------------------------------------------------------------
  {
    id: 'free-ghibli-spirited',
    levelNumber: 4,
    orderInLevel: 101,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Ghibli',
    title: "One Summer's Day — Spirited Away",
    subtitle: 'Tema nostalgia Studio Ghibli dengan akor jazz-pop hangat Fmaj7 – Em7 – Dm7 – Cmaj7',
    composer: 'Joe Hisaishi (Arr. Piano Studio)',
    category: 'Anime · Studio Ghibli',
    bpm: 78,
    timeSignature: [4, 4],
    keySignature: 'C Mayor / A Minor',
    hands: 'both',
    difficultyLabel: 'Menengah',
    estimatedMinutes: 4,
    minMidi: C3,
    maxMidi: A5,
    handPositionHint:
      'Tangan Kanan di posisi C5–A5 (ibu jari 1 di C5, jari 3 di E5, kelingking 5 di A5); Tangan Kiri di F3–C4 bergerak turun bertahap.',
    introSummary:
      'Nikmati nuansa magis khas film Studio Ghibli! Tema ikonik berulang di nada E5 dan D5 mengalir lembut di atas progresi akor maj7 yang hangat.',
    introTips: [
      'Gunakan pedal sustain di piano Roland Anda — ganti pedal setiap perpindahan akor (Fmaj7 → Em7 → Dm7 → Cmaj7).',
      'Jaga sentuhan tangan kanan tetap lembut dan bernyanyi (cantabile), biarkan jari 3 dan 4 rileks.',
      'Aktifkan panduan Posisi Jari di layar untuk melihat perpindahan tangan kanan menuju A5.',
    ],
    steps: buildSteps([
      // Intro bell-like shimmer
      { notes: [[E5, 'right', 3], [F3, 'left', 5], [C4, 'left', 1]], dur: 1, chord: 'Fmaj7' },
      { notes: [[E5, 'right', 3]], dur: 0.5 },
      { notes: [[E5, 'right', 3]], dur: 0.5 },
      { notes: [[E5, 'right', 3]], dur: 0.5 },
      { notes: [[D5, 'right', 2]], dur: 0.5 },
      { notes: [[E5, 'right', 3], [E3, 'left', 5], [B3, 'left', 1]], dur: 0.5, chord: 'Em7' },
      { notes: [[A5, 'right', 5]], dur: 0.5 },
      { notes: [[E5, 'right', 3]], dur: 2 },
      // Frase turun nostalgic
      { notes: [[D5, 'right', 2], [D3, 'left', 5], [A3, 'left', 1]], dur: 1, chord: 'Dm7' },
      { notes: [[D5, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 2]], dur: 0.5 },
      { notes: [[C5, 'right', 1]], dur: 0.5 },
      { notes: [[D5, 'right', 2], [C3, 'left', 5], [G3, 'left', 1]], dur: 0.5, chord: 'Cmaj7' },
      { notes: [[G5, 'right', 5]], dur: 0.5 },
      { notes: [[D5, 'right', 2]], dur: 1 },
      { notes: [[C5, 'right', 1]], dur: 1 },
      // Tema utama mengalir (Bagian B)
      { notes: [[A4, 'right', 1], [F3, 'left', 5], [C4, 'left', 1]], dur: 1, chord: 'Fmaj7' },
      { notes: [[C5, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 3]], dur: 0.5 },
      { notes: [[E5, 'right', 4]], dur: 1 },
      { notes: [[G5, 'right', 5], [G3, 'left', 2]], dur: 1, chord: 'G6' },
      { notes: [[E5, 'right', 3], [E3, 'left', 5], [B3, 'left', 1]], dur: 1.5, chord: 'Em7' },
      { notes: [[D5, 'right', 2]], dur: 0.5 },
      { notes: [[C5, 'right', 1], [A3, 'left', 2]], dur: 2, chord: 'Am7' },
      // Penutup lembut
      { notes: [[D5, 'right', 3], [D3, 'left', 5], [A3, 'left', 1]], dur: 1, chord: 'Dm7' },
      { notes: [[C5, 'right', 2]], dur: 0.5 },
      { notes: [[B4, 'right', 1]], dur: 0.5 },
      { notes: [[C5, 'right', 2], [G3, 'left', 2]], dur: 1, chord: 'G9sus4' },
      { notes: [[D5, 'right', 3]], dur: 1 },
      { notes: [[E5, 'right', 4], [C3, 'left', 5], [G3, 'left', 2], [B3, 'left', 1]], dur: 4, chord: 'Cmaj7' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 2. STUDIO GHIBLI — PATH OF THE WIND (MY NEIGHBOR TOTORO INSPIRED)
  // -------------------------------------------------------------------------
  {
    id: 'free-ghibli-totoro',
    levelNumber: 2,
    orderInLevel: 102,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Ghibli',
    title: 'Path of the Wind — My Neighbor Totoro',
    subtitle: 'Melodi angin hutan Ghibli yang syahdu dan ramah pemula dengan iringan tangan kiri lembut',
    composer: 'Joe Hisaishi (Arr. Am Piano)',
    category: 'Anime · Studio Ghibli',
    bpm: 86,
    timeSignature: [4, 4],
    keySignature: 'A Minor (Semua Tuts Putih!)',
    hands: 'both',
    difficultyLabel: 'Dasar',
    estimatedMinutes: 3,
    minMidi: E2,
    maxMidi: E5,
    handPositionHint:
      'Semua nada di tuts putih! Tangan Kanan mulai dari posisi A4–E5 (ibu jari 1 di A4); Tangan Kiri di A2–E3.',
    introSummary:
      'Aransemen paling bersahabat untuk merasakan pesona musik Studio Ghibli! 100% menggunakan tuts putih sehingga mudah dibaca dan posisi tangan tetap stabil.',
    introTips: [
      'Letakkan ibu jari tangan kanan (1) di A4 dan kelingking (5) di E5.',
      'Tangan kiri memainkan pola bass lembut A–G–F–E di awal setiap birama.',
      'Coba latih Tangan Kanan dulu lewat tombol Isolasi Tangan jika baru pertama mencoba.',
    ],
    steps: buildSteps([
      // Frase 1
      { notes: [[A4, 'right', 1], [A2, 'left', 5]], dur: 1, chord: 'Am' },
      { notes: [[B4, 'right', 2]], dur: 0.5 },
      { notes: [[C5, 'right', 3]], dur: 0.5 },
      { notes: [[E5, 'right', 5], [E3, 'left', 1]], dur: 1 },
      { notes: [[D5, 'right', 4]], dur: 1 },
      { notes: [[C5, 'right', 3], [G2, 'left', 5]], dur: 1, chord: 'G' },
      { notes: [[B4, 'right', 2]], dur: 1 },
      { notes: [[A4, 'right', 1], [D3, 'left', 1]], dur: 2 },
      // Frase 2
      { notes: [[F4, 'right', 1], [F2, 'left', 5]], dur: 1, chord: 'F' },
      { notes: [[G4, 'right', 2]], dur: 0.5 },
      { notes: [[A4, 'right', 3]], dur: 0.5 },
      { notes: [[C5, 'right', 5], [C3, 'left', 1]], dur: 1 },
      { notes: [[B4, 'right', 4]], dur: 1 },
      { notes: [[A4, 'right', 3], [E2, 'left', 5]], dur: 1, chord: 'Em' },
      { notes: [[G4, 'right', 2]], dur: 1 },
      { notes: [[E4, 'right', 1], [B2, 'left', 1]], dur: 2 },
      // Frase 3 (naik ekspresif)
      { notes: [[A4, 'right', 1], [A2, 'left', 5]], dur: 0.5, chord: 'Am' },
      { notes: [[B4, 'right', 2]], dur: 0.5 },
      { notes: [[C5, 'right', 3]], dur: 1 },
      { notes: [[D5, 'right', 4], [F2, 'left', 5]], dur: 1, chord: 'F' },
      { notes: [[E5, 'right', 5]], dur: 1 },
      { notes: [[D5, 'right', 4], [G2, 'left', 5]], dur: 1, chord: 'G' },
      { notes: [[C5, 'right', 3]], dur: 0.5 },
      { notes: [[B4, 'right', 2]], dur: 0.5 },
      { notes: [[C5, 'right', 3], [C3, 'left', 1]], dur: 2, chord: 'C' },
      // Penutup
      { notes: [[B4, 'right', 2], [E2, 'left', 5]], dur: 1, chord: 'Em' },
      { notes: [[C5, 'right', 3]], dur: 1 },
      { notes: [[B4, 'right', 2]], dur: 1 },
      { notes: [[G4, 'right', 1]], dur: 1 },
      { notes: [[A4, 'right', 2], [A2, 'left', 5], [E3, 'left', 1]], dur: 4, chord: 'Am' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 3. STUDIO GHIBLI — MERRY-GO-ROUND WALTZ (HOWL'S MOVING CASTLE)
  // -------------------------------------------------------------------------
  {
    id: 'free-ghibli-howl',
    levelNumber: 5,
    orderInLevel: 103,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Ghibli',
    title: "Merry-Go-Round Waltz — Howl's Moving Castle",
    subtitle: 'Waltz romantis 3/4 khas Studio Ghibli dengan ayunan bass kiri & melodi mengalir',
    composer: 'Joe Hisaishi (Arr. Gm Waltz)',
    category: 'Anime · Studio Ghibli',
    bpm: 116,
    timeSignature: [3, 4],
    keySignature: 'G Minor (B♭, E♭)',
    hands: 'both',
    difficultyLabel: 'Lanjutan',
    estimatedMinutes: 5,
    minMidi: G2,
    maxMidi: G5,
    handPositionHint:
      'Tangan Kanan melebar dari D4 ke D5 (jari 1 di D4, jari 2 di G4, jari 3 di B♭4, jari 5 di D5); Tangan Kiri pola Waltz 1-2-3 di G2–D4.',
    introSummary:
      'Rasakan sensasi berdansa di udara dengan irama Waltz 3/4 (*BUM-cak-cak*)! Latihan hebat untuk lompatan arpeggio tangan kanan dan kestabilan tangan kiri.',
    introTips: [
      'Ingat dua tuts hitam utama: B♭ (A♯) dan E♭ (D♯), serta F♯ di akor D7.',
      'Di Mode Latihan, coba aktifkan Auto-Tempo mulai dari 70% supaya ayunan Waltz makin luwes.',
    ],
    steps: buildSteps([
      // Pickup + Birama 1: Gm
      { notes: [[D4, 'right', 1]], dur: 1 },
      { notes: [[G4, 'right', 2], [G2, 'left', 5]], dur: 1, chord: 'Gm' },
      { notes: [[Bb4, 'right', 3], [D3, 'left', 2], [G3, 'left', 1]], dur: 1 },
      { notes: [[D5, 'right', 5], [D3, 'left', 2], [G3, 'left', 1]], dur: 1 },
      // Birama 2: Gm -> Cm
      { notes: [[C5, 'right', 4], [C3, 'left', 5]], dur: 1, chord: 'Cm' },
      { notes: [[Bb4, 'right', 3], [G3, 'left', 1]], dur: 1 },
      { notes: [[A4, 'right', 2], [G3, 'left', 1]], dur: 1 },
      // Birama 3: Cm
      { notes: [[G4, 'right', 1], [C3, 'left', 5]], dur: 1, chord: 'Cm' },
      { notes: [[Bb4, 'right', 2], [Eb3, 'left', 3], [G3, 'left', 1]], dur: 1 },
      { notes: [[Eb5, 'right', 5], [Eb3, 'left', 3], [G3, 'left', 1]], dur: 1 },
      // Birama 4: D7
      { notes: [[D5, 'right', 4], [D3, 'left', 5]], dur: 2, chord: 'D7' },
      { notes: [[C5, 'right', 3], [Fs3, 'left', 2], [A3, 'left', 1]], dur: 1 },
      // Birama 5: D7 melodi turun
      { notes: [[Bb4, 'right', 2], [D3, 'left', 5]], dur: 1, chord: 'D7' },
      { notes: [[A4, 'right', 1], [Fs3, 'left', 2], [A3, 'left', 1]], dur: 1 },
      { notes: [[G4, 'right', 2], [Fs3, 'left', 2], [A3, 'left', 1]], dur: 1 },
      // Birama 6: Eb -> D7 -> Gm
      { notes: [[A4, 'right', 3], [Eb3, 'left', 5]], dur: 1, chord: 'Eb' },
      { notes: [[Bb4, 'right', 4], [G3, 'left', 2]], dur: 1 },
      { notes: [[C5, 'right', 5], [Bb3, 'left', 1]], dur: 1 },
      { notes: [[A4, 'right', 3], [D3, 'left', 5]], dur: 2, chord: 'D' },
      { notes: [[Fs4, 'right', 2], [A3, 'left', 1]], dur: 1 },
      { notes: [[G4, 'right', 1], [G2, 'left', 5], [D3, 'left', 2], [Bb3, 'left', 1]], dur: 3, chord: 'Gm' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 4. TWO BIRDS ON A WIRE — INDIE POP WALTZ BALLAD
  // -------------------------------------------------------------------------
  {
    id: 'free-two-birds',
    levelNumber: 3,
    orderInLevel: 104,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Ballad',
    title: 'Two Birds on a Wire',
    subtitle: 'Ballad piano 3/4 ikonik dengan bass menurun C – G/B – Am – F & melodi menyentuh',
    composer: 'Regina Spektor (Arr. Piano Studio)',
    category: 'Indie Pop · Piano Ballad',
    bpm: 106,
    timeSignature: [3, 4],
    keySignature: 'C Mayor (Tuts Putih)',
    hands: 'both',
    difficultyLabel: 'Dasar',
    estimatedMinutes: 4,
    minMidi: F2,
    maxMidi: C5,
    handPositionHint:
      'Tangan Kanan posisi C4–A4 (jari 1 di C4, jari 3 di E4, jari 4 di G4, kelingking 5 di A4); Tangan Kiri berjalan turun halus C3 → B2 → A2 → F2.',
    introSummary:
      'Lagu favorit untuk latihan piano ballad 3/4! Pola bass tangan kiri berjalan turun seperti tangga (C → B → A → F) sementara tangan kanan menyanyikan melodi lembut nan hangat.',
    introTips: [
      'Tangan kiri cukup bergeser satu tuts ke kiri tiap dua birama: C3 (jari 1) → B2 (jari 2) → A2 (jari 3) → F2 (jari 5).',
      'Jaga ketukan 1-2-3 yang lembut dan mengalir; gunakan pedal sustain di piano Roland Anda.',
      'Pada bagian reff ("I\'ll believe it all..."), ibu jari kanan berpindah ke E4 agar kelingking mudah menjangkau C5!',
    ],
    steps: buildSteps([
      // Verse 1: "Two birds on a wire..." (C -> G/B -> Am -> F)
      { notes: [[E4, 'right', 2], [C3, 'left', 1]], dur: 1, chord: 'C' },
      { notes: [[G4, 'right', 4], [G3, 'left', 1]], dur: 1 },
      { notes: [[A4, 'right', 5]], dur: 1 },
      { notes: [[G4, 'right', 4], [C3, 'left', 1]], dur: 2, chord: 'C' },
      { notes: [[E4, 'right', 2]], dur: 1 },

      { notes: [[D4, 'right', 1], [B2, 'left', 2]], dur: 1, chord: 'G/B' },
      { notes: [[G4, 'right', 4], [G3, 'left', 1]], dur: 1 },
      { notes: [[A4, 'right', 5]], dur: 1 },
      { notes: [[G4, 'right', 4], [B2, 'left', 2]], dur: 2, chord: 'G/B' },
      { notes: [[D4, 'right', 1]], dur: 1 },

      { notes: [[C4, 'right', 1], [A2, 'left', 3]], dur: 1, chord: 'Am' },
      { notes: [[E4, 'right', 2], [E3, 'left', 1]], dur: 1 },
      { notes: [[G4, 'right', 4]], dur: 1 },
      { notes: [[A4, 'right', 5], [A2, 'left', 3]], dur: 2, chord: 'Am' },
      { notes: [[G4, 'right', 4]], dur: 1 },

      { notes: [[F4, 'right', 3], [F2, 'left', 5]], dur: 1, chord: 'F' },
      { notes: [[E4, 'right', 2], [C3, 'left', 2]], dur: 1 },
      { notes: [[D4, 'right', 1]], dur: 1 },
      { notes: [[E4, 'right', 2], [G2, 'left', 4]], dur: 2, chord: 'G' },
      { notes: [[D4, 'right', 1]], dur: 1 },

      // Chorus lift: naik ke C5
      { notes: [[C5, 'right', 5], [C3, 'left', 1]], dur: 1.5, chord: 'C' },
      { notes: [[B4, 'right', 4]], dur: 0.5 },
      { notes: [[A4, 'right', 3]], dur: 1 },
      { notes: [[G4, 'right', 2], [B2, 'left', 2]], dur: 2, chord: 'G/B' },
      { notes: [[E4, 'right', 1]], dur: 1 },

      { notes: [[A4, 'right', 4], [A2, 'left', 3]], dur: 1.5, chord: 'Am' },
      { notes: [[G4, 'right', 3]], dur: 0.5 },
      { notes: [[F4, 'right', 2]], dur: 1 },
      { notes: [[E4, 'right', 1], [F2, 'left', 5]], dur: 1, chord: 'F' },
      { notes: [[F4, 'right', 2], [C3, 'left', 2]], dur: 1 },
      { notes: [[G4, 'right', 3]], dur: 1 },

      { notes: [[E4, 'right', 2], [G2, 'left', 4]], dur: 2, chord: 'G' },
      { notes: [[D4, 'right', 1]], dur: 1 },
      { notes: [[C4, 'right', 1], [C3, 'left', 5], [G3, 'left', 1]], dur: 3, chord: 'C' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 5. TAYLOR SWIFT — LOVE STORY (POP PIANO)
  // -------------------------------------------------------------------------
  {
    id: 'free-taylor-love-story',
    levelNumber: 3,
    orderInLevel: 105,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Pop',
    title: 'Love Story — Pop Piano Arrangement',
    subtitle: 'Riff pembuka berkilau & progresi pop ceria D – A – Bm – G ala Taylor Swift',
    composer: 'Taylor Swift (Arr. Pop Piano)',
    category: 'Pop Hits · Taylor Swift',
    bpm: 118,
    timeSignature: [4, 4],
    keySignature: 'D Mayor (F♯, C♯)',
    hands: 'both',
    difficultyLabel: 'Dasar',
    estimatedMinutes: 4,
    minMidi: G2,
    maxMidi: E5,
    handPositionHint:
      'Tangan Kanan di posisi A4–E5 untuk riff intro (ibu jari 1 menetap di A4, jari 3 di D5, jari 4 di E5); Tangan Kiri di D3–A3.',
    introSummary:
      'Mainkan riff pembuka yang super ikonik dengan ibu jari tangan kanan (1) sebagai poros di A4, dilanjutkan melodi chorus yang ceria di atas progresi pop D – A – Bm – G!',
    introTips: [
      'Rahasia riff intro: biarkan ibu jari kanan (1) tetap diam di A4 sementara jari 3–4–5 bergantian di D5, E5, dan C♯5.',
      'Ingat 2 tuts hitam tangga nada D Mayor: F♯ dan C♯.',
      'Jika 118 BPM terlalu cepat, aktifkan Auto-Tempo mulai dari 75%!',
    ],
    steps: buildSteps([
      // Riff pembuka berkilau (D -> A -> Bm -> G)
      { notes: [[A4, 'right', 1], [D3, 'left', 5]], dur: 0.5, chord: 'D' },
      { notes: [[D5, 'right', 3]], dur: 0.5 },
      { notes: [[A4, 'right', 1]], dur: 0.5 },
      { notes: [[E5, 'right', 4]], dur: 0.5 },
      { notes: [[A4, 'right', 1]], dur: 0.5 },
      { notes: [[D5, 'right', 3]], dur: 0.5 },
      { notes: [[A4, 'right', 1]], dur: 0.5 },
      { notes: [[Cs5, 'right', 2]], dur: 0.5 },

      { notes: [[A4, 'right', 1], [A2, 'left', 5]], dur: 0.5, chord: 'A' },
      { notes: [[Cs5, 'right', 2]], dur: 0.5 },
      { notes: [[A4, 'right', 1]], dur: 0.5 },
      { notes: [[E5, 'right', 4]], dur: 0.5 },
      { notes: [[A4, 'right', 1]], dur: 0.5 },
      { notes: [[Cs5, 'right', 2]], dur: 0.5 },
      { notes: [[A4, 'right', 1]], dur: 0.5 },
      { notes: [[D5, 'right', 3]], dur: 0.5 },

      { notes: [[B4, 'right', 2], [B2, 'left', 5]], dur: 0.5, chord: 'Bm' },
      { notes: [[D5, 'right', 3]], dur: 0.5 },
      { notes: [[B4, 'right', 2]], dur: 0.5 },
      { notes: [[Fs4, 'right', 1]], dur: 0.5 },
      { notes: [[G4, 'right', 1], [G2, 'left', 5]], dur: 0.5, chord: 'G' },
      { notes: [[B4, 'right', 3]], dur: 0.5 },
      { notes: [[D5, 'right', 5]], dur: 1 },

      // Melodi Chorus ceria
      { notes: [[Fs4, 'right', 1], [D3, 'left', 5], [A3, 'left', 1]], dur: 1, chord: 'D' },
      { notes: [[A4, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 5]], dur: 1 },
      { notes: [[Cs5, 'right', 4]], dur: 0.5 },
      { notes: [[B4, 'right', 3]], dur: 1 },

      { notes: [[A4, 'right', 2], [A2, 'left', 5], [E3, 'left', 1]], dur: 1, chord: 'A' },
      { notes: [[A4, 'right', 2]], dur: 0.5 },
      { notes: [[B4, 'right', 3]], dur: 0.5 },
      { notes: [[Cs5, 'right', 4]], dur: 1 },
      { notes: [[A4, 'right', 2]], dur: 1 },

      { notes: [[B4, 'right', 3], [B2, 'left', 5], [Fs3, 'left', 1]], dur: 1, chord: 'Bm' },
      { notes: [[A4, 'right', 2]], dur: 0.5 },
      { notes: [[G4, 'right', 1]], dur: 0.5 },
      { notes: [[Fs4, 'right', 1], [G2, 'left', 5], [D3, 'left', 1]], dur: 1, chord: 'G' },
      { notes: [[E4, 'right', 1]], dur: 1 },
      { notes: [[D4, 'right', 1], [D3, 'left', 5], [A3, 'left', 1]], dur: 4, chord: 'D' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 6. TAYLOR SWIFT — LOVER / DREAMY WALTZ BALLAD
  // -------------------------------------------------------------------------
  {
    id: 'free-taylor-lover',
    levelNumber: 2,
    orderInLevel: 106,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Pop',
    title: 'Lover — Dreamy Slow Waltz',
    subtitle: 'Waltz pop romantis 3/4 dalam G Mayor — cocok untuk latihan ekspresi & kontrol pedal',
    composer: 'Taylor Swift (Arr. Piano Ballad)',
    category: 'Pop Ballad · Taylor Swift',
    bpm: 74,
    timeSignature: [3, 4],
    keySignature: 'G Mayor (1♯ F♯)',
    hands: 'both',
    difficultyLabel: 'Pemula',
    estimatedMinutes: 3,
    minMidi: G2,
    maxMidi: E5,
    handPositionHint:
      'Tangan Kanan posisi G4–D5 (ibu jari 1 di G4, jari 3 di B4, kelingking 5 di D5); Tangan Kiri di G2–D3.',
    introSummary:
      'Lagu ballad lambat yang sangat nyaman untuk pemula yang baru mulai melatih dua tangan! Tempo santai 74 BPM memberi waktu cukup untuk melihat perpindahan jari.',
    introTips: [
      'Hanya ada satu tuts hitam: F♯ (tuts hitam pertama di kelompok 3 tuts hitam).',
      'Jaga pergelangan tetap rileks saat menekan akor lembut di ketukan 1.',
    ],
    steps: buildSteps([
      { notes: [[B4, 'right', 3], [G2, 'left', 5], [D3, 'left', 1]], dur: 1, chord: 'G' },
      { notes: [[D5, 'right', 5]], dur: 1 },
      { notes: [[B4, 'right', 3]], dur: 1 },
      { notes: [[A4, 'right', 2], [D3, 'left', 5], [A3, 'left', 1]], dur: 1.5, chord: 'D' },
      { notes: [[G4, 'right', 1]], dur: 0.5 },
      { notes: [[Fs4, 'right', 1]], dur: 1 },

      { notes: [[G4, 'right', 2], [C3, 'left', 5], [G3, 'left', 1]], dur: 1, chord: 'C' },
      { notes: [[B4, 'right', 4]], dur: 1 },
      { notes: [[A4, 'right', 3]], dur: 1 },
      { notes: [[G4, 'right', 2], [C3, 'left', 5]], dur: 2, chord: 'C' },
      { notes: [[D4, 'right', 1]], dur: 1 },

      // Frase 2
      { notes: [[B4, 'right', 3], [G2, 'left', 5], [D3, 'left', 1]], dur: 1, chord: 'G' },
      { notes: [[D5, 'right', 5]], dur: 0.5 },
      { notes: [[E5, 'right', 5]], dur: 0.5 },
      { notes: [[D5, 'right', 4]], dur: 1 },
      { notes: [[B4, 'right', 3], [D3, 'left', 5], [A3, 'left', 1]], dur: 1, chord: 'D' },
      { notes: [[A4, 'right', 2]], dur: 1 },
      { notes: [[G4, 'right', 1]], dur: 1 },

      { notes: [[E4, 'right', 1], [C3, 'left', 5], [G3, 'left', 1]], dur: 1, chord: 'C' },
      { notes: [[G4, 'right', 2]], dur: 1 },
      { notes: [[A4, 'right', 3]], dur: 1 },
      { notes: [[G4, 'right', 2], [G2, 'left', 5], [D3, 'left', 2], [B3, 'left', 1]], dur: 3, chord: 'G' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 7. ANIME — SPARKLE / KATAWAREDOKI (YOUR NAME STYLE)
  // -------------------------------------------------------------------------
  {
    id: 'free-anime-sparkle',
    levelNumber: 4,
    orderInLevel: 107,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Anime',
    title: 'Sparkle Sky — Your Name Anime Style',
    subtitle: 'Ostinato piano berkilau khas anime Makoto Shinkai dengan progresi F – G – Em – Am',
    composer: 'Anime Piano Collection',
    category: 'Anime · Emotional OST',
    bpm: 94,
    timeSignature: [4, 4],
    keySignature: 'C Mayor',
    hands: 'both',
    difficultyLabel: 'Menengah',
    estimatedMinutes: 4,
    minMidi: C3,
    maxMidi: G5,
    handPositionHint:
      'Tangan Kanan di posisi tinggi G4–E5 (jari 1 di G4, jari 3 di C5, jari 4 di D5, jari 5 di E5); Tangan Kiri mengiringi akor F – G – Em – Am.',
    introSummary:
      'Latihan sempurna untuk membangun kecepatan jari tangan kanan yang merata ala OST anime modern! Pola berulang G4–C5–D5–E5 melatih sinkronisasi jari 1–3–4–5.',
    introTips: [
      'Jaga gerakan jari tetap dekat dengan permukaan tuts agar ostinato 1/8 terdengar jernih dan rata.',
      'Pada bagian klimaks, tangan kiri memainkan oktaf bass untuk nuansa sinematik.',
    ],
    steps: buildSteps([
      // Sparkling intro ostinato
      { notes: [[G4, 'right', 1], [F3, 'left', 5], [C4, 'left', 1]], dur: 0.5, chord: 'F' },
      { notes: [[C5, 'right', 3]], dur: 0.5 },
      { notes: [[D5, 'right', 4]], dur: 0.5 },
      { notes: [[E5, 'right', 5]], dur: 0.5 },
      { notes: [[G4, 'right', 1], [G3, 'left', 5], [D4, 'left', 1]], dur: 0.5, chord: 'G' },
      { notes: [[B4, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 4]], dur: 0.5 },
      { notes: [[E5, 'right', 5]], dur: 0.5 },

      { notes: [[G4, 'right', 1], [E3, 'left', 5], [B3, 'left', 1]], dur: 0.5, chord: 'Em' },
      { notes: [[B4, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 4]], dur: 0.5 },
      { notes: [[E5, 'right', 5]], dur: 0.5 },
      { notes: [[A4, 'right', 1], [A3, 'left', 5], [E4, 'left', 1]], dur: 0.5, chord: 'Am' },
      { notes: [[C5, 'right', 2]], dur: 0.5 },
      { notes: [[D5, 'right', 3]], dur: 0.5 },
      { notes: [[E5, 'right', 4]], dur: 0.5 },

      // Emotional chorus theme
      { notes: [[G5, 'right', 5], [F3, 'left', 5], [C4, 'left', 1]], dur: 1, chord: 'Fmaj7' },
      { notes: [[E5, 'right', 3]], dur: 0.5 },
      { notes: [[D5, 'right', 2]], dur: 0.5 },
      { notes: [[E5, 'right', 3], [G3, 'left', 5], [D4, 'left', 1]], dur: 1, chord: 'G' },
      { notes: [[C5, 'right', 1]], dur: 1 },

      { notes: [[D5, 'right', 3], [E3, 'left', 5], [B3, 'left', 1]], dur: 1, chord: 'Em7' },
      { notes: [[E5, 'right', 4]], dur: 0.5 },
      { notes: [[G5, 'right', 5]], dur: 0.5 },
      { notes: [[E5, 'right', 3], [A3, 'left', 5], [E4, 'left', 1]], dur: 2, chord: 'Am7' },

      { notes: [[C5, 'right', 2], [F3, 'left', 5], [C4, 'left', 1]], dur: 1, chord: 'F' },
      { notes: [[D5, 'right', 3]], dur: 1 },
      { notes: [[E5, 'right', 4], [G3, 'left', 5]], dur: 1, chord: 'G' },
      { notes: [[D5, 'right', 3]], dur: 1 },
      { notes: [[C5, 'right', 2], [C3, 'left', 5], [G3, 'left', 2], [C4, 'left', 1]], dur: 4, chord: 'C' },
    ]),
  },

  // -------------------------------------------------------------------------
  // 8. ANIME — UNRAVEL ACOUSTIC BALLAD INTRO
  // -------------------------------------------------------------------------
  {
    id: 'free-anime-unravel',
    levelNumber: 5,
    orderInLevel: 108,
    isSong: true,
    isFreePlaySong: true,
    styleTag: 'Anime',
    title: 'Unravel — Acoustic Piano Ballad',
    subtitle: 'Tema anime penuh emosi dalam G Minor dengan pola arpeggio kiri ekspresif',
    composer: 'Anime Piano Ballad',
    category: 'Anime · Emotional OST',
    bpm: 74,
    timeSignature: [4, 4],
    keySignature: 'G Minor (B♭, E♭)',
    hands: 'both',
    difficultyLabel: 'Lanjutan',
    estimatedMinutes: 4,
    minMidi: G2,
    maxMidi: Eb5,
    handPositionHint:
      'Tangan Kanan di posisi F4–D5 (jari 1 di F4, jari 3 di B♭4, jari 4 di C5, jari 5 di D5); Tangan Kiri arpeggio E♭–F–Gm–Dm.',
    introSummary:
      'Aransemen piano akustik yang halus dan mengharukan! Cocok untuk mengasah dinamika halus (*piano* ke *mezzo-forte*) serta koordinasi melodi sinkopasi.',
    introTips: [
      'Perhatikan tuts hitam B♭ dan E♭ di kedua tangan.',
      'Mainkan pembukaan dengan lembut dan gunakan pedal sustain di piano Roland Anda.',
    ],
    steps: buildSteps([
      // Frase pembuka ikonik
      { notes: [[Bb4, 'right', 3], [Eb3, 'left', 5]], dur: 0.5, chord: 'Eb' },
      { notes: [[C5, 'right', 4], [Bb3, 'left', 1]], dur: 0.5 },
      { notes: [[Bb4, 'right', 3]], dur: 0.5 },
      { notes: [[A4, 'right', 2]], dur: 0.5 },
      { notes: [[G4, 'right', 1], [F3, 'left', 5]], dur: 1, chord: 'F' },
      { notes: [[C5, 'right', 4], [C4, 'left', 1]], dur: 1 },

      { notes: [[Bb4, 'right', 3], [G3, 'left', 5]], dur: 0.5, chord: 'Gm' },
      { notes: [[A4, 'right', 2], [D4, 'left', 1]], dur: 0.5 },
      { notes: [[G4, 'right', 1]], dur: 0.5 },
      { notes: [[F4, 'right', 1]], dur: 0.5 },
      { notes: [[G4, 'right', 2], [D3, 'left', 5], [A3, 'left', 1]], dur: 2, chord: 'Dm' },

      // Frase naik emosional
      { notes: [[Bb4, 'right', 3], [Eb3, 'left', 5]], dur: 0.5, chord: 'Eb' },
      { notes: [[C5, 'right', 4], [Bb3, 'left', 1]], dur: 0.5 },
      { notes: [[D5, 'right', 5]], dur: 1 },
      { notes: [[C5, 'right', 4], [F3, 'left', 5]], dur: 0.5, chord: 'F' },
      { notes: [[Bb4, 'right', 3], [C4, 'left', 1]], dur: 0.5 },
      { notes: [[A4, 'right', 2]], dur: 1 },

      { notes: [[Bb4, 'right', 3], [G2, 'left', 5], [D3, 'left', 2]], dur: 1, chord: 'Gm' },
      { notes: [[A4, 'right', 2]], dur: 0.5 },
      { notes: [[G4, 'right', 1]], dur: 0.5 },
      { notes: [[F4, 'right', 1], [F3, 'left', 3]], dur: 1, chord: 'F' },
      { notes: [[A4, 'right', 3]], dur: 1 },
      { notes: [[G4, 'right', 2], [G2, 'left', 5], [D3, 'left', 2], [Bb3, 'left', 1]], dur: 4, chord: 'Gm' },
    ]),
  },
];
