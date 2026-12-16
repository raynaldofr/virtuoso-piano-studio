import { CalibrationResult, DetectedNote, PitchFrame } from '../types/music';
import {
  frequencyToNoteInfo,
  identifyChordName,
  midiToFrequency,
  midiToNoteName,
} from './noteUtils';

const MIN_MIDI = 36; // C2 (65.4 Hz)
const MAX_MIDI = 96; // C7 (2093 Hz)

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
}

/**
 * Studio-grade Real-Time Live Piano Acoustic Pitch & Polyphonic Chord Detector.
 *
 * Tuned specifically for mobile phones, iPads (Safari WebKit), and real acoustic/digital pianos
 * (including Roland, Yamaha, Kawai, Casio):
 * - Software Pre-Amp GainNode (+16 dB to +21 dB) + soft limiter so distant or soft piano notes
 *   come through strong without clipping loud chords.
 * - iOS/iPadOS WebKit silent destination sink so Safari never stalls the AnalyserNode pipeline.
 * - RMS-normalized YIN Pitch Estimator with parabolic interpolation (< ±3 cents) + 8192-point FFT
 *   Polyphonic Harmonic Template & Onset Analyzer.
 */
export class LivePianoPitchEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highpassNode: BiquadFilterNode | null = null;
  private preampNode: GainNode | null = null;
  private limiterNode: DynamicsCompressorNode | null = null;
  private timeAnalyser: AnalyserNode | null = null;
  private freqAnalyser: AnalyserNode | null = null;
  private silentSinkNode: GainNode | null = null;

  private timeBuffer = new Float32Array(4096);
  private normBuffer = new Float32Array(4096);
  private freqDbBuffer = new Float32Array(4096);
  private yinBuffer = new Float32Array(2048);

  /** Per-MIDI baseline spectral magnitude learned during 1.8-second room calibration */
  private noiseBaselineByMidi = new Float32Array(128);
  /** Previous frame harmonic salience per MIDI for onset spike detection */
  private prevEnergyByMidi = new Float32Array(128);
  /** Short temporal stability counter per MIDI */
  private holdFramesByMidi = new Uint8Array(128);

  /** Post-preamp ambient RMS floor (default very sensitive for quiet iPad/phone mics) */
  private ambientRms = 0.0045;
  private noiseFloorDb = -66;
  private sensitivity = 1.0; // Stored in [0.3 .. 2.0] (compatible with Firestore rules)
  private selectedDeviceId: string | null = null;

  private rafId: number | null = null;
  private lastProcessTime = 0;
  private listeners = new Set<(frame: PitchFrame) => void>();
  private running = false;

  public isRunning(): boolean {
    return this.running;
  }

  public getAudioState(): AudioContextState | 'inactive' {
    return this.ctx ? this.ctx.state : 'inactive';
  }

  public getSelectedDeviceId(): string | null {
    return this.selectedDeviceId;
  }

  private computePreampGain(sens: number): number {
    // sensitivity 0.4 -> 3.0x (+9.5 dB), 1.0 -> 6.3x (+16 dB), 2.0 -> 11.8x (+21.4 dB)
    return 0.8 + sens * 5.5;
  }

  public setSensitivity(val: number): void {
    this.sensitivity = Math.max(0.3, Math.min(2.0, val));
    if (this.preampNode && this.ctx) {
      this.preampNode.gain.setTargetAtTime(
        this.computePreampGain(this.sensitivity),
        this.ctx.currentTime,
        0.03
      );
    }
  }

  public getSensitivity(): number {
    return this.sensitivity;
  }

  public subscribe(cb: (frame: PitchFrame) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /**
   * Must be called inside user click/tap handlers on iOS/iPadOS Safari to wake suspended AudioContext.
   */
  public async resumeIfSuspended(): Promise<boolean> {
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    return this.ctx.state === 'running';
  }

  public async listAudioInputs(): Promise<AudioInputDeviceInfo[]> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Mikrofon ${idx + 1}`,
        }));
    } catch {
      return [];
    }
  }

  public async start(deviceId?: string | null): Promise<void> {
    const requestedDevice = deviceId === undefined ? this.selectedDeviceId : deviceId;

    // If already running with same device, simply ensure context is resumed
    if (this.running && requestedDevice === this.selectedDeviceId) {
      await this.resumeIfSuspended();
      return;
    }

    if (this.running) {
      this.stop();
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Browser ini tidak mendukung akses mikrofon (pastikan aplikasi dibuka melalui HTTPS).'
      );
    }

    // Create & unlock AudioContext BEFORE awaiting getUserMedia so iPadOS Safari keeps user gesture!
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const baseAudioConstraints: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
      ...(requestedDevice ? { deviceId: { exact: requestedDevice } } : {}),
    };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: baseAudioConstraints,
        video: false,
      });
    } catch {
      // Fallback for strict iOS/mobile drivers that reject advanced audio constraints
      stream = await navigator.mediaDevices.getUserMedia({
        audio: requestedDevice ? { deviceId: { exact: requestedDevice } } : true,
        video: false,
      });
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Will resume on next tap via resumeIfSuspended()
      }
    }

    const source = ctx.createMediaStreamSource(stream);

    // Gentle highpass at 48 Hz removes AC/room rumble while keeping piano bass intact
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(48, ctx.currentTime);
    highpass.Q.setValueAtTime(0.7, ctx.currentTime);

    // Studio Pre-Amp boost (critical for iPad/iPhone unboosted mic capture!)
    const preamp = ctx.createGain();
    preamp.gain.setValueAtTime(this.computePreampGain(this.sensitivity), ctx.currentTime);

    // Soft limiter keeps forte chords clean while preserving quiet note gain
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-8, ctx.currentTime);
    limiter.knee.setValueAtTime(14, ctx.currentTime);
    limiter.ratio.setValueAtTime(5, ctx.currentTime);
    limiter.attack.setValueAtTime(0.003, ctx.currentTime);
    limiter.release.setValueAtTime(0.12, ctx.currentTime);

    const timeAnalyser = ctx.createAnalyser();
    timeAnalyser.fftSize = 4096;
    timeAnalyser.smoothingTimeConstant = 0;

    const freqAnalyser = ctx.createAnalyser();
    freqAnalyser.fftSize = 8192;
    freqAnalyser.smoothingTimeConstant = 0.18;

    // Silent 0-gain sink to ctx.destination: REQUIRED on iOS/iPadOS Safari WebKit
    // so the browser audio graph actively pulls live mic frames into AnalyserNode!
    const silentSink = ctx.createGain();
    silentSink.gain.setValueAtTime(0, ctx.currentTime);

    source.connect(highpass);
    highpass.connect(preamp);
    preamp.connect(limiter);
    limiter.connect(timeAnalyser);
    limiter.connect(freqAnalyser);
    timeAnalyser.connect(silentSink);
    freqAnalyser.connect(silentSink);
    silentSink.connect(ctx.destination);

    this.selectedDeviceId = requestedDevice ?? null;
    this.stream = stream;
    this.ctx = ctx;
    this.sourceNode = source;
    this.highpassNode = highpass;
    this.preampNode = preamp;
    this.limiterNode = limiter;
    this.timeAnalyser = timeAnalyser;
    this.freqAnalyser = freqAnalyser;
    this.silentSinkNode = silentSink;

    this.timeBuffer = new Float32Array(timeAnalyser.fftSize);
    this.normBuffer = new Float32Array(timeAnalyser.fftSize);
    this.freqDbBuffer = new Float32Array(freqAnalyser.frequencyBinCount);
    this.yinBuffer = new Float32Array(Math.floor(timeAnalyser.fftSize / 2));
    this.prevEnergyByMidi.fill(0);
    this.holdFramesByMidi.fill(0);

    this.running = true;
    this.lastProcessTime = 0;
    this.loop(performance.now());
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    try {
      this.sourceNode?.disconnect();
      this.highpassNode?.disconnect();
      this.preampNode?.disconnect();
      this.limiterNode?.disconnect();
      this.timeAnalyser?.disconnect();
      this.freqAnalyser?.disconnect();
      this.silentSinkNode?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.sourceNode = null;
    this.highpassNode = null;
    this.preampNode = null;
    this.limiterNode = null;
    this.timeAnalyser = null;
    this.freqAnalyser = null;
    this.silentSinkNode = null;
  }

  /**
   * Measures 1.8 seconds of room silence to establish adaptive RMS and spectral noise floor.
   */
  public async calibrateRoomNoise(
    onProgress?: (percent: number) => void
  ): Promise<CalibrationResult> {
    if (!this.running) {
      await this.start();
    } else {
      await this.resumeIfSuspended();
    }
    if (!this.timeAnalyser || !this.freqAnalyser || !this.ctx) {
      throw new Error('Mikrofon belum aktif.');
    }

    const durationMs = 1800;
    const start = performance.now();
    const rmsSamples: number[] = [];
    const midiAcc = new Float32Array(128);
    let sampleCount = 0;

    return new Promise((resolve) => {
      const sample = () => {
        if (!this.running || !this.timeAnalyser || !this.freqAnalyser || !this.ctx) {
          resolve({
            ambientRms: this.ambientRms,
            noiseFloorDb: this.noiseFloorDb,
            quality: 'moderate',
            message: 'Kalibrasi dihentikan.',
          });
          return;
        }

        const elapsed = performance.now() - start;
        onProgress?.(Math.min(100, Math.round((elapsed / durationMs) * 100)));

        this.timeAnalyser.getFloatTimeDomainData(this.timeBuffer);
        this.freqAnalyser.getFloatFrequencyData(this.freqDbBuffer);

        const rms = this.computeRms(this.timeBuffer);
        rmsSamples.push(rms);

        const sampleRate = this.ctx.sampleRate;
        const binHz = sampleRate / this.freqAnalyser.fftSize;
        for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
          const mag = this.getSpectralPeakLinear(midiToFrequency(m), binHz);
          midiAcc[m] += mag;
        }
        sampleCount += 1;

        if (elapsed < durationMs) {
          setTimeout(sample, 45);
        } else {
          rmsSamples.sort((a, b) => a - b);
          // 70th percentile avoids single stray spikes
          const p70 = rmsSamples[Math.floor(rmsSamples.length * 0.7)] ?? 0.0045;
          this.ambientRms = Math.max(0.002, Math.min(0.055, p70));
          this.noiseFloorDb = Math.round(20 * Math.log10(Math.max(this.ambientRms, 1e-5)));

          if (sampleCount > 0) {
            for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
              this.noiseBaselineByMidi[m] = (midiAcc[m] / sampleCount) * 1.25;
            }
          }

          let quality: CalibrationResult['quality'] = 'ideal';
          let message = 'Ruangan tenang — deteksi nada piano aktif dengan kepekaan tinggi.';
          if (this.ambientRms < 0.0004) {
            quality = 'moderate';
            message =
              'Sinyal mikrofon sangat kecil/nol. Jika kabel USB-C piano tercolok ke iPad, cabut dulu atau pilih Mikrofon Bawaan di atas.';
          } else if (this.ambientRms > 0.032) {
            quality = 'noisy';
            message =
              'Lingkungan cukup bising. Dekatkan HP/iPad ke speaker piano atau turunkan sedikit Penguatan Mic.';
          } else if (this.ambientRms > 0.016) {
            quality = 'moderate';
            message = 'Kebisingan latar sedang — ambang deteksi sudah disesuaikan otomatis.';
          }

          resolve({
            ambientRms: this.ambientRms,
            noiseFloorDb: this.noiseFloorDb,
            quality,
            message,
          });
        }
      };

      sample();
    });
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    // Throttle to ~40 Hz (~24ms) to preserve smooth 60fps canvas rendering & mobile battery
    if (now - this.lastProcessTime < 24) return;
    this.lastProcessTime = now;

    const frame = this.analyzeCurrentAudio(now);
    if (frame) {
      for (const listener of this.listeners) {
        listener(frame);
      }
    }
  };

  private computeRms(buf: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      sum += v * v;
    }
    return Math.sqrt(sum / buf.length);
  }

  private dbToLinear(db: number): number {
    if (!Number.isFinite(db) || db <= -115) return 0;
    return Math.pow(10, db / 20);
  }

  /**
   * Reads maximum linear spectral magnitude around target frequency (±1.8% window for piano inharmonicity).
   */
  private getSpectralPeakLinear(freq: number, binHz: number): number {
    const centerBin = freq / binHz;
    const spread = Math.max(1, Math.round(centerBin * 0.018));
    const minBin = Math.max(1, Math.floor(centerBin) - spread);
    const maxBin = Math.min(this.freqDbBuffer.length - 1, Math.ceil(centerBin) + spread);

    let peakDb = -120;
    for (let b = minBin; b <= maxBin; b++) {
      if (this.freqDbBuffer[b] > peakDb) {
        peakDb = this.freqDbBuffer[b];
      }
    }
    return this.dbToLinear(peakDb);
  }

  /**
   * RMS-Normalized YIN fundamental frequency estimator with parabolic interpolation.
   * Normalizing the buffer guarantees full precision even on soft piano notes.
   */
  private detectYinPitch(
    buf: Float32Array,
    sampleRate: number
  ): { freq: number; clarity: number } | null {
    const minFreq = 58; // ~Bb1
    const maxFreq = 2150; // ~C7
    const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    const tauMax = Math.min(Math.floor(buf.length / 2) - 1, Math.ceil(sampleRate / minFreq));
    const windowSize = Math.min(1536, buf.length - tauMax - 1);
    if (windowSize < 256 || tauMax <= tauMin) return null;

    // Normalize input slice to peak 1.0 for clean numerical precision on quiet microphones
    let peak = 0;
    const needed = windowSize + tauMax + 1;
    for (let i = 0; i < needed; i++) {
      const a = Math.abs(buf[i]);
      if (a > peak) peak = a;
    }
    if (peak < 1e-6) return null;

    const invPeak = 1 / peak;
    const norm = this.normBuffer;
    for (let i = 0; i < needed; i++) {
      norm[i] = buf[i] * invPeak;
    }

    const yin = this.yinBuffer;
    yin[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau <= tauMax; tau++) {
      let diff = 0;
      for (let i = 0; i < windowSize; i++) {
        const delta = norm[i] - norm[i + tau];
        diff += delta * delta;
      }
      runningSum += diff;
      yin[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
    }

    const threshold = 0.19;
    let tauEstimate = -1;

    for (let tau = tauMin; tau < tauMax; tau++) {
      if (yin[tau] < threshold) {
        while (tau + 1 < tauMax && yin[tau + 1] < yin[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    // Fallback to global minimum if clear enough
    if (tauEstimate === -1) {
      let minVal = 0.32;
      for (let tau = tauMin; tau < tauMax; tau++) {
        if (yin[tau] < minVal) {
          minVal = yin[tau];
          tauEstimate = tau;
        }
      }
    }

    if (tauEstimate === -1) return null;

    // Parabolic interpolation around tauEstimate
    let betterTau = tauEstimate;
    if (tauEstimate > 1 && tauEstimate < tauMax - 1) {
      const s0 = yin[tauEstimate - 1];
      const s1 = yin[tauEstimate];
      const s2 = yin[tauEstimate + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-8) {
        betterTau = tauEstimate + (s2 - s0) / denom;
      }
    }

    const freq = sampleRate / betterTau;
    const clarity = Math.max(0, Math.min(1, 1 - yin[tauEstimate]));
    return { freq, clarity };
  }

  private analyzeCurrentAudio(timestamp: number): PitchFrame | null {
    if (!this.timeAnalyser || !this.freqAnalyser || !this.ctx) return null;

    this.timeAnalyser.getFloatTimeDomainData(this.timeBuffer);
    this.freqAnalyser.getFloatFrequencyData(this.freqDbBuffer);

    const rms = this.computeRms(this.timeBuffer);

    // Highly sensitive adaptive noise gate on the pre-amp boosted signal
    const gate = Math.max(0.003, (this.ambientRms * 1.8) / Math.max(0.55, this.sensitivity));
    // Perceptual VU curve so soft piano notes show clear visual feedback on the meter
    const normalizedLevel = Math.min(1, Math.pow(Math.max(0, rms) / 0.14, 0.58));
    const isSounding = rms > gate;

    if (!isSounding) {
      this.holdFramesByMidi.fill(0);
      for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
        this.prevEnergyByMidi[m] *= 0.62;
      }
      return {
        primary: null,
        activeNotes: [],
        activeMidis: [],
        rmsLevel: normalizedLevel,
        isSounding: false,
        chordName: null,
        timestamp,
      };
    }

    const sampleRate = this.ctx.sampleRate;
    const binHz = sampleRate / this.freqAnalyser.fftSize;

    // 1. Run Normalized YIN primary monophonic detector
    let primary: DetectedNote | null = null;
    const yin = this.detectYinPitch(this.timeBuffer, sampleRate);
    if (yin && yin.freq >= 58 && yin.freq <= 2150) {
      let correctedFreq = yin.freq;

      // Octave sanity check against FFT fundamental vs half-frequency
      const fEnergy = this.getSpectralPeakLinear(correctedFreq, binHz);
      const halfFreq = correctedFreq / 2;
      if (halfFreq >= 62) {
        const halfEnergy = this.getSpectralPeakLinear(halfFreq, binHz);
        if (halfEnergy > fEnergy * 0.7 && halfEnergy > 0.0012) {
          correctedFreq = halfFreq;
        }
      }

      const info = frequencyToNoteInfo(correctedFreq);
      if (info.midi >= MIN_MIDI && info.midi <= MAX_MIDI) {
        const prevE = this.prevEnergyByMidi[info.midi];
        const curE = this.getSpectralPeakLinear(midiToFrequency(info.midi), binHz);
        primary = {
          midi: info.midi,
          name: info.name,
          frequency: correctedFreq,
          cents: info.cents,
          confidence: yin.clarity,
          isOnset: curE > prevE * 1.38 + 0.0008,
        };
      }
    }

    // 2. Run Polyphonic Harmonic Template Detector across C2..C7
    const rawSalience = new Float32Array(128);
    let maxSalience = 0;

    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      const f1 = midiToFrequency(m);
      const mag1 = this.getSpectralPeakLinear(f1, binHz);
      const baseline = this.noiseBaselineByMidi[m];
      const net1 = Math.max(0, mag1 - baseline);

      if (net1 <= 0.00022) {
        rawSalience[m] = 0;
        continue;
      }

      const mag2 = f1 * 2 < sampleRate * 0.45 ? this.getSpectralPeakLinear(f1 * 2, binHz) : 0;
      const mag3 = f1 * 3 < sampleRate * 0.45 ? this.getSpectralPeakLinear(f1 * 3, binHz) : 0;

      // Weighted piano harmonic salience (fundamental + 2nd + 3rd harmonic)
      const salience = net1 * 0.56 + mag2 * 0.29 + mag3 * 0.15;
      rawSalience[m] = salience;
      if (salience > maxSalience) maxSalience = salience;
    }

    // Suppress phantom octave (+12) and twelfth (+19) overtones unless independently strong
    const cleaned = new Float32Array(rawSalience);
    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      const s = rawSalience[m];
      if (s < maxSalience * 0.25) continue;

      if (m + 12 <= MAX_MIDI) {
        const oct = cleaned[m + 12];
        if (oct < s * 0.72) {
          cleaned[m + 12] = Math.max(0, oct - s * 0.48);
        }
      }
      if (m + 19 <= MAX_MIDI) {
        const twelfth = cleaned[m + 19];
        if (twelfth < s * 0.45) {
          cleaned[m + 19] = Math.max(0, twelfth - s * 0.34);
        }
      }
    }

    // Ultra-responsive dynamic spectral threshold on boosted audio
    const absSpectralMin = Math.max(0.00045, 0.0018 / this.sensitivity);
    const relSpectralMin = maxSalience * 0.32;
    const activeThreshold = Math.max(absSpectralMin, relSpectralMin);

    const detectedMap = new Map<number, DetectedNote>();

    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      const score = cleaned[m];
      const prev = this.prevEnergyByMidi[m];
      const isOnset = score > prev * 1.42 + 0.0008;

      const isLocalPeak =
        score >= (cleaned[m - 1] ?? 0) * 0.95 && score >= (cleaned[m + 1] ?? 0) * 0.95;

      if (score >= activeThreshold && isLocalPeak) {
        this.holdFramesByMidi[m] = Math.min(20, this.holdFramesByMidi[m] + 1);
      } else {
        this.holdFramesByMidi[m] = 0;
      }

      // Trigger immediately on crisp onset OR 2 steady frames
      if (this.holdFramesByMidi[m] >= 2 || (isOnset && score >= activeThreshold * 1.05)) {
        const conf = maxSalience > 0 ? Math.min(1, score / maxSalience) : 0.7;
        detectedMap.set(m, {
          midi: m,
          name: midiToNoteName(m),
          frequency: midiToFrequency(m),
          cents: primary && primary.midi === m ? primary.cents : 0,
          confidence: conf,
          isOnset,
        });
      }

      this.prevEnergyByMidi[m] = prev * 0.62 + score * 0.38;
    }

    // Merge primary YIN note if clear enough (instant response even on softer single keys)
    if (primary && primary.confidence >= 0.56) {
      const existing = detectedMap.get(primary.midi);
      if (!existing) {
        detectedMap.set(primary.midi, primary);
      } else {
        detectedMap.set(primary.midi, {
          ...existing,
          frequency: primary.frequency,
          cents: primary.cents,
          confidence: Math.max(existing.confidence, primary.confidence),
          isOnset: existing.isOnset || primary.isOnset,
        });
      }
    }

    const activeNotes = [...detectedMap.values()]
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 6)
      .sort((a, b) => a.midi - b.midi);

    if (!primary && activeNotes.length > 0) {
      primary = [...activeNotes].sort((a, b) => b.confidence - a.confidence)[0];
    }

    const activeMidis = activeNotes.map((n) => n.midi);
    const chordName = activeMidis.length >= 2 ? identifyChordName(activeMidis) : null;

    return {
      primary,
      activeNotes,
      activeMidis,
      rmsLevel: normalizedLevel,
      isSounding: true,
      chordName,
      timestamp,
    };
  }
}

export const livePitchEngine = new LivePianoPitchEngine();

/**
 * Evaluates whether the player's currently sounding notes (from live microphone, MIDI, or touch)
 * satisfy the target notes of a lesson step.
 */
export function matchTargetNotes(
  soundingMidis: number[],
  targetMidis: number[],
  isAcousticMic: boolean
): {
  matched: boolean;
  matchedMidis: number[];
  missingMidis: number[];
  wrongMidis: number[];
} {
  const soundingSet = new Set(soundingMidis);
  const soundingPcs = new Set(soundingMidis.map((m) => ((m % 12) + 12) % 12));
  const targetSet = new Set(targetMidis);

  const matchedMidis: number[] = [];
  const missingMidis: number[] = [];

  for (const target of targetMidis) {
    const exactMatch = soundingSet.has(target);
    const allowOctaveFlex =
      isAcousticMic &&
      (targetMidis.length >= 3 || target < 48) &&
      (soundingSet.has(target + 12) || soundingSet.has(target - 12));

    const chordPcFlex =
      isAcousticMic && targetMidis.length >= 3 && soundingPcs.has(((target % 12) + 12) % 12);

    if (exactMatch || allowOctaveFlex || chordPcFlex) {
      matchedMidis.push(target);
    } else {
      missingMidis.push(target);
    }
  }

  const wrongMidis = soundingMidis.filter((m) => {
    if (targetSet.has(m)) return false;
    if (isAcousticMic) {
      for (const t of targetMidis) {
        if (m === t + 12 || m === t - 12 || m === t + 19) return false;
      }
    }
    return true;
  });

  return {
    matched: missingMidis.length === 0 && targetMidis.length > 0,
    matchedMidis,
    missingMidis,
    wrongMidis,
  };
}
