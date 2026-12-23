// Règles de l'IDE sans la page : noms, import, .zip, erreurs, modèles de projet, C et C++ ensemble.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { MODULES } from "../bench/python_modules.js";
import { PythonDial, runPythonScenario } from "../bench/python_runtime.js";
import { runScenario } from "../bench/runtime.js";
import { explain, parseBuild, parseTraceback } from "../src/error_hints.js";
import { STARTS, arrangeImport, checkName, checkPath, cleanName, freeName, languageOf, languagesOf, looksLikeCpp, pythonFiles } from "../src/project_files.js";
import { readZip, writeZip } from "../src/zip.js";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const modules = Object.fromEntries(MODULES.map((name) => [name, read(`bench/micropython/${name}.py`)]));
const template = (language, label) => Object.fromEntries(Object.entries(STARTS[language][label]).map(([path, file]) => [path, read(`bench/templates/${file}`)]));
const FULL = { python: "Projet complet : modules, test, notice", cpp: "Projet complet : C et C++, test, notice" };
const noCompiler = !existsSync(join(root, "tools/ziglang")) && "compilateur absent";

async function compile(files) {
  const folder = mkdtempSync(join(tmpdir(), "projet é "));
  try {
    for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); }
    const messages = await promisify(execFile)("python", ["-X", "utf8", "bench/build.py", folder, join(folder, "x.wasm")], { cwd: root }).then(() => "", (error) => error.stdout);
    return { messages, module: messages ? null : await WebAssembly.compile(readFileSync(join(folder, "x.wasm"))) };
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

test("noms et chemins", () => {
  assert.equal(checkName("Météo 2") + checkPath("src/capteurs/lire.c"), "");
  for (const bad of ["", "../x", "nul", "corbeille", "a/b", "a".repeat(41)]) assert.ok(checkName(bad), bad);
  for (const bad of ["", "../x.c", "a//b.c", "x.exe", "nul.c", "a/CON/x.c", "x", ".x.c", "x .c/y.c ", "a/b/c/d/e/f/g.c"]) assert.ok(checkPath(bad), bad);
  assert.ok(checkName("jeu", ["Jeu"]) && checkPath("Main.py", ["main.py"]));
  assert.equal(freeName(cleanName("  Jeu*?.v2 "), ["jeu v2"]), "Jeu v2 2");
});

