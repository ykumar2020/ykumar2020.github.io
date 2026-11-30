import * as lc3 from './engine.mjs';
import * as cps32 from './cps32.mjs';
import {LESSONS as lc3Labs} from './lessons.mjs';
import {LESSONS as cps32Labs, CPS32_PROVENANCE} from './cps32-lessons.mjs';

const architectures = {
  lc3: {
    name: 'LC-3', bits: 16, registerCount: 8, api: lc3, labs: lc3Labs,
    labLabels: ['Loops','Arrays','Subroutines','Memory','Stacks','Queues','MOV','Signed math','PUSH / POP','Shifts','MUL','Bounds'],
    reference: 'Profiles v01–v04 introduce fourteen LC-3 user-mode instruction families. Profiles v05–v10 add source-level teaching operations, marked VM op in the listing. TRAP services run in the browser. The simulator models instruction effects and word addresses.',
    inputHint: 'Text for LC-3 input traps',
  },
  cps32: {
    name: 'CPS32', bits: 32, registerCount: 16, api: cps32, labs: cps32Labs,
    labLabels: ['Add','Copy','AND / NOT','OR / XOR','Branch','Call','Stack','Shifts','Multiply / divide','Input'],
    reference: 'CPS32 is the separate classroom-32-v1 teaching ISA transcribed from the ten Wave 1 notebooks. The browser assembles and decodes 32-bit words with sixteen registers and 16-bit word addresses. The notebook compiler and controlled-English exercises remain part of the original notebooks.',
    inputHint: 'Integers separated by spaces or commas',
  },
};
const $ = id => document.getElementById(id);
const MAX_STEPS = 10000;
const HISTORY_LIMIT = 200;
const SOURCE_LIMIT = 50000;
const initialParams = new URLSearchParams(location.search);
let active = Object.hasOwn(architectures, initialParams.get('isa') ?? '') ? initialParams.get('isa') : 'lc3';
let lab, program, machine, timer, customMemory;
let frames = [];
let inspecting = null;
let running = false;
let dirty = false;
let fault = '';
let statusState = '';

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function arch() { return architectures[active]; }
function api() { return arch().api; }
function word(value) { return api().hex(value); }
function address(value) { return (api().addressHex ?? api().hex)(value); }
function asmError(error) { return error instanceof Error ? error.message : String(error); }
function draftKey() { return 'assembly-studio-draft-v1/' + active + '/' + lab.id; }

function draft() {
  try { return localStorage.getItem(draftKey()); } catch { return null; }
}

function saveDraft(text) {
  try {
    if (text == null) localStorage.removeItem(draftKey());
    else if (text.length <= SOURCE_LIMIT) localStorage.setItem(draftKey(), text);
  } catch { /* The current editor still works when browser storage is unavailable. */ }
}

function setStatus(text, state = 'ready') {
  if ($('status').value !== text || statusState !== state) {
    $('status').value = text;
    $('status').dataset.state = state;
    statusState = state;
  }
}

function stop() {
  running = false;
  clearTimeout(timer);
  timer = null;
  $('run').textContent = 'Run';
}

function updateControls() {
  $('step').disabled = running || Boolean(!dirty && (machine?.halted || fault));
  $('run').disabled = !running && Boolean(!dirty && (machine?.halted || fault));
  $('speed').disabled = false;
  $('latest').disabled = inspecting === null;
  $('download-trace').disabled = !machine;
}

