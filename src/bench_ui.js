// Espace « Programmer » : lance le programme C++ ou MicroPython et transmet les gestes.
import { MODULES } from "../bench/python_modules.js";
import { TRANSITIONS_PER_DETENT } from "../bench/runtime.js";
import { createRing } from "./dial_control.js";
import { createSensors } from "./sensors_ui.js";
import { createEditor } from "./code_editor.js";
import { pythonFiles } from "./project_files.js";
import { createBoard } from "./board_ui.js";
import { createDials } from "./dials.js";
import { createPcLink } from "./pc_link_ui.js";
import { callApi } from "./api.js";
import { explain, parseBuild, parseTraceback } from "./error_hints.js";

const $ = (id) => document.getElementById(id);
const FREEZE_MS = 3000, FIRST_START_MS = 15000;
const FROZEN = {
  cpp: "Programme bloqué : loop() ou setup() ne se termine jamais. Cherche une boucle sans fin.",
  python: "Programme bloqué : une boucle n'appelle ni M5.update() ni time.sleep_ms().",
};
const SCENARIOS = ["jalon-1", "batterie"];
const LABEL = { python: "MicroPython", cpp: "C++" };

export async function createBench(view) {
  let editor = null, dials = null, link = null;
  let program = null, modules = null, audio = null, stopTone = null, showScreen = null;

  function say(text, warning = false) {
    if ($("bench-state").textContent === text) return; // un lecteur d'écran relirait le message
    $("bench-state").textContent = text;
    $("bench-state").classList.toggle("warning", warning);
  }
  function showPower({ on, hold, asleep }) {
    const text = asleep ? "En veille profonde" : !on ? "Éteint" : hold ? "Allumé, HOLD = 1" : "Allumé, HOLD = 0";
    if ($("power-state").textContent === text) return;
    $("power-state").textContent = text;
    $("power-state").classList.toggle("on", on);
  }
  function log(text, dial = dials.active) {
    dial.write(text);
    if (dial !== dials.active) return;
    const pre = $("serial-log");
    pre.textContent = dial.log;
    pre.scrollTop = pre.scrollHeight;
  }
  const PANES = { "show-console": "serial-log", "show-problems": "problems", "show-results": "scenario-results" };
  const showInput = () => {
    const cpp = editor?.project.language === "cpp";
    dials.allowSeveral(cpp);
    link.allow(cpp);
    $("serial-form").hidden = $("serial-log").hidden || !cpp;
  }; // le banc MicroPython ne lit pas encore le port série
  function showOutput(tab) {
    for (const [button, pane] of Object.entries(PANES)) {
      $(button).setAttribute("aria-pressed", button === tab);
      $(pane).hidden = button !== tab;
    }
    showInput();
  }
  // ---------- Problèmes ----------
  let live = [], general = []; // erreurs situées dans un fichier, et erreurs sans ligne
  function drawProblems() {
    const all = [...general, ...live], errors = all.filter((p) => p.severity === "error").length;
    $("show-problems").textContent = all.length ? `Problèmes (${all.length})` : "Problèmes";
    $("show-problems").classList.toggle("fail", errors > 0);
    if (!all.length) { $("problems").replaceChildren(Object.assign(document.createElement("p"), { className: "muted", textContent: "Aucun problème trouvé." })); return; }
    $("problems").replaceChildren(...all.map((p) => {
      const row = Object.assign(document.createElement("button"), { type: "button", className: `problem ${p.severity}` });
      const [first, ...rest] = p.message.split("\n"), place = p.line ? `${p.path}, ligne ${p.line}` : "Projet";
      row.append(Object.assign(document.createElement("span"), { className: "place", textContent: `${p.severity === "error" ? "Erreur" : "Attention"} : ${place}` }), Object.assign(document.createElement("strong"), { textContent: first }));
      if (rest.length) row.append(Object.assign(document.createElement("code"), { textContent: rest.join(" ") }));
      row.onclick = () => p.line && editor.goTo(p.path, p.line, p.column);
      return row;
    }));
  }
  // Montre les erreurs trouvées en lançant, avec une explication quand elle est connue.
  function report(found, language = program?.language) {
    const explained = found.map((p) => { const hint = explain(language, p.message); return hint ? { ...p, message: `${hint}\n${p.message}` } : p; });
    general = explained.filter((p) => !p.line);
    editor.setProblems(explained);
    drawProblems();
    const first = explained.find((p) => p.line && p.severity === "error");
    $("go-to-error").hidden = !first;
    if (!first) return;
    $("go-to-error").textContent = `Aller à la ligne ${first.line}`;
    $("go-to-error").onclick = () => editor.goTo(first.path, first.line, first.column);
  }
  const post = (message) => dials.active.post(message);

  function stop() {
    dials.all.forEach((dial) => dial.stop());
    $("stop").disabled = true;
    showPower(dials.active);
    showScreen?.();
  }
  function arm(dial, delay = FREEZE_MS) { // sans nouvelle du programme, on l'arrête
    clearTimeout(dial.watchdog);
    dial.watchdog = setTimeout(() => {
      const reason = FROZEN[program.language];
      stop();
      say(reason, true);
    }, delay);
  }

  function beep([frequency, ms]) {
    stopTone?.();
    stopTone = null;
    if (!frequency || !$("sound").checked) return;
    audio ??= new AudioContext();
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.type = "square"; // le vrai buzzer reçoit aussi un signal carré
    tone.frequency.value = frequency;
    gain.gain.value = 0.04;
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + Math.max(ms, 10) / 1000);
    stopTone = () => tone.stop();
  }

  const RECEIVE = {
    frame(m, dial) {
      arm(dial);
      Object.assign(dial, { nvs: m.nvs, on: m.on, hold: m.hold, asleep: Boolean(m.asleep), encoder: m.encoder });
      if (m.draws.length) dial.show(m.draws);
      m.tones.forEach(beep);
      if (dial !== dials.active) return;
      if (m.draws.length) showScreen();
      showPower(dial);
      showRing();
      say(m.asleep ? "Le Dial dort. Il se réveille comme ton programme l'a prévu, ou avec RST." : m.on ? `Programme en marche${editor.project.languages.length > 1 ? ` : ${LABEL[program.language]}` : ""}.` : dial.power.battery ? "Dial éteint. Maintiens WAKE pour l'allumer." : "Dial éteint. Branche le câble USB ou la batterie.");
    },
    serial(m, dial) { log(m.text, dial); if (m.data && dial === dials.active) link.send(m.data); },
    crash(m) {
      stop();
      report([parseTraceback(m.message, Object.keys(editor.texts()))]);
      say(`Le programme s'est arrêté : ${m.message.split("\n").at(-1)}`, true);
    },
    scenario(m) {
      const item = document.createElement("section"), title = document.createElement("h3"), list = document.createElement("ul");
      title.textContent = `${m.name} : ${m.results.filter((r) => r.ok).length} sur ${m.results.length}`;
      for (const r of m.results) {
        const li = document.createElement("li");
        li.className = r.ok ? "pass" : "fail";
        li.textContent = `${r.ok ? "Réussi" : "Échec"} : ${r.but}${r.detail ? ` (${r.detail})` : ""}`;
        list.append(li);
      }
      item.append(title, list);
      $("scenario-results").append(item);
    },
  };
  function spawn() {
    return program.language === "python"
      ? new Worker(new URL("../bench/python_worker.js", import.meta.url), { type: "module" })
      : new Worker(new URL("../bench/worker.js", import.meta.url), { type: "module" });
  }

  // Enregistre, puis prépare le programme. Renvoie faux si le C++ ne compile pas.
  async function prepare(language = editor.project.language) {
    stop();
    for (const dial of dials.all) dial.log = "";
    $("serial-log").textContent = "";
    report([]);
    await editor.save();
    if (await editor.offerCpp()) return false;
    const { id } = editor.project;
    if (language === "python") {
      modules ??= Object.fromEntries(await Promise.all(MODULES.map(async (name) => [name, await (await fetch(`bench/micropython/${name}.py`)).text()])));
      program = { language, source: pythonFiles(editor.texts()), modules };
      return true;
    }
    say("Compilation en cours. La toute première dure environ une demi-minute.");
    const { ok, messages } = await callApi("build", { project: id });
    if (messages) log(messages + "\n");
    const found = parseBuild(messages, id === "@cpp" ? "src/" : "");
    report(found, language);
    if (!ok) {
      showOutput(found.length ? "show-problems" : "show-console");
      $("serial-log").scrollTop = 0; // la première erreur explique souvent les suivantes
      say("La compilation a échoué. Commence par la première erreur.", true);
      return false;
    }
    program = { language, module: await WebAssembly.compile(await (await fetch("build/firmware.wasm")).arrayBuffer()) };
    return true;
  }
  function start(dial) {
    dial.start(spawn(), program);
    $("stop").disabled = false;
    arm(dial, FIRST_START_MS);
  }
  function launch() {
    stop();
    showScreen ??= view.useScreen(dials.active.canvas);
    dials.all.forEach(start);
  }
  const running = () => dials.all.some((dial) => dial.worker);
  const fail = (error) => say(error instanceof TypeError ? "Le simulateur ne répond plus. Ferme-le et relance-le." : `Action impossible : ${error.message}.`, true);
  async function busy(action) {
    const buttons = [$("run"), $("run-tests")];
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await action();
    } catch (error) {
      fail(error);
    }
    buttons.forEach((b) => { b.disabled = false; });
  }

  // ---------- Essais : ceux de l'exercice, ou ceux que l'utilisateur écrit dans tests/ ----------
  let exercise = null;
  async function readScenarios() {
    if (editor.project.isExercise) return exercise ??= await Promise.all(SCENARIOS.map(async (name) => (await fetch(`firmware/tests/${name}.json`)).json()));
    return Object.entries(editor.texts()).filter(([path]) => /^tests\/.+\.json$/i.test(path)).map(([path, text]) => {
      try {
        const scenario = JSON.parse(text);
        if (!Array.isArray(scenario.essais) || !scenario.alimentation) throw new Error("il manque « alimentation » ou « essais »");
        return { nom: path, ...scenario };
      } catch (error) { return { nom: path, essais: [], error: error.message }; }
    });
  }
  async function showGoals() {
    const { isExercise, language } = editor.project, scenarios = await readScenarios();
    const note = (text) => Object.assign(document.createElement("p"), { className: "muted", textContent: text });
    $("run-tests").hidden = !scenarios.length;
    $("run-tests").textContent = isExercise ? "Vérifier l'exercice" : "Lancer mes tests";
    $("show-results").textContent = isExercise ? "Exercice" : "Tests";
    if (!scenarios.length) { // l'énoncé vient des essais eux-mêmes : il ne peut pas les contredire
      const make = Object.assign(document.createElement("button"), { type: "button", className: "secondary", textContent: "Créer un test" });
      make.onclick = async () => { try { await editor.addNew("tests/premier-test.json", await (await fetch("bench/templates/test.json")).text()); } catch (error) { fail(error); } };
      $("scenario-results").replaceChildren(note("Un test joue des gestes à ta place, puis compare le résultat. Tu sais ainsi tout de suite si un changement casse quelque chose."), make);
      return;
    }
    const content = scenarios.flatMap(({ nom, essais, error }) => {
      const title = document.createElement("h3"), list = document.createElement("ul");
      title.textContent = nom;
      list.append(...(error ? [{ but: `Test illisible : ${error}` }] : essais).map(({ but }) => Object.assign(document.createElement("li"), { textContent: but })));
      return [title, list];
    });
    $("scenario-results").replaceChildren(note(isExercise ? `Ton programme ${LABEL[language]} doit faire ceci. « Vérifier l'exercice » joue les gestes à ta place.` : "« Lancer mes tests » joue les gestes décrits dans le dossier tests" + (editor.project.languages.length > 1 ? ", pour les deux programmes." : ".")), ...content);
  }

  const run = () => $("run").disabled || busy(async () => { if (await prepare()) { showOutput("show-console"); launch(); if (innerWidth <= 900) $("ring").scrollIntoView({ block: "center" }); } });
  $("run").onclick = run;
  $("stop").onclick = () => { stop(); say("Programme arrêté."); };
  for (const tab of Object.keys(PANES)) $(tab).onclick = () => showOutput(tab);
  $("run-tests").onclick = () => busy(async () => {
    const { languages, language } = editor.project, scenarios = await readScenarios();
    let fresh = true; // les résultats remplacent l'énoncé au premier programme prêt
    // Le programme choisi passe en dernier : c'est lui qui reste en marche.
    for (const each of [...languages.filter((other) => other !== language), language]) {
      if (!(await check(each, scenarios.filter((s) => !s.langage || s.langage === each), languages.length > 1, fresh))) return;
      fresh = false;
    }
    launch();
  });
  async function check(language, scenarios, both, fresh) {
    if (!(await prepare(language))) return false;
    if (fresh) $("scenario-results").textContent = "";
    showOutput("show-results");
    say("Vérification en cours.");
    for (const source of scenarios) {
      const scenario = both ? { ...source, nom: `${source.nom}, en ${LABEL[language]}` } : source;
      if (scenario.error) { RECEIVE.scenario({ name: scenario.nom, results: [{ ok: false, but: "Lire le fichier de test", detail: scenario.error }] }); continue; }
      await new Promise((done) => {
        const failed = (message) => { RECEIVE.scenario({ name: scenario.nom, results: [{ ok: false, but: "Exécuter le programme", detail: message }] }); finish(); };
        const tester = spawn();
        const timer = setTimeout(() => failed("programme bloqué"), FIRST_START_MS);
        const finish = () => { clearTimeout(timer); tester.terminate(); done(); };
        tester.addEventListener("message", ({ data }) => {
          if (data.type === "crash") failed(data.message.split("\n").at(-1));
          if (data.type === "scenario") { RECEIVE.scenario(data); finish(); }
        });
        tester.postMessage({ type: "scenario", ...program, scenario });
      });
    }
    return true;
  }

  const turn = (transitions) => post({ type: "turn", transitions });
  $("turn-left").onclick = () => turn(-TRANSITIONS_PER_DETENT);
  $("turn-right").onclick = () => turn(TRANSITIONS_PER_DETENT);
  const ring = createRing($("ring"), turn);
  const showRing = () => { const { encoder } = dials.active; ring.show(encoder); view.rotatePart("bague", (-encoder * Math.PI * 2) / 64); };
  $("ring").addEventListener("wheel", (e) => { e.preventDefault(); turn(Math.sign(e.deltaY) * TRANSITIONS_PER_DETENT); }, { passive: false });
  const sensors = createSensors((values) => { Object.assign(dials.active.sensors, values); post({ type: "sensors", values }); });
  const facade = $("ring").firstElementChild;
  dials = createDials({
    facade, list: $("dial-list"), addButton: $("add-dial"), removeButton: $("remove-dial"),
    onMessage: (dial, message) => RECEIVE[message.type](message, dial),
    onSwitch(dial) {
      if (!dials) return; // premier Dial : la page montre déjà ses réglages
      if (showScreen) { showScreen = view.useScreen(dial.canvas); showScreen(); }
      $("power-usb").checked = dial.power.usb;
      $("power-battery").checked = dial.power.battery;
      sensors.show(dial.sensors);
      $("serial-log").textContent = dial.log;
      $("serial-log").scrollTop = $("serial-log").scrollHeight;
      showPower(dial);
      showRing();
    },
    onChange(dial) { if (running()) start(dial); },
  });
  sensors.show(dials.active.sensors);
  link = createPcLink({ dial: () => dials.active, fail: (error) => fail(error) });

  // Maintenir un bouton doit durer autant que le doigt, à la souris comme au clavier.
  const wake = $("wake");
  const press = (pressed) => { wake.classList.toggle("down", pressed); post({ type: "wake", pressed }); };
  wake.addEventListener("pointerdown", (e) => { wake.setPointerCapture(e.pointerId); press(true); });
  for (const type of ["pointerup", "pointercancel", "blur"]) wake.addEventListener(type, () => press(false));
  wake.addEventListener("keydown", (e) => { if ([" ", "Enter"].includes(e.key) && !e.repeat) press(true); });
  wake.addEventListener("keyup", (e) => { if ([" ", "Enter"].includes(e.key)) press(false); });

  const touch = (e) => {
    const r = dials.active.canvas.getBoundingClientRect();
    post({ type: "touch", point: [((e.clientX - r.left) / r.width) * 240, ((e.clientY - r.top) / r.height) * 240] });
  };
  facade.addEventListener("pointerdown", (e) => { e.target.setPointerCapture(e.pointerId); touch(e); });
  facade.addEventListener("pointermove", (e) => { if (e.buttons) touch(e); });
  for (const type of ["pointerup", "pointercancel"]) facade.addEventListener(type, () => post({ type: "touch", point: null }));

  for (const id of ["power-usb", "power-battery"]) $(id).onchange = () => {
    dials.active.power = { usb: $("power-usb").checked, battery: $("power-battery").checked };
    post({ type: "power", power: dials.active.power });
  };
  $("reset-dial").onclick = () => post({ type: "reset" });
  $("erase-nvs").onclick = () => { dials.active.nvs = new Map(); if (dials.active.worker) start(dials.active); else say("Mémoire NVS effacée."); };
  $("serial-form").onsubmit = (e) => { e.preventDefault(); post({ type: "send", text: $("serial-input").value + "\n" }); $("serial-input").value = ""; };

  editor = await createEditor({
    onRun: run,
    onError: fail,
    onProblems(list) { live = list; drawProblems(); },
    // « fresh » : un autre projet vient de s'ouvrir. Sinon, seule la liste des fichiers a changé.
    onProgram: showInput,
    onOpen(project, fresh) {
      queueMicrotask(() => editor && showGoals().catch(fail));
      if (!fresh) return;
      stop();
      general = [];
      drawProblems();
      showOutput("show-console");
      showInput();
      for (const dial of dials.all) dial.log = "";
      $("serial-log").textContent = "";
      $("go-to-error").hidden = true;
      say("Clique sur Lancer pour démarrer le programme.");
    },
  });
  const board = createBoard({ project: () => editor.project, texts: () => editor.texts(), save: () => editor.save(), showProblems(list) { report(list); if (list.length) showOutput("show-problems"); } });
  $("show-board").onclick = () => { stop(); board.show().catch(fail); };
  await showGoals();
  return { load: editor.load };
}
