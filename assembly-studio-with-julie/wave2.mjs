import {addMatrixExamples,mountCapabilityMatrix} from "./capability-matrix.mjs";
import {cps32Catalog,cps32Reference,executeCps32} from "./cps32-dashboard.mjs";
import {setPilotLesson,updatePilotBinding,verifyPilotPreset} from "./pilot-lesson.mjs";

const $ = (id) => document.getElementById(id);
const selectTarget = $("machine");
const selectProgram = $("program");
const editor = $("solution");
const status = $("lab-status");
const lessonTarget = "v01";
const lessonProgram = "matched-repeated-addition";
const actions = ["run-loaded","run-binary","execute-edit","step-binary","reset-binary","restore-solution","get-binary","run-suite","get-dataset","get-all-datasets"];
const programs = new Map();
const MAXI = new Set(["nested-matrix-traversal", "recursive-stack-frames", "linked-records", "stack-and-circular-queue",
  "binary-tree-inorder", "insertion-sort", "graph-bfs-and-dfs"]);
const groupFor = (t) => t.family === "cps32" ? "cps32" : t.number ? "asj32" : t.id;
let reference;
let matrix;
const targets = new Map();
const pending = new Map();
let worker;
let requestId = 0;
let activeTarget;
let activeProgram;
let displayedBinary;
let loaded;
let job;
let revision = 0;
let nextSession = 0;
let lesson = false;
let editorMode = "source";
let draft = {};

const targetName = (value) => typeof value === "number" ? "V" + String(value).padStart(2,"0") : (targets.get(value)?.label || value);
const hex = (value, size = 4) => "0x" + Number(value >>> 0).toString(16).padStart(size, "0");
const equal = (a,b) => a.length === b.length && a.every((value,i) => value === b[i]);
const pretty = (values) => values.length ? values.join(", ") : "—";
const savedResult = (p,r) => r.halted && r.steps === p.steps && equal(r.output,p.expected);

function tell(message,error=false) {
  status.textContent = message;
  status.dataset.state = error ? "error" : "ready";
}

function matchesPreset() {
  if (!activeProgram) return false;
  const original = editorMode === "assembly" ? activeProgram.assembly : activeProgram.source;
  return editor.value === original;
}

function updateControls() {
  const busy = Boolean(job);
  const ready = Boolean(activeProgram);
  for (const id of actions) $(id).disabled = busy || !ready;
  selectTarget.disabled = targets.size === 0;
  selectProgram.disabled = !activeTarget;
  editor.disabled = !ready || job?.kind === "suite";
  document.querySelectorAll("[name='editor-mode']").forEach(input => {
    input.disabled = editor.disabled;
  });
  $("get-all-datasets").disabled = targets.size === 0;
  $("get-dataset").disabled = !activeTarget;
  if (ready) {
    const stopped = loaded?.frame.halted || loaded?.frame.limitReached || loaded?.frame.fault;
    $("run-loaded").disabled ||= !loaded || Boolean(stopped);
    $("step-binary").disabled ||= !loaded || Boolean(stopped);
    $("reset-binary").disabled ||= !loaded;
    $("get-binary").disabled ||= !loaded;
    $("run-binary").disabled ||= !matchesPreset();
    const blocked = editorMode === "source" && activeProgram.language !== "assembly" &&
      activeTarget.number && activeTarget.number < activeProgram.sourceMin;
    $("execute-edit").disabled ||= blocked;
    $("execute-edit").title = blocked ? "The source compiler requires " + targetName(activeProgram.sourceMin) : "";
    $("execute-edit").textContent = editorMode === "assembly" || activeProgram.language === "assembly"
      ? "Assemble & load" : "Compile & load";
  }
}

function rejectWorker(owner,message) {
  for (const [id,item] of pending) {
    if (item.owner !== owner) continue;
    clearTimeout(item.timeout);
    pending.delete(id);
    item.reject(new Error(message));
  }
  owner.terminate();
  if (worker === owner) worker = undefined;
}

