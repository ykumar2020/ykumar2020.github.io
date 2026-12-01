import {addMatrixExamples,mountCapabilityMatrix} from "./capability-matrix.mjs";
import {cps32Catalog,cps32Reference,executeCps32} from "./cps32-dashboard.mjs";

const $ = (id) => document.getElementById(id);
const selectTarget = $("machine");
const selectProgram = $("program");
const editor = $("solution");
const status = $("lab-status");
const actions = ["run-binary","execute-edit","step-binary","reset-binary","restore-solution","get-binary","run-suite","get-dataset","get-all-datasets"];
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
let busy = false;
let shouldReload = true;
let activeTarget;
let activeProgram;
let activeImage;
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

function setBusy(value) {
  busy = value;
  const ready = Boolean(activeProgram);
  for (const id of actions) $(id).disabled = value || !ready;
  selectTarget.disabled = value || targets.size === 0;
  selectProgram.disabled = value || !ready;
  editor.disabled = value || !ready;
  matrix?.setBusy(value);
  document.querySelectorAll(".program-key").forEach(key => { key.disabled = value; });
  document.querySelectorAll("[name='editor-mode']").forEach(input => { input.disabled = value || !ready; });
  if (ready) {
    const blocked = editorMode === "source" && activeProgram.language !== "assembly" &&
      activeTarget.number && activeTarget.number < activeProgram.sourceMin;
    $("execute-edit").disabled ||= blocked;
    $("execute-edit").title = blocked ? "The source compiler requires " + targetName(activeProgram.sourceMin) : "";
    $("execute-edit").textContent = editorMode === "assembly" || activeProgram.language === "assembly"
      ? "Assemble & run" : "Compile & run";
  }
}

function makeWorker() {
  const next = new Worker("./wave2-worker.js", { type: "module" });
  next.onmessage = ({data}) => {
    const item = pending.get(data.id);
    if (!item) return;
    clearTimeout(item.timeout);
    pending.delete(data.id);
    if (data.ok) item.resolve(data.result);
    else item.reject(new Error(data.error));
  };
  next.onerror = () => {
    for (const item of pending.values()) {
      clearTimeout(item.timeout);
      item.reject(new Error("Could not initialize the emulator worker. Try again."));
    }
    pending.clear();
    next.terminate();
    worker = undefined;
  };
  return next;
}

async function request(action,target,program,text) {
  if (target.family === "cps32") return executeCps32(action,target,program,text);
  worker ??= makeWorker();
  const id = ++requestId;
  return new Promise((resolve,reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      worker?.terminate();
      worker = undefined;
      reject(new Error("The emulator timed out. Try again to reload it."));
    },45000);
    pending.set(id,{resolve,reject,timeout});
    worker.postMessage({id,action,target,program,text});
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
  if (activeImage === image) return;
  activeImage = image;
  const bytes = Uint8Array.from(atob(image), ch => ch.charCodeAt(0));
  const rows = [];
  for (let i=0;i<bytes.length;i+=16) {
    const data = [...bytes.slice(i,i+16)].map(b => b.toString(16).padStart(2,"0")).join(" ");
    rows.push(i.toString(16).padStart(4,"0") + "  " + data);
  }
  $("machine-code").textContent = rows.join("\n");
}

function clearRun() {
  shouldReload = true;
  for (const id of ["vm-output","vm-pc","vm-flags","vm-memory"]) $(id).textContent = "—";
  $("vm-registers").replaceChildren();
  $("vm-trace").replaceChildren();
  $("trace-summary").textContent = "No steps recorded.";
  $("vm-steps").textContent = "0 steps";
  $("run-comparison").textContent = "Run or step to inspect the machine.";
  $("run-comparison").dataset.result = "";
  $("vm-console").hidden = true;
}

