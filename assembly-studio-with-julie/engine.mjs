// Source-level simulator. The native encoding table follows LC-3 Appendix A.
// The optional VM operations have no LC-3 machine word.
const MEMORY_SIZE = 0x10000;
const TRACE_LIMIT = 200;
const READ_LIMIT = 256;
const OUTPUT_LIMIT = 1_000_000;

const stages = [
  ['First steps', 'Use registers, direct memory, condition codes, and host services.', ['ADD', 'AND', 'NOT', 'LD', 'ST', 'BR', 'LEA', 'TRAP']],
  ['Arrays', 'Walk adjacent words using a base register and an offset.', ['LDR', 'STR']],
  ['Procedures', 'Save a return address and jump between routines.', ['JSR', 'JMP']],
  ['LC-3 user core', 'Add indirect memory access to the source-level LC-3 baseline.', ['LDI', 'STI']],
  ['Readable code', 'Express common register operations directly.', ['MOV', 'CLR', 'NOP']],
  ['Arithmetic', 'Use explicit subtraction, negation, increments, and decrements.', ['SUB', 'NEG', 'INC', 'DEC']],
  ['Stack', 'Use R6 as a downward-growing stack pointer.', ['PUSH', 'POP']],
  ['Bits and shifts', 'Compare logical and arithmetic shifts of 16-bit words.', ['OR', 'XOR', 'SHL', 'SHR', 'SAR']],
  ['Multiply and divide', 'Work with signed multiplication, division, and remainder.', ['MUL', 'DIV', 'MOD']],
  ['Guarded programs', 'Stop with a diagnostic when a data invariant fails.', ['ASSERTZ', 'BOUNDS']],
];

export const PROFILES = Object.freeze(stages.map(([name, focus, added], index) => {
  return Object.freeze({
    id: 'v' + String(index + 1).padStart(2, '0'),
    name,
    description: focus,
    focus,
    added: Object.freeze([...added]),
    operations: Object.freeze(stages.slice(0, index + 1).flatMap(stage => stage[2])),
  });
}));

const native = new Set(PROFILES[3].operations);
const possible = new Set(PROFILES.at(-1).operations);
const directives = new Set(['.ORIG', '.END', '.FILL', '.BLKW', '.STRINGZ']);
const aliases = new Map([['GETC', 0x20], ['OUT', 0x21], ['PUTS', 0x22], ['IN', 0x23], ['PUTSP', 0x24], ['HALT', 0x25]]);
const condition = {N: 4, Z: 2, P: 1};
const word = value => value & 0xffff;

export function hex(value) {
  return 'x' + word(value).toString(16).toUpperCase().padStart(4, '0');
}

export function signed(value) {
  const bits = word(value);
  return bits >= 0x8000 ? bits - MEMORY_SIZE : bits;
}

function family(op) {
  if (aliases.has(op)) return 'TRAP';
  if (op === 'JSRR') return 'JSR';
  if (op === 'RET') return 'JMP';
  if (/^BR(?:[NZP]*)$/.test(op)) return 'BR';
  return op;
}

function known(op) {
  return possible.has(family(op)) || directives.has(op);
}

function fail(line, message) {
  throw new Error('Line ' + line + ': ' + message);
}

function tokensOf(source, line) {
  let inside = false;
  let escaped = false;
  let end = source.length;
  for (let index = 0; index < source.length; index++) {
    const ch = source[index];
    if (inside) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inside = false;
    } else if (ch === '"') {
      inside = true;
    } else if (ch === ';') {
      end = index;
      break;
    }
  }
  if (inside) fail(line, 'unterminated string literal');
  const code = source.slice(0, end).trim();
  const named = code.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*/);
  const tail = named ? code.slice(named[0].length) : code;
  if (/(?:^|,)\s*,|,\s*$/.test(tail.replace(/"(?:\\.|[^"\\])*"/g, '""'))) {
    fail(line, 'empty operand');
  }
  const tokens = tail.match(/"(?:\\.|[^"\\])*"|[^\s,]+/g) ?? [];
  if (!named && tokens.length && !known(tokens[0].toUpperCase())) {
    // LC-3 permits a label before an instruction or directive without a colon.
    // A solo label uses a colon so a bare misspelled mnemonic can be diagnosed.
    if (tokens.length > 1 && known(tokens[1].toUpperCase()) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(tokens[0])) {
      return {label: tokens.shift().toUpperCase(), tokens};
    }
  }
  return {label: named ? named[1].toUpperCase() : null, tokens};
}

