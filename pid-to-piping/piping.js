// Places the parts of a piping model in space. No page code here. Metres, kilograms, degrees. Z is up.
(function (root) {
'use strict';
const DIR = {forward: [1, 0, 0], backward: [-1, 0, 0], port: [0, 1, 0], starboard: [0, -1, 0], up: [0, 0, 1], down: [0, 0, -1]};
const PIPE_OD = {'12 in': .336, '6 in': .168, '2 in': .063, '1.5 in': .048};
const STEEL = 7850;
// Starting sizes. They are placeholders, not vendor data. weight null = not known; 'pipe' = worked out from the steel volume.
const CATALOG = {
  pipe: {name: 'Pipe piece', class: 'Pipe', added: true, any: {weight: 'pipe'}},
  elbow: {name: 'Elbow', class: 'Elbow', added: true, any: {weight: 'pipe'}, '12 in': {length: .6}, '6 in': {length: .3}, '2 in': {length: .1}},
  bend: {name: 'Bend', class: 'InductionBend', added: true, any: {weight: 'pipe', radius: 3}},
  anchor_forge: {name: 'Anchor forge', class: 'AnchorForge', added: true, any: {length: 1, weight: 1000}},
  tee: {name: 'Tee', class: 'Tee', any: {weight: 'pipe', length: .35}, '2 in': {length: .15}},
  barred_tee: {name: 'Barred tee', class: 'BarredTee', any: {weight: 'pipe', length: .35}},
  ball_valve: {name: 'Ball valve', class: 'BallValve', '12 in': {length: 1, od: 1.2, weight: 5000, stem: [.875, .3], neck: [.4, .35], cog_up: .7}},
  gate_valve: {name: 'Gate valve', class: 'GateValve', '6 in': {length: .4, od: .45, weight: 1000, stem: [.6, .12], neck: [.2, .2], cog_up: .45},
    '2 in': {length: .2, od: .25, weight: 300, stem: [.3, .06], neck: [.1, .1], cog_up: .2}},
  sensor: {name: 'Sensor', class: 'Sensor', '12 in': {length: .25, od: null, weight: 50}, '2 in': {length: .15, od: .1, weight: 20}, any: {length: .15, od: .15, weight: null}},
  vertical_connector: {name: 'Vertical connector', class: 'VerticalConnector', '6 in': {length: 1.2, od: .5, weight: 1200}, '12 in': {length: 1.5, od: .9, weight: null}},
  mqc: {name: 'MQC connector', class: 'MQCCoupling', any: {length: .4, od: .25, weight: 250}},
  mqc_plate: {name: 'MQC plate', class: 'MQCCoupling', any: {length: .4, od: .4, width: 1.1, weight: null}},
  hot_stab: {name: 'Hot stab', class: null, any: {length: .3, od: .12, weight: null}},
};
// Tee outlet by run size, then outlet size: [length from the run centreline, outside diameter]
const OUTLET = {'12 in': {'6 in': [.32, .2], '2 in': [.2, .1], '1.5 in': [.2, .1]}, '6 in': {'6 in': [.175, .168], '2 in': [.175, .1]}, '2 in': {'2 in': [.075, .063]}};

const add = (a, d, l) => a.map((v, i) => v + d[i] * l), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); };
const RAD = Math.PI / 180;
const need = (ok, text) => { if (!ok) throw new Error(text); };

function heading(v, what) { need(DIR[v], `${what}: "${v}" is not a direction. Use ${Object.keys(DIR).join(', ')}.`); return DIR[v]; }

function check(model) {
  need(model && model.format === 'sskm-piping-model', 'This is not a piping model file. The first line should be "format: sskm-piping-model".');
  need(model.version === 1, 'This piping model file has a different version.');
  need(typeof model.name === 'string' && Array.isArray(model.lines) && model.lines.length, 'The file needs a name and at least one line.');
  const seen = new Set();
  const once = id => { need(typeof id === 'string' && id, 'Every line and part needs an id.'); need(!seen.has(id), `The id ${id} is used twice.`); seen.add(id); };
  for (const l of model.lines) {
    once(l.id); need(PIPE_OD[l.size], `${l.id}: pipe size "${l.size}" is not known.`); need(Array.isArray(l.parts) && l.parts.length, `${l.id} has no parts.`);
    for (const q of l.parts) {
      once(q.id); need(Object.hasOwn(CATALOG, q.type), `${q.id}: part type "${q.type}" is not known.`);
      for (const k of ['length', 'od', 'wt', 'weight']) if (q[k] !== undefined && q[k] !== null) need(typeof q[k] === 'number' && isFinite(q[k]) && (k === 'weight' ? q[k] >= 0 : q[k] > 0), `${q.id}: ${k} must be a positive number.`);
      if (q.instrument) once(q.instrument.id);
    }
  }
  need(model.lines.filter(l => !l.from).length === 1, 'The file needs exactly one header, which is a line without "from".');
  return model;
}