function parseAddress(text) {
  const raw = text.trim();
  if (program?.labels.has(raw.toUpperCase())) return program.labels.get(raw.toUpperCase());
  let value;
  if (/^x[0-9a-f]{1,4}$/i.test(raw)) value = Number.parseInt(raw.slice(1), 16);
  else if (/^0x[0-9a-f]{1,4}$/i.test(raw)) value = Number.parseInt(raw.slice(2), 16);
  else if (/^#?\d{1,5}$/.test(raw)) value = Number(raw.replace(/^#/, ''));
  if (!Number.isInteger(value) || value < 0 || value > 65535) {
    throw new Error('Enter a source label or a word address between x0000 and xFFFF.');
  }
  return value;
}

function displayedFrame() {
  return inspecting ?? frames.at(-1) ?? null;
}

function readAt(frame, location) {
  let value = machine.memory[location];
  for (let i = frames.length - 1; i >= 0 && frames[i] !== frame; i--) {
    for (const change of [...(frames[i].last?.writes ?? [])].reverse()) {
      if (change.address === location) value = change.before;
    }
  }
  return value;
}

function memoryLocations(frame) {
  const entries = new Map();
  const add = (location, label = '') => {
    const normalized = location & 0xffff;
    if (!entries.has(normalized)) entries.set(normalized, label);
  };
  if (customMemory != null) {
    for (let i = 0; i < 8; i++) add(customMemory + i);
  } else {
    for (const watch of lab.watch) {
      const base = program.labels.get(watch.addressLabel);
      if (base == null) continue;
      const label = watch.label ?? watch.addressLabel;
      for (let i = 0; i < Math.min(watch.words, 8); i++) add(base + i, i === 0 ? label : label + ' +' + i);
    }
    for (const change of [...(frame?.last?.writes ?? []), ...(frame?.last?.reads ?? [])].slice(0, 8)) add(change.address);
    if (!entries.size && program) {
      for (let i = 0; i < 8; i++) add(program.origin + i, 'Program word');
    }
  }
  return [...entries.entries()].slice(0, 24);
}

function tile(label, value, decimal, change) {
  const box = node('div', null, 'value-tile');
  if (change) box.dataset.change = change;
  box.append(node('span', label, 'tile-label'), node('strong', value, 'tile-value'), node('span', decimal, 'tile-secondary'));
  return box;
}

function renderMachine() {
  const frame = displayedFrame();
  const last = frame?.last;
  const cc = frame?.cc ?? '';
  $('pc').textContent = frame ? address(frame.pc) : '—';
  $('step-count').textContent = frame ? 'Step ' + frame.steps : 'Step 0';
  $('state-subtitle').textContent = inspecting ? 'Saved state after step ' + frame.steps + '.' : 'Inspect the program counter and register values.';
  $('flags').replaceChildren(...['N','Z','P'].map(flag => {
    const item = node('span', flag);
    item.dataset.active = String(cc === flag);
    item.setAttribute('aria-label', flag === 'N' ? 'Negative' : flag === 'Z' ? 'Zero' : 'Positive');
    if (cc === flag) item.setAttribute('aria-current','true');
    return item;
  }));
  $('registers').replaceChildren(...Array.from({length:arch().registerCount}, (_, index) => {
    const value = frame?.registers[index];
    const changed = last?.registers.some(change => change.index === index);
    const item = tile('R' + index, value == null ? '—' : word(value), value == null ? '' : String(api().signed(value)), changed ? 'write' : '');
    item.dataset.register = String(index);
    return item;
  }));
  $('memory').replaceChildren(...(program ? memoryLocations(frame).map(([location, label]) => {
    const value = readAt(frame, location);
    const change = last?.writes.some(item => item.address === location) ? 'write' :
      last?.reads.some(item => item.address === location) ? 'read' : '';
    const item = tile(address(location), word(value), String(api().signed(value)) + (label ? ' · ' + label : ''), change);
    item.dataset.address = address(location);
    return item;
  }) : []));
  const next = frame && !frame.halted ? program?.instructions.get(frame.pc) : null;
  let description = 'Assemble the source to inspect instructions.';
  if (frame?.halted) description = 'HALT · ' + frame.steps + ' instructions executed';
  else if (frame?.error) description = frame.error;
  else if (next) description = 'Next · ' + address(frame.pc) + ' · line ' + next.line + ' · ' + next.source.trim();
  else if (frame) description = 'Next PC · ' + address(frame.pc);
  $('executing').textContent = description;
  $('program-output').textContent = frame?.output || 'No output yet.';
  for (const row of $('listing').children) row.dataset.active = String(next && row.dataset.address === address(frame.pc));
  for (const saved of $('checkpoints').children) saved.dataset.reached = String((frame?.steps ?? 0) >= Number(saved.dataset.step));
  updateControls();
}

function changes(frame) {
  const last = frame.last;
  if (!last) return '';
  return [
    ...last.registers.map(change => 'R' + change.index + ' ' + word(change.before) + ' → ' + word(change.value)),
    ...last.reads.slice(0,4).map(change => 'Read ' + address(change.address) + ' = ' + word(change.value)),
    ...last.writes.slice(0,4).map(change => 'Write ' + address(change.address) + ' ' + word(change.before) + ' → ' + word(change.value)),
    ...(last.ccBefore !== last.ccAfter ? ['CC ' + last.ccBefore + ' → ' + last.ccAfter] : []),
    ...(last.error ? [last.error] : []),
  ].join(' · ');
}

function renderTrace() {
  const shown = frames.filter(frame => frame.last);
  if (!shown.length) {
    const cell = node('td','Step through the program to record its effects.','trace-empty');
    cell.colSpan = 4;
    const row = node('tr');
    row.append(cell);
    $('trace').replaceChildren(row);
    return;
  }
  $('trace').replaceChildren(...shown.slice().reverse().map(frame => {
    const row = node('tr');
    const first = node('td');
    const select = node('button', String(frame.steps), 'trace-step');
    select.type = 'button';
    select.setAttribute('aria-label', 'Inspect step ' + frame.steps);
    select.setAttribute('aria-pressed', String(inspecting === frame));
    select.onclick = () => {
      stop();
      if (!dirty && !machine?.error && !machine?.halted) setStatus('Paused · ' + machine.steps + ' executed');
      inspecting = frame;
      renderMachine();
      for (const item of $('trace').querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === select));
    };
    first.append(select);
    row.append(first, node('td',address(frame.last.address)), node('td',frame.last.source.trim()), node('td',changes(frame) || 'PC advances'));
    return row;
  }));
}

