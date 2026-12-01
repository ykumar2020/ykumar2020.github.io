import {examQuestions} from "./practice-exam.mjs";
import {createPracticeActivity,formatPracticeActivity} from "./practice-activity-log.mjs";
import {binaryQuestions,divisionQuestions,extraCreditQuestions} from "./practice-labs.mjs";
import {warmupQuestions} from "./practice-warmup.mjs";
import {mountPracticeLab} from "./practice-lc3.mjs";
import {buildPracticeGrade} from "./practice-grading.mjs";
import {createPracticeReportPdf} from "./practice-report-pdf.mjs";

const assignments = [
  {id:"exam",title:"Final exam review",build:examQuestions},
  {id:"binary",title:"Binary program trace",build:binaryQuestions},
  {id:"warmup",title:"Lab 3 · LC-3 warm-up",build:warmupQuestions},
  {id:"division",title:"Lab 4 · LC-3 division",build:divisionQuestions},
  {id:"extra-credit",title:"CPS 2390 extra credit",build:extraCreditQuestions},
];
const choices = [1,2,3,4,5];
const $ = id=>document.getElementById(id);
const activity = createPracticeActivity(tabStorage());
const lab = mountPracticeLab(recordActivity);
const params = new URL(location.href).searchParams;
let version = choices.includes(Number(params.get("version"))) ? Number(params.get("version")) : 1;
let topic = Math.max(0,assignments.findIndex(entry=>entry.id === params.get("topic")));
let position = 0;
let sections;
let preparedReport;

function active() {
  return sections[topic].questions[position];
}

function keyFor(section,question) {
  return version+"/"+section.id+"/"+question.id;
}

function key() {
  return keyFor(sections[topic],active());
}

function attempt() {
  return activity.attempts.get(key()) ?? {value:"",status:""};
}

function tabStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

function scopeIsVersion() {
  return $("activity-scope").value === "version";
}

function scopedEntries() {
  const entries = activity.entries(version);
  return scopeIsVersion() ? entries : entries.filter(event=>event.topicId === sections[topic].id);
}

function updateActivityControl() {
  const entries = scopedEntries();
  const count = entries.reduce((total,event)=>total+(event.count ?? 1),0);
  $("download-activity").disabled = count === 0;
  $("open-graded-report").disabled = !entries.some(event=>event.kind === "quiz-check" || event.kind === "cases");
  const scope = scopeIsVersion() ? "this version" : "this assignment";
  $("activity-count").textContent = count ? count+" recorded "+(count === 1 ? "action" : "actions")+" for "+scope+"." :
    "No activity recorded for "+scope+" yet.";
  if (!activity.persistent) {
    $("activity-help").textContent = "Download before refreshing this tab. Upload the one-page results PDF to Canvas.";
  }
}

function recordActivity(event) {
  const section = sections[topic];
  const question = active();
  activity.add(version,{
    ...event,
    topicId:section.id,
    topicTitle:section.title,
    questionId:question.id,
    questionTitle:question.title,
  });
  updateActivityControl();
}

function reportScope() {
  const entireVersion = scopeIsVersion();
  const selected = sections[topic];
  return {
    version,
    scopeTitle:entireVersion ? "Entire practice version" : selected.title,
    sections:entireVersion ? sections : [selected],
    entries:scopedEntries(),
    exportedAt:new Date().toISOString(),
    filename:"assembly-studio-v"+version+(entireVersion ? "" : "-"+selected.id),
  };
}

function downloadFile(blob,filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}

function downloadActivity() {
  const scope = reportScope();
  const {entries} = scope;
  if (!entries.length) return;
  const checked = new Set(entries.filter(entry=>entry.kind === "quiz-check").map(entry=>entry.topicId+"/"+entry.questionId));
  const text = formatPracticeActivity({
    ...scope,
    grade:buildPracticeGrade(scope),
    sections:scope.sections.map(section=>({
      title:section.title,
      total:section.questions.length,
      checked:section.questions.filter(question=>checked.has(section.id+"/"+question.id)).length,
      solved:section.questions.filter(question=>activity.attempts.get(keyFor(section,question))?.status === "correct").length,
    })),
  });
  downloadFile(new Blob([text],{type:"text/plain;charset=utf-8"}),scope.filename+"-activity.txt");
}

function openGradedReport() {
  const scope = reportScope();
  const grade = buildPracticeGrade(scope);
  if (!grade.quiz.checked && !grade.coding.total) return;
  preparedReport = {grade,filename:scope.filename+"-results.pdf"};
  $("report-scope").textContent = "Version "+grade.version+" · "+grade.scopeTitle;
  const quiz = grade.quiz;
  $("report-grade").textContent = "Quiz score "+quiz.earned+" / "+quiz.total+" ("+quiz.percent+"%) · "+quiz.checked+" checked";
  const cases = $("report-cases");
  cases.hidden = !grade.coding.total;
  cases.textContent = "LC-3 cases "+grade.coding.passed+" / "+grade.coding.total+" passed";
  $("graded-report").showModal();
}