function makeWorker() {
  const next = new Worker("./wave2-worker.js", { type: "module" });
  next.onmessage = ({data}) => {
    const item = pending.get(data.id);
    if (!item || item.owner !== next) return;
    clearTimeout(item.timeout);
    pending.delete(data.id);
    if (data.ok) item.resolve(data.result);
    else item.reject(new Error(data.error));
  };
  next.onerror = () => rejectWorker(next,"The browser emulator worker stopped. Check that workers are allowed, then try again.");
  return next;
}

async function request(action,target,program,text,session) {
  if (target.family === "cps32") return executeCps32(action,target,program,text,session);
  const owner = worker ??= makeWorker();
  const id = ++requestId;
  return new Promise((resolve,reject) => {
    const timeout = setTimeout(() => {
      rejectWorker(owner,"The emulator did not reply within 45 seconds. Check the runtime connection and try again.");
    },45000);
    pending.set(id,{resolve,reject,timeout,owner});
    owner.postMessage({id,action,target,program,text,session});
  });
}

function elements(parent,values,tag="td") {
  values.forEach(value => {
    const el = document.createElement(tag);
    el.textContent = String(value);
    parent.append(el);
  });
}

function renderBinary(image) {
  if (displayedBinary === image) return;
  displayedBinary = image;
  const bytes = Uint8Array.from(atob(image), ch => ch.charCodeAt(0));
  const rows = [];
  for (let i=0;i<bytes.length;i+=16) {
    const data = [...bytes.slice(i,i+16)].map(b => b.toString(16).padStart(2,"0")).join(" ");
    rows.push(i.toString(16).padStart(4,"0") + "  " + data);
  }
  $("machine-code").textContent = rows.join("\n");
}

function clearRun() {
  loaded = undefined;
  displayedBinary = undefined;
  for (const id of ["vm-output","vm-pc","vm-flags","vm-memory","current-instruction","changed-state"]) {
    $(id).textContent = "—";
  }
  $("branch-explanation").textContent = "";
  $("vm-registers").replaceChildren();
  $("vm-trace").replaceChildren();
  $("trace-summary").textContent = "No steps recorded.";
  $("vm-steps").textContent = "0 steps";
  $("run-comparison").textContent = activeProgram ? "No result for source revision "+revision+"." : "Select a supported machine and program.";
  $("run-comparison").dataset.result = "";
  delete $("run-comparison").dataset.revision;
  $("vm-console").hidden = true;
  $("vm-console").textContent = "";
  $("machine-code").textContent = "No executable loaded.";
}

function updateRevision() {
  const imageName = loaded?.preset ? "saved example loaded" : loaded ? "editor revision loaded" : "no executable loaded";
  $("source-revision").textContent = activeProgram ? "Source revision "+revision+" · "+imageName : "No program selected";
  $("source-revision").dataset.revision = activeProgram ? String(revision) : "";
  $("source-revision").dataset.loadedRevision = loaded ? String(loaded.revision) : "";
  updatePilotBinding(lesson && matchesPreset());
}

function word(value) {
  const bits = activeTarget.wordBits;
  const mask = 2 ** bits;
  const unsigned = (Number(value) >>> 0) % mask;
  return {unsigned,signed:unsigned >= mask/2 ? unsigned-mask : unsigned,hex:hex(unsigned,bits/4)};
}

function changedWords(record) {
  return [
    ...Object.entries(record.register_changes || {}).map(([reg,value]) =>
      "R"+reg+"="+word(value).signed),
    ...Object.entries(record.memory_changes || {}).map(([address,value]) =>
      "["+hex(Number(address))+"]="+word(value).signed),
  ];
}

function renderTrace(trace,steps) {
  const tbody = $("vm-trace");
  tbody.replaceChildren();
  const batch = document.createDocumentFragment();
  for (const record of trace) {
    const row = document.createElement("tr");
    elements(row,[record.step,hex(record.pc),record.text || record.instruction,"0x"+record.word,changedWords(record).join(", ") || "—"]);
    batch.append(row);
  }
  tbody.append(batch);
  $("trace-summary").textContent = trace.length === steps ? steps + " recorded instructions." :
    "Showing " + trace.length + " most recent instructions of " + steps + ".";
}

