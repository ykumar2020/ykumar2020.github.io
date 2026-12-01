import {assemble,hex,Machine,signed} from "./engine.mjs";

export const practiceStepLimit = 10000;

export function practiceCases(lab) {
  return lab.cases ?? [{label:"Example input",checks:lab.checks}];
}

export function createPracticeMachine(program,fixture,input) {
  const machine = new Machine(program,{input,maxSteps:practiceStepLimit});
  for (const [key,value] of Object.entries(fixture.initialize ?? {})) {
    const address = Number(key);
    if (program.instructions.has(address)) {
      throw new Error("Keep "+hex(address)+" available for the assignment's input and output.");
    }
    machine.memory[address] = value;
  }
  return machine;
}

export function comparePracticeCase(machine,checks) {
  const problems = [];
  for (const [index,expected] of Object.entries(checks?.registers ?? {})) {
    const actual = machine.registers[Number(index)];
    if (actual !== (expected & 0xffff)) problems.push("R"+index+" was "+hex(actual)+", expected "+hex(expected));
  }
  for (const [address,expected] of Object.entries(checks?.memory ?? {})) {
    const actual = machine.memory[Number(address)];
    if (actual !== (expected & 0xffff)) problems.push("Memory at "+hex(Number(address))+" was "+hex(actual)+", expected "+hex(expected));
  }
  if (checks?.output !== undefined && machine.output !== checks.output) {
    problems.push("Console showed "+JSON.stringify(machine.output)+", expected "+JSON.stringify(checks.output));
  }
  return problems;
}

export function compilePracticeSource(text,lab) {
  const program = assemble(text,lab.profile ?? "v04");
  if (lab.origin !== undefined && program.origin !== lab.origin) {
    throw new Error("Start this assignment at "+hex(lab.origin)+" with .ORIG.");
  }
  return program;
}

function traceWrites(step) {
  return [
    ...step.registers.map(({index,value})=>"R"+index+"="+hex(value)),
    ...step.writes.map(({address,value})=>"["+hex(address)+"]="+hex(value)),
  ];
}

function sizeNote(value,limit) {
  return value.length > limit ? " (first "+limit+" of "+value.length+" characters)" : "";
}

function consoleObservation(value) {
  const limit = 256;
  return JSON.stringify(value.slice(0,limit))+sizeNote(value,limit);
}

function diagnosticExcerpt(value) {
  const limit = 512;
  return value.slice(0,limit)+sizeNote(value,limit);
}

function inputObservations(fixture,input) {
  const initialized = Object.entries(fixture.initialize ?? {}).map(([address,value])=>
    hex(Number(address))+"="+hex(value));
  return [
    "Input case: "+fixture.label,
    ...(initialized.length ? ["Initial memory: "+initialized.join(", ")] : []),
    ...(input ? ["Console input: "+consoleObservation(input)] : []),
  ];
}

function machineObservations(machine,status) {
  return [
    "State: "+status+" PC="+hex(machine.pc)+", CC="+machine.cc+
      ", total instructions="+machine.steps+".",
    "Registers: "+machine.registers.map((value,index)=>"R"+index+"="+hex(value)).join(", "),
    "Console output: "+consoleObservation(machine.output),
  ];
}

function traceObservations(machine,executed) {
  const eventCount = executed+Number(Boolean(machine.last?.error));
  if (!eventCount) return [];
  const recent = machine.trace.slice(-Math.min(eventCount,12)).map(step=>{
    const writes = traceWrites(step).join(", ");
    const instruction = diagnosticExcerpt(step.source.trim() || step.op || "(no instruction)");
    return "  "+hex(step.address)+" "+instruction+
      " -> "+hex(step.nextPc)+" (CC "+step.ccBefore+" to "+step.ccAfter+")"+
      (writes ? " writes "+writes : "")+(step.error ? " | "+diagnosticExcerpt(step.error) : "");
  });
  return ["Trace ("+recent.length+" of "+eventCount+" entries for this action):",...recent];
}

function memoryObservations(machine,checks) {
  return Object.keys(checks?.memory ?? {}).map(key=>{
    const address = Number(key);
    return hex(address)+" = "+signed(machine.memory[address]);
  });
}

