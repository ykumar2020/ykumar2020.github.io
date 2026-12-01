"""Browser execution bridge for the bundled, versioned emulators."""
from base64 import b64decode, b64encode
from collections import deque
from dataclasses import asdict
import json
import struct

import asj32
from asj32.isa import CONDITIONS, decode, disassemble_word
import classroom_lc4 as lc4
import lc3lab

TRACE_LIMIT = 2048
STEP_LIMIT = 10000
LC3_OPS = "BR ADD LD ST JSR AND LDR STR RTI NOT LDI STI JMP ? LEA TRAP".split()
RUN_ACTIONS = {"run", "compile", "assemble"}
LEGACY_ACTIONS = RUN_ACTIONS | {"reset", "step"}
LOAD_ACTIONS = {"load", "compile-load", "assemble-load"}
LOADED_ACTIONS = LOAD_ACTIONS | {"reset-loaded", "step-loaded", "run-loaded"}
legacy = None
loaded = None


def compile_program(target, language, text):
    if target["id"] == "lc4":
        return lc4.compile_source(text)
    if target["id"] == "lc3":
        raise ValueError("LC-3 examples start from assembly.")
    return asj32.compile_source(text, target["number"], language=language).assembly


def assemble_text(target, text):
    key = target["id"]
    if key == "lc3":
        program = lc3lab.assemble(text, "browser.asm")
        if len(program.segments) != 1:
            raise ValueError("The LC-3 object must have one contiguous segment.")
        origin, words = program.segments[0]
        return struct.pack(f">{len(words)+1}H", origin, *words)
    if key == "lc4":
        program = lc4.assemble(text)
        return struct.pack(f">{len(program.words)+1}I", program.origin, *program.words)
    return asj32.assemble(text, target["number"]).image


def load(target, binary, inputs=()):
    key = target["id"]
    if key == "lc3":
        origin, *words = struct.unpack(f">{len(binary)//2}H", binary)
        if not words or origin+len(words) > 65536:
            raise ValueError("Invalid LC-3 object origin or size.")
        program = lc3lab.Program("browser.obj")
        program.segments.append((origin, words))
        machine = lc3lab.LC3()
        machine.load(program)
        machine.pc = origin
        return machine
    if key == "lc4":
        origin, *words = struct.unpack(f">{len(binary)//4}I", binary)
        if not words or origin+len(words) > 65536:
            raise ValueError("Invalid Classroom LC4 image origin or size.")
        machine = lc4.LC4()
        machine.load(lc4.Program(origin, words))
        return machine
    level = target["number"]
    program = asj32.load_image(binary, level)
    if target.get("extension"):
        allowed = set(target["instructions"])
        for word in program.text:
            opcode, _ = decode(word, level)
            if opcode.name not in allowed:
                raise ValueError(f"{opcode.name} is unavailable in {target['label']}.")
    return asj32.Machine(program, level, inputs)


