// Browser port of the instructor-supplied CPS32 Teaching ISA v2.0.0.
// The Wave 1 notebook source and verification hashes are recorded in cps32-lessons.mjs.
// classroom-32-v1 uses 32-bit words and a 16-bit word address space.
export const ISA_ENCODING = 'classroom-32-v1';

const opcodes = [
  'HALT', 'MOVI', 'MOV', 'ADD', 'ADDI', 'SUB', 'MUL', 'DIV',
  'MOD', 'AND', 'OR', 'XOR', 'NOT', 'SHL', 'SHR', 'SAR',
  'LD', 'ST', 'CMP', 'BR', 'JMP', 'CALL', 'RET', 'OUT',
  'NOP', 'NEG', 'INC', 'DEC', 'PUSH', 'POP', 'IN',
];
const opcodeOf = new Map(opcodes.map((op, index) => [op, index]));
const formats = [
  'Z', 'I', 'R2', 'R3', 'I', 'R3', 'R3', 'R3',
  'R3', 'R3', 'R3', 'R3', 'R2', 'R3', 'R3', 'R3',
  'I', 'I', 'C', 'B', 'J', 'J', 'Z', 'O',
  'Z', 'R2', 'O', 'O', 'O', 'O', 'O',
];
const levels = [
  ['Core operations', 'Load constants, add, read or write memory, loop, and print an integer.', ['HALT', 'MOVI', 'ADD', 'ADDI', 'LD', 'ST', 'BR', 'OUT']],
  ['Copies and subtraction', 'Copy a register explicitly and subtract in one instruction.', ['MOV', 'SUB']],
  ['Basic bit operations', 'Mask bits with AND and invert them with NOT.', ['AND', 'NOT']],
  ['Extended bit operations', 'Combine or compare patterns with OR and XOR.', ['OR', 'XOR']],
  ['Comparison and jumps', 'Compare two signed values directly and jump to an absolute word address.', ['CMP', 'JMP']],
  ['Subroutines', 'Follow an R15 link through CALL and RET.', ['CALL', 'RET']],
  ['Stack operations', 'Track a descending stack through R14.', ['PUSH', 'POP']],
  ['Shifts', 'Compare left, logical right, and arithmetic right shifts.', ['SHL', 'SHR', 'SAR']],
  ['Multiply and divide', 'Use native multiply, signed quotient, and signed remainder.', ['MUL', 'DIV', 'MOD']],
  ['Full teaching ISA', 'Use all encoded instructions, including queued integer input.', ['NOP', 'NEG', 'INC', 'DEC', 'IN']],
];

const enabled = new Set();
export const PROFILES = Object.freeze(levels.map(([name, focus, added], index) => {
  for (const op of added) enabled.add(op);
  return Object.freeze({
    id: 'V' + String(index + 1).padStart(2, '0'), name, focus, description: focus,
    operations: Object.freeze(opcodes.filter(op => enabled.has(op))), added: Object.freeze(added),
    wordBits: 32, addressBits: 16, registerCount: 16, encoding: ISA_ENCODING,
  });
}));

const profileMap = new Map(PROFILES.map(profile => [profile.id, profile]));
const firstProfile = new Map(PROFILES.flatMap(profile => profile.added.map(op => [op, profile.id])));
const directives = new Set(['.ORIG', '.FILL', '.END']);
const branch = /^BR([NZP]*)$/;
const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const registerPattern = /^R(\d+)$/i;
const flags = {N: 4, Z: 2, P: 1};
const reserved = {R3: 0x7fff, R2: 0x7ffff, C: 0x7ffff, J: 0x7ff0000, O: 0x7fffff, Z: 0x7ffffff};
const memorySize = 65536;
const addressMask = memorySize - 1;
const toWord = value => value >>> 0;
export const signed = value => value | 0;
export const hex = value => 'x' + toWord(value).toString(16).toUpperCase().padStart(8, '0');
export const addressHex = value => 'x' + (value & addressMask).toString(16).toUpperCase().padStart(4, '0');
const condition = value => value === 0 ? 'Z' : signed(value) < 0 ? 'N' : 'P';

