import { assemble } from "./engine.mjs";

const profile = "v04";
const address = value => "x" + value.toString(16).toUpperCase().padStart(4, "0");
const fields = word => word.toString(2).padStart(16, "0").match(/.{4}/g).join(" ");

function binaryListing(program, start = program.origin, end = 0x10000) {
  return program.listing
    .filter(row => row.address >= start && row.address < end && row.word !== null)
    .map(row => address(row.address) + "  " + fields(row.word))
    .join("\n");
}

function words(label, values) {
  return values.map((value, index) => (index === 0 ? label : "  ") + " .FILL #" + value).join("\n");
}

const arrayFixtures = [
  { origin: 0x3001, left: [3, 8, 2, 6, 4], right: [2, 3, 7, 1, 8] },
  { origin: 0x3121, left: [8, 3, -2, 5], right: [-1, 7, 6, 2] },
  { origin: 0x3221, left: [-5, 4, 7, 2, 1, 3], right: [2, -3, 5, 6, 1, -1] },
  { origin: 0x3331, left: [4, 1, 6], right: [7, 2, -3] },
  { origin: 0x3401, left: [7, 4, 2, -5, 3, 2, 1], right: [2, 6, 1, 3, -4, 3, 5] },
];

export function binaryQuestions(version) {
  const { origin, left, right } = arrayFixtures[version - 1];
  const source = `.ORIG ${address(origin)}
        LEA R0, LEFT
        LEA R1, RIGHT
        AND R2, R2, #0
        LD R2, COUNT
LOOP    LDR R3, R0, #0
        LDR R4, R1, #0
        ADD R3, R3, R4
        STR R3, R0, #0
        ADD R0, R0, #1
        ADD R1, R1, #1
        ADD R2, R2, #-1
AGAIN   BRp LOOP
        HALT
${words("LEFT", left)}
${words("RIGHT", right)}
COUNT   .FILL #${left.length}
        .END`;
  const program = assemble(source, profile);
  const code = binaryListing(program);
  const leftAddress = program.labels.get("LEFT");
  const rightAddress = program.labels.get("RIGHT");
  const loopAddress = program.labels.get("LOOP");
  const branchAddress = program.labels.get("AGAIN");
  const sums = left.map((value, i) => value + right[i]);
  const memory = Object.fromEntries([
    ...sums.map((value, i) => [leftAddress + i, value & 0xffff]),
    ...right.map((value, i) => [rightAddress + i, value & 0xffff]),
  ]);
  const lab = { source, profile, checks: { registers: { 2: 0 }, memory } };
  const dataContext = `The first array starts at ${address(leftAddress)} and the second at ${address(rightAddress)}. The final data word is the element count.`;
  const asList = values => values.join(", ");
  const result = asList(sums);
  return [
    {
      id: "binary-first-write", title: "Trace the first store", code, lab, type: "text", format: "integer",
      prompt: `${dataContext} Find the first STR and enter the signed decimal word it stores.`,
      answer: String(sums[0]),
      hint: "Decode the destination of each LDR and follow those registers to the ADD.",
      explanation: `The first loads read ${left[0]} and ${right[0]}. ADD places their sum ${sums[0]} in R3, and STR writes R3 to ${address(leftAddress)}.`,
    },
    {
      id: "binary-branch-target", title: "Follow the backward branch", code, lab, type: "text", format: "hex",
      prompt: `When the branch word at ${address(branchAddress)} is taken, what is its destination? Enter a hexadecimal address.`,
      answer: address(loopAddress),
      hint: "Sign-extend the low nine bits. Add the resulting offset to the incremented PC.",
      explanation: `The PC after fetching the branch is ${address(branchAddress + 1)}. Adding the offset −8 sends execution to ${address(loopAddress)}.`,
    },
    {
      id: "binary-loop-count", title: "Track the counter", code, lab, type: "text", format: "integer",
      prompt: `${dataContext} What is R2 immediately after the second execution of the counter decrement?`,
      answer: String(left.length - 2),
      hint: "The setup LD sets the iteration count. The instruction immediately before BRp changes that count once per loop.",
      explanation: `R2 starts at ${left.length}. The loop subtracts one on each iteration, so the second decrement leaves ${left.length - 2}.`,
    },
    {
      id: "binary-final-array", title: "Explain the program's effect", code, lab, type: "choice",
      prompt: `${dataContext} Starting at ${address(leftAddress)}, which signed decimal values remain in the first array when the program halts?`,
      answer: result,
      options: [result, asList(left), asList(right), asList(left.map((value, i) => value - right[i]))],
      hint: "Both pointers advance by one word. Track the array whose pointer supplies the base register for STR.",
      explanation: `Each iteration stores LEFT[i] + RIGHT[i] back in LEFT[i]. The first array ends as [${result}] and the second array is unchanged.`,
    },
  ];
}

