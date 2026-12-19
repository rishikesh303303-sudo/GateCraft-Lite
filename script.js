'use strict';
const NS = 'http://www.w3.org/2000/svg', W = 80, H = 60, GRID = 20, KEY = 'gatecraft.circuit.v1';
// Every component is described once here: inputs, outputs, logic function, palette info.
const B = (name, desc, ins, fn, cat = 'Basic') => ({ name, desc, ins, outs: 1, fn: a => [fn(a)], cat });
const C = (name, short, desc, il, ol, fn, cat) => ({ name, short, desc, il, ol, ins: il.length, outs: ol.length, fn, cat, ic: true });
const edge = (g, clk) => { const r = clk && !g.pc; g.pc = clk; return r; };   // rising-edge detector (own state only)
const qq = g => [g.q, g.q ? 0 : 1];
const DEFS = {
  AND: B('AND', 'Logical AND', 2, a => a[0] & a[1]), OR: B('OR', 'Logical OR', 2, a => a[0] | a[1]),
  NOT: B('NOT', 'Logical NOT', 1, a => a[0] ? 0 : 1), XOR: B('XOR', 'Exclusive OR', 2, a => a[0] ^ a[1]),
  TOGGLE: { name: 'Toggle Input', desc: 'Switch', ins: 0, outs: 1, fn: (a, g) => [g.on], cat: 'Basic' },
  LED: { name: 'LED Output', desc: 'Indicator', ins: 1, outs: 0, fn: () => [], cat: 'Basic' },
  NAND: B('NAND', 'Universal gate (NOT AND)', 2, a => (a[0] & a[1]) ? 0 : 1, 'More gates'),
  NOR: B('NOR', 'Universal gate (NOT OR)', 2, a => (a[0] | a[1]) ? 0 : 1, 'More gates'),
  XNOR: B('XNOR', 'Equivalence (NOT XOR)', 2, a => (a[0] ^ a[1]) ? 0 : 1, 'More gates'),
  BUF: B('Buffer', 'Passes the input through', 1, a => a[0], 'More gates'),
  HADD: C('Half Adder', 'HA', 'Adds two bits', ['A', 'B'], ['S', 'C'], a => [a[0] ^ a[1], a[0] & a[1]], 'Arithmetic'),
  FADD: C('Full Adder', 'FA', 'Adds two bits and carry-in', ['A', 'B', 'Cin'], ['S', 'Cout'], a => { const x = a[0] ^ a[1]; return [x ^ a[2], (a[0] & a[1]) | (x & a[2])]; }, 'Arithmetic'),
  HSUB: C('Half Subtractor', 'HS', 'Computes A - B', ['A', 'B'], ['D', 'Bo'], a => [a[0] ^ a[1], (a[0] ? 0 : 1) & a[1]], 'Arithmetic'),
  FSUB: C('Full Subtractor', 'FS', 'Computes A - B - Bin', ['A', 'B', 'Bin'], ['D', 'Bo'], a => { const x = a[0] ^ a[1]; return [x ^ a[2], ((a[0] ? 0 : 1) & a[1]) | ((x ? 0 : 1) & a[2])]; }, 'Arithmetic'),
  CMP: C('1-bit Comparator', 'CMP', 'Compares A with B', ['A', 'B'], ['A>B', 'A=B', 'A<B'], a => [a[0] & (a[1] ? 0 : 1), a[0] === a[1] ? 1 : 0, (a[0] ? 0 : 1) & a[1]], 'Arithmetic'),
  MUX2: C('MUX 2:1', 'MUX', 'Multiplexer, selects D0 or D1', ['D0', 'D1', 'S'], ['Y'], a => [a[2] ? a[1] : a[0]], 'Plexers'),
  MUX4: C('MUX 4:1', 'MUX4', 'Multiplexer, selects 1 of 4', ['D0', 'D1', 'D2', 'D3', 'S1', 'S0'], ['Y'], a => [a[(a[4] << 1) | a[5]]], 'Plexers'),
  DEMUX: C('DEMUX 1:2', 'DMX', 'Demultiplexer, routes D to Y0 or Y1', ['D', 'S'], ['Y0', 'Y1'], a => [a[1] ? 0 : a[0], a[1] ? a[0] : 0], 'Plexers'),
  DEC: C('Decoder 2:4', 'DEC', 'Decoder, one-hot output', ['A1', 'A0'], ['Y0', 'Y1', 'Y2', 'Y3'], a => { const n = (a[0] << 1) | a[1]; return [0, 1, 2, 3].map(i => +(i === n)); }, 'Plexers'),
  ENC: C('Encoder 4:2', 'ENC', 'Encoder, 4 lines to 2-bit code', ['D0', 'D1', 'D2', 'D3'], ['A1', 'A0'], a => [a[2] | a[3], a[1] | a[3]], 'Plexers'),
  SRL: C('SR Latch', 'SR', 'Set / Reset memory (S=R=1 ignored)', ['S', 'R'], ['Q', 'Qn'], (a, g) => { if (a[0] && !a[1]) g.q = 1; else if (a[1] && !a[0]) g.q = 0; return qq(g); }, 'Memory'),
  DLAT: C('D Latch', 'DL', 'Follows D while EN = 1', ['D', 'EN'], ['Q', 'Qn'], (a, g) => { if (a[1]) g.q = a[0]; return qq(g); }, 'Memory'),
  DFF: C('D Flip-Flop', 'DFF', 'Copies D on rising clock edge', ['D', 'CLK'], ['Q', 'Qn'], (a, g) => { if (edge(g, a[1])) g.q = a[0]; return qq(g); }, 'Memory'),
  JKFF: C('JK Flip-Flop', 'JKFF', 'Set, reset, hold or toggle on clock edge', ['J', 'K', 'CLK'], ['Q', 'Qn'], (a, g) => { if (edge(g, a[2])) g.q = (a[0] && a[1]) ? 1 - g.q : a[0] ? 1 : a[1] ? 0 : g.q; return qq(g); }, 'Memory'),
  TFF: C('T Flip-Flop', 'TFF', 'Toggles on clock edge when T = 1', ['T', 'CLK'], ['Q', 'Qn'], (a, g) => { if (edge(g, a[1]) && a[0]) g.q ^= 1; return qq(g); }, 'Memory'),
  CLOCK: { name: 'Clock Pulse', desc: 'Clock generator', ins: 0, outs: 1, fn: () => [(state.tick >> 1) & 1], cat: 'Source' }
};
/*END*/
const INPUTS = {}; for (const k in DEFS) INPUTS[k] = DEFS[k].ins;
const dims = t => { const d = DEFS[t], n = Math.max(d.ins, d.outs, 2); return { w: d.ic ? 100 : 80, h: d.ic ? 20 * (n + 1) : 60 }; };
const initOuts = g => { const d = DEFS[g.type]; return g.type === 'TOGGLE' ? [g.on] : d.cat === 'Memory' ? qq(g) : Array(d.outs).fill(0); };
const state = { gates: new Map(), wires: new Map(), nextId: 1, selectedId: null, running: false, tick: 0, speed: 5, wiring: null };
let timer = null, drag = null, undoStack = [], redoStack = [], hist = { a: [], b: [] };
const $ = id => document.getElementById(id);
const snap = v => Math.round(v / GRID) * GRID;
function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

