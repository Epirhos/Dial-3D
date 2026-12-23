// Fait tourner le firmware hors de la page : une boucle infinie ne bloque que ce Worker.
import { DialRuntime, runScenario } from "./runtime.js";

const TICK_MS = 16;
let dial = null, last = 0;

const guard = (action) => {
  try {
    action();
  } catch (error) {
    dial = null;
    postMessage({ type: "crash", message: error.message });
  }
};
function report() {
  if (dial) postMessage({ type: "frame", on: dial.on, asleep: Boolean(dial.asleep), hold: dial.hold, encoder: dial.encoder, clock: dial.on ? dial.clock / 1e6 : 0, nvs: dial.nvs, ...dial.takeOutputs() });
}
setInterval(() => {
  const now = performance.now(), elapsed = Math.min(100, now - last); // pas de rattrapage après une mise en veille
  last = now;
  guard(() => dial?.advance(elapsed));
  report();
}, TICK_MS);

const HANDLERS = {
  start: ({ module, nvs, power, sensors, number }) => {
    const decoder = new TextDecoder();
    dial = new DialRuntime(module, { nvs, number, onSerial: (data) => postMessage({ type: "serial", data, text: decoder.decode(data, { stream: true }) }), onRadio: (packet) => postMessage({ type: "radio", packet }) });
    last = performance.now();
    dial.setSensors(sensors);
    dial.setPower(power);
  },
  power: ({ power }) => dial?.setPower(power),
  wake: ({ pressed }) => dial?.setWake(pressed),
  turn: ({ transitions }) => dial?.turn(transitions),
  sensors: ({ values }) => dial?.setSensors(values),
  touch: ({ point }) => { if (dial) dial.touch = point; },
  radio: ({ packet }) => dial?.receiveRadio(packet),
  reset: () => dial?.reset(),
  send: ({ text }) => dial?.send(text),
  scenario: ({ module, scenario }) => postMessage({ type: "scenario", name: scenario.nom, results: runScenario(module, scenario) }),
};
onmessage = ({ data }) => { guard(() => HANDLERS[data.type](data)); report(); };
