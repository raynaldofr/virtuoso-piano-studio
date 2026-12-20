import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Headphones, Music2, Play, Trash2, Upload } from 'lucide-react';
import { AudienceMode, Lesson, LessonProgressRecord } from '../types/music';
import {
  COLLECTION_CATEGORIES,
  CollectionCategory,
  CollectionCategoryId,
  CollectionSong,
  getBuiltInCollectionSongs,
  resolveCollectionLesson,
} from '../data/songCollection';
import { deleteImportedSong, importMidiFile, loadImportedSongs } from '../data/importedSongs';
import { pianoSynth } from '../audio/pianoSynth';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface SongCollectionViewProps {
  audienceMode: AudienceMode;
  progressMap: Record<string, LessonProgressRecord>;
  /** listenOnly = open the stage and immediately play the full song as a demo */
  onStartSong: (lesson: Lesson, listenOnly: boolean) => void;
}

export const SongCollectionView: React.FC<SongCollectionViewProps> = ({
  audienceMode,
  progressMap,
  onStartSong,
}) => {
  const isKids = audienceMode === 'kids';
  const [activeCategory, setActiveCategory] = useState<CollectionCategoryId | null>(null);
  const [imported, setImported] = useState<CollectionSong[]>(() => loadImportedSongs());
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allSongs = useMemo(() => [...getBuiltInCollectionSongs(), ...imported], [imported]);
  const countFor = (id: CollectionCategoryId) => allSongs.filter((s) => s.categoryId === id).length;

  const category = COLLECTION_CATEGORIES.find((c) => c.id === activeCategory) ?? null;
  const songs = allSongs.filter((s) => s.categoryId === activeCategory);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !activeCategory) return;
    setImportError(null);
    setImporting(true);
    const added: CollectionSong[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      try {
        added.push(await importMidiFile(file, activeCategory));
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof Error ? err.message : 'gagal dibaca'}`);
      }
    }
    if (added.length) setImported((prev) => [...prev, ...added]);
    if (errors.length) setImportError(errors.join(' · '));
    setImporting(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDelete = (song: CollectionSong) => {
    if (!song.importId) return;
    deleteImportedSong(song.importId);
    setImported((prev) => prev.filter((s) => s.importId !== song.importId));
  };

  const [loadingId, setLoadingId] = useState<string | null>(null);

  const start = async (song: CollectionSong, listenOnly: boolean) => {
    // Unlock audio inside the click so iPad/Safari allows the demo to sound
    pianoSynth.unlock();
    setImportError(null);
    setLoadingId(song.id);
    try {
      onStartSong(await resolveCollectionLesson(song), listenOnly);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Lagu gagal dimuat');
    } finally {
      setLoadingId(null);
    }
  };

  if (!category) {
    return (
      <div>
        <div className="section-header-row">
          <div>
            <h1 className="section-heading" style={{ fontSize: '1.85rem' }}>
              {isKids ? 'Rak Lagu Ajaib' : 'Koleksi Lagu Lengkap'}
            </h1>
            <p className="section-sub">
              Pilih rak lagu. Setiap lagu diputar dari awal sampai akhir dengan panjang dan tempo
              aslinya, lalu bisa kamu latih dengan panduan not.
            </p>
          </div>
        </div>

        <div className="collection-grid">
          {COLLECTION_CATEGORIES.map((cat) => (
            <CategoryCard
              key={cat.id}
              category={cat}
              count={countFor(cat.id)}
              onOpen={() => {
                setImportError(null);
                setActiveCategory(cat.id);
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="section-header-row">
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setActiveCategory(null)}
            style={{ marginBottom: 8, paddingLeft: 0 }}
          >
            <ArrowLeft size={15} />
            <span>Semua rak</span>
          </button>
          <h1 className="section-heading" style={{ fontSize: '1.85rem' }}>
            <span aria-hidden="true">{category.emoji}</span> {category.title}
          </h1>
          <p className="section-sub">{category.description}</p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mid,.midi,audio/midi,audio/x-midi"
            multiple
            hidden
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <button
            type="button"
            id="collection-import-btn"
            className="btn btn-primary"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            <span>{importing ? 'Mengimpor…' : 'Impor file MIDI'}</span>
          </button>
        </div>
      </div>

      {!category.hasBuiltIn && (
        <div className="collection-note">
          Lagu {category.title} masih dilindungi hak cipta, jadi aplikasi tidak menyertakannya.
          Impor file MIDI yang kamu punya atau sudah kamu beli. File hanya disimpan di perangkat
          ini.
        </div>
      )}

      {importError && (
        <div role="alert" className="alert-banner warning" style={{ marginBottom: 14 }}>
          <span>{importError}</span>
        </div>
      )}

      {songs.length === 0 ? (
        <div className="studio-card collection-empty">
          <Music2 size={28} color="var(--accent-brass)" />
          <p>Rak ini masih kosong. Tekan “Impor file MIDI” untuk menambahkan lagu pertamamu.</p>
        </div>
      ) : (
        <div className="collection-list">
          {songs.map((song) => {
            const rec = progressMap[song.id];
            return (
              <div key={song.id} className="collection-row">
                <div className="collection-row-main">
                  <div className="lesson-title" style={{ margin: 0 }}>
                    {song.title}
                  </div>
                  <div className="lesson-subtitle" style={{ margin: '2px 0 0' }}>
                    {song.composer}
                    {song.editionNote ? ` · ${song.editionNote}` : ''}
                  </div>
                  {song.credit && <div className="collection-credit">{song.credit}</div>}
                  <div className="collection-meta mono">
                    <span>{formatClock(song.durationSec)}</span>
                    <span>·</span>
                    <span>{song.bpm} BPM</span>
                    <span>·</span>
                    <span>
                      {song.timeSignature[0]}/{song.timeSignature[1]}
                    </span>
                    <span>·</span>
                    <span>{song.hands === 'both' ? '2 tangan' : '1 tangan'}</span>
                    {rec && rec.attempts > 0 && (
                      <>
                        <span>·</span>
                        <span>Terbaik {rec.bestAccuracy}%</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="collection-row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={loadingId !== null}
                    onClick={() => void start(song, true)}
                  >
                    <Headphones size={14} />
                    <span>{loadingId === song.id ? 'Memuat…' : 'Dengar lengkap'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={loadingId !== null}
                    onClick={() => void start(song, false)}
                  >
                    <Play size={14} />
                    <span>Latihan</span>
                  </button>
                  {song.source === 'imported' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Hapus ${song.title}`}
                      title="Hapus dari rak"
                      onClick={() => handleDelete(song)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CategoryCard: React.FC<{
  category: CollectionCategory;
  count: number;
  onOpen: () => void;
}> = ({ category, count, onOpen }) => (
  <button type="button" className="lesson-card collection-card" onClick={onOpen}>
    <div className="collection-card-emoji" aria-hidden="true">
      {category.emoji}
    </div>
    <div>
      <div className="lesson-title">{category.title}</div>
      <p className="lesson-subtitle">{category.description}</p>
    </div>
    <div className="lesson-type-tag song">
      {count > 0 ? `${count} lagu` : 'Kosong · impor MIDI'}
    </div>
  </button>
);