export class AssemblyError extends Error {
  constructor(message, line = null) {
    super(line == null ? message : 'Line ' + line + ': ' + message);
    this.name = 'AssemblyError';
    this.line = line;
  }
}

function operation(token) {
  const op = token.toUpperCase();
  return opcodeOf.has(op) || directives.has(op) || branch.test(op);
}

function profileFor(profileId) {
  const id = String(profileId).toUpperCase();
  const profile = profileMap.get(id);
  if (!profile) throw new AssemblyError('Unknown CPS32 profile ' + id + '.');
  return profile;
}

function literal(token, line) {
  let sign = 1;
  let digits = token;
  let base = 10;
  if (digits.startsWith('#')) {
    digits = digits.slice(1);
    if (!/^[+-]?\d+$/.test(digits)) throw new AssemblyError('Invalid decimal literal ' + token + '.', line);
  } else {
    if (digits.startsWith('-') || digits.startsWith('+')) {
      sign = digits[0] === '-' ? -1 : 1;
      digits = digits.slice(1);
    }
    if (/^(?:0x|x)/i.test(digits)) {
      digits = digits.replace(/^(?:0x|x)/i, '');
      base = 16;
    } else if (/^(?:0b|b)/i.test(digits)) {
      digits = digits.replace(/^(?:0b|b)/i, '');
      base = 2;
    }
    const pattern = base === 16 ? /^[0-9A-Fa-f]+$/ : base === 2 ? /^[01]+$/ : /^\d+$/;
    if (!pattern.test(digits)) throw new AssemblyError('Invalid integer literal ' + token + '.', line);
  }
  const result = sign * Number.parseInt(digits, base);
  if (!Number.isSafeInteger(result)) throw new AssemblyError('Integer literal is out of range.', line);
  return result;
}

function register(token, line) {
  const found = token.match(registerPattern);
  if (!found || Number(found[1]) > 15) throw new AssemblyError('Invalid register ' + token + '; use R0 through R15.', line);
  return Number(found[1]);
}

function arity(args, count, op, line) {
  if (args.length !== count) throw new AssemblyError(op + ' expects ' + count + ' operand' +
    (count === 1 ? '' : 's') + ', received ' + args.length + '.', line);
}

function signedField(value, bits, line) {
  const half = 2 ** (bits - 1);
  if (value < -half || value >= half) {
    throw new AssemblyError('Immediate ' + value + ' is outside signed ' + bits + '-bit range [' +
      -half + ', ' + (half - 1) + '].', line);
  }
  return value & (2 * half - 1);
}

function signExtend(word, bits) {
  return (word << (32 - bits)) >> (32 - bits);
}

