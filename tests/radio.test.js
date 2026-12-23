// Plusieurs Dials, veille profonde, polices de M5GFX et liaison avec un logiciel du PC.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { FONTS } from "../bench/fonts.js";
import { DialRuntime } from "../bench/runtime.js";
import { drawText, textWidth } from "../bench/text.js";

const root = join(import.meta.dirname, ".."), output = mkdtempSync(join(tmpdir(), "radio-"));
const skip = existsSync(join(root, "tools/ziglang")) ? false : "compilateur absent (voir README.md)";
let module;
before(async () => {
  if (skip) return;
  const file = join(output, "radio.wasm");
  await promisify(execFile)("python", ["bench/build.py", "tests/firmware/radio_veille.cpp", file], { cwd: root });
  module = await WebAssembly.compile(readFileSync(file));
});
after(() => rmSync(output, { recursive: true, force: true }));

function table(count, power = { usb: true }) {
  const dials = [], logs = [];
  for (let n = 1; n <= count; n++) {
    logs.push("");
    dials.push(new DialRuntime(module, { number: n, onSerial: (d) => { logs[n - 1] += new TextDecoder().decode(d); }, onRadio: (p) => dials.forEach((d, i) => i !== n - 1 && d.receiveRadio(p)) }));
  }
  const run = (ms) => { for (let t = 0; t < ms; t += 10) dials.forEach((d) => d.advance(10)); };
  dials.forEach((d) => d.setPower({ usb: false, battery: false, ...power }));
  run(20);
  const first = logs.map((l) => l.trim());
  const say = (i, order) => { logs.fill(""); dials[i].send(order + "\n"); run(300); return logs.map((l) => l.trim()); };
  return { dials, first, run, say, logs };
}

test("ESP-NOW : diffusion, adresse seule, canal, et codes d'erreur d'Espressif", { skip }, () => {
  const { first, say } = table(3);
  assert.equal(first[0], "reveil=0 init=1 inconnu=1 bouton=1");
  assert.deepEqual(say(0, "tous 40"), ["recu", "de 01 : 40", "de 01 : 40"]);
  assert.deepEqual(say(1, "a 3"), ["", "recu", "de 02 : 7"]);
  assert.deepEqual(say(1, "a 9"), ["", "perdu", ""]);
  say(2, "canal 6");
  assert.deepEqual(say(0, "tous 41"), ["recu", "de 01 : 41", ""]);
});
test("veille profonde : réveil au toucher ou à l'heure, et coupure sur batterie sans maintien", { skip }, () => {
  const { dials: [dial], say, run, logs } = table(1);
  say(0, "dormir");
  assert.ok(!dial.on && dial.asleep);
  run(1000);
  assert.ok(dial.asleep, "rien ne l'a réveillé");
  dial.touch = [120, 120]; run(50); dial.touch = null;
  assert.ok(dial.on && logs[0].startsWith("reveil=2"), logs[0]);
  say(0, "dormir"); logs[0] = ""; run(60100);
  assert.ok(dial.on && logs[0].startsWith("reveil=4"), logs[0]);
  dial.reset();
  assert.equal(dial.wakeCause, 0);

  for (const [order, kept] of [["dormir", false], ["dormir garde", true]]) {
    const { dials: [battery], say: tell, run: wait } = table(1, { battery: true });
    battery.setWake(true); wait(100); battery.setWake(false);
    assert.ok(battery.on);
    tell(0, order);
    assert.equal(Boolean(battery.asleep), kept, order);
    battery.touch = [1, 1]; wait(50);
    assert.equal(battery.on, kept, order);
  }
});
test("les polices ont la taille de celles de M5GFX", { skip }, () => {
  assert.equal(table(1).say(0, "largeur")[0], "186 64 48");
});
test("numéros des polices : mêmes dans bench/fonts.js, M5Dial.h et M5.py", () => {
  const header = readFileSync(join(root, "bench/include/M5Dial.h"), "utf8"), python = readFileSync(join(root, "bench/micropython/M5.py"), "utf8");
  FONTS.forEach(({ name, height, line }, i) => assert.ok(header.includes(`${name}{${i}, ${height}, ${line}}`), name));
  for (const [, name, id, height, line] of python.matchAll(/^ {4}(\w+) = _Font\((\d+), (\d+), (\d+)\)/gm)) assert.deepEqual([FONTS[id].height, FONTS[id].line], [Number(height), Number(line)], name);
});
test("texte : dessin au point près, centrage et caractère absent", () => {
  const show = (id, text, datum = 0) => { const rects = []; drawText((x, y, w, h, ink) => ink && rects.push([x, y, w, h]), id, text, 0, 0, datum, 1, false); return rects; };
  assert.deepEqual(show(0, "-"), [[0, 3, 5, 1]]);
  assert.deepEqual(show(0, "-", 5), [[-3, -1, 5, 1]]);
  assert.deepEqual(show(1, "é"), [], "Font2 n'a pas les accents : la carte laisse un vide");
  assert.equal(textWidth(1, "é", 1), textWidth(1, " ", 1));
});

test("un logiciel du PC parle au Dial par la liaison, et la perd quand elle se ferme", async () => {
  const port = 8391, server = spawn("python", ["serve.py", String(port)], { cwd: root, stdio: ["ignore", "pipe", "ignore"] });
  try {
    await new Promise((done) => server.stdout.once("data", done));
    const call = async (action, body = {}) => (await fetch(`http://127.0.0.1:${port}/api/${action}`, { method: "POST", headers: { "X-Dial-Bench": "1" }, body: JSON.stringify(body) })).json();
    const { session, address } = await call("link-open");
    const tool = spawn("python", ["bench/serial_pipe.py", address.split(":").at(-1)], { cwd: root });
    let heard = "";
    tool.stdout.on("data", (d) => { heard += d; });
    const over = new Promise((done) => tool.on("exit", done));
    tool.stdin.write("bonjour\n");
    const messages = [];
    while (messages.length < 2) messages.push(...(await call("link-read", { session })).messages);
    assert.deepEqual(messages, ["+", Buffer.from("bonjour\n").toString("base64")]);
    assert.deepEqual(await call("link-write", { session, data: Buffer.from("salut\n").toString("base64") }), { ok: true });
    tool.stdin.end();
    await over;
    assert.equal(heard.trim(), "salut");
    assert.deepEqual((await call("link-read", { session })).messages, ["-"]);
    await call("link-close");
    await assert.rejects(promisify(execFile)("python", ["bench/serial_pipe.py", address.split(":").at(-1)], { cwd: root }), /attend aucun logiciel/);
  } finally { server.kill(); }
});
