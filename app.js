"use strict";

const byId = (id) => document.getElementById(id);
const mode = byId("mode");
const year = byId("year");
const answerButtons = [...document.querySelectorAll("[data-answer]")];
const storageKey = "avs-audio-practice-v1";
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
let bank = [];
let questions = [];
let index = 0;
let score = 0;
let answered = false;
const history = new Map();

function examDate(filename) {
  const match = /^exam_?(\d{1,4})_(\d{1,2})_(\d{1,4})(?:\(\d+\))?\.pdf$/i.exec(filename);
  if (!match) return null;
  const [, first, month, last] = match;
  const [yearPart, day] = first.length === 4 ? [first, last] : [last, first];
  const date = new Date(Date.UTC(Number(yearPart), Number(month) - 1, Number(day)));
  return date.getUTCFullYear() === Number(yearPart) &&
    date.getUTCMonth() + 1 === Number(month) && date.getUTCDate() === Number(day) ? date : null;
}

const scoredStatuses = new Map([
  ["official", "Official"],
  ["verified", "Verified"],
  ["draft_solution", "Draft solution"],
  ["lecture_based", "Lecture-based"]
]);

function answerStatus(question) {
  if (question.answer_status === "needs_review") return "Needs review";
  if (typeof question.answer !== "boolean") return "Not available";
  return scoredStatuses.get(question.answer_status) ?? "Unverified";
}

function gradable(question) {
  return typeof question.answer === "boolean" && scoredStatuses.has(question.answer_status);
}

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    for (const question of bank) {
      const record = saved?.[question.id];
      if (record && typeof record === "object") history.set(question.id, record);
    }
  } catch {
    byId("storage-warning").hidden = false;
  }
}

function updateHistory() {
  const missed = bank.filter((question) => gradable(question) && history.get(question.id)?.wrong).length;
  byId("history").textContent = `On this device · ${history.size} questions seen · ${missed} to retry`;
}

function startSession(focus = false) {
  questions = bank.filter((question) => {
    if (year.value && String(question.date?.getUTCFullYear()) !== year.value) return false;
    if (mode.value === "unscored") return !gradable(question);
    return gradable(question) && (mode.value !== "wrong" || history.get(question.id)?.wrong);
  });
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  index = 0;
  score = 0;
  showQuestion(focus);
}

function showQuestion(focus) {
  const question = questions[index];
  byId("card").hidden = !question;
  byId("summary").hidden = Boolean(question);
  if (!question) {
    byId("summary-title").textContent = questions.length ? "Session complete" : "No questions in this session";
    const emptyMessages = {
      practice: "This selection has no answers eligible for scoring. Choose Unscored review to browse questions.",
      wrong: "There are no saved wrong answers for this selection. Missed scored questions appear here.",
      unscored: "This selection has no questions for unscored review."
    };
    byId("summary-text").textContent = questions.length
      ? `${questions.length} questions completed · ${mode.value === "unscored" ? "Unscored review" : `Final score ${score}`}`
      : emptyMessages[mode.value];
    if (focus) byId("summary-title").focus();
    return;
  }
  answered = false;
  byId("progress").max = questions.length;
  byId("progress").value = index;
  byId("progress-label").textContent = `Question ${index + 1} of ${questions.length}`;
  showScore();
  byId("date").textContent = question.date ? dateFormat.format(question.date) : "Exam date unavailable";
  byId("status").textContent = question.status;
  byId("question").textContent = question.english;
  byId("source").textContent = `${question.source_file} · Item ${question.question_label}`;
  byId("translation").textContent = question.chinese ?? "";
  byId("translate").disabled = !question.chinese?.trim();
  byId("translation-note").textContent = byId("translate").disabled ? "Chinese translation unavailable." : "";
  showTranslation(false);
  byId("feedback").hidden = true;
  byId("next").hidden = true;
  answerButtons.forEach((button) => { button.disabled = false; });
  if (focus) byId("question").focus();
}

function showTranslation(visible) {
  byId("translation").hidden = !visible;
  byId("translate").textContent = visible ? "Hide Chinese" : "Show Chinese";
  byId("translate").setAttribute("aria-expanded", String(visible));
}