function describeBranch(result) {
  const next = result.currentInstruction;
  const record = result.trace.findLast(entry=>entry.branch?.condition === "NZ");
  const upcoming = /^(?:BR)\s+NZ\b/i.test(next?.text ?? "");
  if (!upcoming && !record) return "";
  const flags = upcoming ? result.flags : record.branch.flags;
  if (flags?.z === undefined) return "";
  const z = Number(flags.z);
  const writer = upcoming ? result.lastFlagsWriter : record.branch.lastFlagsWriter;
  const decision = upcoming ? (z === 0 ? "will take the branch" : "will fall through") :
    (record.branch.taken ? "branch taken" : "branch fell through");
  const origin = writer ? " Last flag writer: "+writer.text+" at step "+writer.step+"." : " The flags still have their initial values.";
  return (upcoming ? "Next instruction: " : "Step "+record.step+": ")+"BR NZ tests Z=0. Z="+z+" ("+decision+")."+origin;
}

function renderState(result) {
  const {output,steps,pc,flags,registers,trace,memory,console} = result;
  $("vm-output").textContent = activeTarget.id === "lc3" && steps > 0 ? "R3 = "+output[0] : steps > 0 ? pretty(output) : "—";
  $("vm-steps").textContent = steps + (steps === 1 ? " step" : " steps");
  $("vm-pc").textContent = hex(pc);
  $("vm-flags").textContent = Object.entries(flags).map(([k,v]) => k.toUpperCase()+"="+(typeof v==="boolean" ? Number(v) : v)).join("  ");
  $("vm-console").hidden = !console;
  $("vm-console").textContent = console || "";
  $("vm-registers").replaceChildren(...registers.map((value,index) => {
    const card = document.createElement("div");
    card.dataset.register = "r"+index;
    const interpreted = word(value);
    elements(card,["R"+index],"strong");
    elements(card,["Signed "+interpreted.signed,"Unsigned "+interpreted.unsigned,"Hex "+interpreted.hex],"span");
    return card;
  }));
  $("vm-memory").textContent = memory.map(({address,word:value}) => {
    const interpreted = word(value);
    return hex(address)+"  "+interpreted.hex+"   signed "+interpreted.signed+"   unsigned "+interpreted.unsigned;
  }).join("\n");
  const next = result.currentInstruction;
  $("current-instruction").textContent = next ? hex(next.pc)+": "+(next.text || next.instruction) :
    result.halted ? "Halted" : "No instruction at this PC";
  const last = trace.at(-1);
  const writes = last ? changedWords(last) : [];
  $("changed-state").textContent = last ? "Step "+last.step+" · "+(last.text || last.instruction)+" · "+
    (writes.join(", ") || "No register or memory changes.") : "Initial state. No instructions executed.";
  $("branch-explanation").textContent = describeBranch(result);
  renderTrace(trace,steps);
  renderBinary(result.binary);
  const summary = $("run-comparison");
  summary.dataset.revision = String(loaded.revision);
  summary.dataset.result = "";
  if (result.fault) {
    summary.textContent = "Execution stopped on source revision "+loaded.revision+".";
  } else if (result.limitReached) {
    summary.textContent = "Instruction limit reached ("+result.stepLimit.toLocaleString("en-US")+"). Inspect the trace or reset.";
  } else if (!result.halted) {
    summary.textContent = steps === 0 ? "Loaded and paused before the first instruction." : "Paused after instruction "+steps+".";
  } else if (loaded.preset && !lesson) {
    const passed = savedResult(activeProgram,result);
    summary.textContent = passed ? "Matches the saved result and step count." : "The saved result or step count differs.";
    summary.dataset.result = passed ? "passed" : "failed";
  } else {
    summary.textContent = "Execution finished for source revision "+loaded.revision+".";
  }
}

function fillEditor() {
  editor.value = draft[editorMode] ?? "";
  document.querySelector("[name='editor-mode'][value='"+editorMode+"']").checked = true;
}