class Execution:
    def __init__(self, target, program, binary, assembly, session):
        self.target = target
        self.key = target["id"]
        self.identity = (self.key, program["id"])
        self.binary = binary
        self.assembly = assembly
        self.inputs = program.get("inputValues", ())
        self.session = session
        self.recent = deque(maxlen=TRACE_LIMIT)
        self.reset()

    def reset(self):
        self.machine = load(self.target, self.binary, self.inputs)
        self.recent.clear()
        self.last_flags_writer = None
        self.fault = None

    @property
    def steps(self):
        return self.machine.icount if self.key in ("lc3", "lc4") else self.machine.steps

    @property
    def limit_reached(self):
        return self.steps >= STEP_LIMIT and not self.machine.halted

    def current_instruction(self, mem):
        machine = self.machine
        pc = machine.pc
        if machine.halted or not 0 <= pc < len(mem):
            return None
        word = mem[pc]
        if self.key == "lc3":
            opcode = LC3_OPS[word >> 12]
            return dict(pc=pc, instruction=opcode, text=opcode, word=f"{word:04x}")
        if self.key == "lc4":
            text = lc4.disassemble(word, pc)
            return dict(pc=pc, instruction=text.split()[0], text=text, word=f"{word:08x}")
        if pc >= len(machine.program.text):
            return None
        text = disassemble_word(word, machine.profile)
        return dict(pc=pc, instruction=text.split()[0], text=text, word=f"{word:08x}")

    def snapshot(self):
        machine = self.machine
        if self.key == "lc3":
            registers = list(machine.reg)
            output = [registers[3]]
            console = machine.output_text()
            flags = {"condition": machine.cc}
            mem = machine.mem
        elif self.key == "lc4":
            registers = list(machine.reg)
            console = machine.output_text()
            output = [int(line) for line in console.splitlines() if line.lstrip("-").isdigit()]
            flags = {"condition": machine.cc}
            mem = machine.mem
        else:
            registers = list(machine.registers)
            output = list(machine.output)
            console = ""
            flags = asdict(machine.flags)
            mem = machine.memory
        pc = machine.pc
        start = min(max(0, pc-3), len(mem)-8)
        return dict(output=output, console=console, steps=self.steps, halted=machine.halted,
                    pc=pc, registers=registers, flags=flags, trace=list(self.recent),
                    memory=[dict(address=i, word=mem[i]) for i in range(start, start+8)],
                    binary=b64encode(self.binary).decode("ascii"), assembly=self.assembly,
                    session=self.session, stepLimit=STEP_LIMIT, limitReached=self.limit_reached,
                    fault=self.fault, currentInstruction=self.current_instruction(mem),
                    lastFlagsWriter=self.last_flags_writer)

    def step(self):
        machine = self.machine
        if self.key == "lc3":
            address = machine.pc
            word = machine.mem[address]
            before = list(machine.reg)
            machine.step()
            if machine.error:
                raise RuntimeError(str(machine.error))
            self.recent.append(dict(step=self.steps, pc=address, word=f"{word:04x}",
                                    instruction=LC3_OPS[word >> 12],
                                    register_changes={i: x for i, x in enumerate(machine.reg) if x != before[i]}))
        elif self.key == "lc4":
            row = machine.step()
            if row:
                row = dict(row)
                row["instruction"] = lc4.disassemble(row["word"], row["pc"])
                row["word"] = f'{row["word"]:08x}'
                self.recent.append(row)
        else:
            pc = machine.pc
            word = machine.memory[pc] if 0 <= pc < len(machine.program.text) else None
            previous_flags = machine.flags
            before = list(machine.registers)
            branch = None
            if word is not None:
                opcode, operands = decode(word, machine.profile)
                if opcode.name == "BR":
                    condition = operands[0]
                    branch = dict(condition=CONDITIONS[condition], taken=machine._condition(condition),
                                  flags=asdict(previous_flags), lastFlagsWriter=self.last_flags_writer)
            row = machine.step()
            row["text"] = disassemble_word(word, machine.profile)
            row["register_before"] = {r: before[r] for r in row["register_changes"]}
            if branch is not None:
                row["branch"] = branch
            # The engine allocates a Flags object for every write, even when its values match.
            if machine.flags is not previous_flags:
                self.last_flags_writer = {key: row[key] for key in ("step", "pc", "instruction", "text")}
            self.recent.append(row)

    def advance(self, single):
        while not self.machine.halted and not self.limit_reached and self.fault is None:
            try:
                self.step()
            except (ValueError, RuntimeError) as error:
                if self.session is None:
                    raise
                self.fault = str(error)
            if single:
                break


def new_execution(action, target, program, text, session=None):
    if action in ("compile", "compile-load"):
        assembly = compile_program(target, program["language"], text)
        binary = assemble_text(target, assembly)
    elif action in ("assemble", "assemble-load"):
        assembly = text
        binary = assemble_text(target, assembly)
    else:
        assembly = program["assembly"]
        binary = b64decode(program["binary"])
    return Execution(target, program, binary, assembly, session)


def dispatch(raw):
    global legacy, loaded
    req = json.loads(raw)
    action = req["action"]
    target, program = req["target"], req["program"]
    identity = (target["id"], program["id"])
    text = req.get("text") or ""
    if len(text) > 32000:
        raise ValueError("Limit source to 32,000 characters.")
    if action in LOADED_ACTIONS:
        session = req.get("session")
        if not isinstance(session, str) or not session:
            raise ValueError("Load the source before using the execution controls.")
        if action in LOAD_ACTIONS:
            loaded = new_execution(action, target, program, text, session)
        elif loaded is None or (loaded.session, loaded.identity) != (session, identity):
            raise ValueError("The loaded image is no longer available. Assemble or restore the example.")
        elif action == "reset-loaded":
            loaded.reset()
        else:
            loaded.advance(action == "step-loaded")
        result = loaded.snapshot()
    elif action in LEGACY_ACTIONS:
        if action != "step" or legacy is None or legacy.identity != identity:
            legacy = new_execution(action, target, program, text)
        if action != "reset":
            if legacy.limit_reached:
                raise RuntimeError(f"Instruction limit ({STEP_LIMIT:,}) reached.")
            legacy.advance(action == "step")
            if action in RUN_ACTIONS and legacy.limit_reached:
                raise RuntimeError(f"Instruction limit ({STEP_LIMIT:,}) reached.")
        result = legacy.snapshot()
    else:
        raise ValueError("Unknown simulation action.")
    return json.dumps(result)