// Sizes for a part: the file's own value first, then the starting value.
function sizes(q, size, first) {
  const c = CATALOG[q.type], base = {...(c.any || {}), ...(c[size] || {})}, pod = PIPE_OD[size], own = k => q[k] !== undefined && q[k] !== null;
  need(c.any || c[size], `${q.id}: there is no ${size} ${c.name.toLowerCase()} in the list of parts.`);
  const s = {...base, od: base.od || pod};
  if (q.type === 'pipe') s.length = 1.2 * pod;
  if (q.type === 'anchor_forge') { s.od = pod + 4 * pod / 15; s.outer = {at: 1.1 * pod, length: 1.6 * pod, od: 1.6 * pod, toward: first ? 'FORWARD' : 'BACKWARD'}; }
  if (q.type === 'bend') { s.radius = base.radius * pod; s.length = s.radius * Math.PI / 2; }
  for (const k of ['length', 'od', 'weight']) if (own(k)) s[k] = q[k];
  if (q.type === 'bend' && own('length')) s.radius = s.length * 2 / Math.PI;
  s.wt = own('wt') ? q.wt : s.od / 15;
  return s;
}
const steel = (od, wt, l) => Math.PI * (od - wt) * wt * l * STEEL;

function layLine(line, start, d0, fits) {
  let p = start, d = d0, k = 0; const out = [], fitDirs = [], ports = {};
  line.parts.forEach((q, i) => {
    const s = sizes(q, line.size, i === 0), o = {id: q.id, line: line.id, type: q.type, name: CATALOG[q.type].name, size: line.size, added: !!CATALOG[q.type].added, source: q, s, a: p, dir: d, cyl: []};
    if (q.fit) { fitDirs.push(d); s.length = fits ? Math.max(fits[k], .001) : 0; k++; }
    const L = s.length;
    if (q.type === 'elbow' || q.type === 'bend') {
      const t = heading(q.turn, q.id); need(Math.abs(dot(t, d)) < .001, `${q.id}: the turn must be at 90 degrees to the pipe before it.`);
      const leg = q.type === 'elbow' ? L / 2 : s.radius, c = add(p, d, leg), e = add(c, t, leg);
      o.path = q.type === 'elbow' ? [p, c, e] : Array.from({length: 17}, (_, n) => { const w = n * Math.PI / 32, m = add(p, t, leg); return add(add(m, d, leg * Math.sin(w)), t, -leg * Math.cos(w)); });
      o.roll = roll(d, t); o.cog = o.path.reduce((a, v) => a.map((x, n) => x + v[n] / o.path.length), [0, 0, 0]);
      for (let n = 1; n < o.path.length; n++) o.cyl.push({a: o.path[n - 1], b: o.path[n], od: s.od});
      p = e; d = t; o.b = e;
    } else if (q.type === 'mqc_plate') {
      const w = heading(q.across, q.id), c = add(add(p, d, L / 2), w, q.offset || 0);
      o.cyl.push({a: add(c, w, -s.width / 2), b: add(c, w, s.width / 2), od: s.od}); o.b = add(p, d, L); o.cog = c;
      ports[q.id + '/face'] = {p, d: d.map(v => -v), across: w, off: q.offset || 0, half: s.width / 2}; p = o.b;
    } else {
      const e = add(p, d, L), mid = add(p, d, L / 2); o.b = e; o.cog = mid; o.cyl.push({a: p, b: e, od: s.od});
      if (s.stem) { o.cyl.push({a: mid, b: add(mid, DIR.up, s.stem[0]), od: s.stem[1], stem: true}); o.cog = add(mid, DIR.up, s.cog_up); }
      p = e;
      if (q.type === 'tee' || q.type === 'barred_tee') {
        const os = q.outlet_size || line.size, z = (OUTLET[line.size] || {})[os]; need(z, `${q.id}: there is no ${line.size} x ${os} tee in the list of parts.`);
        const w = q.outlet ? heading(q.outlet, q.id) : [0, -Math.sin((q.roll || 0) * RAD), Math.cos((q.roll || 0) * RAD)];
        need(Math.abs(dot(w, d)) < .001, `${q.id}: the outlet must be at 90 degrees to the run.`);
        const t = add(mid, w, z[0]); o.outlet = {length: z[0], od: z[1], wt: z[1] / 15, size: os, dir: w}; o.cyl.push({a: mid, b: t, od: z[1]});
        o.roll = q.roll !== undefined ? q.roll : roll(d, w);
        const run = steel(s.od, s.wt, L), br = steel(z[1], z[1] / 15, Math.max(0, z[0] - s.od / 2)); o.steel = run + br; o.cog = add(mid, w, br * (z[0] + s.od / 2) / 2 / (run + br));
        if (q.leave_by === 'outlet') { ports[q.id + '/end'] = {p: e, d}; p = t; d = w; } else ports[q.id + '/outlet'] = {p: t, d: w};
        if (q.instrument) {
          const c = CATALOG.sensor.any, f = add(t, w, c.length);
          out.push(o); out.push({id: q.instrument.id, line: line.id, type: 'sensor', name: 'Sensor', size: os, added: false, on: q.id, source: q.instrument, s: {...c, wt: c.od / 15, ...(q.instrument.weight ? {weight: q.instrument.weight} : {})}, a: t, b: f, dir: w, cog: add(t, w, c.length / 2), cyl: [{a: t, b: f, od: c.od}]});
          return;
        }
      }
    }
    out.push(o);
  });
  return {parts: out, end: p, dir: d, fitDirs, ports};
}

