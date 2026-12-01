
import {allOperations,operationGroups} from "./matrix-operations.mjs";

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

function demoFor(target,assigned,operation,examples) {
  if (operation==="english" && target.id!=="v10") return undefined;
  const tagged=assigned.filter(program=>program.matrixOperation===operation);
  const match=examples.map(id=>assigned.find(program=>program.id===id)).find(Boolean);
  if (operation==="multiply") return tagged.find(program=>program.nativeMultiply) || match || tagged[0];
  return tagged[0] || match;
}

function runDescription(program,operation) {
  if (operation==="multiply") {
    if (nativeMultiply.has(program.id) || program.nativeMultiply) return "native MUL";
    if (program.multiplyMethod==="shift") return "shift-based multiplication";
    if (program.id==="asj32-power-loop-focused") return "repeated multiplication";
    return "repeated addition";
  }
  if (operation==="subtract" && program.family==="lc3") return "subtract with NOT and ADD";
  return "";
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
  const scroll=document.getElementById("matrix-scroll");
  const left=document.getElementById("matrix-left");
  const right=document.getElementById("matrix-right");
  const range=document.getElementById("matrix-range");
  const table=heading.closest("table");
  const tabs=[...document.querySelectorAll("[data-matrix-view]")];
  let view="all";
  let active;

  function updateScrollControls() {
    const [machine,operation]=heading.rows[0].cells;
    const count=heading.rows[0].cells.length-1;
    const offset=scroll.scrollLeft;
    const width=operation.getBoundingClientRect().width;
    const visible=scroll.clientWidth-machine.getBoundingClientRect().width;
    const first=Math.floor(offset/width)+1;
    const last=Math.min(count,Math.ceil((offset+visible)/width));
    left.disabled=offset<=1;
    right.disabled=offset+scroll.clientWidth>=scroll.scrollWidth-1;
    range.textContent=first===last ? first+" of "+count : first+"–"+last+" of "+count;
  }

  function page(direction) {
    const machineWidth=heading.rows[0].cells[0].getBoundingClientRect().width;
    scroll.scrollBy({left:direction*(scroll.clientWidth-machineWidth),behavior:"instant"});
  }

  function select(target) {
    active=target?.id;
    for (const row of body.querySelectorAll("[data-target-row]")) {
      const selected=row.dataset.targetRow===active;
      row.toggleAttribute("data-selected",selected);
      row.querySelector(".matrix-machine").setAttribute("aria-pressed",String(selected));
    }
  }

  function render() {
    const columns=operationGroups[view] || allOperations;
    table.style.setProperty("--matrix-operation-count",String(columns.length));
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
        const name=element("th");
        name.colSpan=columns.length+1;
        name.append(element("span",FAMILY_TITLES[section],"matrix-family-name"));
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
      const assigned=target.examples.map(id=>programs.get(id));
      for (const [operation,label,symbol,examples] of columns) {
        const cell=row.insertCell();
        cell.dataset.operation=operation;
        const program=demoFor(target,assigned,operation,examples);
        if (program) {
          const button=element("button",symbol,"matrix-try");
          button.type="button";
          button.dataset.program=program.id;
          const method=runDescription(program,operation);
          const description=program.title+(method ? " ("+method+")" : "");
          button.title=label+": "+description;
          button.setAttribute("aria-label",target.label+" "+label+": run "+description);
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
    updateScrollControls();
  }

  left.addEventListener("click",()=>page(-1));
  right.addEventListener("click",()=>page(1));
  scroll.addEventListener("scroll",updateScrollControls,{passive:true});
  family.addEventListener("change",render);
  for (const tab of tabs) tab.addEventListener("click",()=>{
    view=tab.dataset.matrixView;
    scroll.scrollLeft=0;
    render();
  });
  render();
  new ResizeObserver(updateScrollControls).observe(scroll);
  return {select,setBusy(value){
    for (const input of [...tabs,family,...body.querySelectorAll("button")]) input.disabled=value;
  }};
}

