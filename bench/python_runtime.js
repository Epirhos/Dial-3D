// Exécute un programme MicroPython sur le Dial simulé, avec l'interpréteur officiel.
// Le programme garde la main (while True) : c'est lui qui fait avancer le temps, par advance().
import { loadMicroPython } from "../vendor/micropython/micropython.mjs";
import { textWidth } from "./text.js";
import { SENSOR_NAMES } from "./sensors.js";
import { DialRuntime, scenarioSteps } from "./runtime.js";

// « time » existe déjà dans l'interpréteur. On retire la sienne pour que la nôtre soit importée.
const LAUNCH = `
import sys
sys.path[:] = ["/bench", "/projet", "/projet/lib", ".frozen"]
sys.modules["time"] = __import__("dial_time")
import builtins, random, _bench
random.seed(_seed)
def _input(*_):
    raise NotImplementedError("input() n'est pas simule : utilise la bague, le bouton ou l'ecran")
builtins.input = _input
exec(compile(_source, "main.py", "exec"), {"__name__": "__main__"})
_bench.linger()
`;

export class PythonDial extends DialRuntime {
  constructor({ modules, onElapsed = () => {}, ...options }) {
    super(null, options);
    this.modules = modules; // nom -> code des modules simulés
    this.onElapsed = onElapsed; // appelée à chaque avance du temps, en millisecondes
  }
  // Ici, démarrer se fait dans run() : couper l'alimentation suffit à arrêter le programme.
  updatePower() { this.checkClock(); if (!this.powered && this.on) this.shutdown(); }
  reset() { this.shutdown(); }

  api() {
    return {
      micros: () => this.clock,
      advance: (us) => { this.clock += us; this.onElapsed(us / 1000); return this.on; },
      pin_mode: (pin, mode) => { this.modes[pin] = mode; this.updatePower(); },
      pin_write: (pin, value) => { this.pins[pin] = value; this.updatePower(); },
      pin_read: (pin) => this.readPin(pin),
      analog_read: (pin) => this.readAnalog(pin),
      sensor: (index) => this.sensors[SENSOR_NAMES[index]],
      card: (index) => this.readCard()[index] ?? -1,
      card_halt: () => this.haltCard(),
      rtc_get: (part, utc) => this.readRtc(utc)[part],
      rtc_set: (...parts) => this.writeRtc(...parts),
      encoder: () => this.encoder,
      touch: (what) => this.readTouch(what),
      reset: () => this.reset(),
      sprite: (...args) => { this.draws.push(["sprite", ...args]); },
      tone: (frequency, ms) => { this.tones.push([frequency, ms]); },
      draw: (...args) => { this.draws.push(["shape", ...args]); },
      text: (text, ...style) => { this.lastText = text; this.draws.push(["text", text, ...style]); },
      text_width: (text, font, size, cursor) => textWidth(font, text, size, cursor),
      nvs_get: (key) => this.nvs.get(key) ?? null,
      nvs_put: (key, value) => { this.nvs.set(key, value); },
      nvs_remove: (key) => { this.nvs.delete(key); },
    };
  }

  // Un démarrage de l'appareil. Renvoie null, ou le message d'erreur du programme.
  // « program » : le texte de main.py, ou tous les fichiers du projet (chemin -> texte).
  async run(program) {
    const files = typeof program === "string" ? { "main.py": program } : program;
    if (files["main.py"] === undefined) return "Il manque le fichier main.py : c'est lui qui démarre.";
    const encoder = new TextEncoder();
    const python = await loadMicroPython({ heapsize: 4 << 20, stdout: (line) => this.onSerial(encoder.encode(line + "\n")) });
    if (!this.powered) return null;
    this.startClock();
    python.registerJsModule("_dial", this.api());
    python.FS.mkdir("/bench");
    for (const [name, code] of Object.entries(this.modules)) python.FS.writeFile(`/bench/${name === "time" ? "dial_time" : name}.py`, code);
    python.FS.mkdir("/projet");
    for (const [path, text] of Object.entries(files)) {
      path.split("/").slice(0, -1).reduce((parent, name) => { const folder = `${parent}/${name}`; if (!python.FS.analyzePath(folder).exists) python.FS.mkdir(folder); return folder; }, "/projet");
      python.FS.writeFile(`/projet/${path}`, text);
    }
    python.FS.chdir("/projet"); // open("mesures.csv") lit un fichier du projet
    python.globals.set("_source", files["main.py"]);
    python.globals.set("_seed", Math.floor(Math.random() * 2 ** 30));
    try {
      python.runPython(LAUNCH);
      return null;
    } catch (error) {
      if (!this.on || error.type === "SystemExit") return null;
      return String(error.message).split("\n").filter((line) => !line.includes('"<stdin>"')).join("\n").trim();
    }
  }
}

export async function runPythonScenario(source, modules, scenario) {
  const dial = new PythonDial({ modules });
  const steps = scenarioSteps(dial, scenario), results = [];
  let wait = 0, done = false, error = null;
  dial.onElapsed = (ms) => {
    wait -= ms;
    while (!done && wait <= 0) {
      const { value, done: end } = steps.next();
      if (end) { done = true; dial.shutdown(); } // arrête le programme
      else if (typeof value === "number") wait += value;
      else results.push(value);
    }
  };
  dial.onElapsed(0); // applique l'alimentation du scénario avant le premier démarrage
  while (!done) {
    if (dial.powered && !error) error = await dial.run(source);
    if (!done) dial.onElapsed(Math.max(wait, 0));
  }
  if (error) results.unshift({ but: "Exécuter le programme", ok: false, detail: error.split("\n").at(-1) });
  return results;
}
