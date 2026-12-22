// Vérifie le banc MicroPython, dont l'exemple officiel M5Stack pour le Dial.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MODULES } from "../bench/python_modules.js";
import { PythonDial, runPythonScenario } from "../bench/python_runtime.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const modules = Object.fromEntries(MODULES.map((name) => [name, read(`bench/micropython/${name}.py`)]));
const scenario = (name) => JSON.parse(read(`firmware/tests/${name}.json`));
const counter = read("tests/firmware/compteur.py");
const failures = async (source, s) => (await runPythonScenario(source, modules, s)).filter((r) => !r.ok);

test("un compteur juste réussit les mêmes essais que le C++", async () => {
  assert.deepEqual(await failures(counter, scenario("jalon-1")), []);
  assert.deepEqual(await failures(counter, scenario("batterie")), []);
});
test("l'exemple officiel UIFlow2 fonctionne sans modification", async () => {
  const essais = [["attendre", { ms: 50 }, "0"], ["tourner", { crans: 3 }, "3"], ["tourner", { crans: -5 }, "-2"], ["appuyer", { ms: 80 }, "0"]].map(([action, o, texte]) => ({ action, ...o, texte, but: texte }));
  assert.deepEqual(await failures(read("bench/templates/bague_officiel.py"), { alimentation: { usb: true, batterie: false }, essais }), []);
});
test("sans M5.begin(), l'appareil s'éteint sur batterie au relâchement", async () => {
  const r = await failures("import time\nwhile True:\n  time.sleep_ms(1)\n", scenario("batterie"));
  assert.equal(r.length, 2);
});
test("la NVS survit à une coupure et sleep_ms dure ce qu'il faut", async () => {
  let log = "", left = 300;
  const dial = new PythonDial({ modules, onSerial: (d) => { log += new TextDecoder().decode(d); }, onElapsed: (ms) => { if ((left -= ms) < 0) dial.setPower({ usb: false }); } });
  for (let i = 1; i <= 2; i++) { left = 300; dial.setPower({ usb: true }); assert.equal(await dial.run(counter), null); }
  assert.match(log, /starts 1 slept 50\nstarts 2 slept 50\n/);
});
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
test("les capteurs répondent, et leur absence se voit", async () => {
  const source = read("bench/templates/capteurs.py");
  assert.deepEqual(await failures(source, SENSOR_SCENARIO), []);
  let log = "", left = 1200;
  const dial = new PythonDial({ modules, onSerial: (d) => { log += new TextDecoder().decode(d); }, onElapsed: (ms) => { if ((left -= ms) < 0) dial.setPower({ usb: false }); } });
  for (const env of [1, 0]) {
    left = 1200;
    dial.setSensors({ env, temperature: 2340, card: env });
    dial.setPower({ usb: true });
    assert.equal(await dial.run(source), null);
    assert.ok(dial.takeOutputs().draws.some((d) => d[1] === (env ? "23.4 C  " : "Port A ?")));
  }
  assert.equal(log, "Carte : 04 A3 1F 7C\n");
});
test("l'horloge se lit et se règle", async () => {
  let log = "";
  const dial = new PythonDial({ modules, onSerial: (d) => { log += new TextDecoder().decode(d); } });
  assert.equal(await dial.run("from hardware import RTC\nr = RTC()\nr.datetime((2027, 3, 1, 0, 8, 30, 5, 0))\nprint(r.datetime()[:6])\nimport time\nprint(len(time.localtime()))\n"), null);
  assert.equal(log, "(2027, 3, 1, 0, 8, 30)\n8\n"); // 1er mars 2027 : un lundi
});
test("une erreur indique la ligne du programme", async () => {
  const dial = new PythonDial({ modules });
  assert.match(await dial.run("import M5\nM5.begin()\nM5.Lcd.dessineTout()\n"), /main\.py", line 3[^]*AttributeError/);
  assert.match(await dial.run("x = (1\ny = 2\n"), /main\.py", line \d+[^]*SyntaxError/);
});
