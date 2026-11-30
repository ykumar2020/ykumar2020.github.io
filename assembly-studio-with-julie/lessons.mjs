const repeatedAddition = `; 4 x 5 = 20: add 5 four times.
; R1 = value to add, R2 = additions left, R3 = running total.
        .ORIG x3000
        LD   R1, VALUE
        LD   R2, COUNT
        AND  R3, R3, #0
LOOP    ADD  R3, R3, R1
        ADD  R2, R2, #-1
        BRnp LOOP
        HALT
VALUE   .FILL #5
COUNT   .FILL #4
        .END
`;

const arraySum = `; Sum five consecutive words. Zero is valid data.
; R0 = next address, R1 = words left, R2 = running sum.
        .ORIG x3000
        LEA  R0, ARRAY
        LD   R1, LENGTH
        AND  R2, R2, #0
        ADD  R1, R1, #0
        BRnz DONE
LOOP    LDR  R3, R0, #0
        ADD  R2, R2, R3
        ADD  R0, R0, #1
        ADD  R1, R1, #-1
        BRp  LOOP
DONE    ST   R2, RESULT
        HALT
ARRAY   .FILL #4
        .FILL #-2
        .FILL #7
        .FILL #0
        .FILL #5
LENGTH  .FILL #5
RESULT  .BLKW #1
        .END
`;

const procedure = `; Call the same leaf procedure with two sets of arguments.
; ADD_TWO accepts R0 and R1, returns their sum in R2.
        .ORIG x3000
        AND  R0, R0, #0
        ADD  R0, R0, #4
        AND  R1, R1, #0
        ADD  R1, R1, #5
        JSR  ADD_TWO
        ST   R2, FIRST
        ADD  R0, R0, #1
        JSR  ADD_TWO
        ST   R2, SECOND
        HALT

ADD_TWO ST   R7, RETURN_PC ; Capture the return address for inspection.
        ADD  R2, R0, R1
        RET
FIRST   .BLKW #1
SECOND  .BLKW #1
RETURN_PC .BLKW #1
        .END
`;

const indirect = `; PTR contains the address of CELL.
        .ORIG x3000
        LD   R0, PTR
        LDI  R1, PTR
        ADD  R1, R1, #1
        STI  R1, PTR
        LDI  R2, PTR
        HALT
PTR     .FILL CELL
CELL    .FILL #41
        .END
`;

const manualStack = `; R6 points to the top word, or STACK_END when empty.
        .ORIG x3000
        LEA  R6, STACK_END
        LD   R0, ITEM_A
        ADD  R6, R6, #-1
        STR  R0, R6, #0
        LD   R0, ITEM_B
        ADD  R6, R6, #-1
        STR  R0, R6, #0
        LDR  R1, R6, #0
        ADD  R6, R6, #1
        LDR  R2, R6, #0
        ADD  R6, R6, #1
        ST   R1, FIRST
        ST   R2, SECOND
        HALT
ITEM_A  .FILL #7
ITEM_B  .FILL #-2
FIRST   .BLKW #1
SECOND  .BLKW #1
STACK   .BLKW #4
STACK_END .BLKW #1
        .END
`;

