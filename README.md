# GateCraft Lite

**A tick-based digital logic simulator that runs entirely in the browser.** Place gates, wire them together and watch signals propagate, including stateful feedback circuits such as an SR-Latch. Built with vanilla HTML, CSS and JavaScript: no frameworks, no graph libraries, no build step, no backend.

**Live demo:** https://gate-craft-lite.vercel.app/

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Controls](#controls)
- [Component library](#component-library)
- [How the simulation works](#how-the-simulation-works)
- [JSON schema](#json-schema)
- [Answers to the project questions](#answers-to-the-project-questions)
- [Testing checklist](#testing-checklist)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)

## Features

### Required checkpoints

| Checkpoint | Implementation |
|---|---|
| **1. Workspace and wiring** | SVG board on a fixed 20px grid. Place, drag (grid snapping) and delete AND, OR, NOT, XOR, Toggle Input and LED Output. Wire by clicking an output pin, then an input pin. Click a wire to delete it. HIGH and LOW are shown on wires, pins and LEDs in real time. |
| **2. Feedback-safe tick engine** | Double-buffered `stepSimulation()` with Play, Pause, Single-Step, Reset and a 1 to 20 ticks/sec speed slider. No recursion, so feedback loops cannot overflow the call stack. |
| **3. Save, load and presets** | JSON export and import, automatic `localStorage` save, and one-click presets (SR-Latch, Half Adder, Full Adder, Clock demo). |

### Extra features

- **Component search.** A search box filters every gate and block by name, description or category.
- **Load more.** The palette starts with the 6 required components. "Load more" reveals 19 additional ones, grouped by category.
- **Extended component library.** NAND, NOR, XNOR, Buffer, adders, subtractors, comparator, multiplexers, decoder, encoder, latches and flip-flops (see [Component library](#component-library)).
- **Multi-output components.** Blocks have labelled input and output pins, and each wire records which output pin it comes from.
- **Clock Pulse** component, **Undo / Redo** (up to 100 steps) and a live **Timing Diagram**.
- **Zoom and pan.** Zoom the board from 25% to 250% with the mouse wheel, pinch or buttons, with a Fit-to-screen button. Dragging empty space pans the view.
- **Animated signal flow.** HIGH wires show moving dashes. Reduced-motion preferences are respected.
- **Neumorphic UI** with a gradient-mesh background and a light blueprint-style board.

## Getting started

No installation is needed. Open `index.html` in any modern browser, or serve the folder with a static server such as the VS Code Live Server extension.

To deploy, push the files to a GitHub repository and enable **Settings, Pages, Deploy from branch (`main`, root)**.

## Controls

| Action | How |
|---|---|
| Add a component | Click it in the palette |
| Move a component | Drag it (snaps to the grid) |
| Flip a Toggle Input | Click it without dragging |
| Create a wire | Click an output pin, then an input pin. `Esc` cancels |
| Delete a wire | Click the wire |
| Delete a component | Select it, then press `Delete` or use **Delete Selected** |
| Zoom | `Ctrl` + mouse wheel (or trackpad pinch), the `+` / `-` buttons on the board, or the `+` / `-` keys. `0` resets to 100% |
| Fit the board | **Fit** button on the board |
| Pan | Drag empty board space, or use the scroll bars |
| Play / Pause | `Space` |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Y` |

An input pin accepts one wire. Connecting a second wire to the same pin replaces the first.

## Component library

| Category | Components |
|---|---|
| Basic (required) | AND, OR, NOT, XOR, Toggle Input, LED Output |
| More gates | NAND, NOR, XNOR, Buffer |
| Arithmetic | Half Adder, Full Adder, Half Subtractor, Full Subtractor, 1-bit Comparator |
| Plexers | MUX 2:1, MUX 4:1, DEMUX 1:2, Decoder 2:4, Encoder 4:2 |
| Memory | SR Latch, D Latch, D Flip-Flop, JK Flip-Flop, T Flip-Flop |
| Source | Clock Pulse (flips every 2 ticks) |

Every component is defined once in the `DEFS` table in `script.js`: its input and output counts, pin labels, category and a pure logic function. Adding a new component means adding one entry there.

Flip-flops are **edge-triggered**: they sample their data inputs on the rising edge of `CLK` (0 to 1). The SR Latch ignores `S = R = 1`.

## How the simulation works

All state lives in one object:

```js
const state = {
  gates: new Map(),   // id -> { id, type, x, y, on, n, q, pc, outs: [] }
  wires: new Map(),   // id -> { id, from, fp, to, idx, value }
  nextId: 1, selectedId: null, running: false, tick: 0, speed: 5, wiring: null
};
```

- `gate.outs` holds the gate's output bits.
- A wire is a directed edge from output pin `fp` of gate `from` to input pin `idx` of gate `to`.
- `wire.value` is the signal the wire carried at the end of the previous tick. Gates only ever read wires.
- `gate.q` and `gate.pc` are the stored bit and previous clock level of memory components.

Each tick, `stepSimulation()` runs three phases:

1. **Read.** For every gate, `inVal(g, i)` reads the old `wire.value` of each input pin, and `evaluateGate(type, inputs, g)` returns the new output bits into a separate `next` Map.
2. **Publish.** Only after every gate has been evaluated are the values in `next` written to `gate.outs`.
3. **Sync.** `syncWires()` copies each source output onto its wires (`wire.value`), ready for the next tick.

Reading and writing are separate phases, so the result never depends on gate order, and no gate calls another gate. A signal advances one wire per tick.

Memory components keep private state (`gate.q`, `gate.pc`) that only their own logic function touches, so they do not break the double-buffer guarantee.

## JSON schema

Exported files and the `localStorage` entry (key `gatecraft.circuit.v1`) use the same format:

```json
{
  "version": 1,
  "nextId": 8,
  "gates": [
    { "id": "g1", "type": "TOGGLE", "x": 160, "y": 160, "on": 1, "n": 1, "q": 0 },
    { "id": "g3", "type": "AND",    "x": 400, "y": 200, "on": 0, "n": 1, "q": 0 },
    { "id": "g4", "type": "LED",    "x": 640, "y": 200, "on": 0, "n": 1, "q": 0 }
  ],
  "wires": [
    { "id": "w5", "from": "g1", "fp": 0, "to": "g3", "idx": 0 },
    { "id": "w7", "from": "g3", "fp": 0, "to": "g4", "idx": 0 }
  ]
}
```

| Field | Meaning |
|---|---|
| `version` | Schema version, currently `1` |
| `nextId` | Next id counter value |
| `type` | Any key of the `DEFS` table, for example `AND`, `NAND`, `FADD`, `JKFF`, `TOGGLE`, `LED`, `CLOCK` |
| `x`, `y` | Top-left corner in pixels, snapped to the 20px grid |
| `on` | Switch state of a `TOGGLE` (0 or 1), ignored otherwise |
| `n` | Per-type counter used for labels such as `IN1` or `LED2` |
| `q` | Stored bit of memory components, ignored otherwise |
| `from` | Id of the source gate |
| `fp` | Index of the source output pin (0 for single-output gates) |
| `to`, `idx` | Id of the target gate and its input pin index |

Signal values are not stored, they are recomputed after loading. Import rejects files that lack `gates` and `wires` arrays and skips unknown component types. Files without `fp` (older exports) load correctly, since `fp` defaults to 0.

## Answers to the project questions

### Question 01: two ticks of an SR-Latch

The SR-Latch preset is two cross-coupled NOR gates, each built from an `OR` followed by a `NOT`:

- `Q = NOR(R, Qbar)`: `o1 = OR(R, n2)`, then `n1 = NOT(o1)`. `n1` drives the Q LED and the second input of `o2`.
- `Qbar = NOR(S, Q)`: `o2 = OR(S, n1)`, then `n2 = NOT(o2)`. `n2` drives the Qbar LED and the second input of `o1`.

Initial state: `S` is on, `R` is off. After the first `syncWires()`, the only wire carrying 1 is `S -> o2`. All others are 0.

**Tick 1.** The `next` Map is built from the old wire values:

| Gate | Inputs read from old wires | `next` |
|---|---|---|
| o1 | R = 0, n2 = 0 | 0 |
| o2 | S = 1, n1 = 0 | 1 |
| n1 | o1 = 0 | 1 |
| n2 | o2 = 0 | 1 |

`next` is then published to `gate.outs`, and `syncWires()` updates the wires.

**Tick 2.** Every gate reads the wires left by tick 1:

| Gate | Inputs read from old wires | `next` |
|---|---|---|
| o1 | R = 0, n2 = 1 | 1 |
| o2 | S = 1, n1 = 1 | 1 |
| n1 | o1 = 0 (old wire) | 1 |
| n2 | o2 = 1 | 0 |

`n1` still sees the old `o1 -> n1` wire (0), not the `o1 = 1` computed during this same tick. That is exactly what the second buffer guarantees.

Each gate adds one tick of delay, so Q briefly dips to 0 on tick 3 and recovers. By tick 4 the latch settles at **Q = 1, Qbar = 0** and holds that state. Set wins, and releasing `S` keeps the stored value.

**What would break if wire values were updated directly instead of using a second buffer?**

Gates evaluated later in the `state.gates` Map would read values produced earlier in the same tick, while earlier gates would read stale ones. The outcome would depend on insertion order (the order in which gates were placed) rather than on the circuit. The two halves of the latch would behave asymmetrically, propagation delay would vanish for some wires only, and loops such as a NOT gate feeding itself, or the Clock demo, would change behaviour depending on which gate was created first. The double buffer (`next` Map, publish, then `syncWires()`) makes every tick a consistent snapshot.

### Question 02: deleting a gate, and ID clashes after import

**Deleting a gate with 3 wires.** `deleteGate(id)`, called through `change()`, does the following:

1. `pushUndo()` stores a snapshot first, so the deletion can be undone.
2. It loops over `state.wires` and removes every wire where `w.from === id` or `w.to === id`, so all 3 wire objects go, whichever side of the gate they were on.
3. `state.gates.delete(id)` removes the gate.
4. If `state.selectedId === id`, it is set to `null`. A half-drawn wire (`state.wiring`) that started at the gate is cancelled.
5. `syncWires()` refreshes the remaining wire values.
6. `commit()` calls `saveToLocalStorage()`, so the deleted gate is not restored on refresh, then `render()`.

On screen, `render()` empties `#wires-layer` and `#gates-layer` and rebuilds them from `state`. The gate group (body, label, pins, selection outline) and the 3 wire paths (visible path and its wider click target) are simply not drawn again, so no stray SVG nodes remain. The Properties panel returns to its empty state, the Gate and Wire counters in the status bar drop, and any gate that was fed by a deleted wire now reads `0` from `inVal()`, so its input pin turns LOW. No wire is left pointing at a missing gate.

**ID clashes after import.** Gates and wires draw ids from one shared counter: `newId(prefix)` returns `prefix + state.nextId++`. The counter never decreases, so an id is never reused after a delete. In `restore()` (used by import, undo/redo and the `localStorage` load), the numeric part of every imported gate and wire id is scanned for the largest value, and then:

```js
state.nextId = Math.max(max + 1, +d.nextId || 1);
```

The next gate or wire created after an import therefore always receives an id larger than everything already on the board.

## Testing checklist

- [ ] Browser console shows no errors while wiring, deleting, importing and exporting
- [ ] Half Adder with A = 1, B = 1 gives Sum off and Carry on
- [ ] Full Adder with A = B = Cin = 1 gives Sum on and Cout on
- [ ] SR-Latch settles at Q = 1, Qbar = 0 and keeps the state after S returns to 0
- [ ] Deleting a gate removes all its wires
- [ ] Export, clear the board, import: the circuit comes back unchanged
- [ ] A gate placed after an import gets a fresh id
- [ ] Refreshing the page restores the circuit from `localStorage`
- [ ] A D Flip-Flop copies `D` only on the rising clock edge

## Project structure

```
gatecraft-lite/
├── index.html     markup: toolbar, palette, board, panels, modal
├── style.css      neumorphic theme, gradient-mesh background, board styling
├── script.js      component table, state, tick engine, rendering, persistence
├── screenshots/   images used in this README
```

## Known limitations

- The board can zoom by ctrl plus mouse scroll.
- Components are added by clicking the palette, not by dragging from it.
- A wire is drawn as a smooth curve and does not route around other components.
- The timing diagram plots the first source (Toggle or Clock) and the first LED only.
- Each gate adds one tick of delay, so combinational circuits take a few ticks to settle after an input changes.

## Tech

Vanilla HTML5, CSS3 and ES6+. Rendering uses SVG, with Canvas for the timing diagram. Interaction uses Pointer Events. Persistence uses `localStorage` and the File API. There are no external dependencies.
