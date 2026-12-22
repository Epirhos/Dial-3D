// Point d'entrée : lit les données, crée la scène et affiche l'état.
import { createBench } from "./bench_ui.js";
import { createScene } from "./scene.js";
import { createAssembly } from "./assembly_logic.js";
import { createGuide } from "./guide_ui.js";
import { createShell } from "./shell.js";
import { createProgress } from "./progress.js";
import { createReview } from "./review_ui.js";
import { createExplorer } from "./ui.js";

const status = document.getElementById("status");

async function readJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} : erreur ${response.status}`);
  return response.json();
}

function readProgress() {
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  return read("dial.progress") ?? { results: read("dial.lessons") ?? {} }; // « dial.lessons » : version précédente
}

async function start() {
  const shell = createShell(), guide = document.getElementById("guide");
  createGuide(guide).catch((error) => { guide.textContent = `Guide illisible : ${error.message}.`; });
  const [data, lessons] = await Promise.all(["data/parts_data.json", "data/lessons.json"].map(readJson));
  document.getElementById("module-name").textContent = data.module.name;

  const view = createScene(document.getElementById("scene"));
  addEventListener("pagehide", (event) => { if (!event.persisted) view.dispose(); });

  const { source, missing, error } = await view.loadModel(data);
  let bench = null;
  const progress = createProgress(lessons, { saved: readProgress(), save: (state) => localStorage.setItem("dial.progress", JSON.stringify(state)) });
  const explorer = createExplorer(view, createAssembly(data.parts), data.parts, lessons, progress, {
    onTry(language, text, title) { shell.show("programmer"); bench?.load(language, text, title); },
    onProgress: () => review.refresh(),
  });
  const review = createReview(progress, lessons, { openLesson(id) { shell.show("explorer"); explorer.openLesson(id); } });
  bench = await createBench(view);
  const messages = source === "glb" ? [] : ["Modèle simplifié."];
  if (error) messages.push(`Le fichier ${data.module.model} n'a pas pu être lu.`);
  if (missing.length) messages.push(`Pièces absentes du modèle : ${missing.join(", ")}.`);
  status.textContent = messages.join(" ");
  status.classList.toggle("warning", Boolean(error || missing.length));
}

start().catch((error) => {
  console.error(error);
  status.textContent = `Démarrage impossible : ${error.message}`;
  status.classList.add("warning");
});