const divisionSource = `.ORIG x3000
        LD R5, BASE
        LDR R0, R5, #0     ; remainder candidate starts at the dividend
        LDR R1, R5, #1
        AND R2, R2, #0     ; quotient
        NOT R1, R1
        ADD R1, R1, #1     ; negative divisor
LOOP    ADD R3, R0, R1     ; tentative remainder
        BRn DONE
        ADD R0, R3, #0     ; commit the subtraction
        ADD R2, R2, #1
        BRnzp LOOP
DONE    STR R2, R5, #2
        STR R0, R5, #3
        HALT
BASE    .FILL x3100
        .END`;

const divisionFixtures = [
  [[19, 4], [24, 6], [3, 7], [9, 1]],
  [[29, 6], [21, 7], [4, 9], [12, 1]],
  [[34, 8], [36, 9], [5, 11], [15, 1]],
  [[41, 9], [28, 4], [6, 13], [18, 1]],
  [[53, 7], [32, 8], [7, 15], [21, 1]],
];

export function divisionQuestions(version) {
  const inputs = divisionFixtures[version - 1];
  const [[dividend, divisor], [exactDividend, exactDivisor]] = inputs;
  const quotient = Math.floor(dividend / divisor);
  const remainder = dividend % divisor;
  const label = (a,b) => `${a} ÷ ${b}`;
  const cases = inputs.map(([a, b]) => ({
    label: label(a,b),
    initialize: { [0x3100]: a, [0x3101]: b, [0x3102]: 0xffff, [0x3103]: 0xffff },
    checks: { memory: { [0x3102]: Math.floor(a / b), [0x3103]: a % b } },
  }));
  const lab = {
    source: divisionSource, profile, origin: 0x3000, cases,
    starter: divisionSource.replace("BRn DONE", "BRnz DONE"),
    instructions: "Run the example, or choose Load coding challenge to edit a starter with a boundary bug. Pass all four cases using the required memory addresses.",
  };
  const objective = "The machine-language lab starts at x3000. Read the positive dividend and divisor from x3100 and x3101. Store the quotient and remainder at x3102 and x3103.";
  return [
    {
      id: "division-quotient", title: "Compute the quotient", lab, type: "text", format: "integer",
      prompt: `${objective} For ${label(dividend,divisor)}, what decimal word should the program store at x3102?`,
      answer: String(quotient),
      hint: "How many times can you subtract the divisor and still keep a nonnegative remainder?",
      explanation: `${quotient} successful subtractions give ${dividend} = ${divisor} × ${quotient} + ${remainder}. The quotient is ${quotient}.`,
    },
    {
      id: "division-remainder", title: "Keep the last nonnegative remainder", lab, type: "text", format: "integer",
      prompt: `For ${label(dividend,divisor)}, what decimal word should the program store at x3103?`,
      answer: String(remainder),
      hint: "The first negative trial is useful for detecting when to stop. Which value was saved before that trial?",
      explanation: `The last nonnegative remainder is ${remainder}. Another subtraction would give ${remainder - divisor}. The program stores ${remainder}.`,
    },
    {
      id: "division-exact", title: "Handle an exact division", lab, type: "choice",
      prompt: `Trace ${label(exactDividend,exactDivisor)}. The current remainder is ${exactDivisor}, so the next trial subtraction gives zero. What should the routine do?`,
      answer: "Count the subtraction, save zero, and test again.",
      options: [
        "Count the subtraction, save zero, and test again.",
        "Finish immediately and store the previous remainder.",
        "Count the subtraction and store the divisor as the remainder.",
        "Discard the subtraction and decrement the quotient.",
      ],
      hint: "Zero is a valid final remainder when the dividend is a multiple of the divisor.",
      explanation: `A zero trial is successful. The quotient becomes ${exactDividend / exactDivisor}. The next trial is negative, so the program stores zero at x3103.`,
    },
    {
      id: "division-small-dividend", title: "Test a smaller dividend", lab, type: "choice",
      prompt: `For the test ${label(...inputs[2])}, predict the outputs. Then use the simulator to run this version's four cases, including an exact division and a divisor of 1.`,
      answer: `x3102 = 0, x3103 = ${inputs[2][0]}`,
      options: [
        `x3102 = 0, x3103 = ${inputs[2][0]}`,
        `x3102 = ${inputs[2][0]}, x3103 = 0`,
        `x3102 = 1, x3103 = ${inputs[2][0]}`,
        `x3102 = 0, x3103 = ${inputs[2][1]}`,
      ],
      hint: "The quotient counts only nonnegative trial results.",
      explanation: "The first trial is already negative. The quotient remains zero and the original dividend becomes the remainder.",
    },
  ];
}

const compareFixtures = [
  { origin: 0x4400, left: 12, right: 6, flag: "p", answer: "R1 > R2" },
  { origin: 0x4500, left: -7, right: 3, flag: "n", answer: "R1 < R2" },
  { origin: 0x4600, left: -8, right: -8, flag: "z", answer: "R1 = R2" },
  { origin: 0x4700, left: -4, right: -11, flag: "p", answer: "R1 > R2" },
  { origin: 0x4800, left: 4, right: 7, flag: "n", answer: "R1 < R2" },
];

