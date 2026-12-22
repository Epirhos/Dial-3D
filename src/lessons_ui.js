// Cours d'une pièce : l'essentiel visible, le reste replié, quatre questions, puis le code.
import { createDiagram } from "./diagram.js";
import { createQuestion, el } from "./question_ui.js";

export function createLessons(lessons, progress, { onTry, onProgress }) {
  const section = (title, ...content) => {
    const box = el("details");
    box.append(el("summary", title), ...content);
    return box;
  };
  function pairs(list) {
    const dl = el("dl");
    for (const [term, text] of list) dl.append(el("dt", term), el("dd", text));
    return dl;
  }
  function bullets(list) {
    const ul = el("ul");
    ul.append(...list.map((text) => el("li", text)));
    return ul;
  }
  function program({ note, python, cpp }, title) {
    const box = el("div", "", "program");
    box.append(el("p", note));
    for (const [language, label, text] of [["python", "MicroPython", python], ["cpp", "C++ Arduino", cpp]]) {
      const row = el("div", "", "program-head"), button = el("button", "Essayer", "secondary");
      button.type = "button";
      button.setAttribute("aria-label", `Essayer en ${label}`);
      button.onclick = () => onTry(language, text, `Cours ${title}`);
      row.append(el("strong", label), button);
      const pre = el("pre", text);
      pre.tabIndex = 0;
      box.append(row, pre);
    }
    return box;
  }

  function quiz(id) {
    const box = el("section", "", "quiz"), { quiz: questions } = lessons[id], best = progress.result(id);
    let score = 0, answered = 0;
    const result = el("p", "", "muted");
    result.setAttribute("role", "status");
    result.textContent = best ? `Meilleur résultat : ${best.score} sur ${best.total}, le ${best.date}.` : "Réponds sans relire le cours. Seule la première réponse compte.";
    box.append(el("h3", "Vérifie que tu as compris"), result);
    questions.forEach((q, n) => box.append(createQuestion(q, {
      title: `${n + 1}. ${q.question}`,
      onAnswer(right) {
        score += Number(right);
        if (++answered < questions.length) return;
        progress.recordLesson(id, score);
        onProgress();
        result.textContent = score === questions.length ? "Tout est juste : cours acquis. Ces questions reviendront demain dans « Réviser »." : `${score} sur ${questions.length}. Relis les explications, puis recommence.`;
        const again = el("button", "Recommencer", "secondary");
        again.type = "button";
        again.onclick = () => { const fresh = quiz(id); box.replaceWith(fresh); fresh.scrollIntoView({ block: "start" }); };
        box.append(again);
      },
    })));
    return box;
  }

  // Les liens ne s'ouvrent pas ici : l'application n'utilise jamais internet.
  function resources(list) {
    const ul = el("ul", "", "resources");
    for (const [title, language, address, why] of list) {
      const li = el("li"), copy = el("button", "Copier le lien", "secondary"), text = el("div");
      copy.type = "button";
      copy.setAttribute("aria-label", `Copier le lien : ${title}`);
      copy.onclick = async () => {
        const done = await navigator.clipboard.writeText(address).then(() => true, () => false);
        copy.textContent = done ? "Copié" : "Copie refusée";
        setTimeout(() => { copy.textContent = "Copier le lien"; }, 2000);
      };
      text.append(el("strong", title), el("span", ` (${language}). ${why}`), el("span", address, "address"));
      li.append(text, copy);
      ul.append(li);
    }
    return ul;
  }

  // L'ordre suit la méthode du cours : ressources, mots, description, schéma, exemple, à retenir. Le code vient en dernier.
  function render(target, part) {
    const lesson = lessons[part.lesson];
    const [question, answer] = lesson.oral, oral = el("div"), reveal = el("button", "Voir une réponse possible", "secondary"), reply = el("p", answer);
    reveal.type = "button";
    reply.hidden = true;
    reveal.onclick = () => { reply.hidden = false; reveal.remove(); };
    oral.append(el("p", question, "question"), el("p", "Réponds à voix haute avant de regarder.", "muted"), reveal, reply);
    const words = el("aside", "", "words");
    words.setAttribute("aria-label", "Définitions");
    words.append(pairs(lesson.words));
    const keys = el("ol", "", "keys");
    keys.append(...lesson.keys.map((text) => el("li", text)));
    const limits = section("Limites et précautions", bullets(lesson.limits));
    limits.open = lesson.danger; // un danger ne se cache pas
    const shared = part.name !== lesson.title;

    target.replaceChildren(
      el("h2", part.name), ...(shared ? [el("p", part.detail, "own")] : [el("p", `${lesson.subtitle}.`, "muted")]),
      el("h3", "Lis d'abord"), el("p", "Documents gratuits, à ouvrir dans ton navigateur. Sans internet, continue : le cours se suffit.", "muted"), resources(lesson.resources),
      el("h3", shared ? `${lesson.title} : ${lesson.subtitle.toLowerCase()}` : "L'idée"), words,
      el("p", lesson.summary), el("p", lesson.analogy, "analogy"),
      el("h3", "Le schéma"), createDiagram(lesson.diagram, `Schéma : ${lesson.title}`),
      el("h3", "Un exemple"), el("p", lesson.example),
      el("h3", "Trois points à retenir"), keys,
      section("Le fonctionnement en détail", el("p", lesson.how)),
      section("Liaisons avec le reste", pairs(lesson.links)),
      limits,
      section("Question d'oral", oral),
      quiz(part.lesson),
      ...(lesson.code ? [el("h3", "Le programmer"), program(lesson.code, lesson.title)] : []),
    );
  }

  return { render };
}
