// Espace « Explorer en 3D » : vue éclatée, fiche des pièces, vue seule, cours et démontage.
import { createLessons } from "./lessons_ui.js";

const $ = (id) => document.getElementById(id);

function element(tag, text, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

export function createExplorer(view, assembly, allParts, lessonData, progress, { onTry, onProgress }) {
  const byId = new Map(allParts.map((part) => [part.id, part]));
  const nameOf = (id) => byId.get(id).name;
  let selected = null, alert = "", blocking = [], alone = false, reading = false, located = false;

  const lessons = createLessons(lessonData, progress, { onTry, onProgress: () => { render(); onProgress(); } });

  // ---------- Vue ----------
  const slider = $("explosion");
  function explode(percent) {
    slider.value = percent;
    $("explosion-value").textContent = `${percent} %`;
    $("explode").textContent = percent > 0 ? "Rassembler" : "Vue éclatée";
    view.setExplosion(percent / 100);
  }
  slider.addEventListener("input", () => explode(Number(slider.value)));
  $("explode").onclick = () => explode(Number(slider.value) > 0 ? 0 : 100);
  $("reset-view").onclick = view.resetView;
  $("put-all-back").onclick = () => { view.putBack(); render(); $("explode").focus(); };
  $("hint").textContent = matchMedia("(pointer: coarse)").matches
    ? "Touche une pièce, puis tire-la. Tire ailleurs pour tourner."
    : "Tire une pièce pour la sortir. Tire le fond pour tourner. Clic droit : déplacer la vue.";

  // ---------- Liste ----------
  const rows = new Map();
  for (const part of assembly.parts) {
    const item = document.createElement("li"), button = element("button", "", "part");
    button.type = "button";
    button.append(element("span", part.step, "step"), element("span", part.name), element("span", "", "tag"));
    button.onclick = () => select(part.id);
    item.append(button);
    rows.set(part.id, button);
    const attached = allParts.filter((other) => other.attached_to === part.id);
    if (attached.length) {
      const list = document.createElement("ul");
      for (const child of attached) {
        const row = element("button", "", "part child"), li = document.createElement("li");
        row.type = "button";
        row.append(element("span", child.name), element("span", "", "tag"));
        row.onclick = () => select(child.id);
        rows.set(child.id, row);
        li.append(row);
        list.append(li);
      }
      item.append(list);
    }
    $("part-list").append(item);
  }

  // Sur petit écran, la liste défile avec la page : la montrer ferait fuir le modèle sous le doigt.
  const narrow = matchMedia("(max-width: 900px)");
  const reveal = (id) => { if (!narrow.matches) rows.get(id).scrollIntoView({ block: "nearest" }); };

  // ---------- Fiche ----------
  function renderSheet() {
    const sheet = $("sheet"), part = byId.get(selected);
    sheet.replaceChildren();
    if (!part) {
      sheet.append(element("h2", "Choisis une pièce"), element("p", "Clique dessus pour lire sa fiche, ou attrape-la pour la sortir du Dial.", "muted"));
      return;
    }
    const specs = document.createElement("dl");
    for (const [label, value] of Object.entries(part.specs)) specs.append(element("dt", label), element("dd", value));
    sheet.append(element("h2", part.name), element("p", part.role), specs);
    if (part.attached_to) sheet.append(element("p", `Soudée ou fixée sur : ${nameOf(part.attached_to)}.`, "muted"));
    const actions = element("div", "", "actions");
    const add = (text, className, action) => { const button = element("button", text, className); button.type = "button"; button.onclick = action; actions.append(button); };
    add("En savoir plus", "primary", () => open(true));
    add("Voir seule", "secondary", () => open(false));
    if (!part.attached_to) add(assembly.isRemoved(part.id) ? "Remettre" : "Retirer", "secondary", () => move(part.id));
    const moved = view.movedParts().includes(part.id);
    if (moved) add("Remettre à sa place", "secondary", () => { view.putBack(part.id); render(); });
    else add("Sortir du lot", "secondary", () => { view.pullOut(part.id); render(); });
    sheet.append(actions);
    if (moved) sheet.append(element("p", realLife(part), "muted"));
    if (alert) {
      const box = element("p", alert, "alert");
      box.setAttribute("role", "alert");
      sheet.append(box);
    }
  }
  // Sortir une pièce à la main ignore les règles : on rappelle ce qu'il faudrait faire en vrai.
  function realLife(part) {
    if (part.attached_to) return `Sur le vrai Dial, elle ne se retire pas à la main : elle est fixée sur ${nameOf(part.attached_to)}.`;
    const before = assembly.isRemoved(part.id) ? [] : assembly.blockers(part.id);
    return before.length ? `Sur le vrai Dial, retire d'abord : ${before.map(nameOf).join(", ")}.` : "Sur le vrai Dial aussi, tu peux la retirer maintenant.";
  }
  function render() {
    renderSheet();
    const moved = view.movedParts();
    $("put-all-back").hidden = !moved.length;
    for (const [id, row] of rows) {
      const removed = assembly.isRemoved(id);
      row.toggleAttribute("aria-current", id === selected);
      row.classList.toggle("removed", removed);
      row.classList.toggle("blocking", blocking.includes(id));
      row.querySelector(".tag").textContent = removed ? "Retirée" : moved.includes(id) ? "Déplacée" : blocking.includes(id) ? "Bloque" : progress.isDone(byId.get(id).lesson) ? "Acquis" : "";
    }
    const { removedCount } = assembly, total = assembly.parts.length;
    $("progress").value = removedCount;
    $("progress").max = total;
    $("progress-text").textContent = `${removedCount} pièce${removedCount > 1 ? "s" : ""} retirée${removedCount > 1 ? "s" : ""} sur ${total}`;
    $("step-next").disabled = removedCount === total;
    $("step-back").disabled = $("mount-all").disabled = removedCount === 0;
    $("lessons-count").textContent = `Cours acquis : ${progress.doneCount()} sur ${progress.total}`;
    view.highlight(selected, blocking);
  }

  // ---------- Vue seule et cours ----------
  function open(withLesson) {
    const part = byId.get(selected);
    alone = true;
    located = false;
    reading ||= withLesson;
    $("explorer").classList.toggle("reading", reading);
    $("browse").hidden = reading;
    $("lesson-panel").hidden = !reading;
    $("view-bar").hidden = true;
    $("alone-bar").hidden = false;
    $("alone-back").hidden = $("alone-more").hidden = $("alone-name").hidden = reading; // le cours a son titre et son bouton de retour
    $("alone-name").textContent = part.name;
    $("hint").hidden = true;
    $("alone-place").textContent = "La situer dans le Dial";
    view.isolate(part.id);
    view.highlight(null);
    if (!withLesson) { $("alone-back").focus(); return; }
    lessons.render($("lesson"), part);
    $("lesson-panel").scrollTop = 0;
    $("lesson-back").focus();
  }
  // Montre la pièce au milieu des autres, vue éclatée, puis revient à la pièce seule.
  $("alone-place").onclick = () => {
    located = !located;
    $("alone-place").textContent = located ? "Voir seule" : "La situer dans le Dial";
    if (located) { view.isolate(null); if (slider.value === "0") explode(100); view.highlight(selected); }
    else { view.isolate(selected); view.highlight(null); }
  };
  function close() {
    if (!alone) return;
    alone = reading = located = false;
    $("explorer").classList.remove("reading");
    $("browse").hidden = false;
    $("lesson-panel").hidden = $("alone-bar").hidden = true;
    $("view-bar").hidden = $("hint").hidden = false;
    view.isolate(null);
    render();
    rows.get(selected)?.focus();
  }
  $("alone-back").onclick = $("lesson-back").onclick = close;
  $("alone-more").onclick = () => open(true);
  $("explorer").addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  $("copy-report").onclick = async () => {
    try {
      await navigator.clipboard.writeText(progress.report());
      $("copy-report").textContent = "Bilan copié";
    } catch {
      $("copy-report").textContent = "Copie refusée par le navigateur";
    }
    setTimeout(() => { $("copy-report").textContent = "Copier mon bilan"; }, 2500);
  };
  function select(id) {
    selected = id;
    alert = "";
    blocking = [];
    render();
    if (id) reveal(id);
  }

  // ---------- Démontage ----------
  function move(id) {
    const mounting = assembly.isRemoved(id);
    selected = id;
    blocking = assembly.toggle(id);
    alert = blocking.length ? `Bloquée. ${mounting ? "Remets" : "Retire"} d'abord : ${blocking.map(nameOf).join(", ")}.` : "";
    if (!blocking.length) { view.putBack(id); view.setRemoved(id, !mounting); }
    render();
    reveal(id);
  }
  $("step-next").onclick = () => move(assembly.nextToRemove());
  $("step-back").onclick = () => move(assembly.nextToMount());
  $("mount-all").onclick = () => {
    assembly.reset();
    view.putBack();
    for (const part of assembly.parts) view.setRemoved(part.id, false);
    select(null);
  };

  view.onPick((id) => { if (!alone) select(id); });
  view.onGrab((id, held) => { if (alone) return; if (held) select(id); else render(); });
  view.onHover((id, x, y) => {
    $("hover-name").hidden = !id;
    if (!id) return;
    $("hover-name").textContent = nameOf(id);
    $("hover-name").style.translate = `${x + 14}px ${y + 14}px`;
  });
  render();
  return {
    openLesson(id) {
      close();
      select(allParts.find((part) => part.lesson === id && part.name === lessonData[id].title)?.id ?? allParts.find((part) => part.lesson === id).id);
      open(true);
    },
  };
}