function parseSource(source) {
  const labels = new Map();
  const records = [];
  let origin = 0x3000;
  let pc = origin;
  let sawOrigin = false;
  let ended = false;
  let started = false;
  for (const [index, raw] of source.split(/\r\n?|\n/).entries()) {
    const line = index + 1;
    const clean = raw.split(';', 1)[0].trim();
    if (!clean) continue;
    if (ended) throw new AssemblyError('Unexpected statement after .END.', line);
    if (/^\S+\s*,/.test(clean)) throw new AssemblyError('A comma cannot immediately follow the instruction name.', line);
    if (/,\s*,|,$/.test(clean)) throw new AssemblyError('Empty operand between or after commas.', line);
    const tokens = clean.split(/[\s,]+/);
    const first = tokens[0];
    if (first.endsWith(':') || !operation(first)) {
      if (!first.endsWith(':') && tokens.length === 1) {
        throw new AssemblyError('Unknown token ' + first + '; add a colon for a label-only line.', line);
      }
      const label = tokens.shift().replace(/:$/, '').toUpperCase();
      const tail = clean.replace(/^\S+\s+/, '');
      if (tokens.length && /^\S+\s*,/.test(tail)) {
        throw new AssemblyError('A comma cannot immediately follow the instruction name.', line);
      }
      if (!identifier.test(label) || operation(label) || registerPattern.test(label)) {
        throw new AssemblyError('Invalid or reserved label ' + label + '.', line);
      }
      if (labels.has(label)) throw new AssemblyError('Duplicate label ' + label + '.', line);
      if (pc >= memorySize) throw new AssemblyError('Label lies outside memory.', line);
      labels.set(label, pc);
      started = true;
    }
    if (!tokens.length) continue;
    const [rawOp, ...args] = tokens;
    const op = rawOp.toUpperCase();
    if (!operation(op)) throw new AssemblyError('Unknown instruction or directive ' + op + '.', line);
    if (op === '.ORIG') {
      arity(args, 1, op, line);
      if (sawOrigin || started) throw new AssemblyError('.ORIG may appear once, before labels and words.', line);
      origin = literal(args[0], line);
      if (origin < 0 || origin >= memorySize) throw new AssemblyError('.ORIG requires a 16-bit word address.', line);
      pc = origin;
      sawOrigin = true;
      continue;
    }
    if (op === '.END') {
      arity(args, 0, op, line);
      ended = true;
      continue;
    }
    if (pc >= memorySize) throw new AssemblyError('Program crosses the end of memory.', line);
    records.push({address: pc, line, op, args, source: raw});
    pc++;
    started = true;
  }
  if (!records.length) throw new AssemblyError('Program contains no machine words.');
  return {origin, records, labels};
}

function encode(record, labels, profile) {
  const {address, args, line, op} = record;
  const resolve = token => {
    const key = token.toUpperCase();
    if (labels.has(key)) return labels.get(key);
    try { return literal(token, line); }
    catch (error) {
      if (identifier.test(token) && !/^(?:x[0-9a-f]+|b[01]+)$/i.test(token)) {
        throw new AssemblyError('Undefined label ' + token + '.', line);
      }
      throw error;
    }
  };
  if (op === '.FILL') {
    arity(args, 1, op, line);
    const value = resolve(args[0]);
    if (value < -0x80000000 || value > 0xffffffff) {
      throw new AssemblyError('.FILL must fit a signed or unsigned 32-bit word.', line);
    }
    return toWord(value);
  }
  const suffixed = branch.exec(op);
  const canonical = suffixed ? 'BR' : op;
  if (!profile.operations.includes(canonical)) {
    throw new AssemblyError(canonical + ' is unavailable in CPS32 ' + profile.id +
      '; it first appears in ' + firstProfile.get(canonical) + '.', line);
  }
  const code = opcodeOf.get(canonical);
  const base = code << 27;
  const reg = index => register(args[index], line);
  let operand = 0;
  switch (formats[code]) {
    case 'R3':
      arity(args, 3, op, line);
      operand = (reg(0) << 23) | (reg(1) << 19) | (reg(2) << 15);
      break;
    case 'R2':
    case 'C':
      arity(args, 2, op, line);
      operand = (reg(0) << 23) | (reg(1) << 19);
      break;
    case 'I': {
      const move = canonical === 'MOVI';
      arity(args, move ? 2 : 3, op, line);
      operand = (reg(0) << 23) | (move ? 0 : reg(1) << 19) |
        signedField(resolve(args[move ? 1 : 2]), 19, line);
      break;
    }
    case 'B': {
      let suffix = suffixed[1];
      let target = args;
      if (!suffix && args.length === 2) {
        suffix = args[0].toUpperCase();
        target = args.slice(1);
      }
      suffix ||= 'NZP';
      if (!/^N?Z?P?$/.test(suffix)) throw new AssemblyError('Branch condition must be an ordered subset of NZP.', line);
      arity(target, 1, op, line);
      let offset = resolve(target[0]);
      if (labels.has(target[0].toUpperCase())) offset -= (address + 1) & addressMask;
      const mask = [...suffix].reduce((total, ch) => total | flags[ch], 0);
      operand = (mask << 24) | signedField(offset, 24, line);
      break;
    }
    case 'J': {
      arity(args, 1, op, line);
      operand = resolve(args[0]);
      if (operand < 0 || operand >= memorySize) {
        throw new AssemblyError('Jump and call targets are unsigned 16-bit word addresses.', line);
      }
      break;
    }
    case 'O':
      arity(args, 1, op, line);
      operand = reg(0) << 23;
      break;
    case 'Z':
      arity(args, 0, op, line);
      break;
  }
  return toWord(base | operand);
}

