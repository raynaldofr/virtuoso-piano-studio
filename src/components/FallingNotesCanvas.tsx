import React, { useEffect, useMemo, useRef } from 'react';
import { Lesson } from '../types/music';
import { buildKeyboardLayout, midiToNoteName } from '../audio/noteUtils';
import { StepStatus } from './ScrollingGrandStaff';

interface FallingNotesCanvasProps {
  lesson: Lesson;
  currentBeat: number;
  stepStatuses: StepStatus[];
  activeStepIndex: number;
  minMidi: number;
  maxMidi: number;
  detectedMidis: number[];
  showNoteNames: boolean;
  handFilter: 'both' | 'right' | 'left';
}

/**
 * Pixel-aligned 60fps Synthesia-style Falling Notes Waterfall.
 * Every falling note bar aligns directly above its exact white or black key on PianoKeyboard.
 */
export const FallingNotesCanvas: React.FC<FallingNotesCanvasProps> = ({
  lesson,
  currentBeat,
  stepStatuses,
  activeStepIndex,
  minMidi,
  maxMidi,
  detectedMidis,
  showNoteNames,
  handFilter,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layout = useMemo(() => buildKeyboardLayout(minMidi, maxMidi), [minMidi, maxMidi]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(90, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Velvet concert-ebony stage backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#14110f');
    bgGrad.addColorStop(1, '#1e1a16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle key lane guides aligned to C notes & black key tracks
    layout.keys.forEach((k) => {
      const x = k.left * width;
      const w = k.width * width;
      if (k.isBlack) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(x, 0, w, height);
      } else if (k.midi % 12 === 0) {
        ctx.strokeStyle = 'rgba(250, 247, 240, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
    });

    // Live sounding key light columns rising gently from keyboard
    detectedMidis.forEach((midi) => {
      const geom = layout.byMidi.get(midi);
      if (!geom) return;
      const x = geom.left * width;
      const w = geom.width * width;
      const colGrad = ctx.createLinearGradient(0, height, 0, height * 0.35);
      colGrad.addColorStop(0, 'rgba(217, 155, 56, 0.34)');
      colGrad.addColorStop(1, 'rgba(217, 155, 56, 0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(x, height * 0.35, w, height * 0.65);
    });

    const visibleBeats = 5.5;
    const pxPerBeat = height / visibleBeats;
    const strikeY = height - 4;

    // Horizontal beat & measure lines scrolling down
    const beatsPerBar = lesson.timeSignature[0];
    const firstBeatLine = Math.max(0, Math.floor(currentBeat));
    const lastBeatLine = Math.ceil(currentBeat + visibleBeats + 1);
    for (let b = firstBeatLine; b <= lastBeatLine; b++) {
      const y = strikeY - (b - currentBeat) * pxPerBeat;
      if (y < 0 || y > height) continue;
      const isBarStart = b % beatsPerBar === 0;
      ctx.strokeStyle = isBarStart
        ? 'rgba(250, 247, 240, 0.14)'
        : 'rgba(250, 247, 240, 0.05)';
      ctx.lineWidth = isBarStart ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Draw falling note bars
    const drawRoundedRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };

    lesson.steps.forEach((step, idx) => {
      const beatOffset = step.beat - currentBeat;
      if (beatOffset > visibleBeats + 1 || beatOffset + step.durationBeats < -1.5) return;

      const status = stepStatuses[idx] ?? 'pending';
      const isActive = idx === activeStepIndex;

      step.notes.forEach((note) => {
        const geom = layout.byMidi.get(note.midi);
        if (!geom) return;

        const isMutedHand = handFilter !== 'both' && note.hand !== handFilter;
        const dur = note.durationBeats ?? step.durationBeats;
        const barH = Math.max(18, dur * pxPerBeat - 4);
        const bottomY = strikeY - beatOffset * pxPerBeat;
        const topY = bottomY - barH;
        const pad = geom.isBlack ? 1.5 : 2.5;
        const x = geom.left * width + pad;
        const w = Math.max(8, geom.width * width - pad * 2);

        let fillTop = note.hand === 'right' ? '#2ca87e' : '#4686c2';
        let fillBot = note.hand === 'right' ? '#1a6c50' : '#25537f';

        if (status === 'hit') {
          fillTop = '#3fd19f';
          fillBot = '#1d7a5a';
        } else if (status === 'miss') {
          fillTop = '#d95759';
          fillBot = '#96282a';
        } else if (isActive) {
          fillTop = '#e8b352';
          fillBot = '#b87b22';
        }

        ctx.save();
        if (isMutedHand) {
          ctx.globalAlpha = 0.22;
        }

        const noteGrad = ctx.createLinearGradient(x, topY, x, bottomY);
        noteGrad.addColorStop(0, fillTop);
        noteGrad.addColorStop(1, fillBot);

        drawRoundedRect(x, topY, w, barH, 6);
        ctx.fillStyle = noteGrad;
        ctx.fill();

        // Crisp subtle bevel on active or target notes
        ctx.strokeStyle = isActive
          ? 'rgba(255, 245, 220, 0.85)'
          : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = isActive ? 1.8 : 1;
        ctx.stroke();

        // Show BOTH crisp finger circle badge (1-5) AND note name inside falling bar
        if (barH >= 20 && w >= 16 && !isMutedHand) {
          ctx.textAlign = 'center';
          if (note.finger && barH >= 34 && w >= 22) {
            // Finger pill circle at bottom edge + note name above it
            const cy = bottomY - 11;
            ctx.fillStyle = 'rgba(20, 17, 15, 0.55)';
            ctx.beginPath();
            ctx.arc(x + w / 2, cy, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fffdf9';
            ctx.font = '700 9.5px "JetBrains Mono", monospace';
            ctx.fillText(String(note.finger), x + w / 2, cy + 3.2);

            if (showNoteNames) {
              ctx.font = '700 9px "JetBrains Mono", monospace';
              ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
              ctx.fillText(midiToNoteName(note.midi), x + w / 2, cy - 12);
            }
          } else {
            ctx.fillStyle = '#fffdf9';
            ctx.font = '700 10px "JetBrains Mono", monospace';
            const text =
              note.finger && !showNoteNames
                ? String(note.finger)
                : showNoteNames && note.finger && w >= 30
                  ? `${midiToNoteName(note.midi)}·${note.finger}`
                  : showNoteNames
                    ? midiToNoteName(note.midi)
                    : note.finger
                      ? String(note.finger)
                      : '';
            if (text) {
              ctx.fillText(text, x + w / 2, bottomY - 7);
            }
          }
        }

        ctx.restore();
      });
    });

    // Strike rail accent just above keyboard felt
    ctx.fillStyle = 'rgba(217, 155, 56, 0.35)';
    ctx.fillRect(0, height - 2, width, 2);

    ctx.restore();
  }, [
    layout,
    lesson,
    currentBeat,
    stepStatuses,
    activeStepIndex,
    detectedMidis,
    showNoteNames,
    handFilter,
  ]);

  return <canvas ref={canvasRef} className="stage-canvas" aria-label="Falling notes piano roll" />;
};