async function downloadGradedReport(event) {
  event.preventDefault();
  if (!preparedReport) return;
  const identity = {};
  for (const key of ["name","id"]) {
    const input = $("report-"+key);
    identity[key] = input.value.trim();
    if (!identity[key]) {
      input.setCustomValidity("Enter your student "+(key === "id" ? "ID" : "name")+".");
      input.reportValidity();
      return;
    }
  }
  const {grade,filename} = preparedReport;
  const button = $("report-download");
  const status = $("report-status");
  button.disabled = true;
  status.dataset.tone = "";
  status.textContent = "Creating the one-page PDF…";
  try {
    const pdf = await createPracticeReportPdf(grade,identity);
    downloadFile(pdf,filename);
    $("graded-report").close();
  } catch (error) {
    status.dataset.tone = "retry";
    status.textContent = "Could not create the PDF. "+error.message;
  } finally {
    button.disabled = false;
  }
}

function resetReportForm() {
  $("report-form").reset();
  for (const key of ["name","id"]) $("report-"+key).setCustomValidity("");
  $("report-status").textContent = "";
  preparedReport = undefined;
}

function button(label,className) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = className;
  control.textContent = label;
  return control;
}

function normalized(value,question) {
  const clean = value.trim().replace(/−/g,"-");
  switch (question.format) {
    case "integer": {
      const number = /^[+-]?\d{1,3}(,\d{3})+$/.test(clean) ? clean.replaceAll(",","") : clean;
      return /^[+-]?\d+$/.test(number) ? String(Number(number)) : null;
    }
    case "binary": {
      const bits = clean.toLowerCase().replace(/^0b/,"").replace(/[\s_]/g,"");
      return /^[01]+$/.test(bits) ? bits : null;
    }
    case "hex": {
      const digits = clean.toLowerCase().replace(/^(0x|x)/,"");
      return /^[\da-f]+$/.test(digits) ? digits.replace(/^0+(?=.)/,"") : null;
    }
    default:
      return question.caseSensitive ? value : clean.replace(/\s+/g," ").toLowerCase();
  }
}

function isCorrect(value,question) {
  if (question.type === "choice") return value === question.answer;
  const expected = normalized(String(question.answer),question);
  const actual = normalized(value,question);
  return actual !== null && actual === expected;
}

function updateProgress() {
  let count = 0;
  let solved = 0;
  for (const section of sections) {
    const done = section.questions.filter(q=>activity.attempts.get(keyFor(section,q))?.status === "correct").length;
    count += section.questions.length;
    solved += done;
    section.progress.textContent = done+"/"+section.questions.length;
  }
  $("progress").max = count;
  $("progress").value = solved;
  $("score").textContent = solved+" / "+count;
}

function updateFeedback(status) {
  const feedback = $("feedback");
  const question = active();
  feedback.dataset.tone = status;
  if (status === "correct") feedback.textContent = "Correct. "+question.explanation;
  else if (status === "retry") feedback.textContent = "Try again. Use the hint to check your reasoning.";
  else if (status === "reviewed") feedback.textContent = "Answer: "+question.answer+"\n"+question.explanation;
  else feedback.textContent = "";
}

function inputChanged(value) {
  activity.remember(key(),{value,status:""});
  updateFeedback("");
  updateProgress();
}

function renderAnswer(question,previous) {
  const fields = $("answer-fields");
  if (question.type === "choice") {
    const group = document.createElement("fieldset");
    group.className = "practice-options";
    const legend = document.createElement("legend");
    legend.className = "sr-only";
    legend.textContent = "Choose an answer";
    group.append(legend);
    const offset = (position+version+topic)%question.options.length;
    const displayed = [...question.options.slice(offset),...question.options.slice(0,offset)];
    for (const option of displayed) {
      const label = document.createElement("label");
      label.className = "practice-option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "answer";
      input.value = option;
      input.checked = previous === option;
      input.addEventListener("change",()=>inputChanged(option));
      label.append(input,document.createTextNode(option));
      group.append(label);
    }
    fields.replaceChildren(group);
  } else {
    const label = document.createElement("label");
    label.htmlFor = "text-answer";
    label.className = "practice-answer-label";
    const labels = {integer:"Answer in decimal",binary:"Answer in binary",hex:"Answer in hexadecimal"};
    label.textContent = labels[question.format] ?? "Your answer";
    const input = document.createElement("input");
    input.id = "text-answer";
    input.className = "practice-text-answer";
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.maxLength = 250;
    input.value = previous;
    input.addEventListener("input",()=>inputChanged(input.value));
    fields.replaceChildren(label,input);
  }
}