function renderListing() {
  $('listing').replaceChildren(...(program?.listing ?? []).slice(0,512).map(line => {
    const row = node('tr');
    row.dataset.address = address(line.address);
    row.append(node('td',row.dataset.address), node('td',line.word == null ? 'VM op' : word(line.word)), node('td',line.source.trim()));
    return row;
  }));
}

function verifyExample() {
  const box = $('verification');
  box.textContent = '';
  box.dataset.fail = 'false';
  if ($('editor').value.trim() !== lab.source.trim() || $('program-input').value !== (lab.input ?? '')) return;
  const expected = lab.expected;
  if (!machine.halted || !expected) return;
  const errors = [];
  for (const [key, value] of Object.entries(expected.registers ?? {})) {
    if (machine.registers[Number(key.slice(1))] !== value) errors.push(key + ' should be ' + word(value));
  }
  for (const [label, value] of Object.entries(expected.data ?? {})) {
    const location = program.labels.get(label);
    if (machine.memory[location] !== value) errors.push(label + ' should be ' + word(value));
  }
  if (expected.output != null && machine.output !== expected.output) errors.push('Output differs from the example');
  box.dataset.fail = String(errors.length > 0);
  box.textContent = errors.length ? errors.join(' · ') : 'The example reached its expected final state.';
}

