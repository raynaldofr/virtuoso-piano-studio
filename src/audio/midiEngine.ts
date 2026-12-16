export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

type MidiNoteHandler = (midi: number, velocity: number, isNoteOn: boolean) => void;
type MidiDevicesHandler = (devices: MidiDeviceInfo[]) => void;

/**
 * Web MIDI API integration for USB / Bluetooth digital pianos and MIDI controllers.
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
      throw new Error('Browser ini tidak mendukung Web MIDI API (gunakan Chrome/Edge di desktop atau Android).');
    }
    if (!this.access) {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        this.bindInputs();
        const devices = this.listDevices();
        this.deviceListeners.forEach((cb) => cb(devices));
      };
    }
    this.bindInputs();
    const devices = this.listDevices();
    this.deviceListeners.forEach((cb) => cb(devices));
    return devices;
  }

  private bindInputs(): void {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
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
  }
}

export const midiEngine = new WebMidiEngine();
