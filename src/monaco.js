// Charge l'éditeur Monaco depuis vendor/ et l'accorde à l'application.
const BASE = new URL("../vendor/monaco/vs", import.meta.url).href;
const SCHEMA = {
  type: "object", required: ["nom", "alimentation", "essais"], additionalProperties: false,
  properties: {
    nom: { type: "string", description: "Titre du test" },
    langage: { enum: ["python", "cpp"], description: "Seulement si le test ne concerne qu'un des deux programmes" },
    alimentation: { type: "object", required: ["usb", "batterie"], properties: { usb: { type: "boolean" }, batterie: { type: "boolean" } } },
    essais: { type: "array", items: {
      type: "object", required: ["action", "but"], additionalProperties: false,
      properties: {
        action: { enum: ["attendre", "tourner", "appuyer", "alimenter", "capteurs"], description: "Geste fait à ta place" },
        but: { type: "string", description: "Ce que l'essai vérifie" },
        ms: { type: "number", description: "Durée, en millisecondes. Obligatoire pour attendre et appuyer." },
        crans: { type: "integer", description: "Pour tourner. Positif : à droite." },
        texte: { type: "string", description: "Dernier texte écrit à l'écran" },
        son: { type: "boolean", description: "Vrai si un bip est attendu" },
        allume: { type: "boolean", description: "Le Dial doit être allumé ou éteint" },
        usb: { type: "boolean" }, batterie: { type: "boolean" },
        valeurs: { type: "object", description: "Pour capteurs : card, env, temperature, humidity, pressure, portB, level, motion" },
      },
    } },
  },
};

const addScript = (file) => new Promise((done, failed) => {
  document.head.append(Object.assign(document.createElement("script"), { src: `${BASE}/${file}`, onload: done, onerror: () => failed(new Error("l'éditeur n'a pas pu être chargé")) }));
});

export async function loadMonaco() {
  await addScript("nls/lang/fr.js"); // les textes français doivent être là avant l'éditeur
  await addScript("loader.js");
  const load = globalThis.require;
  load.config({ paths: { vs: BASE } });
  await new Promise((done, failed) => load(["vs/editor/editor.main"], done, failed));
  const { monaco } = globalThis;
  globalThis.MonacoEnvironment = { getWorker: (_, label) => new Worker(`${BASE}/assets/${label === "json" ? "json" : "editor"}.worker.js`) };

  const css = (name) => { const probe = document.createElement("i"); probe.style.color = `var(${name})`; document.body.append(probe); const [r, g, b] = getComputedStyle(probe).color.match(/[\d.]+/g); probe.remove(); return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`; };
  const query = matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const { theme } = document.documentElement.dataset, dark = theme ? theme === "dark" : query.matches;
    monaco.editor.defineTheme("dial", { base: dark ? "vs-dark" : "vs", inherit: true, rules: [], colors: { "editor.background": css("--surface"), "editorGutter.background": css("--well"), "editor.foreground": css("--ink"), "editorLineNumber.foreground": css("--muted") } });
    monaco.editor.setTheme("dial");
  }
  applyTheme();
  query.addEventListener("change", applyTheme);
  new MutationObserver(applyTheme).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  monaco.json.jsonDefaults.setDiagnosticsOptions({ validate: true, enableSchemaRequest: false, schemas: [{ uri: "projet://schema/test.json", fileMatch: ["tests/*.json"], schema: SCHEMA }] });
  return monaco;
}
