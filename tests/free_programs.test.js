// L'éditeur sert à tout programme, pas seulement aux exercices : en voici deux, écrits librement.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { MODULES } from "../bench/python_modules.js";
import { PythonDial } from "../bench/python_runtime.js";
import { DialRuntime } from "../bench/runtime.js";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const modules = Object.fromEntries(MODULES.map((name) => [name, read(`bench/micropython/${name}.py`)]));

test("un jeu C++ : sprite, hasard, String, clics, redémarrage", { skip: !existsSync(join(root, "tools/ziglang")) && "compilateur absent" }, async () => {
  const folder = mkdtempSync(join(tmpdir(), "libre é ")), wasm = join(folder, "jeu.wasm"); // espace et accent dans le chemin
  try {
    await promisify(execFile)("python", ["bench/build.py", "tests/firmware/libres/jeu.cpp", wasm], { cwd: root });
    let log = "";
    const dial = new DialRuntime(await WebAssembly.compile(readFileSync(wasm)), { onSerial: (d) => { log += new TextDecoder().decode(d); } });
    dial.setPower({ usb: true });
    dial.advance(3000);
    assert.match(dial.lastText, /^Score [1-9]\d*!$/);
    const { draws } = dial.takeOutputs();
    assert.ok(draws.some((d) => d[0] === "sprite" && d[1] === 0) && draws.some((d) => d[0] === "sprite" && d[1] === 1));
    const click = () => { dial.setWake(true); dial.advance(60); dial.setWake(false); dial.advance(60); };
    click(); dial.advance(700); click(); click(); dial.advance(700);
    dial.touch = [30, 40]; dial.advance(50); dial.touch = null;
    dial.setWake(true); dial.advance(700); dial.setWake(false); dial.advance(50);
    assert.equal(log, "simple\ndouble\ndoigt 30 40\nredemarre\n");
    assert.ok(dial.on && dial.clock < 200000, "le programme a bien redémarré");
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("un minuteur MicroPython : Timer, widgets, canvas, dates", async () => {
  let log = "";
  const dial = new PythonDial({ modules, onSerial: (d) => { log += new TextDecoder().decode(d); } });
  dial.touch = [30, 40];
  assert.equal(await dial.run(read("tests/firmware/libres/minuteur.py")), null);
  assert.equal(log, 'une fois 2\ntics 10\n{"de": true}\ndate (2000, 1, 1, 0, 0, 0) True True\ndoigt 40 209\n');
});

test("une fonction non simulée le dit, au lieu de bloquer ou de mentir", async () => {
  const run = (source) => new PythonDial({ modules }).run(source);
  assert.match(await run("input('nom ?')"), /input\(\) n'est pas simule/);
  assert.match(await run("import network"), /no module named 'network'/);
  assert.match(await run("from M5 import Lcd\nLcd.drawPng('a.png')"), /drawPng/);
});