/* ---------- graph model ---------- */
function newId(prefix) { return prefix + state.nextId++; }
function addGate(type, x, y, opts = {}) {
  let n = 1; state.gates.forEach(g => { if (g.type === type && g.n >= n) n = g.n + 1; });
  const g = { id: opts.id || newId('g'), type, x: snap(x), y: snap(y), on: opts.on ? 1 : 0, n: opts.n || n, q: opts.q ? 1 : 0, pc: 0, outs: [] };
  g.outs = initOuts(g);
  state.gates.set(g.id, g); return g;
}
function addWire(from, to, idx, id, fp = 0) {
  if (!state.gates.has(from) || !state.gates.has(to)) return null;
  for (const [wid, w] of state.wires) if (w.to === to && w.idx === idx) state.wires.delete(wid); // one wire per input pin
  const w = { id: id || newId('w'), from, fp, to, idx, value: state.gates.get(from).outs[fp] | 0 };
  state.wires.set(w.id, w); return w;
}
function deleteWire(id) { state.wires.delete(id); }
function deleteGate(id) { // also removes every attached wire: no dangling references
  for (const [wid, w] of state.wires) if (w.from === id || w.to === id) state.wires.delete(wid);
  state.gates.delete(id);
  if (state.selectedId === id) state.selectedId = null;
  if (state.wiring && state.wiring.from === id) state.wiring = null;
}
const label = g => g.type === 'TOGGLE' ? 'IN' + g.n : g.type === 'LED' ? 'LED' + g.n : g.type === 'CLOCK' ? 'CLK' + g.n : (DEFS[g.type].short || g.type);
function pinPos(g, kind, i = 0) {
  const d = DEFS[g.type], { w, h } = dims(g.type);
  return kind === 'out' ? { x: g.x + w, y: g.y + h * (i + 1) / (d.outs + 1) } : { x: g.x, y: g.y + h * (i + 1) / (d.ins + 1) };
}
function inVal(g, i) { for (const w of state.wires.values()) if (w.to === g.id && w.idx === i) return w.value; return 0; }

