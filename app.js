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
      if (record && typeof record === "object") {
        const lastScoredChoice = record.lastScoredChoice ?? record.lastChoice;
        const hasScoredChoice = lastScoredChoice === "true" || lastScoredChoice === "false";
        // Re-evaluate historical answers when the answer key is corrected, without discarding attempts.
        const wrong = gradable(question) && hasScoredChoice
          ? (lastScoredChoice === "true") !== question.answer
          : gradable(question) && question.answer_revised && !hasScoredChoice
            ? true
            : Boolean(record.wrong);
        history.set(question.id, { ...record, wrong });
      }
    }
  } catch {
    byId("storage-warning").hidden = false;
  }
}

// Keep all original exam records, but avoid repeated identical statements in progress-driven modes.
function questionKey(question) {
  return question.english.trim().toLowerCase().replace(/\s+/g, " ");
}

function selectedYear(question) {
  return !year.value || String(question.date?.getUTCFullYear()) === year.value;
}

function uniqueQuestions(items) {
  const best = new Map();
  const priority = { official: 4, verified: 3, draft_solution: 2, lecture_based: 1 };
  for (const question of items) {
    const key = questionKey(question);
    const previous = best.get(key);
    if (!previous || (priority[question.answer_status] ?? 0) > (priority[previous.answer_status] ?? 0)) best.set(key, question);
  }
  return [...best.values()];
}

function progressState() {
  const seen = new Set();
  const review = new Map();
  for (const question of bank) {
    const record = history.get(question.id);
    if (!record) continue;
    const key = questionKey(question);
    seen.add(key);
    if (!gradable(question)) continue;
    const needsRetry = Boolean(record.wrong || record.lastChoice === "skip");
    const timestamp = Number(record.answeredAt) || 0;
    const previous = review.get(key);
    // New answers resolve the same exact statement across exam records.
    // Older records lack timestamps: retain a retry if any old record was wrong/skipped.
    if (!previous || timestamp > previous.timestamp) {
      review.set(key, { timestamp, needsRetry });
    } else if (timestamp === previous.timestamp) {
      review.set(key, { timestamp, needsRetry: needsRetry || previous.needsRetry });
    }
  }
  return { seen, review };
}

function newQuestionPool() {
  const { seen } = progressState();
  return uniqueQuestions(bank.filter(question => selectedYear(question) && gradable(question) && !seen.has(questionKey(question))));
}

function retryQuestionPool() {
  const { review } = progressState();
  return uniqueQuestions(bank.filter(question => selectedYear(question) && gradable(question) && review.get(questionKey(question))?.needsRetry));
}

function updateHistory() {
  byId("history").textContent = `On this device · ${history.size} exam records seen · ${newQuestionPool().length} new questions remaining · ${retryQuestionPool().length} to retry (selected years)`;
}

function startSession(focus = false) {
  if (mode.value === "practice") {
    questions = newQuestionPool();
  } else if (mode.value === "wrong") {
    questions = retryQuestionPool();
  } else {
    questions = bank.filter(question => selectedYear(question) && (mode.value === "unscored" ? !gradable(question) : gradable(question)));
  }
  if (mode.value === "random10") questions = uniqueQuestions(questions);
  updateHistory();
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  if (mode.value === "random10") questions = questions.slice(0, 10);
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
      practice: "All new scored questions in this selection have been attempted or skipped. Try Wrong / skipped review or All scored questions.",
      random: "There are no scored questions for this selection.",
      random10: "There are no scored questions for this selection.",
      wrong: "No wrong or skipped questions remain in this selection.",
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
  byId("progress-label").textContent = `Question ${index + 1} of ${questions.length} · ${questions.length - index} remaining`;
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

  const lastScoredChoice = !skipped && gradable(question)
    ? choice
    : previous?.lastScoredChoice ?? (["true", "false"].includes(previous?.lastChoice) ? previous.lastChoice : undefined);
  history.set(question.id, { attempts: (previous?.attempts ?? 0) + 1, lastChoice: choice, lastScoredChoice, wrong, answeredAt: Date.now() });
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(history)));
  } catch {
    byId("storage-warning").hidden = false;
  }

  showScore();
  updateHistory();
  byId("progress").value = index + 1;
  byId("progress-label").textContent = `Question ${index + 1} of ${questions.length} · ${questions.length - index - 1} remaining`;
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
  const formatReference = (ref) => {
    if (!ref?.file) return "";
    const slideLabel = Number.isInteger(ref.slide_number) ? `Slide ${ref.slide_number}` : "";
    const pdfPage = Number.isInteger(ref.page) && ref.page > 0 ? `PDF page ${ref.page}` : "";
    const location = [slideLabel, pdfPage].filter(Boolean).join(" · ");
    const support = ref.reference_type === "topic_support" ? " (related topic/derivation, not an official answer)" : "";
    return `${ref.file}${location ? " — " + location : ""}${support}`;
  };
  const references = [slide, ...(question.extra_slide_references ?? [])].map(formatReference).filter(Boolean);
  const lectureNote = question.current_lecture_note?.trim();
  const lectureText = [references.length ? "Current lecture: " + references.join("; ") : "", lectureNote].filter(Boolean).join(" · ");
  byId("slide-reference").textContent = lectureText;
  byId("slide-reference").hidden = !lectureText;
  byId("feedback").hidden = false;
  byId("next").textContent = index + 1 === questions.length ? "Finish session" : "Next question";
  byId("next").hidden = false;
  byId("feedback").focus();
}

async function init() {
  try {
    const response = await fetch("./avs_true_false_questions.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("Question file unavailable");
    const data = await response.json();
    if (!Array.isArray(data.questions)) throw new Error("Invalid question file");
    bank = data.questions.map((question) => ({
      ...question,
      // The January 2026 source PDF has a November 2025 header; use its filename for filtering.
      date: /^exam_2026_01_19(?:\(\d+\))?\.pdf$/i.test(question.source_file) ? examDate(question.source_file) : question.exam_date ? new Date(question.exam_date + "T00:00:00Z") : examDate(question.source_file),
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
byId("reset-session").addEventListener("click", () => {
  if (!window.confirm("Start a completely new session? All saved AVS answers, wrong/skipped questions and progress will be cleared on this device. This cannot be undone.")) return;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    byId("storage-warning").hidden = false;
  }
  history.clear();
  if (mode.value === "wrong") mode.value = "practice";
  startSession(true);
});
byId("translate").addEventListener("click", () => showTranslation(byId("translation").hidden));
byId("next").addEventListener("click", () => {
  if (!answered) return;
  index++;
  showQuestion(true);
});
answerButtons.forEach((button) => button.addEventListener("click", () => submit(button.dataset.answer)));

init();
