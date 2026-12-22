// Espace « Réviser » : révisions du jour, examen blanc et état de chaque cours.
import { EXAM_PASS, EXAM_SIZE, GAPS } from "./progress.js";
import { button, createQuestion, el } from "./question_ui.js";
import { ask } from "./shell.js";

const $ = (id) => document.getElementById(id);
const when = (time) => new Date(time).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

export function createReview(progress, lessons, { openLesson }) {
  const page = $("review");
  let running = false;

  function badge() {
    const count = progress.dueCount();
    $("nav-reviser").textContent = count ? `Réviser (${count})` : "Réviser";
  }
  function show(...content) { page.replaceChildren(...content); $("reviser").scrollTop = 0; }

  // ---------- Accueil ----------
  function home() {
    running = false;
    badge();
    const count = progress.dueCount(), next = progress.nextDue(), today = el("section");
    today.append(el("h2", "Révision du jour"));
    if (count) today.append(el("p", `${plural(count, "question")} à revoir. Réponds de mémoire, sans rouvrir le cours.`), button("Commencer la révision", "primary", review));
    else if (next < Infinity) today.append(el("p", `Rien à revoir maintenant. Prochaine révision : ${when(next)}.`));
    else today.append(el("p", progress.doneCount() ? "Toutes tes révisions sont terminées." : "Réussis d'abord les quatre questions d'un cours. Elles reviendront ici le lendemain."));
    today.append(el("p", `Une question revient ${GAPS.map((h) => (h % 24 ? `${h} h` : `${h / 24} jours`)).join(", puis ")} après la réussite précédente. Une erreur la ramène au début.`, "muted"));

    const exam = el("section"), last = progress.exams.at(-1);
    exam.append(
      el("h2", "Examen blanc"),
      el("p", `${EXAM_SIZE} questions sur tous les cours. La correction arrive à la fin. Il faut ${EXAM_PASS} bonnes réponses.`),
      ...(last ? [el("p", `Dernier résultat : ${last.score} sur ${EXAM_SIZE}, le ${last.date}. Meilleur : ${progress.bestExam} sur ${EXAM_SIZE}.`)] : []),
      button(last ? "Repasser l'examen" : "Passer l'examen", count ? "secondary" : "primary", startExam),
    );

    const list = el("ul", "", "lesson-states"), all = el("section");
    for (const [id, lesson] of Object.entries(lessons)) {
      const stage = progress.stage(id), result = progress.result(id), li = el("li"), row = button("", "part", () => openLesson(id));
      const text = stage === GAPS.length ? "Maîtrisé" : stage !== null ? `Acquis, révision ${stage} sur ${GAPS.length}` : result ? `${result.score} sur ${result.total}` : "À apprendre";
      row.append(el("span", lesson.title), el("span", text, `tag${stage === GAPS.length ? " pass" : ""}`));
      li.append(row);
      list.append(li);
    }
    const copy = button("Copier mon bilan", "secondary", async () => {
      const done = await navigator.clipboard.writeText(progress.report()).then(() => true, () => false);
      copy.textContent = done ? "Bilan copié" : "Copie refusée";
      setTimeout(() => { copy.textContent = "Copier mon bilan"; }, 2500);
    });
    all.append(el("h2", "Mes cours"), el("p", `${progress.doneCount()} acquis et ${progress.masteredCount()} maîtrisés sur ${progress.total}.`), list, copy);
    show(today, exam, all);
  }

  // ---------- Une question à la fois ----------
  function ask1(questions, index, { label, correct, onAnswer, onEnd, onQuit }) {
    const q = questions[index], isLast = index === questions.length - 1;
    const bar = el("progress"), next = button(isLast ? "Terminer" : "Suivante", "primary", () => (isLast ? onEnd() : ask1(questions, index + 1, { label, correct, onAnswer, onEnd, onQuit })));
    bar.max = questions.length;
    bar.value = index;
    bar.setAttribute("aria-label", "Avancement");
    next.disabled = true;
    const actions = el("div", "", "actions");
    actions.append(next, button("Arrêter", "plain", onQuit));
    const box = createQuestion(q, { correct, onAnswer(right) { onAnswer(q, right); next.disabled = false; if (correct) next.focus(); } });
    show(el("h2", `${label} : question ${index + 1} sur ${questions.length}`), bar, box, actions);
    box.querySelector("button").focus({ preventScroll: true });
  }
  function review() {
    running = true;
    const questions = progress.due();
    let right = 0;
    ask1(questions, 0, {
      label: "Révision", correct: true, onQuit: home,
      onAnswer(q, ok) { progress.answer(q.key, ok); right += ok; badge(); },
      onEnd() {
        const missed = questions.length - right;
        show(el("h2", "Révision terminée"), el("p", `${right} sur ${questions.length}. ${missed ? `${plural(missed, "question")} à revoir dans ${GAPS[0]} heures.` : "Tout est juste."}`), button("Continuer", "primary", home));
      },
    });
  }
  function startExam() {
    running = true;
    const questions = progress.drawExam(), given = new Map();
    ask1(questions, 0, {
      label: "Examen", correct: false,
      onAnswer: (q, ok) => given.set(q, ok),
      async onQuit() { if (await ask("Abandonner l'examen ?", "Tes réponses ne seront pas comptées.", "Abandonner", "Continuer l'examen")) home(); },
      onEnd() {
        const missed = questions.filter((q) => !given.get(q)), score = questions.length - missed.length;
        progress.recordExam(score);
        const list = el("ol", "", "missed");
        for (const q of missed) {
          const li = el("li");
          li.append(el("strong", q.question), el("p", `Réponse : ${q.answers[0]}. ${q.why}`), button(`Relire : ${lessons[q.lesson].title}`, "secondary", () => openLesson(q.lesson)));
          list.append(li);
        }
        show(
          el("h2", `${score} sur ${questions.length}`),
          el("p", score >= EXAM_PASS ? "Examen réussi." : `Il fallait ${EXAM_PASS}. Relis les cours ci-dessous, puis repasse l'examen un autre jour.`, score >= EXAM_PASS ? "pass" : ""),
          ...(missed.length ? [el("h3", "À revoir"), list] : []),
          button("Revenir aux révisions", "primary", home),
        );
      },
    });
  }

  // Une séance commencée reste en place quand on change d'espace.
  $("nav-reviser").addEventListener("click", () => { if (!running) home(); });
  setInterval(badge, 60000);
  home();
  return { refresh: () => { badge(); if (!running) home(); } };
}