/* ---------- simulation ---------- */
function evaluateGate(type, a, g) { return DEFS[type].fn(a, g).map(v => v ? 1 : 0); } // returns an array of output bits
function syncWires() { state.wires.forEach(w => { w.value = state.gates.get(w.from).outs[w.fp] | 0; }); }
function stepSimulation() {
  state.tick++;
  const next = new Map();                       // buffer: every gate reads OLD wire values...
  state.gates.forEach(g => next.set(g.id, evaluateGate(g.type, Array.from({ length: INPUTS[g.type] }, (_, i) => inVal(g, i)), g)));
  next.forEach((v, id) => { state.gates.get(id).outs = v; }); // ...and only then outputs are published
  syncWires(); record(); render();
}
function play() { if (state.running) return; state.running = true; timer = setInterval(stepSimulation, 1000 / state.speed); render(); }
function pause() { state.running = false; clearInterval(timer); timer = null; render(); }
function resetSim() {
  state.tick = 0; hist = { a: [], b: [] };
  state.gates.forEach(g => { g.q = 0; g.pc = 0; g.outs = initOuts(g); }); syncWires(); render();
}

/* ---------- history, persistence ---------- */
function serialize() {
  return { version: 1, nextId: state.nextId,
    gates: [...state.gates.values()].map(({ id, type, x, y, on, n, q }) => ({ id, type, x, y, on, n, q })),
    wires: [...state.wires.values()].map(({ id, from, fp, to, idx }) => ({ id, from, fp, to, idx })) };
}
function restore(d) {
  if (!d || !Array.isArray(d.gates) || !Array.isArray(d.wires)) throw new Error('Invalid circuit file');
  state.gates.clear(); state.wires.clear(); state.selectedId = null; state.wiring = null;
  let max = 0; const num = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0;
  d.gates.forEach(g => { if (INPUTS[g.type] === undefined) return; addGate(g.type, +g.x || 0, +g.y || 0, g); max = Math.max(max, num(g.id)); });
  d.wires.forEach(w => { addWire(w.from, w.to, w.idx, w.id, w.fp | 0); max = Math.max(max, num(w.id)); });
  state.nextId = Math.max(max + 1, +d.nextId || 1);   // imported ids can never clash with new ones
  syncWires();
}
function pushUndo() { undoStack.push(JSON.stringify(serialize())); if (undoStack.length > 100) undoStack.shift(); redoStack = []; }
function undo() { if (!undoStack.length) return; redoStack.push(JSON.stringify(serialize())); restore(JSON.parse(undoStack.pop())); commit(); }
function redo() { if (!redoStack.length) return; undoStack.push(JSON.stringify(serialize())); restore(JSON.parse(redoStack.pop())); commit(); }
function commit() { saveToLocalStorage(); render(); }
function change(fn) { pushUndo(); fn(); syncWires(); commit(); }
function saveToLocalStorage() {
  try { localStorage.setItem(KEY, JSON.stringify(serialize())); $('save-text').textContent = 'Auto-saved ' + new Date().toLocaleTimeString([], { hour12: false }); $('save-badge').classList.add('ok'); }
  catch (e) { $('save-text').textContent = 'Save failed'; $('save-badge').classList.remove('ok'); }
}
function loadFromLocalStorage() {
  try { const s = localStorage.getItem(KEY); if (!s) return false; restore(JSON.parse(s)); return state.gates.size > 0; } catch (e) { return false; }
}
function exportJSON() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(serialize(), null, 2)], { type: 'application/json' }));
  a.download = 'gatecraft-circuit.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
