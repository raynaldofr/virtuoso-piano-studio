import React, { useMemo } from 'react';
import { NoteSpec } from '../types/music';
import { buildKeyboardLayout } from '../audio/noteUtils';
import { DualHandGuidance } from './HandPositionGuide';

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
  onKeyDown?: (midi: number) => void;
  onKeyUp?: (midi: number) => void;
}

/**
 * Realistic, touch-responsive Acoustic Piano Keyboard with live Hand-Position Zone Brackets
 * and standby home-key finger guides aligned 1:1 with FallingNotesCanvas.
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
  onKeyDown,
  onKeyUp,
}) => {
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
    <div className="piano-bed" role="group" aria-label="Keyboard Piano Interaktif">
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
                <span className="key-standby-finger right" title={`Standby Jari ${standbyRightFinger} Kanan`}>
                  {standbyRightFinger}
                </span>
              ) : standbyLeftFinger ? (
                <span className="key-standby-finger left" title={`Standby Jari ${standbyLeftFinger} Kiri`}>
                  {standbyLeftFinger}
                </span>
              ) : null}

              {isMiddleC && !key.isBlack && !target?.finger && !standbyRightFinger && !standbyLeftFinger && (
                <span className="middle-c-dot" title="Middle C (C4)" />
              )}
              {(showLabels || isMiddleC || Boolean(target)) && (
                <span className="key-note-label">
                  {key.isBlack ? key.label.replace(/\d+$/, '') : key.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