export function assemble(source, profileId = 'V10') {
  if (typeof source !== 'string' || source.length > 100000) {
    throw new AssemblyError('Assembly must be text of at most 100,000 characters.');
  }
  const profile = profileFor(profileId);
  const {origin, records, labels} = parseSource(source);
  const instructions = new Map();
  const words = new Map();
  const listing = records.map(record => {
    const word = encode(record, labels, profile);
    const kind = record.op === '.FILL' ? 'data' : 'instruction';
    words.set(record.address, word);
    const entry = {...record, word, kind};
    if (kind === 'instruction') instructions.set(record.address, entry);
    return entry;
  });
  return {
    architecture: 'CPS32', encoding: ISA_ENCODING, profileId: profile.id, origin, words, labels,
    instructions, listing, source, codeWords: instructions.size, dataWords: words.size - instructions.size,
  };
}

function decode(word, address) {
  if (!Number.isInteger(word) || word < 0 || word > 0xffffffff) throw new Error('Expected an unsigned 32-bit word.');
  const opcode = word >>> 27;
  if (opcode === 31) throw new Error('Reserved opcode 11111 at ' + addressHex(address) + '.');
  const op = opcodes[opcode];
  const format = formats[opcode];
  const rd = (word >>> 23) & 15;
  const ra = (word >>> 19) & 15;
  const rb = (word >>> 15) & 15;
  if ((word & (reserved[format] ?? 0)) || (op === 'MOVI' && ra)) {
    throw new Error('Nonzero reserved fields in ' + op + ' at ' + addressHex(address) + '.');
  }
  const mask = (word >>> 24) & 7;
  if (op === 'BR' && !mask) throw new Error('BR condition mask must be nonzero at ' + addressHex(address) + '.');
  return {op, format, rd, ra, rb, mask, imm: signExtend(word, 19)};
}

export function disassemble(word, address = 0) {
  let decoded;
  try { decoded = decode(word, address); }
  catch (error) { return '.FILL ' + hex(word) + ' ; ' + error.message; }
  const {op, format, rd, ra, rb, mask, imm} = decoded;
  switch (format) {
    case 'R3': return op + ' R' + rd + ', R' + ra + ', R' + rb;
    case 'R2':
    case 'C': return op + ' R' + rd + ', R' + ra;
    case 'I': return op + ' R' + rd + (op === 'MOVI' ? '' : ', R' + ra) + ', #' + imm;
    case 'B': {
      const offset = signExtend(word, 24);
      const suffix = Object.keys(flags).filter(flag => flags[flag] & mask).join('').toLowerCase();
      return 'BR' + suffix + ' #' + offset + ' ; target ' + addressHex(address + 1 + offset);
    }
    case 'J': return op + ' ' + addressHex(word);
    case 'O': return op + ' R' + rd;
    default: return op;
  }
}