// Elbow roll as used in the tables: 0 is the upward side of the incoming pipe, right-handed about the flow.
function roll(d, t) {
  const r = Math.abs(d[2]) > .999 ? [-Math.sign(d[2]), 0, 0] : unit(sub([0, 0, 1], d.map(v => v * d[2])));
  const a = Math.round(Math.atan2(dot(cross(d, r), t), dot(r, t)) / RAD * 1000) / 1000 + 0; return a === -180 ? 180 : a;
}

function layout(model) {
  check(model);
  const problems = [], parts = [], ports = {}, header = model.lines.find(l => !l.from), d0 = heading(header.direction || 'forward', header.id);
  const trial = layLine(header, [0, 0, 0], d0), start = [0, 0, -trial.end[2]];
  let todo = model.lines.filter(l => l !== header);
  const done = r => { parts.push(...r.parts); Object.assign(ports, r.ports); };
  done(layLine(header, start, d0));
  const ref = v => /\//.test(v) ? v : v + '/outlet';
  while (todo.length) {
    const next = todo.filter(l => ports[ref(l.from)] && (!l.to || ports[l.to]));
    if (!next.length) { problems.push(`Not placed, because the place they join was not found: ${todo.map(l => l.id).join(', ')}.`); break; }
    for (const l of next) {
      const from = ports[ref(l.from)]; let r = layLine(l, from.p, from.d);
      need(!r.fitDirs.length || l.to, `${l.id}: a pipe with "fit" needs a "to" on the line.`);
      if (l.to) {
        const to = ports[l.to], gap = sub(to.p, r.end), fits = r.fitDirs.map(d => dot(gap, d));
        const short = fits.findIndex(v => v < .001); if (short >= 0) problems.push(`${l.id}: no room for ${l.parts.filter(q => q.fit)[short].id}. It is short by ${(-fits[short]).toFixed(3)} m.`);
        r = layLine(l, from.p, from.d, fits); let rest = sub(to.p, r.end);
        if (to.across) { const side = -dot(rest, to.across); if (Math.abs(side - to.off) > to.half) problems.push(`${l.id} misses the plate.`); rest = sub(rest, to.across.map(v => v * dot(rest, to.across))); }
        if (len(rest) > .001 && short < 0) problems.push(`${l.id} does not meet ${l.to.split('/')[0]}. The gap is ${len(rest).toFixed(3)} m.`);
        if (dot(r.dir, to.d) > -.999) problems.push(`${l.id} meets ${l.to.split('/')[0]} at the wrong angle.`);
      }
      done(r);
    }
    todo = todo.filter(l => !next.includes(l));
  }
  for (const o of parts) {
    const own = typeof o.source.weight === 'number';
    o.weight = o.s.weight === 'pipe' ? (o.steel || steel(o.s.od, o.s.wt, o.s.length)) : o.s.weight;
    o.weight_from = own ? 'entered' : o.s.weight === 'pipe' ? 'worked out' : o.s.weight === null ? 'missing' : 'starting value';
  }
  const known = parts.filter(o => o.weight !== null), total = known.reduce((a, o) => a + o.weight, 0), cog = [0, 1, 2].map(i => known.reduce((a, o) => a + o.weight * o.cog[i], 0) / total);
  return {name: model.name, parts, problems, total, cog, missing: parts.filter(o => o.weight === null).map(o => o.id), actuators: parts.filter(o => o.source.actuator === 'electrical').map(o => o.id), gaps: gaps(parts, model)};
}

