// Règles des projets : noms, chemins, modèles et import. Aucun accès à la page : ce module se teste seul.
const NAME = /^[\p{L}\p{N}][\p{L}\p{N}_ -]{0,39}$/u; // mêmes règles que bench/projects.py
const PART = /^[\p{L}\p{N}_][\p{L}\p{N}_ .-]{0,59}$/u;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d|corbeille)$/i;
const TEXT = /\.(c|cpp|cc|h|hpp|py|json|csv|txt|md|ini)$/i, CODE = /\.(c|cpp|cc|h|hpp)$/i, SKETCH = /\.ino$/i;
export const EXERCISES = { "@python": "Exercice MicroPython", "@cpp": "Exercice C / C++" };
export const LANGUAGES = { python: "MicroPython", cpp: "C / C++" };
const ARDUINO = "#include <Arduino.h>\n"; // Arduino IDE ajoute cette ligne sans la montrer

export const BOTH = "MicroPython et C / C++";
// Les langages d'un projet se lisent dans ses fichiers : pas de réglage à tenir à jour. « saved » sert quand il n'y a encore aucun programme.
export function languagesOf(paths, saved) {
  const found = [paths.includes("main.py") && "python", paths.some((path) => /^src\/.+\.(c|cpp|cc)$/i.test(path)) && "cpp"].filter(Boolean);
  return found.length ? found : [saved];
}
export const languageOf = (path) => (/\.py$/i.test(path) ? "python" : CODE.test(path) ? "cpp" : null);
// Fichiers utiles au programme MicroPython : ceux du C++ n'ont rien à faire sur la carte.
export const pythonFiles = (files) => Object.fromEntries(Object.entries(files).filter(([path]) => languageOf(path) !== "cpp" && path !== "platformio.ini"));
export const mainFile = (language) => (language === "python" ? "main.py" : "src/main.cpp");
export const looksLikeCpp = (text) => /^\s*#\s*include\s*[<"]/m.test(text);

// Renvoie la raison du refus, ou "".
export function checkName(name, taken = []) {
  if (!name) return "Donne un nom.";
  if (!NAME.test(name)) return "Utilise seulement des lettres, des chiffres, des espaces, _ ou -.";
  if (RESERVED.test(name)) return "Ce nom est réservé. Choisis-en un autre.";
  return taken.some((other) => other.toLowerCase() === name.toLowerCase()) ? "Ce nom est déjà pris." : "";
}
export function checkPath(path, taken = []) {
  const parts = path.split("/");
  if (!path) return "Donne un nom de fichier.";
  if (parts.length > 6) return "Il y a trop de dossiers.";
  if (!parts.every((part) => PART.test(part) && !/[ .]$/.test(part) && !RESERVED.test(part.split(".")[0].trim()))) return "Utilise des lettres, des chiffres, _, - et / pour un dossier.";
  if (!TEXT.test(path)) return "Termine par .c, .cpp, .h, .py, .json, .csv, .txt, .md ou .ini.";
  return taken.some((other) => other.toLowerCase() === path.toLowerCase()) ? "Ce fichier existe déjà." : "";
}
export function cleanName(text) {
  const name = text.normalize("NFC").replace(/[^\p{L}\p{N}_ -]+/gu, " ").replace(/\s+/g, " ").replace(/^[_ -]+/, "").slice(0, 36).trim();
  return checkName(name) ? "Mon projet" : name;
}
export function freeName(base, taken) {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    if (!used.has(name.toLowerCase())) return name;
  }
}