function queuedInput(input) {
  let values;
  if (Array.isArray(input)) values = input.slice();
  else if (typeof input === 'string' && !input.trim()) values = [];
  else if (typeof input === 'string' && /^[+-]?\d+(?:(?:\s*,\s*|\s+)[+-]?\d+)*$/.test(input.trim())) {
    values = input.trim().split(/[\s,]+/).map(Number);
  } else throw new Error('CPS32 input must contain signed 32-bit integers separated by spaces or commas.');
  if (values.some(value => !Number.isInteger(value) || value < -0x80000000 || value > 0x7fffffff)) {
    throw new Error('CPS32 input must contain signed 32-bit integers.');
  }
  return values;
}

export class Machine {
  constructor(program, {input = '', inputValues, maxSteps = 100000} = {}) {
    if (program?.architecture !== 'CPS32' || program.encoding !== ISA_ENCODING) {
      throw new Error('Load an assembled CPS32 classroom-32-v1 program.');
    }
    if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError('maxSteps must be a positive integer.');
    this.program = program;
    this.profile = profileFor(program.profileId);
    this.available = new Set(this.profile.operations);
    this.maxSteps = maxSteps;
    this.registers = Array(16).fill(0);
    this.memory = new Uint32Array(memorySize);
    this.entries = new Map(program.listing.map(entry => [entry.address, entry]));
    for (const [address, word] of program.words) this.memory[address] = word;
    this.pc = program.origin;
    this.cc = 'Z';
    this.halted = false;
    this.steps = 0;
    this.output = '';
    this.error = null;
    this.trace = [];
    this.last = null;
    this.input = queuedInput(inputValues ?? input);
    this.inputIndex = 0;
  }

  snapshot() {
    return {
      pc: this.pc, cc: this.cc, halted: this.halted, steps: this.steps,
      nativeSteps: this.steps, virtualSteps: 0, output: this.output,
      error: this.error, registers: [...this.registers], trace: [...this.trace], last: this.last,
    };
  }

  step() {
    if (this.halted) return this.snapshot();
    if (this.error) throw new Error(this.error);
    try {
      if (this.steps >= this.maxSteps) throw new Error('Instruction budget exceeded after ' + this.steps + ' steps.');
      this.execute();
    } catch (error) {
      this.error = error.message;
      throw error;
    }
    return this.snapshot();
  }

