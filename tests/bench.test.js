// Vérifie le banc d'essai avec deux programmes connus : un juste, un fautif.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { DialRuntime, runScenario } from "../bench/runtime.js";
import { createBridge } from "../bench/serial_bridge.js";

const root = join(import.meta.dirname, "..");
const skip = existsSync(join(root, "tools/ziglang")) ? false : "compilateur absent (voir README.md)";
const scenario = (name) => JSON.parse(readFileSync(join(root, `firmware/tests/${name}.json`), "utf8"));
const failures = (module, name) => runScenario(module, scenario(name)).filter((r) => !r.ok).map((r) => r.but);
const output = mkdtempSync(join(tmpdir(), "banc-"));
const SENSOR_SCENARIO = {
  alimentation: { usb: true, batterie: false },
  essais: [
    { action: "attendre", ms: 700, texte: "0.00 V", but: "port B vide" },
    { action: "capteurs", valeurs: { portB: 1, level: 4095 }, ms: 700, texte: "3.30 V", but: "angle au maximum" },
    { action: "capteurs", valeurs: { card: 1 }, son: true, but: "carte lue" },
    { action: "attendre", ms: 200, but: "carte en veille" },
    { action: "capteurs", valeurs: { card: 0 }, but: "carte retirée" },
    { action: "capteurs", valeurs: { card: 2 }, son: true, but: "autre carte lue" },
  ],
};
let good, noHold, ring, sensors;

async function compile(source) {
  const file = join(output, `${basename(source)}.wasm`);
  await promisify(execFile)("python", ["bench/build.py", source, file], { cwd: root });
  return WebAssembly.compile(readFileSync(file));
}
function start(power = { usb: true }) {
  let log = "";
  const dial = new DialRuntime(good, { onSerial: (d) => { log += new TextDecoder().decode(d); } });
  dial.setPower({ usb: false, battery: false, ...power });
  return { dial, ask: (text) => { log = ""; dial.send(text + "\n"); dial.advance(50); return log.trim(); } };
}
before(async () => { if (!skip) [good, noHold, ring, sensors] = await Promise.all(["tests/firmware/compteur.cpp", "tests/firmware/sans_hold.cpp", "bench/templates/bague.cpp", "bench/templates/capteurs.cpp"].map(compile)); });
after(() => rmSync(output, { recursive: true, force: true }));

test("un programme juste réussit tous les essais", { skip }, () => {
  assert.deepEqual(failures(good, "jalon-1"), []);
  assert.deepEqual(failures(good, "batterie"), []);
});
test("un programme fautif est repéré", { skip }, () => {
  assert.equal(failures(noHold, "jalon-1").length, 2); // +20 non compté, pas de son
  assert.equal(failures(noHold, "batterie").length, 2); // s'éteint au relâchement
});
test("l'exemple de la bague compile et compte 4 par cran", { skip }, () => {
  const dial = new DialRuntime(ring);
  dial.setPower({ usb: true });
  dial.advance(20); dial.turn(4); dial.advance(20);
  assert.equal(dial.lastText, "4");
});
test("une coupure efface la SRAM et garde la NVS", { skip }, () => {
  const { dial, ask } = start();
  dial.turn(8); dial.advance(20);
  assert.equal(ask("etat"), "vie=42 starts=1");
  dial.setPower({ usb: false });
  assert.equal(dial.on, false);
  dial.setPower({ usb: true });
  assert.equal(ask("etat"), "vie=40 starts=2");
});
test("sans batterie ni USB, l'horloge perd l'heure ; avec une batterie, elle la garde", { skip }, () => {
  const { dial } = start();
  const year = () => dial.readRtc()[0], now = new Date().getFullYear();
  assert.equal(year(), now);
  dial.setPower({ battery: true }); dial.setPower({ usb: false }); dial.setPower({ usb: true });
  assert.equal(year(), now);
  dial.setPower({ battery: false, usb: false }); dial.setPower({ usb: true });
  assert.equal(year(), 2000);
});
test("HOLD à 0 éteint sur batterie, pas sur USB ; RST éteint sur batterie", { skip }, () => {
  const usb = start();
  usb.ask("stop");
  assert.equal(usb.dial.on, true);
  const { dial, ask } = start({ battery: true });
  const wake = () => { dial.setWake(true); dial.advance(50); dial.setWake(false); };
  assert.equal(dial.on, false);
  wake();
  assert.equal(dial.on, true);
  ask("stop");
  assert.equal(dial.on, false);
  wake();
  dial.reset();
  assert.equal(dial.on, false);
});
test("pendant un delay(), un appui bref est perdu mais les crans sont comptés", { skip }, () => {
  const { dial, ask } = start();
  dial.turn(4); dial.advance(20);
  dial.send("dodo\n"); dial.advance(5);
  dial.setWake(true); dial.turn(4); dial.advance(100); dial.setWake(false);
  dial.advance(1000);
  assert.equal(ask("etat"), "vie=42 starts=1");
});
test("le tactile donne la position", { skip }, () => {
  const { dial, ask } = start();
  dial.touch = [60, 200];
  assert.equal(ask("rien"), "touch 60 200");
});
test("un logiciel PC dialogue avec le firmware par le port série simulé", { skip }, async () => {
  const { server } = createBridge(good);
  await new Promise((f) => server.listen(0, "127.0.0.1", f));
  const client = connect(server.address().port, "127.0.0.1");
  client.write("etat\n");
  const [data] = await Promise.race([new Promise((f) => client.once("data", (d) => f([d]))), new Promise((_, r) => setTimeout(r, 3000, new Error("aucune réponse")).unref())]);
  client.destroy();
  server.close();
  assert.match(data.toString(), /^vie=40/);
});
test("les capteurs répondent, et leur absence se voit", { skip }, () => {
  assert.deepEqual(runScenario(sensors, SENSOR_SCENARIO).filter((r) => !r.ok), []);
  let log = "";
  const seen = (env) => {
    const dial = new DialRuntime(sensors, { onSerial: (d) => { log += new TextDecoder().decode(d); } });
    dial.setSensors({ env, temperature: 2340, card: env });
    dial.setPower({ usb: true });
    dial.advance(1200);
    return dial.takeOutputs().draws.filter((d) => d[0] === "text").map((d) => d[1]);
  };
  assert.ok(seen(1).includes("23.4 C  "));
  assert.ok(seen(0).includes("Port A ?"));
  assert.equal(log, "Carte : 04 A3 1F 7C\n"); // une seule fois : la carte est mise en veille
});
