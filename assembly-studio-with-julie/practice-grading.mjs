const assignmentKey = (topicId,questionId) => topicId+"/"+questionId;

function activityLine(entry,prefix) {
  if (!Array.isArray(entry.lines)) return undefined;
  return entry.lines.find(line=>typeof line === "string" && line.startsWith(prefix))?.slice(prefix.length);
}

function checkedAnswer(entry) {
  const answer = entry.answer ?? activityLine(entry,"Answer entered: ");
  const result = activityLine(entry,"Result: ");
  const correct = typeof entry.correct === "boolean" ? entry.correct :
    result === "Correct" ? true : result === "Incorrect" ? false : undefined;
  if (typeof answer !== "string" || typeof correct !== "boolean") return undefined;
  return {answer,correct};
}

function validCaseScore(score) {
  return Number.isSafeInteger(score?.passed) && Number.isSafeInteger(score.total) &&
    score.total > 0 && score.passed >= 0 && score.passed <= score.total;
}

function checkedCases(entry) {
  if (validCaseScore(entry.caseScore)) return entry.caseScore;
  if (!Array.isArray(entry.lines)) return undefined;
  for (const line of entry.lines) {
    const match = typeof line === "string" && /^(\d+) of (\d+) cases passed using the assignment inputs\.$/.exec(line);
    if (!match) continue;
    const score = {passed:Number(match[1]),total:Number(match[2])};
    if (validCaseScore(score)) return score;
  }
  return undefined;
}

export function buildPracticeGrade({version,scopeTitle,sections=[],entries=[],exportedAt=new Date().toISOString()}) {
  const questions = new Map();
  const grades = sections.map(section=>{
    const summary = {id:section.id,title:section.title,earned:0,total:section.questions.length,checked:0};
    for (const question of section.questions) {
      questions.set(assignmentKey(section.id,question.id),{summary,question});
    }
    return summary;
  });
  const loadSources = new Map();
  const caseResults = new Map();

  // Replay the log in recorded order so revealing an explanation only affects later checks.
  for (const entry of entries) {
    if (!entry) continue;
    const key = assignmentKey(entry.topicId,entry.questionId);
    const state = questions.get(key);
    if (!state) continue;
    switch (entry.kind) {
      case "reveal":
        state.revealed = true;
        break;
      case "quiz-check": {
        const attempt = checkedAnswer(entry);
        if (!attempt) break;
        state.latest = attempt;
        if (attempt.correct && !state.revealed && !state.credited) state.credited = attempt;
        break;
      }
      case "assemble": {
        const source = entry.sourceKind ?? activityLine(entry,"Source: ");
        if (entry.loadId && source) loadSources.set(entry.loadId,source);
        break;
      }
      case "cases": {
        const score = checkedCases(entry);
        if (!score) break;
        // Four prompts in the division assignment share the same required cases.
        const sharedDivision = entry.topicId === "division";
        caseResults.set(sharedDivision ? entry.topicId : key,{
          title:sharedDivision ? state.summary.title : state.question.title,
          passed:score.passed,
          total:score.total,
          sourceKind:score.sourceKind || loadSources.get(entry.loadId) || "unknown",
        });
        break;
      }
    }
  }

  const answers = [];
  for (const {summary,question,credited,latest} of questions.values()) {
    if (!latest) continue;
    summary.checked++;
    const earned = Number(Boolean(credited));
    summary.earned += earned;
    const result = credited ?? latest;
    answers.push({
      topicTitle:summary.title,
      questionTitle:question.title,
      prompt:question.prompt,
      code:question.code,
      answer:result.answer,
      status:earned ? "Correct before reveal" : result.correct ? "Correct after reveal" : "Incorrect",
      earned,
    });
  }
  const quiz = grades.reduce((sum,grade)=>{
    sum.earned += grade.earned;
    sum.total += grade.total;
    sum.checked += grade.checked;
    return sum;
  },{earned:0,total:0,checked:0});
  quiz.percent = quiz.total ? Math.round(1000*quiz.earned/quiz.total)/10 : 0;

  const checks = [...caseResults.values()];
  const coding = checks.reduce((sum,check)=>{
    sum.passed += check.passed;
    sum.total += check.total;
    return sum;
  },{passed:0,total:0,checks});
  return {version,scopeTitle,exportedAt,quiz,coding,sections:grades,answers};
}