function assembleCurrent() {
  stop();
  inspecting = null;
  frames = [];
  fault = '';
  program = machine = null;
  $('verification').textContent = '';
  try {
    const source = $('editor').value;
    if (!source.trim()) throw new Error('Enter an assembly program.');
    if (source.length > SOURCE_LIMIT) throw new Error('Limit source to 50,000 characters.');
    program = api().assemble(source, $('profile').value);
    machine = new (api().Machine)(program, {input:$('program-input').value,maxSteps:MAX_STEPS});
    const start = machine.snapshot();
    frames.push({...start,trace:undefined});
    setStatus('Ready at ' + address(start.pc));
    dirty = false;
  } catch (error) {
    program = machine = null;
    fault = asmError(error);
    dirty = false;
    setStatus(fault,'error');
  }
  renderListing();
  renderTrace();
  renderMachine();
  return Boolean(machine);
}

function remember(snapshot) {
  frames.push({...snapshot,trace:undefined});
  if (frames.length > HISTORY_LIMIT) frames.shift();
}

function stepCurrent() {
  if ((!machine || dirty) && !assembleCurrent()) return false;
  if (machine.halted || fault) return false;
  inspecting = null;
  try {
    remember(machine.step());
    if (!machine.halted && machine.steps >= MAX_STEPS) throw new Error('Step limit reached without halting.');
  } catch (error) {
    fault = asmError(error);
    const snapshot = machine.snapshot();
    if (snapshot.last && frames.at(-1)?.last !== snapshot.last &&
        (frames.at(-1)?.steps !== snapshot.steps || snapshot.last.error)) remember(snapshot);
    setStatus(fault,'error');
    stop();
  }
  if (machine.halted && !fault) {
    stop();
    setStatus('Halted · ' + machine.steps + ' instructions','halted');
    verifyExample();
  } else if (!fault) setStatus((running ? 'Running' : 'Ready') + ' · ' + machine.steps + ' executed');
  renderTrace();
  renderMachine();
  return !machine.halted && !fault;
}

function runCurrent() {
  if (running) {
    stop();
    setStatus('Paused · ' + (machine?.steps ?? 0) + ' executed');
    updateControls();
    return;
  }
  if ((!machine || dirty) && !assembleCurrent()) return;
  if (machine.halted || fault) return;
  running = true;
  $('run').textContent = 'Pause';
  function tick() {
    if (!running) return;
    if (stepCurrent() && running) timer = setTimeout(tick, Number($('speed').value));
    else stop();
  }
  tick();
}

function updateUrl() {
  const url = new URL(location.href);
  if (active === 'lc3' && lab === arch().labs[0]) {
    url.searchParams.delete('isa');
    url.searchParams.delete('lab');
  } else {
    url.searchParams.set('isa',active);
    url.searchParams.set('lab',lab.id);
  }
  try { history.replaceState(null,'',url); } catch { /* The default lab still works. */ }
}

function renderReference() {
  $('reference-description').textContent = arch().reference + (active === 'cps32' ? ' ' + CPS32_PROVENANCE.archivedVerification : '');
  $('profile-list').replaceChildren(...api().PROFILES.map(profile => {
    const row = node('tr');
    row.append(node('td',profile.id.toUpperCase() + ' · ' + profile.name), node('td',profile.added.join(' ')), node('td',String(profile.operations.length)));
    return row;
  }));
}

function loadLab(id, update = true) {
  stop();
  lab = arch().labs.find(item => item.id === id) ?? arch().labs[0];
  customMemory = null;
  $('memory-address').value = '';
  $('memory-message').textContent = '';
  $('lesson-title').textContent = lab.title;
  $('lesson-description').textContent = lab.description;
  $('word-size').textContent = arch().bits + ' bits';
  $('register-count').textContent = String(arch().registerCount);
  $('source-file').textContent = lab.id + '.asm';
  $('profile').replaceChildren(...api().PROFILES.map(profile => new Option(profile.id.toUpperCase() + ' · ' + profile.name, profile.id)));
  $('profile').value = lab.profile;
  $('editor').value = draft() ?? lab.source;
  $('program-input').value = lab.input ?? '';
  $('program-input').placeholder = arch().inputHint;
  $('objectives').replaceChildren(...lab.objectives.map(text => node('li',text)));
  $('checkpoints').replaceChildren(...(lab.checkpoints ?? []).map(checkpoint => {
    const item = node('p');
    item.dataset.step = String(checkpoint.step);
    item.append(node('strong','Step ' + checkpoint.step + ' · ' + checkpoint.title + '. '), document.createTextNode(checkpoint.explanation));
    return item;
  }));
  $('answer-feedback').textContent = '';
  $('question-prompt').textContent = lab.question.prompt;
  $('question-choices').replaceChildren(...lab.question.choices.map((text,index) => {
    const label = node('label',null,'answer-option');
    const input = node('input');
    input.type = 'radio';
    input.name = 'answer';
    input.value = String(index);
    label.append(input,node('span',text));
    return label;
  }));
  for (const button of $('lesson-nav').children) button.setAttribute('aria-pressed',String(button.dataset.lab === lab.id));
  if (update) updateUrl();
  assembleCurrent();
}

