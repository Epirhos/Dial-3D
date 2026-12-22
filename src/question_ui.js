// Une question à quatre réponses. Correction immédiate pour apprendre, ou simple choix pendant un examen.
export const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
export function button(text, className, action) {
  const node = el("button", text, className);
  node.type = "button";
  node.onclick = action;
  return node;
}

export function createQuestion({ question, answers, why }, { title = question, correct = true, onAnswer }) {
  const group = el("fieldset", "", "question-box"), feedback = el("p", "", "feedback");
  feedback.setAttribute("role", "status");
  group.append(el("legend", title));
  const order = answers.map((text, i) => ({ text, right: i === 0, rank: Math.random() })).sort((a, b) => a.rank - b.rank);
  const buttons = order.map(({ text, right }) => {
    const node = button(text, "answer", () => {
      if (!correct) { // examen : le choix peut encore changer, rien n'est révélé
        buttons.forEach((other) => other.setAttribute("aria-pressed", other === node));
        onAnswer(right);
        return;
      }
      buttons.forEach((other, i) => { other.setAttribute("aria-disabled", "true"); other.onclick = null; if (order[i].right) other.classList.add("right"); });
      if (!right) node.classList.add("wrong");
      feedback.textContent = `${right ? "Juste." : `Non. Réponse : ${answers[0]}.`} ${why}`;
      feedback.classList.add(right ? "pass" : "fail");
      onAnswer(right);
    });
    return node;
  });
  group.append(...buttons, feedback);
  return group;
}
