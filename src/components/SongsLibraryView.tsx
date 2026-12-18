import React, { useMemo, useState } from 'react';
import { Crown, Lock, Play, Repeat, Star } from 'lucide-react';
import { ALL_PLAYABLE_LESSONS } from '../data/curriculum';
import { getLessonMasteryInfo, isLessonUnlockedInPath } from '../data/masterySystem';
import { AudienceMode, Lesson, LessonProgressRecord } from '../types/music';

interface SongsLibraryViewProps {
  audienceMode: AudienceMode;
  progressMap: Record<string, LessonProgressRecord>;
  unlockedLevel: number;
  freeAccessMode: boolean;
  onStartLesson: (lesson: Lesson) => void;
}

const DIFFICULTIES = [
  'Semua',
  'Mode Bebas (Anime & Pop)',
  'Lagu Nusantara',
  'Pemula',
  'Dasar',
  'Menengah',
  'Lanjutan',
  'Mahir',
] as const;

export const SongsLibraryView: React.FC<SongsLibraryViewProps> = ({
  audienceMode,
  progressMap,
  unlockedLevel,
  freeAccessMode,
  onStartLesson,
}) => {
  const isKids = audienceMode === 'kids';
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('Semua');
  const [handsFilter, setHandsFilter] = useState<'all' | 'one' | 'both'>('all');

  const songs = useMemo(() => {
    return ALL_PLAYABLE_LESSONS.filter((l) => l.isSong).filter((song) => {
      if (difficulty === 'Mode Bebas (Anime & Pop)') {
        if (!song.isFreePlaySong) return false;
      } else if (difficulty === 'Lagu Nusantara') {
        if (!song.category.toLowerCase().includes('nusantara')) return false;
      } else if (difficulty !== 'Semua' && song.difficultyLabel !== difficulty) {
        return false;
      }
      if (handsFilter === 'one' && song.hands === 'both') return false;
      if (handsFilter === 'both' && song.hands !== 'both') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          song.title.toLowerCase().includes(q) ||
          (song.kidsTitle || '').toLowerCase().includes(q) ||
          song.composer.toLowerCase().includes(q) ||
          song.category.toLowerCase().includes(q) ||
          (song.styleTag || '').toLowerCase().includes(q)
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
            {isKids
              ? 'Koleksi Lagu Seru & Petualangan Musik!'
              : 'Perpustakaan Lagu Terpandu (40+ Lagu)'}
          </h1>
          <p className="section-sub">
            {isKids
              ? 'Pilih lagu anak ceria, lagu Nusantara, Studio Ghibli, Anime, Taylor Swift, hingga musik klasik seru!'
              : 'Mainkan 40+ aransemen mulai dari lagu pemula, Nusantara, Studio Ghibli, Anime, Taylor Swift, Ragtime, hingga Masterpiece Klasik & Jazz.'}
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <input
          type="search"
          id="songs-search-input"
          className="search-input"
          placeholder={
            isKids
              ? 'Cari Baby Shark, Bintang Kecil, Pelangi, Ghibli...'
              : 'Cari Ghibli, Nusantara, Taylor Swift, Mozart, Chopin...'
          }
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
          const mastery = getLessonMasteryInfo(rec, audienceMode);
          const access = isLessonUnlockedInPath(
            song,
            progressMap,
            unlockedLevel,
            freeAccessMode
          );

          return (
            <button
              key={song.id}
              type="button"
              className={`lesson-card ${rec?.completed ? 'completed' : ''} ${
                mastery.isMastered ? 'mastered-crown' : ''
              } ${!access.unlocked ? 'path-locked' : ''}`}
              disabled={!access.unlocked}
              title={!access.unlocked ? access.lockReason : mastery.nextStepHint}
              onClick={() => onStartLesson(song)}
            >
              <div>
                <div className="lesson-card-top">
                  <span className={`lesson-type-tag ${song.isBossExam ? 'exam' : 'song'}`}>
                    {song.isFreePlaySong
                      ? `★ Mode Bebas · ${song.styleTag || song.difficultyLabel}`
                      : song.isBossExam
                        ? `🏆 Ujian Level ${song.levelNumber}`
                        : `Level ${song.levelNumber} · ${song.difficultyLabel}`}
                  </span>
                  {mastery.isMastered ? (
                    <span className="crown-badge">
                      <Crown size={12} />
                      <span>Mahir</span>
                    </span>
                  ) : access.unlocked ? (
                    <Play size={15} color="var(--accent-brass)" />
                  ) : (
                    <Lock size={15} color="var(--ink-muted)" />
                  )}
                </div>

                <div className="lesson-title">
                  {isKids && song.kidsTitle ? song.kidsTitle : song.title}
                </div>
                <p className="lesson-subtitle">
                  {!access.unlocked ? access.lockReason : `${song.composer} — ${song.subtitle}`}
                </p>

                {access.unlocked && rec && rec.attempts > 0 && (
                  <div className="lesson-mastery-hint">
                    <Repeat size={11} />
                    <span className="mono">
                      {rec.attempts}x main · {rec.bestAccuracy}% · Tempo {rec.bestTempoPercent}%
                    </span>
                  </div>
                )}
              </div>

              <div className="lesson-footer">
                <div className="lesson-meta-inline">
                  <span className={`hand-dot ${song.hands}`}>
                    {song.hands === 'both' ? '2 Tangan' : '1 Tangan'}
                  </span>
                  <span>·</span>
                  <span className="mono">{song.bpm} BPM</span>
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