function numeric(token) {
  if (typeof token !== 'string') return null;
  const dec = token.match(/^#?([+-]?\d+)$/);
  const hexadecimal = token.match(/^(?:X|0X)([0-9A-F]+)$/i);
  if (dec) return Number(dec[1]);
  if (hexadecimal) return Number.parseInt(hexadecimal[1], 16);
  return null;
}

function range(number, min, max, line, kind) {
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    fail(line, kind + ' must be in [' + min + ', ' + max + ']');
  }
  return number;
}

function count(args, expected, line, op) {
  if (args.length !== expected) {
    fail(line, op + ' expects ' + expected + (expected === 1 ? ' operand' : ' operands') + ', got ' + args.length);
  }
}

function register(token, line) {
  if (typeof token !== 'string' || !/^R[0-7]$/i.test(token)) fail(line, 'invalid register ' + token + '; use R0 through R7');
  return Number(token[1]);
}

function symbol(token, labels, line) {
  const key = token.toUpperCase();
  if (!labels.has(key)) fail(line, 'undefined symbol ' + token);
  return labels.get(key);
}

function immediate(token, low, high, line, kind) {
  return range(numeric(token), low, high, line, kind);
}

function relative(token, bits, address, labels, line) {
  const supplied = numeric(token);
  const delta = supplied === null ? signed(symbol(token, labels, line) - word(address + 1)) : supplied;
  const bound = 2 ** (bits - 1);
  return range(delta, -bound, bound - 1, line, 'PCoffset' + bits + ' for ' + token);
}

