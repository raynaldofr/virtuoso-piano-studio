import React, { useMemo } from 'react';
import { AudienceMode, NoteSpec } from '../types/music';
import { buildKeyboardLayout } from '../audio/noteUtils';
import { DualHandGuidance } from './HandPositionGuide';

export const KIDS_PITCH_PALETTE: Record<
  number,
  { color: string; dark: string; solfege: string }
> = {
  0: { color: '#FF595E', dark: '#C8373C', solfege: 'Do' }, // C
  1: { color: '#F3722C', dark: '#B94E14', solfege: 'Di' }, // C#
  2: { color: '#FF924C', dark: '#C96624', solfege: 'Re' }, // D
  3: { color: '#F9A826', dark: '#C17A0F', solfege: 'Ri' }, // D#
  4: { color: '#F4B925', dark: '#B9860B', solfege: 'Mi' }, // E
  5: { color: '#6CBF29', dark: '#4C8F16', solfege: 'Fa' }, // F
  6: { color: '#38B000', dark: '#257900', solfege: 'Fi' }, // F#
  7: { color: '#2EC4B6', dark: '#1B8F84', solfege: 'Sol' }, // G
  8: { color: '#00A8E8', dark: '#0075A3', solfege: 'Sel' }, // G#
  9: { color: '#277DA1', dark: '#1A5770', solfege: 'La' }, // A
  10: { color: '#D8578A', dark: '#A13761', solfege: 'Sa' }, // Bb
  11: { color: '#E05780', dark: '#A83256', solfege: 'Si' }, // B
};

interface PianoKeyboardProps {
  minMidi: number;
  maxMidi: number;
  /** Notes currently targeted by the active lesson step */
  targetNotes?: NoteSpec[];
  /** Currently pressed / microphone-detected / MIDI-detected notes */
  pressedMidis: number[];
  /** Wrong keys currently sounding (for gentle visual coaching) */
  wrongMidis?: number[];
  /** Optional real-time hand position zones & standby home-key fingers */
  handGuidance?: DualHandGuidance | null;
  showLabels?: boolean;
  showFingerGuides?: boolean;
  audienceMode?: AudienceMode;
  onKeyDown?: (midi: number) => void;
  onKeyUp?: (midi: number) => void;
}

/**
 * Realistic, touch-responsive Acoustic Piano Keyboard with live Hand-Position Zone Brackets,
 * standby home-key finger guides, and optional Kids Rainbow Do-Re-Mi color-coded badges.
 */