function beginRevision() {
  job = undefined;
  for (const item of pending.values()) {
    clearTimeout(item.timeout);
    item.reject(new Error("The source or selection changed."));
  }
  pending.clear();
  revision += 1;
  clearRun();
  updateRevision();
  updateControls();
}

function revealNotice(message) {
  const notice = $("route-notice");
  notice.hidden = !message;
  notice.textContent = message ?? "";
}

function rejectSelection(message) {
  selectTarget.prepend(makeOption("","Choose a supported machine"));
  selectTarget.value = "";
  updateProgram();
  $("execution-architecture").textContent = "No supported architecture selected";
  revealNotice(message);
  tell(message,true);
}

function updateProgram({run=false}={}) {
  activeProgram = programs.get(selectProgram.value);
  if (!activeProgram) {
    draft = {};
    fillEditor();
    $("program-title").textContent = "Program";
    for (const id of ["program-profile","program-inputs","program-expected"]) $(id).textContent = "—";
    beginRevision();
    return;
  }
  selectProgram.querySelector('option[value=""]')?.remove();
  const p = activeProgram;
  $("program-title").textContent = p.title;
  $("program-inputs").textContent = p.inputs;
  $("program-expected").textContent = activeTarget.id === "lc3" ? "R3 = "+p.expected[0] : pretty(p.expected);
  const sourceNote = p.language === "english" ? " · English compiler V10" : "";
  $("program-profile").textContent = "Lesson "+targetName(p.lesson)+" · Binary minimum "+targetName(p.min)+sourceNote;
  draft = {source:p.source,assembly:p.assembly};
  editorMode = "source";
  fillEditor();
  beginRevision();
  for (const key of document.querySelectorAll(".program-key")) {
    key.setAttribute("aria-pressed", String(key.dataset.program === p.id));
  }
  const url = new URL(location.href);
  if (!lesson) url.searchParams.delete("lesson");
  url.searchParams.set("target",activeTarget.id);
  url.searchParams.set("program",p.id);
  history.replaceState(null,"",url);
  void loadImage(run && p.language === "english" ? "compile-load" : "load",run);
}

function makeOption(id,label) {
  return new Option(label,id);
}

function populateSuite() {
  const rows = $("suite-rows");
  rows.replaceChildren();
  for (const id of activeTarget.examples) {
    const p = programs.get(id);
    const row = document.createElement("tr");
    const name = document.createElement("td");
    const open = document.createElement("button");
    open.className = "text-button";
    open.type = "button";
    open.textContent = p.title;
    open.addEventListener("click", () => {
      selectProgram.value = id;
      updateProgram();
      selectProgram.focus();
    });
    name.append(open);
    row.append(name);
    elements(row,[p.inputs,pretty(p.expected),"—"]);
    row.lastChild.id = "row-"+id;
    rows.append(row);
  }
  $("suite-summary").textContent = activeTarget.examples.length + " compatible programs with archived inputs and expected results.";
}

function renderInstructions() {
  const width = activeTarget.number ? 6 : activeTarget.id === "lc3" ? 4 : 5;
  const instructions = activeTarget.instructions;
  $("isa-title").textContent = activeTarget.label+" instruction set";
  const cardLink = $("get-instruction-card");
  cardLink.href = "./cards/" + encodeURIComponent(activeTarget.id) + ".pdf";
  cardLink.setAttribute("aria-label", "Download " + activeTarget.label + " instruction card");
  cardLink.hidden = false;
  $("isa-size").textContent = "Showing all "+instructions.length+" instruction groups · "+activeTarget.registers+" registers · "+
    activeTarget.wordBits+"-bit words · "+width+" opcode bits";
  const family = reference[groupFor(activeTarget)];
  const tbody = $("instruction-rows");
  tbody.replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const name of instructions) {
    const detail = family[name];
    if (!detail) throw new Error("Instruction data missing for "+name);
    const row = document.createElement("tr");
    row.dataset.instruction = name;
    const bits = document.createElement("code");
    bits.className = "instruction-bits";
    bits.setAttribute("aria-label",detail.binary);
    const opBits = document.createElement("mark");
    opBits.textContent = detail.binary.slice(0,detail.opcodeBits);
    bits.append(opBits,document.createTextNode(" "+detail.binary.slice(detail.opcodeBits)));
    const binary = row.insertCell();
    binary.append(bits);
    elements(binary,[detail.hex],"small");
    binary.lastChild.className = "opcode-value";
    const assembly = row.insertCell();
    elements(assembly,[detail.sample],"code");
    elements(assembly,[name+" · opcode "+detail.opcode],"small");
    assembly.lastChild.className = "opcode-value";
    elements(row,[detail.comment]);
    fragment.append(row);
  }
  tbody.append(fragment);
}