const ringQueue = `; A four-word ring queue, starting empty at index 3.
; HEAD = next read, TAIL = next write, COUNT = number of items.
; ENQUEUE takes the value in R0. DEQUEUE returns a value in R0.
; Both procedures report success in R4 (1 = yes, 0 = no).
        .ORIG x3000
        LD   R0, ITEM_A
        JSR  ENQUEUE       ; writes slot 3; tail wraps to 0
        LD   R0, ITEM_B
        JSR  ENQUEUE       ; writes slot 0
        LD   R0, ITEM_C
        JSR  ENQUEUE
        LD   R0, ITEM_D
        JSR  ENQUEUE       ; head and tail are both 3; count is 4
        LD   R0, EXTRA
        JSR  ENQUEUE       ; rejected; the four live values stay intact
        ST   R4, FULL_STATUS
        JSR  DEQUEUE
        ST   R0, FIRST_OUT
        JSR  DEQUEUE
        ST   R0, SECOND_OUT
        LD   R0, ITEM_E
        JSR  ENQUEUE
        LD   R1, HEAD
        LD   R2, TAIL
        LD   R3, COUNT
        HALT

ENQUEUE LD   R5, COUNT
        ADD  R4, R5, #-4
        BRzp ENQ_FULL
        LD   R4, TAIL
        LEA  R1, QUEUE
        ADD  R1, R1, R4
        STR  R0, R1, #0
        ADD  R4, R4, #1
        AND  R4, R4, #3    ; modulo 4 for a nonnegative index
        ST   R4, TAIL
        ADD  R5, R5, #1
        ST   R5, COUNT
        BR   SUCCESS
ENQ_FULL AND R4, R4, #0
        RET

DEQUEUE LD   R5, COUNT
        BRz  DEQ_EMPTY
        LD   R4, HEAD
        LEA  R1, QUEUE
        ADD  R1, R1, R4
        LDR  R0, R1, #0
        ADD  R4, R4, #1
        AND  R4, R4, #3
        ST   R4, HEAD
        ADD  R5, R5, #-1
        ST   R5, COUNT
SUCCESS AND  R4, R4, #0
        ADD  R4, R4, #1
        RET
DEQ_EMPTY AND R4, R4, #0
        RET

HEAD    .FILL #3
TAIL    .FILL #3
COUNT   .FILL #0
QUEUE   .BLKW #4
ITEM_A  .FILL #11
ITEM_B  .FILL #22
ITEM_C  .FILL #33
ITEM_D  .FILL #44
ITEM_E  .FILL #55
EXTRA   .FILL #99
FIRST_OUT .BLKW #1
SECOND_OUT .BLKW #1
FULL_STATUS .BLKW #1
        .END
`;

const readable = `; Source-level teaching extensions in v05.
        .ORIG x3000
        LD   R1, SAMPLE
        MOV  R2, R1
        CLR  R1
        NOP
        ST   R2, COPY
        HALT
SAMPLE  .FILL #-5
COPY    .BLKW #1
        .END
`;

const arithmetic = `; Source-level teaching extensions in v06.
        .ORIG x3000
        LD   R0, INITIAL
        NEG  R1, R0
        INC  R1
        DEC  R0
        SUB  R2, R1, R0
        ST   R2, DELTA
        HALT
INITIAL .FILL #-3
DELTA   .BLKW #1
        .END
`;

const virtualStack = `; Compare these v07 teaching operations with the manual LC-3 stack.
        .ORIG x3000
        LEA  R6, STACK_END
        LD   R0, ITEM_A
        PUSH R0
        LD   R0, ITEM_B
        PUSH R0
        POP  R1
        POP  R2
        ST   R1, FIRST
        ST   R2, SECOND
        HALT
ITEM_A  .FILL #7
ITEM_B  .FILL #-2
FIRST   .BLKW #1
SECOND  .BLKW #1
STACK   .BLKW #4
STACK_END .BLKW #1
        .END
`;

const shifts = `; All three shifts are experimental teaching operations.
        .ORIG x3000
        LD   R0, SAMPLE
        SHR  R1, R0, #1
        SAR  R2, R0, #1
        SHL  R3, R0, #1
        XOR  R4, R1, R2
        ST   R4, DIFF
        HALT
SAMPLE  .FILL #-4
DIFF    .BLKW #1
        .END
`;

const virtualMultiply = `; Use the source-level virtual multiply defined by profile v09.
        .ORIG x3000
        LD   R1, VALUE
        LD   R2, COUNT
        MUL  R3, R1, R2
        HALT
VALUE   .FILL #5
COUNT   .FILL #4
        .END
`;

const guard = `; Change INDEX to #5 to see the guard stop an out-of-range read.
        .ORIG x3000
        LD     R1, INDEX
        BOUNDS R1, #5
        LEA    R0, ARRAY
        ADD    R0, R0, R1
        LDR    R2, R0, #0
        ST     R2, RESULT
        HALT
INDEX   .FILL #2
ARRAY   .FILL #4
        .FILL #-2
        .FILL #7
        .FILL #0
        .FILL #5
RESULT  .BLKW #1
        .END
`;