test("un .zip s'écrit et se relit, ici et avec Python", async () => {
  const files = { "src/main.cpp": "é\n", "LISEZMOI.md": "", "a b/c.txt": "x".repeat(5000) };
  const zip = writeZip(files);
  assert.deepEqual(Object.fromEntries(Object.entries(await readZip(zip)).map(([path, data]) => [path, new TextDecoder().decode(data)])), files);
  const folder = mkdtempSync(join(tmpdir(), "zip-")), path = join(folder, "a.zip");
  try {
    writeFileSync(path, zip);
    const code = "import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None and len(z.namelist())==3\nz=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED); z.writestr('d/é.py','print(1)\\n'*999); z.writestr('d/gros.txt','0'*30_000_000 if len(sys.argv)>2 else '')";
    execFileSync("python", ["-c", code, path]);
    assert.equal((await readZip(readFileSync(path)))["d/é.py"].length, 8991);
    writeFileSync(path, zip);
    execFileSync("python", ["-c", code, path, "bombe"]);
    await assert.rejects(readZip(readFileSync(path)), /trop gros/);
    await assert.rejects(readZip(new Uint8Array(50)), /illisible/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("import : Arduino, PlatformIO, Python, et C++ enregistré en .py", () => {
  const ino = arrangeImport({ "Jeu/Jeu.ino": "void setup(){}\r\nvoid loop(){}", "Jeu/son.h": "x", "Jeu/logo.png": null, "Jeu/.git/config": "y" }, "INI");
  assert.deepEqual(ino, { language: "cpp", files: { "src/son.h": "x", "src/main.cpp": "#include <Arduino.h>\nvoid setup(){}\nvoid loop(){}", "platformio.ini": "INI" }, skipped: ["logo.png"], outside: [] });
  const pio = { "src/main.cpp": "a", "lib/son/son.c": "b", "platformio.ini": "le mien" };
  assert.deepEqual(arrangeImport(pio, "INI").files, pio);
  assert.deepEqual(arrangeImport({ "essai.py": "print(1)" }), { language: "python", files: { "main.py": "print(1)" }, skipped: [], outside: [] });
  // Dépôt complet : le programme du Dial est dans un sous-dossier, à côté d'un logiciel pour PC.
  const depot = arrangeImport({ "jeu/README.md": "r", "jeu/pc/outil.py": "o", "jeu/firmware/platformio.ini": "p", "jeu/firmware/src/main.cpp": "a", "jeu/firmware/lib/core/table.h": "t", "jeu/firmware/test/Makefile": "m" }, "INI");
  assert.deepEqual(depot, { language: "cpp", files: { "platformio.ini": "p", "src/main.cpp": "a", "lib/core/table.h": "t" }, skipped: ["test/Makefile"], outside: ["README.md", "pc"] });
  assert.deepEqual(arrangeImport({ "main1.py": "// jeu\n#include <M5Dial.h>\n" }, "INI").files, { "src/main.cpp": "// jeu\n#include <M5Dial.h>\n", "platformio.ini": "INI" });
  assert.equal(arrangeImport({ "a.txt": "x" }).language, "");
  assert.ok(!arrangeImport({ "../../x.py": "x", "main.py": "y" }).files["../../x.py"]);
  assert.ok(looksLikeCpp("\n#include <M5Dial.h>") && !looksLikeCpp("# include dans un commentaire\nimport M5"));
});

test("le projet complet passe son propre test, en MicroPython et en C avec C++", { skip: noCompiler }, async () => {
  const scenario = JSON.parse(read("bench/templates/complet/compteur.json")), good = (list) => assert.ok(list.length === 5 && list.every((r) => r.ok), JSON.stringify(list));
  good(await runPythonScenario(template("python", FULL.python), modules, scenario));
  const { messages, module } = await compile(template("cpp", FULL.cpp));
  assert.equal(messages, "");
  good(runScenario(module, scenario));
});

test("un projet à deux langages : le même test juge les deux programmes", { skip: noCompiler }, async () => {
  const [label] = Object.keys(STARTS.both), files = template("both", label), scenario = JSON.parse(files["tests/compteur.json"]);
  assert.deepEqual(languagesOf(Object.keys(files), "python"), ["python", "cpp"]);
  const { messages, module } = await compile(files), forPython = pythonFiles(files);
  assert.equal(messages, "");
  for (const results of [runScenario(module, scenario), await runPythonScenario(forPython, modules, scenario)]) assert.ok(results.length === 5 && results.every((r) => r.ok), JSON.stringify(results));
  assert.deepEqual(Object.keys(forPython).sort(), ["LISEZMOI.md", "compteur.py", "main.py", "tests/compteur.json"]);
  assert.deepEqual(arrangeImport(files, "INI").files, files, "un export se réimporte à l'identique");
});
test("les langages d'un projet se lisent dans ses fichiers", () => {
  assert.deepEqual(languagesOf(["main.py", "lib/a.c"], "cpp"), ["python"]);
  assert.deepEqual(languagesOf(["src/jeu.cc", "extra_script.py"], "python"), ["cpp"]);
  assert.deepEqual(languagesOf(["notes.md"], "cpp"), ["cpp"]);
  assert.deepEqual(["a.PY", "b.h", "c.json", ""].map(languageOf), ["python", "cpp", null, null]);
});
test("chaque modèle C++ compile, et un .c peut utiliser les fonctions Arduino", { skip: noCompiler }, async () => {
  const labels = Object.keys(STARTS.cpp).filter((label) => label !== FULL.cpp);
  const all = [...labels.map((label) => template("cpp", label)), { "src/a.c": "#include <Arduino.h>\nvoid clignote(void) { pinMode(1, OUTPUT); digitalWrite(1, HIGH); delay(5); }\n", "src/main.cpp": "#include <M5Dial.h>\nextern \"C\" void clignote(void);\nvoid setup() { clignote(); }\nvoid loop() {}\n" }];
  for (const files of all) assert.equal((await compile(files)).messages, "", Object.keys(files).join());
});

test("une erreur du compilateur mène au bon fichier et reçoit une explication", { skip: noCompiler }, async () => {
  const files = template("cpp", FULL.cpp), broken = { ...files, "src/compteur.c": files["src/compteur.c"].replace("+ pas;", "+ pas") };
  const [first] = parseBuild((await compile(broken)).messages);
  assert.deepEqual([first.path, first.line, first.severity], ["src/compteur.c", 4, "error"]);
  assert.match(explain("cpp", first.message), /point-virgule/);
  const link = parseBuild((await compile({ "src/main.cpp": "void setup() {}\n" })).messages);
  assert.ok(link.some((p) => /Il manque la fonction loop/.test(explain("cpp", p.message))), JSON.stringify(link));
  assert.equal(parseBuild("src\\main.cpp:2:5: error: x", "src/")[0].path, "main.cpp");
});

test("MicroPython : modules, dossiers, fichiers de données, et erreur située dans un module", async () => {
  let log = "";
  const run = (files) => { log = ""; return new PythonDial({ modules, onSerial: (d) => { log += new TextDecoder().decode(d); } }).run(files); };
  assert.equal(await run({ "main.py": "from outils.calcul import double\nimport time\nprint(double(4), open('mesures.csv').read(), hasattr(time, 'sleep_ms'))", "outils/calcul.py": "def double(x):\n    return 2 * x\n", "mesures.csv": "1;2" }), null);
  assert.equal(log, "8 1;2 True\n");
  const files = { "main.py": "import outils\noutils.f()\n", "outils.py": "def f():\n    return 1 / 0\n" }, message = await run(files);
  assert.deepEqual(parseTraceback(message, Object.keys(files)), { path: "outils.py", line: 2, column: 1, severity: "error", message: "ZeroDivisionError: divide by zero" });
  assert.match(await run({ "autre.py": "" }), /main\.py/);
});
