// Gestes partagés entre la page et un programme MicroPython qui ne rend jamais la main.
// La page écrit dans une petite mémoire commune ; le programme la lit quand il fait avancer le temps.
import { SENSOR_NAMES } from "./sensors.js";

const CELLS = ["signal", "encoder", "wake", "usb", "battery", "touch", "x", "y", "resets", ...SENSOR_NAMES];
const AT = Object.fromEntries(CELLS.map((name, i) => [name, i]));

export class SharedInput {
  constructor(buffer = new SharedArrayBuffer(CELLS.length * 4)) {
    this.buffer = buffer;
    this.cells = new Int32Array(buffer);
    this.resets = this.get("resets");
  }
  get(name) { return Atomics.load(this.cells, AT[name]); }
  set(name, value) { Atomics.store(this.cells, AT[name], Math.round(value)); }

  // Côté page : mêmes messages que pour le programme C++.
  apply({ type, ...m }) {
    if (type === "power") { this.set("usb", m.power.usb); this.set("battery", m.power.battery); }
    if (type === "wake") this.set("wake", m.pressed);
    if (type === "turn") Atomics.add(this.cells, AT.encoder, m.transitions);
    if (type === "touch") { this.set("x", m.point?.[0] ?? 0); this.set("y", m.point?.[1] ?? 0); this.set("touch", Boolean(m.point)); }
    if (type === "sensors") for (const [name, value] of Object.entries(m.values)) this.set(name, value);
    if (type === "reset") Atomics.add(this.cells, AT.resets, 1);
    Atomics.add(this.cells, AT.signal, 1);
    Atomics.notify(this.cells, AT.signal);
  }
  // Côté programme.
  read(dial) {
    dial.encoder = this.get("encoder") - dial.encoderOrigin;
    dial.touch = this.get("touch") ? [this.get("x"), this.get("y")] : null;
    dial.power = { usb: !!this.get("usb"), battery: !!this.get("battery") };
    dial.checkClock();
    dial.setSensors(Object.fromEntries(SENSOR_NAMES.map((name) => [name, this.get(name)])));
    dial.setWake(!!this.get("wake"));
    if (this.resets !== this.get("resets")) { this.resets = this.get("resets"); dial.reset(); }
  }
  sleep(ms) { Atomics.wait(this.cells, AT.signal, this.get("signal"), ms); }
}
