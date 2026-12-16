import React from 'react';
import { Hand, HandsMode, Lesson, NoteSpec } from '../types/music';
import { isBlackKey, midiToNoteName } from '../audio/noteUtils';

export interface HandAnchorState {
  hand: Hand;
  anchorLowMidi: number;
  anchorHighMidi: number;
  rangeLabel: string;
  /** Maps finger (1..5) -> standby MIDI note */
  fingerToMidi: Map<number, number>;
  /** Maps MIDI note -> standby finger (1..5) for PianoKeyboard home-key dots */
  midiToFinger: Map<number, 1 | 2 | 3 | 4 | 5>;
  /** Currently active fingers on this step -> note name */
  activeFingers: Map<number, string>;
  /** Detected upcoming crossing/shift hint (e.g. Thumb-Under, Finger-Over, Shift) */
  shiftHint: string | null;
}

export interface DualHandGuidance {
  left: HandAnchorState | null;
  right: HandAnchorState | null;
  shiftAlert: string | null;
}

/** Shifts a MIDI note by `whiteSteps` diatonic white keys (positive = up, negative = down) */
function shiftWhiteKeys(baseMidi: number, whiteSteps: number): number {
  let m = baseMidi;
  if (isBlackKey(m)) {
    m = whiteSteps >= 0 ? m - 1 : m + 1;
  }
  const dir = whiteSteps >= 0 ? 1 : -1;
  let remaining = Math.abs(whiteSteps);
  while (remaining > 0 && m > 21 && m < 108) {
    m += dir;
    if (!isBlackKey(m)) {
      remaining -= 1;
    }
  }
  return Math.max(21, Math.min(108, m));
}

