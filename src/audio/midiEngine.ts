export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

type MidiNoteHandler = (midi: number, velocity: number, isNoteOn: boolean) => void;
type MidiDevicesHandler = (devices: MidiDeviceInfo[]) => void;
type MidiPedalHandler = (sustainDown: boolean) => void;

export function isIosOrIpadOs(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Web MIDI API integration for USB / Bluetooth digital pianos (Roland, Yamaha, Kawai, Casio).
 * Supports Note On/Off, velocity sensitivity, and Sustain/Damper Pedal (CC #64).
 */
class WebMidiEngine {
  private access: MIDIAccess | null = null;
  private noteListeners = new Set<MidiNoteHandler>();
  private deviceListeners = new Set<MidiDevicesHandler>();
  private pedalListeners = new Set<MidiPedalHandler>();
  private activeMidis = new Set<number>();
  private sustainDown = false;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public getActiveMidis(): number[] {
    return [...this.activeMidis];
  }

  public isSustainDown(): boolean {
    return this.sustainDown;
  }

  public subscribeNotes(cb: MidiNoteHandler): () => void {
    this.noteListeners.add(cb);
    return () => this.noteListeners.delete(cb);
  }

  public subscribeDevices(cb: MidiDevicesHandler): () => void {
    this.deviceListeners.add(cb);
    if (this.access) {
      cb(this.listDevices());
    }
    return () => this.deviceListeners.delete(cb);
  }

  public subscribePedal(cb: MidiPedalHandler): () => void {
    this.pedalListeners.add(cb);
    cb(this.sustainDown);
    return () => this.pedalListeners.delete(cb);
  }

  public listDevices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    const devices: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      devices.push({
        id: input.id,
        name: input.name || 'Digital Piano MIDI',
        manufacturer: input.manufacturer || 'MIDI Device',
      });
    });
    return devices;
  }

  public async connect(): Promise<MidiDeviceInfo[]> {
    if (!this.isSupported()) {
      if (isIosOrIpadOs()) {
        throw new Error(
          'Safari / Chrome di iPadOS belum mendukung kabel USB MIDI secara bawaan (batasan WebKit Apple). Untuk kabel USB-C Roland di iPad, buka link ini lewat app "Web MIDI Browser" atau "MIDIWeb" dari App Store (pastikan setting USB Driver piano Roland = GENERIC), atau cabut kabel USB-C dan gunakan Mic Live yang sudah di-boost!'
        );
      }
      throw new Error(
        'Browser ini belum mendukung Web MIDI API. Gunakan Google Chrome atau Microsoft Edge (Laptop/Android) untuk kabel USB MIDI Roland.'
      );
    }

    if (!this.access) {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        void this.bindInputs();
        const devices = this.listDevices();
        this.deviceListeners.forEach((cb) => cb(devices));
      };
    }

    await this.bindInputs();
    const devices = this.listDevices();
    this.deviceListeners.forEach((cb) => cb(devices));
    return devices;
  }

  public async rescan(): Promise<MidiDeviceInfo[]> {
    this.access = null;
    this.activeMidis.clear();
    this.sustainDown = false;
    return this.connect();
  }

  private async bindInputs(): Promise<void> {
    if (!this.access) return;
    const openTasks: Promise<unknown>[] = [];

    this.access.inputs.forEach((input) => {
      if (typeof input.open === 'function' && input.connection !== 'open') {
        openTasks.push(input.open().catch(() => {}));
      }
      input.onmidimessage = (event: MIDIMessageEvent) => {
        const data = event.data;
        if (!data || data.length < 3) return;
        const status = data[0] & 0xf0;
        const d1 = data[1];
        const d2 = data[2];

        if (status === 0x90 && d2 > 0) {
          this.activeMidis.add(d1);
          this.noteListeners.forEach((cb) => cb(d1, d2 / 127, true));
        } else if (status === 0x80 || (status === 0x90 && d2 === 0)) {
          this.activeMidis.delete(d1);
          this.noteListeners.forEach((cb) => cb(d1, 0, false));
        } else if (status === 0xb0 && d1 === 64) {
          // Damper / Sustain Pedal (CC #64 >= 64 = down)
          const nextDown = d2 >= 64;
          if (nextDown !== this.sustainDown) {
            this.sustainDown = nextDown;
            this.pedalListeners.forEach((cb) => cb(nextDown));
          }
        }
      };
    });

    if (openTasks.length > 0) {
      await Promise.all(openTasks);
    }
  }
}

export const midiEngine = new WebMidiEngine();