function showScore() {
  byId("score").textContent = mode.value === "unscored" ? "Unscored review" : `Score ${score}`;
}

function submit(choice) {
  if (answered || !questions[index]) return;
  answered = true;
  const question = questions[index];
  const previous = history.get(question.id);
  let wrong = previous?.wrong ?? false;
  const reviewMessages = {
    "Needs review": "The answer needs review. No points awarded.",
    Unverified: "The supplied answer is unverified. No points awarded.",
    "Not available": "No answer is available. No points awarded."
  };
  let result = reviewMessages[question.status];
  const skipped = choice === "skip";
  if (gradable(question)) {
    const correctAnswer = question.answer ? "True" : "False";
    let outcome = "Skipped (0 points)";
    if (!skipped) {
      wrong = (choice === "true") !== question.answer;
      score += wrong ? -1 : 1;
      outcome = wrong ? "Incorrect (−1 point)" : "Correct (+1 point)";
    }
    result = `${outcome}. Correct answer: ${correctAnswer} (${question.status}).`;
  } else if (skipped) {
    result = `Skipped. ${result}`;
  }

  history.set(question.id, { attempts: (previous?.attempts ?? 0) + 1, lastChoice: choice, wrong });
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(history)));
  } catch {
    byId("storage-warning").hidden = false;
  }

  showScore();
  updateHistory();
  byId("progress").value = index + 1;
  answerButtons.forEach((button) => { button.disabled = true; });
  byId("result").textContent = result;
  const hasSolution = question.answer_status === "official" || question.answer_status === "draft_solution";
  const solution = hasSolution ? question.answer_source : "";
  byId("answer-reference").textContent = solution ? `Reference: ${solution}` : "";
  byId("answer-reference").hidden = !solution;

  const englishExplanation = question.explanation_en?.trim();
  byId("explanation-en").textContent = englishExplanation || "";
  byId("explanation-en").hidden = !englishExplanation;
  const chineseExplanation = question.explanation_zh?.trim();
  byId("explanation").textContent = chineseExplanation || "";
  byId("explanation").hidden = !chineseExplanation;

  const slide = question.slide_topic_reference;
  const page = Number.isInteger(slide?.page) && slide.page > 0 ? `, page ${slide.page}` : "";
  byId("slide-reference").textContent = slide?.file ? `Lecture slide: ${slide.file}${page}` : "";
  byId("slide-reference").hidden = !slide?.file;
  byId("feedback").hidden = false;
  byId("next").textContent = index + 1 === questions.length ? "Finish session" : "Next question";
  byId("next").hidden = false;
  byId("feedback").focus();
}

async function init() {
  try {
    const response = await fetch("./avs_true_false_questions.json");
    if (!response.ok) throw new Error("Question file unavailable");
    const data = await response.json();
    if (!Array.isArray(data.questions)) throw new Error("Invalid question file");
    bank = data.questions.map((question) => ({
      ...question,
      date: question.exam_date ? new Date(question.exam_date + "T00:00:00Z") : examDate(question.source_file),
      status: answerStatus(question)
    }));
    const years = new Set(bank.flatMap((question) => question.date ? [question.date.getUTCFullYear()] : []));
    for (const examYear of [...years].sort((a, b) => b - a)) {
      year.add(new Option(String(examYear), String(examYear)));
    }
    mode.value = bank.some(gradable) ? "practice" : "unscored";
    readHistory();
    updateHistory();
    startSession();
    byId("loading").hidden = true;
    byId("app").hidden = false;
  } catch {
    byId("loading").textContent = "Could not load questions. Serve the site over HTTP and keep the JSON file beside index.html.";
  }
}

mode.addEventListener("change", () => startSession());
year.addEventListener("change", () => startSession());
byId("restart").addEventListener("click", () => startSession(true));
byId("translate").addEventListener("click", () => showTranslation(byId("translation").hidden));
byId("next").addEventListener("click", () => {
  if (!answered) return;
  index++;
  showQuestion(true);
});
answerButtons.forEach((button) => button.addEventListener("click", () => submit(button.dataset.answer)));

init();
