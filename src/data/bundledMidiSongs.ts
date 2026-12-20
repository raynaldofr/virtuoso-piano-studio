import type { CollectionSong } from './songCollection';

/**
 * Full-length public-domain pieces bundled as MIDI files in /public/koleksi.
 * Compiled from Mutopia Project LilyPond scores (CC0 / CC BY / CC BY-SA, credited per song),
 * with repeats unfolded so each piece plays at its full length.
 */
export const BUNDLED_MIDI_SONGS: Omit<CollectionSong, 'source'>[] = [
  {
    "id": "koleksi-fur-elise",
    "title": "Für Elise, WoO 59",
    "composer": "Ludwig van Beethoven",
    "categoryId": "klasik",
    "durationSec": 156,
    "bpm": 72,
    "timeSignature": [
      3,
      8
    ],
    "hands": "both",
    "editionNote": "Karya lengkap dengan semua pengulangan",
    "credit": "Partitur: Stelios Samelis, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/fur-elise.mid"
  },
  {
    "id": "koleksi-moonlight-sonata-1",
    "title": "Moonlight Sonata — Gerakan I (Adagio sostenuto)",
    "composer": "Ludwig van Beethoven",
    "categoryId": "klasik",
    "durationSec": 276,
    "bpm": 60,
    "timeSignature": [
      2,
      2
    ],
    "hands": "both",
    "editionNote": "Gerakan pertama lengkap",
    "credit": "Partitur: Stewart Holmes, Mutopia Project (CC BY-SA 4.0)",
    "midiUrl": "/koleksi/moonlight-sonata-1.mid"
  },
  {
    "id": "koleksi-clair-de-lune",
    "title": "Clair de Lune (Suite bergamasque)",
    "composer": "Claude Debussy",
    "categoryId": "klasik",
    "durationSec": 323,
    "bpm": 60,
    "timeSignature": [
      9,
      8
    ],
    "hands": "both",
    "editionNote": "Karya lengkap",
    "credit": "Partitur: Keith OHara, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/clair-de-lune.mid"
  },
  {
    "id": "koleksi-arabesque-1",
    "title": "Arabesque No. 1",
    "composer": "Claude Debussy",
    "categoryId": "klasik",
    "durationSec": 176,
    "bpm": 144,
    "timeSignature": [
      4,
      4
    ],
    "hands": "both",
    "editionNote": "Karya lengkap",
    "credit": "Partitur: Keith OHara, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/arabesque-1.mid"
  },
  {
    "id": "koleksi-rondo-alla-turca",
    "title": "Rondo alla Turca (Sonata K. 331)",
    "composer": "Wolfgang Amadeus Mozart",
    "categoryId": "klasik",
    "durationSec": 215,
    "bpm": 120,
    "timeSignature": [
      2,
      4
    ],
    "hands": "both",
    "editionNote": "Karya lengkap dengan semua pengulangan",
    "credit": "Partitur: Rune Zedeler & Chris Sawer, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/rondo-alla-turca.mid",
    "tempoScale": 2
  },
  {
    "id": "koleksi-the-entertainer",
    "title": "The Entertainer",
    "composer": "Scott Joplin",
    "categoryId": "klasik",
    "durationSec": 253,
    "bpm": 72,
    "timeSignature": [
      2,
      4
    ],
    "hands": "both",
    "editionNote": "Karya lengkap dengan semua pengulangan",
    "credit": "Partitur: Chris Sawer, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/the-entertainer.mid"
  },
  {
    "id": "koleksi-chopin-prelude-e-minor",
    "title": "Prelude Op. 28 No. 4 in E minor",
    "composer": "Frédéric Chopin",
    "categoryId": "klasik",
    "durationSec": 108,
    "bpm": 56,
    "timeSignature": [
      2,
      2
    ],
    "hands": "both",
    "editionNote": "Karya lengkap",
    "credit": "Partitur: Magnus Lewis-Smith, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/chopin-prelude-e-minor.mid"
  },
  {
    "id": "koleksi-chopin-prelude-a-major",
    "title": "Prelude Op. 28 No. 7 in A major",
    "composer": "Frédéric Chopin",
    "categoryId": "klasik",
    "durationSec": 24,
    "bpm": 120,
    "timeSignature": [
      3,
      4
    ],
    "hands": "both",
    "editionNote": "Karya lengkap",
    "credit": "Partitur: Magnus Lewis-Smith, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/chopin-prelude-a-major.mid"
  },
  {
    "id": "koleksi-liszt-consolation-3",
    "title": "Consolation No. 3",
    "composer": "Franz Liszt",
    "categoryId": "klasik",
    "durationSec": 243,
    "bpm": 60,
    "timeSignature": [
      4,
      4
    ],
    "hands": "both",
    "editionNote": "Karya lengkap",
    "credit": "Partitur: Ryan Prince, Mutopia Project (CC BY 4.0)",
    "midiUrl": "/koleksi/liszt-consolation-3.mid"
  },
  {
    "id": "koleksi-brahms-waltz-op39-15",
    "title": "Waltz Op. 39 No. 15",
    "composer": "Johannes Brahms",
    "categoryId": "klasik",
    "durationSec": 68,
    "bpm": 116,
    "timeSignature": [
      3,
      4
    ],
    "hands": "both",
    "editionNote": "Karya lengkap",
    "credit": "Partitur: Brian D. Rude, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/brahms-waltz-op39-15.mid"
  },
  {
    "id": "koleksi-greensleeves",
    "title": "Greensleeves",
    "composer": "Lagu rakyat Inggris",
    "categoryId": "rakyat-dunia",
    "durationSec": 39,
    "bpm": 150,
    "timeSignature": [
      3,
      4
    ],
    "hands": "both",
    "editionNote": "Aransemen piano dua tangan",
    "credit": "Partitur: Ralf Axel Gehlert, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/greensleeves.mid"
  },
  {
    "id": "koleksi-amazing-grace",
    "title": "Amazing Grace",
    "composer": "Lagu rohani tradisional",
    "categoryId": "rakyat-dunia",
    "durationSec": 72,
    "bpm": 60,
    "timeSignature": [
      9,
      8
    ],
    "hands": "right",
    "editionNote": "Melodi lengkap",
    "credit": "Partitur: Breizh Partitions, Mutopia Project (CC BY-SA 4.0)",
    "midiUrl": "/koleksi/amazing-grace.mid"
  },
  {
    "id": "koleksi-silent-night",
    "title": "Malam Kudus (Stille Nacht)",
    "composer": "Franz Xaver Gruber",
    "categoryId": "rakyat-dunia",
    "durationSec": 43,
    "bpm": 50,
    "timeSignature": [
      6,
      8
    ],
    "hands": "both",
    "editionNote": "Aransemen piano dua tangan",
    "credit": "Partitur: Steve Dunlop, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/silent-night.mid"
  },
  {
    "id": "koleksi-the-first-noel",
    "title": "The First Noel",
    "composer": "Lagu Natal tradisional Inggris",
    "categoryId": "rakyat-dunia",
    "durationSec": 40,
    "bpm": 107,
    "timeSignature": [
      3,
      4
    ],
    "hands": "both",
    "editionNote": "Aransemen piano dua tangan",
    "credit": "Partitur: Steve Dunlop, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/the-first-noel.mid"
  },
  {
    "id": "koleksi-brother-james-air",
    "title": "Brother James' Air",
    "composer": "James Leith Macbeth Bain",
    "categoryId": "rakyat-dunia",
    "durationSec": 36,
    "bpm": 60,
    "timeSignature": [
      3,
      2
    ],
    "hands": "both",
    "editionNote": "Aransemen piano dua tangan",
    "credit": "Partitur: Steve Dunlop, Mutopia Project (CC0)",
    "midiUrl": "/koleksi/brother-james-air.mid"
  }
];
