const fixtures = [
  {letters:"OK", register:1, parts:[15,15,10], pair:[8,3], branch:0, signs:"NZP", pattern:"!", rounds:3, phrase:"CAT", route:0, slots:"ABCD", key:"z", samples:[3,4,5]},
  {letters:"GO", register:2, parts:[15,15,12], pair:[2,7], branch:3, signs:"LOH", pattern:"*", rounds:4, phrase:"DOG", route:1, slots:"WXYZ", key:"c", samples:[2,7,9]},
  {letters:"HI", register:3, parts:[12,14,13], pair:[-4,-4], branch:-1, signs:"ABC", pattern:"+", rounds:5, phrase:"SUN", route:2, slots:"JKLM", key:"w", samples:[-2,5,8]},
  {letters:"UP", register:4, parts:[15,14,15], pair:[-3,4], branch:0, signs:"LMR", pattern:".", rounds:6, phrase:"MAP", route:3, slots:"EFGH", key:"p", samples:[6,2,4]},
  {letters:"NO", register:5, parts:[13,11,14], pair:[7,-2], branch:8, signs:"QRS", pattern:"#", rounds:7, phrase:"BOX", route:2, slots:"NPST", key:"r", samples:[-3,2,10]},
];

const word = number => number & 0xffff;
const binary = number => word(number).toString(2).padStart(16,"0");
const hex = number => "x"+word(number).toString(16).toUpperCase().padStart(4,"0");
const ascii = character => character.charCodeAt(0);
const listing = (lines,origin=0x3000) => [".ORIG "+hex(origin),...lines,".END"].join("\n");
const data = (label,value) => label+" .FILL #"+value;

function exercise(number,title,prompt,answer,format,hint,explanation,source,checks,input) {
  return {
    id:"warmup-"+number, title, prompt, type:"text", answer:String(answer), format, hint, explanation,
    ...(format === "text" ? {caseSensitive:true} : {}),
    code:source, lab:{source, profile:"v04", checks, ...(input === undefined ? {} : {input})},
  };
}

