
const COLUMNS={
  core:[["add","Add"],["subtract","Subtract"],["multiply","Multiply"],["loop","Loop"],["memory","Load & store"],["bits","Bitwise"]],
  specialty:[["integer","Integer algorithms"],["input","Input"],["assert","Assertions"],["register","Registers"],["shift","Shifts"],["compare","Compare"]],
  advanced:[["calls","Subroutines"],["stack","Stack / queue"],["sort","Sort"],["graph","Graph"],["english","English compiler"]],
};
const EXAMPLES={
  asj32: {
    multiply:["matched-native-multiply","matched-repeated-addition"],loop:["sum-one-through-ten"],
    memory:["array-sum"],bits:["bit-fields"],calls:["recursive-stack-frames"],stack:["stack-and-circular-queue"],
    sort:["insertion-sort"],graph:["graph-bfs-and-dfs"],english:["controlled-english-multiply"],
  },
  cps32: {
    add:["cps32-add-and-print"],subtract:["cps32-copy-and-subtract"],multiply:["matrix-cps32-multiply","cps32-multiply-loop"],
    loop:["cps32-multiply-loop"],bits:["cps32-and-not"],calls:["cps32-call-return"],stack:["cps32-stack"],
  },
  lc3:{multiply:["lc3-multiply"],loop:["lc3-multiply"]},
  lc4:{multiply:["lc4-mul"],loop:["lc4-repeat"]},
};
const FAMILY_TITLES={asj32:"ASJ32 levels",cps32:"CPS32 levels",baselines:"Comparison machines",
  "asj32-workshops":"ASJ32 workshops","cps32-workshops":"CPS32 workshops"};
const groupFor=target=>target.family==="cps32" ? "cps32" : target.number ? "asj32" : target.id;
const familySection=target=>target.extension ? groupFor(target)+"-workshops" :
  target.number || target.family==="cps32" ? groupFor(target) : "baselines";
const nativeMultiply=new Set(["matched-native-multiply","matrix-cps32-multiply","lc4-mul"]);

export function addMatrixExamples(targets,programs,examples) {
  for (const program of examples) {
    programs.set(program.id,program);
    for (const target of targets.values()) {
      if (groupFor(target)!==program.family) continue;
      const compatible=target.number ? target.number>=program.min :
        target.cpsProfile ? target.cpsProfile>=program.cpsProfile : target.id===program.min;
      if (compatible) target.examples.push(program.id);
    }
  }
}

function demoFor(target,programs,operation) {
  if (operation==="english" && target.id!=="v10") return undefined;
  if (target.extension) {
    const focus=target.examples.map(id=>programs.get(id)).filter(p=>p.matrixOperation===operation);
    return focus.find(p=>p.nativeMultiply)||focus[0];
  }
  const candidates=EXAMPLES[groupFor(target)]?.[operation] || [];
  const fallback=candidates.find(id=>target.examples.includes(id));
  if (operation==="multiply" && fallback) return programs.get(fallback);
  const mini=target.examples.find(id=>programs.get(id).matrixOperation===operation);
  return programs.get(mini || fallback);
}

function caption(program,operation) {
  if (operation==="multiply") {
    if (nativeMultiply.has(program.id) || program.nativeMultiply) return "Try MUL";
    return program.multiplyMethod==="shift" ? "Try shifts" : "Try loop";
  }
  return operation==="subtract" && program.family==="lc3" ? "Try software" : "Try";
}

function element(tag,text,className) {
  const el=document.createElement(tag);
  if (text) el.textContent=text;
  if (className) el.className=className;
  return el;
}

export function mountCapabilityMatrix({targets,programs,onMachine,onRun}) {
  const heading=document.getElementById("matrix-head");
  const body=document.getElementById("matrix-body");
  const family=document.getElementById("matrix-family");
  const tabs=[...document.querySelectorAll("[data-matrix-view]")];
  let view="core";
  let active;

  function select(target) {
    active=target?.id;
    for (const row of body.querySelectorAll("[data-target-row]")) {
      const selected=row.dataset.targetRow===active;
      row.toggleAttribute("data-selected",selected);
      row.querySelector(".matrix-machine").setAttribute("aria-pressed",String(selected));
    }
  }

  function render() {
    const columns=COLUMNS[view];
    for (const tab of tabs) tab.setAttribute("aria-pressed",String(tab.dataset.matrixView===view));
    const header=element("tr");
    for (const label of ["Machine",...columns.map(([,name])=>name)]) {
      const th=element("th",label);
      th.scope="col";
      header.append(th);
    }
    heading.replaceChildren(header);
    const fragment=document.createDocumentFragment();
    let previous;
    for (const target of targets.values()) {
      const section=familySection(target);
      if (family.value!=="all" && family.value!==section) continue;
      if (section!==previous) {
        const group=element("tr",null,"matrix-family-row");
        const name=element("th",FAMILY_TITLES[section]);
        name.colSpan=columns.length+1;
        group.append(name);
        fragment.append(group);
        previous=section;
      }
      const row=element("tr");
      row.dataset.targetRow=target.id;
      const name=element("th");
      name.scope="row";
      const machine=element("button",target.label,"matrix-machine");
      machine.type="button";
      machine.title="View all "+target.instructions.length+" instruction groups";
      machine.setAttribute("aria-label",target.label+": "+machine.title);
      machine.setAttribute("aria-controls","isa");
      machine.addEventListener("click",()=>onMachine(target));
      const pdf=element("a","PDF");
      pdf.href="./cards/"+encodeURIComponent(target.id)+".pdf";
      pdf.download="";
      pdf.setAttribute("aria-label","Download "+target.label+" instruction card");
      const summary=element("small",target.instructions.length+" groups / ");
      summary.append(pdf);
      name.append(machine,summary);
      row.append(name);
      for (const [operation,label] of columns) {
        const cell=row.insertCell();
        cell.dataset.operation=operation;
        const program=demoFor(target,programs,operation);
        if (program) {
          const button=element("button",caption(program,operation),"matrix-try");
          button.type="button";
          button.dataset.program=program.id;
          button.title=program.title+" / Expected "+program.expected.join(", ");
          button.setAttribute("aria-label",target.label+" "+label+": run "+program.title);
          button.addEventListener("click",()=>onRun(target,program));
          cell.append(button);
        } else {
          cell.className="matrix-unverified";
          cell.textContent="\u2014";
          cell.setAttribute("aria-label","No verified example");
        }
      }
      fragment.append(row);
    }
    body.replaceChildren(fragment);
    select(active ? targets.get(active) : undefined);
  }

  family.addEventListener("change",render);
  for (const tab of tabs) tab.addEventListener("click",()=>{
    view=tab.dataset.matrixView;
    render();
  });
  render();
  return {select,setBusy(value){
    for (const input of [...tabs,family,...body.querySelectorAll("button")]) input.disabled=value;
  }};
}

