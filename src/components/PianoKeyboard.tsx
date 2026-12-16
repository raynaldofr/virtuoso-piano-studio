import React, { useMemo } from 'react';
import { NoteSpec } from '../types/music';
import { buildKeyboardLayout } from '../audio/noteUtils';

interface PianoKeyboardProps {
  minMidi: number;
  maxMidi: number;
  /** Notes currently targeted by the active lesson step */
  targetNotes?: NoteSpec[];
  /** Currently pressed / microphone-detected MIDI notes */
  pressedMidis: number[];
  /** Wrong keys currently sounding (for gentle visual coaching) */
  wrongMidis?: number[];
  showLabels?: boolean;
  onKeyDown?: (midi: number) => void;
  onKeyUp?: (midi: number) => void;
}

/**
 * Realistic, touch-responsive Acoustic Piano Keyboard.
 * Uses the exact same normalized key geometry as FallingNotesCanvas for 1:1 visual alignment.
 */
export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  minMidi,
  maxMidi,
  targetNotes = [],
  pressedMidis,
  wrongMidis = [],
  showLabels = true,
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

  return (
    <div className="piano-bed" role="group" aria-label="Keyboard Piano Interaktif">
      <div className="piano-keys-layer">
        {layout.keys.map((key) => {
          const target = targetByMidi.get(key.midi);
          const isPressed = pressedSet.has(key.midi);
          const isWrong = wrongSet.has(key.midi);
          const isMiddleC = key.midi === 60;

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
              {target?.finger && (
                <span className={`key-finger-badge ${target.hand}`}>{target.finger}</span>
              )}
              {isMiddleC && !key.isBlack && !target?.finger && (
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