export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  minMidi,
  maxMidi,
  targetNotes = [],
  pressedMidis,
  wrongMidis = [],
  handGuidance = null,
  showLabels = true,
  showFingerGuides = true,
  audienceMode = 'adult',
  onKeyDown,
  onKeyUp,
}) => {
  const isKids = audienceMode === 'kids';
  const layout = useMemo(() => buildKeyboardLayout(minMidi, maxMidi), [minMidi, maxMidi]);

  const targetByMidi = useMemo(() => {
    const map = new Map<number, NoteSpec>();
    targetNotes.forEach((n) => map.set(n.midi, n));
    return map;
  }, [targetNotes]);

  const pressedSet = useMemo(() => new Set(pressedMidis), [pressedMidis]);
  const wrongSet = useMemo(() => new Set(wrongMidis), [wrongMidis]);

  // Compute Left & Right hand bracket spans in percentage along the top rail
  const computeBracket = (lowMidi: number, highMidi: number) => {
    const lowGeom = layout.byMidi.get(lowMidi);
    const highGeom = layout.byMidi.get(highMidi);
    if (!lowGeom && !highGeom) return null;

    const clampedLow = Math.max(minMidi, lowMidi);
    const clampedHigh = Math.min(maxMidi, highMidi);
    const g1 = layout.byMidi.get(clampedLow) || layout.keys[0];
    const g2 = layout.byMidi.get(clampedHigh) || layout.keys[layout.keys.length - 1];
    if (!g1 || !g2) return null;

    const leftPct = Math.max(0, g1.left * 100);
    const rightPct = Math.min(100, (g2.left + g2.width) * 100);
    const widthPct = Math.max(4, rightPct - leftPct);
    return { leftPct, widthPct };
  };

  const leftBracket =
    showFingerGuides && handGuidance?.left
      ? computeBracket(handGuidance.left.anchorLowMidi, handGuidance.left.anchorHighMidi)
      : null;
  const rightBracket =
    showFingerGuides && handGuidance?.right
      ? computeBracket(handGuidance.right.anchorLowMidi, handGuidance.right.anchorHighMidi)
      : null;

  return (
    <div
      className={`piano-bed ${isKids ? 'kids-piano-bed' : ''}`}
      role="group"
      aria-label="Keyboard Piano Interaktif"
    >
      {/* Live Hand-Position Anchor Zone Brackets along top rail */}
      {(leftBracket || rightBracket) && (
        <div className="hand-zone-rail" aria-hidden="true">
          {leftBracket && (
            <div
              className="hand-zone-bracket left"
              style={{ left: `${leftBracket.leftPct}%`, width: `${leftBracket.widthPct}%` }}
            >
              <span>Tangan Kiri (5–1)</span>
            </div>
          )}
          {rightBracket && (
            <div
              className="hand-zone-bracket right"
              style={{ left: `${rightBracket.leftPct}%`, width: `${rightBracket.widthPct}%` }}
            >
              <span>Tangan Kanan (1–5)</span>
            </div>
          )}
        </div>
      )}

      <div className="piano-keys-layer">
        {layout.keys.map((key) => {
          const target = targetByMidi.get(key.midi);
          const isPressed = pressedSet.has(key.midi);
          const isWrong = wrongSet.has(key.midi);
          const isMiddleC = key.midi === 60;
          const pc = ((key.midi % 12) + 12) % 12;
          const kidsTone = KIDS_PITCH_PALETTE[pc];

          const standbyRightFinger = showFingerGuides
            ? handGuidance?.right?.midiToFinger.get(key.midi)
            : undefined;
          const standbyLeftFinger = showFingerGuides
            ? handGuidance?.left?.midiToFinger.get(key.midi)
            : undefined;

          const classes = ['piano-key', key.isBlack ? 'black' : 'white'];

          if (isPressed) {
            if (target) {
              classes.push('pressed-match');
            } else if (isWrong && targetNotes.length > 0) {
              classes.push('pressed-wrong');
            } else {
              classes.push('pressed-free');
            }
          } else if (target) {
            classes.push(target.hand === 'left' ? 'target-left' : 'target-right');
          }

          return (
            <button
              key={key.midi}
              type="button"
              className={classes.join(' ')}
              style={{
                left: `${key.left * 100}%`,
                width: `${key.width * 100}%`,
              }}
              aria-label={`Tuts ${key.label}`}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onKeyDown?.(key.midi);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                onKeyUp?.(key.midi);
              }}
              onPointerCancel={() => onKeyUp?.(key.midi)}
            >
              {target?.finger ? (
                <span className={`key-finger-badge ${target.hand}`}>{target.finger}</span>
              ) : standbyRightFinger ? (
                <span
                  className="key-standby-finger right"
                  title={`Standby Jari ${standbyRightFinger} Kanan`}
                >
                  {standbyRightFinger}
                </span>
              ) : standbyLeftFinger ? (
                <span
                  className="key-standby-finger left"
                  title={`Standby Jari ${standbyLeftFinger} Kiri`}
                >
                  {standbyLeftFinger}
                </span>
              ) : null}

              {isMiddleC &&
                !key.isBlack &&
                !isKids &&
                !target?.finger &&
                !standbyRightFinger &&
                !standbyLeftFinger && <span className="middle-c-dot" title="Middle C (C4)" />}

              {isKids && !key.isBlack ? (
                <span
                  className="kids-solfege-pill"
                  style={{ backgroundColor: kidsTone.color }}
                >
                  <span>{kidsTone.solfege}</span>
                  <small>{key.label}</small>
                </span>
              ) : (
                (showLabels || isMiddleC || Boolean(target)) && (
                  <span className="key-note-label">
                    {key.isBlack ? key.label.replace(/\d+$/, '') : key.label}
                  </span>
                )
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