export const LESSONS = [
  {
    id: 'multiply-4x5', title: 'Multiply by repeated addition', topic: 'Loops', profile: 'v01', source: repeatedAddition,
    description: 'Run the CPS 2390 classroom example. Four additions turn a zero running total into 20.',
    objectives: ['Follow the change to R3 after each addition.', 'Read the condition codes set by decrementing R2.', 'Find the answer in R3. This program has no console output.'],
    watch: [{label: 'Inputs', addressLabel: 'VALUE', words: 2}],
    expected: {registers: {R1: 5, R2: 0, R3: 20}, output: ''},
    checkpoints: [
      {step: 3, title: 'Initialize the loop', explanation: 'R1 holds 5, R2 holds 4, and R3 starts at zero.'},
      {step: 7, title: 'Add again', explanation: 'R3 reaches 10. Three instructions separate the running-total updates.'},
      {step: 15, title: 'Fall through', explanation: 'R2 reached zero on the previous instruction. BRnp falls through to HALT.'},
    ],
    question: {
      prompt: 'What does BRnp test at the end of each pass?',
      choices: ['The result of decrementing R2', 'The running total in R3', 'The value read from COUNT every time'],
      correct: 0, explanation: 'The ADD that decrements R2 is the most recent instruction to update the condition codes.',
    },
  },
  {
    id: 'sum-array', title: 'Walk an array', topic: 'Arrays', profile: 'v02', source: arraySum,
    description: 'Read five consecutive words and sum 4, −2, 7, 0, and 5. The total is 14.',
    objectives: ['Let LEA supply the base address.', 'Move the pointer one word per iteration.', 'Keep zero as part of the data and terminate with the count.'],
    watch: [{label: 'Array words', addressLabel: 'ARRAY', words: 5}, {label: 'Length and result', addressLabel: 'LENGTH', words: 2}],
    expected: {registers: {R1: 0, R2: 14, R3: 5}, data: {RESULT: 14}},
    checkpoints: [
      {step: 6, title: 'Read the first word', explanation: 'LDR reads M[R0 + 0] into R3.'},
      {step: 21, title: 'Read the zero element', explanation: 'Zero changes the loaded value but the loop still has two array positions to process.'},
      {step: 30, title: 'Process the fifth word', explanation: 'R1 is now zero and R2 holds 14. BRp falls through to the store.'},
    ],
    question: {
      prompt: 'What makes this traversal safe to use for an array containing zero?',
      choices: ['The branch tests the decrement of the remaining count', 'LDR ignores zero words', 'ADD always sets P after every iteration'],
      correct: 0, explanation: 'R1 is the loop counter. The branch depends on R1, allowing any 16-bit value as array data.',
    },
  },
  {
    id: 'call-return', title: 'Call a subroutine', topic: 'Subroutines', profile: 'v03', source: procedure,
    description: 'Call the same native LC-3 procedure twice and trace how JSR and RET use R7.',
    objectives: ['Follow execution from JSR to a procedure.', 'Inspect the saved address of the next caller instruction.', 'Compare the two return addresses.'],
    watch: [{label: 'First sum, second sum, and last return address', addressLabel: 'FIRST', words: 3}],
    expected: {registers: {R0: 5, R1: 5, R2: 10}, data: {FIRST: 9, SECOND: 10, RETURN_PC: 0x3008}},
    checkpoints: [
      {step: 5, title: 'Save the return address', explanation: 'The first JSR sets R7 to x3005 and transfers control to ADD_TWO.'},
      {step: 8, title: 'Return to the caller', explanation: 'RET loads the PC from R7, which makes the next instruction the store to FIRST.'},
      {step: 11, title: 'Call from a new location', explanation: 'The second JSR saves x3008 in R7.'},
    ],
    question: {
      prompt: 'Where does the first JSR return after RET?',
      choices: ['To ADD_TWO', 'To x3005, the instruction after JSR', 'To x3000, the beginning of the program'],
      correct: 1, explanation: 'JSR saves the next sequential PC in R7. RET is an alias for JMP R7.',
    },
  },
  {
    id: 'indirect-addressing', title: 'Follow a pointer in memory', topic: 'Memory', profile: 'v04', source: indirect,
    description: 'Read a pointer and follow it to a cell. Use indirect addressing to update the same cell from 41 to 42.',
    objectives: ['Compare the address loaded by LD with the data loaded by LDI.', 'Trace the two memory reads for LDI.', 'Inspect the effect of STI in memory.'],
    watch: [{label: 'Pointer and its target', addressLabel: 'PTR', words: 2}],
    expected: {registers: {R0: 0x3007, R1: 42, R2: 42}, data: {PTR: 0x3007, CELL: 42}},
    checkpoints: [
      {step: 2, title: 'Dereference the pointer', explanation: 'LDI reads the word at PTR and uses that word as the address of CELL.'},
      {step: 4, title: 'Update the target', explanation: 'STI follows PTR and writes 42 into CELL.'},
    ],
    question: {
      prompt: 'Which memory word does STI overwrite in this program?',
      choices: ['The instruction itself', 'PTR', 'CELL'],
      correct: 2, explanation: 'PTR supplies an address. STI stores the value from R1 into the word at that address, leaving PTR unchanged.',
    },
  },
  {
    id: 'manual-stack', title: 'Build a stack with native operations', topic: 'Stacks', profile: 'v02', source: manualStack,
    description: 'Push 7, push −2, then pop both. The last value pushed is the first value read.',
    objectives: ['Use R6 as a pointer to the current top.', 'Push by decrementing then storing.', 'Pop by loading then incrementing.'],
    watch: [{label: 'Stack storage', addressLabel: 'STACK', words: 4}, {label: 'Popped values', addressLabel: 'FIRST', words: 2}],
    expected: {registers: {R1: 0xFFFE, R2: 7}, data: {FIRST: 0xFFFE, SECOND: 7}},
    checkpoints: [
      {step: 7, title: 'Push the second value', explanation: 'R6 points to the second pushed word, xFFFE (−2).'},
      {step: 11, title: 'Empty the stack', explanation: 'R6 is back at STACK_END. Old stored bits can remain in memory.'},
    ],
    question: {
      prompt: 'After both pops, why can the old values still be found in memory?',
      choices: ['The stack is still logically full', 'Pop only reads the top word and moves the pointer', 'HALT copies the popped values back onto the stack'],
      correct: 1, explanation: 'R6 defines which stack entries are live. Loading and moving R6 does not overwrite the old words.',
    },
  },
  {
    id: 'ring-queue', title: 'Wrap around a ring queue', topic: 'Queues', profile: 'v03', source: ringQueue,
    description: 'Track a four-slot queue through enqueue, full rejection, dequeue, and reuse of a slot.',
    objectives: ['Watch the next write and next read positions wrap independently.', 'Use COUNT to tell full from empty.', 'Read the live queue in FIFO order, even when stale values remain in memory.'],
    watch: [
      {label: 'Head, tail, and count', addressLabel: 'HEAD', words: 3},
      {label: 'Four physical slots', addressLabel: 'QUEUE', words: 4},
      {label: 'First out, second out, rejected status', addressLabel: 'FIRST_OUT', words: 3},
    ],
    expected: {registers: {R1: 1, R2: 0, R3: 3}, data: {HEAD: 1, TAIL: 0, COUNT: 3, FIRST_OUT: 11, SECOND_OUT: 22, FULL_STATUS: 0}},
    checkpoints: [
      {step: 12, title: 'Wrap the tail', explanation: 'The first value is in slot 3; advancing the tail wraps to slot 0.'},
      {step: 72, title: 'Fill the last slot', explanation: 'COUNT is 4. HEAD and TAIL are both 3, just as they were when the queue was empty.'},
    ],
    question: {
      prompt: 'At the end, what would the next dequeue return?',
      choices: ['22, the stale value in slot 0', '33, the live value at head index 1', '55, the most recently enqueued value'],
      correct: 1, explanation: 'HEAD points to the oldest live entry at slot 1. The remaining live values in FIFO order are 33, 44, and 55.',
    },
  },
  {
    id: 'copy-clear', title: 'Copy and clear a register', topic: 'Teaching extensions', profile: 'v05', source: readable,
    description: 'Use the v05 teaching operations MOV, CLR, and NOP to distinguish two register values.',
    objectives: ['Follow a value copied out of one register.', 'Observe CLR setting the zero condition code.', 'Compare native listing words with extension entries.'],
    watch: [{label: 'Sample and saved copy', addressLabel: 'SAMPLE', words: 2}],
    expected: {registers: {R1: 0, R2: 0xFFFB}, data: {COPY: 0xFFFB}},
    question: {
      prompt: 'Why does R2 still hold −5 after CLR R1?',
      choices: ['MOV copied the value into independent register storage', 'CLR only affects memory', 'NOP reloads R2 from the sample'],
      correct: 0, explanation: 'MOV gave R2 the same bits as R1 at that step. Clearing R1 later leaves the copied bits in R2.',
    },
  },
  {
    id: 'signed-arithmetic', title: 'Compare signed values', topic: 'Teaching extensions', profile: 'v06', source: arithmetic,
    description: 'Negate −3, bump the two signed values in opposite directions, and subtract to get their difference.',
    objectives: ['Read a 16-bit word as two’s complement.', 'Follow in-place updates with INC and DEC.', 'Check the order of SUB operands.'],
    watch: [{label: 'Initial value and difference', addressLabel: 'INITIAL', words: 2}],
    expected: {registers: {R0: 0xFFFC, R1: 4, R2: 8}, data: {DELTA: 8}},
    question: {
      prompt: 'Which expression is executed by SUB R2, R1, R0?',
      choices: ['−4 − 4', '4 − (−4)', '4 + (−4)'],
      correct: 1, explanation: 'R1 is the first input and R0 is the second. R2 gets the signed result 8.',
    },
  },
  {
    id: 'virtual-stack', title: 'Compare push and pop shortcuts', topic: 'Teaching extensions', profile: 'v07', source: virtualStack,
    description: 'Repeat the native stack exercise with PUSH and POP. Watch the same memory addresses and popped values.',
    objectives: ['Map each shortcut to its manual LC-3 steps.', 'Check the final R6 and the popped values.', 'Compare modeled execution steps in the two programs.'],
    watch: [{label: 'Stack storage', addressLabel: 'STACK', words: 4}, {label: 'Popped values', addressLabel: 'FIRST', words: 2}],
    expected: {registers: {R1: 0xFFFE, R2: 7}, data: {FIRST: 0xFFFE, SECOND: 7}},
    question: {
      prompt: 'What does PUSH R0 do in the teaching VM?',
      choices: ['Stores R0 then increments R6', 'Decrements R6 then stores R0 at M[R6]', 'Adds R0 to the stack pointer'],
      correct: 1, explanation: 'PUSH moves R6 to the next lower address, then writes the source register to that word.',
    },
  },
  {
    id: 'logical-arithmetic-shift', title: 'Shift the sign bit', topic: 'Teaching extensions', profile: 'v08', source: shifts,
    description: 'Start with −4. Compare zero-fill and sign-preserving right shifts of the same 16-bit word.',
    objectives: ['Read xFFFC as −4 in two’s complement.', 'Explain why SHR and SAR give different results.', 'Use XOR to identify which bit differs.'],
    watch: [{label: 'Input and XOR result', addressLabel: 'SAMPLE', words: 2}],
    expected: {registers: {R0: 0xFFFC, R1: 0x7FFE, R2: 0xFFFE, R3: 0xFFF8, R4: 0x8000}, data: {DIFF: 0x8000}},
    question: {
      prompt: 'Which result preserves the sign of −4?',
      choices: ['SHR gives x7FFE', 'SAR gives xFFFE', 'They both give xFFFF'],
      correct: 1, explanation: 'SAR copies the starting sign bit into the high bit when shifting right. The resulting word represents −2.',
    },
  },
  {
    id: 'virtual-multiply', title: 'Compare a virtual multiply', topic: 'Teaching extensions', profile: 'v09', source: virtualMultiply,
    description: 'Compute the same 4 × 5 as the classroom loop using the experimental v09 MUL operation.',
    objectives: ['Compare the resulting R3 values across the two programs.', 'Inspect the virtual instruction’s listing entry.', 'Compare executed model steps independently of hardware timing.'],
    watch: [{label: 'Inputs', addressLabel: 'VALUE', words: 2}],
    expected: {registers: {R1: 5, R2: 4, R3: 20}, output: ''},
    question: {
      prompt: 'What can you conclude from four modeled steps here versus sixteen in the loop?',
      choices: ['The v09 program uses fewer modeled steps for these inputs', 'Real LC-3 hardware runs MUL four times faster', 'MUL has a standard LC-3 instruction word'],
      correct: 0, explanation: 'The step counts describe this simulator and these inputs. MUL is an experimental source-level operation.',
    },
  },
  {
    id: 'guarded-array', title: 'Reject an invalid array index', topic: 'Teaching extensions', profile: 'v10', source: guard,
    description: 'Read index 2 from the five-word array, then edit INDEX to 5 and rerun to see the guard fail.',
    objectives: ['Use zero-based indexing to identify the valid range 0 through 4.', 'Compare a normal load with an execution fault.', 'Use the trace to show where the fault occurred.'],
    watch: [{label: 'Index', addressLabel: 'INDEX', words: 1}, {label: 'Data', addressLabel: 'ARRAY', words: 5}, {label: 'Readback', addressLabel: 'RESULT', words: 1}],
    expected: {registers: {R1: 2, R2: 7}, data: {RESULT: 7}},
    question: {
      prompt: 'What happens if INDEX is changed from 2 to 5?',
      choices: ['The index wraps to 0', 'The program reads a sixth word successfully', 'BOUNDS stops before LDR can read'],
      correct: 2, explanation: 'BOUNDS requires a signed index from 0 up to, but excluding, the specified limit. For length five, index 5 is invalid.',
    },
  },
];
