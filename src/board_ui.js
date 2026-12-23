// Fenêtre « Vraie carte » : essai d'un projet MicroPython, compilation et envoi d'un projet C ou C++.
import { callApi } from "./api.js";
import { explain, parseBuild } from "./error_hints.js";
import { pythonFiles } from "./project_files.js";
import { createRepl } from "./micropython_repl.js";
import { ask } from "./shell.js";

const $ = (id) => document.getElementById(id);
const LOG_LIMIT = 40000, POLL_MS = 2000;
const NOISE = /^(?:\s*|Used (?:library|platform).*|\S+ +\d[\w.-]* +[A-Z]:\\.*)$/; // tableau des librairies, sans intérêt ici

const NO_M5 = /no module named '(?:M5|hardware|unit|m5ui)\b/;

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function createBoard({ project, texts, save, showProblems }) {
  const dialog = $("board-dialog");
  let ports = [], tools = "absent", busy = false, repl = null, session = "", poll = 0;

  function log(text) {
    const pre = $("board-log");
    pre.textContent = (pre.textContent + text).slice(-LOG_LIMIT);
    pre.scrollTop = pre.scrollHeight;
  }
  function say(text, warning = false) {
    $("board-state").textContent = text;
    $("board-state").classList.toggle("fail", warning);
  }
  function draw() {
    const python = project().language === "python", port = $("board-port").value, ready = python || tools === "pret";
    $("board-tools").hidden = python || tools !== "a-installer";
    $("board-run").hidden = !ready;
    $("board-run").textContent = python ? "Lancer sur la carte" : "Compiler et envoyer";
    $("board-check").hidden = python || !ready;
    $("board-run").disabled = busy || !port;
    $("board-check").disabled = $("board-install").disabled = $("board-port").disabled = busy;
    $("board-stop").disabled = !busy;
  }
  async function refresh() {
    const answer = await callApi("ports"), before = $("board-port").value;
    ({ ports, tools } = answer);
    const name = (p) => (p.dial ? `${p.name} : Dial ou autre carte ESP32-S3` : p.label);
    const options = [new Option(ports.length ? "Choisis un port" : "Aucun port trouvé", ""), ...ports.map((p) => new Option(name(p), p.name))];
    if (options.map((o) => o.text).join() !== [...$("board-port").options].map((o) => o.text).join()) {
      $("board-port").replaceChildren(...options);
      // On ne choisit seul que si le numéro USB est celui d'un ESP32-S3 : un autre port peut être une souris ou un casque.
      $("board-port").value = ports.some((p) => p.name === before) ? before : ports.find((p) => p.dial)?.name ?? "";
    }
    $("board-help").hidden = ports.some((p) => p.dial);
    if (!python() && tools === "absent") say("arduino-cli n'est pas installé dans ce simulateur.", true);
    draw();
  }
  const python = () => project().language === "python";

  async function work(action) {
    if (busy) return;
    busy = true;
    $("board-log").textContent = "";
    draw();
    try { await save(); await action(); } catch (error) { say(error.fromProgram ? "Le programme s'est arrêté sur une erreur." : `Action impossible : ${error.message}.`, true); if (error.fromProgram) { const hint = NO_M5.test(error.message) ? "Cette carte n'a pas le module demandé. Les programmes du Dial ont besoin du firmware UIFlow2, à installer avec M5Burner." : explain("python", error.message); log(`${error.message}\n${hint ? `\n${hint}\n` : ""}`); } }
    busy = false;
    draw();
  }

  // ---------- MicroPython ----------
  async function runPython() {
    const files = pythonFiles(texts());
    ({ session } = await callApi("serial-open", { port: $("board-port").value }));
    const mine = session, inbox = [];
    repl = createRepl({
      async write(bytes) { if (!(await callApi("serial-write", { session: mine, data: toBase64(bytes) })).ok) throw new Error("la carte a été débranchée"); },
      async read() {
        while (!inbox.length) {
          const { open, messages } = await callApi("serial-read", { session: mine });
          inbox.push(...messages);
          if (!open && !messages.length) return null;
        }
        return fromBase64(inbox.shift());
      },
    });
    try {
      await repl.run(files, { onStep: say, onOutput: log });
      say("Programme terminé.");
    } finally {
      await repl.leave();
      repl = null;
      await callApi("serial-close").catch(() => {});
    }
  }

  // ---------- C et C++ ----------
  async function job(action, body) {
    const { session: mine } = await callApi(action, body);
    let all = "";
    for (;;) {
      const { open, messages } = await callApi("board-read", { session: mine });
      for (const line of messages) {
        if (line.startsWith("\0")) return { ok: line === "\x000", all };
        all += `${line}\n`;
        if (!NOISE.test(line)) log(`${line}\n`);
      }
      if (!open && !messages.length) return { ok: false, stopped: true, all };
    }
  }
  async function compile(port) {
    say("Compilation pour la vraie carte. La première dure 3 à 5 minutes, les suivantes bien moins.");
    const { ok, stopped, all } = await job("board-compile", port ? { project: project().name, port } : { project: project().name });
    if (stopped) { say("Arrêté."); return; }
    // Les chemins de la copie redeviennent ceux du projet.
    const prefix = project().name === "@cpp" ? "src/" : "";
    const found = parseBuild(all.replace(/^.*[\\/](?:sketch|projet)[\\/](src|include|lib)[\\/]/gm, "$1/"), prefix).filter((p) => p.severity === "error");
    showProblems(found);
    if (ok) { say(port ? "Programme envoyé. Le Dial redémarre avec." : "Le programme compile pour la vraie carte."); return; }
    const first = found.find((p) => texts()[p.path] !== undefined);
    say(first ? `La vraie carte refuse ${first.path}, ligne ${first.line}. Détail dans « Problèmes ».` : "L'opération a échoué. Lis les dernières lignes ci-dessous.", true);
  }

  $("board-run").onclick = () => work(async () => {
    const port = $("board-port").value, known = ports.find((p) => p.name === port)?.dial;
    if (!known && !(await ask(`Utiliser ${port} ?`, "Ce port n'a pas l'air d'être un Dial. Un autre appareil pourrait recevoir le programme.", "Utiliser ce port", "Annuler"))) return;
    await (python() ? runPython() : compile(port));
  });
  $("board-check").onclick = () => work(() => compile(""));
  $("board-install").onclick = () => work(async () => {
    if (!(await ask("Télécharger les outils de la carte ?", "Environ 400 Mo à télécharger et 1,3 Go sur le disque, une seule fois, depuis les serveurs d'Espressif et d'Arduino. C'est gratuit. Le simulateur n'en a pas besoin.", "Télécharger", "Annuler"))) return;
    say("Installation en cours. Compte quelques minutes selon ta connexion.");
    const { ok, stopped } = await job("board-install", {});
    await refresh();
    say(ok ? "Outils installés. Tu peux compiler sans internet." : stopped ? "Installation arrêtée. Tu peux la reprendre." : "L'installation a échoué. Vérifie ta connexion et la place sur le disque.", !ok && !stopped);
  });
  $("board-stop").onclick = async () => { if (repl) await repl.stop().catch(() => {}); else await callApi("board-stop").catch(() => {}); };
  $("board-close").onclick = () => dialog.close();
  dialog.addEventListener("cancel", (e) => { if (busy) e.preventDefault(); });
  dialog.addEventListener("close", () => clearInterval(poll));

  return {
    async show() {
      say("");
      $("board-log").textContent = "";
      $("board-intro").textContent = python()
        ? "Le projet est copié dans un dossier à part de la carte, puis lancé. Le programme déjà présent sur la carte n'est pas remplacé."
        : "Le vrai compilateur dit si ton programme tient dans la carte. Envoyer remplace le programme de la carte, y compris UIFlow2.";
      dialog.showModal();
      poll = setInterval(() => { if (!busy) refresh().catch(() => {}); }, POLL_MS);
      await refresh();
    },
  };
}