function compareQuestion(version) {
  const { origin, left, right, flag, answer } = compareFixtures[version - 1];
  const source = `.ORIG ${address(origin)}
        LD R1, LHS
        LD R2, RHS
CHECK   NOT R4, R2
        ADD R4, R4, #1
        ADD R4, R1, R4
        BR${flag} TAKEN
        AND R0, R0, #0
        HALT
TAKEN   AND R0, R0, #0
        ADD R0, R0, #1
        HALT
LHS     .FILL #${left}
RHS     .FILL #${right}
        .END`;
  const program = assemble(source, profile);
  const start = program.labels.get("CHECK");
  const code = binaryListing(program, start, start + 4);
  const destination = address(program.labels.get("TAKEN"));
  const word = { n: "negative", z: "zero", p: "positive" }[flag];
  return {
    id: "extra-branch-compare", title: "Infer a register comparison", code, type: "choice",
    lab: { source, profile, checks: { registers: { 0: 1 } } },
    prompt: `This fragment branches to ${destination}. Assume R1 and R2 initially hold signed values between −100 and 100. What relation must have held before the fragment?`,
    answer, options: ["R1 > R2", "R1 < R2", "R1 = R2", "Any comparison would produce that branch."],
    hint: "NOT followed by ADD #1 forms a two's-complement negation. Decode the branch's N/Z/P mask.",
    explanation: `The third instruction computes R1 − R2 without signed overflow and sets the flags. A ${word} difference takes this branch, so ${answer}.`,
  };
}

const maskFixtures = [
  { word: 0x6bb6, width: 8 },
  { word: 0xa755, width: 6 },
  { word: 0x4ddf, width: 7 },
  { word: 0x288b, width: 4 },
  { word: 0x22f6, width: 5 },
];

function populationQuestion(version) {
  const { word, width } = maskFixtures[version - 1];
  const source = `.ORIG x3000
        LD R5, VALUE
START   AND R0, R0, #0
        AND R6, R6, #0
        ADD R6, R6, #1
        AND R2, R2, #0
        ADD R2, R2, #${width}
SCAN    AND R4, R5, R6
        BRz ADVANCE
        ADD R0, R0, #1
ADVANCE ADD R6, R6, R6
        ADD R2, R2, #-1
        BRp SCAN
        HALT
VALUE   .FILL ${address(word)}
        .END`;
  const program = assemble(source, profile);
  const code = binaryListing(program, program.labels.get("START"), program.labels.get("VALUE"));
  const low = (word & ((1 << width) - 1)).toString(2).padStart(width, "0");
  const count = [...low].filter(bit => bit === "1").length;
  const answer = `The lowest ${width} bits contain ${count} set bits.`;
  return {
    id: "extra-mask-count", title: "Explain what a bit mask counts", code, type: "choice",
    lab: { source, profile, checks: { registers: { 0: count } } },
    prompt: `This fragment finishes with R0 = ${count}. Which statement about the original bit pattern in R5 is guaranteed by that result?`,
    answer, options: [
      answer,
      `The highest ${width} bits contain ${count} set bits.`,
      `The entire 16-bit word contains exactly ${count} set bits.`,
      `R5 equals ${count} as an unsigned integer.`,
    ],
    hint: "R6 starts at 1 and doubles each time. Ask which bit positions the resulting masks visit.",
    explanation: `Each mask selects one of the lowest ${width} bit positions. R0 increments only if AND finds a 1. Higher bits are never inspected.`,
  };
}

const parityFixtures = [
  { word: 0x345b, markOdd: true },
  { word: 0x6038, markOdd: false },
  { word: 0x34b1, markOdd: false },
  { word: 0x3354, markOdd: true },
  { word: 0x7fa3, markOdd: true },
];

function parityQuestion(version) {
  const { word, markOdd } = parityFixtures[version - 1];
  const odd = Boolean(word & 1);
  const result = odd === markOdd ? version : 0;
  const skip = markOdd ? "BRz" : "BRp";
  const source = `.ORIG x3000
        LD R5, VALUE
CHECK   AND R0, R0, #0
        AND R4, R5, #1
        ${skip} DONE
        ADD R0, R0, #${version}
DONE    HALT
VALUE   .FILL ${address(word)}
        .END`;
  const program = assemble(source, profile);
  const code = binaryListing(program, program.labels.get("CHECK"), program.labels.get("VALUE"));
  return {
    id: "extra-parity", title: "Infer odd or even from one bit", code, type: "choice",
    lab: { source, profile, checks: { registers: { 0: result } } },
    prompt: `The routine finishes with R0 = ${result}. What must be true of the original value in R5?`,
    answer: odd ? "R5 is odd." : "R5 is even.",
    options: ["R5 is odd.", "R5 is even.", "R5 must be exactly zero.", "R5 must be exactly one."],
    hint: `AND with an immediate 1 preserves only bit zero. Think about which inputs take ${skip}.`,
    explanation: `R0 = ${result} means the branch ${result ? "fell through" : "was taken"}, so bit zero of R5 was ${Number(odd)}. This establishes ${odd ? "odd" : "even"} parity without fixing any other bit.`,
  };
}

export function extraCreditQuestions(version) {
  return [compareQuestion(version), populationQuestion(version), parityQuestion(version)];
}