function parseInstruction(record, labels) {
  const {args, line, address, source, op, canonical} = record;
  const reg = index => register(args[index], line);
  const imm = (index, min, max, kind) => immediate(args[index], min, max, line, kind);
  const offset = (index, bits) => relative(args[index], bits, address, labels, line);
  const instruction = {op, family: canonical, args: [...args], line, source, address, native: native.has(canonical)};
  let encoding = null;

  if (aliases.has(op)) {
    count(args, 0, line, op);
    instruction.vector = aliases.get(op);
    encoding = 0xf000 | instruction.vector;
  } else if (canonical === 'BR') {
    count(args, 1, line, op);
    const letters = [...op.slice(2)];
    if (new Set(letters).size !== letters.length) fail(line, 'branch condition suffix repeats a letter');
    instruction.mask = letters.length ? letters.reduce((mask, letter) => mask | condition[letter], 0) : 7;
    instruction.offset = offset(0, 9);
    encoding = (instruction.mask << 9) | (instruction.offset & 0x1ff);
  } else {
    switch (op) {
      case 'ADD': case 'AND': {
        count(args, 3, line, op);
        const usesRegister = /^R[0-7]$/i.test(args[2]);
        if (!usesRegister && /^R[0-9]+$/i.test(args[2])) register(args[2], line);
        const third = usesRegister ? reg(2) : imm(2, -16, 15, 'imm5');
        instruction.registers = [reg(0), reg(1)];
        instruction.third = third;
        instruction.thirdIsRegister = usesRegister;
        encoding = (op === 'ADD' ? 0x1000 : 0x5000) | (reg(0) << 9) | (reg(1) << 6) |
          (usesRegister ? third : 0x20 | (third & 0x1f));
        break;
      }
      case 'NOT':
        count(args, 2, line, op);
        instruction.registers = [reg(0), reg(1)];
        encoding = 0x903f | (reg(0) << 9) | (reg(1) << 6);
        break;
      case 'LD': case 'ST': case 'LEA': case 'LDI': case 'STI': {
        count(args, 2, line, op);
        const opcode = {LD: 0x2000, ST: 0x3000, LEA: 0xe000, LDI: 0xa000, STI: 0xb000}[op];
        instruction.registers = [reg(0)];
        instruction.offset = offset(1, 9);
        encoding = opcode | (reg(0) << 9) | (instruction.offset & 0x1ff);
        break;
      }
      case 'LDR': case 'STR':
        count(args, 3, line, op);
        instruction.registers = [reg(0), reg(1)];
        instruction.offset = imm(2, -32, 31, 'offset6');
        encoding = (op === 'LDR' ? 0x6000 : 0x7000) | (reg(0) << 9) | (reg(1) << 6) | (instruction.offset & 0x3f);
        break;
      case 'JSR':
        count(args, 1, line, op);
        instruction.offset = offset(0, 11);
        encoding = 0x4800 | (instruction.offset & 0x7ff);
        break;
      case 'JSRR': case 'JMP':
        count(args, 1, line, op);
        instruction.registers = [reg(0)];
        encoding = (op === 'JSRR' ? 0x4000 : 0xc000) | (reg(0) << 6);
        break;
      case 'RET':
        count(args, 0, line, op);
        instruction.registers = [7];
        encoding = 0xc1c0;
        break;
      case 'TRAP':
        count(args, 1, line, op);
        instruction.vector = imm(0, 0, 255, 'trap vector');
        encoding = 0xf000 | instruction.vector;
        break;
      case 'NOP':
        count(args, 0, line, op);
        break;
      case 'CLR': case 'INC': case 'DEC': case 'PUSH': case 'POP': case 'ASSERTZ':
        count(args, 1, line, op);
        instruction.registers = [reg(0)];
        if (op === 'POP' && reg(0) === 6) fail(line, 'POP R6 is ambiguous; choose another destination register');
        break;
      case 'MOV': case 'NEG':
        count(args, 2, line, op);
        instruction.registers = [reg(0), reg(1)];
        break;
      case 'SUB': case 'OR': case 'XOR': case 'MUL': case 'DIV': case 'MOD':
        count(args, 3, line, op);
        instruction.registers = [reg(0), reg(1), reg(2)];
        break;
      case 'SHL': case 'SHR': case 'SAR':
        count(args, 3, line, op);
        instruction.registers = [reg(0), reg(1)];
        instruction.shift = imm(2, 0, 15, 'shift count');
        break;
      case 'BOUNDS':
        count(args, 2, line, op);
        instruction.registers = [reg(0)];
        instruction.limit = imm(1, 1, 32767, 'bounds limit');
        break;
      default:
        fail(line, 'unknown instruction ' + op);
    }
  }
  return {instruction, encoding};
}

