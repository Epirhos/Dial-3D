// Le guide est lu par l'application et par GitHub : rien ne doit rester non affiché ou mener nulle part.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { parseGuide, parseInline } from "../src/guide_text.js";

const root = new URL("../", import.meta.url), source = readFileSync(new URL("GUIDE.md", root), "utf8"), blocks = parseGuide(source);
const texts = blocks.flatMap((b) => [...(b.kind === "code" ? [] : [b.text ?? []]), b.items ?? [], b.head ?? [], b.rows ?? []].flat(2));

test("les liens du guide mènent à un titre, et les images existent", () => {
  const ids = blocks.filter((b) => b.kind === "title").map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, "deux titres identiques");
  for (const { target } of texts.flatMap(parseInline).filter((p) => p.kind === "link")) assert.ok(target.startsWith("#") && ids.includes(target.slice(1)), target);
  const images = blocks.filter((b) => b.kind === "image");
  assert.ok(images.length >= 10);
  for (const { src, alt } of images) assert.ok(alt && existsSync(new URL(src, root)), src);
});
test("aucune mise en forme n'est laissée telle quelle", () => {
  for (const part of texts.flatMap(parseInline)) if (part.kind !== "code") assert.doesNotMatch(part.text, /\*\*|`|\]\(|^[|>#]|<img/, part.text);
  for (const { head, rows } of blocks.filter((b) => b.kind === "table")) for (const row of rows) assert.equal(row.length, head.length, row.join());
});
test("chaque bouton nommé dans la page est expliqué dans le guide", () => {
  const page = readFileSync(new URL("index.html", root), "utf8");
  const main = page.slice(page.indexOf('<section class="toolbar"'), page.indexOf('<dialog id="form-dialog"'));
  const names = [...main.matchAll(/<button[^>]*>([^<]{3,})<\/button>/g)].map((m) => m[1]).filter((name) => !["Fermer", "Envoyer", "Tout ranger", "Revenir au Dial"].includes(name));
  for (const name of names) assert.ok(source.includes(name), `« ${name} » manque dans GUIDE.md`);
});
