// Les cours : chaque pièce a le sien, et chaque programme montré fonctionne vraiment.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { MODULES } from "../bench/python_modules.js";
import { PythonDial } from "../bench/python_runtime.js";
import { DialRuntime } from "../bench/runtime.js";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const lessons = JSON.parse(read("data/lessons.json")), { parts } = JSON.parse(read("data/parts_data.json"));
const programs = Object.entries(lessons).filter(([, lesson]) => lesson.code);
// Ce que chaque programme doit produire, avec une carte posée et un module Angle à mi-course.
const EXPECTED = {
  stamp: /Demarrage numero 1/, encodeur: /Crans : 0/, rfid: /Carte : 04 A3 1F 7C/, rtc: /\d\d:\d\d:\d\d/, hold: /Extinction/, ports: /1\.65 V/, boutons: /Appui court/,
};
const SENSORS = { card: 1, portB: 1, level: 2048 };

test("chaque pièce a une explication et un cours complet", () => {
  for (const part of parts) assert.ok(part.detail && lessons[part.lesson], part.id);
  for (const [id, lesson] of Object.entries(lessons)) {
    assert.ok(parts.some((part) => part.lesson === id), `${id} n'est relié à aucune pièce`);
    for (const field of ["title", "subtitle", "summary", "analogy", "example", "how"]) assert.ok(lesson[field], `${id}.${field}`);
    for (const field of ["resources", "words", "links", "limits", "oral"]) assert.ok(lesson[field].length, `${id}.${field}`);
    assert.equal(lesson.keys.length, 3, id);
    assert.equal(lesson.quiz.length, 4, id);
    for (const q of lesson.quiz) assert.ok(q.why && new Set(q.answers).size === 4, q.question);
  }
});

test("les schémas sont lisibles : blocs reliés, sans chevauchement, flèches expliquées", () => {
  for (const [id, { diagram: { nodes, edges } }] of Object.entries(lessons)) {
    const names = nodes.map(([name]) => name);
    assert.equal(new Set(names).size, names.length, id);
    for (const [from, to, kind, comment] of edges) assert.ok(names.includes(from) && names.includes(to) && ["energie", "signal", "geste"].includes(kind) && comment, `${id} ${from} ${to}`);
    for (const [name, label, column, row] of nodes) {
      assert.ok(edges.some((edge) => edge.includes(name)), `${id} : ${name} est isolé`);
      assert.ok(column >= 0 && column <= 2 && label.split("\n").every((line) => line.length <= 15), `${id} : ${name}`);
      for (const other of nodes) assert.ok(other[0] === name || other[3] !== row || Math.abs(other[2] - column) >= 1, `${id} : ${name} touche ${other[0]}`);
      // Aucune flèche ne doit passer derrière un bloc qu'elle ne relie pas.
      for (const [from, to] of edges) {
        if (from === name || to === name) continue;
        const [a, b] = [from, to].map((end) => nodes.find((node) => node[0] === end));
        for (let t = 0.02; t < 1; t += 0.02) {
          const x = Math.abs((a[2] + (b[2] - a[2]) * t - column) * 124), y = Math.abs((a[3] + (b[3] - a[3]) * t - row) * 96);
          assert.ok(x > 55 || y > 25, `${id} : la flèche ${from} → ${to} traverse ${name}`);
        }
      }
    }
  }
});
test("un mot technique est redéfini dans chaque cours qui l'utilise", () => {
  const TERMS = ["I2C", "SPI", "PWM", "NVS", "SRAM", "UID", "LED", "GPIO"];
  for (const [id, l] of Object.entries(lessons)) {
    const text = JSON.stringify([l.summary, l.analogy, l.diagram, l.example, l.keys, l.how]), defined = l.words.map(([word]) => word).join(" ");
    for (const term of TERMS) if (new RegExp(`\\b${term}\\b`).test(text)) assert.ok(defined.includes(term), `${id} : ${term}`);
  }
});
test("les programmes MicroPython des cours fonctionnent", async () => {
  const modules = Object.fromEntries(MODULES.map((name) => [name, read(`bench/micropython/${name}.py`)]));
  for (const [id, { code }] of programs) {
    let log = "", spent = 0;
    const dial = new PythonDial({ modules, onSerial: (d) => { log += new TextDecoder().decode(d); }, onElapsed: (ms) => {
      spent += ms;
      dial.touch = [50, 60];
      if (spent > 100) dial.setWake(spent < 200);
      if (spent > 3500) dial.setPower({ usb: false });
    } });
    dial.setSensors(SENSORS);
    dial.setPower({ usb: true });
    assert.equal(await dial.run(code.python), null, id);
    check(id, log, dial.takeOutputs());
  }
});

test("les programmes C++ des cours fonctionnent", { skip: !existsSync(join(root, "tools/ziglang")) && "compilateur absent" }, async () => {
  // Un seul fichier, un espace de noms par programme : une compilation au lieu de dix.
  const folder = mkdtempSync(join(tmpdir(), "cours-")), wasm = join(folder, "cours.wasm");
  const include = /^#include .*$/gm;
  const headers = new Set(programs.flatMap(([, { code }]) => code.cpp.match(include)));
  const spaces = programs.map(([id, { code }]) => `namespace ${id} {\n${code.cpp.replace(include, "")}\n}`);
  const pick = (name) => `void ${name}() { switch (choice()) { ${programs.map(([id], i) => `case ${i}: ${id}::${name}(); break;`).join(" ")} } }`;
  writeFileSync(join(folder, "cours.cpp"), [...headers, "static int choice() { return host_sensor(SENSOR_HUMIDITY); }", ...spaces, pick("setup"), pick("loop")].join("\n"));
  try {
    await promisify(execFile)("python", ["bench/build.py", join(folder, "cours.cpp"), wasm], { cwd: root });
    const module = await WebAssembly.compile(readFileSync(wasm));
    programs.forEach(([id], i) => {
      let log = "";
      const dial = new DialRuntime(module, { onSerial: (d) => { log += new TextDecoder().decode(d); } });
      dial.setSensors({ ...SENSORS, humidity: i });
      dial.setPower({ usb: true });
      dial.touch = [50, 60];
      dial.advance(300); dial.setWake(true); dial.advance(100); dial.setWake(false); dial.advance(3500);
      check(id, log, dial.takeOutputs());
    });
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

function check(id, log, { draws, tones }) {
  if (EXPECTED[id]) assert.match(log, EXPECTED[id], id);
  if (id === "ecran") assert.ok(draws.some((d) => d[0] === "text" && d[1].trim() === "5"), id);
  if (id === "tactile") assert.ok(draws.some((d) => d[1] === 3 && d[2] === 50 && d[3] === 60), id);
  if (id === "buzzer") assert.deepEqual(tones.map((t) => t[0]), [1000, 4000]);
}