function importJSON(file) {
  const r = new FileReader();
  r.onload = () => { try { const d = JSON.parse(r.result); pushUndo(); restore(d); resetSim(); commit(); tip('Imported ' + file.name); } catch (e) { tip('⚠ Import failed: ' + e.message); } };
  r.readAsText(file);
}

/* ---------- presets ---------- */
function loadPreset(name) {
  change(() => {
    state.gates.clear(); state.wires.clear(); state.selectedId = null;
    const G = (t, x, y, on) => addGate(t, x, y, { on }).id, L = (f, t, i = 0) => addWire(f, t, i);
    if (name === 'sr') {
      const R = G('TOGGLE', 100, 160, 0), S = G('TOGGLE', 100, 380, 1), o1 = G('OR', 340, 160), n1 = G('NOT', 480, 160), q = G('LED', 640, 160),
        o2 = G('OR', 340, 380), n2 = G('NOT', 480, 380), qb = G('LED', 640, 380);
      L(R, o1, 0); L(n2, o1, 1); L(o1, n1); L(n1, q); L(n1, o2, 1); L(S, o2, 0); L(o2, n2); L(n2, qb);
    } else if (name === 'half') {
      const a = G('TOGGLE', 100, 160, 1), b = G('TOGGLE', 100, 320, 1), x = G('XOR', 340, 160), n = G('AND', 340, 320), s = G('LED', 560, 160), c = G('LED', 560, 320);
      L(a, x, 0); L(b, x, 1); L(a, n, 0); L(b, n, 1); L(x, s); L(n, c);
    } else if (name === 'full') {
      const A = G('TOGGLE', 100, 120, 1), Bb = G('TOGGLE', 100, 240, 1), Ci = G('TOGGLE', 100, 380, 1), x1 = G('XOR', 280, 160), x2 = G('XOR', 480, 240),
        a1 = G('AND', 280, 300), a2 = G('AND', 480, 380), o = G('OR', 640, 340), sum = G('LED', 680, 240), cout = G('LED', 800, 340);
      L(A, x1, 0); L(Bb, x1, 1); L(A, a1, 0); L(Bb, a1, 1); L(x1, x2, 0); L(Ci, x2, 1); L(x1, a2, 0); L(Ci, a2, 1); L(x2, sum); L(a1, o, 0); L(a2, o, 1); L(o, cout);
    } else if (name === 'clock') {
      const c = G('CLOCK', 120, 200), n = G('NOT', 320, 280), l1 = G('LED', 520, 200), l2 = G('LED', 520, 280);
      L(c, l1); L(c, n); L(n, l2);
    }
  });
  resetSim();
}
function demo() {
  const a = addGate('TOGGLE', 160, 160, { on: 1 }), b = addGate('TOGGLE', 160, 280, { on: 0 }), and = addGate('AND', 400, 200), led = addGate('LED', 640, 200);
  addWire(a.id, and.id, 0); addWire(b.id, and.id, 1); addWire(and.id, led.id, 0); state.selectedId = and.id; syncWires();
}

