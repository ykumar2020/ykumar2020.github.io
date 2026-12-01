// Practice variants for the 58 concepts in Final Exam Practice QUES.
const hex = value => "x" + (value & 0xffff).toString(16).toUpperCase().padStart(4, "0");
const bits = (value, width) => ((value + 2 ** width) % 2 ** width).toString(2).padStart(width, "0");

export function examQuestions(version) {
  const pick = values => values[version - 1];
  const choice = (id, title, prompt, answer, distractors, hint, explanation, code) => {
    const options = [answer, ...distractors];
    const rotate = (version + id.length) % options.length;
    return {id, title, prompt, type: "choice", answer, options: [...options.slice(rotate), ...options.slice(0, rotate)],
      hint, explanation, code};
  };
  const field = (id, title, prompt, answer, format, hint, explanation, code) =>
    ({id, title, prompt, type: "text", answer: String(answer), format, hint, explanation, code});

  const coreCount = pick([2, 4, 6, 8, 12]);
  const platform = pick(["laptop", "game console", "router", "workstation", "controller"]);
  const isa = pick(["LC-3", "ASJ32", "CPS32", "LC-3", "CPS32"]);
  const otherIsa = pick(["CPS32", "LC-3", "ASJ32", "ASJ32", "LC-3"]);
  const translator = pick(["Assembler", "Compiler", "Interpreter", "Assembler", "Compiler"]);
  const translateTask = pick([
    "turns LC-3 mnemonics and labels into machine words",
    "lowers a structured language to assembly",
    "executes source-language operations one at a time",
    "resolves a local label and inserts its PC-relative offset",
    "converts a nested high-level loop to low-level branches",
  ]);
  const continuous = pick(["voltage", "distance", "shaft angle", "current", "fluid level"]);
  const sample = pick(["measured temperatures", "audio samples", "color codes", "sensor counts", "pixel values"]);
  const width = pick([6, 8, 10, 12, 16]);
  const magnitude = pick([3, 9, 13, 17, 21]);
  const overflowCase = pick([[4, 6, 4], [5, 13, 2], [6, 17, 20], [7, 28, 19], [8, 64, 71]]);
  const [overflowWidth, left, right] = overflowCase;
  const mathematical = left + right;
  const bound = 2 ** (overflowWidth - 1);
  const overflow = mathematical >= bound;
  const maskWidth = pick([4, 5, 6, 7, 8]);
  const andA = pick([3, 14, 21, 25, 170]);
  const andB = pick([5, 25, 46, 86, 195]);
  const signedA = pick([-7, -11, -12, -25, -40]);
  const signedB = pick([-7, -8, -15, -25, -41]);
  const relation = signedA === signedB ? "Equal" : signedA < signedB ? "First is smaller" : "First is larger";
  const boolA = pick([true, false, true, false, true]);
  const boolB = pick([false, false, true, true, false]);
  const negatedName = version === 5 ? "B" : "A";
  const otherName = version === 5 ? "A" : "B";
  const negatedValue = !(version === 5 ? boolB : boolA);
  const logicResult = negatedValue || (version === 5 ? boolA : boolB);
  const patternBits = pick([5, 7, 9, 11, 13]);
  const addresses = pick([8, 10, 12, 14, 16]);
  const unit = pick([2, 4, 8, 16, 32]);
  const lowAddress = pick([0x15, 0x25, 0x31, 0x48, 0x59]);
  const highAddress = pick([0x95, 0x100, 0x410, 0x640, 0x730]);
  const wordWidth = pick([8, 16, 24, 32, 64]);
  const offsetInstruction = pick(["LDR", "LD", "ST", "LDI", "STR"]);
  const place = pick([0x3000, 0x3700, 0x4100, 0x5400, 0x7f00]);
  const memoryCost = pick([25, 40, 50, 72, 100]);
  const comparePC = pick([0x31ff, 0x39ff, 0x5000, 0x62fe, 0x7fff]);
  const compareOffset = pick([0, 1, -2, 0, 0]);
  const effective = (comparePC + 1 + compareOffset) & 0xffff;
  const samePrefix = (comparePC >> 9) === (effective >> 9);
  const branchTarget = place + pick([-256, -255, 128, 256, 257]);
  const branchOffset = branchTarget - (place + 1);
  const reachable = branchOffset >= -256 && branchOffset <= 255;
  const leaPC = pick([0xf011, 0x3100, 0xfffe, 0x7fff, 0x4200]);
  const leaOffset = pick([0, 7, 1, 0, -4]);
  const leaValue = (leaPC + 1 + leaOffset) & 0xffff;
  const leaFlag = leaValue === 0 ? "Z" : leaValue >= 0x8000 ? "N" : "P";
  const farData = place + pick([0x400, 0xf0, 0x500, -0x80, -0x310]);
  const baseReg = farData + pick([33, -80, -7, 90, 20]);
  const loadOffset = farData - (place + 1);
  const storeOffset = farData - baseReg;
  const access = loadOffset >= -256 && loadOffset <= 255 ? "LD" :
    storeOffset >= -32 && storeOffset <= 31 ? "STR" : "Neither";
  const offsetWidth = pick([6, 9, 11, 6, 9]);
  const offsetOp = pick(["LDR", "LD", "JSR", "STR", "LEA"]);
  const dst = pick([6, 3, 1, 7, 0]);
  const src = pick([5, 1, 7, 4, 2]);
  const copyCode = [
    "(i)   " + bits(0x1020 | dst << 9 | src << 6, 16),
    "(ii)  " + bits(0x503f | dst << 9 | src << 6, 16),
    "(iii) " + bits(0x903f | dst << 9 | src << 6, 16),
  ].join("\n");
  const immediate = pick([-3, 5, 0, -16, 15]);
  const frameA = pick(["LOOP", "READ", "STORE", "DONE", "AGAIN"]);
  const startAddress = pick([0x3000, 0x3500, 0x4000, 0x4300, 0x5000]);
  const reserve = pick([2, 3, 4, 5, 8]);
  const stackStart = pick([0x4306, 0x440a, 0x5100, 0x3f08, 0x6ff0]);
  const stackTrace = pick([
    ["push 4", "push 3", "pop", "push 8", "push 3"],
    ["push 9", "pop", "push 3", "push 6", "pop"],
    ["pop", "push 8", "pop", "push 3", "pop"],
    ["push 5", "push 1", "pop", "push 3", "pop"],
    ["pop", "push 6", "push 2", "push 8", "push 1"],
  ]);
  const stackDelta = stackTrace.reduce((delta, action) => delta + (action === "pop" ? 1 : -1), 0);

  return [
    choice("exam-cores", "Processor cores", "A " + platform + " has " + coreCount + " CPU cores on a single chip. What does that specification establish?",
      "A single chip contains multiple processing cores",
      ["Each core must live on a separate chip", "Every program must use all the cores", "All cores share a single register set"],
      "Distinguish the chip package from the processing cores inside it.",
      "A multicore chip contains several processing cores. A particular program may use only one."),
    choice("exam-portability", "Instruction-set compatibility", "Can a " + isa + " machine-code file run directly as native " + otherIsa + " instructions?",
      "No, the instruction encodings and semantics differ",
      ["Yes, if both machines use binary", "Yes, if the files have the same suffix", "Yes, if the source labels match"],
      "A machine-code word has meaning only under its instruction set.",
      "The target machine needs code for its own ISA. Translation or emulation can bridge the two."),
    choice("exam-algorithm", "What makes an algorithm", "Which set of requirements makes a procedure to " +
      pick(["sum a list", "seek a key", "sort a list", "measure a range", "count set bits"]) + " a terminating algorithm?",
      "Precise executable steps and termination on valid inputs",
      ["Precise steps only, even if it never stops", "Termination only, even if the steps are ambiguous", "Using the fastest possible processor"],
      "Ask whether each step can be carried out and whether repetition ends.",
      "An algorithm has definite, effectively computable steps and terminates on its specified inputs."),
    choice("exam-translation", "Language tools", "Which tool " + translateTask + "?",
      translator, ["Assembler", "Compiler", "Interpreter", "Debugger"].filter(option => option !== translator),
      "The source language and the desired output distinguish the tools.",
      "An assembler encodes assembly. A compiler translates a higher-level language. An interpreter executes its operations directly."),
    choice("exam-analog-digital", "Continuous and discrete values", "A device computes directly with continuously varying " + continuous +
      ". Another represents " + sample + " using discrete symbols. How are the two devices classified?",
      "Analog, then digital", ["Digital, then analog", "Both analog", "Both digital"],
      "The physical quantity can vary between representable levels. The symbol set is discrete.",
      "Analog computation uses continuously variable physical quantities. Digital computation uses discrete representations."),
    choice("exam-isa", "What an ISA defines", "Where is the rule specified for interpreting " +
      pick(["an immediate", "an address offset", "an operand type", "a register operand", "a signed word"]) + " in a machine instruction?",
      "Instruction set architecture", ["Cache replacement policy", "Application linking plan", "Processor package layout"],
      "This is a contract that machine-language code relies on.",
      "Supported data types and addressing modes are part of the ISA."),
    field("exam-signed-encoding", "Two’s complement encoding", "Enter the " + width + "-bit two’s complement word for −" + magnitude + ".",
      bits(-magnitude, width), "binary", "Take 2 to the word width and subtract the magnitude.",
      (2 ** width) + " − " + magnitude + " equals " + (2 ** width - magnitude) + ", whose " + width + "-bit encoding is " + bits(-magnitude, width) + "."),
    choice("exam-overflow", "Signed overflow", "On a " + overflowWidth + "-bit two’s complement machine, do " + left + " and " + right + " produce signed overflow when added?",
      overflow ? "Overflow" : "No overflow", [overflow ? "No overflow" : "Overflow"],
      "Compare the mathematical sum to the largest signed positive value.",
      "The sum is " + mathematical + ". The positive limit is " + (bound - 1) +
      (overflow ? ", so the stored result wraps into the negative range." : ", so the sum fits.")),
    field("exam-and", "Bitwise AND", "Compute the " + maskWidth + "-bit AND of the given words.",
      bits(andA & andB, maskWidth), "binary", "A result bit is 1 only where both input bits are 1.",
      "The two inputs share 1s exactly at the positions marked by " + bits(andA & andB, maskWidth) + ".",
      bits(andA, maskWidth) + "\n" + bits(andB, maskWidth)),
    choice("exam-sign-extension", "Compare signed words", "Compare the two signed two’s complement values, each interpreted at its shown width.",
      relation, ["Equal", "First is smaller", "First is larger"].filter(option => option !== relation),
      "Repeating the sign bit when extending a negative word preserves its value.",
      "The first word represents " + signedA + " and the second represents " + signedB + ".",
      bits(signedA, 16) + "\n" + bits(signedB, 8)),
    choice("exam-not-or", "NOT combined with OR", "What is the value of (NOT " + negatedName + ") OR " +
      otherName + " if A is " + boolA + " and B is " + boolB + "?",
      String(logicResult), [String(!logicResult)],
      "Apply NOT to " + negatedName + " before considering OR.",
      "NOT " + negatedName + " is " + negatedValue + ". An OR is true when at least one input is true."),
    choice("exam-inclusive-or", "Inclusive OR", "A " +
      pick(["warning lamp", "status light", "permission check", "wake signal", "test indicator"]) + " uses A OR B. When does it evaluate to true?",
      "At least one input is true", ["Exactly one input is true", "Both inputs must be true", "Both inputs are false"],
      "Consider what happens when both inputs are true.",
      "Inclusive OR accepts one true input or two true inputs. Exactly one describes XOR."),
    choice("exam-unsigned", "Unsigned representation", "Can an unsigned " + width + "-bit integer represent −" + magnitude + " as its numeric value?",
      "No, unsigned values are nonnegative", ["Yes, use two’s complement", "Yes, reserve the top bit for a sign", "Yes, if parity is even"],
      "Unsigned encoding assigns each bit a nonnegative weight.",
      "The unsigned range is 0 through " + (2 ** width - 1) + ". A signed interpretation would use a different mapping."),
    field("exam-patterns", "Number of bit patterns", "A field contains " + patternBits + " independent bits. How many distinct values can its patterns encode?",
      2 ** patternBits, "integer", "Every additional bit doubles the number of patterns.",
      "There are 2 choices at each of " + patternBits + " positions, giving " + (2 ** patternBits) + " patterns."),
    choice("exam-operation-latency", "ADD and AND latency", "For a " + wordWidth +
      "-bit circuit, a bitwise AND level takes one gate delay. A ripple-carry ADD uses a carry chain spanning multiple stages. In this model which result is available sooner?",
      "AND", ["ADD", "Both results at the same time", "Word width makes comparison impossible in this model"],
      "Each AND bit is independent. A carry may depend on earlier stages.",
      "The specified AND computes in parallel, while the assigned ADD must wait for a carry chain."),
    choice("exam-bit", "Binary terminology", "What is each single position called in the binary word " + bits(andA, maskWidth) + "?",
      "Bit", ["Byte", "Word", "Opcode"],
      "The term combines parts of the words binary and digit.",
      "A bit is one binary digit with two possible values."),
    choice("exam-alu", "Arithmetic and logic unit", "Which processor unit computes " +
      pick(["an addition result", "a bitwise AND", "a bitwise inversion", "a subtraction result", "a comparison by subtraction"]) + "?",
      "ALU", ["MAR", "PC", "Instruction register"],
      "This unit performs arithmetic and Boolean computations.",
      "ALU stands for arithmetic and logic unit. The other named components hold state rather than performing the computation."),
    choice("exam-addressability", "Width of one memory location", "A memory system is described only as having " + addresses + "-bit addresses. What can you infer about its addressability?",
      "The size of one addressable location is unspecified", ["It is one byte", "It is " + addresses + " bits", "It is " + (2 ** addresses) + " bits"],
      "Address capacity counts locations. Addressability describes the size of just one.",
      "The number of address bits cannot determine whether each location holds a bit, byte, or word."),
    choice("exam-byte", "Byte-addressable storage", "In a system that puts one " +
      pick(["ASCII character", "8-bit status code", "8-bit sample", "8-bit color channel", "byte of text"]) +
      " in each addressable location, with each location 8 bits wide, what is the addressable unit?",
      "Byte", ["Bit", "Nibble", "16-bit word"],
      "A nibble is four bits. Two nibbles form the required unit.",
      "Each address identifies an eight-bit byte."),
    choice("exam-register", "Storage as a unit", "What component holds a " + unit + "-bit quantity as one unit until it is replaced?",
      "Register", ["Multiplexer", "Decoder", "AND gate"],
      "Select the component that can retain a value.",
      "A register stores a group of bits together. A multiplexer selects an input, and a decoder or gate implements logic."),
    field("exam-location-count", "Address-space capacity", "How many distinct locations does a memory with " + addresses + " binary address bits identify?",
      2 ** addresses, "integer", "Count the unique address patterns.",
      "There is one location for each of " + (2 ** addresses) + " address patterns."),
    choice("exam-address-vs-value", "Addresses and stored values", "Must the word at address " + hex(highAddress) +
      " contain a larger numeric value than the word at address " + hex(lowAddress) + "?",
      "No, the address and stored value are independent", ["Yes, because the address is greater", "Yes, if both words are the same size"],
      "An address selects a location. It says nothing about the bits currently there.",
      "A higher address can contain any representable word, including a smaller value."),
    choice("exam-unified-memory", "Instructions and data", "A program’s machine instructions and its " +
      pick(["array", "constants", "text", "scratch variables", "table"]) + " use one address space in a stored-program machine. What can that memory hold?",
      "Both instructions and data", ["Only instructions", "Only data", "Only addresses"],
      "What is fetched as an instruction and what is read as an operand can occupy the same memory.",
      "In a unified stored-program memory, bits can represent instructions or data according to how the program uses them."),
    choice("exam-register-width", "Register and ALU width", "A simple machine feeds each ALU operand from an entire general register in one transfer. Its operands are " +
      wordWidth + " bits wide. How wide is each of those registers in this model?",
      wordWidth + " bits", [(wordWidth / 2) + " bits", (wordWidth * 2) + " bits", "Width unrelated to the ALU input"],
      "One entire register directly supplies one operand.",
      "The specified data path uses " + wordWidth + "-bit registers to supply its " + wordWidth + "-bit ALU operands."),
    choice("exam-decode", "Instruction decoding", "For LC-3 " + offsetInstruction + ", which instruction field first tells the decoder what operation to perform?",
      "Opcode", ["Offset", "Destination or source register", "Address of the instruction"],
      "The decoder must identify the operation before interpreting its operands.",
      "The opcode identifies the operation. Register and offset fields are interpreted within that operation’s format."),
    choice("exam-instruction-order", "Phases of an instruction", "Which sequence is appropriate for " + offsetInstruction +
      " in the six-phase textbook instruction model? A phase with no work may be skipped.",
      "Fetch → Decode → Evaluate address → Fetch operands → Execute → Store result",
      ["Fetch → Decode → Fetch operands → Evaluate address → Execute → Store result",
        "Fetch → Evaluate address → Decode → Fetch operands → Store result → Execute",
        "Decode → Fetch → Execute → Evaluate address → Fetch operands → Store result"],
      "Decode precedes address calculation, and the address is needed before a memory operand can be fetched.",
      "Fetch obtains the instruction, Decode identifies it, Evaluate address finds an operand location, Fetch operands reads inputs, Execute performs the operation, and Store result commits its result."),
    choice("exam-control-pc", "When a branch changes the PC", "In the textbook instruction cycle, during which phase does a taken LC-3 " +
      pick(["BRp", "BRn", "BRz", "BRzp", "BRnz"]) + " install its branch target in PC?",
      "Execute", ["Fetch", "Decode", "Evaluate address"],
      "Fetch advances to the sequential address. The branch action may later replace it.",
      "A taken branch commits the computed target during Execute."),
    choice("exam-address-phase", "Evaluate the operand address", "In an exercise about " +
      pick(["array indexing", "loading a constant", "saving a word", "following a pointer", "writing an array entry"]) +
      ", which listed instruction needs to compute a data address? Assume register-only forms for arithmetic instructions.",
      offsetInstruction, ["ADD", "AND", "NOT"],
      "A register-only arithmetic instruction can get its operand values from registers.",
      offsetInstruction + " uses an effective memory address. The other listed forms operate on registers."),
    choice("exam-fetch", "Where instructions come from", "At instruction fetch, PC is " + hex(place) + ". From where does the machine read the instruction into IR?",
      "Memory at the address in PC", ["The value of PC itself", "An input device", "The ALU result"],
      "PC identifies the location to read. IR holds the fetched word.",
      "The instruction register receives the word fetched from memory at " + hex(place) + "."),
    choice("exam-load-latency", "Load versus register jump cost", "Ignore instruction fetch and equal control overhead. One data-memory read takes " +
      memoryCost + " cycles and one register read takes one cycle. Compare the additional operand-read costs of LC-3 LD and JMP R3.",
      "LD takes " + (memoryCost - 1) + " more cycles",
      ["JMP takes " + (memoryCost - 1) + " more cycles", "They cost the same", "LD takes one more cycle"],
      "LD reads a data word from memory. JMP R3 obtains its target from a register.",
      "The operand-read costs in this model are " + memoryCost + " and 1 cycles. The difference is " + (memoryCost - 1) + "."),
    field("exam-fetch-next-pc", "Sequential PC update", "The LC-3 fetches an instruction from " + hex(place) +
      ". What is PC immediately after its sequential increment, before any branch takes effect?",
      hex(place + 1), "hex", "LC-3 uses word addresses. Instruction fetch advances by one address.",
      "PC becomes " + hex(place + 1) + " as part of Fetch."),
    choice("exam-mar", "Memory address register", "For a textbook read at address " + hex(highAddress) +
      ", which register is supplied the address of the location to access?",
      "MAR", ["MDR", "IR", "ALU"],
      "Different registers hold the address and the transferred data.",
      "MAR holds the address. MDR holds the value transferred to or from that memory location."),
    choice("exam-pc", "Program counter", "Which value is in the program counter just before a fetch at " + hex(place) + "?",
      "The address " + hex(place), ["The machine word stored at " + hex(place), "The previous instruction’s result", "The decoded opcode"],
      "PC selects the next instruction to fetch.",
      "The PC contains the address of the next instruction in this situation. The fetched word goes into IR."),
    choice("exam-register-vs-memory", "Register and memory access", "A classroom machine models a register read as one cycle and a data-memory read as " +
      memoryCost + " cycles. Which access is faster under this assumption?",
      "Register read", ["Data-memory read", "They take the same time"],
      "Compare the model’s cycle counts.",
      "One cycle is less than " + memoryCost + " cycles. Exact timing on hardware depends on its implementation."),
    choice("exam-relative-boundary", "PC-relative addressing across a boundary", "An LC-3 instruction is fetched at " + hex(comparePC) +
      " with signed PCoffset9 = " + compareOffset + ". Do bits 15 through 9 of its effective address match bits 15 through 9 of the original instruction address?",
      samePrefix ? "They match" : "They differ", [samePrefix ? "They differ" : "They match"],
      "First find the effective address using the incremented PC. Then compare the upper seven bits.",
      "The effective address is " + hex(effective) + ". Its upper seven bits " + (samePrefix ? "match" : "differ from") +
      " those of " + hex(comparePC) + ". PC-relative addition can cross a 512-word boundary."),
    choice("exam-branch-range", "Reach of an LC-3 branch", "Can a taken LC-3 BR instruction at " + hex(place) +
      " target " + hex(branchTarget) + " using one signed PCoffset9?",
      reachable ? "Reachable" : "Outside the range", [reachable ? "Outside the range" : "Reachable"],
      "Subtract the incremented PC from the target and test the signed nine-bit range.",
      "The required offset is " + branchOffset + ". PCoffset9 represents −256 through 255."),
    choice("exam-lea-flags", "Interpreting a loaded address", "This question uses an LC-3 course model where LEA updates N/Z/P from the address it writes. " +
      "If LEA is fetched at " + hex(leaPC) + " with PCoffset9 = " + leaOffset + ", which condition code results?",
      leaFlag, ["N", "Z", "P"].filter(option => option !== leaFlag),
      "Use PC + 1 + the signed offset, retain 16 bits, and interpret the result as signed for N/Z/P.",
      "LEA writes " + hex(leaValue) + ". In this stated model that value sets " + leaFlag + "."),
    choice("exam-far-location", "Which instruction can reach a location", "At " + hex(place) + ", the required data location is " +
      hex(farData) + " and R2 holds " + hex(baseReg) + ". Which LC-3 form can directly read or write the contents of that location with a legal offset?",
      access, ["LD", "STR", "Neither"].filter(option => option !== access),
      "LD uses signed PCoffset9. STR uses signed offset6 from the given R2 base.",
      "LD needs offset " + loadOffset + " from PC+1, with range −256 to 255. STR needs offset " +
      storeOffset + " from R2, with range −32 to 31."),
    field("exam-max-offset", "Largest positive signed offset", "The LC-3 instruction " + offsetOp +
      " has a signed " + offsetWidth + "-bit offset field. What is its largest positive offset?",
      2 ** (offsetWidth - 1) - 1, "integer", "The most significant bit carries the sign weight.",
      "A signed " + offsetWidth + "-bit field has positive maximum 2^(" + (offsetWidth - 1) + ") − 1."),
    choice("exam-lea-operand", "Address versus contents", "The label DATA is at " + hex(place + 8) +
      ". Which LC-3 instruction places DATA’s address in R0 without fetching DATA’s contents?",
      "LEA R0, DATA", ["LD R0, DATA", "LDI R0, DATA", "LDR R0, R2, #0"],
      "Find the operation that computes the effective address itself.",
      "LEA writes the address. LD and LDR read a word at an address, and LDI follows an extra pointer read."),
    choice("exam-copy-encoding", "Decode a register copy", "Which 16-bit words copy R" + src + " into R" + dst + " for every possible source value?",
      "(i) and (ii)", ["Only (i)", "Only (iii)", "(ii) and (iii)", "All three"],
      "ADD with 0 or AND with an all-ones word preserves every bit.",
      "(i) is ADD with immediate 0. (ii) is AND with immediate −1, sign-extended to all ones. (iii) complements the source rather than copying it.", copyCode),
    choice("exam-immediate", "Operand embedded in an instruction", "In the displayed LC-3 instruction, how is the constant " + immediate + " supplied?",
      "Immediate operand", ["A value read from memory", "A value read from another general register", "A condition-code flag"],
      "A # marks the literal operand in LC-3 assembly.",
      "The constant is encoded directly in the instruction’s imm5 field and sign-extended by the processor.",
      "ADD R" + dst + ", R" + src + ", #" + immediate),
    choice("exam-breakpoint", "Pause for debugging", "You want to pause program execution before the instruction at " + hex(place) + ". Which debugger feature matches that goal?",
      "Breakpoint at that address", ["Reset of all registers", "Removal of every comment", "Ignore the program counter"],
      "This feature stops execution at a chosen location and leaves state available for inspection.",
      "A breakpoint lets you stop at a selected instruction and examine registers and memory."),
    choice("exam-iteration", "Structured control flow", "What structure repeatedly " +
      pick(["updates a sum", "moves an array pointer", "checks a character", "decrements a count", "checks a search condition"]) + " until its condition changes?",
      "Iteration", ["Selection only", "Straight-line sequence", "Data declaration"],
      "A loop revisits its body.",
      "Iteration executes a sequence repeatedly according to a loop condition."),
    choice("exam-first-pass", "Two-pass assembly", "What table does a two-pass assembler build when its first pass assigns an address to the label " + frameA + "?",
      "Symbol table", ["Opcode truth table", "Runtime call stack", "Register file"],
      "The table maps source names to addresses.",
      "The first pass collects label addresses. The second pass consults the symbol table to resolve references."),
    choice("exam-comments", "Comments in assembly", "An LC-3 assembler recognizes semicolon comments. Does replacing the trailing comment shown below change the encoded instruction?",
      "No, the comment is outside the instruction", ["Yes, every character is encoded", "Yes, it changes the immediate", "Yes, it changes the destination register"],
      "Read only the instruction text before the comment delimiter.",
      "The assembler encodes the mnemonic and operands. It ignores the comment after the delimiter.",
      "ADD R" + dst + ", R" + src + ", #" + immediate + " ; " + pick(["record a subtotal", "update count", "prepare a copy", "move the index", "adjust the value"])),
    choice("exam-opcode", "Machine operation versus directive", "The two displayed lines are valid LC-3 source. Which one specifies an executable opcode?",
      "Only the instruction line", ["Only the .FILL line", "Both lines", "Neither line"],
      "A data directive tells the assembler what to store at assembly time.",
      "The instruction line encodes an executable operation. .FILL emits a data word.",
      pick(["ADD R0, R0, #1", "AND R1, R1, #0", "NOT R2, R2", "LD R3, WORD", "JMP R5"]) + "\nWORD .FILL #" + reserve),
    field("exam-operand-count", "Operand count depends on opcode", "How many explicit assembly operands does the shown instruction take?",
      pick([3, 2, 1, 2, 3]), "integer", "Count the operands after the mnemonic, separated by commas.",
      "Different instructions expect different operand counts. This instruction takes " + pick([3, 2, 1, 2, 3]) + ".",
      pick(["ADD R4, R3, #1", "NOT R1, R0", "JMP R5", "LD R1, VALUE", "STR R0, R6, #2"])),
    field("exam-location-counter", "Assembler location counter", "The LC-3 assembler starts at " + hex(startAddress) +
      ". If a .BLKW directive first reserves " + reserve + " words, what hex address does it assign to the next label?",
      hex(startAddress + reserve), "hex", "Advance the assembler’s location counter by one per reserved word.",
      ".BLKW advances the assembly-time location counter by " + reserve + ". The next address is " + hex(startAddress + reserve) + "."),
    field("exam-one-word", "One LC-3 instruction encoding", "How many 16-bit machine instruction words represent the native LC-3 instruction shown below?",
      1, "integer", "There is no macro or pseudo-directive here.",
      "Each native LC-3 instruction is one 16-bit instruction word.",
      pick(["AND R1, R1, #0", "NOT R2, R4", "BRz DONE", "LDR R4, R1, #2", "JSR ROUTINE"])),
    choice("exam-linker", "Unresolved external symbols", "In a toolchain with separately assembled modules, a module declares " + frameA +
      " external. The modules' files assemble, with an unresolved external relocation. No linked module defines that symbol. When is the error detected?",
      "Link time", ["Source editing time", "Assembly time for the referring module", "After the processor runs the failing instruction"],
      "The missing definition can be checked when all modules are joined.",
      "The assembler can emit a reference for the link step. The linker then requires a definition from some linked module."),
    field("exam-lifo", "Stack removal order", "Push " + left + ", then " + right + ", then " + (mathematical + 1) + " onto an empty stack. Which value is returned by the first pop?",
      mathematical + 1, "integer", "Only the newest value is at the top.",
      "A stack is last-in, first-out. The first pop returns the last pushed value, " + (mathematical + 1) + "."),
    choice("exam-sp-top", "What the stack pointer tracks", "In this descending full-stack convention, R6 contains " + hex(stackStart) +
      " and the stack is nonempty. Which meaning does R6 have?",
      "Address of the current top item", ["Value of the current top item", "Address of the oldest item", "Address of the next instruction"],
      "With a full stack pointer, it points at an occupied entry.",
      "R6 is an address pointing to the first item a pop would remove in this convention."),
    choice("exam-stack-protocol", "Stack protocol", "What must the push and pop routines agree on when implementing a " +
      pick(["descending", "full descending", "word-addressed", "register-indexed", "memory-backed"]) + " stack?",
      "The direction of growth and where the pointer sits relative to the top entry",
      ["The exact values that may be pushed", "The physical clock frequency", "The names of the program’s labels"],
      "The rules of access must be consistent for both routines.",
      "The stack protocol specifies pointer movement, item storage and retrieval, and the meaning of the pointer."),
    choice("exam-stack-efficiency", "Pointer-based stack efficiency", "Compare two stacks with " + (reserve + 3) +
      " entries. One shifts existing entries on every push. The other writes the new slot and updates a pointer. Why does the second do less work per push?",
      "It leaves stored entries in place", ["It copies every stored entry twice", "It always runs at a higher clock speed", "It only supports empty stacks"],
      "Count how many old entries must move.",
      "A pointer-based stack can update its top without copying other entries. The advantage here follows from the specified implementations."),
    field("exam-peek", "Read a stack item", "R6 holds the address of the top item, which contains " + (left + reserve) +
      ". What value is copied into R0 by the displayed instruction?",
      left + reserve, "integer", "LDR dereferences R6 + 0.",
      "The instruction reads the word at the top of the stack into R0 without moving R6.", "LDR R0, R6, #0"),
    field("exam-jsr", "PC after a subroutine call", "What hex address is in PC immediately after executing the JSR shown below?",
      hex(startAddress + reserve + 1), "hex", "The first instruction under ROUTINE is the call target. Count each word from .ORIG.",
      "The JSR loads the ROUTINE address into PC and saves the return address " + hex(startAddress + 1) + " in R7.",
      ".ORIG " + hex(startAddress) + "\n        JSR ROUTINE\n        HALT\n" +
      Array.from({length: reserve - 1}, () => "        .FILL #0\n").join("") + "ROUTINE ADD R0, R0, #1\n        RET\n        .END"),
    field("exam-stack-delta", "Trace a descending stack pointer", "The full descending stack has enough entries and starts with R6 = " +
      hex(stackStart) + ". A push decrements R6 before writing. A pop reads, then increments R6. What is R6 afterward?",
      hex(stackStart + stackDelta), "hex", "Track +1 for every pop and −1 for every push.",
      "The net change is " + stackDelta + " word addresses. The final pointer is " + hex(stackStart + stackDelta) + ".", stackTrace.join("\n")),
  ];
}
