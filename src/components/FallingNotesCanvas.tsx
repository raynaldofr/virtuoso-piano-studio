import React, { useEffect, useMemo, useRef } from 'react';
import { AudienceMode, Lesson } from '../types/music';
import { getBeatsPerBar } from '../data/curriculum';
import { buildKeyboardLayout, midiToNoteName } from '../audio/noteUtils';
import { StepStatus } from './ScrollingGrandStaff';
import { KIDS_PITCH_PALETTE } from './PianoKeyboard';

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
  audienceMode?: AudienceMode;
}

/**
 * Pixel-aligned 60fps Synthesia-style Falling Notes Waterfall.
 * Supports both Adult Conservatory Ebony theme and Kids Rainbow Do-Re-Mi Starry theme.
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
  audienceMode = 'adult',
}) => {
  const isKids = audienceMode === 'kids';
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

    // Stage backdrop: Starry midnight ocean in Kids Mode, velvet concert-ebony in Adult Mode
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    if (isKids) {
      bgGrad.addColorStop(0, '#132238');
      bgGrad.addColorStop(1, '#1d3454');
    } else {
      bgGrad.addColorStop(0, '#14110f');
      bgGrad.addColorStop(1, '#1e1a16');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle key lane guides aligned to C notes & black key tracks
    layout.keys.forEach((k) => {
      const x = k.left * width;
      const w = k.width * width;
      if (k.isBlack) {
        ctx.fillStyle = isKids ? 'rgba(9, 17, 30, 0.25)' : 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(x, 0, w, height);
      } else if (k.midi % 12 === 0) {
        ctx.strokeStyle = isKids
          ? 'rgba(255, 232, 163, 0.14)'
          : 'rgba(250, 247, 240, 0.08)';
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
      colGrad.addColorStop(0, isKids ? 'rgba(255, 198, 58, 0.42)' : 'rgba(217, 155, 56, 0.34)');
      colGrad.addColorStop(1, 'rgba(217, 155, 56, 0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(x, height * 0.35, w, height * 0.65);
    });

    const visibleBeats = 5.5;
    const pxPerBeat = height / visibleBeats;
    const strikeY = height - 4;

    // Horizontal beat & measure lines scrolling down
    const beatsPerBar = getBeatsPerBar(lesson);
    const firstBeatLine = Math.max(0, Math.floor(currentBeat));
    const lastBeatLine = Math.ceil(currentBeat + visibleBeats + 1);
    for (let b = firstBeatLine; b <= lastBeatLine; b++) {
      const y = strikeY - (b - currentBeat) * pxPerBeat;
      if (y < 0 || y > height) continue;
      const isBarStart = b % beatsPerBar === 0;
      ctx.strokeStyle = isBarStart
        ? 'rgba(250, 247, 240, 0.15)'
        : 'rgba(250, 247, 240, 0.05)';
      ctx.lineWidth = isBarStart ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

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

        const pc = ((note.midi % 12) + 12) % 12;
        const kidsTone = KIDS_PITCH_PALETTE[pc];

        let fillTop = isKids
          ? kidsTone.color
          : note.hand === 'right'
            ? '#2ca87e'
            : '#4686c2';
        let fillBot = isKids
          ? kidsTone.dark
          : note.hand === 'right'
            ? '#1a6c50'
            : '#25537f';

        if (status === 'hit') {
          fillTop = isKids ? '#4CE0B3' : '#3fd19f';
          fillBot = '#1d7a5a';
        } else if (status === 'miss') {
          fillTop = '#d95759';
          fillBot = '#96282a';
        } else if (isActive && !isKids) {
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

        drawRoundedRect(x, topY, w, barH, isKids ? 9 : 6);
        ctx.fillStyle = noteGrad;
        ctx.fill();

        ctx.strokeStyle = isActive
          ? '#FFF3C4'
          : isKids
            ? 'rgba(255, 255, 255, 0.34)'
            : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = isActive ? 2.4 : 1;
        ctx.stroke();

        // Show BOTH crisp finger circle badge (1-5) AND note/solfege label inside falling bar
        if (barH >= 20 && w >= 16 && !isMutedHand) {
          ctx.textAlign = 'center';
          const displayNote = isKids ? kidsTone.solfege : midiToNoteName(note.midi);

          if (note.finger && barH >= 34 && w >= 22) {
            const cy = bottomY - 11;
            ctx.fillStyle = 'rgba(15, 17, 22, 0.6)';
            ctx.beginPath();
            ctx.arc(x + w / 2, cy, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fffdf9';
            ctx.font = '700 9.5px "JetBrains Mono", monospace';
            ctx.fillText(String(note.finger), x + w / 2, cy + 3.2);

            if (showNoteNames || isKids) {
              ctx.font = '700 9px "JetBrains Mono", monospace';
              ctx.fillStyle = '#ffffff';
              ctx.fillText(displayNote, x + w / 2, cy - 12);
            }
          } else {
            ctx.fillStyle = '#fffdf9';
            ctx.font = '700 10px "JetBrains Mono", monospace';
            const text =
              note.finger && !showNoteNames && !isKids
                ? String(note.finger)
                : (showNoteNames || isKids) && note.finger && w >= 30
                  ? `${displayNote}·${note.finger}`
                  : showNoteNames || isKids
                    ? displayNote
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
    ctx.fillStyle = isKids ? 'rgba(255, 198, 58, 0.55)' : 'rgba(217, 155, 56, 0.35)';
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
    isKids,
  ]);

  return <canvas ref={canvasRef} className="stage-canvas" aria-label="Falling notes piano roll" />;
};