/* ---------- rendering ---------- */
const gl = $('gates-layer'), wl = $('wires-layer'), svg = $('workspace');
function render() {
  gl.textContent = ''; wl.textContent = '';
  state.wires.forEach(w => {
    const f = state.gates.get(w.from), t = state.gates.get(w.to), p = pinPos(f, 'out', w.fp), q = pinPos(t, 'in', w.idx);
    const dx = Math.max(40, Math.abs(q.x - p.x) / 2), d = `M${p.x} ${p.y}C${p.x + dx} ${p.y} ${q.x - dx} ${q.y} ${q.x} ${q.y}`;
    const grp = el('g', { class: 'wgrp' }, wl);
    el('path', { d, class: 'wire ' + (w.value ? 'high' : 'low') }, grp);
    const hit = el('path', { d, class: 'hit' }, grp);
    hit.addEventListener('click', () => change(() => deleteWire(w.id)));
    hit.addEventListener('pointermove', e => { const h = $('wire-hint'), r = $('stage').getBoundingClientRect(); h.hidden = false; h.style.left = e.clientX - r.left + 12 + 'px'; h.style.top = e.clientY - r.top + 12 + 'px'; });
    hit.addEventListener('pointerleave', () => { $('wire-hint').hidden = true; });
  });
  state.gates.forEach(drawGate);
  svg.classList.toggle('wiring', !!state.wiring);
  updateUI();
}
function drawGate(g) {
  const { w: W, h: H } = dims(g.type);
  const lit = g.type === 'LED' && inVal(g, 0), grp = el('g', { class: 'gate' + (g.type === 'TOGGLE' && g.on ? ' on' : '') + (lit ? ' lit' : ''), transform: `translate(${g.x} ${g.y})` }, gl);
  const line = d => el('path', { d, class: 'lead' }, grp), body = d => el('path', { d, class: 'body' }, grp);
  el('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' }, grp);
  if (g.id === state.selectedId) { el('rect', { x: -6, y: -6, width: W + 12, height: H + 12, rx: 4, class: 'sel' }, grp); [[-6, -6], [W + 6, -6], [-6, H + 6], [W + 6, H + 6]].forEach(([x, y]) => el('rect', { x: x - 3, y: y - 3, width: 6, height: 6, class: 'corner' }, grp)); }
  switch (g.type) {
    case 'AND': line('M0 20H16M0 40H16M62 30H80'); body('M14 8H40A22 22 0 0 1 40 52H14Z'); break;
    case 'OR': line('M0 20H16M0 40H16M66 30H80'); body('M12 8Q44 8 66 30Q44 52 12 52Q26 30 12 8Z'); break;
    case 'XOR': line('M0 20H14M0 40H14M66 30H80'); body('M16 8Q46 8 66 30Q46 52 16 52Q30 30 16 8Z'); line('M8 8Q22 30 8 52'); break;
    case 'NOT': line('M0 30H16M68 30H80'); body('M16 10L58 30L16 50Z'); el('circle', { cx: 63, cy: 30, r: 5, class: 'body' }, grp); break;
    case 'NAND': line('M0 20H16M0 40H16M72 30H80'); body('M14 8H40A22 22 0 0 1 40 52H14Z'); el('circle', { cx: 67, cy: 30, r: 5, class: 'body' }, grp); break;
    case 'NOR': line('M0 20H16M0 40H16M76 30H80'); body('M12 8Q44 8 66 30Q44 52 12 52Q26 30 12 8Z'); el('circle', { cx: 71, cy: 30, r: 5, class: 'body' }, grp); break;
    case 'XNOR': line('M0 20H14M0 40H14M76 30H80'); body('M16 8Q46 8 66 30Q46 52 16 52Q30 30 16 8Z'); line('M8 8Q22 30 8 52'); el('circle', { cx: 71, cy: 30, r: 5, class: 'body' }, grp); break;
    case 'BUF': line('M0 30H16M64 30H80'); body('M16 10L64 30L16 50Z'); break;
    case 'TOGGLE': el('rect', { x: 10, y: 10, width: 60, height: 40, rx: 12, class: 'body' }, grp); el('rect', { x: 18, y: 20, width: 44, height: 20, rx: 10, class: 'pill' }, grp); el('circle', { cx: g.on ? 52 : 28, cy: 30, r: 8, class: 'knob' }, grp); break;
    case 'LED': line('M0 30H24'); el('circle', { cx: 40, cy: 30, r: 16, class: 'led' }, grp); break;
    case 'CLOCK': el('rect', { x: 10, y: 10, width: 60, height: 40, rx: 12, class: 'body' }, grp); el('path', { d: 'M18 40H28V20H42V40H54V20H62', class: 'clk' }, grp); break;
    default: { // IC block with labelled pins
      const d = DEFS[g.type]; body(`M14 6H${W - 14}V${H - 6}H14Z`);
      for (let i = 0; i < d.ins; i++) { const y = H * (i + 1) / (d.ins + 1); line(`M0 ${y}H14`); const t = el('text', { x: 19, y: y + 3, class: 'pl s' }, grp); t.textContent = d.il[i]; }
      for (let i = 0; i < d.outs; i++) { const y = H * (i + 1) / (d.outs + 1); line(`M${W - 14} ${y}H${W}`); const t = el('text', { x: W - 19, y: y + 3, class: 'pl e' }, grp); t.textContent = d.ol[i]; }
    }
  }
  const t = el('text', { x: W / 2, y: H + 18 }, grp); t.textContent = label(g);
  for (let i = 0; i < INPUTS[g.type]; i++) {
    const p = pinPos(g, 'in', i), c = el('circle', { cx: p.x - g.x, cy: p.y - g.y, r: 6, class: 'pin input ' + (inVal(g, i) ? 'high' : 'low') }, grp);
    c.addEventListener('pointerdown', e => { e.stopPropagation(); pinClick(g, 'in', i); });
  }
  for (let i = 0; i < DEFS[g.type].outs; i++) {
    const p = pinPos(g, 'out', i), armed = state.wiring && state.wiring.from === g.id && state.wiring.fp === i;
    const c = el('circle', { cx: p.x - g.x, cy: p.y - g.y, r: 6, class: 'pin output ' + (g.outs[i] ? 'high' : 'low') + (armed ? ' armed' : '') }, grp);
    c.addEventListener('pointerdown', e => { e.stopPropagation(); pinClick(g, 'out', i); });
  }
  grp.addEventListener('pointerdown', e => {
    e.preventDefault(); const r = svg.getBoundingClientRect();
    state.selectedId = g.id; drag = { id: g.id, dx: e.clientX - r.left - g.x, dy: e.clientY - r.top - g.y, moved: false }; render();
  });
}
function updateUI() {
  $('tick-count').textContent = $('s-tick').textContent = state.tick;
  $('s-gates').textContent = state.gates.size; $('s-wires').textContent = state.wires.size;
  $('s-mode').textContent = state.wiring ? 'Wiring' : 'Select';
  $('run-text').textContent = state.running ? 'Running' : 'Paused'; $('run-badge').classList.toggle('on', state.running);
  $('btn-play').classList.toggle('active', state.running); $('btn-pause').disabled = !state.running; $('btn-play').disabled = state.running;
  $('btn-undo').disabled = !undoStack.length; $('btn-redo').disabled = !redoStack.length;
  const g = state.gates.get(state.selectedId); $('props-empty').hidden = !!g; $('props-info').hidden = !g;
  if (g) {
    $('p-id').textContent = g.id; $('p-type').textContent = DEFS[g.type].name; $('p-pos').textContent = `(${g.x}, ${g.y})`;
    const dl = $('p-pins'); dl.textContent = '';
    const row = (k, v) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dd.className = 'v' + v; dl.append(dt, dd); };
    for (let i = 0; i < INPUTS[g.type]; i++) row(DEFS[g.type].il ? DEFS[g.type].il[i] + ':' : INPUTS[g.type] === 1 ? 'Input:' : 'Input ' + 'AB'[i] + ':', inVal(g, i));
    g.outs.forEach((v, i) => row(DEFS[g.type].ol ? DEFS[g.type].ol[i] + ':' : 'Output:', v));
  }
  if (state.wiring) tip('🔌 Now click an input pin to finish the wire. Esc cancels.');
  drawTiming();
}
function tip(msg) { $('s-tip').textContent = msg.startsWith('💡') || msg.startsWith('🔌') || msg.startsWith('⚠') ? msg : '💡 ' + msg; }