function navigateTo(id) {
  const section = $(id);
  section.focus({preventScroll:true});
  section.scrollIntoView({block:"start",behavior:"instant"});
}

function populateKeys() {
  const mini=$("mini-keys"),maxi=$("maxi-keys");
  mini.replaceChildren();
  maxi.replaceChildren();
  for (const id of activeTarget.examples) {
    const program = programs.get(id);
    const key = document.createElement("button");
    key.type="button";
    key.className="program-key";
    key.dataset.program=id;
    key.setAttribute("aria-pressed","false");
    key.textContent=program.title;
    key.title=program.inputs;
    key.addEventListener("click",() => {
      selectProgram.value = id;
      updateProgram({run:true});
      navigateTo("workspace");
    });
    (program.tier==="maxi"||MAXI.has(id) ? maxi : mini).append(key);
  }
  $("maxi-bank").hidden = maxi.childElementCount===0;
}

function updateTarget(preferred,run=false) {
  activeTarget = targets.get(selectTarget.value);
  if (!activeTarget) return;
  selectTarget.querySelector('option[value=""]')?.remove();
  revealNotice();
  const baseName = activeTarget.extension && activeTarget.number ? "ASJ32 "+targetName(activeTarget.number) :
    activeTarget.extension && activeTarget.cpsProfile ? "CPS32 "+activeTarget.cpsProfile : activeTarget.label;
  const profileName = baseName === activeTarget.label ? baseName : activeTarget.label+" ("+baseName+")";
  $("execution-architecture").textContent = profileName+" · "+activeTarget.wordBits+"-bit words";
  $("target-description").textContent = activeTarget.description;
  matrix.select(activeTarget);
  renderInstructions();
  selectProgram.replaceChildren(...activeTarget.examples.map(id => makeOption(id,programs.get(id).title)));
  populateKeys();
  populateSuite();
  if (preferred !== null && preferred !== undefined && !activeTarget.examples.includes(preferred)) {
    selectProgram.prepend(makeOption("","Choose a compatible program"));
    selectProgram.value = "";
    updateProgram();
    const message = "Unsupported program “"+preferred+"” for "+activeTarget.label+". Choose a compatible program.";
    revealNotice(message);
    tell(message,true);
    return;
  }
  if (preferred) selectProgram.value = preferred;
  updateProgram({run});
}

function startJob(kind) {
  const operation = {kind,revision,target:activeTarget,program:activeProgram};
  job = operation;
  updateControls();
  return operation;
}

function isCurrent(operation) {
  return job === operation && operation.revision === revision &&
    operation.target === activeTarget && operation.program === activeProgram;
}

function finishJob(operation) {
  if (!isCurrent(operation)) return;
  job = undefined;
  updateControls();
}

function acceptFrame(result,session,expectedBinary) {
  if (result.session !== session || !result.binary || (expectedBinary && result.binary !== expectedBinary)) {
    throw new Error("The emulator returned a different executable. Load the source again.");
  }
  loaded.frame = result;
  updateRevision();
  renderState(result);
  if (result.fault) tell(result.fault,true);
  else if (result.limitReached) tell("Instruction limit reached ("+result.stepLimit.toLocaleString("en-US")+"). Reset or inspect the trace.",true);
  else tell(result.halted ? "Halted" : "Paused");
}

function executionFailed(operation,action,error) {
  if (!isCurrent(operation)) return;
  clearRun();
  updateRevision();
  const name = action === "compile-load" ? "Compilation failed" : action === "assemble-load" ? "Assembly failed" : "Emulator action failed";
  tell(name+" for source revision "+operation.revision+": "+error.message,true);
}

