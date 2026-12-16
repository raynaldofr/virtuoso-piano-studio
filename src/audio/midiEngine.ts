export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

type MidiNoteHandler = (midi: number, velocity: number, isNoteOn: boolean) => void;
type MidiDevicesHandler = (devices: MidiDeviceInfo[]) => void;

export function isIosOrIpadOs(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Web MIDI API integration for USB / Bluetooth digital pianos (Roland, Yamaha, Kawai, Casio).
 * Explicitly opens MIDIInput ports and provides clear diagnostics for iPadOS/Safari WebKit limits.
 */
class WebMidiEngine {
  private access: MIDIAccess | null = null;
  private noteListeners = new Set<MidiNoteHandler>();
  private deviceListeners = new Set<MidiDevicesHandler>();
  private activeMidis = new Set<number>();

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public getActiveMidis(): number[] {
    return [...this.activeMidis];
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
        const note = data[1];
        const velocity = data[2];

        if (status === 0x90 && velocity > 0) {
          this.activeMidis.add(note);
          this.noteListeners.forEach((cb) => cb(note, velocity / 127, true));
        } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
          this.activeMidis.delete(note);
          this.noteListeners.forEach((cb) => cb(note, 0, false));
        }
      };
    });

    if (openTasks.length > 0) {
      await Promise.all(openTasks);
    }
  }
}

export const midiEngine = new WebMidiEngine();