export function warmupQuestions(version) {
  const fixture = fixtures[version-1];
  if (!fixture) throw new RangeError("Choose warm-up version 1 through 5.");
  const {letters,register,parts,pair,branch,signs,pattern,rounds,phrase,route,slots,key,samples} = fixture;
  const [first,second] = letters;
  const [left,right] = pair;
  const origin = 0x3000 + 16*(version-1);
  const signIndex = Math.sign(branch)+1;
  const built = parts.reduce((sum,value)=>sum+value,0);
  const total = samples.reduce((sum,value)=>sum+value,0);
  const readIndex = (version-1)%3;
  const wrap = key === "z" ? "a" : String.fromCharCode(ascii(key)+1);
  const end = "TRAP x25";
  const emit = "TRAP x21";
  const read = "TRAP x20";

  return [
    exercise(1,"Print two characters",
      "Trace the two loads and OUT calls. What exact, case-sensitive text appears in the console?",
      letters,"text","OUT writes the low byte of R0 as a character.",
      "Each LD fetches one ASCII code into R0. The two calls to TRAP x21 print "+letters+" in order.",
      listing(["LD R0, FIRST",emit,"LD R0, SECOND",emit,end,data("FIRST",ascii(first)),data("SECOND",ascii(second))]),
      {output:letters}),

    exercise(2,"Clear a register with AND",
      "Encode AND R"+register+", R"+register+", #0 as a 16-bit binary word, including leading zeros.",
      binary(0x5020|(register<<9)|(register<<6)),"binary",
      "Use opcode 0101, the same destination and source register, immediate-mode bit 1, and imm5 = 00000.",
      "AND with zero clears every bit. After the instruction R"+register+" is zero and Z is set.",
      listing(["LD R"+register+", INITIAL","AND R"+register+", R"+register+", #0",end,data("INITIAL",16+version)]),
      {registers:{[register]:0}}),

    exercise(3,"Build a constant with imm5",
      "What signed decimal value does R0 hold after the three ADD instructions?",
      built,"integer","A signed imm5 can hold values from −16 through 15. The register carries the running total.",
      "Each ADD is within the immediate range. Starting at zero, "+parts.join(" + ")+" gives "+built+".",
      listing(["AND R0, R0, #0",...parts.map(value=>"ADD R0, R0, #"+value),end]),{registers:{0:built}}),

    exercise(4,"Copy a register without MOV",
      "After both loads, which signed decimal value will the register-form ADD copy into R2?",
      left,"integer","R2 is cleared before it participates in the addition.",
      "The AND clears R2. Adding the unchanged value from R5 to zero copies "+left+" to R2.",
      listing(["LD R5, ORIGINAL","LD R2, OLD","AND R2, R2, #0","ADD R2, R2, R5",end,data("ORIGINAL",left),data("OLD",right)]),
      {registers:{2:word(left),5:word(left)}}),

    exercise(5,"Subtract with two’s complement",
      "What signed decimal result does the program place in R3?",
      left-right,"integer","NOT R4, R2 followed by ADD #1 calculates the two’s complement of R2.",
      "The program adds R1 to the negated R2. "+left+" − ("+right+") = "+(left-right)+".",
      listing(["LD R1, LEFT","LD R2, RIGHT","NOT R4, R2","ADD R4, R4, #1","ADD R3, R1, R4",end,data("LEFT",left),data("RIGHT",right)]),
      {registers:{3:word(left-right)}}),

    exercise(6,"Branch on zero, positive, or negative",
      "Which single case-sensitive character does the program print for the starting value "+branch+"?",
      signs[signIndex],"text","ADD #0 sets the condition codes without changing the value in R0.",
      "The condition code is "+["N","Z","P"][signIndex]+". The selected path loads and prints "+signs[signIndex]+".",
      listing(["LD R0, INITIAL","ADD R0, R0, #0","BRz ZERO","BRp POSITIVE","LD R0, MARKN","BRnzp SHOW",
        "ZERO LD R0, MARKZ","BRnzp SHOW","POSITIVE LD R0, MARKP","SHOW "+emit,end,data("INITIAL",branch),
        data("MARKN",ascii(signs[0])),data("MARKZ",ascii(signs[1])),data("MARKP",ascii(signs[2]))]),{output:signs[signIndex]}),

    exercise(7,"Use an unconditional back edge",
      "How many times does OUT execute? The branch back to LOOP uses all three condition bits.",
      rounds,"integer","The separate BRz guard ends the repetition before printing when the counter is zero.",
      "BRnzp takes the back edge for any condition code. The BRz at the top stops at zero after "+rounds+" prints.",
      listing(["LD R0, MARK","LD R1, COUNT","LOOP ADD R1, R1, #0","BRz DONE",emit,"ADD R1, R1, #-1",
        "BRnzp LOOP","DONE "+end,data("MARK",ascii(pattern)),data("COUNT",rounds)]),{output:pattern.repeat(rounds),registers:{1:0}}),

    exercise(8,"Load an address with LEA",
      "What hexadecimal address is in R0 after LEA? Count instruction words from the origin.",
      hex(origin+3),"hex","The LD and HALT before MSG each take one instruction word. LEA takes one as well.",
      "MSG is at "+hex(origin+3)+". LEA computes that address, and LD R1, PTR reads the same address from the pointer slot.",
      listing(["LEA R0, MSG","LD R1, PTR",end,"MSG .STRINGZ "+JSON.stringify(phrase),"PTR .FILL MSG"],origin),
      {registers:{0:origin+3,1:origin+3}}),

    exercise(9,"Index a string with LDR",
      "Which two characters appear in the console? Preserve their order and case.",
      phrase[0]+phrase[2],"text","Offsets 0 and 2 refer to the first and third words from the string base.",
      "R3 holds the string’s address. LDR reads S[0] and S[2], so the program prints "+phrase[0]+phrase[2]+".",
      listing(["LEA R3, TEXT","LDR R0, R3, #0",emit,"LDR R0, R3, #2",emit,end,"TEXT .STRINGZ "+JSON.stringify(phrase)]),
      {output:phrase[0]+phrase[2]}),

    exercise(10,"Store and reload consecutive words",
      "Which hexadecimal value is in memory at x3101 when the program halts?",
      hex(ascii(second)),"hex","The second STR uses base x3100 plus offset 1.",
      "The first STR stores "+first+" at x3100. The second stores "+second+" at x3101 as "+hex(ascii(second))+". The two LDR instructions read them back.",
      listing(["LD R5, BASE","LD R0, FIRST","STR R0, R5, #0","LD R0, SECOND","STR R0, R5, #1",
        "LDR R0, R5, #0",emit,"LDR R0, R5, #1",emit,end,"BASE .FILL x3100",data("FIRST",ascii(first)),data("SECOND",ascii(second))]),
      {memory:{[0x3100]:ascii(first),[0x3101]:ascii(second)},output:letters}),

    exercise(11,"Follow a pointer with STI and LDI",
      "What character appears after STI writes through the pointer and LDI reads through it?",
      second,"text","PTR contains the address of CELL. Follow the pointer before reading or writing the character.",
      "STI changes CELL to "+hex(ascii(second))+". LDI fetches that same word into R0 and OUT prints "+second+".",
      listing(["LD R0, NEWCHAR","STI R0, PTR","LDI R0, PTR",emit,end,"PTR .FILL CELL",data("CELL",ascii(first)),data("NEWCHAR",ascii(second))]),
      {memory:{[0x3006]:ascii(second)},output:second}),

    exercise(12,"Read two keys and reverse their order",
      "The queued input is "+letters+". What exact text does this program print?",
      second+first,"text","TRAP x20 reads without echo. R1 keeps the first key while R0 receives the second.",
      "The first OUT writes "+second+". The copy back from R1 lets the next OUT write "+first+".",
      listing([read,"ADD R1, R0, #0",read,emit,"ADD R0, R1, #0",emit,end]),{output:second+first},letters),

    exercise(13,"Compare two values and store the relation",
      "What signed integer does the program store at RESULT for "+left+" and "+right+"?",
      Math.sign(left-right),"integer","The branch tests R1 minus R2. Follow the negative, zero, or positive path.",
      "The subtraction gives "+(left-right)+". The program stores −1, 0, or 1 to represent the sign, here "+Math.sign(left-right)+".",
      listing(["LD R1, LEFT","LD R2, RIGHT","NOT R4, R2","ADD R4, R4, #1","ADD R3, R1, R4","BRn LOWER",
        "BRz EQUAL","AND R0, R0, #0","ADD R0, R0, #1","BRnzp STORE","LOWER AND R0, R0, #0","ADD R0, R0, #-1",
        "BRnzp STORE","EQUAL AND R0, R0, #0","STORE ST R0, RESULT",end,data("LEFT",left),data("RIGHT",right),"RESULT .BLKW #1"]),
      {registers:{0:word(Math.sign(left-right))},memory:{[0x3012]:word(Math.sign(left-right))}}),

    exercise(14,"Count down with BRp",
      "How many times is the BRp back edge taken? Count only branches whose PC changes to LOOP.",
      rounds,"integer","This countdown prints once per iteration. After the last decrement, BRp falls through.",
      "The initial count is "+(rounds+1)+". After each of the first "+rounds+" decrements the count is positive. At zero BRp does not branch.",
      listing(["LD R0, MARK","LD R2, COUNT","LOOP "+emit,"ADD R2, R2, #-1","BRp LOOP",end,
        data("MARK",ascii(pattern)),data("COUNT",rounds+1)]),{output:pattern.repeat(rounds+1),registers:{2:0}}),

    exercise(15,"Sum three values through pointers",
      "What signed decimal sum is in R0 after the three address-and-load pairs?",
      total,"integer","The LD instructions fetch addresses. LDR reads one value at each fetched address.",
      "The running total adds the three data words: "+samples.join(" + ")+" = "+total+".",
      listing(["AND R0, R0, #0","LD R1, PTR_A","LDR R2, R1, #0","ADD R0, R0, R2",
        "LD R1, PTR_B","LDR R2, R1, #0","ADD R0, R0, R2","LD R1, PTR_C","LDR R2, R1, #0",
        "ADD R0, R0, R2",end,"PTR_A .FILL DATA_A","PTR_B .FILL DATA_B","PTR_C .FILL DATA_C",
        data("DATA_A",samples[0]),data("DATA_B",samples[1]),data("DATA_C",samples[2])]),{registers:{0:word(total)}}),

    exercise(16,"Dispatch to one of four paths",
      "The initial slot in R3 is "+route+". Which single case-sensitive character does the dispatch print?",
      slots[route],"text","Track the zero test after each subtraction of one.",
      "The zero test selects slot "+route+" and loads its corresponding character "+slots[route]+".",
      listing(["LD R3, SLOT","BRz ZERO","ADD R3, R3, #-1","BRz ONE","ADD R3, R3, #-1","BRz TWO",
        "LD R0, MARK3","BRnzp SHOW","ZERO LD R0, MARK0","BRnzp SHOW","ONE LD R0, MARK1","BRnzp SHOW","TWO LD R0, MARK2",
        "SHOW "+emit,end,data("SLOT",route),...[...slots].map((char,index)=>data("MARK"+index,ascii(char)))]),{output:slots[route]}),

    exercise(17,"Save registers in a reserved buffer",
      "What signed decimal value is restored into R4 by the LDR at buffer index "+readIndex+"?",
      samples[readIndex],"integer","Each STR uses a different offset from BUF. Match the LDR offset to one of them.",
      "The stores save R0, R1, and R2 at offsets 0, 1, and 2. The load at index "+readIndex+" therefore reads "+samples[readIndex]+".",
      listing(["LD R0, FIRST","LD R1, SECOND","LD R2, THIRD","LEA R5, BUF","STR R0, R5, #0","STR R1, R5, #1",
        "STR R2, R5, #2","LDR R4, R5, #"+readIndex,end,data("FIRST",samples[0]),data("SECOND",samples[1]),
        data("THIRD",samples[2]),"BUF .BLKW #3"]),{registers:{4:word(samples[readIndex])}}),

    exercise(18,"Hand-encode a forward branch",
      "Encode BRp NEXT as a 16-bit binary word. There "+(version===1?"is 1 instruction":"are "+version+" instructions")+" between the branch and NEXT.",
      binary(0x0200|version),"binary","Use opcode 0000 and mask 001. PCoffset9 counts from the word after the branch.",
      "The mask selects P. The target is "+version+" word"+(version===1?"":"s")+" beyond PC+1, so the word is "+binary(0x0200|version)+".",
      listing(["AND R1, R1, #0","ADD R0, R0, #1","BRp NEXT",...partsForBranch(version),"NEXT "+end]),
      {registers:{0:1}}),

    exercise(19,"Stop a string walk at a sentinel",
      "The data uses xFFFF as its end marker. What exact text appears before the stop?",
      letters,"text","ADD R2, R0, #1 sets Z exactly when the loaded word is xFFFF.",
      "The two letter words do not satisfy the stop comparison. The next word, xFFFF, wraps to zero when 1 is added, and BRz skips OUT.",
      listing(["LD R1, START","LOOP LDR R0, R1, #0","ADD R2, R0, #1","BRz DONE",emit,
        "ADD R1, R1, #1","BRnzp LOOP","DONE "+end,"START .FILL TEXT",data("TEXT",ascii(first)),data("NEXT",ascii(second)),".FILL xFFFF"]),
      {output:letters}),

    exercise(20,"Read a character and advance with wrap",
      "The input queue contains the lowercase character "+key+". Which single case-sensitive character does the program print?",
      wrap,"text","The program compares the character with ASCII z before deciding whether to increment or wrap.",
      "TRAP x20 reads without echo. For z the program loads a, and for other tested lowercase inputs it adds one to the ASCII code.",
      listing([read,"LD R1, NEG_Z","ADD R2, R0, R1","BRz WRAP","ADD R0, R0, #1","BRnzp SHOW",
        "WRAP LD R0, LOWER_A","SHOW "+emit,end,data("NEG_Z",-ascii("z")),data("LOWER_A",ascii("a"))]),
      {output:wrap},key),
  ];
}

function partsForBranch(count) {
  return Array.from({length:count},()=>"ADD R0, R0, #-1");
}
