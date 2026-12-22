// Le Dial simulé : horloge, broches, bague, bouton, écran, son, NVS et alimentation.
// Aucun accès à la page : ce module tourne dans un Worker comme dans Node.js.

import { CARDS, DEFAULT_SENSORS, SENSOR_NAMES } from "./sensors.js";

const HOLD = 46, WAKE = 42, ENCODER_A = 41, ENCODER_B = 40, OUTPUT = 0x03;
const QUADRATURE = [[1, 1], [0, 1], [0, 0], [1, 0]];
const PORT_B = 1, PIR = 3;
export const TRANSITIONS_PER_DETENT = 4;
const RESTART = new Error("redémarrage");
const MIN_LOOP_US = 1000; // durée minimale prêtée à un tour de loop()

export class DialRuntime {
  constructor(module, { nvs = new Map(), onSerial = () => {} } = {}) {
    this.module = module;
    this.nvs = nvs; // clé -> octets ; conservé quand l'appareil s'éteint
    this.onSerial = onSerial;
    this.power = { usb: true, battery: false };
    this.wake = false;
    this.encoder = 0;
    this.touch = null; // [x, y]
    this.sensors = { ...DEFAULT_SENSORS };
    this.rtcOffset = 0; // réglage de l'horloge, en ms ; survit à une coupure comme sur la carte
    this.on = false;
    this.input = [];
    this.draws = [];
    this.tones = [];
    this.lastText = "";
  }

  // ---------- Alimentation ----------
  // Sur batterie, l'interrupteur Q3 reste fermé si WAKE est pressé ou si HOLD vaut 1.
  get hold() { return this.on && this.modes?.[HOLD] === OUTPUT && this.pins[HOLD] === 1; }
  get powered() { return this.power.usb || (this.power.battery && (this.wake || this.hold)); }
  updatePower() {
    this.restarting = false;
    this.checkClock();
    if (this.powered && !this.on) this.boot();
    if (!this.powered && this.on) this.shutdown();
  }
  // L'horloge vit sur la batterie : sans batterie ni USB, elle repart de zéro.
  checkClock() { if (!this.power.usb && !this.power.battery) this.clockLost = true; }
  shutdown() {
    this.on = false;
    this.instance = null; // la SRAM est perdue
    this.lastText = "";
    this.draws.push(["off"]);
  }
  startClock() {
    this.startedAt = Date.now();
    if (this.clockLost) this.rtcOffset = new Date(2000, 0, 1).getTime() - this.startedAt;
    this.clockLost = false;
    this.halted = 0;
    this.pins = {};
    this.modes = {};
    this.clock = 0; // microsecondes depuis le démarrage
    this.target = 0;
    this.encoder = 0;
    this.encoderOrigin = 0;
    this.input = [];
    this.on = true;
    this.draws.push(["on"]);
    this.onBoot?.();
  }
  boot() {
    this.startClock();
    this.instance = new WebAssembly.Instance(this.module, this.imports());
    this.instance.exports._initialize?.();
    if (this.enter("bench_setup")) this.updatePower();
  }
  // Entre dans le programme. Renvoie faux s'il a demandé un redémarrage, fait au prochain passage.
  enter(name) {
    try { this.instance.exports[name](); return true; } catch (error) {
      if (error !== RESTART) throw error;
      this.shutdown();
      this.restarting = true;
      return false;
    }
  }
  reset() {
    this.shutdown();
    this.updatePower(); // sur batterie, HOLD est retombé : l'appareil reste éteint
  }

  // ---------- Gestes ----------
  setPower(power) { Object.assign(this.power, power); this.updatePower(); }
  setWake(pressed) { this.wake = pressed; this.updatePower(); }
  setSensors(values) { Object.assign(this.sensors, values); if (this.sensors.card !== this.halted) this.halted = 0; }
  turn(transitions) { if (this.on) this.encoder += transitions; }
  send(text) { if (this.on) this.input.push(...new TextEncoder().encode(text)); }

  // Avance le temps. loop() est rappelée jusqu'à rattraper l'heure demandée.
  advance(ms) {
    if (this.restarting) this.updatePower();
    if (!this.on) return;
    this.target += ms * 1000;
    while (this.on && this.clock < this.target) {
      const start = this.clock;
      if (!this.enter("bench_loop")) return;
      this.clock = Math.max(this.clock, start + MIN_LOOP_US);
      this.updatePower();
    }
  }
  takeOutputs() {
    const { draws, tones } = this;
    this.draws = [];
    this.tones = [];
    return { draws, tones };
  }

  readPin(pin) {
    if (pin === WAKE) return this.wake ? 0 : 1; // bouton actif à 0
    const phase = QUADRATURE[((this.encoder % 4) + 4) % 4];
    if (pin === ENCODER_A) return phase[0];
    if (pin === ENCODER_B) return phase[1];
    if (pin === PORT_B && this.sensors.portB) return this.sensors.portB === PIR ? this.sensors.motion : Number(this.sensors.level > 2047);
    return this.pins[pin] ?? 0;
  }
  // Seul G1 (port B) reçoit un signal analogique.
  readAnalog(pin) {
    const { portB, level, motion } = this.sensors;
    return pin !== PORT_B || !portB ? 0 : portB === PIR ? motion * 4095 : level;
  }
  // Numéro de la carte présente. Une carte mise en veille ne répond plus avant d'être retirée.
  readCard() { return this.sensors.card && this.sensors.card !== this.halted ? CARDS[this.sensors.card - 1].uid : []; }
  haltCard() { this.halted = this.sensors.card; }
  // Date et heure : année, mois, jour, jour de semaine (0 = dimanche), heures, minutes, secondes.
  readRtc(utc = false) {
    const d = new Date(this.startedAt + this.clock / 1000 + this.rtcOffset);
    return utc
      ? [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()]
      : [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getDay(), d.getHours(), d.getMinutes(), d.getSeconds()];
  }
  writeRtc(utc, year, month, ...rest) {
    const wanted = utc ? Date.UTC(year, month - 1, ...rest) : new Date(year, month - 1, ...rest).getTime();
    this.rtcOffset = wanted - this.startedAt - this.clock / 1000;
  }
  // 0 : un doigt est posé ; 1 et 2 : sa position x et y.
  readTouch(what) { return what === 0 ? (this.touch ? 1 : 0) : Math.round(this.touch?.[what - 1] ?? 0); }