// Smallest clear distances between parts that are not close neighbours along the pipe.
function gaps(parts, model) {
  const at = new Map(parts.map((o, i) => [o.id, i])), near = parts.map(() => new Set()), join = (a, b) => { if (a !== undefined && b !== undefined) { near[a].add(b); near[b].add(a); } };
  for (const l of model.lines) {
    const ids = l.parts.map(q => at.get(q.id)); ids.forEach((v, i) => i && join(ids[i - 1], v)); l.parts.forEach(q => q.instrument && join(at.get(q.id), at.get(q.instrument.id)));
    if (l.from) join(at.get(l.from.split('/')[0]), ids[0]); if (l.to) join(at.get(l.to.split('/')[0]), ids[ids.length - 1]);
  }
  const within = i => { let s = new Set([i]); for (let n = 0; n < 3; n++) for (const v of [...s]) near[v].forEach(w => s.add(w)); return s; };
  const box = parts.map(o => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const c of o.cyl) for (const p of [c.a, c.b]) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k] - c.od / 2); b[k] = Math.max(b[k], p[k] + c.od / 2); } return [a, b]; });
  const out = [], LIMIT = .5;
  parts.forEach((o, i) => { const skip = within(i); for (let j = i + 1; j < parts.length; j++) {
    if (skip.has(j) || len([0, 1, 2].map(k => Math.max(0, box[i][0][k] - box[j][1][k], box[j][0][k] - box[i][1][k]))) > LIMIT) continue;
    let g = 9; for (const a of o.cyl) for (const b of parts[j].cyl) g = Math.min(g, between(a, b)); if (g < LIMIT) out.push({gap: g, a: o.id, b: parts[j].id});
  } });
  return out.sort((a, b) => a.gap - b.gap);
}
function frame(c) { if (c.f) return c.f; const v = sub(c.b, c.a), l = len(v), d = unit(v), u = unit(cross(d, Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), w = cross(d, u), P = [], n = Math.max(4, Math.ceil(l / .05));
  for (let i = 0; i <= n; i++) for (const r of i % n ? [1] : [1, .5, 0]) for (let k = 0; k < (r ? 24 : 1); k++) { const t = k * Math.PI / 12, x = r * c.od / 2; P.push(c.a.map((q, m) => q + d[m] * l * i / n + x * (Math.cos(t) * u[m] + Math.sin(t) * w[m]))); }
  Object.defineProperty(c, 'f', {value: {l, d, P}, enumerable: false}); return c.f; }
function between(a, b) { const one = (x, y) => { const f = frame(y), g = frame(x); let m = 9; for (const p of g.P) { const r = sub(p, y.a), t = dot(r, f.d), h = Math.sqrt(Math.max(0, dot(r, r) - t * t)); m = Math.min(m, Math.hypot(Math.max(0, -t, t - f.l), Math.max(0, h - y.od / 2))); } return m; }; return Math.min(one(a, b), one(b, a)); }

// Tables in the layout of the P&ID reader workbook.
const HEAD = ['Sequence_no', 'ComponentType', 'ComponentID', 'Weight_kg', 'HeaderLength_m', 'HeaderOD_m', 'HeaderWT_m', 'COGXfromStart_m', 'RollAngle_deg', 'Outer Pipe Junction X (m)', 'Outer Pipe Length (m)', 'Outer Pipe Direction', 'Outer Pipe OD (m)', 'Outer Pipe  WT  (m)', 'Bend_Tangent (m)', 'Bend Angle (deg)', 'TEE Branch Length (m)', 'TEE Branch OD (m)', 'Tee Branch WT (m)', 'TransLength (m)', 'TransOD (m)', 'TransWT (m)', ' Stem OD (m)', ' Stem WT (m)', 'COG Z (m)'];
const BRANCH = ['Sequence_no', 'JunctionComponentID', 'Component  Type', 'Component ID', 'Component Weight (kg)', 'Component Header Length (m)', 'Component Header OD (m)', 'Component Header WT  (m)', 'Component COG X from Start (m)', 'RollAngle', ...HEAD.slice(14)];
const KIND = {pipe: 'Pipe Piece', elbow: 'Elbow', bend: 'Induction Bend', anchor_forge: 'Anchor Forge', tee: 'TEE', barred_tee: 'TEE', ball_valve: 'Valve', gate_valve: 'Valve', sensor: 'Sensor'};
function tables(model, made = layout(model)) {
  const N = '-NA-', r = v => Math.round(v * 1e6) / 1e6, by = new Map(made.parts.map(o => [o.id, o])), header = model.lines.find(l => !l.from), out = {}, reg = [['Line_ID', 'Line_Type', 'Input_Sheet', 'Parent_Line_ID', 'Junction_Component_ID', 'Junction_Port', 'Active']];
  const row = (q, i, head, line) => {
    const o = by.get(q.id); if (!o) return null; const s = o.s, turn = q.type === 'elbow' || q.type === 'bend', tee = o.outlet, calc = o.s.weight === 'pipe';
    const first = [i + 1, ...(head ? [] : [i ? '' : (line.from || '').split('/')[0]]), KIND[q.type] || 'Connector', q.id, calc ? 'Calculate' : s.weight === null ? '' : s.weight, r(s.length), r(s.od), r(s.wt), calc ? 'Default' : r(s.length / 2), turn || tee ? o.roll : 0];
    const f = s.outer, outer = head ? f ? [r(f.at), r(f.length), f.toward, r(f.od), r(f.od / 15)] : [N, N, N, N, N] : [];
    return [...first, ...outer, q.type === 'elbow' ? 0 : q.type === 'bend' ? r(s.radius) : N, turn ? 90 : 0, ...(tee ? [r(tee.length), r(tee.od), r(tee.wt)] : [N, N, N]), ...(s.neck ? [r(s.neck[0]), r(s.neck[1]), r(s.neck[1] / 15), r(s.stem[1]), r(s.stem[1] / 15)] : [N, N, N, N, N]), s.cog_up !== undefined ? s.cog_up : calc ? N : 0];
  };
  let n = 0; for (const l of [header, ...model.lines.filter(x => x !== header)]) {
    const head = l === header, sheet = head ? 'Input_Header' : 'Input_Branch' + ++n, f = (l.from || '').split('/')[0], parent = head ? '' : model.lines.find(x => x.parts.some(q => q.id === f)).id;
    reg.push([l.id, head ? 'Header' : 'Branch', sheet, parent, f, head ? '' : 'BRANCH_OUTLET', 'True']);
    out[sheet] = [head ? HEAD : BRANCH, ...l.parts.map((q, i) => row(q, i, head, l)).filter(Boolean)];
  }
  return {LineRegister: reg, ...out};
}

// A made-up example, so the page works without a file.
const EXAMPLE = {format: 'sskm-piping-model', version: 1, name: 'Example', note: 'Made-up example', lines: [
  {id: 'HEADER', size: '12 in', parts: [{id: 'FORGE-1', type: 'anchor_forge'}, {id: 'PIPE-H1', type: 'pipe'}, {id: 'TEE-1', type: 'barred_tee', outlet_size: '6 in', roll: 45}, {id: 'PIPE-H2', type: 'pipe'}, {id: 'VALVE-H1', type: 'ball_valve'}, {id: 'PIPE-H3', type: 'pipe'}, {id: 'TEE-2', type: 'tee', outlet_size: '2 in', roll: 0}, {id: 'PIPE-H4', type: 'pipe'}, {id: 'FORGE-2', type: 'anchor_forge'}]},
  {id: 'BRANCH-6IN', size: '6 in', from: 'TEE-1', parts: [{id: 'PIPE-A1', type: 'pipe', length: .5}, {id: 'ELBOW-A1', type: 'elbow', turn: 'backward'}, {id: 'PIPE-A2', type: 'pipe'}, {id: 'VALVE-A1', type: 'gate_valve'}, {id: 'PIPE-A3', type: 'pipe'}, {id: 'ELBOW-A2', type: 'elbow', turn: 'up'}, {id: 'PIPE-A4', type: 'pipe', length: .5}, {id: 'CONNECTOR-A', type: 'vertical_connector'}]},
  {id: 'BRANCH-2IN', size: '2 in', from: 'TEE-2', parts: [{id: 'PIPE-B1', type: 'pipe', length: .5}, {id: 'ELBOW-B1', type: 'elbow', turn: 'port'}, {id: 'PIPE-B2', type: 'pipe'}, {id: 'VALVE-B1', type: 'gate_valve'}, {id: 'PIPE-B3', type: 'pipe'}, {id: 'CONNECTOR-B', type: 'mqc'}]}]};

const api = {layout, tables, check, sizes, roll, CATALOG, PIPE_OD, OUTLET, EXAMPLE, DIR};
if (typeof module !== 'undefined') module.exports = api; else root.sskmPiping = api;
})(this);