function switchArchitecture(key, initialLab) {
  active = key;
  for (const value of Object.keys(architectures)) $('mode-' + value).setAttribute('aria-pressed',String(value === key));
  $('lesson-nav').replaceChildren(...arch().labs.map((item,index) => {
    const button = node('button',arch().labLabels[index] || item.title);
    button.title = item.title;
    button.type = 'button';
    button.dataset.lab = item.id;
    button.onclick = () => loadLab(item.id);
    return button;
  }));
  renderReference();
  loadLab(initialLab);
}

function edited() {
  stop();
  dirty = true;
  fault = '';
  inspecting = null;
  $('verification').textContent = '';
  setStatus('Edited · assemble to apply','dirty');
  updateControls();
}

function download(name,text,type) {
  const file = URL.createObjectURL(new Blob([text],{type}));
  const link = node('a');
  link.href = file;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(file),1000);
}

$('assemble').onclick = assembleCurrent;
$('reset').onclick = assembleCurrent;
$('step').onclick = stepCurrent;
$('run').onclick = runCurrent;
$('editor').oninput = () => { saveDraft($('editor').value); edited(); };
$('profile').onchange = edited;
$('program-input').oninput = edited;
$('restore').onclick = () => { saveDraft(null); loadLab(lab.id); };
$('latest').onclick = () => { inspecting = null; renderMachine(); renderTrace(); };
$('mode-lc3').onclick = () => { if (active !== 'lc3') switchArchitecture('lc3'); };
$('mode-cps32').onclick = () => { if (active !== 'cps32') switchArchitecture('cps32'); };
$('download-source').onclick = () => download(lab.id + '.asm',$('editor').value,'text/plain;charset=utf-8');
$('download-trace').onclick = () => {
  if (!machine) return;
  download(lab.id + '-trace.json',JSON.stringify({architecture:arch().name,profile:program.profileId,
    source:program.source,initialAddress:program.origin,finalStep:machine.steps,error:fault || machine.error,states:frames},null,2),'application/json');
};
$('memory-form').onsubmit = event => {
  event.preventDefault();
  const raw = $('memory-address').value;
  try {
    customMemory = raw.trim() ? parseAddress(raw) : null;
    $('memory-message').textContent = '';
    $('memory-message').dataset.error = 'false';
    renderMachine();
  } catch (error) {
    $('memory-message').textContent = asmError(error);
    $('memory-message').dataset.error = 'true';
  }
};
$('question-form').onsubmit = event => {
  event.preventDefault();
  const answer = new FormData(event.currentTarget).get('answer');
  const box = $('answer-feedback');
  if (answer == null) {
    box.dataset.correct = 'false';
    box.textContent = 'Choose an answer first.';
    return;
  }
  const correct = Number(answer) === lab.question.correct;
  box.dataset.correct = String(correct);
  box.textContent = (correct ? 'Correct. ' : 'Try the program again. ') + lab.question.explanation;
};
document.querySelector('a[href="#reference"]').addEventListener('click', () => { $('reference').open = true; });
switchArchitecture(active,initialParams.get('lab'));

