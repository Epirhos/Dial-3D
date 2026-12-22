// Cadre de l'application : les quatre espaces, le thème et la boîte de question.
const $ = (id) => document.getElementById(id);
const VIEWS = ["programmer", "explorer", "reviser", "guide"];

export function createShell() {
  const buttons = VIEWS.map((name) => $(`nav-${name}`));
  function show(name) {
    VIEWS.forEach((view, i) => {
      $(view).hidden = view !== name;
      buttons[i].toggleAttribute("aria-current", view === name);
      if (view === name) buttons[i].setAttribute("aria-current", "page");
    });
    localStorage.setItem("dial.view", name);
  }
  VIEWS.forEach((name, i) => { buttons[i].onclick = () => show(name); });
  const last = localStorage.getItem("dial.view");
  show(VIEWS.includes(last) ? last : "programmer");

  const root = document.documentElement, dark = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : dark.matches);
  const label = () => { $("theme").textContent = isDark() ? "Thème clair" : "Thème sombre"; };
  const saved = localStorage.getItem("dial.theme");
  if (saved) root.dataset.theme = saved;
  $("theme").onclick = () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    localStorage.setItem("dial.theme", root.dataset.theme);
    label();
  };
  dark.addEventListener("change", label);
  label();
  return { show };
}

// Pose une question à deux réponses. Renvoie vrai pour la première ; Échap vaut la seconde.
export function ask(title, text, yes, no) {
  const dialog = $("question");
  $("question-title").textContent = title;
  $("question-text").textContent = text;
  $("question-yes").textContent = yes;
  $("question-no").textContent = no;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((done) => dialog.addEventListener("close", () => done(dialog.returnValue === "yes"), { once: true }));
}

// Formulaire dans une boîte de dialogue. Renvoie les valeurs, ou null si l'utilisateur annule.
// Un champ : { id, label, value, options, check }. « options » peut dépendre des autres valeurs.
export function askForm({ title, action, note = "", extra = "", fields }) {
  const dialog = $("form-dialog"), error = $("form-error"), inputs = {};
  $("form-title").textContent = title;
  $("form-note").textContent = note;
  $("form-ok").textContent = action;
  $("form-extra").textContent = extra;
  $("form-extra").hidden = !extra;
  error.textContent = "";
  const values = () => Object.fromEntries(Object.entries(inputs).map(([id, input]) => [id, input.value.trim()]));
  const fill = (field) => inputs[field.id].replaceChildren(...Object.entries(typeof field.options === "function" ? field.options(values()) : field.options).map(([value, label]) => new Option(label, value)));
  $("form-fields").replaceChildren(...fields.map((field) => {
    const label = Object.assign(document.createElement("label"), { className: "stack", textContent: field.label });
    const input = Object.assign(document.createElement(field.options ? "select" : "input"), { id: `form-${field.id}`, autocomplete: "off" });
    inputs[field.id] = input;
    if (field.options) fill(field);
    if (field.value !== undefined) input.value = field.value;
    input.setAttribute("aria-describedby", "form-error");
    label.append(input);
    return label;
  }));
  const dependent = fields.filter((field) => typeof field.options === "function");
  for (const field of fields) if (field.options && !dependent.includes(field)) inputs[field.id].onchange = () => dependent.forEach(fill);
  return new Promise((done) => {
    $("form-form").onsubmit = (event) => {
      event.preventDefault();
      const wrong = fields.find((field) => field.check?.(values()[field.id]));
      error.textContent = wrong ? wrong.check(values()[wrong.id]) : "";
      wrong ? inputs[wrong.id].focus() : dialog.close("ok");
    };
    $("form-cancel").onclick = () => dialog.close("");
    $("form-extra").onclick = () => dialog.close("extra");
    dialog.returnValue = "";
    dialog.addEventListener("close", () => done(dialog.returnValue ? { ...values(), extra: dialog.returnValue === "extra" } : null), { once: true });
    dialog.showModal();
    const first = inputs[fields[0].id];
    first.focus();
    first.select?.();
  });
}
