
import { assemble, binaryImage, ISA_ENCODING, Machine, PROFILES } from "./cps32.mjs";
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
let current;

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
    {input:program.input,maxSteps:10000});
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

export function executeCps32(action,target,program,text) {
  const key=target.id+"/"+program.id;
  if (action!=="step" || current?.key!==key) {
    let binary=program.binary, origin=program.origin, assembly=program.assembly;
    if (action==="assemble") {
      const p=assemble(text,target.cpsProfile);
      if (target.extension) {
        const enabled=new Set(target.instructions);
        for (const record of p.listing) {
          if (record.kind!=="instruction") continue;
          const opcode=/^BR[NZP]*$/.test(record.op) ? "BR" : record.op;
          if (!enabled.has(opcode)) throw new Error(opcode+" is unavailable in "+target.label+".");
        }
      }
      binary=asBase64(binaryImage(p));
      origin=p.origin;
      assembly=text;
    }
    current={key,binary,assembly,machine:load(target,program,binary,origin)};
  }
  const {machine,binary,assembly}=current;
  if (action==="step") machine.step();
  const state=action==="run"||action==="assemble" ? machine.run() : machine.snapshot();
  if (state.error) throw new Error(state.error);
  const start=Math.min(Math.max(0,state.pc-3),machine.memory.length-8);
  const memory=Array.from({length:8},(_,i)=>({address:start+i,word:machine.memory[start+i]}));
  const trace=state.trace.map(t=>({step:t.step,pc:t.address,instruction:t.op,
    word:t.word.toString(16).padStart(8,"0"),
    register_changes:Object.fromEntries(t.registers.map(r=>[r.index,r.value])),
    memory_changes:Object.fromEntries(t.writes.map(w=>[w.address,w.value]))}));
  return {...state,output:nums(state.output),console:"",flags:{condition:state.cc},
    trace,memory,binary,assembly};
}