// Points de départ. Chaque valeur est un fichier de bench/templates/.
const CPP = { "platformio.ini": "platformio.ini" };
export const STARTS = {
  python: {
    "Projet vide": { "main.py": "vide.py" },
    "Projet complet : modules, test, notice": { "main.py": "complet/main.py", "compteur.py": "complet/compteur.py", "tests/compteur.json": "complet/compteur.json", "LISEZMOI.md": "complet/LISEZMOI.md" },
    "La bague (exemple M5Stack)": { "main.py": "bague_officiel.py" },
    "Les capteurs": { "main.py": "capteurs.py" },
  },
  cpp: {
    "Projet vide": { "src/main.cpp": "vide.cpp", ...CPP },
    "Projet complet : C et C++, test, notice": { "src/main.cpp": "complet/main.cpp", "src/compteur.c": "complet/compteur.c", "include/compteur.h": "complet/compteur.h", "tests/compteur.json": "complet/compteur.json", "LISEZMOI.md": "complet/LISEZMOI.md", ...CPP },
    "La bague": { "src/main.cpp": "bague.cpp", ...CPP },
    "Les capteurs": { "src/main.cpp": "capteurs.cpp", ...CPP },
  },
};
const COMPLETE = { python: "Projet complet : modules, test, notice", cpp: "Projet complet : C et C++, test, notice" };
STARTS.both = {
  "Le même compteur dans les deux langages": { ...STARTS.cpp[COMPLETE.cpp], ...STARTS.python[COMPLETE.python] },
  "Projet vide": { ...STARTS.cpp["Projet vide"], ...STARTS.python["Projet vide"] },
};

// Range des fichiers venus d'ailleurs (Arduino IDE, PlatformIO, dossier Python) dans un projet.
// « incoming » : chemin -> texte, ou null si le contenu n'est pas du texte.
export function arrangeImport(incoming, platformio = "") {
  let entries = Object.entries(incoming).map(([path, text]) => [path.normalize("NFC").replace(/^\/+/, ""), text]);
  const top = entries[0]?.[0].split("/")[0];
  if (entries.every(([path]) => path.startsWith(`${top}/`)) && !["src", "lib", "include"].includes(top)) entries = entries.map(([path, text]) => [path.slice(top.length + 1), text]);
  entries = entries.filter(([path]) => !path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX"));
  // Dépôt complet, avec par exemple un logiciel PC à côté : le programme du Dial est le dossier de platformio.ini.
  const base = entries.map(([path]) => path).filter((path) => path.endsWith("platformio.ini")).sort((a, b) => a.split("/").length - b.split("/").length)[0]?.slice(0, -"platformio.ini".length) ?? "";
  const outside = [...new Set(entries.filter(([path]) => !path.startsWith(base)).map(([path]) => path.split("/")[0]))];
  entries = entries.filter(([path]) => path.startsWith(base)).map(([path, text]) => [path.slice(base.length), text]);
  const usable = ([path, text]) => text !== null && (SKETCH.test(path) || !checkPath(path));
  const skipped = entries.filter((entry) => !usable(entry)).map(([path]) => path), files = {};
  const kept = entries.filter(usable).map(([path, text]) => [path, text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n")]);

  const onlyPython = kept.length === 1 && /\.py$/i.test(kept[0][0]);
  if (onlyPython && looksLikeCpp(kept[0][1])) kept[0][0] = "main.cpp"; // du C++ enregistré par erreur en .py
  const isCpp = kept.some(([path]) => CODE.test(path) || SKETCH.test(path));
  if (!isCpp) {
    if (!kept.some(([path]) => /\.py$/i.test(path))) return { language: "", files, skipped, outside };
    for (const [path, text] of kept) files[path] = text;
    if (onlyPython) return { language: "python", files: { "main.py": kept[0][1] }, skipped, outside };
    return { language: "python", files, skipped, outside };
  }
  const hasSource = kept.some(([path]) => path.startsWith("src/"));
  const sketches = kept.filter(([path]) => SKETCH.test(path)).sort((a, b) => /setup\s*\(/.test(b[1]) - /setup\s*\(/.test(a[1]));
  for (const [path, text] of kept) if (!SKETCH.test(path)) files[!hasSource && CODE.test(path) && !/^(lib|include)\//.test(path) ? `src/${path}` : path] = text;
  if (sketches.length) {
    const text = sketches.map(([, source]) => source).join("\n");
    files[files["src/main.cpp"] === undefined ? "src/main.cpp" : "src/croquis.cpp"] = (/#include\s*<Arduino\.h>/.test(text) ? "" : ARDUINO) + text;
  }
  const code = Object.keys(files).filter((path) => /^src\/[^/]+\.(cpp|cc)$/i.test(path));
  if (code.length === 1 && code[0] !== "src/main.cpp") { files["src/main.cpp"] = files[code[0]]; delete files[code[0]]; }
  files["platformio.ini"] ??= platformio;
  return { language: "cpp", files, skipped, outside };
}
