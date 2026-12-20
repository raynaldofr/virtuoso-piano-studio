import React, { useEffect, useRef } from 'react';
import { Lesson } from '../types/music';
import { getBeatsPerBar } from '../data/curriculum';
import { midiToDiatonicStep, midiToNoteName } from '../audio/noteUtils';

export type StepStatus = 'pending' | 'active' | 'hit' | 'miss';

interface ScrollingGrandStaffProps {
  lesson: Lesson;
  currentBeat: number;
  stepStatuses: StepStatus[];
  activeStepIndex: number;
  showNoteNames: boolean;
  detectedMidis: number[];
  loopRange: [number, number] | null;
  handFilter: 'both' | 'right' | 'left';
}

/**
 * High-DPI HTML5 Canvas Scrolling Grand Staff (Treble + Bass Clef).
 * Renders crisp bar lines, noteheads, stems, accidentals, ledger lines, finger numbers,
 * chord labels, A-B loop brackets, and live detected pitch ghost notes right at the playhead.
 */
export const ScrollingGrandStaff: React.FC<ScrollingGrandStaffProps> = ({
  lesson,
  currentBeat,
  stepStatuses,
  activeStepIndex,
  showNoteNames,
  detectedMidis,
  loopRange,
  handFilter,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(100, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Warm ivory parchment paper background
    ctx.fillStyle = '#fbf8f1';
    ctx.fillRect(0, 0, width, height);

    const hasLeft = lesson.steps.some((s) => s.notes.some((n) => n.hand === 'left'));
    const hasRight = lesson.steps.some((s) => s.notes.some((n) => n.hand === 'right'));
    const isGrandStaff = hasLeft && hasRight;

    const lineGap = isGrandStaff
      ? Math.max(6.2, Math.min(10.5, height / 19))
      : Math.max(8, Math.min(13, height / 11));
    const halfStep = lineGap / 2;

    // Reference Y positions:
    // Treble bottom line = E4 (stepFromC4 = 2)
    // Bass top line = A3 (stepFromC4 = -2)
    const trebleBottomY = isGrandStaff ? height * 0.38 + lineGap * 1.4 : height * 0.62;
    const bassTopY = isGrandStaff ? height * 0.62 - lineGap * 1.1 : height * 0.4;

    const playheadX = Math.max(84, Math.min(width * 0.24, 190));
    const pxPerBeat = Math.max(62, Math.min(108, width / 11));

    const getNoteY = (midi: number, hand: 'right' | 'left'): number => {
      const { stepFromC4 } = midiToDiatonicStep(midi);
      if (hand === 'left' || (!hasRight && hasLeft)) {
        // A3 is stepFromC4 = -2 -> at bassTopY
        return bassTopY - (stepFromC4 - -2) * halfStep;
      }
      // E4 is stepFromC4 = 2 -> at trebleBottomY
      return trebleBottomY - (stepFromC4 - 2) * halfStep;
    };

    const drawFiveLines = (topY: number) => {
      ctx.strokeStyle = 'rgba(30, 25, 20, 0.28)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const y = topY + i * lineGap;
        ctx.beginPath();
        ctx.moveTo(18, y);
        ctx.lineTo(width - 12, y);
        ctx.stroke();
      }
    };

    if (hasRight || isGrandStaff) {
      drawFiveLines(trebleBottomY - 4 * lineGap);
    }
    if (hasLeft || isGrandStaff) {
      drawFiveLines(bassTopY);
    }

    // Draw Left Grand Staff Bracket
    if (isGrandStaff) {
      const topY = trebleBottomY - 4 * lineGap;
      const botY = bassTopY + 4 * lineGap;
      ctx.strokeStyle = 'rgba(26, 23, 20, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(18, topY);
      ctx.lineTo(18, botY);
      ctx.stroke();
    }

    // Draw A-B Loop Region Highlight
    if (loopRange) {
      const [startBeat, endBeat] = loopRange;
      const x1 = playheadX + (startBeat - currentBeat) * pxPerBeat;
      const x2 = playheadX + (endBeat - currentBeat) * pxPerBeat;
      if (x2 > 44 && x1 < width) {
        const clampedX1 = Math.max(44, x1);
        const clampedX2 = Math.min(width, x2);
        ctx.fillStyle = 'rgba(184, 123, 34, 0.09)';
        ctx.fillRect(clampedX1, 4, clampedX2 - clampedX1, height - 8);
        ctx.fillStyle = 'rgba(184, 123, 34, 0.65)';
        ctx.fillRect(clampedX1, 4, clampedX2 - clampedX1, 3);
      }
    }

    // Measure Bar Lines & Measure Numbers
    const beatsPerBar = getBeatsPerBar(lesson);
    const totalBeats =
      lesson.steps.length > 0
        ? lesson.steps[lesson.steps.length - 1].beat +
          lesson.steps[lesson.steps.length - 1].durationBeats
        : 16;

    const topStaffLine = hasRight || isGrandStaff ? trebleBottomY - 4 * lineGap : bassTopY;
    const bottomStaffLine = hasLeft || isGrandStaff ? bassTopY + 4 * lineGap : trebleBottomY;

    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';

    for (let b = 0; b <= totalBeats + beatsPerBar; b += beatsPerBar) {
      const x = playheadX + (b - currentBeat) * pxPerBeat;
      if (x < 52 || x > width) continue;
      ctx.strokeStyle = 'rgba(26, 23, 20, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, topStaffLine);
      ctx.lineTo(x, bottomStaffLine);
      ctx.stroke();

      const barNum = Math.floor(b / beatsPerBar) + 1;
      ctx.fillStyle = 'rgba(88, 80, 71, 0.58)';
      ctx.fillText(`B${barNum}`, x + 4, Math.min(height - 6, bottomStaffLine + 16));
    }

    // Playhead vertical antique-brass guide
    ctx.fillStyle = 'rgba(184, 123, 34, 0.1)';
    ctx.fillRect(playheadX - 16, 0, 32, height);
    ctx.strokeStyle = '#b87b22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, height);
    ctx.stroke();

    // Draw Notes for each Lesson Step
    const rx = Math.max(5.2, lineGap * 0.62);
    const ry = Math.max(4, lineGap * 0.46);

    lesson.steps.forEach((step, idx) => {
      const x = playheadX + (step.beat - currentBeat) * pxPerBeat;
      if (x < 42 || x > width + 36) return;

      const status = stepStatuses[idx] ?? 'pending';
      const isActive = idx === activeStepIndex;

      // Chord symbol above top staff
      if (step.chordLabel) {
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isActive ? '#b87b22' : '#585047';
        ctx.fillText(step.chordLabel, x, Math.max(13, topStaffLine - 14));
      }

      step.notes.forEach((note) => {
        const isMutedHand = handFilter !== 'both' && note.hand !== handFilter;
        const y = getNoteY(note.midi, note.hand);
        const { stepFromC4, isSharp } = midiToDiatonicStep(note.midi);

        // Ledger lines
        ctx.strokeStyle = isMutedHand ? 'rgba(26,23,20,0.18)' : 'rgba(26,23,20,0.52)';
        ctx.lineWidth = 1.2;
        if (note.hand === 'right' || (!hasLeft && hasRight)) {
          // Below E4 (step 2): ledger at C4 (0), A3 (-2)...
          for (let s = 0; s >= stepFromC4; s -= 2) {
            const ly = trebleBottomY - (s - 2) * halfStep;
            ctx.beginPath();
            ctx.moveTo(x - rx - 4, ly);
            ctx.lineTo(x + rx + 4, ly);
            ctx.stroke();
          }
          // Above F5 (step 10): ledger at A5 (12)...
          for (let s = 12; s <= stepFromC4; s += 2) {
            const ly = trebleBottomY - (s - 2) * halfStep;
            ctx.beginPath();
            ctx.moveTo(x - rx - 4, ly);
            ctx.lineTo(x + rx + 4, ly);
            ctx.stroke();
          }
        } else {
          // Above A3 (step -2): ledger at C4 (0), E4 (2)...
          for (let s = 0; s <= stepFromC4; s += 2) {
            const ly = bassTopY - (s - -2) * halfStep;
            ctx.beginPath();
            ctx.moveTo(x - rx - 4, ly);
            ctx.lineTo(x + rx + 4, ly);
            ctx.stroke();
          }
          // Below G2 (step -10): ledger at E2 (-12)...
          for (let s = -12; s >= stepFromC4; s -= 2) {
            const ly = bassTopY - (s - -2) * halfStep;
            ctx.beginPath();
            ctx.moveTo(x - rx - 4, ly);
            ctx.lineTo(x + rx + 4, ly);
            ctx.stroke();
          }
        }

        // Determine musical note color
        let color = note.hand === 'right' ? '#1d7a5a' : '#275b8c';
        if (status === 'hit') color = '#1f9d73';
        else if (status === 'miss') color = '#c0393b';
        else if (isActive) color = '#b87b22';

        if (isMutedHand) {
          ctx.globalAlpha = 0.24;
        }

        // Active halo pulse
        if (isActive && !isMutedHand) {
          ctx.fillStyle = 'rgba(184, 123, 34, 0.22)';
          ctx.beginPath();
          ctx.arc(x, y, rx + 5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Sharp accidental
        if (isSharp) {
          ctx.font = `700 ${Math.round(lineGap * 1.35)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillStyle = color;
          ctx.textAlign = 'right';
          ctx.fillText('♯', x - rx - 2, y + halfStep * 0.9);
        }

        // Notehead (hollow for half/whole notes >= 2 beats)
        const dur = note.durationBeats ?? step.durationBeats;
        const isHollow = dur >= 2;
        const isWhole = dur >= 3.5;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.26);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        if (isHollow) {
          ctx.fillStyle = '#fbf8f1';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          ctx.fill();
        }
        ctx.restore();

        // Stem (omit for whole notes)
        if (!isWhole) {
          const midLineStep = note.hand === 'left' ? -6 : 6;
          const stemUp = stepFromC4 < midLineStep;
          const stemX = stemUp ? x + rx - 0.8 : x - rx + 0.8;
          const stemLen = lineGap * 3.1;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(stemX, y);
          ctx.lineTo(stemX, stemUp ? y - stemLen : y + stemLen);
          ctx.stroke();

          // Eighth note flag
          if (dur <= 0.6) {
            const tipY = stemUp ? y - stemLen : y + stemLen;
            ctx.beginPath();
            ctx.moveTo(stemX, tipY);
            if (stemUp) {
              ctx.quadraticCurveTo(stemX + 8, tipY + 6, stemX + 4, tipY + 14);
            } else {
              ctx.quadraticCurveTo(stemX + 8, tipY - 6, stemX + 4, tipY - 14);
            }
            ctx.stroke();
          }
        }

        // Show BOTH note name AND finger number (1-5) so hand positioning is always clear!
        if (!isMutedHand) {
          const isStackedChord = step.notes.filter((n) => n.hand === note.hand).length >= 2;
          if (showNoteNames) {
            ctx.font = '700 8px "JetBrains Mono", monospace';
            ctx.fillStyle = isActive ? '#8f5d12' : '#4a433c';
            if (isStackedChord) {
              ctx.textAlign = 'left';
              ctx.fillText(midiToNoteName(note.midi), x + rx + 4, y + 3);
            } else {
              ctx.textAlign = 'center';
              ctx.fillText(midiToNoteName(note.midi), x, y + ry + 10);
            }
          }
          if (note.finger) {
            ctx.textAlign = 'center';
            const fingerY = isStackedChord
              ? y - ry - 3
              : showNoteNames
                ? y - ry - 5
                : y + ry + 11;
            ctx.font = '700 8.5px "JetBrains Mono", monospace';
            ctx.fillStyle = note.hand === 'left' ? '#275b8c' : '#1d7a5a';
            ctx.fillText(String(note.finger), isStackedChord ? x - rx - 5 : x, isStackedChord ? y + 3 : fingerY);
          }
        }

        ctx.globalAlpha = 1;
      });
    });

    // Live Detected Pitch Ghost Indicator right on Playhead (helps real-piano players see pitch accuracy!)
    detectedMidis.forEach((midi) => {
      const hand: 'right' | 'left' = isGrandStaff && midi < 60 ? 'left' : hasLeft && !hasRight ? 'left' : 'right';
      const y = getNoteY(midi, hand);
      if (y < 6 || y > height - 6) return;
      ctx.strokeStyle = '#d99b38';
      ctx.fillStyle = 'rgba(217, 155, 56, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(playheadX, y, rx + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Left Clef Mask & Crisp Clef Glyphs (kept stationary above scrolling notes)
    ctx.fillStyle = '#fbf8f1';
    ctx.fillRect(0, 0, 56, height);
    ctx.fillStyle = 'rgba(26, 23, 20, 0.08)';
    ctx.fillRect(55, 0, 1, height);

    ctx.fillStyle = '#1a1714';
    ctx.textAlign = 'center';
    if (hasRight || isGrandStaff) {
      ctx.font = `${Math.round(lineGap * 4.5)}px Georgia, serif`;
      ctx.fillText('𝄞', 31, trebleBottomY + lineGap * 0.45);
    }
    if (hasLeft || isGrandStaff) {
      ctx.font = `${Math.round(lineGap * 3.6)}px Georgia, serif`;
      ctx.fillText('𝄢', 31, bassTopY + lineGap * 3.05);
    }

    // Time Signature Indicator
    ctx.font = '700 11px "Fraunces", serif';
    ctx.fillStyle = '#585047';
    ctx.fillText(String(lesson.timeSignature[0]), 48, topStaffLine + lineGap * 1.4);
    ctx.fillText(String(lesson.timeSignature[1]), 48, topStaffLine + lineGap * 3.1);

    ctx.restore();
  }, [
    lesson,
    currentBeat,
    stepStatuses,
    activeStepIndex,
    showNoteNames,
    detectedMidis,
    loopRange,
    handFilter,
  ]);

  return <canvas ref={canvasRef} className="stage-canvas" aria-label="Not balok berjalan" />;
};
