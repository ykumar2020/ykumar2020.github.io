
import { assemble, binaryImage, disassemble, ISA_ENCODING, Machine, PROFILES } from "./cps32.mjs";
import { LESSONS } from "./cps32-lessons.mjs";

const extra = [
  {
    id: "cps32-multiply-loop", profile: "V01", title: "4 × 5 by repeated addition",
    description: "Add 5 four times.", expected: {output: "20\n"}, input: "",
    source: ".ORIG x3000\nMOVI R0, #0\nMOVI R1, #4\nMOVI R2, #5\nloop: ADD R0, R0, R2\nADDI R1, R1, #-1\nBRp loop\nOUT R0\nHALT\n.END\n",
  },
  {
    id: "cps32-sum-subroutine", profile: "V06", title: "Reuse a summation subroutine",
    description: "Compute the sums from 1 to 5 and from 1 to 10 using the same subroutine.",
    expected: {output:"15\n55\n"}, input:"", tier:"maxi",
    source: ".ORIG x3000\nMOVI R1, #5\nCALL sum_to\nOUT R2\nMOVI R1, #10\nCALL sum_to\nOUT R2\nHALT\nsum_to: MOVI R2, #0\nloop: ADD R2, R2, R1\nADDI R1, R1, #-1\nBRp loop\nRET\n.END\n",
  },
];
const ids = new Set(PROFILES.map(p => p.id));
const nums = (output) => output.trim() ? output.trim().split(/\s+/).map(Number) : [];
function asBase64(data) {
  let raw="";
  for (let start=0;start<data.length;start+=8192) {
    raw+=String.fromCharCode(...data.subarray(start,start+8192));
  }
  return btoa(raw);
}
const STEP_LIMIT=10000;
const loadActions=new Set(["load","assemble-load","compile-load"]);
const loadedActions=new Set([...loadActions,"step-loaded","run-loaded","reset-loaded"]);
const legacyActions=new Set(["assemble","compile","reset","run","step"]);
let legacy;
let loaded;

function load(target, program, binary, origin) {
  const data=Uint8Array.from(atob(binary),ch=>ch.charCodeAt(0));
  if (data.length===0 || data.length%4 || origin+data.length/4>65536) {
    throw new Error("CPS32 needs complete 32-bit instructions within memory.");
  }
  if (!ids.has(target.cpsProfile)) throw new Error("Unknown CPS32 profile.");
  const view=new DataView(data.buffer);
  const words=new Map();
  for (let i=0;i<data.length;i+=4) words.set(origin+i/4,view.getUint32(i,false));
  const machine=new Machine({architecture:"CPS32",encoding:ISA_ENCODING,profileId:target.cpsProfile,origin,words,listing:[]},
    {input:program.input,maxSteps:STEP_LIMIT});
  if (target.extension) machine.available=new Set(target.instructions);
  return machine;
}

export function cps32Reference(reference) {
  return Object.fromEntries(Object.entries(reference.lc4).map(([name, spec])=>{
    const sample=reference.classroomSamples[name];
    const p=assemble(".ORIG x3000\n"+sample+"\n.END\n","V10");
    const word=p.listing[0].word;
    const binary=word.toString(2).padStart(32,"0");
    if (binary!==spec.binary) throw new Error("CPS32 and LC4 sample encoding disagreed for "+name);
    return [name,{...spec,binary}];
  }));
}

export function cps32Catalog() {
  const lessons=[...LESSONS,...extra];
  const programs=lessons.map(l=>{
    const assembled=assemble(l.source,l.profile);
    const machine=new Machine(assembled,{input:l.input,maxSteps:10000});
    const state=machine.run();
    if (state.error || state.output!==l.expected.output) throw new Error("CPS32 archived result mismatch: "+l.id);
    const first="cps32-"+l.profile.toLowerCase();
    const data=binaryImage(assembled);
    return {id:l.id,title:l.title,inputs:l.description+(l.input ? " Queued input "+l.input+"." : ""),
      input:l.input,lesson:first,min:first,cpsProfile:l.profile,source:l.source,assembly:l.source,
      language:"assembly",expected:nums(l.expected.output),binary:asBase64(data),origin:assembled.origin,
      steps:state.steps,bytes:data.length,tier:l.tier||"mini"};
  });
  const targets=PROFILES.map(p=>{
    const primary=programs.findIndex(l=>l.cpsProfile===p.id);
    const compatible=programs.filter(l=>l.cpsProfile<=p.id).map(l=>l.id);
    const first=programs[primary].id;
    return {id:"cps32-"+p.id.toLowerCase(),label:"CPS32 "+p.id,family:"cps32",cpsProfile:p.id,
      instructionBits:5,description:p.focus,focus:p.name,wordBits:p.wordBits,registers:p.registerCount,
      instructions:p.operations,examples:[first,...compatible.filter(id=>id!==first)]};
  });
  return {targets,programs};
}

