// The assembly source, inputs and expected output are transcribed from the
// ten Wave 1 notebooks. Questions and objectives are browser teaching material.
export const CPS32_PROVENANCE = {
  "archive": "Wave 1 - Verified CPS32 prototypes-20261124T201411Z-1-001.zip",
  "archiveSha256": "93457cfc8541d6a76813b88e2f469a69b0f7f6c3ee29814488eef7e4d9a8225f",
  "encoding": "classroom-32-v1",
  "moduleHashes": {
    "cps32_v2.py": "505b8221121e05a4889b53751b4a96665e74f29aafd3ba1dffaa261bbbce8c27",
    "cps32_tools.py": "7199e951f8f15fa1c9b846e4bb8d473a8ed863b0c819b787ab76c44f812b47bf",
    "cps32_profiles.py": "6f20b88f7b9bd82649f456597b7358388c00f7ae07d4b6653a583e681bb7950f",
    "cps32_view.py": "233745eb212fbbdbba07f0e0fa4e8fb142a13c22ff0512fe0e3e066a37136a91"
  },
  "archivedVerification": "Ten notebooks report successful local IPython execution. Google-hosted Colab was not independently run.",
  "browserScope": "32-bit assembler, binary decoder, VM, trace, and ten assembly demos. The notebook compiler and controlled-English front end are separate."
};