/* ---------- timing diagram ---------- */
function record() {
  const src = [...state.gates.values()].find(g => g.type === 'TOGGLE' || g.type === 'CLOCK'), led = [...state.gates.values()].find(g => g.type === 'LED');
  hist.a.push(src ? src.outs[0] : 0); hist.b.push(led ? inVal(led, 0) : 0);
  if (hist.a.length > 40) { hist.a.shift(); hist.b.shift(); }
}
function drawTiming() {
  const c = $('timing-canvas'); if (!c.offsetParent) return;
  c.width = c.clientWidth || 800; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  const src = [...state.gates.values()].find(g => g.type === 'TOGGLE' || g.type === 'CLOCK'), led = [...state.gates.values()].find(g => g.type === 'LED');
  [[hist.a, src ? label(src) : '—', 12, '#14c26f'], [hist.b, led ? label(led) : '—', 54, '#2f7bff']].forEach(([h, name, y, col]) => {
    x.fillStyle = '#27305a'; x.font = '600 13px Segoe UI,sans-serif'; x.fillText(name, 4, y + 18);
    const x0 = 64, sw = (c.width - x0 - 8) / 40; x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath();
    h.forEach((v, i) => { const py = y + (v ? 4 : 28); if (i === 0) x.moveTo(x0, py); else x.lineTo(x0 + i * sw, y + (h[i - 1] ? 4 : 28)); x.lineTo(x0 + i * sw, py); x.lineTo(x0 + (i + 1) * sw, py); });
    x.stroke();
  });
}

