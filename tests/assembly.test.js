import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createAssembly } from "../src/assembly_logic.js";

const { parts } = JSON.parse(readFileSync(new URL("../data/parts_data.json", import.meta.url), "utf8"));

test("le démontage puis le remontage guidés vont au bout sans blocage", () => {
  const a = createAssembly(parts), order = [];
  for (let id; (id = a.nextToRemove()); order.push(id)) assert.deepEqual(a.toggle(id), []);
  assert.equal(a.removedCount, 12);
  for (let id; (id = a.nextToMount()); ) { assert.equal(id, order.pop()); assert.deepEqual(a.toggle(id), []); }
  assert.equal(a.removedCount, 0);
});
test("une pièce bloquée ne bouge pas et nomme ce qui la retient", () => {
  const a = createAssembly(parts);
  assert.deepEqual(a.toggle("module_ecran"), ["facade", "vis_internes"]);
  assert.equal(a.isRemoved("module_ecran"), false);
  a.toggle("vis_bride"); a.toggle("bride");
  assert.deepEqual(a.toggle("vis_bride"), ["bride"]); // remettre les vis avant la bride est impossible
  assert.equal(a.isRemoved("vis_bride"), true);
});