  // ---------- Fonctions fournies au programme C++ ----------
  imports() {
    const bytes = (p, n) => new Uint8Array(this.instance.exports.memory.buffer, p, n);
    const text = (p, n) => new TextDecoder().decode(bytes(p, n));
    const cString = (p) => { let n = 0; const m = bytes(p); while (m[n]) n++; return text(p, n); };
    const host = {
      micros: () => ++this.clock, // une attente active avance donc toujours
      delay: (us) => { this.clock += us; },
      pin_mode: (pin, mode) => { this.modes[pin] = mode; },
      pin_write: (pin, value) => { this.pins[pin] = value ? 1 : 0; },
      pin_read: (pin) => this.readPin(pin),
      analog_read: (pin) => this.readAnalog(pin),
      sensor: (index) => this.sensors[SENSOR_NAMES[index]],
      card: (p) => { const uid = this.readCard(); bytes(p, 4).set(uid); return uid.length; },
      card_halt: () => this.haltCard(),
      rtc_get: (part) => this.readRtc()[part],
      rtc_set: (...parts) => this.writeRtc(false, ...parts),
      encoder: () => this.encoder,
      touch: (what) => this.readTouch(what),
      random: () => Math.random(),
      restart: () => { throw RESTART; },
      sprite: (...args) => { this.draws.push(["sprite", ...args]); },
      tone: (frequency, ms) => { this.tones.push([frequency, ms]); },
      draw: (...args) => { this.draws.push(["shape", ...args]); },
      text: (p, n, ...style) => { this.lastText = text(p, n); this.draws.push(["text", this.lastText, ...style]); },
      serial_write: (p, n) => this.onSerial(bytes(p, n).slice()),
      serial_available: () => this.input.length,
      serial_read: () => this.input.shift() ?? -1,
      nvs_get: (key, p, capacity) => {
        const value = this.nvs.get(cString(key));
        if (!value) return -1;
        if (p) bytes(p, capacity).set(value.subarray(0, capacity));
        return value.length;
      },
      nvs_put: (key, p, n) => { this.nvs.set(cString(key), bytes(p, n).slice()); },
      nvs_remove: (key, all) => { const k = cString(key); for (const name of [...this.nvs.keys()]) if (all ? name.startsWith(k) : name === k) this.nvs.delete(name); },
    };
    // La librairie C++ demande quelques fonctions système. Le banc n'a ni fichiers ni horloge murale.
    const wasi = Object.fromEntries(WebAssembly.Module.imports(this.module)
      .filter((i) => i.module === "wasi_snapshot_preview1")
      .map((i) => [i.name, i.name === "proc_exit" ? () => { throw new Error("Le programme s'est arrêté (abort ou exit)."); } : () => 52]));
    return { host, wasi_snapshot_preview1: wasi };
  }
}

// Déroule un fichier de firmware/tests, quel que soit le langage du programme.
// Produit tour à tour des durées à laisser passer (nombres) et des résultats d'essai (objets).
export function* scenarioSteps(dial, scenario) {
  dial.setPower({ usb: scenario.alimentation.usb, battery: scenario.alimentation.batterie });
  yield 1;
  for (const step of scenario.essais) {
    dial.tones = [];
    if (step.action === "attendre") yield step.ms;
    else if (step.action === "tourner") {
      for (let i = 0; i < Math.abs(step.crans) * TRANSITIONS_PER_DETENT; i++) { dial.turn(Math.sign(step.crans)); yield 5; }
      yield 100;
    } else if (step.action === "appuyer") { dial.setWake(true); yield step.ms; dial.setWake(false); yield 100; }
    else if (step.action === "alimenter") { dial.setPower({ usb: step.usb ?? dial.power.usb, battery: step.batterie ?? dial.power.battery }); yield 100; }
    else if (step.action === "capteurs") { dial.setSensors(step.valeurs); yield step.ms ?? 100; }
    else throw new Error(`Action inconnue : ${step.action}`);

    const problems = [];
    if ("texte" in step && dial.lastText !== step.texte) problems.push(`affiché « ${dial.lastText} », attendu « ${step.texte} »`);
    if ("allume" in step && dial.on !== step.allume) problems.push(dial.on ? "le Dial est allumé" : "le Dial est éteint");
    if (step.son && !dial.tones.length) problems.push("aucun son");
    yield { but: step.but, ok: !problems.length, detail: problems.join(", ") };
  }
}
export function runScenario(module, scenario) {
  const dial = new DialRuntime(module), results = [];
  for (const item of scenarioSteps(dial, scenario)) typeof item === "number" ? dial.advance(item) : results.push(item);
  return results;
}