async function loadImage(action,run=false) {
  if (job || !activeProgram) return;
  const operation = startJob(action);
  const preset = action === "load";
  const session = String(++nextSession);
  try {
    tell(preset ? "Loading the saved example and its emulator…" : "Building this source revision and loading the emulator…");
    const initial = await request(action,operation.target,operation.program,editor.value,session);
    if (!isCurrent(operation)) return;
    if (initial.steps !== 0) throw new Error("The emulator did not pause before the first instruction.");
    loaded = {session,revision,binary:initial.binary,preset,frame:initial};
    acceptFrame(initial,session,preset ? operation.program.binary : undefined);
    if (action === "compile-load") draft.assembly = initial.assembly;
    if (run) {
      tell("Running the loaded executable…");
      const result = await request("run-loaded",operation.target,operation.program,undefined,session);
      if (isCurrent(operation)) acceptFrame(result,session,initial.binary);
    }
  } catch (error) {
    executionFailed(operation,action,error);
  } finally {
    finishJob(operation);
  }
}

async function advance(action) {
  if (job || !loaded || loaded.revision !== revision) return;
  const operation = startJob(action);
  const {session,binary} = loaded;
  tell(action === "reset-loaded" ? "Resetting the loaded executable…" : "Running the loaded executable…");
  try {
    const result = await request(action,operation.target,operation.program,undefined,session);
    if (!isCurrent(operation)) return;
    if (action === "reset-loaded" && result.steps !== 0) {
      throw new Error("The emulator did not reset to the first instruction.");
    }
    acceptFrame(result,session,binary);
  } catch (error) {
    executionFailed(operation,action,error);
  } finally {
    finishJob(operation);
  }
}

async function verifySuite() {
  if (job || !activeTarget) return;
  const operation = startJob("suite");
  let passed = 0;
  const list = operation.target.examples;
  for (const [i,id] of list.entries()) {
    tell("Verifying "+(i+1)+" of "+list.length+"…");
    const p = programs.get(id);
    const row = $("row-"+id);
    row.dataset.result = "";
    row.textContent = "Running";
    try {
      const r = await request("run",operation.target,p);
      if (!isCurrent(operation)) return;
      const ok = savedResult(p,r);
      row.textContent = ok ? "Pass · "+r.steps+" steps" : "Result mismatch";
      row.dataset.result = ok ? "passed" : "failed";
      passed += Number(ok);
    } catch (error) {
      if (!isCurrent(operation)) return;
      row.textContent = error.message;
      row.dataset.result = "failed";
      break;
    }
  }
  $("suite-summary").textContent = passed+" of "+list.length+" saved programs matched their expected results and VM step counts.";
  tell(passed === list.length ? "All saved results matched" : "Verification incomplete", passed !== list.length);
  finishJob(operation);
}

function downloadUrl(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

function download() {
  if (!loaded) return;
  const bytes = Uint8Array.from(atob(loaded.binary), ch => ch.charCodeAt(0));
  downloadUrl(new Blob([bytes],{type:"application/octet-stream"}),
    activeProgram.id+(activeTarget.id==="lc3" ? ".obj" : ".bin"));
}

function downloadDataset() {
  if (!activeTarget) return;
  const data = {machine:activeTarget,programs:activeTarget.examples.map(id => programs.get(id))};
  downloadUrl(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),
    "assembly-studio-"+activeTarget.id+"-programs.json");
}

selectTarget.addEventListener("change",() => updateTarget());
selectProgram.addEventListener("change",() => {
  if (selectProgram.value) revealNotice();
  updateProgram();
});
function sourceChanged() {
  beginRevision();
  tell("Source changed — assemble to run this revision");
}
editor.addEventListener("input",() => {
  draft[editorMode] = editor.value;
  sourceChanged();
});
document.querySelectorAll("[name='editor-mode']").forEach(input => input.addEventListener("change", () => {
  draft[editorMode] = editor.value;
  editorMode = input.value;
  fillEditor();
  sourceChanged();
}));
$("run-binary").addEventListener("click",() => {
  if (matchesPreset()) void loadImage("load",true);
});
$("run-loaded").addEventListener("click",() => advance("run-loaded"));
$("step-binary").addEventListener("click",() => advance("step-loaded"));
$("reset-binary").addEventListener("click",() => advance("reset-loaded"));
$("execute-edit").addEventListener("click",() =>
  loadImage(editorMode==="assembly" || activeProgram.language==="assembly" ? "assemble-load" : "compile-load"));
