// Progression de l'étudiant : cours acquis, révisions espacées et examens blancs.
// Aucun accès à la page : ce module se teste seul.
const HOUR = 3600e3;
export const GAPS = [20, 72, 168]; // heures avant la 1re, la 2e et la 3e révision d'une question
export const EXAM_SIZE = 20, EXAM_PASS = 18, SESSION_SIZE = 12;
const MASTERED = GAPS.length;

export function createProgress(lessons, { saved = {}, save = () => {}, now = () => Date.now() } = {}) {
  const ids = Object.keys(lessons);
  const state = { results: {}, cards: {}, exams: [], ...saved };
  const keysOf = (id) => lessons[id].quiz.map((_, n) => `${id}/${n}`);
  const split = (key) => { const [id, n] = key.split("/"); return { key, lesson: id, ...lessons[id]?.quiz[n] }; };
  const isDone = (id) => Boolean(state.results[id] && state.results[id].score === state.results[id].total);
  const later = (stage) => ({ stage, due: stage < MASTERED ? now() + GAPS[stage] * HOUR : null });
  function plan(id) { for (const key of keysOf(id)) state.cards[key] ??= later(0); }
  // Cours acquis avant l'arrivée des révisions : ils entrent maintenant dans le planning.
  for (const id of ids) if (isDone(id)) plan(id);

  function shuffle(list, random) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    return copy;
  }
  const active = () => Object.entries(state.cards).filter(([key, card]) => card.due !== null && split(key).question);

  return {
    isDone,
    result: (id) => state.results[id],
    recordLesson(id, score) {
      const total = lessons[id].quiz.length;
      if (!state.results[id] || score >= state.results[id].score) state.results[id] = { score, total, date: new Date(now()).toLocaleDateString("fr-FR") };
      if (isDone(id)) plan(id);
      save(state);
    },
    doneCount: () => ids.filter(isDone).length,
    total: ids.length,

    // Questions à revoir maintenant. Les sujets alternent : on apprend mieux à les distinguer.
    due() {
      const ready = active().filter(([, card]) => card.due <= now()).sort((a, b) => a[1].due - b[1].due).slice(0, SESSION_SIZE).map(([key]) => split(key));
      const rank = (q) => ready.filter((other) => other.lesson === q.lesson).indexOf(q);
      return ready.sort((a, b) => rank(a) - rank(b));
    },
    dueCount: () => active().filter(([, card]) => card.due <= now()).length,
    nextDue: () => Math.min(...active().map(([, card]) => card.due)), // Infinity si rien n'est prévu
    answer(key, right) {
      state.cards[key] = later(right ? state.cards[key].stage + 1 : 0);
      save(state);
    },
    // Révisions réussies sur trois, pour la question la moins avancée. null : cours pas encore acquis.
    stage(id) {
      const cards = keysOf(id).map((key) => state.cards[key]);
      return cards.every(Boolean) ? Math.min(...cards.map((card) => card.stage)) : null;
    },
    isMastered(id) { return this.stage(id) === MASTERED; },
    masteredCount() { return ids.filter((id) => this.isMastered(id)).length; },

    // Au moins une question par cours, puis un complément tiré au hasard.
    drawExam(random = Math.random) {
      const first = ids.map((id) => keysOf(id)[Math.floor(random() * lessons[id].quiz.length)]);
      const rest = shuffle(ids.flatMap(keysOf).filter((key) => !first.includes(key)), random);
      return shuffle([...first, ...rest.slice(0, EXAM_SIZE - first.length)], random).map(split);
    },
    recordExam(score) { state.exams.push({ score, date: new Date(now()).toLocaleDateString("fr-FR") }); save(state); },
    get exams() { return state.exams; },
    get bestExam() { return Math.max(0, ...state.exams.map((exam) => exam.score)); },

    report() {
      const line = (id) => {
        const result = state.results[id], stage = this.stage(id);
        if (!result) return "pas encore fait";
        const review = stage === null ? "" : stage === MASTERED ? ", maîtrisé" : `, révision ${stage} sur ${MASTERED}`;
        return `${result.score}/${result.total} le ${result.date}${review}`;
      };
      const last = state.exams.at(-1);
      return [
        `Dial 3D, bilan du ${new Date(now()).toLocaleDateString("fr-FR")}`,
        `Cours acquis : ${this.doneCount()} sur ${ids.length}`,
        `Cours maîtrisés après trois révisions : ${this.masteredCount()} sur ${ids.length}`,
        last ? `Examen blanc : ${last.score}/${EXAM_SIZE} le ${last.date}, meilleur ${this.bestExam}/${EXAM_SIZE}, ${state.exams.length} passage(s)` : "Examen blanc : pas encore passé",
        ...ids.map((id) => `- ${lessons[id].title} : ${line(id)}`),
      ].join("\n");
    },
  };
}
