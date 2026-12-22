// L'envoi vers une carte, contre le MicroPython officiel qui joue le rôle de la carte.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRepl } from "../src/micropython_repl.js";
import { loadMicroPython } from "../vendor/micropython/micropython.mjs";

async function fakeBoard() {
  const queue = [];
  let wake = () => {}, open = true, received = 0;
  const python = await loadMicroPython({ linebuffer: false, stdout: (data) => { queue.push(data.slice()); wake(); } });
  python.replInit();
  return {
    python,
    unplug() { open = false; wake(); },
    get received() { return received; },
    async write(data) { received += data.length; for (const byte of data) python.replProcessChar(byte); },
    async read() { while (!queue.length) { if (!open) return null; await new Promise((done) => { wake = done; }); } return queue.shift(); },
  };
}

test("un projet entier arrive sur la carte, s'exécute, et se relance après une modification", async () => {
  const board = await fakeBoard(), repl = createRepl(board);
  let out = "";
  const files = { "main.py": "import outils\nfrom lib2.son import nom\nprint(outils.f(), nom, open('d.csv').read())\n", "outils.py": "# 'é' \\ " + "x".repeat(1500) + "\ndef f():\n    return 'é'\n", "lib2/son.py": "nom = 'son'\n", "d.csv": "1;2", "tests/a.json": "{}", "LISEZMOI.md": "x" };
  await repl.run(files, { onOutput: (text) => { out += text; } });
  assert.equal(out.replaceAll("\r", ""), "é son 1;2\n");
  await repl.run({ ...files, "outils.py": "def f():\n    return 'neuf'\n" }, { onOutput: (text) => { out += text; } });
  assert.match(out, /neuf son/, "le module modifié est rechargé");
  assert.deepEqual(board.python.FS.readdir("/dial3d").sort(), [".", "..", "d.csv", "lib2", "main.py", "outils.py"]);
  assert.ok(!board.python.FS.analyzePath("/main.py").exists, "le main.py de la carte n'est pas touché");
  board.unplug();
});
test("une erreur du programme revient avec sa ligne", async () => {
  const board = await fakeBoard();
  await assert.rejects(createRepl(board).run({ "main.py": "x = 1\n1 / 0\n" }), (error) => error.fromProgram && /File "main.py", line 2[^]*ZeroDivisionError/.test(error.message));
  board.unplug();
});
test("« Arrêter » n'est pas présenté comme une erreur", async () => {
  // Carte dictée : l'interpréteur de test ne peut pas être interrompu en pleine boucle.
  const queue = [];
  let wake = () => {}, typed = "", running = false;
  const reply = (text) => { queue.push(new TextEncoder().encode(text)); wake(); };
  const port = {
    async write(data) {
      typed += new TextDecoder().decode(data);
      if (running && typed.includes("\x03")) { running = false; typed = ""; reply("\x04Traceback:\r\nKeyboardInterrupt: \r\n\x04>"); }
      else if (typed.endsWith("\x01")) { typed = ""; reply("raw REPL; CTRL-B to exit\r\n>"); }
      else if (typed.endsWith("\x04")) { running = typed.includes("exec(compile("); const size = typed.includes("os.stat"); typed = ""; reply(running ? "OKtic" : `OK${size ? "1" : ""}\x04\x04>`); }
    },
    async read() { while (!queue.length) await new Promise((done) => { wake = done; }); return queue.shift(); },
  };
  const repl = createRepl(port);
  await repl.run({ "main.py": "x" }, { onOutput: (text) => { if (text.includes("tic")) repl.stop(); } });
});
test("une carte muette ou débranchée donne un message, pas une attente sans fin", async () => {
  const silent = { write: async () => {}, read: () => new Promise(() => {}) };
  await assert.rejects(createRepl(silent).run({ "main.py": "" }), /ne répond pas/);
  await assert.rejects(createRepl({ write: async () => {}, read: async () => null }).run({ "main.py": "" }), /débranchée/);
});
