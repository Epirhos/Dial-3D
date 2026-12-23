// Atelier de code : projet ouvert, fichiers, onglets, enregistrement et versions.
import { callApi, readText } from "./api.js";
import { createLanguageHelp } from "./language_help.js";
import { loadMonaco } from "./monaco.js";
import { BOTH, EXERCISES, LANGUAGES, STARTS, arrangeImport, checkName, checkPath, cleanName, freeName, languageOf, languagesOf, looksLikeCpp, mainFile } from "./project_files.js";
import { ask, askForm } from "./shell.js";
import { createVersions } from "./versions_ui.js";
import { readZip, writeZip } from "./zip.js";

const $ = (id) => document.getElementById(id);
const el = (tag, className = "", text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
const SAVE_DELAY_MS = 700, HELP_DELAY_MS = 400, MAX_IMPORT = 8e6;
const BUILD = "compilation"; // erreurs trouvées en lançant, distinctes de l'aide pendant la frappe
const START_FOLDERS = ["src", "include", "lib"];

export async function createEditor({ onOpen, onProgram, onRun, onError, onProblems }) {
  const monaco = await loadMonaco();
  const code = monaco.editor.create($("code"), {
    model: null, theme: "dial", automaticLayout: true, minimap: { enabled: false }, fontFamily: '"Cascadia Mono", Consolas, monospace', fontSize: 14, fontLigatures: false,
    scrollBeyondLastLine: false, mouseWheelZoom: true, fixedOverflowWidgets: true, padding: { top: 10 }, stickyScroll: { enabled: false }, tabSize: 2,
    accessibilityHelpUrl: "", ariaLabel: "Programme. Échap puis Tab pour quitter l'éditeur.",
  });
  let project = null; // { name, language : programme choisi, languages, kind, files: Map(chemin -> { model, saved, view }) }
  let projects = [], tabs = [], active = "", library = null; // library : fichier de librairie, en lecture seule
  let timer = 0, saving = null, helpTimer = 0;

  const paths = () => [...project.files.keys()];
  const textOf = (file) => file.model.getValue(monaco.editor.EndOfLinePreference.LF);
  const isDirty = (file) => textOf(file) !== file.saved;
  const anyDirty = () => project && [...project.files.values()].some(isDirty);
  const showSaved = (failed = false) => { $("save-state").textContent = failed ? "Non enregistré" : anyDirty() ? "Enregistrement…" : "Enregistré"; };

  // ---------- Aide pendant la frappe ----------
  const status = {}, showStatus = () => { $("help-state").textContent = [...new Set(Object.values(status))].filter(Boolean).join(". "); };
  const helpers = Object.keys(LANGUAGES).map((language) => [language, createLanguageHelp(monaco, language, { onStatus: (text) => { status[language] = text; showStatus(); }, onLibrary: openLibrary })]);
  const help = {
    stop() { for (const [language, helper] of helpers) { helper.stop(); status[language] = ""; } showStatus(); },
    opened: (path, model) => helpers.forEach(([, helper]) => helper.opened(path, model)),
    changed: (path, model) => helpers.forEach(([, helper]) => helper.changed(path, model)),
  };
  function restartHelp() {
    clearTimeout(helpTimer);
    if (!project) return;
    const { name, languages, kind, files } = project;
    helpTimer = setTimeout(() => {
      help.stop();
      for (const [language, helper] of helpers) if (languages.includes(language)) helper.start({ name, kind, models: () => [...files].map(([path, { model }]) => ({ path, model })) }).catch(() => { status[language] = "Aide indisponible"; showStatus(); });
    }, HELP_DELAY_MS);
  }
  // Les fichiers du simulateur se lisent : l'étudiant voit ce que fait vraiment une fonction.
  async function openLibrary(uri) {
    const path = uri.match(/\/(bench\/include\/[\w.]+)$/)?.[1] ?? uri.match(/^file:\/\/\/projet\/([\w.]+\.py)$/)?.[1]?.replace(/^/, "bench/micropython/");
    if (!path) return null;
    const key = monaco.Uri.from({ scheme: "librairie", path: `/${path.split("/").at(-1)}` });
    return monaco.editor.getModel(key) ?? monaco.editor.createModel(await readText(path), path.endsWith(".py") ? "python" : "cpp", key);
  }
  monaco.editor.registerEditorOpener({
    openCodeEditor(_, uri, where) {
      const at = where && "startLineNumber" in where ? [where.startLineNumber, where.startColumn] : where ? [where.lineNumber, where.column] : [1, 1];
      if (uri.scheme === "librairie") { library = monaco.editor.getModel(uri); show(""); place(...at); return true; }
      if (uri.scheme !== "projet") return false;
      goTo(uri.path.slice(1), ...at);
      return true;
    },
  });

  // ---------- Fichiers ouverts ----------
  function addFile(path, text) {
    const uri = monaco.Uri.from({ scheme: "projet", path: `/${path}` });
    const language = { py: "python", c: "c", json: "json", md: "markdown", ini: "ini" }[path.split(".").at(-1).toLowerCase()] ?? (/\.(cpp|cc|h|hpp)$/i.test(path) ? "cpp" : "plaintext");
    const model = monaco.editor.createModel(text, language, uri), file = { model, saved: text, view: null };
    model.setEOL(monaco.editor.EndOfLineSequence.LF);
    model.updateOptions({ tabSize: language === "python" ? 4 : 2, insertSpaces: true });
    model.onDidChangeContent(() => {
      help.changed(pathOf(file), model);
      monaco.editor.setModelMarkers(model, BUILD, []);
      showSaved();
      clearTimeout(timer);
      timer = setTimeout(() => save().catch(onError), SAVE_DELAY_MS);
    });
    project.files.set(path, file);
    return file;
  }
  const pathOf = (file) => [...project.files].find(([, other]) => other === file)?.[0];
  function dropFile(path) {
    const { model } = project.files.get(path);
    monaco.editor.setModelMarkers(model, BUILD, []); // Monaco garderait les erreurs d'un fichier fermé
    model.dispose();
    project.files.delete(path);
    tabs = tabs.filter((tab) => tab !== path);
  }
  function show(path) {
    if (active && project.files.has(active)) project.files.get(active).view = code.saveViewState();
    active = path;
    if (path) library = null;
    if (path && !tabs.includes(path)) tabs.push(path);
    const file = project.files.get(path);
    code.updateOptions({ readOnly: !file });
    code.setModel(file?.model ?? library);
    if (file) { code.restoreViewState(file.view); help.opened(path, file.model); }
    $("empty-editor").hidden = Boolean(file || library);
    project.languages = project.name in EXERCISES ? [project.language] : languagesOf(paths(), project.language);
    choose(languageOf(path));
    drawTabs();
    drawFiles();
    localStorage.setItem(`dial.tabs.${project.name}`, JSON.stringify({ tabs, active }));
  }
  // « Lancer » suit le fichier regardé : on n'exécute jamais un autre programme que celui qu'on a sous les yeux.
  function choose(wanted) {
    const { languages, language } = project;
    project.language = languages.includes(wanted) ? wanted : languages.includes(language) ? language : languages[0];
    const both = languages.length > 1;
    $("project-language").textContent = both ? "Fichiers" : LANGUAGES[project.language];
    $("program-choice").hidden = !both;
    $("program").value = project.language;
    $("add-language").hidden = both || project.name in EXERCISES;
    $("add-language").textContent = `Ajouter un programme ${LANGUAGES[otherLanguage()]}`;
    if (project.language !== language) onProgram();
  }
  const otherLanguage = () => (project.language === "python" ? "cpp" : "python");
  $("program").replaceChildren(...Object.entries(LANGUAGES).map(([id, label]) => new Option(label, id)));
  $("program").onchange = () => {
    const wanted = $("program").value, main = mainFile(wanted);
    show(project.files.has(main) ? main : paths().find((path) => languageOf(path) === wanted));
  };
  const place = (line, column) => { code.setPosition({ lineNumber: line, column }); code.revealLineInCenter(line); code.focus(); };
  function goTo(path, line = 1, column = 1) { if (project.files.has(path)) { show(path); place(line, column); } }

  function drawTabs() {
    const short = (path) => { const name = path.split("/").at(-1); return tabs.filter((tab) => tab.split("/").at(-1) === name).length > 1 ? path : name; };
    $("tabs").replaceChildren(...tabs.map((path) => {
      const tab = el("div", "tab"), open = el("button", "", short(path)), close = el("button", "close", "×");
      open.type = close.type = "button";
      open.title = path;
      open.onclick = () => show(path);
      close.setAttribute("aria-label", `Fermer l'onglet ${path}`);
      close.onclick = () => { const at = tabs.indexOf(path); tabs.splice(at, 1); show(path === active ? tabs[Math.min(at, tabs.length - 1)] ?? "" : active); };
      if (path === active) open.setAttribute("aria-current", "true");
      tab.append(open, close);
      return tab;
    }), ...(library && !active ? [Object.assign(el("div", "tab"), { innerHTML: "" })].map((tab) => { const name = el("button", "", `${library.uri.path.slice(1)} (lecture seule)`); name.setAttribute("aria-current", "true"); tab.append(name); return tab; }) : []));
  }
  function drawFiles() {
    const list = $("file-list"), errors = new Set(monaco.editor.getModelMarkers({}).filter((m) => m.severity === monaco.MarkerSeverity.Error && m.resource.scheme === "projet").map((m) => m.resource.path.slice(1)));
    const folders = new Map([["", list]]);
    list.replaceChildren();
    const sorted = paths().sort((a, b) => (a.includes("/") === b.includes("/") ? a.localeCompare(b, "fr") : a.includes("/") ? -1 : 1));
    const folder = (path) => {
      if (folders.has(path)) return folders.get(path);
      const parent = folder(path.split("/").slice(0, -1).join("/")), item = el("li"), inner = el("ul");
      item.append(el("span", "folder", path.split("/").at(-1)), inner);
      parent.append(item);
      folders.set(path, inner);
      return inner;
    };
    for (const path of sorted) {
      const parts = path.split("/"), item = el("li", "file"), open = el("button", "", parts.pop()), more = el("button", "more", "⋯");
      open.type = more.type = "button";
      open.title = path;
      if (errors.has(path)) { open.classList.add("bad"); open.setAttribute("aria-label", `${path}, contient une erreur`); }
      if (path === active) open.setAttribute("aria-current", "true");
      open.onclick = () => show(path);
      more.setAttribute("aria-label", `Actions pour ${path}`);
      more.onclick = () => fileActions(path);
      item.append(open, more);
      folder(parts.join("/")).append(item);
    }
  }
  function problems() {
    const kinds = { [monaco.MarkerSeverity.Error]: "error", [monaco.MarkerSeverity.Warning]: "warning" }, seen = new Set();
    return monaco.editor.getModelMarkers({}).filter((m) => m.resource.scheme === "projet" && kinds[m.severity])
      .map((m) => ({ path: m.resource.path.slice(1), line: m.startLineNumber, column: m.startColumn, severity: kinds[m.severity], message: m.message }))
      .filter((m) => { const key = `${m.path}:${m.line}:${m.message.split("\n")[0]}`; return !seen.has(key) && seen.add(key); }) // la même erreur vient parfois des deux analyses
      .sort((a, b) => (a.severity === b.severity ? a.path.localeCompare(b.path) || a.line - b.line : a.severity === "error" ? -1 : 1));
  }
  monaco.editor.onDidChangeMarkers(() => { if (project) { drawFiles(); onProblems(problems()); } });

  // ---------- Enregistrement ----------
  // Un seul enregistrement à la fois : les suivants attendent.
  function save() {
    clearTimeout(timer);
    saving = (saving ?? Promise.resolve()).catch(() => {}).then(write);
    return saving;
  }
  async function write() {
    const { name, files } = project;
    try {
      for (const [path, file] of files) {
        while (isDirty(file)) {
          const text = textOf(file), answer = await callApi("save", { project: name, path, text, before: file.saved });
          if (answer.ok) { file.saved = text; break; }
          if (answer.disk === undefined) throw new Error("l'enregistrement a échoué");
          // Le fichier a changé ailleurs, par exemple dans VS Code : on ne l'écrase jamais sans demander.
          const mine = await ask(`« ${path} » a changé ailleurs`, "Il a été modifié dans un autre logiciel, par exemple VS Code. Quelle version garder ?", "Celle affichée ici", "Celle du fichier");
          file.saved = answer.disk;
          if (!mine) file.model.setValue(answer.disk);
        }
      }
    } catch (error) { showSaved(true); throw error; }
    showSaved();
  }
  // Reprend ce qui a changé sur le disque, sans toucher à une modification en cours.
  async function reload() {
    const mine = project, disk = await callApi("open", { project: mine.name });
    if (mine !== project) return;
    let moved = false;
    for (const [path, file] of [...mine.files]) {
      if (disk.files[path] === undefined) { if (!isDirty(file)) { dropFile(path); moved = true; } }
      else if (disk.files[path] !== file.saved && !isDirty(file)) { file.saved = disk.files[path]; file.model.setValue(file.saved); }
    }
    for (const [path, text] of Object.entries(disk.files)) if (!mine.files.has(path)) { addFile(path, text); moved = true; }
    if (moved) { show(mine.files.has(active) ? active : tabs.at(-1) ?? ""); restartHelp(); }
    clearTimeout(timer);
    showSaved();
    onOpen(project, false);
  }

  // ---------- Projets ----------
  const refreshList = async () => { ({ projects } = await callApi("projects")); };
  const names = () => projects.map((p) => p.name);
  async function open(name) {
    const { language, kind, files, skipped } = await callApi("open", { project: name });
    help.stop();
    if (project) for (const path of paths()) dropFile(path);
    monaco.editor.getModels().filter((m) => m.uri.scheme === "librairie").forEach((m) => m.dispose());
    project = { name, language, languages: [language], kind, files: new Map() };
    [tabs, active, library] = [[], "", null];
    for (const [path, text] of Object.entries(files)) addFile(path, text);
    let last = {};
    try { last = JSON.parse(localStorage.getItem(`dial.tabs.${name}`)) ?? {}; } catch { /* réglage illisible : on l'ignore */ }
    tabs = (last.tabs ?? []).filter((path) => project.files.has(path));
    const first = [last.active, mainFile(language), "main.cpp", tabs[0], ...paths()].find((path) => project.files.has(path));
    show(first ?? "");
    localStorage.setItem("dial.project", name);
    drawProjects();
    $("rename-project").disabled = $("delete-project").disabled = name in EXERCISES;
    showSaved();
    onOpen(project, true);
    if (skipped.length) $("help-state").textContent = `${skipped.length} fichier(s) non affiché(s)`;
    restartHelp();
  }
  function drawProjects() {
    const group = (label, options) => { const g = document.createElement("optgroup"); g.label = label; g.append(...options); return g; };
    const option = (p) => new Option(p.name, p.name), of = (kind) => projects.filter((p) => p.kind === kind).map(option);
    const mine = of("personnel");
    $("project").replaceChildren(group("Cours", [...Object.entries(EXERCISES).map(([id, label]) => new Option(label, id)), ...of("cours")]), ...(mine.length ? [group("Mes projets", mine)] : []));
    $("project").value = project.name;
  }
  async function create(name, language, kind, files) {
    if (project) await save();
    if (!(await callApi("create", { project: name, language, kind, files: JSON.stringify(files) })).ok) throw new Error("ce nom est déjà pris");
    await refreshList();
    await open(name);
  }
  const readStart = async (start) => Object.fromEntries(await Promise.all(Object.entries(start).map(async ([path, file]) => [path, await readText(`bench/templates/${file}`)])));

  const act = (action) => async () => { $("project-menu").hidePopover(); try { await action(); } catch (error) { onError(error); } };
  $("project").onchange = act(async () => {
    const wanted = $("project").value;
    try { await save(); await open(wanted); } finally { $("project").value = project.name; }
  });
  $("new-project").onclick = act(async () => {
    await refreshList();
    const answer = await askForm({
      title: "Nouveau projet", action: "Créer",
      fields: [
        { id: "name", label: "Nom", value: freeName("Mon projet", names()), check: (value) => checkName(value, names()) },
        { id: "language", label: "Langage", options: { ...LANGUAGES, both: BOTH }, value: project.language },
        { id: "kind", label: "Usage", options: { personnel: "Personnel ou entreprise", cours: "Cours" }, value: "personnel" },
        { id: "start", label: "Partir de", options: ({ language }) => Object.fromEntries(Object.keys(STARTS[language]).map((label) => [label, label])) },
      ],
    });
    if (answer) await create(answer.name, answer.language === "both" ? "python" : answer.language, answer.kind, await readStart(STARTS[answer.language][answer.start]));
  });
  $("add-language").onclick = act(async () => {
    const language = otherLanguage(), files = await readStart(STARTS[language]["Projet vide"]), main = mainFile(language);
    for (const [path, text] of Object.entries(files)) if (!project.files.has(path)) await addNew(path, text);
    show(main);
  });
  $("rename-project").onclick = act(async () => {
    await refreshList();
    const { name } = project, others = names().filter((other) => other !== name);
    const answer = await askForm({ title: "Renommer le projet", action: "Renommer", fields: [{ id: "name", label: "Nom", value: name, check: (value) => checkName(value, others) }] });
    if (!answer || answer.name === name) return;
    await save();
    help.stop(); // clangd garde le dossier ouvert
    if (!(await callApi("rename", { project: name, to: answer.name })).ok) throw new Error("ce nom est déjà pris");
    localStorage.setItem(`dial.tabs.${answer.name}`, localStorage.getItem(`dial.tabs.${name}`));
    await refreshList();
    await open(answer.name);
  });
  $("delete-project").onclick = act(async () => {
    const { name, language } = project;
    if (!(await ask(`Supprimer « ${name} » ?`, "Le projet va dans le dossier « projets/corbeille ». Tu pourras l'y reprendre.", "Supprimer", "Garder"))) return;
    await save();
    help.stop();
    await callApi("delete", { project: name });
    localStorage.removeItem(`dial.tabs.${name}`);
    await refreshList();
    await open(`@${language}`);
  });
  $("export-project").onclick = act(async () => {
    await save();
    const files = Object.fromEntries([...project.files].map(([path, file]) => [path, textOf(file)]));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([writeZip(files)], { type: "application/zip" }));
    link.download = `${EXERCISES[project.name]?.replaceAll("/", "-") ?? project.name}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  });
  $("import-project").onclick = act(async () => $("import-file").click());
  $("import-file").onchange = act(async () => {
    const chosen = [...$("import-file").files];
    $("import-file").value = "";
    if (!chosen.length) return;
    if (chosen.reduce((sum, file) => sum + file.size, 0) > MAX_IMPORT) throw new Error("ces fichiers sont trop gros");
    const strict = new TextDecoder("utf-8", { fatal: true }), incoming = {};
    const add = (path, bytes) => { try { incoming[path] = strict.decode(bytes); } catch { incoming[path] = null; } };
    for (const file of chosen) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (/\.zip$/i.test(file.name)) for (const [path, data] of Object.entries(await readZip(bytes))) add(path, data);
      else add(file.name, bytes);
    }
    const { language, files, skipped, outside } = arrangeImport(incoming, await readText("bench/templates/platformio.ini"));
    if (!language) throw new Error("aucun programme C, C++ ou Python dans ces fichiers");
    await refreshList();
    await create(freeName(cleanName(chosen[0].name.replace(/\.[^.]+$/, "")), names()), language, "personnel", files);
    const few = (list) => `${list.slice(0, 8).join(", ")}${list.length > 8 ? "…" : ""}`, notes = [];
    if (outside.length) notes.push(`Seul le programme du Dial est importé. Laissés de côté : ${few(outside)}.`);
    if (skipped.length) notes.push(`Ces fichiers ne sont pas des textes acceptés : ${few(skipped)}.`);
    if (notes.length) await ask("Projet importé", notes.join(" "), "D'accord", "Fermer");
  });

  // ---------- Fichiers du projet ----------
  $("new-file").onclick = act(async () => {
    const cpp = project.language === "cpp", folder = active.includes("/") ? active.split("/").slice(0, -1).join("/") : "";
    const base = cpp && project.files.has("src/main.cpp") && !START_FOLDERS.includes(folder.split("/")[0]) ? "src" : folder;
    const answer = await askForm({
      title: "Nouveau fichier", action: "Créer", note: cpp ? "Un fichier .c contient du C, un .cpp du C++. Les en-têtes finissent par .h." : "Utilise-le ensuite avec import, sans écrire .py.",
      fields: [{ id: "path", label: "Nom", value: `${base ? `${base}/` : ""}${cpp ? "module.cpp" : "module.py"}`, check: (value) => checkPath(value, paths()) }],
    });
    if (answer) await addNew(answer.path, "");
  });
  async function addNew(path, text) {
    if (!(await callApi("save", { project: project.name, path, text })).ok) throw new Error("ce fichier existe déjà");
    addFile(path, text);
    show(path);
    onOpen(project, false);
    restartHelp();
    code.focus();
  }
  async function fileActions(path) {
    const others = paths().filter((other) => other !== path);
    const answer = await askForm({ title: path, action: "Renommer", extra: "Supprimer", fields: [{ id: "path", label: "Nouveau nom", value: path, check: (value) => checkPath(value, others) }] });
    try {
      if (!answer || (!answer.extra && answer.path === path)) return;
      await save();
      const file = project.files.get(path);
      if (answer.extra) {
        if (!(await ask(`Supprimer « ${path} » ?`, "Le fichier va dans la corbeille du projet, le dossier « .dial/corbeille ».", "Supprimer", "Garder"))) return;
        await callApi("remove", { project: project.name, path });
        dropFile(path);
        show(project.files.has(active) ? active : tabs.at(-1) ?? "");
      } else {
        if (!(await callApi("move", { project: project.name, path, to: answer.path })).ok) throw new Error("ce fichier existe déjà");
        const text = textOf(file), at = tabs.indexOf(path), wasActive = active === path;
        dropFile(path);
        addFile(answer.path, text);
        if (at >= 0) tabs.splice(at, 0, answer.path);
        show(wasActive ? answer.path : active);
      }
      onOpen(project, false);
      restartHelp();
    } catch (error) { onError(error); }
  }
  $("toggle-files").onclick = () => {
    const hidden = $("programmer").classList.toggle("no-files");
    $("toggle-files").setAttribute("aria-pressed", !hidden);
    localStorage.setItem("dial.files", hidden ? "0" : "1");
  };
  if (localStorage.getItem("dial.files") === "0") $("toggle-files").click();

  const versions = createVersions(monaco, { project: () => project, textOf, save, async onRestore() { await reload(); restartHelp(); } });
  $("show-versions").onclick = act(versions.show);

  // ---------- Clavier ----------
  code.addAction({ id: "dial.run", label: "Lancer le programme", keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter], run: () => { onRun(); } });
  // Échap puis Tab quitte l'éditeur : le clavier n'y reste jamais piégé.
  code.addCommand(monaco.KeyCode.Escape, () => code.updateOptions({ tabFocusMode: true }), "!suggestWidgetVisible && !findWidgetVisible && !parameterHintsVisible && !inSnippetMode && !renameInputVisible && !editorHasSelection");
  code.onKeyDown((e) => { if (e.keyCode !== monaco.KeyCode.Tab && e.keyCode !== monaco.KeyCode.Escape && e.keyCode !== monaco.KeyCode.Shift) code.updateOptions({ tabFocusMode: false }); });
  code.onDidBlurEditorText(() => code.updateOptions({ tabFocusMode: false }));
  $("programmer").addEventListener("keydown", (e) => {
    if (!e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" && !code.hasTextFocus()) { e.preventDefault(); onRun(); }
    if (e.key.toLowerCase() === "s") { e.preventDefault(); save().catch(onError); }
  });
  addEventListener("beforeunload", (e) => { if (anyDirty()) e.preventDefault(); });
  addEventListener("focus", () => { if (!document.querySelector("dialog[open]")) save().then(reload).catch(onError); });

  await refreshList();
  const last = localStorage.getItem("dial.project"), before = localStorage.getItem("dial.language");
  await open(last in EXERCISES || names().includes(last) ? last : before === "cpp" ? "@cpp" : "@python");

  return {
    save, goTo, addNew,
    get project() { return { ...project, id: project.name, isExercise: project.name in EXERCISES }; },
    texts: () => Object.fromEntries([...project.files].map(([path, file]) => [path, textOf(file)])),
    // Erreurs trouvées en lançant le programme. Elles s'effacent dès que le fichier change.
    setProblems(list) {
      for (const [path, { model }] of project.files) {
        monaco.editor.setModelMarkers(model, BUILD, list.filter((p) => p.path === path && p.line).map((p) => {
          const line = Math.min(p.line, model.getLineCount()), word = model.getWordAtPosition({ lineNumber: line, column: p.column });
          return { message: p.message, severity: p.severity === "error" ? 8 : 4, startLineNumber: line, endLineNumber: line, startColumn: word?.startColumn ?? p.column, endColumn: word?.endColumn ?? model.getLineMaxColumn(line) };
        }));
      }
    },
    // Programme venu d'un cours : un nouveau projet, ou le même s'il n'a pas changé.
    async load(language, text, title) {
      try {
        await save();
        await refreshList();
        const base = cleanName(title), main = mainFile(language);
        for (const { name } of projects) if (name === base || name.startsWith(`${base} `)) if ((await callApi("open", { project: name })).files[main] === text) { await open(name); return; }
        const files = language === "cpp" ? { [main]: text, "platformio.ini": await readText("bench/templates/platformio.ini") } : { [main]: text };
        await create(freeName(base, names()), language, "cours", files);
      } catch (error) { onError(error); }
    },
    // Du C++ collé dans un projet MicroPython : on propose le bon type de projet. Renvoie vrai si le projet a changé.
    async offerCpp() {
      const text = project.files.get("main.py") && textOf(project.files.get("main.py"));
      if (project.language !== "python" || !text || !looksLikeCpp(text)) return false;
      if (!(await ask("Ce programme est en C++", "Il commence par #include, que MicroPython ne connaît pas. En faire un projet C / C++ ? Ton fichier actuel reste en place.", "Créer le projet C / C++", "Non"))) return false;
      await refreshList();
      await create(freeName(cleanName(`${EXERCISES[project.name] ? "Mon programme" : project.name} C`), names()), "cpp", "personnel", { "src/main.cpp": text, "platformio.ini": await readText("bench/templates/platformio.ini") });
      return true;
    },
  };
}