export const LESSONS = [
  {
    "profile": "V01",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #4\nMOVI R2, #5\nADD R0, R1, R2\nOUT R0\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "9\n"
    },
    "watch": [],
    "id": "cps32-add-and-print",
    "title": "Add and print",
    "description": "Load 4 and 5 into separate registers, add them into R0, and print the signed integer.",
    "objectives": [
      "Track source and destination fields in a 32-bit word.",
      "Follow N/Z/P after a write to a register.",
      "Distinguish CPS32 integer output from LC-3 character output."
    ],
    "question": {
      "prompt": "Which register holds the sum when OUT executes?",
      "choices": [
        "R0",
        "R1",
        "R2"
      ],
      "correct": 0,
      "explanation": "ADD writes its result to the first operand, R0. OUT reads R0 and prints 9."
    }
  },
  {
    "profile": "V02",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #4\nMOVI R2, #5\nMOV R3, R1\nSUB R0, R3, R2\nOUT R0\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "-1\n"
    },
    "watch": [],
    "id": "cps32-copy-and-subtract",
    "title": "Copy and subtract",
    "description": "Copy 4 into R3, subtract 5, and inspect the representation of ?1 in the result register.",
    "objectives": [
      "Distinguish MOV from arithmetic.",
      "Read a negative two?s-complement word.",
      "Explain why the final flag is N."
    ],
    "question": {
      "prompt": "What 32-bit word represents the result ?1?",
      "choices": [
        "x80000001",
        "xFFFFFFFF",
        "x0000FFFF"
      ],
      "correct": 1,
      "explanation": "All bits are set in the 32-bit two?s-complement encoding of ?1."
    }
  },
  {
    "profile": "V03",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #6\nMOVI R2, #3\nAND R0, R1, R2\nOUT R0\nNOT R0, R0\nOUT R0\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "2\n-3\n"
    },
    "watch": [],
    "id": "cps32-and-not",
    "title": "Mask and invert bits",
    "description": "Compute 6 AND 3, then invert all 32 bits of the result and compare the two signed outputs.",
    "objectives": [
      "Use AND as a bit mask.",
      "Predict the effect of NOT on all 32 bits."
    ],
    "question": {
      "prompt": "What two values does the program send to OUT?",
      "choices": [
        "2 and ?2",
        "2 and 3",
        "2 and ?3"
      ],
      "correct": 2,
      "explanation": "6 AND 3 is 2. Complementing x00000002 gives xFFFFFFFD, which represents ?3."
    }
  },
  {
    "profile": "V04",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #6\nMOVI R2, #3\nOR R0, R1, R2\nOUT R0\nXOR R0, R1, R2\nOUT R0\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "7\n5\n"
    },
    "watch": [],
    "id": "cps32-or-xor",
    "title": "Compare OR and XOR",
    "description": "Compare which bits are retained by inclusive OR and exclusive OR.",
    "objectives": [
      "Identify which bits differ between operands.",
      "Explain why OR and XOR give different results for overlapping bits."
    ],
    "question": {
      "prompt": "Which operation clears the bit that is set in both 6 and 3?",
      "choices": [
        "OR",
        "XOR",
        "Both operations"
      ],
      "correct": 1,
      "explanation": "XOR sets a bit when exactly one input bit is set. The common bit stays set under OR."
    }
  },
  {
    "profile": "V05",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #-7\nMOVI R2, #3\nCMP R1, R2\nBRn LESS\nMOVI R0, #0\nJMP DONE\nLESS MOVI R0, #1\nDONE OUT R0\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "1\n"
    },
    "watch": [],
    "id": "cps32-compare-and-branch",
    "title": "Compare and branch",
    "description": "Compare ?7 with 3 and follow the conditional branch to a result of 1.",
    "objectives": [
      "Read N/Z/P as the result of a signed comparison.",
      "Distinguish a PC-relative branch from an absolute jump."
    ],
    "question": {
      "prompt": "What makes BRn take the branch?",
      "choices": [
        "CMP sets N because ?7 is less than 3.",
        "CMP writes the number ?10 into R0.",
        "JMP always writes N into the flags."
      ],
      "correct": 0,
      "explanation": "CMP sets N/Z/P directly from signed ordering, without overwriting a general register."
    }
  },
  {
    "profile": "V06",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #5\nCALL DOUBLE\nOUT R0\nHALT\nDOUBLE ADD R0, R1, R1\nRET\n.END\n",
    "input": "",
    "expected": {
      "output": "10\n"
    },
    "watch": [],
    "id": "cps32-call-return",
    "title": "Call and return",
    "description": "Call a routine that doubles 5, then return to the caller and print 10.",
    "objectives": [
      "Find the return word address stored in R15.",
      "Distinguish saved link from the called address.",
      "Follow execution back to OUT."
    ],
    "question": {
      "prompt": "Which register supplies the destination for RET in CPS32?",
      "choices": [
        "R0",
        "R7",
        "R15"
      ],
      "correct": 2,
      "explanation": "CALL writes the address of the following instruction to R15. RET reads R15 to resume the caller."
    }
  },
  {
    "profile": "V07",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R14, xF000\nMOVI R1, #42\nPUSH R1\nMOVI R1, #0\nPOP R2\nOUT R2\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "42\n"
    },
    "watch": [
      {
        "label": "Stack storage",
        "address": 61438,
        "words": 4
      }
    ],
    "id": "cps32-stack",
    "title": "Push and pop",
    "description": "Save 42 on a descending stack, overwrite the original register, then recover 42 into R2.",
    "objectives": [
      "Track the stack pointer in R14.",
      "Inspect the specific memory word written by PUSH.",
      "Explain what the saved word contains after POP."
    ],
    "question": {
      "prompt": "Where does PUSH store the first word when R14 starts at xF000?",
      "choices": [
        "xEFFF",
        "xF000",
        "xF001"
      ],
      "correct": 0,
      "explanation": "PUSH decrements the stack pointer first, then stores at xEFFF. POP increments it back after reading."
    }
  },
  {
    "profile": "V08",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #-8\nMOVI R2, #1\nSHL R3, R1, R2\nSHR R4, R1, R2\nSAR R5, R1, R2\nOUT R3\nOUT R4\nOUT R5\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "-16\n2147483644\n-4\n"
    },
    "watch": [],
    "id": "cps32-shift-differences",
    "title": "Three kinds of shift",
    "description": "Shift ?8 left once, shift right with a zero-fill, and shift right with sign extension.",
    "objectives": [
      "Compare logical and arithmetic right shifts.",
      "Read each result as both a 32-bit word and a signed number."
    ],
    "question": {
      "prompt": "Which right shift preserves the sign of ?8?",
      "choices": [
        "SHR",
        "SAR",
        "Both operations"
      ],
      "correct": 1,
      "explanation": "SAR replicates the sign bit and returns ?4. SHR inserts a zero at the top and returns 2,147,483,644."
    }
  },
  {
    "profile": "V09",
    "topic": "CPS32",
    "source": ".ORIG x3000\nMOVI R1, #-7\nMOVI R2, #3\nMUL R3, R1, R2\nDIV R4, R1, R2\nMOD R5, R1, R2\nOUT R3\nOUT R4\nOUT R5\nHALT\n.END\n",
    "input": "",
    "expected": {
      "output": "-21\n-2\n-1\n"
    },
    "watch": [],
    "id": "cps32-native-arithmetic",
    "title": "Multiply, divide, and find a remainder",
    "description": "Compute a product, quotient, and remainder from ?7 and 3.",
    "objectives": [
      "Predict the signed quotient rounded toward zero.",
      "Check that dividend equals divisor times quotient plus remainder.",
      "Read the separate native arithmetic opcode fields."
    ],
    "question": {
      "prompt": "What are the quotient and remainder for ?7 divided by 3?",
      "choices": [
        "?3 and 2",
        "?2 and +1",
        "?2 and ?1"
      ],
      "correct": 2,
      "explanation": "Truncating toward zero gives ?2. The remainder is ?7 ? (?2 ? 3) = ?1."
    }
  },
  {
    "profile": "V10",
    "topic": "CPS32",
    "source": ".ORIG x3000\nIN R0\nNEG R0, R0\nINC R0\nDEC R0\nNOP\nOUT R0\nHALT\n.END\n",
    "input": "7",
    "expected": {
      "output": "-7\n"
    },
    "watch": [],
    "id": "cps32-integer-input",
    "title": "Read and transform input",
    "description": "Read one supplied integer, negate it, and use INC and DEC before printing it.",
    "objectives": [
      "Supply a signed decimal value before execution.",
      "Distinguish IN?s input queue from source constants.",
      "Identify an instruction that preserves the condition code."
    ],
    "question": {
      "prompt": "What happens if IN executes with an empty input queue?",
      "choices": [
        "The program reports an input error.",
        "It loads 0 and continues.",
        "It pauses for terminal typing."
      ],
      "correct": 0,
      "explanation": "The teaching machine has a preset input queue. An empty queue produces an error at IN."
    }
  }
];