/* ---------- interaction ---------- */
function pinClick(g, kind, i) {
  if (kind === 'out') { state.wiring = state.wiring && state.wiring.from === g.id && state.wiring.fp === i ? null : { from: g.id, fp: i }; $('temp-wire').setAttribute('d', ''); render(); return; }
  if (!state.wiring) { tip('Start a wire by clicking an output pin (right side of a gate).'); return; }
  const { from, fp } = state.wiring; state.wiring = null; $('temp-wire').setAttribute('d', '');
  change(() => addWire(from, g.id, i, undefined, fp)); tip('Wire connected. Click it any time to delete it.');
}
function cancelWiring() { state.wiring = null; $('temp-wire').setAttribute('d', ''); tip('Click a component to select it. Press Delete to remove.'); render(); }
function placeFromPalette(type) {
  const s = $('scroll'), n = state.gates.size; let x = s.scrollLeft + 100 + (n * 40) % 360, y = s.scrollTop + 80 + (n * 40) % 280;
  change(() => { state.selectedId = addGate(type, x, y).id; });
}
svg.addEventListener('pointerdown', e => { if (e.target === svg || e.target.closest('#grid-layer')) { state.selectedId = null; if (state.wiring) cancelWiring(); else render(); } });
window.addEventListener('pointermove', e => {
  const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (drag) {
    const g = state.gates.get(drag.id), nx = snap(mx - drag.dx), ny = snap(my - drag.dy);
    if (g && (nx !== g.x || ny !== g.y)) {
      if (!drag.moved) { pushUndo(); drag.moved = true; }
      g.x = Math.max(0, Math.min(1600 - W, nx)); g.y = Math.max(0, Math.min(1000 - H, ny)); render();
    }
  }
  if (state.wiring) {
    const p = pinPos(state.gates.get(state.wiring.from), 'out', state.wiring.fp), dx = Math.max(40, Math.abs(mx - p.x) / 2);
    $('temp-wire').setAttribute('d', `M${p.x} ${p.y}C${p.x + dx} ${p.y} ${mx - dx} ${my} ${mx} ${my}`);
  }
});
window.addEventListener('pointerup', () => {
  if (!drag) return; const g = state.gates.get(drag.id), d = drag; drag = null;
  if (g && !d.moved && g.type === 'TOGGLE') change(() => { g.on ^= 1; g.outs = [g.on]; });   
  else if (d.moved) commit();
});
document.querySelectorAll('.bonus').forEach(b => b.addEventListener('click', () => placeFromPalette(b.dataset.type)));
document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => loadPreset(b.dataset.preset)));
$('btn-play').onclick = play; $('btn-pause').onclick = pause; $('btn-step').onclick = () => { if (!state.running) stepSimulation(); };
$('btn-reset').onclick = resetSim; $('btn-undo').onclick = undo; $('btn-redo').onclick = redo;
$('btn-export').onclick = exportJSON; $('btn-import').onclick = () => $('file-input').click();
$('file-input').onchange = e => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ''; };
$('btn-delete').onclick = () => { if (state.selectedId) change(() => deleteGate(state.selectedId)); };
$('speed').oninput = e => { state.speed = +e.target.value; $('speed-label').textContent = state.speed + ' ticks/sec'; if (state.running) { clearInterval(timer); timer = setInterval(stepSimulation, 1000 / state.speed); } };
$('timing-head').onclick = () => { $('timing-body').hidden = !$('timing-body').hidden; $('timing-arrow').textContent = $('timing-body').hidden ? '⌄' : '⌃'; $('timing').classList.toggle('closed', $('timing-body').hidden); };
/* modal */
const openModal = () => { $('modal').hidden = false; $('m-cancel').focus(); }, closeModal = () => { $('modal').hidden = true; };
$('btn-clear').onclick = $('btn-clear2').onclick = openModal; $('m-cancel').onclick = $('m-x').onclick = closeModal;
$('m-ok').onclick = () => { closeModal(); pause(); change(() => { state.gates.clear(); state.wires.clear(); state.selectedId = null; state.wiring = null; }); resetSim(); };
/* keyboard */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('modal').hidden) closeModal(); else cancelWiring(); return; }
  if (!$('modal').hidden || e.target.type === 'range') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedId) { e.preventDefault(); change(() => deleteGate(state.selectedId)); }
  else if (e.key === ' ') { e.preventDefault(); state.running ? pause() : play(); }
});