  execute() {
    const address = this.pc & addressMask;
    const word = this.memory[address];
    const {op, rd, ra, rb, mask, imm} = decode(word, address);
    if (!this.available.has(op)) throw new Error(op + ' is unavailable in ' + this.profile.id + ' at ' + addressHex(address) + '.');

    const registers = this.registers;
    const next = [...registers];
    const a = registers[ra], b = registers[rb];
    const ccBefore = this.cc;
    let ccAfter = ccBefore;
    let nextPc = (address + 1) & addressMask;
    let emitted = '';
    let consumed = null;
    const reads = [], writes = [];
    const read = addr => {
      const index = addr & addressMask;
      const value = this.memory[index];
      reads.push({address: index, value});
      return value;
    };
    const write = (addr, value) => {
      const index = addr & addressMask;
      writes.push({address: index, before: this.memory[index], value: toWord(value)});
    };
    const update = (index, value, updateCC = true) => {
      const result = toWord(value);
      next[index] = result;
      if (updateCC) ccAfter = condition(result);
    };
    switch (op) {
      case 'HALT': case 'NOP': break;
      case 'MOVI': update(rd, imm); break;
      case 'MOV': update(rd, a); break;
      case 'ADD': update(rd, a + b); break;
      case 'ADDI': update(rd, a + imm); break;
      case 'SUB': update(rd, a - b); break;
      case 'MUL': update(rd, Math.imul(a, b)); break;
      case 'DIV':
      case 'MOD': {
        if (b === 0) throw new Error(op + ' by zero at ' + addressHex(address) + '.');
        const left = signed(a), right = signed(b);
        const quotient = Math.trunc(left / right);
        update(rd, op === 'DIV' ? quotient : left - quotient * right);
        break;
      }
      case 'AND': update(rd, a & b); break;
      case 'OR': update(rd, a | b); break;
      case 'XOR': update(rd, a ^ b); break;
      case 'NOT': update(rd, ~a); break;
      case 'SHL': update(rd, a << (b & 31)); break;
      case 'SHR': update(rd, a >>> (b & 31)); break;
      case 'SAR': update(rd, signed(a) >> (b & 31)); break;
      case 'LD': update(rd, read(a + imm)); break;
      case 'ST': write(a + imm, registers[rd]); break;
      case 'CMP': {
        const left = signed(registers[rd]), right = signed(a);
        ccAfter = left < right ? 'N' : left > right ? 'P' : 'Z';
        break;
      }
      case 'BR':
        if (mask & flags[ccBefore]) nextPc = (nextPc + signExtend(word, 24)) & addressMask;
        break;
      case 'JMP': nextPc = word & addressMask; break;
      case 'CALL': update(15, nextPc, false); nextPc = word & addressMask; break;
      case 'RET': nextPc = registers[15] & addressMask; break;
      case 'OUT': emitted = String(signed(registers[rd])) + '\n'; break;
      case 'NEG': update(rd, -a); break;
      case 'INC': update(rd, registers[rd] + 1); break;
      case 'DEC': update(rd, registers[rd] - 1); break;
      case 'PUSH': {
        const stack = (registers[14] - 1) & addressMask;
        update(14, stack, false);
        write(stack, registers[rd]);
        break;
      }
      case 'POP': {
        const stack = registers[14] & addressMask;
        const value = read(stack);
        update(14, (stack + 1) & addressMask, false);
        update(rd, value);
        break;
      }
      case 'IN':
        if (this.inputIndex >= this.input.length) throw new Error('IN has no supplied input at ' + addressHex(address) + '.');
        consumed = this.input[this.inputIndex];
        update(rd, consumed);
        break;
    }

    // Retire exactly one decoded binary word after all fault checks.
    const changes = next.flatMap((value, index) => value === registers[index] ? [] :
      [{index, before: registers[index], value}]);
    this.registers = next;
    for (const change of writes) this.memory[change.address] = change.value;
    if (consumed !== null) this.inputIndex++;
    this.output += emitted;
    this.pc = nextPc;
    this.cc = ccAfter;
    this.halted = op === 'HALT';
    this.steps++;
    const source = this.entries.get(address);
    this.last = {
      step: this.steps, address, line: source?.line ?? null, source: source?.source ?? null, op, word, nextPc,
      reads, writes, registers: changes, ccBefore, ccAfter, outputEmitted: emitted, inputConsumed: consumed,
      native: true, error: null, omittedReads: 0,
    };
    if (this.trace.length >= 200) this.trace.shift();
    this.trace.push(this.last);
  }

  run(limit = 10000) {
    if (!Number.isInteger(limit) || limit < 0) throw new RangeError('The run limit must be a nonnegative integer.');
    const until = Math.min(this.maxSteps, this.steps + limit);
    while (!this.halted && !this.error && this.steps < until) {
      try { this.execute(); }
      catch (error) { this.error = error.message; }
    }
    if (!this.halted && !this.error) this.error = 'Instruction budget exceeded after ' + this.steps + ' steps.';
    return this.snapshot();
  }
}

export function runProgram(source, profileId = 'V10', options = {}) {
  const program = assemble(source, profileId);
  const machine = new Machine(program, options);
  const snapshot = machine.run(options.limit);
  return {...snapshot, data: Object.fromEntries([...program.labels].map(([label, address]) => [label, machine.memory[address]]))};
}

export function binaryImage(program) {
  const buffer = new ArrayBuffer(program.words.size * 4);
  const view = new DataView(buffer);
  let offset = 0;
  for (const word of program.words.values()) {
    view.setUint32(offset, word, false);
    offset += 4;
  }
  return new Uint8Array(buffer);
}
