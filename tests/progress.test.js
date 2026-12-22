// Révisions espacées et examen blanc.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXAM_SIZE, createProgress } from "../src/progress.js";

const lessons = JSON.parse(readFileSync(new URL("../data/lessons.json", import.meta.url), "utf8"));
const HOUR = 3600e3;
function start(saved) {
  const clock = { t: 1e12 };
  let stored;
  const progress = createProgress(lessons, { saved, now: () => clock.t, save: (state) => { stored = JSON.stringify(state); } });
  return { progress, clock, stored: () => JSON.parse(stored) };
}

test("un cours acquis revient après 20 h, 72 h et 168 h, puis il est maîtrisé", () => {
  const { progress, clock, stored } = start();
  progress.recordLesson("rtc", 3);
  assert.equal(progress.nextDue(), Infinity);
  progress.recordLesson("rtc", 4);
  for (const hours of [20, 72, 168]) {
    clock.t += hours * HOUR - 1;
    assert.equal(progress.dueCount(), 0, `trop tôt : ${hours} h`);
    clock.t += 1;
    assert.equal(progress.dueCount(), 4);
    for (const q of progress.due()) progress.answer(q.key, true);
  }
  assert.ok(progress.isMastered("rtc"));
  assert.equal(progress.nextDue(), Infinity);
  assert.match(createProgress(lessons, { saved: stored() }).report(), /Horloge.*maîtrisé/); // survit à une fermeture
});
test("une erreur ramène la question au début, sans toucher aux autres", () => {
  const { progress, clock } = start();
  progress.recordLesson("rtc", 4);
  clock.t += 20 * HOUR;
  progress.due().forEach((q, i) => progress.answer(q.key, i > 0));
  assert.equal(progress.stage("rtc"), 0);
  clock.t += 20 * HOUR;
  assert.equal(progress.dueCount(), 1);
});
test("une séance est courte et alterne les sujets", () => {
  const { progress, clock } = start();
  for (const id of ["rtc", "rfid", "hold", "stamp"]) progress.recordLesson(id, 4);
  clock.t += 21 * HOUR;
  const session = progress.due();
  assert.equal(session.length, 12);
  assert.ok(session.every((q, i) => !i || q.lesson !== session[i - 1].lesson));
});
test("les cours acquis avant les révisions entrent dans le planning", () => {
  const { progress } = start({ results: { rtc: { score: 4, total: 4, date: "22/12/2026" } } });
  assert.equal(progress.stage("rtc"), 0);
});
test("l'examen a 20 questions différentes et couvre tous les cours", () => {
  for (let i = 0; i < 50; i++) {
    const exam = start().progress.drawExam();
    assert.equal(new Set(exam.map((q) => q.key)).size, EXAM_SIZE);
    assert.equal(new Set(exam.map((q) => q.lesson)).size, Object.keys(lessons).length);
    assert.ok(exam.every((q) => q.question && q.answers.length === 4 && q.why));
  }
});
