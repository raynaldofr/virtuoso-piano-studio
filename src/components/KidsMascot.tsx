import React from 'react';

interface MiloMascotProps {
  mood?: 'happy' | 'cheer' | 'coach';
  size?: number;
}

/**
 * Milo si Kucing Maestro — Friendly illustrated vector mascot for Kids Mode.
 */
export const MiloCatMascot: React.FC<MiloMascotProps> = ({ mood = 'happy', size = 64 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      fill="none"
      aria-hidden="true"
      className={`milo-mascot-svg mood-${mood}`}
    >
      {/* Warm background halo */}
      <circle cx="44" cy="46" r="38" fill="#FFE8A3" stroke="#FFB703" strokeWidth="2.5" />

      {/* Cute cat ears */}
      <path d="M19 36 L15 14 L34 25 Z" fill="#FB8500" stroke="#9A4D00" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M21 31 L19 19 L30 26 Z" fill="#FFB5A7" />
      <path d="M69 36 L73 14 L54 25 Z" fill="#FB8500" stroke="#9A4D00" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M67 31 L69 19 L58 26 Z" fill="#FFB5A7" />

      {/* Cat head */}
      <ellipse cx="44" cy="47" rx="27" ry="23" fill="#FFA93A" stroke="#9A4D00" strokeWidth="2.2" />

      {/* Cream muzzle & forehead stripes */}
      <ellipse cx="44" cy="53" rx="16" ry="11" fill="#FFF7E6" />
      <path d="M40 26 V32 M44 25 V33 M48 26 V32" stroke="#D96B00" strokeWidth="2.2" strokeLinecap="round" />

      {/* Rosy cheeks */}
      <circle cx="26" cy="51" r="4.2" fill="#FF758F" fillOpacity="0.55" />
      <circle cx="62" cy="51" r="4.2" fill="#FF758F" fillOpacity="0.55" />

      {/* Expressive eyes */}
      {mood === 'cheer' ? (
        <>
          <path d="M30 44 Q34 39 38 44" stroke="#2B1D0E" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M50 44 Q54 39 58 44" stroke="#2B1D0E" strokeWidth="2.8" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="34" cy="43" r="4.3" fill="#2B1D0E" />
          <circle cx="32.7" cy="41.5" r="1.5" fill="#FFFFFF" />
          <circle cx="54" cy="43" r="4.3" fill="#2B1D0E" />
          <circle cx="52.7" cy="41.5" r="1.5" fill="#FFFFFF" />
        </>
      )}

      {/* Pink nose & happy cat smile */}
      <polygon points="44,48 40.8,45.5 47.2,45.5" fill="#E63946" />
      <path
        d={
          mood === 'cheer'
            ? 'M38 51 Q44 59 50 51 Z'
            : 'M38 51 Q41 55 44 51 Q47 55 50 51'
        }
        fill={mood === 'cheer' ? '#E63946' : 'none'}
        stroke="#2B1D0E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Whiskers */}
      <path d="M14 47 H23 M15 52 H23 M65 47 H74 M65 52 H73" stroke="#9A4D00" strokeWidth="1.8" strokeLinecap="round" />

      {/* Maestro red bow-tie */}
      <polygon points="44,70 34,65 34,75" fill="#E63946" stroke="#8D1B24" strokeWidth="1.6" />
      <polygon points="44,70 54,65 54,75" fill="#E63946" stroke="#8D1B24" strokeWidth="1.6" />
      <circle cx="44" cy="70" r="3.2" fill="#FFB703" stroke="#8D1B24" strokeWidth="1.5" />

      {/* Floating musical note badge */}
      <g transform="translate(65, 9)">
        <circle cx="9" cy="9" r="9" fill="#2EC4B6" />
        <text
          x="9"
          y="13"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fill="#FFFFFF"
        >
          ♪
        </text>
      </g>
    </svg>
  );
};

interface IslandBadgeProps {
  mascotId?: 'cat' | 'bunny' | 'dolphin' | 'panda' | 'owl' | 'dragon';
  levelNumber: number;
}

const ISLAND_STYLE: Record<
  number,
  { bg: string; ring: string; emoji: string; label: string }
> = {
  1: { bg: '#FFF0C2', ring: '#FFB703', emoji: '🐱', label: 'Taman Kucing' },
  2: { bg: '#FFE0E6', ring: '#FF6B8B', emoji: '🐰', label: 'Bukit Kelinci' },
  3: { bg: '#D8F5FF', ring: '#219EBC', emoji: '🐬', label: 'Teluk Lumba' },
  4: { bg: '#DCFCE7', ring: '#2EC4B6', emoji: '🐼', label: 'Hutan Panda' },
  5: { bg: '#FDE6C4', ring: '#FB8500', emoji: '🦉', label: 'Istana Hantu' },
  6: { bg: '#FFE2D6', ring: '#E63946', emoji: '🐉', label: 'Angkasa Naga' },
};

export const KidsIslandBadge: React.FC<IslandBadgeProps> = ({ levelNumber }) => {
  const theme = ISLAND_STYLE[levelNumber] || ISLAND_STYLE[1];
  return (
    <span
      className="kids-island-avatar"
      style={{
        background: theme.bg,
        borderColor: theme.ring,
      }}
      aria-hidden="true"
    >
      <span>{theme.emoji}</span>
    </span>
  );
};

/**
 * Celebratory floating confetti & stars burst rendered inside high-score / Mastery Crown summary modal.
 */
export const CelebrationConfetti: React.FC = () => {
  const pieces = [
    { left: '8%', color: '#FFB703', delay: '0ms', glyph: '★' },
    { left: '18%', color: '#2EC4B6', delay: '90ms', glyph: '♪' },
    { left: '30%', color: '#FF6B6B', delay: '40ms', glyph: '✦' },
    { left: '44%', color: '#219EBC', delay: '130ms', glyph: '★' },
    { left: '58%', color: '#FB8500', delay: '20ms', glyph: '♫' },
    { left: '72%', color: '#2EC4B6', delay: '110ms', glyph: '★' },
    { left: '84%', color: '#FF6B6B', delay: '60ms', glyph: '✦' },
    { left: '93%', color: '#FFB703', delay: '150ms', glyph: '♪' },
  ];

  return (
    <div className="celebration-confetti" aria-hidden="true">
      {pieces.map((p, idx) => (
        <span
          key={idx}
          className="confetti-piece"
          style={{
            left: p.left,
            color: p.color,
            animationDelay: p.delay,
          }}
        >
          {p.glyph}
        </span>
      ))}
    </div>
  );
};