/* ---------- palette: search + load more ---------- */
const ICONS = {
  AND: '<path d="M2 16h8M10 4h14a12 12 0 0 1 0 24H10zM36 16h10"/>', OR: '<path d="M2 16h8M8 4q24 0 32 12-8 12-32 12 8-12 0-24zM40 16h6"/>',
  NOT: '<path d="M2 16h8M10 4l24 12-24 12zM42 16h4"/><circle cx="38" cy="16" r="4"/>', XOR: '<path d="M2 16h8M12 4q24 0 32 12-8 12-32 12 8-12 0-24zM5 4q8 12 0 24M44 16h2"/>',
  NAND: '<path d="M2 16h8M10 4h14a12 12 0 0 1 0 24H10zM42 16h4"/><circle cx="39" cy="16" r="3"/>', NOR: '<path d="M2 16h8M8 4q24 0 32 12-8 12-32 12 8-12 0-24zM45 16h3"/><circle cx="42" cy="16" r="3"/>',
  XNOR: '<path d="M2 16h8M12 4q22 0 28 12-6 12-28 12 8-12 0-24zM5 4q8 12 0 24M45 16h3"/><circle cx="42.500" cy="16" r="2.500"/>', BUF: '<path d="M2 16h8M10 4l26 12-26 12zM36 16h10"/>',
  TOGGLE: '<rect x="4" y="8" width="40" height="16" rx="8" class="fillg"/><circle cx="34" cy="16" r="6" fill="#fff"/>', LED: '<circle cx="24" cy="16" r="11" class="fillr"/>',
  CLOCK: '<path d="M4 24h8V8h12v16h12V8h8"/>'
};
const icon = t => ICONS[t] || `<rect x="8" y="3" width="32" height="26" rx="4"/><text x="24" y="20" text-anchor="middle" fill="#3b4a7a" stroke="none" font-size="10" font-weight="700">${DEFS[t].short}</text>`;
let showMore = false;
function buildPalette() {
  const list = $('comp-list'), q = $('search').value.trim().toLowerCase(), first = ['AND', 'OR', 'NOT', 'XOR', 'TOGGLE', 'LED'];
  let keys = Object.keys(DEFS), last = '';
  if (q) keys = keys.filter(k => [k, DEFS[k].name, DEFS[k].desc, DEFS[k].cat, DEFS[k].short || ''].join(' ').toLowerCase().includes(q));
  else keys = keys.filter(k => k !== 'CLOCK' && (showMore || first.includes(k)));
  list.textContent = '';
  keys.forEach(k => {
    const d = DEFS[k];
    if (d.cat !== last && d.cat !== 'Basic') { const h = document.createElement('h4'); h.className = 'cat'; h.textContent = d.cat; list.appendChild(h); }
    last = d.cat;
    const b = document.createElement('button'); b.className = 'comp'; b.title = 'Add ' + d.name; b.dataset.type = k;
    b.innerHTML = `<svg viewBox="0 0 48 32">${icon(k)}</svg><span><b>${d.name}</b><small>${d.desc}</small></span>`;
    b.onclick = () => placeFromPalette(k); list.appendChild(b);
  });
  if (!keys.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'No component matches "' + $('search').value.trim() + '".'; list.appendChild(p); }
  const more = $('btn-more'), extra = Object.keys(DEFS).length - first.length - 1;
  more.hidden = !!q; more.textContent = showMore ? 'Show less ▴' : `Load more (${extra}) ▾`;
}
$('search').oninput = buildPalette;
$('btn-more').onclick = () => { showMore = !showMore; buildPalette(); };

/* ---------- boot ---------- */
buildPalette();
if (!loadFromLocalStorage()) demo();
syncWires(); render(); saveToLocalStorage();