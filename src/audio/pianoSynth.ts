import { midiToFrequency } from './noteUtils';

interface ActiveVoice {
  stop: (releaseTime?: number) => void;
}

/**
 * Multi-harmonic Web Audio acoustic grand piano synthesizer + crisp woodblock metronome.
 * Designed for low latency on mobile, tablet, and desktop browsers with dynamics compression
 * so multi-note chords remain warm and distortion-free.
 */
class AcousticPianoSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private activeVoices = new Map<number, ActiveVoice>();
  private sustainPedalDown = false;
  private sustainedReleases = new Set<number>();
  private volume = 0.72;
  private muted = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public playNote(
    midi: number,
    options?: {
      velocity?: number;
      durationSec?: number;
      isBacking?: boolean;
    }
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!this.compressor) return;

    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const velocity = Math.max(0.1, Math.min(1, options?.velocity ?? 0.78));
    const isBacking = options?.isBacking ?? false;
    const gainScale = (isBacking ? 0.22 : 0.42) * velocity;

    // Release previous voice on the same key quickly for clean re-articulation
    const existing = this.activeVoices.get(midi);
    if (existing && !isBacking) {
      existing.stop(0.05);
      this.activeVoices.delete(midi);
    }

    const voiceGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const brightCutoff = Math.min(12000, freq * (isBacking ? 3.2 : 5.5 + velocity * 3.5));
    filter.frequency.setValueAtTime(brightCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(freq * 1.6, 320),
      now + (options?.durationSec ? Math.min(options.durationSec, 1.8) : 1.4)
    );
    filter.Q.setValueAtTime(0.7, now);

    // Acoustic piano partials: fundamental unison pair + warm 2nd + crisp 3rd harmonic
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq, now);
    osc2.detune.setValueAtTime(2.2, now);

    const oscHarm2 = ctx.createOscillator();
    oscHarm2.type = 'sine';
    oscHarm2.frequency.setValueAtTime(freq * 2, now);

    const oscHarm3 = ctx.createOscillator();
    oscHarm3.type = 'sine';
    oscHarm3.frequency.setValueAtTime(freq * 3, now);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const gH2 = ctx.createGain();
    const gH3 = ctx.createGain();

    g1.gain.setValueAtTime(0.55, now);
    g2.gain.setValueAtTime(0.32, now);
    gH2.gain.setValueAtTime(0.19, now);
    gH3.gain.setValueAtTime(0.08, now);

    // Higher harmonics decay faster than fundamental, just like struck piano strings
    gH2.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    gH3.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc1.connect(g1);
    osc2.connect(g2);
    oscHarm2.connect(gH2);
    oscHarm3.connect(gH3);

    g1.connect(filter);
    g2.connect(filter);
    gH2.connect(filter);
    gH3.connect(filter);

    filter.connect(voiceGain);
    voiceGain.connect(this.compressor);

    // Natural piano amplitude envelope (fast hammer attack -> exponential decay)
    const naturalDecay = Math.max(1.2, 3.6 - (midi - 36) * 0.038);
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(gainScale, now + 0.007);
    voiceGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, gainScale * 0.25),
      now + Math.min(naturalDecay * 0.55, 1.5)
    );
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + naturalDecay);

    const oscs = [osc1, osc2, oscHarm2, oscHarm3];
    oscs.forEach((o) => o.start(now));

    let stopped = false;
    const stopVoice = (releaseSec = 0.16) => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        voiceGain.gain.cancelScheduledValues(t);
        voiceGain.gain.setValueAtTime(Math.max(voiceGain.gain.value, 0.0001), t);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec);
        oscs.forEach((o) => o.stop(t + releaseSec + 0.02));
      } catch {
        // Ignore already stopped oscillators
      }
    };

    if (!isBacking) {
      this.activeVoices.set(midi, { stop: stopVoice });
    }

    const autoStopSec = options?.durationSec
      ? Math.min(options.durationSec + 0.12, naturalDecay)
      : naturalDecay;
    setTimeout(() => {
      stopVoice(0.14);
      if (this.activeVoices.get(midi)?.stop === stopVoice) {
        this.activeVoices.delete(midi);
      }
    }, Math.max(60, autoStopSec * 1000));
  }

  public setSustainPedal(down: boolean): void {
    this.sustainPedalDown = down;
    if (!down) {
      for (const midi of this.sustainedReleases) {
        const voice = this.activeVoices.get(midi);
        if (voice) {
          voice.stop(0.22);
          this.activeVoices.delete(midi);
        }
      }
      this.sustainedReleases.clear();
    }
  }

  public releaseNote(midi: number): void {
    if (this.sustainPedalDown) {
      this.sustainedReleases.add(midi);
      return;
    }
    const voice = this.activeVoices.get(midi);
    if (voice) {
      voice.stop(0.18);
      this.activeVoices.delete(midi);
    }
  }

  public stopAll(): void {
    this.sustainPedalDown = false;
    this.sustainedReleases.clear();
    for (const voice of this.activeVoices.values()) {
      voice.stop(0.08);
    }
    this.activeVoices.clear();
  }

  /** Crisp acoustic woodblock metronome click */
  public playMetronomeClick(accent: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!this.compressor) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1180 : 820, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 680 : 480, now + 0.03);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.32 : 0.18, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Warm musical triad chime when completing a lesson or song */
  public playSuccessChime(): void {
    if (this.muted) return;
    const notes = [60, 64, 67, 72];
    notes.forEach((midi, idx) => {
      setTimeout(() => {
        this.playNote(midi, { velocity: 0.55, durationSec: 0.9, isBacking: true });
      }, idx * 85);
    });
  }
}

export const pianoSynth = new AcousticPianoSynth();
