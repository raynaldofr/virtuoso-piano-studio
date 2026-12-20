import { parseMidiFile } from '../audio/midiFileParser';
import {
  CollectionCategoryId,
  CollectionSong,
  lessonDurationSec,
  midiFileToLesson,
} from './songCollection';

/**
 * Local (on-device) storage for MIDI files the player imports into the Koleksi Lagu shelves.
 * Files stay in this browser only; nothing is uploaded.
 */

const STORAGE_KEY = 'virtuoso-koleksi-midi-v1';
const MAX_FILE_BYTES = 1_500_000;

interface StoredImport {
  id: string;
  categoryId: CollectionCategoryId;
  title: string;
  addedAt: string;
  dataB64: string;
}

function readStore(): StoredImport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStore(items: StoredImport[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    throw new Error('Penyimpanan perangkat penuh. Hapus beberapa lagu impor lalu coba lagi.');
  }
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toCollectionSong(item: StoredImport): CollectionSong | null {
  try {
    const lesson = midiFileToLesson(parseMidiFile(b64ToBytes(item.dataB64)), {
      id: item.id,
      title: item.title,
      categoryId: item.categoryId,
    });
    return {
      lesson,
      categoryId: item.categoryId,
      durationSec: lessonDurationSec(lesson),
      source: 'imported',
      importId: item.id,
    };
  } catch {
    return null;
  }
}

export function loadImportedSongs(): CollectionSong[] {
  return readStore()
    .map(toCollectionSong)
    .filter((s): s is CollectionSong => s !== null);
}

export async function importMidiFile(
  file: File,
  categoryId: CollectionCategoryId
): Promise<CollectionSong> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File terlalu besar (maksimal 1,5 MB).');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const title = file.name.replace(/\.(mid|midi|kar)$/i, '').replace(/[_]+/g, ' ').trim() || 'Lagu MIDI';
  const item: StoredImport = {
    id: `koleksi-impor-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    categoryId,
    title,
    addedAt: new Date().toISOString(),
    dataB64: bytesToB64(bytes),
  };

  // Validate before saving so broken files never land in storage
  const song = toCollectionSong(item);
  if (!song) {
    // Re-run to surface the parser's own message
    midiFileToLesson(parseMidiFile(bytes), { id: item.id, title, categoryId });
    throw new Error('File MIDI tidak bisa dibaca.');
  }

  writeStore([...readStore(), item]);
  return song;
}

export function deleteImportedSong(id: string): void {
  writeStore(readStore().filter((i) => i.id !== id));
}
