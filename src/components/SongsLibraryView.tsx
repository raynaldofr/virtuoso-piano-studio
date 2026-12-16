import React, { useMemo, useState } from 'react';
import { Lock, Play, Star } from 'lucide-react';
import { LESSONS } from '../data/curriculum';
import { Lesson, LessonProgressRecord } from '../types/music';

interface SongsLibraryViewProps {
  progressMap: Record<string, LessonProgressRecord>;
  unlockedLevel: number;
  freeAccessMode: boolean;
  onStartLesson: (lesson: Lesson) => void;
}

const DIFFICULTIES = ['Semua', 'Pemula', 'Dasar', 'Menengah', 'Lanjutan', 'Mahir'] as const;

export const SongsLibraryView: React.FC<SongsLibraryViewProps> = ({
  progressMap,
  unlockedLevel,
  freeAccessMode,
  onStartLesson,
}) => {
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('Semua');
  const [handsFilter, setHandsFilter] = useState<'all' | 'one' | 'both'>('all');

  const songs = useMemo(() => {
    return LESSONS.filter((l) => l.isSong).filter((song) => {
      if (difficulty !== 'Semua' && song.difficultyLabel !== difficulty) return false;
      if (handsFilter === 'one' && song.hands === 'both') return false;
      if (handsFilter === 'both' && song.hands !== 'both') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          song.title.toLowerCase().includes(q) ||
          song.composer.toLowerCase().includes(q) ||
          song.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [difficulty, handsFilter, search]);

  return (
    <div>
      <div className="section-header-row">
        <div>
          <h1 className="section-heading" style={{ fontSize: '1.85rem' }}>
            Perpustakaan Lagu Terpandu
          </h1>
          <p className="section-sub">
            Mainkan lagu populer, Nusantara, klasik abadi, hingga progresi Jazz dengan panduan not
            balok & falling notes interaktif.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <input
          type="search"
          id="songs-search-input"
          className="search-input"
          placeholder="Cari judul lagu, komposer, atau genre..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {DIFFICULTIES.map((d) => (
          <button
            key={d}
            type="button"
            className={`filter-chip ${difficulty === d ? 'active' : ''}`}
            onClick={() => setDifficulty(d)}
          >
            {d}
          </button>
        ))}

        <button
          type="button"
          className={`filter-chip ${handsFilter === 'both' ? 'active' : ''}`}
          onClick={() => setHandsFilter((h) => (h === 'both' ? 'all' : 'both'))}
        >
          Khusus 2 Tangan
        </button>
      </div>

      <div className="lessons-grid">
        {songs.map((song) => {
          const rec = progressMap[song.id];
          const stars = rec?.stars ?? 0;
          const accessible = freeAccessMode || song.levelNumber <= unlockedLevel;

          return (
            <button
              key={song.id}
              type="button"
              className={`lesson-card ${rec?.completed ? 'completed' : ''}`}
              disabled={!accessible}
              onClick={() => onStartLesson(song)}
            >
              <div>
                <div className="lesson-card-top">
                  <span className="lesson-type-tag song">
                    Level {song.levelNumber} · {song.difficultyLabel}
                  </span>
                  {accessible ? (
                    <Play size={15} color="var(--accent-brass)" />
                  ) : (
                    <Lock size={15} color="var(--ink-muted)" />
                  )}
                </div>

                <div className="lesson-title">{song.title}</div>
                <p className="lesson-subtitle">
                  {song.composer} — {song.subtitle}
                </p>
              </div>

              <div className="lesson-footer">
                <div className="lesson-meta-inline">
                  <span className={`hand-dot ${song.hands}`}>
                    {song.hands === 'both' ? '2 Tangan' : '1 Tangan'}
                  </span>
                  <span>·</span>
                  <span className="mono">{song.bpm} BPM</span>
                  {rec?.bestAccuracy ? (
                    <>
                      <span>·</span>
                      <span className="mono">{rec.bestAccuracy}%</span>
                    </>
                  ) : null}
                </div>

                <div className="stars-row">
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

      {songs.length === 0 && (
        <div
          className="studio-card"
          style={{ textAlign: 'center', marginTop: 16, color: 'var(--ink-secondary)' }}
        >
          Tidak ada lagu yang cocok dengan filter pencarian Anda.
        </div>
      )}
    </div>
  );
};