function renderTrace(trace,steps) {
  const tbody = $("vm-trace");
  tbody.replaceChildren();
  const batch = document.createDocumentFragment();
  for (const record of trace) {
    const row = document.createElement("tr");
    const writes = [
      ...Object.entries(record.register_changes || {}).map(([reg, val]) => "R"+reg+"="+val),
      ...Object.entries(record.memory_changes || {}).map(([address,val]) => "["+address+"]="+val),
    ];
    elements(row,[record.step,hex(record.pc),record.instruction,"0x"+record.word,writes.join(", ") || "—"]);
    batch.append(row);
  }
  tbody.append(batch);
  $("trace-summary").textContent = trace.length === steps ? steps + " recorded instructions." :
    "Showing " + trace.length + " most recent instructions of " + steps + ".";
}

function renderState(result,action) {
  const {output,steps,pc,flags,registers,trace,memory,console} = result;
  $("vm-output").textContent = activeTarget.id === "lc3" ? "R3 = "+output[0] : pretty(output);
  $("vm-steps").textContent = steps + (steps === 1 ? " step" : " steps");
  $("vm-pc").textContent = hex(pc);
  $("vm-flags").textContent = Object.entries(flags).map(([k,v]) => k.toUpperCase()+"="+(typeof v==="boolean" ? Number(v) : v)).join("  ");
  $("vm-console").hidden = !console;
  $("vm-console").textContent = console || "";
  $("vm-registers").replaceChildren(...registers.map((value,index) => {
    const card = document.createElement("div");
    elements(card,["R"+index],"span");
    elements(card,[value],"strong");
    return card;
  }));
  $("vm-memory").textContent = memory.map(({address,word}) => hex(address)+"   "+hex(word,activeTarget.wordBits/4)).join("\n");
  renderTrace(trace,steps);
  renderBinary(result.binary);
  if (action === "compile") draft.assembly = result.assembly;
  if (!result.halted) {
    $("run-comparison").textContent = action === "reset" ? "Saved binary reloaded." : "Ready for the next instruction.";
    $("run-comparison").dataset.result = "";
  } else if (action === "run" || (action === "step" && result.binary === activeProgram.binary)) {
    const passed = savedResult(activeProgram,result);
    $("run-comparison").textContent = passed ? "Matches the saved result and step count." :
      "The saved result or step count differs.";
    $("run-comparison").dataset.result = passed ? "passed" : "failed";
  } else {
    $("run-comparison").textContent = "Edited program finished. Compare its observed result above.";
    $("run-comparison").dataset.result = "";
  }
}

function fillEditor() {
  editor.value = draft[editorMode];
  document.querySelector("[name='editor-mode'][value='"+editorMode+"']").checked = true;
}

function updateProgram() {
  activeProgram = programs.get(selectProgram.value);
  const p = activeProgram;
  $("program-title").textContent = p.title;
  $("program-inputs").textContent = p.inputs;
  $("program-expected").textContent = activeTarget.id === "lc3" ? "R3 = "+p.expected[0] : pretty(p.expected);
  const sourceNote = p.language === "english" ? " · English compiler V10" : "";
  $("program-profile").textContent = "Lesson "+targetName(p.lesson)+" · Binary minimum "+targetName(p.min)+sourceNote;
  draft = {source:p.source,assembly:p.assembly};
  editorMode = "source";
  fillEditor();
  clearRun();
  renderBinary(p.binary);
  for (const key of document.querySelectorAll(".program-key")) {
    key.setAttribute("aria-pressed", String(key.dataset.program === p.id));
  }
  tell("Ready");
  setBusy(false);
  const url = new URL(location.href);
  url.searchParams.set("target",activeTarget.id);
  url.searchParams.set("program",p.id);
  history.replaceState(null,"",url);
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
      if (busy) return;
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
      updateProgram();
      navigateTo("workspace");
      $("run-binary").focus({preventScroll:true});
      void operate("run");
    });
    (program.tier==="maxi"||MAXI.has(id) ? maxi : mini).append(key);
  }
  $("maxi-bank").hidden = maxi.childElementCount===0;
}