$("restore-solution").addEventListener("click",() => updateProgram());
$("get-binary").addEventListener("click",download);
$("run-suite").addEventListener("click",verifySuite);
$("get-dataset").addEventListener("click",downloadDataset);
$("get-all-datasets").addEventListener("click",()=> {
  const data={targets:[...targets.values()],programs:[...programs.values()]};
  downloadUrl(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),"assembly-studio-all-programs.json");
});

try {
  tell("Loading program catalog…");
  const [catalogResponse, guideResponse, extrasResponse, asjResponse, cpsResponse] = await Promise.all([
    fetch("./wave2-catalog.json"),fetch("./instruction-words.json"),fetch("./matrix-examples.json"),
    fetch("./extra-asj32.json"),fetch("./extra-cps32.json"),
  ]);
  if ([catalogResponse,guideResponse,extrasResponse,asjResponse,cpsResponse].some(response=>!response.ok)) {
    throw new Error("Could not load the program catalog or reference words.");
  }
  const catalog = await catalogResponse.json();
  reference = await guideResponse.json();
  reference.cps32=cps32Reference(reference);
  const cps=cps32Catalog();
  [...catalog.examples,...cps.programs].forEach(p => programs.set(p.id,p));
  [...catalog.targets.filter(t=>t.number),...cps.targets,...catalog.targets.filter(t=>!t.number)].forEach(t=>targets.set(t.id,t));
  addMatrixExamples(targets,programs,await extrasResponse.json());
  for (const extension of [await asjResponse.json(),await cpsResponse.json()]) {
    for (const p of extension.programs) {
      if (programs.has(p.id)) throw new Error("Duplicate program "+p.id);
      programs.set(p.id,p);
    }
    for (const t of extension.targets) {
      if (targets.has(t.id) || t.examples.some(id=>!programs.has(id))) throw new Error("Invalid profile "+t.id);
      targets.set(t.id,t);
    }
  }
  matrix=mountCapabilityMatrix({targets,programs,onMachine(target) {
    selectTarget.value=target.id;
    updateTarget();
    navigateTo("isa");
  },onRun(target,program) {
    selectTarget.value=target.id;
    updateTarget(program.id,true);
    navigateTo("workspace");
  }});
  const params = new URL(location.href).searchParams;
  const requestedTarget = params.get("target");
  const requestedProgram = params.get("program");
  const requestedLesson = params.get("lesson");
  selectTarget.replaceChildren(...[...targets.values()].map(t=>makeOption(t.id,t.label)));
  if (requestedTarget !== null && !targets.has(requestedTarget)) {
    rejectSelection("Unsupported architecture “"+requestedTarget+"”. Choose a supported machine from the dashboard.");
  } else if (requestedLesson === "repeated-addition") {
    if ((requestedTarget && requestedTarget !== lessonTarget) || (requestedProgram !== null && requestedProgram !== lessonProgram)) {
      rejectSelection("The repeated-addition lesson requires ASJ32 V01 and its hand-written preset. Use the student lesson link to open it.");
    } else {
      const issue = await verifyPilotPreset(programs.get(lessonProgram)).then(()=>null,error=>error.message);
      if (issue) {
        rejectSelection(issue);
      } else {
        lesson = true;
        setPilotLesson(true);
        selectTarget.value = lessonTarget;
        updateTarget(lessonProgram);
      }
    }
  } else {
    if (requestedTarget) selectTarget.value = requestedTarget;
    updateTarget(requestedProgram);
  }
} catch (error) {
  const message = "Could not open Assembly Studio. Reload the page or check access to the program files. "+error.message;
  revealNotice(message);
  tell(message,true);
}