function selectQuestion(nextTopic,nextPosition,focus=false) {
  const changedTopic = nextTopic !== topic;
  topic = nextTopic;
  position = nextPosition;
  const section = sections[topic];
  const question = active();
  const previous = attempt();
  for (const [index,entry] of sections.entries()) entry.control.setAttribute("aria-pressed",String(index === topic));
  const menu = $("question-select");
  if (changedTopic || menu.dataset.topic !== section.id || menu.dataset.version !== String(version)) {
    menu.replaceChildren(...section.questions.map(({title},i)=>new Option(String(i+1)+". "+title,String(i))));
    menu.dataset.topic = section.id;
    menu.dataset.version = String(version);
  }
  menu.value = String(position);
  $("question-position").textContent = section.title+" · "+(position+1)+" / "+section.questions.length;
  $("question-title").textContent = question.title;
  $("question-prompt").textContent = question.prompt;
  const code = $("question-code");
  code.hidden = !question.code;
  code.tabIndex = question.code ? 0 : -1;
  code.textContent = question.code ?? "";
  $("hint").hidden = true;
  $("hint").textContent = question.hint;
  $("hint-button").textContent = "Show hint";
  $("hint-button").setAttribute("aria-expanded","false");
  renderAnswer(question,previous.value);
  updateFeedback(previous.status);
  $("prev-question").disabled = topic === 0 && position === 0;
  $("next-question").disabled = topic === sections.length-1 && position === section.questions.length-1;
  lab.open(question.lab,key());
  updateActivityControl();
  const url = new URL(location.href);
  url.searchParams.set("version",version);
  url.searchParams.set("topic",section.id);
  url.searchParams.set("question",question.id);
  window.history.replaceState(null,"",url);
  if (focus) $("question-title").focus();
}

function switchVersion(next,requestedQuestion) {
  version = next;
  sections = assignments.map((assignment,index)=>{
    const control = button(assignment.title,"button");
    const progress = document.createElement("small");
    progress.setAttribute("aria-label","Questions solved");
    control.append(progress);
    control.addEventListener("click",()=>selectQuestion(index,0,true));
    return {...assignment,questions:assignment.build(version),control,progress};
  });
  $("topics").replaceChildren(...sections.map(section=>section.control));
  for (const control of $("versions").children) control.setAttribute("aria-pressed",String(Number(control.value) === version));
  const match = sections[topic].questions.findIndex(question=>question.id === requestedQuestion);
  updateProgress();
  selectQuestion(topic,match < 0 ? 0 : match);
}

for (const value of choices) {
  const control = button(String(value),"button");
  control.value = String(value);
  control.setAttribute("aria-label","Version "+value);
  control.addEventListener("click",()=>{
    if (value !== version) switchVersion(value,active().id);
  });
  $("versions").append(control);
}

$("question-select").addEventListener("change",event=>selectQuestion(topic,Number(event.target.value),true));
$("prev-question").addEventListener("click",()=>{
  if (position > 0) selectQuestion(topic,position-1,true);
  else if (topic > 0) selectQuestion(topic-1,sections[topic-1].questions.length-1,true);
});
$("next-question").addEventListener("click",()=>{
  if (position+1 < sections[topic].questions.length) selectQuestion(topic,position+1,true);
  else if (topic+1 < sections.length) selectQuestion(topic+1,0,true);
});
$("question-form").addEventListener("submit",event=>{
  event.preventDefault();
  const {value} = attempt();
  if (!value.trim()) {
    $("feedback").dataset.tone = "retry";
    $("feedback").textContent = active().type === "choice" ? "Choose an answer first." : "Enter an answer first.";
    return;
  }
  const status = isCorrect(value,active()) ? "correct" : "retry";
  activity.remember(key(),{value,status});
  updateFeedback(status);
  updateProgress();
  recordActivity({
    kind:"quiz-check",
    label:"Checked quiz answer",
    answer:value,
    correct:status === "correct",
    lines:["Answer entered: "+value,"Result: "+(status === "correct" ? "Correct" : "Incorrect")],
  });
});
$("hint-button").addEventListener("click",event=>{
  const hint = $("hint");
  hint.hidden = !hint.hidden;
  event.target.textContent = hint.hidden ? "Show hint" : "Hide hint";
  event.target.setAttribute("aria-expanded",String(!hint.hidden));
  if (!hint.hidden) recordActivity({kind:"hint",label:"Opened hint"});
});
$("reveal-answer").addEventListener("click",()=>{
  const current = attempt();
  if (current.status !== "correct") activity.remember(key(),{value:current.value,status:"reviewed"});
  updateFeedback(current.status === "correct" ? "correct" : "reviewed");
  recordActivity({kind:"reveal",label:"Revealed explanation"});
});
$("activity-scope").addEventListener("change",updateActivityControl);
$("download-activity").addEventListener("click",downloadActivity);
$("open-graded-report").addEventListener("click",openGradedReport);
$("report-form").addEventListener("submit",downloadGradedReport);
$("report-form").addEventListener("input",event=>event.target.setCustomValidity(""));
$("report-close").addEventListener("click",()=>$("graded-report").close());
$("graded-report").addEventListener("close",resetReportForm);

switchVersion(version,params.get("question"));