function updateTarget(preferred) {
  activeTarget = targets.get(selectTarget.value);
  $("target-description").textContent = activeTarget.description;
  matrix.select(activeTarget);
  renderInstructions();
  selectProgram.replaceChildren(...activeTarget.examples.map(id => makeOption(id,programs.get(id).title)));
  if (activeTarget.examples.includes(preferred)) selectProgram.value = preferred;
  populateKeys();
  populateSuite();
  updateProgram();
}

async function operate(action) {
  if (busy || !activeProgram) return;
  setBusy(true);
  tell("Running the emulator…");
  try {
    if (action === "step" && shouldReload) await request("reset",activeTarget,activeProgram);
    const r = await request(action,activeTarget,activeProgram,editor.value);
    shouldReload = false;
    renderState(r,action);
    tell(r.halted ? "Halted" : action === "reset" ? "Reset" : "Paused");
  } catch (error) {
    shouldReload = true;
    tell(error.message,true);
  } finally {
    setBusy(false);
  }
}

async function verifySuite() {
  if (busy) return;
  setBusy(true);
  let passed = 0;
  const list = activeTarget.examples;
  for (const [i,id] of list.entries()) {
    tell("Verifying "+(i+1)+" of "+list.length+"…");
    const p = programs.get(id);
    const row = $("row-"+id);
    row.dataset.result = "";
    row.textContent = "Running";
    try {
      const r = await request("run",activeTarget,p);
      const ok = savedResult(p,r);
      row.textContent = ok ? "Pass · "+r.steps+" steps" : "Result mismatch";
      row.dataset.result = ok ? "passed" : "failed";
      passed += Number(ok);
    } catch (error) {
      row.textContent = error.message;
      row.dataset.result = "failed";
      break;
    }
  }
  clearRun();
  renderBinary(activeProgram.binary);
  $("suite-summary").textContent = passed+" of "+list.length+" saved programs matched their expected results and VM step counts.";
  tell(passed === list.length ? "All saved results matched" : "Verification incomplete", passed !== list.length);
  setBusy(false);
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
  const bytes = Uint8Array.from(atob(activeImage), ch => ch.charCodeAt(0));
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
selectProgram.addEventListener("change",updateProgram);
document.querySelectorAll("[name='editor-mode']").forEach(input => input.addEventListener("change", () => {
  draft[editorMode] = editor.value;
  editorMode = input.value;
  fillEditor();
  setBusy(false);
}));
$("run-binary").addEventListener("click",() => operate("run"));
$("step-binary").addEventListener("click",() => operate("step"));
$("reset-binary").addEventListener("click",() => operate("reset"));
$("execute-edit").addEventListener("click",() => operate(editorMode==="assembly" || activeProgram.language==="assembly" ? "assemble" : "compile"));
$("restore-solution").addEventListener("click",() => {
  draft = {source:activeProgram.source,assembly:activeProgram.assembly};
  fillEditor();
  clearRun();
  renderBinary(activeProgram.binary);
  tell("Original solution restored");
});
$("get-binary").addEventListener("click",download);
$("run-suite").addEventListener("click",verifySuite);
$("get-dataset").addEventListener("click",downloadDataset);
$("get-all-datasets").addEventListener("click",()=> {
  const data={targets:[...targets.values()],programs:[...programs.values()]};
  downloadUrl(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),"assembly-studio-all-programs.json");
});

try {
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
    updateTarget(program.id);
    navigateTo("workspace");
    $("run-binary").focus({preventScroll:true});
    void operate(program.language==="english" ? "compile" : "run");
  }});
  selectTarget.replaceChildren(...[...targets.values()].map(t=>makeOption(t.id,t.label)));
  const params = new URL(location.href).searchParams;
  if (targets.has(params.get("target"))) selectTarget.value = params.get("target");
  updateTarget(params.get("program"));
} catch (error) {
  tell(error.message,true);
}

