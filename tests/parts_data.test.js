// Cohérence de data/parts_data.json. Lancer : node --test tests/parts_data.test.js
// Aucune installation : le lanceur de tests est inclus dans Node.js.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const data = JSON.parse(readFileSync(new URL("../data/parts_data.json", import.meta.url), "utf8"));
const byId = new Map(data.parts.map((part) => [part.id, part]));
const removable = data.parts.filter((part) => part.attached_to === null);

test("chaque pièce est complète, avec un identifiant et un nœud 3D uniques", () => {
  assert.equal(byId.size, data.parts.length);
  assert.equal(new Set(data.parts.map((part) => part.mesh)).size, data.parts.length);
  for (const part of data.parts) {
    assert.ok(part.name && part.role, part.id);
    assert.ok(["front", "back"].includes(part.seen_from), part.id);
    assert.ok(part.explode.length === 3 && part.explode.every(Number.isFinite), part.id);
  }
});

test("une pièce solidaire suit une pièce démontable et n'a ni étape ni dépendance", () => {
  for (const part of data.parts.filter((p) => p.attached_to !== null)) {
    assert.equal(byId.get(part.attached_to)?.attached_to, null, part.id);
    assert.equal(part.step, null, part.id);
    assert.deepEqual(part.depends_on, [], part.id);
  }
});

test("les étapes se suivent de 1 à n", () => {
  assert.deepEqual(removable.map((part) => part.step).sort((a, b) => a - b), removable.map((_, i) => i + 1));
});

// Une dépendance toujours plus tôt dans l'ordre conseillé : cela exclut aussi tout cycle.
test("l'ordre conseillé respecte depends_on", () => {
  for (const part of removable)
    for (const id of part.depends_on) {
      assert.ok(byId.has(id), `${part.id} dépend de ${id}, qui n'existe pas`);
      assert.ok(byId.get(id).step < part.step, `${part.id} (étape ${part.step}) dépend de ${id}`);
    }
});

test("aucun fichier du projet ne pointe vers internet", () => {
  for (const file of ["index.html", "src/main.js", "src/scene.js", "src/fallback_model.js", "src/style.css", "src/ui.js", "src/lessons_ui.js", "src/diagram.js", "src/api.js", "src/guide_text.js", "src/guide_ui.js", "src/board_ui.js", "src/micropython_repl.js", "src/zip.js", "src/project_files.js", "src/error_hints.js", "src/language_help.js", "src/monaco.js", "src/versions_ui.js", "src/progress.js", "src/question_ui.js", "src/review_ui.js", "src/shell.js", "src/sensors_ui.js", "src/dial_control.js", "src/assembly_logic.js", "bench/sensors.js", "src/bench_ui.js", "src/code_editor.js", "bench/python_runtime.js", "bench/python_worker.js", "src/dial_screen.js", "src/dials.js", "src/pc_link_ui.js", "bench/text.js", "bench/runtime.js", "bench/worker.js"])
    assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace("http://www.w3.org/2000/svg", ""), /(https?:)?\/\/[a-z0-9-]+\.[a-z]/i, file);
});