function computeSingleHandAnchor(
  lesson: Lesson,
  activeStepIndex: number,
  hand: Hand
): HandAnchorState | null {
  const hasHandInLesson = lesson.steps.some((s) => s.notes.some((n) => n.hand === hand));
  if (!hasHandInLesson) return null;

  const safeIdx = Math.max(0, Math.min(lesson.steps.length - 1, activeStepIndex));
  const activeStep = lesson.steps[safeIdx];
  const activeNotes: NoteSpec[] = activeStep
    ? activeStep.notes.filter((n) => n.hand === hand)
    : [];

  // Look ahead up to 5 steps to determine hand anchor even when this hand rests on current beat
  const upcomingNotes: NoteSpec[] = [];
  for (let i = safeIdx; i < Math.min(lesson.steps.length, safeIdx + 6); i++) {
    lesson.steps[i].notes.forEach((n) => {
      if (n.hand === hand) upcomingNotes.push(n);
    });
    if (upcomingNotes.length >= 6) break;
  }

  // Fallback to scanning backwards if near end of song
  if (upcomingNotes.length === 0) {
    for (let i = safeIdx; i >= 0; i--) {
      const found = lesson.steps[i].notes.filter((n) => n.hand === hand);
      if (found.length > 0) {
        upcomingNotes.push(...found);
        break;
      }
    }
  }
  if (upcomingNotes.length === 0) return null;

  const reference = activeNotes[0] || upcomingNotes[0];
  const refFinger: 1 | 2 | 3 | 4 | 5 = reference.finger ?? (hand === 'right' ? 1 : 5);

  // Pin authoritative finger->MIDI pairs while preserving strict anatomical order:
  // Right hand: finger 1 < 2 < 3 < 4 < 5 in pitch. Left hand: finger 5 < 4 < 3 < 2 < 1 in pitch.
  const pinned = new Map<number, number>();
  const activeFingers = new Map<number, string>();

  const fitsMonotonicity = (finger: number, midi: number): boolean => {
    for (const [pf, pm] of pinned.entries()) {
      if (pf === finger) return pm === midi;
      const expectedHigher = hand === 'right' ? finger > pf : finger < pf;
      if (expectedHigher && midi <= pm) return false;
      if (!expectedHigher && midi >= pm) return false;
      // Reject wide jumps belonging to a different hand position (handled by shiftHint)
      if (Math.abs(midi - pm) > Math.abs(finger - pf) * 4 + 3) return false;
    }
    return true;
  };

  if (activeNotes.length > 0) {
    activeNotes.forEach((n) => {
      const f = n.finger ?? refFinger;
      pinned.set(f, n.midi);
      activeFingers.set(f, midiToNoteName(n.midi));
    });
  } else {
    pinned.set(refFinger, reference.midi);
  }

  // Incorporate upcoming notes (next 3 steps) ONLY when they fit the same hand posture cleanly
  for (let i = safeIdx + 1; i < Math.min(lesson.steps.length, safeIdx + 4); i++) {
    lesson.steps[i].notes.forEach((n) => {
      if (n.hand === hand && n.finger && !pinned.has(n.finger) && fitsMonotonicity(n.finger, n.midi)) {
        pinned.set(n.finger, n.midi);
      }
    });
  }

  // Fill remaining unpinned fingers relative to nearest pinned finger
  const fingerToMidi = new Map<number, number>(pinned);
  const pinnedEntries = [...pinned.entries()];
  for (let f = 1; f <= 5; f++) {
    if (fingerToMidi.has(f)) continue;
    let nearestF = pinnedEntries[0][0];
    let nearestM = pinnedEntries[0][1];
    let bestDist = Math.abs(f - nearestF);
    for (const [pf, pm] of pinnedEntries) {
      const d = Math.abs(f - pf);
      if (d < bestDist) {
        bestDist = d;
        nearestF = pf;
        nearestM = pm;
      }
    }
    const delta = hand === 'right' ? f - nearestF : nearestF - f;
    fingerToMidi.set(f, shiftWhiteKeys(nearestM, delta));
  }

  // Final monotonic safeguard in ascending pitch order so two fingers never show duplicate pitch labels
  const ascendingFingers: Array<1 | 2 | 3 | 4 | 5> = hand === 'right' ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1];
  for (let i = 1; i < ascendingFingers.length; i++) {
    const prevF = ascendingFingers[i - 1];
    const curF = ascendingFingers[i];
    const prevM = fingerToMidi.get(prevF)!;
    const curM = fingerToMidi.get(curF)!;
    if (curM <= prevM) {
      if (!pinned.has(curF)) {
        fingerToMidi.set(curF, shiftWhiteKeys(prevM, 1));
      } else if (!pinned.has(prevF)) {
        fingerToMidi.set(prevF, shiftWhiteKeys(curM, -1));
      }
    }
  }
  for (let i = ascendingFingers.length - 2; i >= 0; i--) {
    const curF = ascendingFingers[i];
    const nextF = ascendingFingers[i + 1];
    const curM = fingerToMidi.get(curF)!;
    const nextM = fingerToMidi.get(nextF)!;
    if (curM >= nextM && !pinned.has(curF)) {
      fingerToMidi.set(curF, shiftWhiteKeys(nextM, -1));
    }
  }

  const midiToFinger = new Map<number, 1 | 2 | 3 | 4 | 5>();
  const allMidis: number[] = [];
  ([1, 2, 3, 4, 5] as const).forEach((f) => {
    const m = fingerToMidi.get(f);
    if (m !== undefined) {
      midiToFinger.set(m, f);
      allMidis.push(m);
    }
  });

  const anchorLowMidi = Math.min(...allMidis);
  const anchorHighMidi = Math.max(...allMidis);
  const rangeLabel = `${midiToNoteName(anchorLowMidi)}–${midiToNoteName(anchorHighMidi)}`;

  // Detect upcoming Thumb-Under / Finger-Over / Wide Shift coaching hint
  let shiftHint: string | null = null;
  if (activeNotes.length === 1 && activeNotes[0].finger) {
    const cur = activeNotes[0];
    // Find very next step that uses this same hand
    for (let i = safeIdx + 1; i < Math.min(lesson.steps.length, safeIdx + 3); i++) {
      const nextHandNotes = lesson.steps[i].notes.filter((n) => n.hand === hand);
      if (nextHandNotes.length === 0) continue;
      const nxt = nextHandNotes[0];
      if (nxt.finger && cur.finger) {
        if (hand === 'right') {
          if (nxt.midi > cur.midi && nxt.finger < cur.finger) {
            shiftHint = `Thumb-Under (Kanan): selipkan Jari ${nxt.finger} ke ${midiToNoteName(nxt.midi)}`;
          } else if (nxt.midi < cur.midi && nxt.finger > cur.finger) {
            shiftHint = `Finger-Over (Kanan): silangkan Jari ${nxt.finger} ke ${midiToNoteName(nxt.midi)}`;
          } else if (Math.abs(nxt.midi - cur.midi) >= 7) {
            shiftHint = `Geser Tangan Kanan → ${midiToNoteName(nxt.midi)} (Jari ${nxt.finger})`;
          }
        } else {
          if (nxt.midi < cur.midi && nxt.finger < cur.finger) {
            shiftHint = `Thumb-Under (Kiri): selipkan Jari ${nxt.finger} ke ${midiToNoteName(nxt.midi)}`;
          } else if (nxt.midi > cur.midi && nxt.finger > cur.finger) {
            shiftHint = `Finger-Over (Kiri): silangkan Jari ${nxt.finger} ke ${midiToNoteName(nxt.midi)}`;
          } else if (Math.abs(nxt.midi - cur.midi) >= 7) {
            shiftHint = `Geser Tangan Kiri → ${midiToNoteName(nxt.midi)} (Jari ${nxt.finger})`;
          }
        }
      }
      break;
    }
  }

  return {
    hand,
    anchorLowMidi,
    anchorHighMidi,
    rangeLabel,
    fingerToMidi,
    midiToFinger,
    activeFingers,
    shiftHint,
  };
}

