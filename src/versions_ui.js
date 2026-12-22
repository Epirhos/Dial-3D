// Versions d'un projet : garder l'état actuel, comparer, revenir en arrière.
import { callApi } from "./api.js";
import { ask, askForm } from "./shell.js";

const $ = (id) => document.getElementById(id);
const date = (id) => new Date(id.replace(/^(\S+) (\d\d)-(\d\d)-(\d\d).*/, "$1T$2:$3:$4")).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function createVersions(monaco, { project, textOf, save, onRestore }) {
  const dialog = $("versions-dialog");
  let compare = null, files = {}, chosen = "";

  function clearModels() {
    const models = compare?.getModel();
    compare?.setModel(null);
    models?.original.dispose();
    models?.modified.dispose();
  }
  function showFile() {
    const path = $("version-file").value, file = project().files.get(path);
    clearModels();
    const language = file?.model.getLanguageId() ?? "plaintext";
    compare.setModel({ original: monaco.editor.createModel(files[path] ?? "", language), modified: monaco.editor.createModel(file ? textOf(file) : "", language) });
  }
  async function choose(id) {
    chosen = id;
    for (const button of $("version-list").querySelectorAll("button")) button.toggleAttribute("aria-current", button.value === id);
    ({ files } = await callApi("version", { project: project().name, version: id }));
    const now = project().files, all = [...new Set([...Object.keys(files), ...now.keys()])].sort();
    const changed = all.filter((path) => files[path] !== (now.has(path) ? textOf(now.get(path)) : undefined));
    $("version-file").replaceChildren(...changed.map((path) => new Option(`${path}${files[path] === undefined ? " (ajouté depuis)" : now.has(path) ? "" : " (supprimé depuis)"}`, path)));
    $("version-summary").textContent = changed.length ? `${changed.length} fichier${changed.length > 1 ? "s" : ""} changé${changed.length > 1 ? "s" : ""} depuis. À gauche : cette version. À droite : maintenant.` : "Rien n'a changé depuis cette version.";
    $("version-file").hidden = $("version-compare").hidden = !changed.length;
    $("version-restore").disabled = !changed.length;
    if (changed.length) { compare ??= monaco.editor.createDiffEditor($("version-compare"), { readOnly: true, automaticLayout: true, renderSideBySide: innerWidth > 900, useInlineViewWhenSpaceIsLimited: false, minimap: { enabled: false }, scrollBeyondLastLine: false }); showFile(); } else clearModels();
  }
  async function refresh() {
    const { versions } = await callApi("versions", { project: project().name });
    $("version-list").replaceChildren(...versions.map(({ id, label }) => {
      const item = document.createElement("li"), button = Object.assign(document.createElement("button"), { type: "button", value: id });
      button.append(Object.assign(document.createElement("strong"), { textContent: label }), Object.assign(document.createElement("span"), { className: "muted", textContent: date(id) }));
      button.onclick = () => choose(id).catch(fail);
      item.append(button);
      return item;
    }));
    $("version-detail").hidden = !versions.length;
    $("version-empty").hidden = Boolean(versions.length);
    if (versions.length) await choose(versions[0].id);
  }
  const fail = (error) => { $("version-summary").textContent = `Action impossible : ${error.message}.`; };

  $("version-file").onchange = showFile;
  $("version-keep").onclick = async () => {
    const answer = await askForm({ title: "Garder une version", action: "Garder", fields: [{ id: "label", label: "Qu'est-ce qui marche dans cette version ?", value: "", check: (value) => (value ? "" : "Écris quelques mots pour la reconnaître.") }] });
    if (!answer) return;
    try { await save(); await callApi("keep", { project: project().name, label: answer.label }); await refresh(); } catch (error) { fail(error); }
  };
  $("version-restore").onclick = async () => {
    if (!(await ask("Revenir à cette version ?", "Ton travail actuel est d'abord gardé comme une version : tu pourras y revenir.", "Revenir à cette version", "Annuler"))) return;
    try { await save(); await callApi("restore", { project: project().name, version: chosen }); await onRestore(); await refresh(); } catch (error) { fail(error); }
  };
  $("version-close").onclick = () => dialog.close();
  dialog.addEventListener("close", clearModels);
  return { async show() { await save(); dialog.showModal(); await refresh(); } };
}