function newExecution(action,target,program,text,session) {
  let {binary,origin,assembly}=program;
  if (action==="compile-load") throw new Error("CPS32 uses assembly. Choose Assembly and load the source.");
  if (action==="assemble" || action==="assemble-load") {
    const assembled=assemble(text,target.cpsProfile);
    if (target.extension) {
      const enabled=new Set(target.instructions);
      for (const record of assembled.listing) {
        if (record.kind!=="instruction") continue;
        const opcode=/^BR[NZP]*$/.test(record.op) ? "BR" : record.op;
        if (!enabled.has(opcode)) throw new Error(opcode+" is unavailable in "+target.label+".");
      }
    }
    binary=asBase64(binaryImage(assembled));
    origin=assembled.origin;
    assembly=text;
  }
  const machine=load(target,program,binary,origin);
  return {key:target.id+"/"+program.id,target,program,binary,origin,assembly,machine,session};
}

export function executeCps32(action,target,program,text,session) {
  const key=target.id+"/"+program.id;
  const usingLoaded=loadedActions.has(action);
  if (usingLoaded) {
    if (typeof session!=="string" || !session) throw new Error("Load the source before using the execution controls.");
    if (text?.length>32000) throw new Error("Limit source to 32,000 characters.");
    if (loadActions.has(action)) {
      loaded=newExecution(action,target,program,text,session);
    } else if (loaded?.session!==session || loaded.key!==key) {
      throw new Error("The loaded image is no longer available. Assemble or restore the example.");
    } else if (action==="reset-loaded") {
      loaded.machine=load(loaded.target,loaded.program,loaded.binary,loaded.origin);
    }
  } else {
    if (!legacyActions.has(action)) throw new Error("Unknown simulation action.");
    if (action!=="step" || legacy?.key!==key) legacy=newExecution(action,target,program,text);
  }
  const {machine,binary,assembly}=usingLoaded ? loaded : legacy;
  if (action==="step" || action==="step-loaded" && machine.steps<STEP_LIMIT && !machine.error) {
    try {
      machine.step();
    } catch (error) {
      if (!usingLoaded) throw error;
    }
  }
  const run=action==="run" || action==="assemble" || action==="run-loaded";
  const state=run ? machine.run() : machine.snapshot();
  const limitReached=state.steps>=STEP_LIMIT && !state.halted;
  if (state.error && !usingLoaded) throw new Error(state.error);
  const start=Math.min(Math.max(0,state.pc-3),machine.memory.length-8);
  const memory=Array.from({length:8},(_,i)=>({address:start+i,word:machine.memory[start+i]}));
  const trace=state.trace.map(t=>({step:t.step,pc:t.address,instruction:t.op,
    word:t.word.toString(16).padStart(8,"0"),
    register_changes:Object.fromEntries(t.registers.map(r=>[r.index,r.value])),
    register_before:Object.fromEntries(t.registers.map(r=>[r.index,r.before])),
    memory_changes:Object.fromEntries(t.writes.map(w=>[w.address,w.value]))}));
  let currentInstruction=null;
  if (!state.halted) {
    const word=machine.memory[state.pc];
    const text=disassemble(word,state.pc);
    currentInstruction={pc:state.pc,instruction:text.split(" ")[0],text,word:word.toString(16).padStart(8,"0")};
  }
  return {...state,output:nums(state.output),console:"",flags:{condition:state.cc},
    trace,memory,binary,assembly,session:usingLoaded ? session : null,
    currentInstruction,lastFlagsWriter:null,limitReached,stepLimit:STEP_LIMIT,
    fault:limitReached ? null : state.error};
}