export function assemble(source, profileId = 'v04') {
  if (typeof source !== 'string') throw new TypeError('Assembly source must be text');
  const profile = PROFILES.find(item => item.id === String(profileId).toLowerCase());
  if (!profile) throw new Error('Unknown assembly profile ' + profileId);
  const permitted = new Set(profile.operations);
  const records = [];
  const labels = new Map();
  const declarations = source.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  let origin = 0x3000;
  let address = origin;
  let explicitOrigin = false;

  for (const [index, content] of declarations.entries()) {
    const line = index + 1;
    const {label, tokens} = tokensOf(content, line);
    const [mnemonic, ...args] = tokens;
    const op = mnemonic?.toUpperCase();
    if (op === '.ORIG') {
      count(args, 1, line, op);
      if (explicitOrigin || records.length || labels.size || label) fail(line, '.ORIG must precede labels and emitted words and appear only once');
      origin = immediate(args[0], 0, 65535, line, 'origin');
      address = origin;
      explicitOrigin = true;
      continue;
    }
    if (op === '.END') {
      count(args, 0, line, op);
      if (label) fail(line, '.END cannot carry a label');
      break;
    }
    if (label) {
      if (address >= MEMORY_SIZE) fail(line, 'label is outside memory');
      if (labels.has(label)) fail(line, 'duplicate label ' + label);
      labels.set(label, address);
    }
    if (!op) continue;
    const canonical = family(op);
    let size = 1;
    let values;
    if (directives.has(op)) {
      count(args, 1, line, op);
      if (op === '.BLKW') size = immediate(args[0], 0, MEMORY_SIZE, line, 'word count');
      if (op === '.STRINGZ') {
        let decoded;
        try {
          decoded = JSON.parse(args[0]);
        } catch {
          fail(line, '.STRINGZ requires a quoted string with valid JSON-style escapes');
        }
        if (typeof decoded !== 'string') fail(line, '.STRINGZ requires a quoted string');
        size = decoded.length + 1;
        values = Array.from({length: decoded.length}, (_, offset) => decoded.charCodeAt(offset));
        values.push(0);
      }
    } else {
      if (!possible.has(canonical)) fail(line, 'unknown instruction or directive ' + op);
      if (!permitted.has(canonical)) fail(line, op + ' is unavailable in ' + profile.id + ' (' + profile.name + ')');
    }
    if (address + size > MEMORY_SIZE) fail(line, 'emitted words extend beyond ' + hex(0xffff));
    records.push({line, source: content, address, op, canonical, args, size, values});
    address += size;
  }

  const instructions = new Map();
  const words = new Map();
  const listing = [];
  let codeWords = 0;
  let dataWords = 0;
  for (const record of records) {
    const {op, line, address: location, source: text, args, size, values} = record;
    if (!directives.has(op)) {
      const {instruction, encoding} = parseInstruction(record, labels);
      instructions.set(location, instruction);
      if (encoding !== null) words.set(location, encoding);
      listing.push({address: location, line, source: text, op, word: encoding, kind: 'instruction', native: instruction.native});
      codeWords++;
      continue;
    }
    let fill = 0;
    if (op === '.FILL') {
      const number = numeric(args[0]);
      fill = word(number === null ? symbol(args[0], labels, line) : range(number, -32768, 65535, line, '.FILL word'));
    }
    for (let index = 0; index < size; index++) {
      const value = values ? values[index] : fill;
      const at = location + index;
      words.set(at, value);
      listing.push({address: at, line, source: text, op, word: value, kind: 'data', native: false});
    }
    dataWords += size;
  }
  return {
    origin, instructions, words, labels, listing, profileId: profile.id, source, codeWords, dataWords,
    nativeCodeWords: [...instructions.values()].filter(instruction => instruction.native).length,
    virtualCodeWords: [...instructions.values()].filter(instruction => !instruction.native).length,
  };
}