export function computeDualHandGuidance(
  lesson: Lesson,
  activeStepIndex: number,
  handFilter: HandsMode
): DualHandGuidance {
  const left =
    handFilter === 'right' ? null : computeSingleHandAnchor(lesson, activeStepIndex, 'left');
  const right =
    handFilter === 'left' ? null : computeSingleHandAnchor(lesson, activeStepIndex, 'right');

  return {
    left,
    right,
    shiftAlert: right?.shiftHint || left?.shiftHint || null,
  };
}

interface SingleHandSvgProps {
  state: HandAnchorState;
  compact: boolean;
}

const SingleHandSvg: React.FC<SingleHandSvgProps> = ({ state, compact }) => {
  const isLeft = state.hand === 'left';
  // Left hand left-to-right: 5, 4, 3, 2, 1. Right hand left-to-right: 1, 2, 3, 4, 5.
  const fingerOrder: Array<1 | 2 | 3 | 4 | 5> = isLeft ? [5, 4, 3, 2, 1] : [1, 2, 3, 4, 5];

  // Anatomical vertical fingertip positions (y) & lengths for realistic palm silhouette
  const fingerLayout: Record<1 | 2 | 3 | 4 | 5, { tipY: number; width: number }> = {
    1: { tipY: 42, width: 15 }, // Thumb (lower & slightly wider)
    2: { tipY: 16, width: 13 }, // Index
    3: { tipY: 10, width: 13 }, // Middle (tallest)
    4: { tipY: 15, width: 13 }, // Ring
    5: { tipY: 27, width: 12 }, // Pinky
  };

  const xPositions = [20, 44, 68, 92, 116];
  const handAccent = isLeft ? '#4686c2' : '#2ca87e';
  const handSoft = isLeft ? 'rgba(70, 134, 194, 0.22)' : 'rgba(44, 168, 126, 0.22)';
  const widthPx = compact ? 118 : 156;
  const heightPx = compact ? 64 : 96;

  return (
    <div className={`hand-diagram-box ${compact ? 'compact' : ''}`}>
      <div className="hand-diagram-header">
        <span className="hand-diagram-title" style={{ color: handAccent }}>
          {isLeft ? 'Tangan Kiri' : 'Tangan Kanan'}
        </span>
        <span className="hand-diagram-range mono">{state.rangeLabel}</span>
      </div>

      <svg
        width={widthPx}
        height={heightPx}
        viewBox="0 0 136 92"
        aria-label={`Posisi jari ${isLeft ? 'tangan kiri' : 'tangan kanan'} ${state.rangeLabel}`}
      >
        {/* Palm base */}
        <rect
          x={22}
          y={48}
          width={92}
          height={36}
          rx={16}
          fill={handSoft}
          stroke={handAccent}
          strokeWidth={1.3}
          strokeOpacity={0.55}
        />

        {/* 5 Fingers */}
        {fingerOrder.map((fingerNum, idx) => {
          const cx = xPositions[idx];
          const spec = fingerLayout[fingerNum];
          const isActive = state.activeFingers.has(fingerNum);
          const noteLabel =
            state.activeFingers.get(fingerNum) ||
            (state.fingerToMidi.get(fingerNum) !== undefined
              ? midiToNoteName(state.fingerToMidi.get(fingerNum)!)
              : '');

          return (
            <g key={fingerNum}>
              {/* Finger shaft */}
              <rect
                x={cx - spec.width / 2}
                y={spec.tipY}
                width={spec.width}
                height={58 - spec.tipY}
                rx={spec.width / 2}
                fill={isActive ? '#e8b352' : handSoft}
                stroke={isActive ? '#fff4d6' : handAccent}
                strokeWidth={isActive ? 2 : 1.2}
                strokeOpacity={isActive ? 1 : 0.65}
              />

              {/* Active fingertip halo */}
              {isActive && (
                <circle
                  cx={cx}
                  cy={spec.tipY + 8}
                  r={10.5}
                  fill="rgba(232, 179, 82, 0.28)"
                />
              )}

              {/* Finger number badge (1-5) */}
              <text
                x={cx}
                y={spec.tipY + 12}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
                fill={isActive ? '#191614' : '#faf7f0'}
              >
                {fingerNum}
              </text>

              {/* Standby / active note name on palm */}
              <text
                x={cx}
                y={76}
                textAnchor="middle"
                fontSize="8.2"
                fontWeight={isActive ? '700' : '500'}
                fontFamily="JetBrains Mono, monospace"
                fill={isActive ? '#e8b352' : 'rgba(250, 247, 240, 0.72)'}
              >
                {noteLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface HandPositionGuideProps {
  guidance: DualHandGuidance;
  variant: 'stage' | 'briefing';
  handPositionHint?: string;
  promptLabel?: string;
}

export const HandPositionGuide: React.FC<HandPositionGuideProps> = ({
  guidance,
  variant,
  handPositionHint,
  promptLabel,
}) => {
  if (!guidance.left && !guidance.right) return null;

  if (variant === 'briefing') {
    return (
      <div className="hand-briefing-card">
        <div className="hand-briefing-top">
          <strong style={{ fontSize: '0.88rem', color: '#faf7f0' }}>
            Panduan Posisi Tangan & Penomoran Jari (1 = Ibu Jari · 5 = Kelingking)
          </strong>
        </div>

        <div className="hand-diagrams-row">
          {guidance.left && <SingleHandSvg state={guidance.left} compact={false} />}
          {guidance.right && <SingleHandSvg state={guidance.right} compact={false} />}
        </div>

        {handPositionHint && (
          <p className="hand-briefing-hint">{handPositionHint}</p>
        )}

        <div className="posture-checklist">
          <span>• Pergelangan sejajar tuts</span>
          <span>• Jari melengkung rileks (seperti memegang bola)</span>
          <span>• Bahu & siku santai</span>
        </div>
      </div>
    );
  }

  return (
    <div className="stage-hand-dock" aria-label="Panduan posisi jari dan tangan real-time">
      <div className="stage-hand-dock-side">
        {guidance.left && <SingleHandSvg state={guidance.left} compact />}
      </div>

      <div className="stage-hand-dock-center">
        {promptLabel && (
          <div className="stage-dock-prompt">{promptLabel}</div>
        )}
        {guidance.shiftAlert ? (
          <div className="stage-shift-pill">{guidance.shiftAlert}</div>
        ) : (
          <div className="stage-dock-tip">
            1 = Ibu Jari · 5 = Kelingking · Posisi tangan rileks & melengkung
          </div>
        )}
      </div>

      <div className="stage-hand-dock-side right">
        {guidance.right && <SingleHandSvg state={guidance.right} compact />}
      </div>
    </div>
  );
};
