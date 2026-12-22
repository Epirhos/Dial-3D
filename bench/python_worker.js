// Fait tourner un programme MicroPython hors de la page.
import { PythonDial, runPythonScenario } from "./python_runtime.js";
import { SharedInput } from "./shared_input.js";

const FRAME_MS = 16, HEARTBEAT_MS = 250;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function start({ source, modules, nvs, buffer }) {
  const input = new SharedInput(buffer), decoder = new TextDecoder();
  let origin = 0, lastFrame = 0, offCalls = 0;
  const report = (force) => {
    const now = performance.now(), changed = dial.draws.length || dial.tones.length;
    if (!force && now - lastFrame < (changed ? FRAME_MS : HEARTBEAT_MS)) return;
    lastFrame = now;
    postMessage({ type: "frame", on: dial.on, hold: dial.hold, encoder: dial.encoder, clock: dial.on ? dial.clock / 1e6 : 0, nvs: dial.nvs, ...dial.takeOutputs() });
  };
  const dial = new PythonDial({
    modules, nvs,
    onSerial: (data) => postMessage({ type: "serial", text: decoder.decode(data, { stream: true }) }),
    onElapsed() { // le temps simulé ne doit pas dépasser le temps réel
      if (!dial.on && ++offCalls > 1000) return; // « except: » a avalé l'arrêt : la page coupera le programme
      for (;;) {
        input.read(dial);
        report(false);
        const ahead = dial.clock / 1000 - (performance.now() - origin);
        if (!dial.on || ahead < 1) break;
        report(dial.draws.length > 0);
        input.sleep(Math.min(ahead, FRAME_MS));
      }
      // Après un long calcul, on repart de maintenant au lieu de rattraper d'un coup.
      origin = Math.max(origin, performance.now() - dial.clock / 1000 - 100);
    },
  });
  for (;;) {
    input.read(dial);
    if (!dial.powered) { report(true); await pause(30); continue; }
    dial.onBoot = () => { origin = performance.now(); offCalls = 0; dial.encoderOrigin = input.get("encoder"); };
    const error = await dial.run(source);
    if (error) { postMessage({ type: "serial", text: error + "\n" }); postMessage({ type: "crash", message: error }); return; }
    while (dial.on) { input.read(dial); report(true); await pause(30); } // programme terminé, appareil encore allumé
  }
}

onmessage = async ({ data }) => {
  try {
    if (data.type === "start") await start(data);
    if (data.type === "scenario") postMessage({ type: "scenario", name: data.scenario.nom, results: await runPythonScenario(data.source, data.modules, data.scenario) });
  } catch (error) {
    postMessage({ type: "crash", message: error.message });
  }
};
