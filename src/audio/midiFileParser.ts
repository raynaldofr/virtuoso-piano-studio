/**
 * Minimal Standard MIDI File (SMF format 0 / 1) parser.
 *
 * Converts a .mid file into absolute-time note events (in seconds) while honouring
 * every tempo change in the file, so imported songs play back at their true,
 * original length.
 */

export interface ParsedMidiNote {
  midi: number;
  startSec: number;
  durationSec: number;
  velocity: number;
  track: number;
  channel: number;
}

export interface ParsedMidiFile {
  notes: ParsedMidiNote[];
  /** First tempo in the file (quarter-note BPM), 120 when the file sets none */
  initialBpm: number;
  timeSignature: [number, number];
  trackNames: string[];
  durationSec: number;
}

interface TempoPoint {
  tick: number;
  microsPerQuarter: number;
}

interface RawNote {
  midi: number;
  startTick: number;
  endTick: number;
  velocity: number;
  track: number;
  channel: number;
}

class ByteReader {
  pos = 0;
  constructor(private readonly data: Uint8Array) {}

  get length(): number {
    return this.data.length;
  }

  u8(): number {
    if (this.pos >= this.data.length) throw new Error('File MIDI terpotong (unexpected end)');
    return this.data[this.pos++];
  }

  u16(): number {
    return (this.u8() << 8) | this.u8();
  }

  u32(): number {
    return ((this.u8() << 24) >>> 0) + (this.u8() << 16) + (this.u8() << 8) + this.u8();
  }

  str(len: number): string {
    let s = '';
    for (let i = 0; i < len; i++) s += String.fromCharCode(this.u8());
    return s;
  }

  varLen(): number {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.u8();
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) return value;
    }
    return value;
  }

  bytes(len: number): Uint8Array {
    const out = this.data.subarray(this.pos, this.pos + len);
    this.pos += len;
    return out;
  }
}

export function parseMidiFile(buffer: ArrayBuffer | Uint8Array): ParsedMidiFile {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const r = new ByteReader(data);

  if (r.str(4) !== 'MThd') throw new Error('Bukan file MIDI standar (header MThd tidak ditemukan)');
  const headerLen = r.u32();
  const format = r.u16();
  const trackCount = r.u16();
  const division = r.u16();
  r.pos += headerLen - 6;

  if (format > 1) throw new Error('Format MIDI 2 belum didukung');
  if (division & 0x8000) throw new Error('MIDI berbasis SMPTE belum didukung');
  const ppq = division || 480;

  const tempos: TempoPoint[] = [];
  const rawNotes: RawNote[] = [];
  const trackNames: string[] = [];
  let timeSignature: [number, number] | null = null;

  for (let t = 0; t < trackCount && r.pos < r.length; t++) {
    const chunkId = r.str(4);
    const chunkLen = r.u32();
    const chunkEnd = r.pos + chunkLen;
    if (chunkId !== 'MTrk') {
      r.pos = chunkEnd;
      continue;
    }

    let tick = 0;
    let runningStatus = 0;
    const open = new Map<string, { tick: number; velocity: number }[]>();
    let trackName = '';

    const closeNote = (channel: number, midi: number, endTick: number) => {
      const key = `${channel}:${midi}`;
      const stack = open.get(key);
      if (!stack || stack.length === 0) return;
      const start = stack.shift()!;
      rawNotes.push({
        midi,
        startTick: start.tick,
        endTick: Math.max(endTick, start.tick + 1),
        velocity: start.velocity,
        track: t,
        channel,
      });
    };

    while (r.pos < chunkEnd) {
      tick += r.varLen();
      let status = r.u8();

      if (status === 0xff) {
        const type = r.u8();
        const len = r.varLen();
        const payload = r.bytes(len);
        if (type === 0x51 && len === 3) {
          tempos.push({
            tick,
            microsPerQuarter: (payload[0] << 16) | (payload[1] << 8) | payload[2],
          });
        } else if (type === 0x58 && len >= 2 && !timeSignature) {
          timeSignature = [payload[0], 2 ** payload[1]];
        } else if (type === 0x03 && !trackName) {
          trackName = Array.from(payload, (b) => String.fromCharCode(b)).join('').trim();
        } else if (type === 0x2f) {
          break;
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        r.pos += r.varLen();
        continue;
      }

      let firstData: number;
      if (status < 0x80) {
        // Running status: the byte we read is already the first data byte
        firstData = status;
        status = runningStatus;
      } else {
        runningStatus = status;
        firstData = r.u8();
      }

      const kind = status & 0xf0;
      const channel = status & 0x0f;

      if (kind === 0xc0 || kind === 0xd0) continue; // one data byte
      const secondData = r.u8();

      if (kind === 0x90 && secondData > 0) {
        const key = `${channel}:${firstData}`;
        const stack = open.get(key) ?? [];
        stack.push({ tick, velocity: secondData });
        open.set(key, stack);
      } else if (kind === 0x80 || (kind === 0x90 && secondData === 0)) {
        closeNote(channel, firstData, tick);
      }
    }

    // Close any hanging notes at track end
    open.forEach((stack, key) => {
      const [ch, m] = key.split(':').map(Number);
      while (stack.length) closeNote(ch, m, tick);
    });

    trackNames.push(trackName);
    r.pos = chunkEnd;
  }

  tempos.sort((a, b) => a.tick - b.tick);
  if (tempos.length === 0 || tempos[0].tick > 0) {
    tempos.unshift({ tick: 0, microsPerQuarter: 500000 });
  }

  // Precompute seconds at each tempo change for fast tick → seconds conversion
  const tempoSecs: number[] = [0];
  for (let i = 1; i < tempos.length; i++) {
    const prev = tempos[i - 1];
    tempoSecs.push(
      tempoSecs[i - 1] + ((tempos[i].tick - prev.tick) / ppq) * (prev.microsPerQuarter / 1e6)
    );
  }
  const tickToSec = (tickVal: number): number => {
    let lo = 0;
    let hi = tempos.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tempos[mid].tick <= tickVal) lo = mid;
      else hi = mid - 1;
    }
    const tp = tempos[lo];
    return tempoSecs[lo] + ((tickVal - tp.tick) / ppq) * (tp.microsPerQuarter / 1e6);
  };

  const notes: ParsedMidiNote[] = rawNotes
    .filter((n) => n.channel !== 9) // channel 10 = drums, not playable on piano
    .map((n) => {
      const startSec = tickToSec(n.startTick);
      return {
        midi: n.midi,
        startSec,
        durationSec: Math.max(0.03, tickToSec(n.endTick) - startSec),
        velocity: n.velocity,
        track: n.track,
        channel: n.channel,
      };
    })
    .sort((a, b) => a.startSec - b.startSec || a.midi - b.midi);

  const durationSec = notes.reduce((mx, n) => Math.max(mx, n.startSec + n.durationSec), 0);

  return {
    notes,
    initialBpm: Math.round(60_000_000 / tempos[0].microsPerQuarter),
    timeSignature: timeSignature ?? [4, 4],
    trackNames,
    durationSec,
  };
}