export class Machine {
  constructor(program, {input = '', maxSteps = 100000} = {}) {
    if (!(program?.instructions instanceof Map) || !(program?.words instanceof Map)) {
      throw new TypeError('Machine requires the result of assemble()');
    }
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1) throw new RangeError('maxSteps must be a positive integer');
    this.program = program;
    this.input = String(input);
    this.inputIndex = 0;
    this.maxSteps = maxSteps;
    this.registers = Array(8).fill(0);
    this.pc = program.origin;
    this.cc = 'Z';
    this.memory = new Uint16Array(MEMORY_SIZE);
    for (const [address, value] of program.words) this.memory[address] = value;
    this.halted = false;
    this.steps = 0;
    this.nativeSteps = 0;
    this.virtualSteps = 0;
    this.output = '';
    this.trace = [];
    this.last = null;
    this.error = null;
  }

  snapshot() {
    return {
      registers: this.registers.slice(), pc: this.pc, cc: this.cc, halted: this.halted,
      steps: this.steps, nativeSteps: this.nativeSteps, virtualSteps: this.virtualSteps,
      output: this.output, error: this.error, trace: this.trace.slice(), last: this.last,
    };
  }

  step() {
    if (this.error) throw new Error(this.error);
    if (this.halted) return this.snapshot();
    if (this.steps >= this.maxSteps) {
      this.error = 'Execution stopped at the maximum of ' + this.maxSteps + ' steps before HALT';
      throw new Error(this.error);
    }
    const address = this.pc;
    const instruction = this.program.instructions.get(address);
    const event = {
      address, line: instruction?.line ?? null, op: instruction?.op ?? null, native: instruction?.native ?? null,
      source: instruction?.source ?? '', reads: [], omittedReads: 0, writes: [], registers: [],
      ccBefore: this.cc, ccAfter: null, nextPc: null, error: null,
    };
    this.pc = word(address + 1);
    try {
      if (!instruction) throw new Error('there is no assembled instruction at this address');
      this.execute(instruction, event);
      this.steps++;
      if (instruction.native) this.nativeSteps++;
      else this.virtualSteps++;
    } catch (failure) {
      this.pc = address;
      this.error = (event.line === null ? '' : 'Line ' + event.line + ' ') +
        'at ' + hex(address) + ': ' + failure.message;
      event.error = this.error;
    } finally {
      event.ccAfter = this.cc;
      event.nextPc = this.pc;
      this.last = event;
      this.trace.push(event);
      if (this.trace.length > TRACE_LIMIT) this.trace.shift();
    }
    if (this.error) throw new Error(this.error);
    return this.snapshot();
  }

  execute(instruction, event) {
    const r = this.registers;
    const [a, b, c] = instruction.registers ?? [];
    const target = () => word(this.pc + instruction.offset);
    const read = rawAddress => {
      const address = word(rawAddress);
      if (this.program.instructions.get(address)?.native === false) {
        throw new Error('virtual instruction at ' + hex(address) + ' has no LC-3 word to read');
      }
      const value = this.memory[address];
      if (event.reads.length < READ_LIMIT) event.reads.push({address, value});
      else event.omittedReads++;
      return value;
    };
    const write = (rawAddress, rawValue) => {
      const address = word(rawAddress);
      if (this.program.instructions.has(address)) {
        throw new Error('write to code address ' + hex(address) + ' is disabled in the source simulator');
      }
      const value = word(rawValue);
      event.writes.push({address, before: this.memory[address], value});
      this.memory[address] = value;
    };
    const set = (index, rawValue, updateCC = true) => {
      const value = word(rawValue);
      event.registers.push({index, before: r[index], value});
      r[index] = value;
      if (updateCC) this.cc = value === 0 ? 'Z' : value >= 0x8000 ? 'N' : 'P';
    };
    const third = () => instruction.thirdIsRegister ? r[instruction.third] : instruction.third;
    const thirdSigned = () => signed(r[c]);
    if (instruction.family === 'BR') {
      if (instruction.mask & condition[this.cc]) this.pc = target();
      return;
    }
    if (instruction.family === 'TRAP') {
      const trap = this.hostService(instruction.vector, read);
      set(7, this.pc, false);
      if (trap.input !== undefined) {
        this.inputIndex++;
        set(0, trap.input, false);
      }
      if (trap.output !== undefined) this.output += trap.output;
      if (trap.halted) this.halted = true;
      return;
    }
    switch (instruction.op) {
      case 'ADD': set(a, r[b] + third()); break;
      case 'AND': set(a, r[b] & third()); break;
      case 'NOT': set(a, ~r[b]); break;
      case 'LD': set(a, read(target())); break;
      case 'ST': write(target(), r[a]); break;
      case 'LEA': set(a, target(), false); break;
      case 'LDI': set(a, read(read(target()))); break;
      case 'STI': write(read(target()), r[a]); break;
      case 'LDR': set(a, read(r[b] + instruction.offset)); break;
      case 'STR': write(r[b] + instruction.offset, r[a]); break;
      case 'JMP': case 'RET': this.pc = r[a]; break;
      case 'JSR': case 'JSRR': {
        const destination = instruction.op === 'JSR' ? target() : r[a];
        set(7, this.pc, false);
        this.pc = destination;
        break;
      }
      case 'MOV': set(a, r[b]); break;
      case 'CLR': set(a, 0); break;
      case 'NOP': break;
      case 'SUB': set(a, r[b] - r[c]); break;
      case 'NEG': set(a, -r[b]); break;
      case 'INC': set(a, r[a] + 1); break;
      case 'DEC': set(a, r[a] - 1); break;
      case 'PUSH': {
        const destination = word(r[6] - 1);
        write(destination, a === 6 ? destination : r[a]);
        set(6, destination, false);
        break;
      }
      case 'POP': {
        const value = read(r[6]);
        set(6, r[6] + 1, false);
        set(a, value);
        break;
      }
      case 'OR': set(a, r[b] | r[c]); break;
      case 'XOR': set(a, r[b] ^ r[c]); break;
      case 'SHL': set(a, r[b] << instruction.shift); break;
      case 'SHR': set(a, r[b] >>> instruction.shift); break;
      case 'SAR': set(a, signed(r[b]) >> instruction.shift); break;
      case 'MUL': set(a, signed(r[b]) * thirdSigned()); break;
      case 'DIV': case 'MOD': {
        const divisor = thirdSigned();
        if (!divisor) throw new Error('division by zero');
        const numerator = signed(r[b]);
        const quotient = Math.trunc(numerator / divisor);
        set(a, instruction.op === 'DIV' ? quotient : numerator - quotient * divisor);
        break;
      }
      case 'ASSERTZ':
        if (r[a] !== 0) throw new Error('ASSERTZ expected R' + a + ' to be zero, got ' + signed(r[a]));
        break;
      case 'BOUNDS': {
        const index = signed(r[a]);
        if (index < 0 || index >= instruction.limit) {
          throw new Error('BOUNDS: index ' + index + ' is outside [0, ' + instruction.limit + ')');
        }
        break;
      }
      default: throw new Error('execution is not implemented for ' + instruction.op);
    }
  }

  hostService(vector, read) {
    const char = value => String.fromCharCode(value & 0xff);
    const checked = output => {
      if (this.output.length + output.length > OUTPUT_LIMIT) throw new Error('host output limit exceeded');
      return output;
    };
    if (vector === 0x25) return {halted: true};
    if (vector === 0x20 || vector === 0x23) {
      if (this.inputIndex >= this.input.length) throw new Error('input needed; enter text before running GETC or IN');
      const value = this.input.charCodeAt(this.inputIndex) & 0xff;
      return {input: value, output: vector === 0x23 ? checked(char(value)) : undefined};
    }
    if (vector === 0x21) return {output: checked(char(this.registers[0]))};
    if (vector === 0x22 || vector === 0x24) {
      const parts = [];
      for (let offset = 0; offset < MEMORY_SIZE; offset++) {
        const value = read(this.registers[0] + offset);
        if (value === 0) return {output: checked(parts.join(''))};
        parts.push(char(value));
        if (vector === 0x24 && value > 0xff) parts.push(char(value >>> 8));
      }
      throw new Error('unterminated ' + (vector === 0x22 ? 'PUTS' : 'PUTSP') + ' string');
    }
    throw new Error('TRAP x' + vector.toString(16).toUpperCase().padStart(2, '0') + ' is not a supported host service');
  }

  run(limit = 10000) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('Run limit must be a nonnegative integer');
    const start = this.steps;
    while (!this.halted && !this.error && this.steps - start < limit) {
      try {
        this.step();
      } catch {
        if (!this.error) throw new Error('Execution failed without a machine diagnostic');
      }
    }
    if (!this.halted && !this.error) {
      this.error = 'Execution stopped at the run limit of ' + limit + ' steps before HALT';
    }
    return this.snapshot();
  }
}

export function runProgram(source, profileId = 'v04', options = {}) {
  const program = assemble(source, profileId);
  const machine = new Machine(program, options);
  const final = machine.run(options.limit ?? 10000);
  return {
    ...final,
    data: Object.fromEntries([...program.labels].filter(([, address]) => !program.instructions.has(address))
      .map(([label, address]) => [label, machine.memory[address]])),
  };
}