export function mountPracticeLab(record=()=>{}) {
  const $ = id=>document.getElementById(id);
  const panel = $("coding-lab");
  const editor = $("code-editor");
  const input = $("code-input");
  const select = $("code-case");
  const labStatus = $("lab-status");
  const results = $("lab-cases");
  const words = $("lab-words");
  const trace = $("lab-trace");
  const drafts = new Map();
  let lab;
  let draftKey;
  let program;
  let machine;
  let loadId;
  let sourceKind;
  let loadCount = 0;

  function tell(message="",tone="") {
    labStatus.textContent = message;
    labStatus.dataset.tone = tone;
  }

  function controls() {
    const stopped = !machine || machine.halted || Boolean(machine.error) || machine.steps >= practiceStepLimit;
    $("lab-step").disabled = stopped;
    $("lab-run").disabled = stopped;
    $("lab-reset").disabled = !program;
    $("lab-test").disabled = !program;
  }

  function clearCases() {
    results.replaceChildren();
    results.hidden = true;
  }

  function invalidate(message,tone="") {
    program = undefined;
    machine = undefined;
    loadId = undefined;
    sourceKind = undefined;
    $("lab-state").hidden = true;
    $("lab-registers").replaceChildren();
    trace.replaceChildren();
    words.textContent = "";
    $("lab-trace-panel").hidden = true;
    $("lab-words-panel").hidden = true;
    clearCases();
    tell(message,tone);
    controls();
  }

  function renderMachine() {
    $("lab-state").hidden = false;
    $("lab-pc").textContent = hex(machine.pc);
    $("lab-cc").textContent = machine.cc;
    $("lab-steps").textContent = machine.steps;
    $("lab-output").textContent = machine.output || "—";
    $("lab-registers").replaceChildren(...machine.registers.map((value,index)=>{
      const cell = document.createElement("li");
      cell.textContent = "R"+index+" "+hex(value)+" ("+signed(value)+")";
      return cell;
    }));
    const fragment = document.createDocumentFragment();
    for (const step of machine.trace.slice(-12)) {
      const row = document.createElement("tr");
      const writes = traceWrites(step);
      for (const value of [hex(step.address),step.source,step.ccBefore+" → "+step.ccAfter,writes.join(", ") || "—"]) {
        row.insertCell().textContent = value;
      }
      fragment.append(row);
    }
    trace.replaceChildren(fragment);
    $("lab-trace-panel").hidden = machine.trace.length === 0;
    controls();
  }

  function selectedFixture() {
    const fixtures = practiceCases(lab);
    return fixtures[select.selectedIndex] ?? fixtures[0];
  }

  function initialize() {
    machine = createPracticeMachine(program,selectedFixture(),input.value);
    renderMachine();
    tell("Loaded. Paused before the first instruction.");
  }

  function restore() {
    editor.value = lab.source;
    input.value = lab.input ?? "";
    select.selectedIndex = 0;
    drafts.delete(draftKey);
    invalidate("Assemble to load this example.");
  }

  function saveDraft() {
    drafts.set(draftKey,{source:editor.value,input:input.value,index:select.selectedIndex});
  }

  function open(next,key) {
    lab = next;
    draftKey = key;
    panel.hidden = !lab;
    panel.open = false;
    $("lab-trace-panel").open = false;
    $("lab-words-panel").open = false;
    if (!lab) {
      invalidate();
      return;
    }
    const instructions = $("lab-instructions");
    instructions.textContent = lab.instructions ?? "";
    instructions.hidden = !lab.instructions;
    $("lab-starter").hidden = !lab.starter;
    const draft = drafts.get(key);
    editor.value = draft?.source ?? lab.source;
    input.value = draft?.input ?? lab.input ?? "";
    const fixtures = practiceCases(lab);
    select.replaceChildren(...fixtures.map(({label},index)=>new Option(label,String(index))));
    select.selectedIndex = draft?.index ?? 0;
    $("case-label").hidden = fixtures.length < 2;
    $("input-label").hidden = lab.input === undefined;
    invalidate("Assemble to load this source.");
  }

  function updateDraft() {
    saveDraft();
    invalidate("Source or inputs changed. Assemble to run this revision.");
  }

  for (const field of [editor,input]) field.addEventListener("input",updateDraft);
  select.addEventListener("change",updateDraft);
  $("lab-restore").addEventListener("click",restore);
  $("lab-starter").addEventListener("click",()=>{
    editor.value = lab.starter;
    saveDraft();
    invalidate("Coding challenge loaded in the editor. Assemble, then Check cases to find the boundary bug.");
    editor.focus();
  });
  $("lab-load").addEventListener("click",()=>{
    invalidate();
    const attemptId = new Date().toISOString()+" #"+(++loadCount);
    const source = editor.value;
    const kind = source === lab.source ? "example" : source === lab.starter ? "challenge starter" : "edited";
    const context = [
      "LC-3 profile: "+(lab.profile ?? "v04"),
      "Source: "+kind,
      ...inputObservations(selectedFixture(),input.value),
    ];
    try {
      program = compilePracticeSource(source,lab);
      initialize();
      const rows = [...program.words].sort(([a],[b])=>a-b)
        .map(([address,value])=>hex(address)+"  "+value.toString(2).padStart(16,"0")+"  "+hex(value));
      words.textContent = rows.slice(0,512).join("\n")+(rows.length > 512 ? "\nFirst 512 words shown." : "");
      $("lab-words-panel").hidden = false;
    } catch (error) {
      invalidate("Could not load the program. "+error.message,"retry");
      record({kind:"assembly-error",label:"Assembly failed",loadId:attemptId,source,
        lines:["Load attempt "+attemptId,...context,"Error: "+diagnosticExcerpt(error.message)]});
      return;
    }
    loadId = attemptId;
    sourceKind = kind;
    record({kind:"assemble",label:"Assembled and loaded",loadId,source,
      lines:["Load "+loadId,...context,...machineObservations(machine,"Paused before the first instruction.")]});
  });
  $("lab-reset").addEventListener("click",()=>{
    clearCases();
    initialize();
    record({kind:"reset",label:"Reset execution",loadId,
      lines:["Load "+loadId,...machineObservations(machine,"Paused before the first instruction.")]});
  });

  function advance(single) {
    const start = machine.steps;
    try {
      if (single) machine.step();
      else machine.run(practiceStepLimit-machine.steps);
    } catch (error) {
      renderMachine();
      tell(error.message,"retry");
      recordExecution(single,start,error.message);
      return;
    }
    renderMachine();
    if (machine.halted) tell("Program halted.","correct");
    else if (machine.steps >= practiceStepLimit) tell("Instruction limit reached (10,000). Inspect the trace or reset.","retry");
    else if (machine.error) tell(machine.error,"retry");
    else tell("Paused.");
    recordExecution(single,start,labStatus.textContent);
  }

  function recordExecution(single,start,status) {
    const executed = machine.steps-start;
    record({kind:single ? "step" : "run",label:single ? "Step" : "Run",loadId,
      lines:["Load "+loadId,"Instructions executed in this action: "+executed,
        ...machineObservations(machine,diagnosticExcerpt(status)),...traceObservations(machine,executed)]});
  }

  $("lab-step").addEventListener("click",()=>advance(true));
  $("lab-run").addEventListener("click",()=>advance(false));
  $("lab-test").addEventListener("click",()=>{
    clearCases();
    results.hidden = false;
    const fixtures = practiceCases(lab);
    const observations = [];
    let passed = 0;
    for (const fixture of fixtures) {
      const row = document.createElement("li");
      try {
        const trial = createPracticeMachine(program,fixture,lab.input ?? "");
        trial.run(practiceStepLimit);
        const problems = trial.halted ? comparePracticeCase(trial,fixture.checks) :
          [trial.steps >= practiceStepLimit ? "Instruction limit reached (10,000)." : (trial.error || "The program did not halt.")];
        row.dataset.passed = String(problems.length === 0);
        const memory = memoryObservations(trial,fixture.checks);
        const observation = memory.length ? " · "+memory.join(", ") : "";
        row.textContent = fixture.label+" — "+(problems.length ? problems.join(". ") : "passed in "+trial.steps+" instructions"+observation);
        const registers = Object.keys(fixture.checks?.registers ?? {}).map(index=>
          "R"+index+"="+hex(trial.registers[Number(index)]));
        observations.push(...inputObservations(fixture,lab.input ?? ""),
          (problems.length ? "Failed" : "Passed")+" after "+trial.steps+" instructions.",
          ...problems.map(diagnosticExcerpt),
          ...(memory.length ? ["Observed memory: "+memory.join(", ")] : []),
          ...(registers.length ? ["Observed registers: "+registers.join(", ")] : []),
          "Console output: "+consoleObservation(trial.output));
        if (!problems.length) passed++;
      } catch (error) {
        row.dataset.passed = "false";
        row.textContent = fixture.label+" — "+error.message;
        observations.push(...inputObservations(fixture,lab.input ?? ""),"Case failed: "+diagnosticExcerpt(error.message));
      }
      results.append(row);
    }
    tell(passed+" of "+fixtures.length+" cases passed using the assignment inputs.",passed === fixtures.length ? "correct" : "retry");
    record({kind:"cases",label:"Check cases",loadId,
      caseScore:{passed,total:fixtures.length,sourceKind},
      lines:["Load "+loadId,labStatus.textContent,...observations]});
  });
  return {open};
}
