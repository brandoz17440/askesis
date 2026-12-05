/* Askesis: training program builder and log. Data stays in this browser. */
(function () {
"use strict";
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
function h(tag, attrs) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (let i = 2; i < arguments.length; i++) {
    const kids = [arguments[i]].flat(Infinity);
    for (const k of kids) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  }
  return e;
}
const pad = n => String(n).padStart(2, "0");
const isISO = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
function dnum(s) { const a = s.split("-").map(Number); return Math.round(Date.UTC(a[0], a[1] - 1, a[2]) / 864e5); }
function fromNum(n) { const d = new Date(n * 864e5); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
function todayISO() { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
const addDays = (s, n) => fromNum(dnum(s) + n);
function fmt(s, o) { if (!isISO(s)) return ""; return new Date(dnum(s) * 864e5).toLocaleDateString(undefined, Object.assign({ weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }, o || {})); }
const fmtShort = s => fmt(s, { weekday: undefined });
const fmtLong = s => fmt(s, { weekday: "long", month: "long" });
const dow = s => new Date(dnum(s) * 864e5).getUTCDay();
function parseTime(v) {
  if (v == null) return null; v = String(v).trim(); if (!v) return null;
  const p = v.split(/[:.]/).map(Number); if (p.some(isNaN)) return null;
  if (p.length === 1) return p[0];
  if (p.length === 2) return p[0] + p[1] / 60;
  return p[0] * 60 + p[1] + p[2] / 60;
}
function fmtMin(m) { if (m == null || !isFinite(m)) return ""; const t = Math.round(m * 60), hh = Math.floor(t / 3600), mm = Math.floor(t % 3600 / 60), ss = t % 60; return hh ? hh + ":" + pad(mm) + ":" + pad(ss) : mm + ":" + pad(ss); }
const num = v => { const x = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isNaN(x) ? null : x; };
const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
const clone = x => JSON.parse(JSON.stringify(x));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const plural = (n, w, p) => n + " " + (n === 1 ? w : (p || w + "s"));
const normT = v => String(v || "").replace(/\s+/g, " ").trim();

/* ---------------- storage: one JSON document in this browser ---------------- */
const LSK = "askesis_v1";
const SET0 = { units: "kg", dist: "km", look: { mode: "auto", acc: "verdigris", icon: "phi" }, rest: 90, restMiss: 300, bar: 20, step: 2.5,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25], measures: ["Body weight", "Waist"], away: [] };
const ME0 = { height: "", sex: "", age: "", rhr: "", mhr: "" };
function blankDB() { return { v: 2, prog: null, set: clone(SET0), me: clone(ME0), goals: [], logs: {}, rm: {}, rmsrc: {}, body: {}, moves: {}, extra: {}, own: {}, dates: {} }; }
let DB = blankDB();
function normDB(x) {
  const d = blankDB();
  if (!x || typeof x !== "object") return d;
  if (!(x.v >= 2)) migrate1(x);
  ["logs", "rm", "rmsrc", "body", "moves", "extra", "own", "dates"].forEach(k => { if (x[k] && typeof x[k] === "object") d[k] = x[k]; });
  d.set = Object.assign(clone(SET0), x.set || {});
  d.set.look = Object.assign(clone(SET0.look), (x.set && x.set.look) || {});
  if (!Array.isArray(d.set.away)) d.set.away = [];
  if (!Array.isArray(d.set.measures)) d.set.measures = clone(SET0.measures);
  if (!Array.isArray(d.set.plates)) d.set.plates = clone(SET0.plates);
  d.me = Object.assign(clone(ME0), x.me || {});
  Object.keys(ME0).forEach(k => { d.me[k] = d.me[k] == null ? "" : String(d.me[k]); });
  d.goals = Array.isArray(x.goals) ? x.goals.filter(g => g && typeof g === "object" && g.kind).map(g => Object.assign({ id: uid() }, g)) : [];
  d.prog = x.prog ? normProg(x.prog) : null;
  return d;
}
// version 1 kept swim, row and ski erg distances in km or mi; version 2 keeps them in m (yd for swims in miles)
function migrate1(x) {
  const mi = !!(x.set && x.set.dist === "mi"), fine = sp => sp === "swim" || sp === "row" || sp === "ski";
  const f = sp => sp === "swim" ? (mi ? 1760 : 1000) : (mi ? 1609.344 : 1000);
  const scale = (s, k) => String(s == null ? "" : s).split(",").map(p => { const n = num(p); return n == null ? p.trim() : String(Math.round(n * k)); }).join(", ");
  const day = d => { if (d && Array.isArray(d.sessions)) d.sessions.forEach(s => (s && s.items || []).forEach(it => { if (it && it.type === "cardio" && !it.sport) { it.sport = guessSport(it.name); if (fine(it.sport) && it.dist) it.dist = scale(it.dist, f(it.sport)); } })); };
  if (x.prog && Array.isArray(x.prog.phases)) x.prog.phases.forEach(ph => { (ph.days || []).forEach(day); Object.values(ph.over || {}).forEach(m => Object.values(m || {}).forEach(day)); });
  Object.values(x.dates || {}).forEach(day);
  Object.values(x.own || {}).forEach(s => day({ sessions: [s] }));
  Object.values(x.logs || {}).forEach(l => Object.values((l && l.v) || {}).forEach(o => {
    if (!o || !o.cardio || o.sport) return;
    o.sport = guessSport(o.name);
    if (fine(o.sport) && num(o.dist) != null) o.dist = String(Math.round(num(o.dist) * f(o.sport)));
  }));
  x.v = 2;
}
let saveT = 0, storeOK = true;
function load() {
  try { const raw = localStorage.getItem(LSK); DB = normDB(raw ? JSON.parse(raw) : null); } catch (e) { DB = blankDB(); storeOK = false; }
}
function saveNow() {
  clearTimeout(saveT);
  try { localStorage.setItem(LSK, JSON.stringify(DB)); storeOK = true; } catch (e) { storeOK = false; toast("This browser couldn't save. Export a backup from Setup now."); }
}
const save = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 250); };
window.addEventListener("pagehide", saveNow);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveNow(); });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
const U = () => DB.set.units === "lb" ? "lb" : "kg";
const DU = () => DB.set.dist === "mi" ? "mi" : "km";

/* ---------------- program model ----------------
   prog = { id, name, note, start, loop, phases: [phase] }
   phase = { id, name, len (days per cycle), reps (cycles), days: [day], over: { cycle: { day index: day } } }
   day = { rest, label, sessions: [session] }; session = { id, title, type, notes, items: [item] }
   Item fields that take one value per cycle accept a list: "8, 9, 10" means cycle 1 = 8, cycle 2 = 9, cycle 3 on = 10. */
const TYPES = [["strength", "S", "Strength"], ["run", "R", "Run"], ["ruck", "P", "Ruck / pack"], ["swim", "W", "Swim"], ["bike", "B", "Bike"], ["cond", "C", "Conditioning"], ["mob", "M", "Mobility"], ["other", "O", "Other"]];
const typeOf = k => TYPES.find(t => t[0] === k) || TYPES[TYPES.length - 1];
/* ---------------- sports ----------------
   Swims log in m (yd when distances are in miles), rows and ski ergs in m, everything else in km or mi. */
const SPORTS = [["run", "Run"], ["ruck", "Ruck"], ["walk", "Walk / hike"], ["swim", "Swim"], ["bike", "Bike"], ["row", "Row"], ["ski", "Ski erg"], ["other", "Other"]];
const sportLabel = k => (SPORTS.find(x => x[0] === k) || SPORTS[SPORTS.length - 1])[1];
function guessSport(n) {
  n = String(n || "").toLowerCase();
  return /swim/.test(n) ? "swim" : /bike|cycl|ride|spin/.test(n) ? "bike" : /ski/.test(n) ? "ski" : /row|erg/.test(n) ? "row" : /ruck|pack|march/.test(n) ? "ruck" : /walk|hike/.test(n) ? "walk" : /run|jog|sprint|interval/.test(n) ? "run" : "other";
}
const SU = sp => sp === "swim" ? (DU() === "mi" ? "yd" : "m") : (sp === "row" || sp === "ski") ? "m" : DU();
const fineUnit = sp => SU(sp) === "m" || SU(sp) === "yd";
const hasLoad = sp => ["run", "ruck", "walk", "other"].indexOf(sp) >= 0;
const fmtD = (sp, d) => d == null ? "" : (fineUnit(sp) ? Math.round(d) : Math.round(d * 100) / 100) + " " + SU(sp);
const rateName = sp => sp === "bike" ? "Speed" : (sp === "row" || sp === "ski") ? "Split" : "Pace";
const rateHigh = sp => sp === "bike";
const rateFmt = (sp, v) => v == null ? "" : sp === "bike" ? (Math.round(v * 10) / 10) + " " + SU(sp) + "/h" : fmtMin(v) + (sp === "swim" ? " /100 " + SU(sp) : (sp === "row" || sp === "ski") ? " /500 m" : " /" + SU(sp));
const rateSub = sp => sp === "bike" ? "Average speed (higher is faster)" : sp === "swim" ? "Pace per 100 " + SU(sp) + " (lower is faster)" : (sp === "row" || sp === "ski") ? "Split per 500 m (lower is faster)" : "Pace per " + SU(sp) + " (lower is faster)";
// pace, speed or split from a distance (in the sport's unit) and a time in minutes
function rateOf(sp, d, t) {
  if (!(d > 0) || !(t > 0)) return null;
  if (sp === "bike") return d / (t / 60);
  if (sp === "swim") return t / d * 100;
  if (sp === "row" || sp === "ski") return t / d * 500;
  return t / d;
}
const minDist = sp => sp === "swim" ? 100 : (sp === "row" || sp === "ski") ? 500 : 1;
const cardioName = it => normT(it.name) || sportLabel(it.sport);
/* ---------------- program-wide defaults for lifts (user's call 5 Dec 2026) ----------------
   A new lift takes its sets and reps from these. Progression, deloads, rest and warm-ups follow them live
   unless the lift sets its own (a blank field on the lift means "program default"). */
const PDEF0 = { sets: "3", reps: "8", rule: "none", inc: "", dlN: "3", dlPct: "10", wu: "", rest: "", restMiss: "" };
const LKEYS = ["rule", "inc", "dlN", "dlPct", "wu", "rest", "restMiss"];
const pdef = () => (DB.prog && DB.prog.def) || PDEF0;
function liftCfg(it) {
  const d = pdef(), o = Object.assign({}, it);
  LKEYS.forEach(k => { if (o[k] == null || o[k] === "") o[k] = d[k] == null ? "" : d[k]; });
  if (["none", "linear", "double"].indexOf(o.rule) < 0) o.rule = "none";
  return o;
}
const ITEM_TYPES = [["lift", "Lift (sets and reps)"], ["cardio", "Cardio: run, swim, bike, row"], ["list", "Circuit or exercise list"], ["fields", "Things to log"], ["ticks", "Tick boxes"], ["note", "Note"]];
function newItem(type) {
  const id = uid();
  switch (type) {
    case "lift": { const d = pdef(); return { id, type, name: "", sets: d.sets || "3", reps: d.reps || "8", mode: "kg", load: "", rule: "", inc: "", rest: "", restMiss: "", dlN: "", dlPct: "", wu: "", hold: false }; }
    case "cardio": return { id, type, sport: "run", name: "", desc: "", how: "steady", dist: "", time: "", load: "", reps: "", per: "dist", rdist: "", rtime: "", rest: "", pool: "", zone: "", hr: false, rpe: false, hold: false };
    case "list": return { id, type, name: "Circuit", rounds: "3", rest: "", rows: [{ name: "", reps: "", load: "" }], hold: false };
    case "fields": return { id, type, labels: ["Time", "Notes"] };
    case "ticks": return { id, type, label: "Rounds", n: "4", hold: false };
    default: return { id, type: "note", text: "" };
  }
}
const newSession = (title, type) => ({ id: uid(), title: title || "Session", type: type || "strength", notes: "", items: [] });
const restDay = () => ({ rest: true, label: "", sessions: [] });
function normItem(it) {
  const base = newItem(ITEM_TYPES.some(t => t[0] === (it && it.type)) ? it.type : "note");
  const o = Object.assign(base, it || {});
  if (!o.id) o.id = uid();
  if (o.type === "cardio") {
    if (!(it && it.sport) || !SPORTS.some(x => x[0] === o.sport)) o.sport = guessSport(o.name);
    if (o.how !== "int") o.how = "steady";
    if (o.per !== "time") o.per = "dist";
    o.hr = !!o.hr; o.rpe = !!o.rpe;
  }
  if (o.type === "list") o.rows = (Array.isArray(o.rows) ? o.rows : []).map(r => ({ name: String(r.name || ""), reps: String(r.reps || ""), load: String(r.load || "") }));
  if (o.type === "fields") o.labels = (Array.isArray(o.labels) ? o.labels : []).map(String);
  if (o.type === "lift" && ["", "on", "off"].indexOf(o.wu) < 0) o.wu = "";
  if (o.type === "lift" && ["", "none", "linear", "double"].indexOf(o.rule) < 0) o.rule = "";
  ["sets", "reps", "load", "inc", "rest", "restMiss", "dlN", "dlPct", "dist", "time", "rounds", "n", "rdist", "rtime", "pool", "zone"].forEach(k => { if (o[k] != null && typeof o[k] !== "string") o[k] = String(o[k]); });
  return o;
}
function normDay(d) {
  const o = { rest: !!(d && d.rest), label: String((d && d.label) || ""), sessions: [] };
  if (d && Array.isArray(d.sessions)) o.sessions = d.sessions.map(s => ({ id: s.id || uid(), title: String(s.title || "Session"), type: typeOf(s.type)[0], notes: String(s.notes || ""), items: (s.items || []).map(normItem) }));
  if (o.sessions.length) o.rest = false;
  return o;
}
function normProg(p) {
  const o = { id: p.id || uid(), name: String(p.name || "My program"), note: String(p.note || ""), start: isISO(p.start) ? p.start : "", loop: !!p.loop, free: !!p.free, phases: [] };
  (Array.isArray(p.phases) ? p.phases : []).forEach(ph => {
    const len = clamp(parseInt(ph.len, 10) || 7, 1, 42), reps = clamp(parseInt(ph.reps, 10) || 1, 1, 104);
    const days = []; for (let i = 0; i < len; i++) days.push(normDay(ph.days && ph.days[i]));
    const over = {};
    Object.keys(ph.over || {}).forEach(k => { const m = ph.over[k]; if (!m) return; Object.keys(m).forEach(t => { if (+t < len && +k < reps) { over[k] = over[k] || {}; over[k][t] = normDay(m[t]); } }); });
    o.phases.push({ id: ph.id || uid(), name: String(ph.name || "Phase " + (o.phases.length + 1)), len, reps, days, over });
  });
  if (!o.phases.length) o.phases.push({ id: uid(), name: "Phase 1", len: 7, reps: 4, days: Array.from({ length: 7 }, restDay), over: {} });
  o.def = Object.assign({}, PDEF0);
  if (p.def && typeof p.def === "object") Object.keys(PDEF0).forEach(k => { if (p.def[k] != null) o.def[k] = String(p.def[k]); });
  else {
    // programs from before defaults: lift values that matched the old built-in defaults become "follow the program"
    const old = { rule: "none", dlN: "3", dlPct: "10" }, fix = d => d.sessions.forEach(s => s.items.forEach(it => { if (it.type === "lift") Object.keys(old).forEach(k => { if (it[k] === old[k]) it[k] = ""; }); }));
    o.phases.forEach(ph => { ph.days.forEach(fix); Object.values(ph.over).forEach(m => Object.values(m).forEach(fix)); });
    // a setting every lift shares moves up to the program, so it can be changed in one place; nothing works differently
    const lifts = []; o.phases.forEach(ph => [].concat(ph.days, ...Object.values(ph.over).map(m => Object.values(m))).forEach(d => d.sessions.forEach(s => s.items.forEach(it => { if (it.type === "lift") lifts.push(it); }))));
    if (lifts.length) {
      LKEYS.forEach(k => { const v = lifts[0][k]; if (v !== "" && lifts.every(it => it[k] === v)) { o.def[k] = v; lifts.forEach(it => { it[k] = ""; }); } });
      ["sets", "reps"].forEach(k => { const n = {}; lifts.forEach(it => { if (it[k] && it[k].indexOf(",") < 0) n[it[k]] = (n[it[k]] || 0) + 1; }); const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; if (top) o.def[k] = top; });
    }
  }
  return o;
}
// per-cycle values: "8, 9, 10" -> cycle k picks its entry; the last one carries on
function cyc(v, k) {
  const s = String(v == null ? "" : v);
  if (s.indexOf(",") < 0) return s.trim();
  const a = s.split(",").map(x => x.trim());
  return a[Math.min(k, a.length - 1)];
}
const multi = v => String(v || "").indexOf(",") >= 0;

/* ---------------- schedule ---------------- */
const progLen = () => DB.prog ? DB.prog.phases.reduce((a, ph) => a + ph.len * ph.reps, 0) : 0;
// cycle instance at a date: { ph, pi, k, lap, key, start, len, idx }
function instAt(date) {
  const P = DB.prog; if (!P || P.free || !isISO(P.start) || !isISO(date)) return null;
  let off = dnum(date) - dnum(P.start);
  if (off < 0) return { before: true, days: -off };
  const total = progLen(); let lap = 0;
  if (off >= total) { if (!P.loop) return { after: true }; lap = Math.floor(off / total); off = off % total; }
  let acc = 0, idx = 0;
  for (let pi = 0; pi < P.phases.length; pi++) {
    const ph = P.phases[pi], span = ph.len * ph.reps;
    if (off < acc + span) {
      const k = Math.floor((off - acc) / ph.len), d = (off - acc) % ph.len;
      return { inst: mkInst(pi, k, lap, addDays(date, -d), idx + k), d };
    }
    acc += span; idx += ph.reps;
  }
  return null;
}
function mkInst(pi, k, lap, start, idx) { const ph = DB.prog.phases[pi]; return { ph, pi, k, lap, start, len: ph.len, idx, key: ph.id + "." + k + (lap ? "~" + lap : "") }; }
function allInsts(lap) {
  const P = DB.prog, out = []; if (!P) return out;
  let day = 0, idx = 0;
  P.phases.forEach((ph, pi) => { for (let k = 0; k < ph.reps; k++) { out.push(mkInst(pi, k, lap || 0, isISO(P.start) ? addDays(P.start, (lap || 0) * progLen() + day) : "", idx++)); day += ph.len; } });
  return out;
}
function instByKey(key) { const lap = /~(\d+)$/.exec(key), L = lap ? +lap[1] : 0; return allInsts(L).find(x => x.key === key) || null; }
const ID = n => Array.from({ length: n }, (_, i) => i);
function permOf(inst) {
  const m = DB.moves[inst.key];
  if (!Array.isArray(m) || m.length !== inst.len || ID(inst.len).some(i => m.indexOf(i) < 0)) return ID(inst.len);
  return m;
}
const posOf = (inst, t) => permOf(inst).indexOf(t);
function swapDays(inst, a, b) {
  const m = permOf(inst).slice(), x = m[a]; m[a] = m[b]; m[b] = x;
  if (m.every((v, i) => v === i)) delete DB.moves[inst.key]; else DB.moves[inst.key] = m;
  save();
}
const dayDate = (inst, d) => inst.start ? addDays(inst.start, d) : "";
// the day plan for template day t of a cycle: a date-only edit, then a this-cycle edit, then the phase day
function dayPlan(inst, t, date) {
  if (date && DB.dates[date]) return { day: normDay(DB.dates[date]), src: "date" };
  const o = inst.ph.over[inst.k]; if (o && o[t]) return { day: o[t], src: "cycle" };
  return { day: inst.ph.days[t], src: "phase" };
}
const awayOf = date => isISO(date) ? (DB.set.away || []).find(a => date >= a.from && date <= a.to) || null : null;
const extrasOf = inst => Array.isArray(DB.extra[inst.key]) ? DB.extra[inst.key] : [];
// everything on position d of a cycle: its sessions (minus any pulled onto another day) and any second sessions placed here
function resolveDay(inst, d) {
  const t = permOf(inst)[d], date = dayDate(inst, d), dp = dayPlan(inst, t, date), X = extrasOf(inst);
  const pulled = X.filter(e => e.t === t && e.sid), keyOf = sid => dp.src === "date" ? "@" + date + "." + sid : inst.key + "." + t + "." + sid;
  const occ = dp.day.sessions.filter(s => !pulled.some(e => e.sid === s.id)).map(s => ({ key: keyOf(s.id), s, inst, t, d, date, src: dp.src }));
  const extra = X.filter(e => e.at === d).map(e => {
    if (e.own) { const s = DB.own[e.own]; return s ? { key: "X" + e.own, s: normDay({ sessions: [s] }).sessions[0], inst, t: null, d, date, extra: true, own: e.own } : null; }
    const sp = dayPlan(inst, e.t, dayDate(inst, posOf(inst, e.t))), s = sp.day.sessions.find(z => z.id === e.sid);
    return s ? { key: (sp.src === "date" ? "@" + dayDate(inst, posOf(inst, e.t)) + "." + s.id : inst.key + "." + e.t + "." + s.id), s, inst, t: e.t, d, date, extra: true, from: posOf(inst, e.t) } : null;
  }).filter(Boolean);
  return { inst, d, t, date, day: dp.day, src: dp.src, rest: !occ.length && (dp.day.rest || !dp.day.sessions.length || pulled.length > 0), pulled: pulled.length, occ, extra, all: occ.concat(extra), moved: t !== d };
}
function dayAt(date) { const r = instAt(date); return r && r.inst ? resolveDay(r.inst, r.d) : r; }

/* ---------------- no dates: train when you can (user's call 5 Dec 2026) ----------------
   The program's training days become routines in order; empty days are skipped. A session saves to the date it was done.
   Askesis keeps your place from finished sessions: the next routine follows the furthest one you've finished, and a
   cycle is one pass through the routines, so by-cycle values and phases step up by sessions done, not by the calendar. */
const isFree = () => !!(DB.prog && DB.prog.free);
const slotKey = (inst, t) => inst.key + "." + t;
// every routine of one pass (lap) through the program, in order
function freeSlots(lap) {
  const P = DB.prog, out = []; if (!P) return out;
  let idx = 0;
  P.phases.forEach((ph, pi) => { for (let k = 0; k < ph.reps; k++) { const inst = mkInst(pi, k, lap || 0, "", idx++); for (let t = 0; t < ph.len; t++) { const dp = dayPlan(inst, t, null); if (dp.day.sessions.length) out.push({ inst, t, day: dp.day, src: dp.src, key: slotKey(inst, t) }); } } });
  return out;
}
// a finished or started routine session, as saved on its log, back to its slot
function slotOf(fs) {
  const m = /^(.*)\.(\d+)$/.exec(fs || ""); if (!m) return null;
  const inst = instByKey(m[1]), t = +m[2]; if (!inst || t >= inst.len) return null;
  const dp = dayPlan(inst, t, null);
  return { inst, t, day: dp.day, src: dp.src, key: fs };
}
const slotPos = sl => { const N = freeSlots(0).length; if (!N || !sl) return -1; const i = freeSlots(sl.inst.lap).findIndex(x => x.key === sl.key); return i < 0 ? -1 : sl.inst.lap * N + i; };
function freeOcc(sl, s, date) { return { key: "F" + date + "." + sl.key + "." + s.id, s, inst: sl.inst, t: sl.t, d: sl.t, date, src: sl.src, free: true, fs: sl.key }; }
// where you are: the routine after the furthest one you've finished; one with sessions still to do stays up next
function freePlace() {
  const P = DB.prog, N = freeSlots(0).length; if (!P || !N) return { none: true };
  let best = -1, bestSl = null; const doneBy = {};
  Object.values(DB.logs).forEach(x => { if (!x || !x.free || !x.fs || !x.done) return; (doneBy[x.fs] = doneBy[x.fs] || {})[x.sid] = true; const sl = slotOf(x.fs), g = slotPos(sl); if (g > best) { best = g; bestSl = sl; } });
  let g = best + 1;
  if (bestSl && bestSl.day.sessions.some(s => !(doneBy[bestSl.key] || {})[s.id])) g = best;
  const lap = Math.floor(g / N);
  if (lap > 0 && !P.loop) return { complete: true, n: N };
  const sl = freeSlots(lap)[g % N];
  return { slot: sl, g, n: N, left: sl.day.sessions.filter(s => !(doneBy[sl.key] || {})[s.id]) };
}
// what was logged on a date with no program dates: routine sessions and your own sessions, in the order started
function freeDay(date) {
  return Object.values(DB.logs).filter(x => x && x.free && x.date === date).sort((a, b) => (a.t0 || a.at || 0) - (b.t0 || b.at || 0)).map(x => {
    if (x.own) { const s = DB.own[x.own]; return s ? { key: x.key, s, date, own: x.own, free: true, extra: true } : null; }
    const sl = slotOf(x.fs), s = sl && sl.day.sessions.find(z => z.id === x.sid);
    if (s) return { key: x.key, s, inst: sl.inst, t: sl.t, d: sl.t, date, src: sl.src, free: true, fs: x.fs };
    return { key: x.key, s: { id: x.sid || "gone", title: x.title || "Session", type: x.type || "other", notes: "", items: [] }, date, free: true, gone: true };
  }).filter(Boolean);
}

/* ---------------- steps: hold on a miss ----------------
   An item with "hold" takes its per-cycle values from the step after the last cycle you completed it, not from the calendar. */
function stepOf(occ, item) {
  if (occ.free) return occ.inst ? occ.inst.k : 0;
  if (!item || !item.hold || occ.extra && occ.own || occ.t == null) return occ.inst ? occ.inst.k : 0;
  const inst = occ.inst, lapS = inst.lap ? "~" + inst.lap : "";
  let last = -1;
  for (let k2 = 0; k2 <= inst.k; k2++) {
    const key = inst.ph.id + "." + k2 + lapS + "." + occ.t + "." + occ.s.id, doc = DB.logs[key];
    const lvl = (doc && doc.asW) ? k2 : Math.min(k2, last + 1);
    if (k2 === inst.k) return lvl;
    if (doc && doc.done) last = Math.max(last, lvl);
  }
  return inst.k;
}
const heldBack = occ => occ.s.items.some(it => it.hold && stepOf(occ, it) < occ.inst.k);

/* ---------------- logs ---------------- */
function logOf(occ, create) {
  let d = DB.logs[occ.key];
  if (!d && create) { d = DB.logs[occ.key] = { key: occ.key, date: occ.date || todayISO(), title: occ.s.title, type: occ.s.type, done: false, notes: "", v: {} }; }
  return d || null;
}
function setLog(occ, fn) { const d = logOf(occ, true); if (occ.date) d.date = occ.date; d.title = occ.s.title; d.type = occ.s.type; if (occ.free) { d.free = true; if (occ.fs) { d.fs = occ.fs; d.sid = occ.s.id; } if (occ.own) d.own = occ.own; } fn(d); d.at = Date.now(); save(); return d; }
const isDone = occ => !!(DB.logs[occ.key] && DB.logs[occ.key].done);
const logsByDate = () => Object.values(DB.logs).filter(x => x && isISO(x.date)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0));

/* ---------------- lifts: load table, 1RM, progression ---------------- */
const RM_TABLE = [[1, 100], [2, 95], [3, 90], [5, 85], [8, 80], [10, 75], [12, 70], [15, 65]]; // SASR load-to-reps table
function pctFor(r) {
  if (r <= 1) return 100;
  if (r > 15) return 100 / (1 + r / 30); // Epley past the table
  for (let i = 1; i < RM_TABLE.length; i++) { const a = RM_TABLE[i - 1], b = RM_TABLE[i]; if (r <= b[0]) return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]); }
  return 65;
}
const e1rm = (kg, r) => Math.round(kg / (pctFor(r) / 100) * 10) / 10;
const stepKg = () => num(DB.set.step) || (U() === "lb" ? 5 : 2.5);
const roundKg = x => Math.round(x / stepKg()) * stepKg();
const fmtKg = x => x == null ? "" : String(Math.round(x * 100) / 100);
function pctRange(s) { const m = String(s || "").match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?/); return m ? [+m[1], +(m[2] || m[1])] : null; }
function repRange(s) { const m = String(s || "").match(/(\d+)(?:\s*-\s*(\d+))?/); return m ? [+m[1], +(m[2] || m[1])] : null; }
const liftKey = n => normT(n).toLowerCase();
// every earlier session of a lift (by name) before this day, oldest first
function liftHistory(name, occ) {
  const k = liftKey(name), out = []; if (!k) return out;
  const me = DB.logs[occ.key], myT = me ? (me.t0 || me.at || Infinity) : Infinity;
  logsByDate().filter(x => x.key !== occ.key && (!occ.date || x.date < occ.date || x.date === occ.date && (x.t0 || x.at || 0) < myT)).forEach(x => {
    const v = x.v || {};
    for (const id in v) { const it = v[id]; if (it && it.lift && liftKey(it.name) === k && (it.sets || []).some(s => num(s.kg) > 0)) { out.push({ log: x, val: it }); break; } }
  });
  return out;
}
function lastLift(name, occ) { const H = liftHistory(name, occ); return H.length ? H[H.length - 1] : null; }
// a session's result for progression: hit = add weight next time, miss = counts toward a deload
function liftResult(val, rule, rr0) {
  const done = (val.sets || []).filter(s => s && (s.ok || num(s.reps) != null)), reps = done.map(s => num(s.reps) || 0), tgt = val.rr || rr0, all = done.length >= (val.n || done.length || 1);
  if (rule === "double") { const top = tgt ? tgt[1] : null; return { hit: !!(all && top != null && reps.every(r => r >= top)), miss: !all || !tgt || reps.some(r => r < tgt[0]) }; }
  const hit = !!(all && tgt && reps.every(r => r >= tgt[0]));
  return { hit, miss: !hit };
}
// the session's work weight: today's weight if you changed it, else the weight most sets used (a one-off set weight doesn't count)
function workKg(val) {
  if (num(val.kg) > 0) return num(val.kg);
  const all = (val.sets || []).filter(s => s && num(s.kg) > 0), main = all.filter(s => !s.own), use = main.length ? main : all, c = new Map();
  use.forEach(s => c.set(num(s.kg), (c.get(num(s.kg)) || 0) + 1));
  let best = 0, n = 0; c.forEach((k, kg) => { if (k > n || (k === n && kg > best)) { best = kg; n = k; } });
  return best;
}
// what to lift today and why
function liftPlan(occ, it) {
  it = liftCfg(it);
  const k = stepOf(occ, it), sets = clamp(parseInt(cyc(it.sets, k), 10) || 3, 1, 20), repsS = cyc(it.reps, k), rr = repRange(repsS);
  const out = { sets, reps: repsS, rr, kg: null, why: "", pct: null, step: k };
  const prev = lastLift(it.name, occ), inc = num(it.inc) || stepKg();
  if (it.mode === "pct") {
    const pr = pctRange(cyc(it.load, k)); out.pct = pr;
    const mid = pr ? (pr[0] + pr[1]) / 2 : null, rm = num(DB.rm[liftKey(it.name)]);
    // a 1RM that differs from the one the last session was planned from wins; otherwise carry on from what you lifted
    const rmNew = !!(rm && prev && prev.val.pct && prev.val.rm0 != null && Math.abs(prev.val.rm0 - rm) > 1e-9);
    if (prev && mid && prev.val.pct && !rmNew) {
      const pm = (prev.val.pct[0] + prev.val.pct[1]) / 2, w = workKg(prev.val);
      out.kg = pm === mid ? w : roundKg(w * mid / pm);
      out.why = (pm === mid ? "Same as " : "Scaled from ") + fmtKg(w) + " " + U() + " on " + fmtShort(prev.log.date) + (pm === mid ? "" : " (" + prev.val.pct.join("-") + "% then, " + pr.join("-") + "% now)");
    } else if (rm && mid) { out.kg = roundKg(rm * mid / 100); out.why = mid + "% of your " + (rmNew ? "new " : "") + "1RM (" + fmtKg(rm) + " " + U() + ")"; }
    else if (prev) { out.kg = workKg(prev.val); out.why = "Last time: " + fmtKg(out.kg) + " " + U(); }
    else out.why = pr ? "No 1RM yet. Enter it below, or log a set and Askesis works one out." : "";
    return out;
  }
  const base = it.mode === "kg" ? num(cyc(it.load, k)) : null;
  if (!prev) { out.kg = base; out.why = base != null ? (occ.own ? "The weight you set" : "Program weight") : "First time: pick a weight you can do with good form"; return out; }
  const w = workKg(prev.val), tgt = prev.val.rr || rr;
  if (it.rule === "linear" || it.rule === "double") {
    // deload (user's call 5 Dec 2026, StrongLifts default 3 sessions, 10%): misses in a row at the same weight
    const H = liftHistory(it.name, occ), dlN = parseInt(it.dlN, 10), dlP = num(it.dlPct);
    let c = 0; for (let i = H.length - 1; i >= 0; i--) { const x = H[i]; if (Math.abs(workKg(x.val) - w) > 1e-9 || !liftResult(x.val, it.rule, rr).miss) break; c++; }
    out.misses = c;
    if (dlN > 0 && dlP > 0 && c >= dlN) { out.kg = roundKg(w * (1 - dlP / 100)); out.deload = true; out.why = "Down " + fmtKg(dlP) + "%: " + plural(c, "missed session") + " in a row at " + fmtKg(w) + " " + U(); return out; }
    const res = liftResult(prev.val, it.rule, rr), left = dlN > 0 && dlP > 0 && c ? " (" + c + " of " + dlN + " misses before a deload)" : "";
    if (it.rule === "linear") { out.kg = res.hit ? roundKg(w + inc) : w; out.why = res.hit ? "Up " + fmtKg(inc) + ": you made every rep last time (" + fmtShort(prev.log.date) + ")" : "Same weight: not every rep was made on " + fmtShort(prev.log.date) + left; }
    else { const top = tgt ? tgt[1] : null; out.kg = res.hit ? roundKg(w + inc) : w; out.why = res.hit ? "Up " + fmtKg(inc) + ": every set reached " + top + " reps last time" : "Same weight: build every set to " + (top || "the top of the range") + " reps first" + (res.miss ? left : ""); }
  } else if (base != null && base !== w && multi(it.load)) { out.kg = base; out.why = "Program weight for this cycle"; }
  else { out.kg = w; out.why = "Same as " + fmtShort(prev.log.date); }
  return out;
}
function saveRM(name, e, kg, reps, date) {
  const k = liftKey(name), cur = num(DB.rm[k]);
  if (!cur || (e > cur && e <= cur * 1.3)) { DB.rm[k] = e; DB.rmsrc[k] = { kg, reps, date }; save(); return "saved"; }
  return e > cur ? "high" : "low";
}


/* ---------------- warm-up sets (user's call 5 Dec 2026) ----------------
   After StrongLifts' description: two sets of five with the empty bar, then jumps of 10-20 kg (25-45 lb) up to the work weight.
   Lifts that start from the floor (deadlift, rows, cleans) start heavier: 40% of the work weight (Askesis's choice; StrongLifts gives no figure). */
const BAR_LIFT = /squat|bench|deadlift|press|row|clean|snatch|lunge|rack pull|good ?morning|romanian|\brdl\b|thruster|jerk/i;
const NOT_BAR = /\bdb\b|dumbbell|kettlebell|\bkb\b|machine|cable|smith|goblet|leg press|band|body ?weight|pull-?up|chin-?up|\bdips?\b|lat pull/i;
const isBar = it => { const w = liftCfg(it).wu; return w === "on" || (w !== "off" && BAR_LIFT.test(it.name || "") && !NOT_BAR.test(it.name || "")); };
const wuOn = it => it.mode !== "free" && isBar(it);
const fromFloor = n => /deadlift|\brows?\b|rack pull|clean|snatch/i.test(n || "");
function warmups(work, name) {
  const bar = num(DB.set.bar) || 0, jump = U() === "lb" ? 45 : 20;
  if (!(work > 0) || work <= bar) return [];
  const fl = fromFloor(name), start = fl ? Math.max(bar, roundKg(work * 0.4)) : bar;
  if (start >= work) return [];
  const out = fl ? [{ kg: start, reps: 5 }] : [{ kg: bar, reps: 5 }, { kg: bar, reps: 5 }], span = work - start, n = Math.max(0, Math.ceil(span / jump) - 1);
  for (let i = 1; i <= n; i++) { const w = roundKg(start + span * i / (n + 1)); if (w > out[out.length - 1].kg && w < work) out.push({ kg: w, reps: 5 }); }
  return out;
}
const restMissOf = it => { const r = String(liftCfg(it).restMiss || "").trim(); if (!r) return num(DB.set.restMiss) || 300; return r.indexOf(":") >= 0 ? (parseTime(r) || 0) * 60 : (num(r) || 0); };
/* ---------------- charts ---------------- */
function niceTicks(lo, hi, n) {
  const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), r = step0 / mag;
  const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag, out = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(+t.toFixed(6));
  return out;
}
function lineChart(pts, o) {
  const W = 340, H = 190, m = { l: 54, r: 16, t: 16, b: 28 };
  const ys = pts.map(p => p.y).concat(o.ref != null ? [o.ref] : []);
  let lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pd = (hi - lo) * 0.15; lo -= pd; hi += pd;
  let ticks = niceTicks(lo, hi, 4);
  if (o.int && ticks.length > 1 && ticks[1] - ticks[0] < 1) ticks = niceTicks(Math.floor(lo), Math.ceil(hi), Math.max(1, Math.ceil(hi) - Math.floor(lo)));
  lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
  const X = i => m.l + (pts.length === 1 ? (W - m.l - m.r) / 2 : i * (W - m.l - m.r) / (pts.length - 1));
  const Y = y => m.t + (hi - y) * (H - m.t - m.b) / (hi - lo);
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = s("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": o.title });
  ticks.forEach(t => {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: "gl" }));
    const tx = s("text", { x: m.l - 6, y: Y(t) + 4, "text-anchor": "end", class: "ax" }); tx.textContent = o.yfmt ? o.yfmt(t) : t; svg.append(tx);
  });
  if (o.ref != null) {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(o.ref), y2: Y(o.ref), class: "rf" }));
    const rt = s("text", { x: m.l + 4, y: Y(o.ref) - 5, "text-anchor": "start", class: "ax" }); rt.textContent = o.refLabel; svg.append(rt);
  }
  const lbl = (i, a) => { const t = s("text", { x: X(i), y: H - 8, "text-anchor": a, class: "ax" }); t.textContent = pts[i].x; svg.append(t); };
  lbl(0, pts.length === 1 ? "middle" : "start"); if (pts.length > 1) lbl(pts.length - 1, "end");
  if (pts.length > 1) svg.append(s("path", { d: pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p.y).toFixed(1)).join(" "), class: "ln" }));
  pts.forEach((p, i) => svg.append(s("circle", { cx: X(i), cy: Y(p.y), r: 4, class: "dt" })));
  const last = pts[pts.length - 1], lt = s("text", { x: X(pts.length - 1) - 6, y: Y(last.y) - 9, "text-anchor": pts.length > 1 ? "end" : "middle", class: "lb" });
  lt.textContent = o.yfmt ? o.yfmt(last.y) : last.y; svg.append(lt);
  const xh = s("line", { x1: 0, x2: 0, y1: m.t, y2: H - m.b, class: "xh", visibility: "hidden" }); svg.append(xh);
  const wrap = h("div", { class: "chart" }); wrap.append(svg);
  const tip = h("div", { class: "tip hidden" }); wrap.append(tip);
  const pick = ev => {
    const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width;
    let bi = 0, bd = 1e9; pts.forEach((p, i) => { const dd = Math.abs(X(i) - x); if (dd < bd) { bd = dd; bi = i; } });
    const p = pts[bi]; xh.setAttribute("x1", X(bi)); xh.setAttribute("x2", X(bi)); xh.setAttribute("visibility", "visible");
    tip.innerHTML = ""; tip.append(h("b", { text: o.yfmt ? o.yfmt(p.y) : String(p.y) }), h("span", { text: p.x + (p.sub ? ", " + p.sub : "") }));
    tip.classList.remove("hidden");
    const px = X(bi) * r.width / W, w = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(r.width - w, px - w / 2)) + "px"; tip.style.top = "0px";
  };
  svg.addEventListener("pointermove", pick); svg.addEventListener("pointerdown", pick);
  svg.addEventListener("pointerleave", ev => { if (ev.pointerType === "mouse") { tip.classList.add("hidden"); xh.setAttribute("visibility", "hidden"); } });
  const tbl = h("details", null, h("summary", { class: "small", text: "Values" }), h("table", { class: "bm" }, pts.map(p => h("tr", null, h("td", { text: p.x + (p.sub ? ", " + p.sub : "") }), h("td", { text: o.yfmt ? o.yfmt(p.y) : String(p.y) })))));
  return h("div", { class: "card stack" }, h("div", null, h("h2", { text: o.title }), o.sub ? h("div", { class: "small", text: o.sub }) : null), wrap, tbl);
}
function barChart(pts, o) {
  const W = 340, H = 170, m = { l: 40, r: 10, t: 14, b: 26 };
  const hi = o.max || Math.max.apply(null, pts.map(p => p.y)) || 1, ints = pts.every(p => Number.isInteger(p.y)), ticks = niceTicks(0, hi, ints ? Math.max(1, Math.min(4, hi)) : 4);
  const pw = W - m.l - m.r, slot = pw / pts.length, bw = Math.max(3, Math.min(22, slot - 2));
  const X = i => m.l + i * slot + (slot - bw) / 2, Y = y => m.t + (hi - y) * (H - m.t - m.b) / hi, base = Y(0);
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = s("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": o.title });
  ticks.forEach(t => {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: "gl" }));
    const tx = s("text", { x: m.l - 6, y: Y(t) + 4, "text-anchor": "end", class: "ax" }); tx.textContent = o.yfmt ? o.yfmt(t) : t; svg.append(tx);
  });
  const bars = pts.map((p, i) => {
    const x = X(i), y = Y(p.y), r = Math.min(4, bw / 2, base - y);
    const d = p.y <= 0 ? "" : "M" + x + " " + base + "V" + (y + r) + "Q" + x + " " + y + " " + (x + r) + " " + y + "H" + (x + bw - r) + "Q" + (x + bw) + " " + y + " " + (x + bw) + " " + (y + r) + "V" + base + "Z";
    const b = s("path", { d, class: "br" }); svg.append(b); return b;
  });
  const lab = (i, a) => { const t = s("text", { x: X(i) + bw / 2, y: H - 8, "text-anchor": a, class: "ax" }); t.textContent = pts[i].x; svg.append(t); };
  lab(0, pts.length === 1 ? "middle" : "start"); if (pts.length > 1) lab(pts.length - 1, "end");
  const wrap = h("div", { class: "chart" }); wrap.append(svg);
  const tip = h("div", { class: "tip hidden" }); wrap.append(tip);
  const pick = ev => {
    const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width;
    const bi = Math.max(0, Math.min(pts.length - 1, Math.floor((x - m.l) / slot))), p = pts[bi];
    bars.forEach((b, i) => b.classList.toggle("hi", i === bi));
    tip.innerHTML = ""; tip.append(h("b", { text: o.yfmt ? o.yfmt(p.y) : String(p.y) }), h("span", { text: p.x + (p.sub ? ", " + p.sub : "") }));
    tip.classList.remove("hidden");
    const px = (X(bi) + bw / 2) * r.width / W, w = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(r.width - w, px - w / 2)) + "px"; tip.style.top = "0px";
  };
  svg.addEventListener("pointermove", pick); svg.addEventListener("pointerdown", pick);
  svg.addEventListener("pointerleave", ev => { if (ev.pointerType === "mouse") { tip.classList.add("hidden"); bars.forEach(b => b.classList.remove("hi")); } });
  const tbl = h("details", null, h("summary", { class: "small", text: "Values" }), h("table", { class: "bm" }, pts.map(p => h("tr", null, h("td", { text: p.x + (p.sub ? ", " + p.sub : "") }), h("td", { text: o.yfmt ? o.yfmt(p.y) : String(p.y) })))));
  return h("div", { class: "card stack" }, h("div", null, h("h2", { text: o.title }), o.sub ? h("div", { class: "small", text: o.sub }) : null), wrap, tbl);
}
function emptyChart(title, msg) { return h("div", { class: "card stack" }, h("h2", { text: title }), h("div", { class: "empty", text: msg })); }

/* ---------------- small UI pieces ---------------- */
let toastT = 0;
function toast(msg) {
  let t = $("#toast"); if (!t) { t = h("div", { id: "toast", role: "status", "aria-live": "polite" }); document.body.append(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 3200);
}
const mark = (type, extra) => { const t = typeOf(type); return h("span", { class: "mk " + (extra || ""), style: "--kc:var(--t-" + t[0] + ")", title: t[2], text: t[1] }); };
function field(label, input, hint) { return h("label", { class: "f" }, h("span", { class: "fl", text: label }), input, hint ? h("span", { class: "small", text: hint }) : null); }
function inp(value, onInput, o) {
  o = o || {};
  const i = h("input", { class: "in" + (o.cls ? " " + o.cls : ""), value: value == null ? "" : value, placeholder: o.ph || "", inputmode: o.im || null, type: o.type || null, autocomplete: "off", "aria-label": o.label || null, enterkeyhint: "done" });
  i.addEventListener("input", () => onInput(i.value, i));
  return i;
}
function area(value, onInput, ph, rows) { const t = h("textarea", { class: "in", rows: String(rows || 3), placeholder: ph || "" }); t.value = value || ""; t.addEventListener("input", () => onInput(t.value)); return t; }
function seg(options, cur, onPick, label) {
  return h("div", { class: "seg", role: "group", "aria-label": label || null }, options.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(cur === k), onclick: () => onPick(k) }, l)));
}
function twoTap(label, armed, fn, cls) {
  let on = false;
  const b = h("button", { type: "button", class: cls || "btn ghost danger" }, label);
  b.addEventListener("click", () => { if (!on) { on = true; b.textContent = armed; setTimeout(() => { on = false; b.textContent = label; }, 4000); return; } fn(); });
  return b;
}

/* ---------------- look: light/dark and accent ---------------- */
// [name, light, dark]; contrast checked against white text (light) and #0E1A17 text (dark), and against the page background
const ACC = { verdigris: ["Verdigris", "#1E6B5C", "#67B8A5"], bronze: ["Bronze", "#7A5A26", "#D3B072"], lapis: ["Lapis", "#2B4C7E", "#93B3E3"],
  porphyry: ["Porphyry", "#6B2D3C", "#E5A0B0"], iron: ["Iron", "#3A4246", "#C3CACC"], olive: ["Olive", "#4A582B", "#B2C482"] };
let lookSig = "";
function applyLook() {
  const L = DB.set.look, a = ACC[L.acc] || ACC.verdigris, sig = JSON.stringify(L);
  if (sig === lookSig) return; lookSig = sig;
  const r = document.documentElement;
  if (L.mode === "light" || L.mode === "dark") r.setAttribute("data-theme", L.mode); else r.removeAttribute("data-theme");
  const lt = "--acc:" + a[1] + ";--acc-ink:#ffffff;--series:" + a[1] + ";", dk = "--acc:" + a[2] + ";--acc-ink:#0E1A17;--series:" + a[2] + ";";
  let st = $("#lookcss"); if (!st) { st = h("style", { id: "lookcss" }); document.head.append(st); }
  st.textContent = ":root{" + lt + "}@media (prefers-color-scheme: dark){:root:not([data-theme=\"light\"]){" + dk + "}}:root[data-theme=\"dark\"]{" + dk + "}";
  $$('meta[name="theme-color"]').forEach(m => m.setAttribute("content", L.mode === "dark" ? "#0E1213" : L.mode === "light" ? "#E5E7E2" : (/dark/.test(m.getAttribute("media") || "") ? "#0E1213" : "#E5E7E2")));
  applyIcon();
}

/* ---------------- app icon (home screen) ---------------- */
const ICONK = "askesis_icon";
const ICONS = [["phi", "Phi"], ["column", "Column"], ["initial", "Initial"]];
let iconImg = null, iconSig = "";
const iconSrc = () => { try { return localStorage.getItem(ICONK) || ""; } catch (e) { return ""; } };
function drawIcon(design, size, mask, bg) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, size, size);
  if (design === "custom" && iconImg) { g.drawImage(iconImg, 0, 0, size, size); return c; }
  g.save(); g.translate(size / 2, size / 2); const k = (mask ? 0.78 : 1) * size / 512; g.scale(k, k); g.translate(-256, -256);
  const fg = "#F3F1EA";
  g.fillStyle = fg; g.strokeStyle = fg;
  if (design === "column") {
    g.fillRect(150, 110, 212, 34); g.fillRect(176, 144, 160, 18); // abacus, echinus
    for (let i = 0; i < 4; i++) g.fillRect(190 + i * 36, 172, 24, 214); // fluted shaft
    g.fillRect(166, 392, 180, 20); g.fillRect(146, 412, 220, 26);
  } else if (design === "initial") {
    g.font = "700 330px 'GFS Neohellenic', 'Times New Roman', serif"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText("A", 256, 372);
  } else {
    g.lineWidth = 34; g.beginPath(); g.ellipse(256, 256, 128, 104, 0, 0, Math.PI * 2); g.stroke();
    g.fillRect(239, 84, 34, 344); g.fillRect(205, 84, 102, 22); g.fillRect(205, 406, 102, 22);
  }
  g.restore();
  return c;
}
function setLink(rel, href, extra) {
  let l = document.querySelector('link[rel="' + rel + '"]');
  if (!l) { l = document.createElement("link"); l.rel = rel; document.head.appendChild(l); }
  if (extra) Object.keys(extra).forEach(k => l.setAttribute(k, extra[k]));
  l.href = href;
}
function applyIcon() {
  const L = DB.set.look, src = L.icon === "custom" ? iconSrc() : "", design = L.icon === "custom" && !src ? "phi" : (L.icon || "phi");
  const sig = design + "|" + L.acc + "|" + src.length + src.slice(-24);
  if (sig === iconSig) return;
  if (design === "custom" && iconImg && iconImg.src !== src) iconImg = null;
  if (design === "custom" && !iconImg) { const im = new Image(); im.onload = () => { iconImg = im; iconSig = ""; applyIcon(); }; im.src = src; return; }
  iconSig = sig;
  if (design === "phi" && (L.acc || "verdigris") === "verdigris") { setLink("apple-touch-icon", "icons/icon-180.png"); setLink("icon", "icons/icon-192.png", { type: "image/png" }); setLink("manifest", "manifest.webmanifest"); return; }
  const go = () => {
    const bg = (ACC[L.acc] || ACC.verdigris)[1], png = (n, m) => drawIcon(design, n, m, bg).toDataURL("image/png"), base = new URL("./", location.href).href;
    setLink("apple-touch-icon", png(180, false)); setLink("icon", png(192, false), { type: "image/png" });
    const man = { name: "Askesis", short_name: "Askesis", id: base, start_url: base, scope: base, display: "standalone", orientation: "portrait", background_color: "#E5E7E2", theme_color: bg,
      icons: [{ src: png(192, false), sizes: "192x192", type: "image/png" }, { src: png(512, false), sizes: "512x512", type: "image/png" }, { src: png(512, true), sizes: "512x512", type: "image/png", purpose: "maskable" }] };
    setLink("manifest", "data:application/manifest+json;charset=utf-8," + encodeURIComponent(JSON.stringify(man)));
  };
  if (design === "initial" && document.fonts && document.fonts.load) document.fonts.load("700 100px 'GFS Neohellenic'").then(go, go); else go();
}

/* ---------------- rest timer ---------------- */
let TMR = null, tmrI = 0, audio = null;
function beep() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => { const o = audio.createOscillator(), gn = audio.createGain(); o.frequency.value = 880; o.connect(gn); gn.connect(audio.destination); gn.gain.setValueAtTime(0.25, audio.currentTime + t); gn.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.2); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.21); });
  } catch (e) { /* no audio */ }
  if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
}
// rest timer (user's call 5 Dec 2026, after StrongLifts): counts up from your last set and rings once at the rest time; 3 min after a good set and 5 min after a miss are StrongLifts' defaults
function startTimer(sec, label) {
  sec = Math.round(sec); if (!(sec > 0)) return;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === "suspended") audio.resume(); } catch (e) { /* no audio */ }
  TMR = { t0: Date.now(), target: sec, label: label || "Rest" }; tickTimer(); clearInterval(tmrI); tmrI = setInterval(tickTimer, 250);
}
function stopTimer() { TMR = null; clearInterval(tmrI); const b = $("#timer"); if (b) b.classList.add("hidden"); document.body.classList.remove("timing"); }
function tickTimer() {
  const b = $("#timer"); if (!b || !TMR) return;
  const el = Math.max(0, Math.floor((Date.now() - TMR.t0) / 1000)), done = el >= TMR.target;
  b.classList.remove("hidden"); document.body.classList.add("timing");
  $(".tt", b).textContent = Math.floor(el / 60) + ":" + pad(el % 60);
  $(".tl2", b).textContent = (done ? "Rest done. " : "Rest " + fmtMin(TMR.target / 60) + ". ") + TMR.label;
  $(".tbar i", b).style.width = Math.min(100, 100 * el / TMR.target) + "%";
  b.classList.toggle("done", done);
  if (done && !TMR.rang) { TMR.rang = true; beep(); toast("Rest done: " + TMR.label); }
  if (el > TMR.target + 900) stopTimer();
}

/* ---------------- plate maths ---------------- */
function platesFor(kg) {
  const bar = num(DB.set.bar) || 0, plates = (DB.set.plates || []).map(Number).filter(x => x > 0).sort((a, b) => b - a);
  let side = (kg - bar) / 2; if (side < 0) return null;
  const out = [];
  plates.forEach(p => { while (side >= p - 1e-9) { out.push(p); side -= p; } });
  return { out, left: Math.round(side * 2 * 100) / 100 };
}
function platesText(kg) {
  const r = platesFor(kg); if (!r) return "Less than the bar (" + fmtKg(num(DB.set.bar)) + " " + U() + ").";
  if (!r.out.length) return "Just the bar.";
  return "Each side: " + r.out.map(fmtKg).join(" + ") + (r.left ? ". " + fmtKg(r.left) + " " + U() + " short with your plates." : ".");
}

/* ---------------- state ---------------- */
const ui = { tab: "today", sel: null, sub: null, b: null, flash: "", lift: null, pv: "kg", card: null, meas: null, wo: null, fin: null, woEdit: null };
const LOADED = /\d\s*(kg|lb)|\bkg\b|\blb\b|\bDB\b|\bKB\b|\bbar\b|belt|plate|vest|pack|weight/i;
const MAXIM = ["Not soul alone, nor body alone, but a kind of synthesis of the two.", "Musonius Rufus, Lecture 6"];

/* ---------------- cycle strip ---------------- */
function renderStrip() {
  const el = $("#strip"); el.innerHTML = "";
  const date = ui.sel || todayISO(), r = (ui.tab === "today" && DB.prog && !ui.wo) ? instAt(date) : null;
  el.classList.toggle("hidden", !(r && r.inst));
  if (!r || !r.inst) return;
  const inst = r.inst, today = todayISO(), cells = h("div", { class: "cells", style: "grid-template-columns:repeat(" + Math.min(inst.len, 14) + ",minmax(0,1fr))" });
  for (let p = 0; p < inst.len; p++) {
    const rd = resolveDay(inst, p), s0 = rd.all[0], done = rd.all.length && rd.all.every(isDone), aw = awayOf(rd.date);
    const lab = (aw ? "Away. " : "") + "Day " + (p + 1) + ", " + fmt(rd.date) + ": " + (s0 ? rd.all.map(o => o.s.title).join(" and ") + (done ? ", done" : "") : "rest");
    cells.append(h("button", { type: "button", class: "sc" + (rd.date === today ? " now" : "") + (p === r.d ? " sel" : "") + (rd.extra.length ? " plus" : "") + (aw ? " away" : ""), "aria-label": lab, "aria-current": p === r.d ? "date" : null,
      onclick: () => { ui.sel = rd.date; ui.sub = null; render(); window.scrollTo(0, 0); } },
      h("span", { class: "c", text: inst.len > 10 ? String(p + 1) : "D" + (p + 1) }), h("span", { class: "dt", text: String(+rd.date.slice(8)) }),
      s0 ? mark(s0.s.type, (done ? "on" : "") + (rd.moved ? " mv" : "")) : h("span", { class: "mk r", text: "R" })));
  }
  if (inst.len > 14) cells.style.gridTemplateColumns = "repeat(7,minmax(0,1fr))";
  el.append(h("div", { class: "in2" }, h("div", { class: "sh" }, h("b", { text: inst.ph.name }), h("span", { text: "Cycle " + (inst.k + 1) + " of " + inst.ph.reps }), h("span", { text: fmtShort(inst.start) + " to " + fmtShort(addDays(inst.start, inst.len - 1)) })), cells));
}

/* ---------------- home: the day, Start, up next ---------------- */
function findOcc(ref) { if (!ref) return null; if (isFree()) return freeDay(ref.date).find(o => o.key === ref.key) || null; const rd = dayAt(ref.date); return rd && rd.all ? rd.all.find(o => o.key === ref.key) || null : null; }
function viewDay(v) {
  if (!DB.prog || ui.incoming) return viewWelcome(v);
  const P = DB.prog;
  if (P.free) return freeHome(v);
  if (!isISO(P.start)) { v.append(h("div", { class: "card stack" }, h("h2", { text: "Pick a start date" }), h("p", { class: "small", text: "Day 1 of your program lands on this date." }), startInput())); return; }
  if (ui.wo) { const o = findOcc(ui.wo); if (o) return viewWorkout(v, o); ui.wo = null; }
  const date = ui.sel || todayISO(), r = instAt(date);
  if (r && r.before) {
    v.append(h("div", { class: "banner", text: P.name + " starts " + fmt(P.start, { year: "numeric" }) + ": " + plural(r.days, "day") + " to go. Here is day 1." }));
    ui.sel = P.start; const rr = instAt(P.start); if (rr && rr.inst) homeDay(v, resolveDay(rr.inst, rr.d));
    return;
  }
  if (!r || r.after) {
    v.append(h("div", { class: "card stack" }, h("h1", { text: "Program complete" }), h("p", { text: "Every cycle of " + P.name + " is behind you as of " + fmt(addDays(P.start, progLen() - 1)) + "." }),
      h("p", { class: "small", text: "Repeat it from the top, add another phase, or start a new program in the Program tab." }),
      h("button", { class: "btn", type: "button", onclick: () => { P.loop = true; save(); render(); } }, "Repeat the program"),
      h("button", { class: "btn ghost", type: "button", onclick: () => go("build") }, "Open the program"), navRow(date)));
    return;
  }
  homeDay(v, resolveDay(r.inst, r.d));
}
// no program dates: the day shows what you logged, the routine up next, other routines and a blank session
function freeHome(v) {
  if (ui.wo) { const o = findOcc(ui.wo); if (o) return viewWorkout(v, o); ui.wo = null; }
  const P = DB.prog, today = todayISO(), date = ui.sel || today, future = date > today, logged = freeDay(date), pl = freePlace();
  const ev = nextEvent(date), evd = ev ? dnum(ev.date) - dnum(date) : 0;
  const hero = h("section", { class: "hero2", "aria-label": "The day" });
  hero.append(h("div", { class: "when" }, h("span", { text: fmtLong(date) + (date === today ? ", today" : "") }), h("span", { class: "where", text: pl.slot ? placeText(pl.slot) : P.name })));
  if (ev) hero.append(h("div", { class: "evc", text: evd ? plural(evd, "day") + " to " + ev.label : ev.label + " today" }));
  const upOcc = !future && pl.slot ? pl.left.map(s => freeOcc(pl.slot, s, date)).filter(o => !logged.some(x => x.fs === o.fs && x.s.id === o.s.id)) : [];
  hero.append(h("h1", { text: logged.length ? (logged.length > 1 ? plural(logged.length, "session") : logged[0].s.title) : future ? "Still ahead" : upOcc.length ? upOcc[0].s.title : "Train when you can" }));
  if (!logged.length) hero.append(h("p", { class: "lead", text: future ? "Nothing to log on a day that hasn't come yet." : pl.complete ? "Every routine of " + P.name + " is done. Log a session of your own, or repeat the program." : pl.none ? "Log what you do. Build routines in Program to have one ready each time." : "Up next in " + P.name + "." }));
  const block = (occ, kind) => {
    const log = DB.logs[occ.key], done = isDone(occ), started = !!(log && (log.t0 || Object.keys(log.v || {}).length));
    const blk = h("div", { class: "hs" });
    if (logged.length + upOcc.length > 1 || kind === "next" && logged.length) blk.append(h("h2", { text: (kind === "next" ? "Up next: " : "") + occ.s.title }));
    if (occ.gone) blk.append(h("p", { class: "lead", text: "This routine has changed since. The log stays in History and Progress." }));
    const lines = occ.s.items.map(it => itemLine(occ, it)).filter(Boolean);
    if (lines.length) blk.append(h("ul", { class: "prev" }, lines.map(l => h("li", null, h("b", { text: l[0] }), h("span", { text: l[1] }), l[2] ? h("i", { text: l[2] }) : null))));
    else if (occ.s.notes) blk.append(h("p", { class: "lead", text: occ.s.notes }));
    else if (occ.own && !occ.s.items.length) blk.append(h("p", { class: "lead", text: "Nothing added yet." }));
    blk.append(h("div", { class: "hact" }, h("button", { type: "button", class: "start" + (done ? " done" : ""), onclick: () => openWorkout(occ) }, done ? "Done: view workout" : started ? "Continue workout" : "Start workout")));
    return blk;
  };
  logged.forEach(o => hero.append(block(o, "log")));
  upOcc.forEach(o => hero.append(block(o, "next")));
  v.append(hero);
  if (ui.flash) { v.append(h("div", { class: "banner good", role: "status", text: ui.flash })); ui.flash = ""; }
  if (pl.complete && !future) v.append(h("div", { class: "card stack" }, h("h2", { text: "Program complete" }), h("p", { class: "small", text: "Repeat it from the top, add another phase, or build new routines in Program." }),
    h("button", { class: "btn", type: "button", onclick: () => { P.loop = true; save(); render(); } }, "Repeat the program")));
  if (!future) v.append(otherCard(date, pl, logged));
  v.append(navRow(date), h("figure", { class: "maxim" }, h("blockquote", { text: MAXIM[0] }), h("figcaption", { text: MAXIM[1] })));
}
const placeText = sl => { const P = DB.prog; return (P.phases.length > 1 ? sl.inst.ph.name + ", c" : "C") + "ycle " + (sl.inst.k + 1) + (sl.inst.lap ? " (round " + (sl.inst.lap + 1) + ")" : "") + ", routine " + (sl.t + 1); };
// start a different routine from this cycle, or a blank session of your own
function otherCard(date, pl, logged) {
  const box = h("section", { class: "card stack" }, h("h2", { text: logged.length || pl.slot ? "Something else" : "Log a session" }));
  if (pl.slot || pl.complete) {
    const lap = pl.slot ? pl.slot.inst.lap : 0, k = pl.slot ? pl.slot.inst.k : 0, pi = pl.slot ? pl.slot.inst.pi : 0;
    const mine = freeSlots(lap).filter(x => x.inst.pi === pi && x.inst.k === k);
    const sel = h("select", { class: "in", "aria-label": "Start another routine" }, h("option", { value: "" }, "Start another routine…"));
    mine.forEach(x => x.day.sessions.forEach(s => { if (!(pl.slot && x.key === pl.slot.key && pl.left.some(z => z.id === s.id))) sel.append(h("option", { value: x.key + "|" + s.id }, "Routine " + (x.t + 1) + ": " + s.title)); }));
    sel.addEventListener("change", () => { if (!sel.value) return; const [fs, sid] = sel.value.split("|"), sl = slotOf(fs), s = sl && sl.day.sessions.find(z => z.id === sid); if (s) openWorkout(freeOcc(sl, s, date)); });
    if (sel.options.length > 1) box.append(sel, h("p", { class: "small", text: "Your place moves on from the furthest routine you finish." }));
  }
  const tsel = h("select", { class: "in", "aria-label": "Session type" }, TYPES.map(t => h("option", { value: t[0] }, t[2])));
  box.append(h("div", { class: "row", style: "flex-wrap:nowrap" }, tsel, h("button", { type: "button", class: "btn", style: "flex:none", onclick: () => {
    const id = uid(), t = typeOf(tsel.value); DB.own[id] = newSession(t[2], t[0]);
    const occ = { key: "X" + id, s: DB.own[id], date, own: id, free: true, extra: true };
    setLog(occ, d => { d.t0 = Date.now(); }); ui.woEdit = occ.key; openWorkout(occ);
  } }, "Blank session")));
  box.append(h("p", { class: "small", text: "A blank session starts empty: add lifts, cardio and the rest as you go. Lifts show what you did last time." }));
  return box;
}
// one line per item for the day's preview, with today's weight
function itemLine(occ, it) {
  const log = DB.logs[occ.key], V = (log && log.v && log.v[it.id]) || {}, k = stepOf(occ, it);
  if (it.type === "lift") {
    const p = liftPlan(occ, it), kg = num(V.kg) != null ? num(V.kg) : p.kg, done = (V.sets || []).filter(st => st && st.ok).length;
    return [it.name || "Lift", p.sets + " × " + p.reps + (kg != null ? " at " + fmtKg(kg) + " " + U() : it.mode === "pct" && p.pct ? " at " + p.pct.join("-") + "%" : "") + (p.deload ? ", deload" : ""), done ? done + "/" + p.sets : ""];
  }
  if (it.type === "cardio") return [cardioName(it), cardioTarget(it, k).join(", "), V.ok || V.dist || V.time || (V.reps || []).some(Boolean) ? "logged" : ""];
  if (it.type === "list") { const n = parseInt(cyc(it.rounds, k), 10) || 0; return [it.name || "Circuit", n ? plural(n, "round") : plural(it.rows.length, "exercise"), V.n ? V.n + "/" + n : ""]; }
  if (it.type === "ticks") { const n = parseInt(cyc(it.n, k), 10) || 0; return [it.label || "Rounds", plural(n, "tick"), V.n ? V.n + "/" + n : ""]; }
  if (it.type === "fields") return ["Log", it.labels.filter(Boolean).join(", "), ""];
  return null;
}
function homeDay(v, rd) {
  const inst = rd.inst, aw = awayOf(rd.date), today = todayISO(), ev = nextEvent(rd.date), evd = ev ? dnum(ev.date) - dnum(rd.date) : 0;
  const hero = h("section", { class: "hero2", "aria-label": "The day" });
  hero.append(h("div", { class: "when" }, h("span", { text: fmtLong(rd.date) + (rd.date === today ? ", today" : "") }),
    h("span", { class: "where" }, inst.ph.name + ", cycle " + (inst.k + 1) + ", day " + (rd.d + 1) + (rd.day.label ? ", " + rd.day.label : ""))));
  if (ev) hero.append(h("div", { class: "evc", text: evd ? plural(evd, "day") + " to " + ev.label : ev.label + " today" }));
  hero.append(h("h1", { text: rd.all.length ? (rd.all.length > 1 ? plural(rd.all.length, "session") : rd.all[0].s.title) : "Rest" }));
  if (!rd.all.length) hero.append(h("p", { class: "lead", text: rd.day.label ? rd.day.label + ". No training planned." : "No training planned." }));
  rd.all.forEach(occ => {
    const log = DB.logs[occ.key], done = isDone(occ), started = !!(log && (log.t0 || Object.keys(log.v || {}).length));
    const blk = h("div", { class: "hs" });
    if (rd.all.length > 1) blk.append(h("h2", { text: occ.s.title }));
    if (occ.extra) blk.append(h("p", { class: "lead", text: occ.own ? "Your extra session." : "Second session, moved from day " + (occ.from + 1) + "." }));
    const lines = occ.s.items.map(it => itemLine(occ, it)).filter(Boolean);
    if (lines.length) blk.append(h("ul", { class: "prev" }, lines.map(l => h("li", null, h("b", { text: l[0] }), h("span", { text: l[1] }), l[2] ? h("i", { text: l[2] }) : null))));
    else if (occ.s.notes) blk.append(h("p", { class: "lead", text: occ.s.notes }));
    blk.append(h("div", { class: "hact" },
      h("button", { type: "button", class: "start" + (done ? " done" : ""), onclick: () => openWorkout(occ) }, done ? "Done: view workout" : started ? "Continue workout" : rd.date > today ? "Preview workout" : "Start workout"),
      log && log.sub ? null : h("button", { type: "button", class: "alt", onclick: () => { ui.sub = occ.key; render(); setTimeout(() => { const c = $("#sub-" + cssId(occ.key)); if (c) c.scrollIntoView({ block: "start" }); }, 30); } }, "Did something else")));
    hero.append(blk);
  });
  v.append(hero);
  if (ui.flash) { v.append(h("div", { class: "banner good", role: "status", text: ui.flash })); ui.flash = ""; }
  if (aw) v.append(h("div", { class: "banner away" }, h("b", { text: "Away: " + (aw.label || "away") }), " (" + fmtShort(aw.from) + " to " + fmtShort(aw.to) + "). " + (rd.all.length ? "Log what you did instead; the plan stays underneath." : "")));
  if (rd.src === "date") v.append(h("div", { class: "banner" }, "You changed this date only. ", h("button", { type: "button", class: "lnk", onclick: () => { delete DB.dates[rd.date]; save(); ui.flash = "This date is back to the program."; render(); } }, "Put it back")));
  else if (rd.src === "cycle") v.append(h("div", { class: "banner", text: "This day has its own plan in cycle " + (inst.k + 1) + "." }));
  if (rd.moved) v.append(h("div", { class: "banner", text: "Moved here from day " + (rd.t + 1) + "." }));
  if (rd.pulled && !rd.occ.length) v.append(h("div", { class: "banner", text: "This day's session moved onto another day as a second session. The day is free." }));
  rd.all.forEach(occ => {
    if (occ.extra) {
      const rm = occ.own ? twoTap("Remove this session", "Tap again to remove", () => { DB.extra[occ.inst.key] = extrasOf(occ.inst).filter(e => e.own !== occ.own); delete DB.own[occ.own]; save(); render(); }, "btn ghost sm")
        : h("button", { type: "button", class: "btn ghost sm", onclick: () => { DB.extra[occ.inst.key] = extrasOf(occ.inst).filter(e => !(e.at === occ.d && e.t === occ.t && e.sid === occ.s.id)); save(); ui.flash = occ.s.title + " is back on day " + (occ.from + 1) + "."; render(); } }, "Put it back on day " + (occ.from + 1));
      v.append(h("div", { class: "row" }, h("span", { class: "small", text: occ.s.title + ":" }), rm, occ.own ? h("button", { type: "button", class: "btn ghost sm", onclick: () => { ui.b = { own: occ.own }; go("build"); } }, "Edit it") : null));
    }
    const log = DB.logs[occ.key];
    if ((log && log.sub) || (aw && !(log && log.done)) || ui.sub === occ.key) v.append(h("div", { class: "card stack", id: "sub-" + cssId(occ.key) }, rd.all.length > 1 ? h("h2", { text: occ.s.title }) : null, subCard(occ)));
  });
  if (!rd.all.length) v.append(restCard(rd));
  if (!ui.sel || ui.sel === today) { const un = upNext(rd.date); if (un) v.append(un); }
  v.append(changeCard(rd), navRow(rd.date), h("figure", { class: "maxim" }, h("blockquote", { text: MAXIM[0] }), h("figcaption", { text: MAXIM[1] })));
}
const cssId = k => String(k).replace(/[^A-Za-z0-9_-]/g, "_");
function upNext(date) {
  const rows = [];
  for (let n = 1; n <= 60 && rows.length < 4; n++) {
    const d = addDays(date, n), rd = dayAt(d); if (!rd || !rd.all) { if (rd && rd.after) break; continue; }
    if (rd.all.length) rows.push(h("button", { type: "button", class: "unr", onclick: () => { ui.sel = d; ui.sub = null; render(); window.scrollTo(0, 0); } },
      h("span", { class: "ud" }, h("b", { text: fmt(d, { month: undefined, day: "numeric", weekday: "short" }) }), h("span", { text: n === 1 ? "Tomorrow" : "In " + n + " days" })),
      h("span", { class: "ut", text: rd.all.map(o => o.s.title).join(" + ") }), mark(rd.all[0].s.type, rd.all.every(isDone) ? "on" : "")));
  }
  return rows.length ? h("section", { class: "stack upnext" }, h("h2", { text: "Up next" }), h("div", { class: "unl" }, rows)) : null;
}
function restCard(rd) {
  const key = "day:" + rd.date, doc = DB.logs[key];
  const occ = { key, s: { title: "Rest", type: "other", items: [] }, date: rd.date, inst: rd.inst };
  return h("div", { class: "card stack" }, h("h2", { text: "Rest day" }),
    field("Notes", area(doc && doc.notes, v => setLog(occ, d => { d.notes = v; d.rest = true; }), "Sleep, soreness, recovery you did", 2)));
}
function navRow(date) {
  const b = (lab, d, aria) => h("button", { type: "button", class: "btn ghost", "aria-label": aria, onclick: () => { ui.sel = d; ui.sub = null; render(); window.scrollTo(0, 0); } }, lab);
  return h("div", { class: "nav3" }, b("‹ Prev", addDays(date, -1), "Previous day"), b("Today", todayISO(), "Go to today"), b("Next ›", addDays(date, 1), "Next day"));
}
function startInput() {
  const i = h("input", { class: "in", type: "date", value: DB.prog.start || todayISO() });
  return h("div", { class: "row" }, i, h("button", { class: "btn", type: "button", onclick: () => { if (!isISO(i.value)) return; DB.prog.start = i.value; save(); render(); } }, "Set start date"));
}

/* ---------------- workout screen ---------------- */
let woI = 0;
function openWorkout(occ) {
  const log = DB.logs[occ.key];
  if (occ.date <= todayISO() && !(log && log.done) && !(log && log.t0)) setLog(occ, d => { d.t0 = Date.now(); });
  ui.wo = { date: occ.date, key: occ.key }; ui.fin = null; ui.sub = null; render(); window.scrollTo(0, 0);
}
function closeWorkout() { ui.wo = null; ui.fin = null; render(); window.scrollTo(0, 0); }
const elapsedTxt = log => { if (!log || !log.t0) return ""; const m = ((log.t1 || Date.now()) - log.t0) / 60000; return m > 0 && m < 24 * 60 ? fmtMin(m) : ""; };
function viewWorkout(v, occ) {
  const s = occ.s, log = DB.logs[occ.key], done = isDone(occ);
  clearInterval(woI);
  const clock = h("span", { class: "clock", id: "woclock", text: elapsedTxt(log) });
  if (log && log.t0 && !log.t1) woI = setInterval(() => { const c = $("#woclock"); if (!c) return clearInterval(woI); c.textContent = elapsedTxt(DB.logs[occ.key]); }, 1000);
  v.append(h("header", { class: "wohead" },
    h("button", { type: "button", class: "back", "aria-label": "Back to the day", onclick: closeWorkout }, "‹"),
    h("div", { class: "wt" }, h("b", { text: s.title }), h("span", null, fmt(occ.date) + (occ.date === todayISO() ? ", today" : ""), clock)),
    h("button", { type: "button", class: "fin" + (done ? " on" : ""), onclick: () => finishWorkout(occ) }, done ? "Done" : "Finish")));
  if (ui.fin === occ.key) v.append(summaryCard(occ));
  if (s.items.some(it => it.hold) && occ.inst && !occ.own) {
    const held = heldBack(occ), asW = !!(log && log.asW);
    if (held) v.append(h("div", { class: "banner" }, h("b", { text: "Held back. " }), "You haven't completed this session in an earlier cycle, so its hold items use the step after your last completed one. ",
      h("button", { type: "button", class: "lnk", onclick: () => { setLog(occ, d => { d.asW = true; }); render(); } }, "Do it as written")));
    else if (asW) v.append(h("div", { class: "banner" }, "Doing it as written. ", h("button", { type: "button", class: "lnk", onclick: () => { setLog(occ, d => { d.asW = false; }); render(); } }, "Back to the held step")));
  }
  if (s.notes) v.append(h("p", { class: "notes card", text: s.notes }));
  const editing = occ.own && (ui.woEdit === occ.key || !s.items.length);
  if (!editing && s.items.some(it => it.type === "lift" || it.type === "cardio" && it.how === "int" || it.type === "list" || it.type === "ticks")) v.append(h("p", { class: "hint", id: "disc-hint", text: "Tap a circle to log it. Tap again to take a rep off. Hold it to change the reps or weight." }));
  if (editing) {
    // your own session: add and change exercises right here
    put(v, h("section", { class: "card woed", "aria-label": "Exercises in " + s.title }, sessionBody(s, null, { adhoc: !!occ.free, occ })),
      s.items.length ? h("button", { type: "button", class: "btn", onclick: () => { ui.woEdit = null; setLog(occ, () => {}); render(); window.scrollTo(0, 0); } }, "Done adding: log it") : null);
    focusNew();
  } else {
    s.items.forEach(it => { const c = itemCard(occ, it); if (c) v.append(c); });
    if (occ.own) v.append(h("button", { type: "button", class: "btn ghost sm", onclick: () => { ui.woEdit = occ.key; render(); } }, "Add or change exercises"));
    else if (!s.items.length) v.append(h("div", { class: "empty", text: "Nothing in this session yet. Add to it in Program." }));
  }
  const nt = area(log && log.notes, x => setLog(occ, d => { d.notes = x; }), "How it went, niggles, what to change", 2);
  put(v, h("details", { class: "fold card", open: !!(log && log.notes) }, h("summary", { text: "Notes" }), nt),
    h("button", { type: "button", class: "start big" + (done ? " done" : ""), onclick: () => finishWorkout(occ) }, done ? "Finished: see the summary" : "Finish workout"),
    done ? h("button", { type: "button", class: "btn ghost", onclick: () => { setLog(occ, d => { d.done = false; delete d.t1; }); ui.fin = null; render(); } }, "Mark it not done") : null,
    occ.free ? twoTap("Delete this session", "Tap again to delete it and its log", () => { delete DB.logs[occ.key]; if (occ.own) delete DB.own[occ.own]; save(); ui.wo = null; ui.fin = null; ui.woEdit = null; ui.flash = s.title + " deleted."; render(); window.scrollTo(0, 0); }, "btn ghost danger") : null);
}
function finishWorkout(occ) {
  if (!isDone(occ)) { setLog(occ, d => { d.done = true; if (d.t0 && !d.t1) d.t1 = Date.now(); }); afterDone(occ); stopTimer(); }
  ui.fin = occ.key; render(); window.scrollTo(0, 0);
}
// what the workout added up to, and what changes next time
function summaryCard(occ) {
  const log = DB.logs[occ.key] || { v: {} }, lifts = occ.s.items.filter(it => it.type === "lift");
  let sets = 0, planned = 0, vol = 0; const prs = [], next = [];
  const nx = Object.assign({}, occ, { key: occ.key + "#next", date: addDays(occ.date, 1) });
  lifts.forEach(it => {
    const V = log.v[it.id] || {}, p = liftPlan(occ, it); planned += p.sets;
    (V.sets || []).forEach(st => { if (st && st.ok) { sets++; vol += (num(st.kg) || 0) * (num(st.reps) || 0); } });
    const b = V.sets ? bestSet(V) : null, prev = bestE1rm(it.name, occ);
    if (b && prev != null && b.e > prev) prs.push(it.name + ": est. 1RM " + fmtKg(b.e) + " " + U());
    if (it.mode !== "pct" && (V.sets || []).some(st => st && st.ok)) {
      const q = liftPlan(nx, it), now = num(V.kg) != null ? num(V.kg) : p.kg;
      if (q.kg != null) next.push([it.name, fmtKg(q.kg) + " " + U(), q.deload ? "deload" : now != null && q.kg > now ? "up " + fmtKg(q.kg - now) : "same weight"]);
    }
  });
  const dur = elapsedTxt(log);
  const box = h("section", { class: "summ", "aria-label": "Workout summary" }, h("h2", { text: "Workout done" }),
    h("div", { class: "stats" }, h("div", { class: "stat" }, h("b", { text: dur || "-" }), h("span", { text: "time" })),
      h("div", { class: "stat" }, h("b", { text: planned ? sets + "/" + planned : String(sets) }), h("span", { text: "work sets" })),
      h("div", { class: "stat" }, h("b", { text: vol ? fmtKg(Math.round(vol)) : "-" }), h("span", { text: U() + " lifted" }))));
  if (prs.length) box.append(h("div", { class: "prl" }, h("b", { text: "Personal bests" }), h("ul", null, prs.map(x => h("li", { text: x })))));
  if (next.length) box.append(h("div", { class: "nextl" }, h("b", { text: "Next time" }), h("ul", null, next.map(x => h("li", null, h("span", { text: x[0] }), h("b", { text: x[1] }), h("i", { text: x[2] }))))));
  box.append(h("button", { type: "button", class: "start", onclick: closeWorkout }, "Back to the day"));
  return box;
}
// marking done: lifts with logged sets update the 1RM (raise only)
function afterDone(occ) {
  const log = DB.logs[occ.key]; if (!log) return;
  Object.values(log.v || {}).forEach(val => { if (val && val.lift) { const b = bestSet(val); if (b) saveRM(val.name, b.e, b.kg, b.reps, occ.date); } });
}
function bestSet(val) {
  let best = null;
  (val.sets || []).forEach(st => { if (!st) return; const kg = num(st.kg), r = num(st.reps); if (st.ok && kg > 0 && r > 0 && r <= 20) { const e = e1rm(kg, r); if (!best || e > best.e) best = { e, kg, reps: r }; } });
  return best;
}
function bestE1rm(name, occ) {
  const k = liftKey(name); let best = null;
  logsByDate().forEach(x => { if (x.key === occ.key || (occ.date && x.date > occ.date)) return; Object.values(x.v || {}).forEach(o => { if (o && o.lift && liftKey(o.name) === k) { const b = bestSet(o); if (b && (best == null || b.e > best)) best = b.e; } }); });
  return best;
}

/* ---------------- discs: tap to log, hold to edit ---------------- */
function disc(o) {
  const b = h("button", { type: "button", class: "disc " + (o.cls || ""), "aria-label": o.label, "aria-describedby": "disc-hint" }, h("span", { class: "dn", text: o.text == null ? "" : String(o.text) }), o.sub ? h("span", { class: "ds", text: o.sub }) : null);
  let tm = 0, held = false;
  const clear = () => { clearTimeout(tm); tm = 0; };
  b.addEventListener("pointerdown", ev => { if (ev.button > 0) return; held = false; clear(); if (o.onHold) tm = setTimeout(() => { held = true; tm = 0; if (navigator.vibrate) navigator.vibrate(15); o.onHold(); }, 480); });
  ["pointerup", "pointerleave", "pointercancel"].forEach(t => b.addEventListener(t, clear));
  b.addEventListener("contextmenu", ev => { ev.preventDefault(); if (o.onHold && !held) { held = true; clear(); o.onHold(); } });
  b.addEventListener("click", ev => { if (held) { held = false; ev.preventDefault(); return; } o.onTap(b); });
  b.addEventListener("keydown", ev => { if ((ev.key === "e" || ev.key === "E") && o.onHold) { ev.preventDefault(); o.onHold(); } });
  return b;
}
function paintDisc(b, o) {
  b.className = "disc " + (o.cls || ""); b.setAttribute("aria-label", o.label);
  $(".dn", b).textContent = o.text == null ? "" : String(o.text);
  let sb = $(".ds", b); if (o.sub) { if (!sb) { sb = h("span", { class: "ds" }); b.append(sb); } sb.textContent = o.sub; } else if (sb) sb.remove();
  if (!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
}
// a bottom sheet for the hold and weight editors
function sheet(title, body, actions) {
  closeSheet();
  const wrap = h("div", { class: "sheetw", id: "sheet", onclick: ev => { if (ev.target === wrap) closeSheet(); } });
  const box = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title }, h("h2", { text: title }), body, h("div", { class: "sact" }, actions));
  wrap.append(box); document.body.append(wrap);
  wrap.addEventListener("keydown", ev => { if (ev.key === "Escape") closeSheet(); });
  setTimeout(() => { const f = $("input,button", box); if (f) f.focus(); }, 30);
}
function closeSheet() { const s = $("#sheet"); if (s) s.remove(); }
function stepper(val, step, onSet, label, im) {
  const i = h("input", { class: "in", value: val == null ? "" : String(val), inputmode: im || "decimal", "aria-label": label, autocomplete: "off", enterkeyhint: "done" });
  i.addEventListener("input", () => onSet(i.value));
  const bump = d => { const x = Math.max(0, (num(i.value) || 0) + d); i.value = fmtKg(Math.round(x * 1000) / 1000); onSet(i.value); };
  return h("div", { class: "stepper" }, h("button", { type: "button", "aria-label": "Less", onclick: () => bump(-step) }, "−"), i, h("button", { type: "button", "aria-label": "More", onclick: () => bump(step) }, "+"));
}

/* ---------------- item cards ---------------- */
const restOf = it => { const r = String((it.type === "lift" ? liftCfg(it).rest : it.rest) || "").trim(); if (!r) return num(DB.set.rest) || 0; return r.indexOf(":") >= 0 ? (parseTime(r) || 0) * 60 : (num(r) || 0); };
function itemCard(occ, it) {
  const log = DB.logs[occ.key], val = log && log.v ? log.v[it.id] : null, k = stepOf(occ, it), held = it.hold && occ.inst && k < occ.inst.k;
  const put = fn => setLog(occ, d => { d.v[it.id] = d.v[it.id] || {}; fn(d.v[it.id]); });
  if (it.type === "note") return it.text ? h("p", { class: "notes card", text: it.text }) : null;
  if (it.type === "lift") return liftCard(occ, it);
  if (it.type === "cardio") return cardioCard(occ, it, val || {}, k, held, put);
  const box = h("section", { class: "ex" });
  if (it.type === "list") {
    const rounds = parseInt(cyc(it.rounds, k), 10) || 0, V = val || {};
    box.append(h("div", { class: "exh" }, h("h3", { text: it.name || "Circuit" }), rounds ? h("span", { class: "spec", text: plural(rounds, "round") + (it.rest ? ", rest " + it.rest : "") }) : null));
    if (it.rows.length) box.append(h("div", { class: "tw" }, h("table", { class: "rx" }, h("tr", null, h("th", { text: "Exercise" }), h("th", { text: "Reps / dist" }), h("th", { text: "Load" })),
      it.rows.map(r => h("tr", null, h("td", { text: r.name }), h("td", { text: cyc(r.reps, k) }), h("td", { text: cyc(r.load, k) || "" }))))));
    if (rounds) box.append(tickRow("Rounds", rounds, V.n || 0, n => { put(o => { o.list = true; o.name = it.name; o.n = n; }); }, String(it.rest || "").trim() && occ.date === todayISO() ? restOf(it) : 0));
    it.rows.filter(r => LOADED.test(cyc(r.load, k) || "")).forEach(r => {
      const last = lastWeight(r.name, occ), cur = V.w && V.w[r.name];
      const i = inp(cur != null ? cur : (last ? last.kg : ""), x => put(o => { o.list = true; o.name = it.name; o.w = o.w || {}; o.w[r.name] = x; }), { im: "decimal", label: r.name + " weight", ph: U(), cls: cur == null && last ? "pre" : "" });
      box.append(h("div", { class: "flds" }, h("div", { class: "f" }, h("span", null, r.name), h("span", { class: "small", text: "Program: " + cyc(r.load, k) + (cur == null && last ? ". Last: " + last.kg + " on " + fmtShort(last.date) : "") })), i));
    });
    box.append(field("Time", inp(V.time, x => put(o => { o.list = true; o.name = it.name; o.time = x; }), { ph: "mm:ss" })));
    return box;
  }
  if (it.type === "ticks") { const n = parseInt(cyc(it.n, k), 10) || 0, V = val || {}; box.append(h("div", { class: "exh" }, h("h3", { text: it.label || "Rounds" })), tickRow(it.label || "Rounds", n, V.n || 0, x => put(o => { o.ticks = true; o.label = it.label; o.n = x; }), 0)); return box; }
  if (it.type === "fields") {
    const V = (val && val.f) || {};
    box.append(h("div", { class: "flds" }, it.labels.filter(Boolean).map(l => field(l, inp(V[l], x => put(o => { o.fields = true; o.f = o.f || {}; o.f[l] = x; }), { im: /notes?|felt|where/i.test(l) ? "text" : "decimal" })))));
    return box;
  }
  return null;
}
// round or tick discs: tap one to fill up to it
function tickRow(label, n, cur, onSet, restSec) {
  const row = h("div", { class: "discs", role: "group", "aria-label": label }), bs = [];
  const paint = () => bs.forEach((b, j) => paintDisc(b, { cls: j < cur ? "ok" : "", text: j + 1, label: label + " " + (j + 1) + (j < cur ? ", done" : "") }));
  for (let i = 1; i <= Math.min(n, 30); i++) {
    const b = disc({ cls: i <= cur ? "ok" : "", text: i, label: label + " " + i + (i <= cur ? ", done" : ""), onTap: () => { const now = cur === i ? i - 1 : i; cur = now; paint(); onSet(now); if (now === i && restSec && i < n) startTimer(restSec, label); } });
    bs.push(b); row.append(b);
  }
  return row;
}
function lastWeight(name, occ) {
  const L = logsByDate().filter(x => x.key !== occ.key && (!occ.date || x.date < occ.date));
  for (let i = L.length - 1; i >= 0; i--) for (const id in (L[i].v || {})) { const o = L[i].v[id]; if (o && o.w && num(o.w[name]) > 0) return { kg: o.w[name], date: L[i].date }; }
  return null;
}

/* ---------------- lifts ---------------- */
function liftCard(occ, it) {
  const plan = liftPlan(occ, it), rest = restOf(it), restM = restMissOf(it), held = it.hold && occ.inst && plan.step < occ.inst.k, name = it.name || "Lift";
  const cur = () => (DB.logs[occ.key] && DB.logs[occ.key].v[it.id]) || { sets: [] };
  const put = fn => setLog(occ, d => { const o = d.v[it.id] = d.v[it.id] || { lift: true, sets: [] }; o.lift = true; o.name = it.name; o.pct = plan.pct; o.rr = plan.rr; o.n = plan.sets; if (plan.pct && o.rm0 == null) o.rm0 = num(DB.rm[liftKey(it.name)]) || 0; o.sets = o.sets || []; fn(o); });
  const V = cur(), kgNow = () => { const x = num(cur().kg); return x != null ? x : plan.kg; };
  const top = plan.rr ? plan.rr[1] : 5, low = plan.rr ? plan.rr[0] : top;
  const box = h("section", { class: "ex lift", "aria-label": name });
  const loadTxt = it.mode === "pct" ? (plan.pct ? plan.pct.join("-") + "% of 1RM" : "% of 1RM") : "";
  const wbtn = h("button", { type: "button", class: "wbtn", "aria-label": "Weight for " + name + ", change it or see the plates" });
  const paintW = () => { const x = kgNow(); wbtn.innerHTML = ""; wbtn.append(...[x != null ? h("b", { text: fmtKg(x) }) : h("b", { class: "q", text: it.mode === "free" ? "Your pick" : "Set weight" }), x != null ? h("span", { text: U() }) : null].filter(Boolean)); };
  paintW();
  wbtn.addEventListener("click", () => weightSheet(occ, it, plan, kgNow(), put));
  box.append(h("div", { class: "exh" }, h("div", null, h("h3", { text: name }), h("span", { class: "spec", text: plan.sets + " × " + plan.reps + (loadTxt ? ", " + loadTxt : "") + (held ? ", held step " + (plan.step + 1) : "") })), wbtn));
  if (plan.why) box.append(h("p", { class: "why" + (plan.deload ? " dl" : ""), text: plan.why }));
  if (it.mode === "pct" && plan.pct && !num(DB.rm[liftKey(it.name)])) {
    const rmIn = inp("", () => {}, { im: "decimal", ph: U(), label: name + " 1RM" });
    rmIn.addEventListener("change", () => { const y = num(rmIn.value); if (!y) return; const kk = liftKey(it.name); DB.rm[kk] = y; DB.rmsrc[kk] = { date: todayISO() }; save(); render(); });
    box.append(h("div", { class: "awrow" }, h("span", { class: "small", text: "Your 1RM for " + name }), h("div", { style: "width:110px" }, rmIn)));
  }
  // warm-up sets: not in history or 1RMs; the rest timer starts after the last one
  const k0 = kgNow();
  if (wuOn(it) && k0 > 0) {
    const W = warmups(k0, it.name);
    if (W.length) {
      const wrow = h("div", { class: "discs wu", role: "group", "aria-label": "Warm-up sets" });
      W.forEach((w, j) => {
        const isOn = () => !!((cur().wu || [])[j]);
        const lab = () => "Warm-up " + (j + 1) + ": " + w.reps + " at " + fmtKg(w.kg) + " " + U() + (isOn() ? ", done" : "");
        const b = disc({ cls: "w" + (isOn() ? " ok" : ""), text: w.reps, sub: fmtKg(w.kg), label: lab(), onTap: btn => {
          const on = !isOn(); put(o => { o.wu = Array.isArray(o.wu) ? o.wu : []; o.wu[j] = on; });
          paintDisc(btn, { cls: "w" + (on ? " ok" : ""), text: w.reps, sub: fmtKg(w.kg), label: lab() });
          if (on && j === W.length - 1 && rest && occ.date === todayISO()) startTimer(rest, name);
        } });
        wrow.append(b);
      });
      box.append(h("div", { class: "dlab" }, h("span", { text: "Warm-up" }), h("span", { class: "small", text: plural(W.length, "set") + ", no rest until the last" })), wrow);
    }
  }
  // work sets
  const n = Math.max(plan.sets, (V.sets || []).length), est = h("div", { class: "est", "aria-live": "polite" }), row = h("div", { class: "discs", role: "group", "aria-label": "Work sets" });
  const stOf = i => (cur().sets || [])[i] || {}, logged = st => !!(st && (st.ok || (st.reps != null && st.reps !== "")));
  const look = i => {
    const st = stOf(i), on = logged(st), r = on ? num(st.reps) : null, kg = on ? num(st.kg) : kgNow(), own = on && st.own && kg != null && kg !== kgNow();
    return { cls: on ? (r >= low ? "ok" : "miss") : "", text: on ? r : top, sub: own ? fmtKg(kg) : "", label: "Set " + (i + 1) + (on ? ": " + r + " reps at " + fmtKg(kg) + " " + U() + (r < low ? ", missed" : "") : ", " + top + " reps to do") };
  };
  const paintEst = () => {
    est.innerHTML = ""; const b = bestSet(cur()); if (!b) return;
    const kk = liftKey(it.name), saved = num(DB.rm[kk]), prevBest = bestE1rm(it.name, occ);
    est.append(h("span", { text: "Est. 1RM " + fmtKg(b.e) + " " + U() + " from " + fmtKg(b.kg) + " × " + b.reps + "." }));
    if (prevBest != null && b.e > prevBest) est.append(h("span", { class: "pr", text: "Personal best" }));
    if (saved && b.e < saved) est.append(h("button", { type: "button", class: "mini-btn", onclick: () => { DB.rm[kk] = b.e; DB.rmsrc[kk] = { kg: b.kg, reps: b.reps, date: occ.date }; save(); toast("1RM for " + name + " set to " + fmtKg(b.e) + " " + U() + "."); paintEst(); } }, "Use as 1RM"));
    else if (saved && b.e > saved * 1.3) est.append(h("button", { type: "button", class: "mini-btn", onclick: () => { DB.rm[kk] = b.e; DB.rmsrc[kk] = { kg: b.kg, reps: b.reps, date: occ.date }; save(); paintEst(); } }, "Well above your 1RM: use it"));
  };
  const btns = [];
  for (let i = 0; i < n; i++) {
    const b = disc(Object.assign(look(i), {
      onTap: btn => {
        if (kgNow() == null && it.mode !== "free") { weightSheet(occ, it, plan, null, put); toast("Set the weight first."); return; }
        const st = stOf(i), r = logged(st) ? num(st.reps) : null, nx = r == null ? top : r > 0 ? r - 1 : null;
        put(o => { o.sets[i] = nx == null ? {} : { kg: st.own ? st.kg : (kgNow() != null ? String(kgNow()) : ""), reps: String(nx), ok: true, own: st.own || undefined }; });
        paintDisc(btn, look(i)); paintEst();
        if (nx != null) {
          if (i < n - 1 && occ.date === todayISO()) startTimer(nx >= low ? rest : restM, name + (nx >= low ? "" : ", missed set"));
          const bb = bestSet(cur()); if (bb) saveRM(it.name, bb.e, bb.kg, bb.reps, occ.date);
        }
      },
      onHold: () => setSheet(occ, it, plan, i, put, () => { paintDisc(btns[i], look(i)); paintEst(); })
    }));
    btns.push(b); row.append(b);
  }
  box.append(h("div", { class: "dlab" }, h("span", { text: "Work sets" }), h("span", { class: "small", text: rest ? "Rest " + fmtMin(rest / 60) + ", " + fmtMin(restM / 60) + " after a miss" : "" })), row, est);
  box.append(h("div", { class: "row" }, h("button", { type: "button", class: "mini-btn", onclick: () => { put(o => { o.sets.length = Math.max(o.sets.length, n); o.sets.push({}); }); render(); } }, "+ Set"),
    rest ? h("button", { type: "button", class: "mini-btn", onclick: () => startTimer(rest, name) }, "Rest " + fmtMin(rest / 60)) : null));
  paintEst();
  return box;
}
// hold on a set: change its reps or weight
function setSheet(occ, it, plan, i, put, after) {
  const st = ((DB.logs[occ.key] && DB.logs[occ.key].v[it.id] && DB.logs[occ.key].v[it.id].sets) || [])[i] || {}, cur = (DB.logs[occ.key] && DB.logs[occ.key].v[it.id]) || {};
  const today = num(cur.kg) != null ? num(cur.kg) : plan.kg, top = plan.rr ? plan.rr[1] : 5;
  let reps = st.reps != null && st.reps !== "" ? st.reps : String(top), kg = st.kg != null && st.kg !== "" ? st.kg : (today != null ? fmtKg(today) : "");
  sheet("Set " + (i + 1) + ", " + (it.name || "Lift"), h("div", { class: "stack" }, field("Reps", stepper(reps, 1, x => { reps = x; }, "Reps", "numeric")), field("Weight (" + U() + ") for this set", stepper(kg, stepKg(), x => { kg = x; }, "Weight"))), [
    h("button", { type: "button", class: "btn", onclick: () => { const r = num(reps), w = num(kg); put(o => { o.sets.length = Math.max(o.sets.length, i); o.sets[i] = r == null ? {} : { kg: w != null ? String(w) : "", reps: String(Math.round(r)), ok: true, own: w != null && w !== today ? true : undefined }; }); closeSheet(); after(); } }, "Save"),
    h("button", { type: "button", class: "btn ghost", onclick: () => { put(o => { o.sets[i] = {}; }); closeSheet(); after(); } }, "Clear set"),
    h("button", { type: "button", class: "btn ghost", onclick: closeSheet }, "Cancel")]);
}
// tap the weight: change today's weight and see the plates
function weightSheet(occ, it, plan, kg, put) {
  let w = kg != null ? fmtKg(kg) : "";
  const plates = h("p", { class: "plates" }), wl = h("ul", { class: "wul" });
  const paint = () => {
    const x = num(w); plates.textContent = x > 0 ? platesText(x) : "Enter a weight to see the plates.";
    wl.innerHTML = ""; if (x > 0 && wuOn(it)) warmups(x, it.name).forEach((s, j) => wl.append(h("li", null, h("b", { text: "Warm-up " + (j + 1) + ": " + s.reps + " × " + fmtKg(s.kg) + " " + U() }), h("span", { text: platesText(s.kg) }))));
  };
  sheet(it.name || "Weight", h("div", { class: "stack" }, field("Today's weight (" + U() + ")", stepper(w, stepKg(), x => { w = x; paint(); }, "Today's weight")),
    plan.why ? h("p", { class: "small", text: "Plan: " + (plan.kg != null ? fmtKg(plan.kg) + " " + U() + ". " : "") + plan.why + "." }) : null, h("b", { text: "Plates" }), plates, wl), [
    h("button", { type: "button", class: "btn", onclick: () => { const x = num(w); put(o => { if (x != null && x !== plan.kg) o.kg = String(x); else delete o.kg; }); closeSheet(); render(); } }, "Save"),
    h("button", { type: "button", class: "btn ghost", onclick: closeSheet }, "Close")]);
  paint();
}

/* ---------------- cardio ---------------- */
const restSecs = r => { r = String(r || "").trim(); if (!r) return 0; return r.indexOf(":") >= 0 ? (parseTime(r) || 0) * 60 : (num(r) || 0); };
function cardioTarget(it, k) {
  const sp = it.sport, u = SU(sp), Z = hrZones(), zn = parseInt(it.zone, 10), tgt = [];
  const n0 = parseInt(cyc(it.reps, k), 10) || 0, rd = num(cyc(it.rdist, k)), rs = cyc(it.rest, k), perT = it.per === "time";
  if (it.how === "int") tgt.push((n0 ? n0 + " × " : "") + (perT ? (cyc(it.rtime, k) || "reps") : (rd ? fmtD(sp, rd) : "reps")) + (rs ? ", rest " + rs : ""));
  else { const dist = cyc(it.dist, k), time = cyc(it.time, k); if (dist) tgt.push(dist + " " + u); if (time) tgt.push(time); }
  const load = hasLoad(sp) ? cyc(it.load, k) : ""; if (load) tgt.push(load + " " + U() + " load");
  if (zn >= 1 && zn <= 5) tgt.push("zone " + zn + (Z ? " (" + Z.z[zn - 1].lo + " to " + Z.z[zn - 1].hi + " bpm)" : ""));
  return tgt;
}
function cardioCard(occ, it, V, k, held, put) {
  const sp = it.sport, u = SU(sp), pool = num(it.pool), isInt = it.how === "int";
  const n0 = parseInt(cyc(it.reps, k), 10) || 0, rd = num(cyc(it.rdist, k)), rt = parseTime(cyc(it.rtime, k)), rs = cyc(it.rest, k), perT = it.per === "time";
  const box = h("section", { class: "ex cardio", "aria-label": cardioName(it) }), tgt = cardioTarget(it, k);
  box.append(h("div", { class: "exh" }, h("div", null, h("h3", { text: cardioName(it) }), tgt.length ? h("span", { class: "spec", text: tgt.join(", ") + (held ? " (held step " + (k + 1) + ")" : "") }) : null)));
  if (it.desc) box.append(h("p", { class: "notes", text: it.desc }));
  const cur = () => (DB.logs[occ.key] && DB.logs[occ.key].v[it.id]) || {};
  const tag = o => { o.cardio = true; o.name = cardioName(it); o.sport = sp; if (isInt) { o.how = "int"; o.per = it.per; o.rdist = rd; o.rtime = rt; } else delete o.how; };
  const out = h("div", { class: "why", "aria-live": "polite" });
  const lapsTxt = d => sp === "swim" && pool > 0 && d > 0 ? ", " + (Math.round(d / pool * 10) / 10) + " laps of " + fmtD(sp, pool) : "";
  if (isInt) {
    // interval reps as discs: tap = done as planned, hold = enter the rep's time (or distance)
    const n = Math.max(n0, (Array.isArray(V.reps) ? V.reps : []).length, 1), rest = restSecs(rs), row = h("div", { class: "discs", role: "group", "aria-label": "Reps" }), btns = [];
    const val = i => (cur().reps || [])[i];
    const look = i => { const x = val(i), on = x != null && x !== "", m = on && x !== "✓" ? (perT ? num(x) : parseTime(x)) : null;
      return { cls: on ? "ok" : "", text: on ? (x === "✓" ? "✓" : perT ? x : fmtMin(m)) : i + 1, sub: (() => { if (!(on && m && !perT && rd)) return ""; const pc = rateFmt(sp, rateOf(sp, rd, m)).replace(/ .*/, ""); return pc === fmtMin(m) ? "" : pc; })(), label: "Rep " + (i + 1) + (on ? (x === "✓" ? ", done" : ": " + x) : ", to do") }; };
    const paint = () => {
      const R = cur().reps || [], done = R.filter(x => x != null && x !== ""), vals = R.map(x => x && x !== "✓" ? (perT ? num(x) : parseTime(x)) : null);
      const ok = vals.filter(x => x > 0), td = perT ? ok.reduce((a, x) => a + x, 0) : done.length * (rd || 0), tt = perT ? ok.length * (rt || 0) : ok.reduce((a, x) => a + x, 0), r = perT ? rateOf(sp, td, tt) : rateOf(sp, ok.length * (rd || 0), tt);
      const timeTxt = !tt ? "" : perT || ok.length === done.length ? " in " + fmtMin(tt) : " (" + ok.length + " timed, " + fmtMin(tt) + ")";
      out.textContent = done.length ? plural(done.length, "rep") + (td ? ", " + fmtD(sp, td) : "") + timeTxt + (r ? ", average " + rateFmt(sp, r) : "") + lapsTxt(td) : "";
    };
    const setRep = (i, x) => put(o => { tag(o); o.reps = Array.isArray(o.reps) ? o.reps : []; o.reps.length = Math.max(o.reps.length, i); o.reps[i] = x; });
    for (let i = 0; i < n; i++) {
      const b = disc(Object.assign(look(i), {
        onTap: btn => { const on = !(val(i) != null && val(i) !== ""); setRep(i, on ? "✓" : ""); paintDisc(btn, look(i)); paint(); if (on && rest && i < n - 1 && occ.date === todayISO()) startTimer(rest, cardioName(it)); },
        onHold: () => {
          let x = val(i) && val(i) !== "✓" ? val(i) : "";
          sheet("Rep " + (i + 1) + ", " + cardioName(it), field(perT ? "Distance (" + u + ")" : "Time (m:ss)", inp(x, y => { x = y; }, { im: perT ? "decimal" : "text", ph: perT ? (fineUnit(sp) ? "400" : "1.2") : "1:45", label: perT ? "Distance" : "Time" })), [
            h("button", { type: "button", class: "btn", onclick: () => { setRep(i, normT(x) || "✓"); closeSheet(); paintDisc(btns[i], look(i)); paint(); } }, "Save"),
            h("button", { type: "button", class: "btn ghost", onclick: () => { setRep(i, ""); closeSheet(); paintDisc(btns[i], look(i)); paint(); } }, "Clear rep"),
            h("button", { type: "button", class: "btn ghost", onclick: closeSheet }, "Cancel")]);
        } }));
      btns.push(b); row.append(b);
    }
    box.append(h("div", { class: "dlab" }, h("span", { text: "Reps" }), h("span", { class: "small", text: "Hold a rep to enter its " + (perT ? "distance" : "time") })), row,
      h("div", { class: "row" }, h("button", { type: "button", class: "mini-btn", onclick: () => { put(o => { tag(o); o.reps = Array.isArray(o.reps) ? o.reps : []; o.reps.length = Math.max(o.reps.length, n); o.reps.push(""); }); render(); } }, "+ Rep"),
        rest ? h("button", { type: "button", class: "mini-btn", onclick: () => startTimer(rest, cardioName(it)) }, "Rest " + fmtMin(rest / 60)) : null), out);
    paint();
  } else {
    // one effort: a done disc, a stopwatch, a lap counter for swims, then the numbers
    const dist = cyc(it.dist, k), time = cyc(it.time, k);
    const ins = {};
    const paint = () => { const o = cur(), d = num(o.dist), t = parseTime(o.time), r = rateOf(sp, d, t); out.textContent = r ? rateName(sp) + " " + rateFmt(sp, r) + lapsTxt(d) : lapsTxt(d).replace(/^, /, ""); };
    const mk = (f, lab, ph, im) => { ins[f] = inp(V[f], x => { put(o => { tag(o); o[f] = x; }); paint(); }, { ph, im, label: lab }); return field(lab, ins[f]); };
    const look = () => ({ cls: cur().ok ? "ok big" : "big", text: cur().ok ? "✓" : "Done", label: cur().ok ? cardioName(it) + ", done" : "Mark " + cardioName(it) + " done" });
    const dd = disc(Object.assign(look(), { onTap: btn => {
      const on = !cur().ok;
      put(o => { tag(o); o.ok = on; if (on) { if (!o.dist && num(dist) != null) o.dist = dist; if (!o.time && time) o.time = time; } });
      if (on) { if (ins.dist && !ins.dist.value && cur().dist) ins.dist.value = cur().dist; if (ins.time && !ins.time.value && cur().time) ins.time.value = cur().time; }
      paintDisc(btn, look()); paint();
    } }));
    const sw = h("button", { type: "button", class: "swb" }), swt = h("span", { class: "swt" });
    let swI = 0;
    const paintSw = () => { const t0 = cur().sw0; sw.textContent = t0 ? "Stop" : "Start timer"; sw.classList.toggle("on", !!t0); swt.textContent = t0 ? fmtMin((Date.now() - t0) / 60000) : ""; };
    sw.addEventListener("click", () => {
      const t0 = cur().sw0;
      if (t0) { const m = (Date.now() - t0) / 60000; put(o => { tag(o); delete o.sw0; o.time = fmtMin(m); }); if (ins.time) ins.time.value = cur().time; clearInterval(swI); paint(); }
      else { put(o => { tag(o); o.sw0 = Date.now(); }); swI = setInterval(() => { if (!document.body.contains(swt)) return clearInterval(swI); paintSw(); }, 1000); }
      paintSw();
    });
    if (cur().sw0) swI = setInterval(() => { if (!document.body.contains(swt)) return clearInterval(swI); paintSw(); }, 1000);
    paintSw();
    const tools = h("div", { class: "cdo" }, dd, h("div", { class: "stack" }, h("span", { class: "small", text: "Tap Done to log the plan" + (dist || time ? " (" + [dist ? dist + " " + u : "", time].filter(Boolean).join(", ") + ")" : "") + ", or time it." }), h("div", { class: "row" }, sw, swt)));
    box.append(tools);
    if (sp === "swim" && pool > 0) {
      const lc = h("b", { class: "lapn" });
      const paintL = () => { lc.textContent = String(cur().laps || 0); };
      const bump = d => { put(o => { tag(o); o.laps = Math.max(0, (o.laps || 0) + d); o.dist = String(Math.round(o.laps * pool)); }); if (ins.dist) ins.dist.value = cur().dist; paintL(); paint(); };
      box.append(h("div", { class: "laps" }, h("button", { type: "button", class: "lapb", onclick: () => bump(1) }, "+ Lap"), h("div", { class: "lapc" }, lc, h("span", { text: "laps of " + fmtD(sp, pool) })), h("button", { type: "button", class: "mini-btn", "aria-label": "Take a lap off", onclick: () => bump(-1) }, "−")));
      paintL();
    }
    const load = hasLoad(sp) ? cyc(it.load, k) : "";
    box.append(h("div", { class: "flds" + (hasLoad(sp) ? " c3" : "") }, mk("dist", "Distance (" + u + ")", dist || "", "decimal"), mk("time", "Time", time || "mm:ss", "text"), hasLoad(sp) ? mk("load", "Load (" + U() + ")", load || "", "decimal") : null), out);
    paint();
  }
  if (it.hr || it.rpe) {
    const extra = h("div", { class: "stack" });
    if (it.hr) {
      const zl = h("span", { class: "small" });
      const pz = () => { const b = num(cur().hr), z = b ? zoneOf(b) : null; zl.textContent = !b ? "" : z == null ? "Add your heart rates in Setup to see your zone." : z === 0 ? "Below zone 1" : "Zone " + z; };
      extra.append(h("div", { class: "awrow hrrow" }, h("span", null, "Average heart rate (bpm)", h("br"), zl), h("div", { style: "width:110px" }, inp(V.hr, x => { put(o => { tag(o); o.hr = x; }); pz(); }, { im: "numeric", label: "Average heart rate" }))));
      pz();
    }
    if (it.rpe) {
      const g = h("div", { class: "rpe", role: "group", "aria-label": "Effort, 1 to 10" });
      for (let i = 1; i <= 10; i++) g.append(h("button", { type: "button", "aria-pressed": String(+V.rpe === i), onclick: () => { const on = +cur().rpe !== i; put(o => { tag(o); if (on) o.rpe = i; else delete o.rpe; }); $$("button", g).forEach((b, j) => b.setAttribute("aria-pressed", String(on && j + 1 === i))); } }, String(i)));
      extra.append(h("div", { class: "f" }, h("span", { class: "fl", text: "Effort (RPE): 1 easy, 10 flat out" }), g));
    }
    box.append(extra);
  }
  return box;
}

/* ---------------- did something else ---------------- */
const SUB_TYPES = ["Run", "Walk / hike", "Ruck", "Swim", "Gym", "Bike", "Sport", "Other", "Rest / recovery"], SUB_REST = "Rest / recovery";
function subCard(occ) {
  const log = DB.logs[occ.key], cur = Object.assign({ what: "", type: "", mins: "", km: "", kg: "", notes: "" }, (log && log.sub) || {});
  const saveS = () => setLog(occ, d => { d.sub = Object.assign({}, cur); });
  const box = h("div", { class: "stack" }, h("h3", { text: "What you did instead" }));
  const isRest = cur.type === SUB_REST;
  const chips = h("div", { class: "seg", role: "group", "aria-label": "Type" }, SUB_TYPES.map(t => h("button", { type: "button", "aria-pressed": String(cur.type === t), onclick: () => {
    const was = cur.type === SUB_REST; cur.type = cur.type === t ? "" : t;
    if (cur.type === SUB_REST && isDone(occ)) setLog(occ, d => { d.done = false; });
    saveS(); ui.sub = occ.key; render(); if (cur.type === SUB_REST && !was) setTimeout(() => { const n = $("#sub-" + cssId(occ.key) + " textarea"); if (n) n.focus(); }, 30);
  } }, t)));
  const nt = area(cur.notes, x => { cur.notes = x; saveS(); }, isRest ? "Why: recalled to work, sick, sore, travel, and any recovery you did" : "Where, how it felt", isRest ? 4 : 2);
  if (isRest) box.append(chips, field("Why you rested, and any recovery", nt), h("p", { class: "small", text: "A rest day never counts as the planned session." }));
  else {
    const f = (k, l, im, ph) => field(l, inp(cur[k], x => { cur[k] = x; saveS(); }, { im, ph }));
    const done = isDone(occ);
    const ct = h("button", { type: "button", class: "done", "aria-pressed": String(done) }, done ? "✓ Counts as the planned session" : "Count it as the planned session");
    ct.addEventListener("click", () => { const on = !isDone(occ); setLog(occ, d => { d.done = on; d.sub = Object.assign({}, cur); }); render(); });
    box.append(f("what", "What you did", "text", "e.g. 12 km coastal hike with a 15 kg pack"), chips,
      h("div", { class: "flds c3" }, f("mins", "Minutes", "numeric"), f("km", "Distance (" + DU() + ")", "decimal"), f("kg", "Load (" + U() + ")", "decimal")),
      field("Notes", nt), ct, h("p", { class: "small", text: "Counting it marks the planned session done, so held items step up next cycle." }));
  }
  if (log && log.sub) box.append(h("button", { type: "button", class: "btn ghost sm", onclick: () => { setLog(occ, d => { delete d.sub; }); ui.sub = null; render(); } }, "Remove this entry"));
  else if (!awayOf(occ.date)) box.append(h("button", { type: "button", class: "btn ghost sm", onclick: () => { ui.sub = null; render(); } }, "Cancel"));
  return box;
}

/* ---------------- change this day ---------------- */
function changeCard(rd) {
  const inst = rd.inst, d = rd.d, body = h("div", { class: "stack" });
  const sw = h("select", { class: "in", "aria-label": "Swap this day with" }, h("option", { value: "" }, "Swap this day with…"));
  for (let p = 0; p < inst.len; p++) { if (p === d) continue; const o = resolveDay(inst, p); sw.append(h("option", { value: String(p) }, "Day " + (p + 1) + ", " + fmt(o.date) + ": " + (o.all.length ? o.all.map(x => x.s.title).join(" + ") : "Rest"))); }
  sw.addEventListener("change", () => { if (sw.value === "") return; const p = +sw.value; swapDays(inst, d, p); ui.flash = "Swapped with day " + (p + 1) + ". Logs stay with each session."; render(); window.scrollTo(0, 0); });
  const add = h("select", { class: "in", "aria-label": "Add a second session" }, h("option", { value: "" }, "Add another session today…"));
  for (let p = 0; p < inst.len; p++) { if (p === d) continue; const o = resolveDay(inst, p); o.occ.forEach(x => add.append(h("option", { value: p + "|" + x.s.id }, "From day " + (p + 1) + ": " + x.s.title))); }
  add.append(h("option", { value: "own" }, "Write my own session"));
  add.addEventListener("change", () => {
    if (!add.value) return;
    const list = extrasOf(inst).slice();
    if (add.value === "own") { const id = uid(); DB.own[id] = newSession("Extra session", "other"); list.push({ at: d, own: id }); DB.extra[inst.key] = list; save(); ui.b = { own: id }; go("build"); return; }
    const [p, sid] = add.value.split("|"), t = permOf(inst)[+p];
    list.push({ at: d, t, sid }); DB.extra[inst.key] = list; save(); ui.flash = "Added as a second session. Day " + (+p + 1) + " loses that session."; render(); window.scrollTo(0, 0);
  });
  const changed = permOf(inst).some((v, i) => v !== i) || extrasOf(inst).length;
  body.append(h("p", { class: "small", text: "Swap days within this cycle, do two sessions on one day, or change just this date. Logs stay with each session." }), sw, add,
    h("button", { type: "button", class: "btn ghost", onclick: () => { if (!DB.dates[rd.date]) DB.dates[rd.date] = clone(rd.day); save(); ui.b = { date: rd.date }; go("build"); } }, rd.src === "date" ? "Edit this date" : "Change this date only"),
    changed ? h("button", { type: "button", class: "btn ghost", onclick: () => { delete DB.moves[inst.key]; (extrasOf(inst)).forEach(e => { if (e.own) delete DB.own[e.own]; }); delete DB.extra[inst.key]; save(); ui.flash = "This cycle is back as planned."; render(); } }, "Put this cycle back as planned") : null);
  return h("details", { class: "fold card", open: ui.card === "change" ? true : null }, h("summary", { text: changed ? "Change this day (cycle changed)" : "Change this day" }), body);
}
/* ---------------- plan ---------------- */
function cycleStats(inst) {
  let n = 0, done = 0;
  for (let p = 0; p < inst.len; p++) { const rd = resolveDay(inst, p); rd.all.forEach(o => { n++; if (isDone(o)) done++; }); }
  return { n, done };
}
function miniStrip(inst) {
  const row = h("div", { class: "mini", "aria-hidden": "true" }), today = todayISO();
  for (let p = 0; p < inst.len; p++) { const rd = resolveDay(inst, p), o = rd.all[0]; row.append(o ? mark(o.s.type, (rd.all.every(isDone) ? "on" : "") + (rd.date === today ? " now" : "")) : h("span", { class: "mk r" + (rd.date === today ? " now" : ""), text: "" })); }
  return row;
}
function viewPlan(v) {
  if (!DB.prog) return viewWelcome(v);
  if (DB.prog.free) return viewHistory(v);
  if (ui.pc) { const inst = instByKey(ui.pc); if (inst) return viewCycle(v, inst); ui.pc = null; }
  const P = DB.prog, now = isISO(P.start) ? instAt(todayISO()) : null, nowKey = now && now.inst ? now.inst.key : "";
  v.append(h("h1", { text: "Plan" }));
  v.append(h("p", { class: "small", text: P.name + ": " + plural(P.phases.length, "phase") + ", " + plural(progLen(), "day") + (isISO(P.start) ? ", from " + fmt(P.start, { year: "numeric" }) + " to " + fmt(addDays(P.start, progLen() - 1), { year: "numeric" }) : "") + (P.loop ? ". Repeats from the top when it ends." : ".") }));
  if (!isISO(P.start)) v.append(h("div", { class: "card stack" }, h("p", { text: "No start date yet, so the plan has no dates." }), startInput()));
  const lap = now && now.inst ? now.inst.lap : 0;
  P.phases.forEach((ph, pi) => {
    const g = h("section", { class: "stack" }, h("h2", { text: ph.name }), h("p", { class: "small", text: plural(ph.reps, "cycle") + " of " + plural(ph.len, "day") }));
    allInsts(lap).filter(x => x.pi === pi).forEach(inst => {
      const st = cycleStats(inst);
      g.append(h("button", { type: "button", class: "cy" + (inst.key === nowKey ? " now" : ""), onclick: () => { ui.pc = inst.key; render(); window.scrollTo(0, 0); } },
        h("span", { class: "id", text: String(inst.k + 1) }),
        h("div", null, h("div", { class: "t", text: "Cycle " + (inst.k + 1) + (inst.key === nowKey ? ", now" : "") }), h("div", { class: "d", text: inst.start ? fmtShort(inst.start) + " to " + fmtShort(addDays(inst.start, inst.len - 1)) : "Undated" })),
        h("span", { class: "cnt", text: st.done + "/" + st.n }), miniStrip(inst)));
    });
    v.append(g);
  });
}
function viewCycle(v, inst) {
  v.append(h("button", { type: "button", class: "btn ghost sm", onclick: () => { ui.pc = null; render(); } }, "‹ All cycles"));
  v.append(h("div", null, h("h1", { text: inst.ph.name + ", cycle " + (inst.k + 1) }), h("p", { class: "small", text: inst.start ? fmt(inst.start) + " to " + fmt(addDays(inst.start, inst.len - 1)) : "" })));
  const list = h("div", { class: "card" });
  for (let p = 0; p < inst.len; p++) {
    const rd = resolveDay(inst, p), aw = awayOf(rd.date);
    const notes = [aw ? "Away" + (aw.label ? " (" + aw.label + ")" : "") : "", rd.src === "date" ? "Changed for this date" : "", rd.moved ? "Moved from day " + (rd.t + 1) : "", rd.extra.length ? plural(rd.extra.length, "extra session") : ""].filter(Boolean);
    rd.all.forEach(o => { const l = DB.logs[o.key]; if (l && l.sub) notes.push(l.sub.type === SUB_REST ? "Rested" : "Did instead: " + (l.sub.what || l.sub.type || "other")); if (heldBack(o)) notes.push("Held back"); });
    const done = rd.all.length && rd.all.every(isDone);
    list.append(h("button", { type: "button", class: "drow", onclick: () => { ui.sel = rd.date; ui.tab = "today"; ui.pc = null; render(); window.scrollTo(0, 0); } },
      h("span", { class: "dn" }, h("b", { text: "Day " + (p + 1) }), rd.date ? fmtShort(rd.date) : ""),
      h("div", null, h("div", { class: "tt", text: rd.all.length ? rd.all.map(o => o.s.title).join(" + ") : "Rest" }), notes.length ? h("div", { class: "pl", text: notes.join(". ") + "." }) : (rd.day.label ? h("div", { class: "pl", text: rd.day.label }) : null)),
      rd.all.length ? h("span", { class: "ck" + (done ? " on" : ""), "aria-label": done ? "Done" : "Not done" }) : h("span")));
  }
  v.append(list);
  if (permOf(inst).some((x, i) => x !== i) || extrasOf(inst).length) v.append(h("button", { type: "button", class: "btn ghost", onclick: () => { delete DB.moves[inst.key]; extrasOf(inst).forEach(e => { if (e.own) delete DB.own[e.own]; }); delete DB.extra[inst.key]; save(); render(); } }, "Put this cycle back as planned"));
  v.append(h("button", { type: "button", class: "btn ghost", onclick: () => { ui.b = { phase: inst.ph.id, cyc: inst.k }; go("build"); } }, "Change this cycle's plan"));
}


/* ---------------- history: with no program dates, Plan becomes what you've done ---------------- */
const weekOf = d => addDays(d, -((new Date(dnum(d) * 864e5).getUTCDay() + 6) % 7));
const hasContent = x => !!(x && isISO(x.date) && !x.rest && (x.done || x.sub || x.notes || Object.values(x.v || {}).some(o => o && Object.keys(o).length)));
// a log in plain lines: each lift's sets, each effort, circuits, ticks, logged fields, notes
function logLines(x) {
  const out = [];
  Object.values(x.v || {}).forEach(o => {
    if (!o) return;
    if (o.lift) {
      const S = (o.sets || []).filter(st => st && (st.ok || num(st.reps) != null) && num(st.kg) != null), g = [];
      S.forEach(st => { const kg = fmtKg(num(st.kg)), r = st.reps != null && st.reps !== "" ? st.reps : "?"; if (g.length && g[g.length - 1].kg === kg) g[g.length - 1].r.push(r); else g.push({ kg, r: [r] }); });
      if (g.length) out.push([o.name || "Lift", g.map(z => z.kg + " " + U() + " × " + z.r.join(", ")).join("; ")]);
    } else if (o.cardio) {
      const e = cEff(o), bits = [e.dist ? fmtD(e.sp, e.dist) : "", e.time ? "in " + fmtMin(e.time) : "", e.reps ? plural(e.reps, "rep") : "", num(o.hr) ? o.hr + " bpm" : "", num(o.rpe) ? "RPE " + o.rpe : ""].filter(Boolean);
      if (bits.length || o.ok) out.push([o.name || sportLabel(e.sp), bits.join(", ") || "done"]);
    } else if (o.list) { const w = Object.keys(o.w || {}).filter(k => o.w[k]).map(k => k + " " + o.w[k] + " " + U()); out.push([o.name || "Circuit", [o.n ? plural(o.n, "round") : "", o.time ? "in " + o.time : "", w.join(", ")].filter(Boolean).join(", ") || "logged"]); }
    else if (o.ticks) out.push([o.label || "Ticks", String(o.n || 0)]);
    else if (o.fields) Object.keys(o.f || {}).forEach(k => { if (o.f[k]) out.push([k, o.f[k]]); });
  });
  if (x.sub) out.push([x.sub.type === SUB_REST ? "Rested" : "Did instead", [x.sub.what || x.sub.type, x.sub.mins ? x.sub.mins + " min" : "", x.sub.km ? x.sub.km + " " + DU() : ""].filter(Boolean).join(", ")]);
  if (x.notes) out.push(["Notes", x.notes]);
  return out;
}
function logHead(x) {
  const lifts = Object.values(x.v || {}).filter(o => o && o.lift && (o.sets || []).some(st => st && st.ok));
  const vol = lifts.reduce((a, o) => a + (o.sets || []).reduce((b, st) => b + (st && st.ok ? (num(st.kg) || 0) * (num(st.reps) || 0) : 0), 0), 0);
  const cs = Object.values(x.v || {}).filter(o => o && o.cardio).map(cEff).filter(e => e.dist || e.time);
  const bits = [lifts.length ? plural(lifts.length, "lift") + (vol ? ", " + fmtKg(Math.round(vol)) + " " + U() + " lifted" : "") : "", cs.length ? cs.map(e => [e.dist ? fmtD(e.sp, e.dist) : "", e.time ? fmtMin(e.time) : ""].filter(Boolean).join(" in ")).join(", ") : ""].filter(Boolean);
  return bits.join(". ") || (x.done ? "Done" : "Started");
}
function viewHistory(v) {
  const all = Object.values(DB.logs).filter(hasContent).sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : (b.t0 || b.at || 0) - (a.t0 || a.at || 0));
  v.append(h("h1", { text: "History" }));
  if (!all.length) { v.append(h("div", { class: "card stack" }, h("p", { text: "Nothing logged yet." }), h("p", { class: "small", text: "Sessions you log on Today land here, newest first, a week at a time." }), h("button", { type: "button", class: "btn", onclick: () => go("today") }, "Log a session"))); return; }
  const wk = {}; all.forEach(x => { const w = weekOf(x.date); (wk[w] = wk[w] || []).push(x); });
  const weeks = Object.keys(wk).sort().reverse(), shown = ui.hn || 8, today = todayISO();
  v.append(h("p", { class: "small", text: plural(all.length, "session") + " logged since " + fmt(all[all.length - 1].date, { year: "numeric" }) + "." }));
  weeks.slice(0, shown).forEach(w => {
    const xs = wk[w], sec = h("section", { class: "stack hweek" }, h("h2", null, w === weekOf(today) ? "This week" : "Week of " + fmt(w), h("span", { class: "small", text: " " + plural(xs.length, "session") })));
    xs.forEach(x => {
      const lines = logLines(x), canOpen = x.free && (x.own ? DB.own[x.own] : slotOf(x.fs));
      sec.append(h("details", { class: "hrow" }, h("summary", null, mark(x.type, x.done ? "on" : ""), h("span", { class: "ht" }, h("b", { text: x.title || "Session" }), h("span", { class: "small", text: fmt(x.date, { month: "short", day: "numeric", weekday: "short" }) + ". " + logHead(x) }))),
        h("div", { class: "stack hbody" }, lines.length ? h("dl", { class: "hl" }, lines.map(l => [h("dt", { text: l[0] }), h("dd", { text: l[1] })])) : h("p", { class: "small", text: "Nothing logged in it." }),
          canOpen ? h("button", { type: "button", class: "btn ghost sm", onclick: () => { ui.sel = x.date; ui.wo = { date: x.date, key: x.key }; ui.fin = null; go("today"); } }, "Open the workout") : null)));
    });
    v.append(sec);
  });
  if (weeks.length > shown) v.append(h("button", { type: "button", class: "btn ghost", onclick: () => { ui.hn = shown + 8; render(); } }, "Show 8 more weeks"));
}
/* ---------------- welcome ---------------- */
function viewWelcome(v) {
  if (ui.su && !ui.incoming) return viewGuide(v);
  v.append(h("div", { class: "hero" },
    h("span", { class: "phiw", "aria-hidden": "true", html: '<svg class="phi" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="6" ry="5"/><path d="M12 3.5v17M9.8 3.5h4.4M9.8 20.5h4.4"/></svg>' }),
    h("h1", { text: "Askesis" }),
    h("p", { text: "Greek for training. The Stoic Musonius Rufus taught that we are body and soul, so we train both." })));
  if (ui.incoming) return viewIncoming(v);
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Build your own" }),
    h("p", { text: "Tell Askesis about you and your goals, then lay out your program: its phases, how many days each cycle runs, and what each day holds." }),
    h("button", { type: "button", class: "btn", onclick: () => startGuide(1) }, "Set up your program")));
  const file = h("input", { type: "file", accept: "application/json,.json", class: "hidden" });
  file.addEventListener("change", () => readFile(file, x => { if (x && x.prog) adoptProgram(x.prog, true); else if (x && x.db) restoreBackup(x); else toast("That file isn't an Askesis program or backup."); }));
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Got a link or file?" }), h("p", { class: "small", text: "Open a shared program link in this browser and it loads here. A program file or a backup loads from the button below." }),
    h("button", { type: "button", class: "btn ghost", onclick: () => file.click() }, "Load a file"), file));
}
function viewIncoming(v) {
  const p = ui.incoming;
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Load " + p.name + "?" }),
    h("p", { text: plural(p.phases.length, "phase") + ", " + plural(p.phases.reduce((a, ph) => a + ph.len * ph.reps, 0), "day") + ". " + p.phases.map(ph => ph.name + ": " + plural(ph.reps, "cycle") + " of " + plural(ph.len, "day")).join("; ") + "." }),
    p.note ? h("p", { class: "small", text: p.note }) : null,
    DB.prog ? h("p", { class: "small", text: "This replaces " + DB.prog.name + ". Your logs, 1RMs, measurements and goals stay." } ) : null,
    h("button", { type: "button", class: "btn", onclick: () => { const x = ui.incoming; ui.incoming = null; adoptProgram(x, true); } }, "Use this program"),
    h("button", { type: "button", class: "btn ghost", onclick: () => { ui.incoming = null; render(); } }, "Not now")));
}
function adoptProgram(p, askStart) {
  const keepStart = DB.prog && DB.prog.start;
  DB.prog = normProg(clone(p)); DB.prog.id = uid();
  if (!isISO(DB.prog.start) && !DB.prog.free) DB.prog.start = keepStart || todayISO();
  save(); ui.b = null; ui.sel = null;
  ui.flash = DB.prog.free ? DB.prog.name + " is set up with no dates: train when you can and Askesis keeps your place." : DB.prog.name + " is set up, starting " + fmt(DB.prog.start, { year: "numeric" }) + ". Change the start date or anything else in Program.";
  go(askStart ? "build" : "today");
}

/* ---------------- program builder ---------------- */
const phaseById = id => DB.prog && DB.prog.phases.find(p => p.id === id);
function crumbs(parts) {
  return h("nav", { class: "crumbs", "aria-label": "Where you are" }, parts.map((p, i) => i < parts.length - 1 ? [h("button", { type: "button", onclick: () => { if (p[1] === "today") { ui.b = null; go("today"); return; } ui.b = p[1]; render(); window.scrollTo(0, 0); } }, p[0]), h("span", { text: "›" })] : h("span", { text: p[0] })));
}
function viewBuild(v) {
  if (!DB.prog || ui.su) return viewWelcome(v);
  if (ui.flash) { v.append(h("div", { class: "banner good", role: "status", text: ui.flash })); ui.flash = ""; }
  const b = ui.b || {};
  if (b.own) return buildOwn(v, b);
  if (b.date) return b.sess ? buildSession(v, b) : buildDay(v, b);
  if (b.phase && phaseById(b.phase) && b.sess) return buildSession(v, b);
  buildProgram(v, b);
  focusNew();
}
// after adding an item, put the cursor in its name box
function focusNew() { const id = ui.focus; if (!id) return; ui.focus = null; setTimeout(() => { const el = $('[data-focus="' + id + '"]'); if (el) { el.focus(); el.scrollIntoView({ block: "center" }); } }, 30); }
// append children, skipping empty ones (append() would print "null")
const put = (el, ...k) => { el.append(...k.flat(Infinity).filter(x => x != null && x !== false)); return el; };
const RULES = [["none", "As written"], ["linear", "Add weight"], ["double", "Double progression"]];
// one line on how a lift moves: progression, deload, rest, warm-ups
function ruleText(c, it) {
  const inc = fmtKg(num(c.inc) || stepKg()) + " " + U(), dlN = parseInt(c.dlN, 10), dlP = num(c.dlPct), rest = (it ? restOf(it) : (String(c.rest || "").trim() ? (String(c.rest).indexOf(":") >= 0 ? (parseTime(c.rest) || 0) * 60 : num(c.rest)) : num(DB.set.rest))) || 0;
  const t = [c.rule === "linear" ? "Adds " + inc + " when every rep is made" : c.rule === "double" ? "Double progression, adds " + inc : "As written"];
  if (c.rule !== "none" && dlN > 0 && dlP > 0) t.push("deload " + fmtKg(dlP) + "% after " + plural(dlN, "miss", "misses"));
  if (rest) t.push("rest " + fmtMin(rest / 60));
  return t.join(", ");
}
function buildProgram(v, b) {
  const P = DB.prog, ph = phaseById(b.phase) || P.phases[0], pi = P.phases.indexOf(ph), here = b.phase === ph.id, k = here && b.cyc != null ? b.cyc : null, open = here ? b.day : null;
  v.append(h("h1", { id: "bname", text: P.name }));
  const nm = inp(P.name, x => { P.name = x || "My program"; save(); $("#pname").textContent = P.name; $("#bname").textContent = P.name; }, { label: "Program name" });
  const st = h("input", { class: "in", type: "date", value: P.start || "" }); st.addEventListener("change", () => { if (isISO(st.value)) { P.start = st.value; save(); render(); } });
  const when = P.free ? h("div", { class: "f" }, h("span", { class: "fl", text: "Dates" }), h("p", { class: "small" }, "None: train when you can and Askesis keeps your place. ", h("button", { type: "button", class: "lnk", onclick: () => go("setup") }, "Change in Setup"))) : field("Day 1 is on", st);
  v.append(h("details", { class: "fold card", open: !P.free && !isISO(P.start) ? true : null }, h("summary", null, h("span", null, "Program details", h("span", { class: "sumx", text: P.free ? "No dates" + (P.loop ? ", repeats" : "") : isISO(P.start) ? "Day 1 on " + fmt(P.start, { year: "numeric" }) + (P.loop ? ", repeats" : "") : "No start date yet" }))),
    h("div", { class: "stack" }, field("Name", nm), when, field("About this program", area(P.note, x => { P.note = x; save(); }, "Goal, source, anything someone you share it with should know", 2)),
      h("div", { class: "f" }, h("span", { class: "fl", text: "When it ends" }), seg([["stop", "Stop"], ["loop", "Repeat from the top"]], P.loop ? "loop" : "stop", x => { P.loop = x === "loop"; save(); render(); }, "When it ends")))));
  v.append(defaultsCard());
  if (P.phases.length > 1) v.append(h("div", { class: "f" }, h("span", { class: "fl", text: "Phase" }), seg(P.phases.map(x => [x.id, x.name]), ph.id, id => { ui.b = { phase: id }; ui.ix = null; render(); }, "Phase")));
  v.append(phaseCard(ph, pi, k));
  const days = h("section", { class: "stack" }, h("h2", { text: P.free ? (P.phases.length > 1 ? ph.name + ": routines, in order" : "Routines, in order") : P.phases.length > 1 ? ph.name + ": days" : "Days" }),
    P.free ? h("p", { class: "small", text: "Finish one and the next is up on Today, whenever you train. Empty ones are skipped." }) : null,
    k != null ? h("div", { class: "banner" }, "Editing cycle " + (k + 1) + " only. ", h("button", { type: "button", class: "lnk", onclick: () => { ui.b = { phase: ph.id }; render(); } }, "Edit every cycle")) : null);
  ph.days.forEach((d0, t) => days.append(dayCard(ph, t, k, open === t)));
  v.append(days, shareCard());
}
function defaultsCard() {
  const D = DB.prog.def, rr = () => render();
  const f = (key, l, o) => { const i = inp(D[key], x => { D[key] = normT(x); save(); }, o || {}); i.addEventListener("change", rr); return field(l, i, o && o.hint); };
  const sum = D.sets + " × " + D.reps + ", " + ruleText(D).charAt(0).toLowerCase() + ruleText(D).slice(1);
  return h("details", { class: "fold card", open: ui.dopen ? true : null, ontoggle: ev => { ui.dopen = ev.currentTarget.open; } }, h("summary", null, h("span", null, "Lift defaults", h("span", { class: "sumx", text: sum }))),
    h("div", { class: "stack" },
      h("p", { class: "small", text: "New lifts start with these sets and reps. Every lift follows the rest unless you change it under More on that lift." }),
      h("div", { class: "flds" }, f("sets", "Sets", { im: "numeric" }), f("reps", "Reps", { ph: "5 or 8-12" })),
      h("div", { class: "f" }, h("span", { class: "fl", text: "Progression" }), seg(RULES, D.rule, x => { D.rule = x; save(); rr(); }, "Progression")),
      D.rule !== "none" ? h("div", { class: "flds c3" }, f("inc", "Add (" + U() + ")", { im: "decimal", ph: String(stepKg()) }), f("dlN", "Deload after misses", { im: "numeric", ph: "3" }), f("dlPct", "Deload by %", { im: "decimal", ph: "10" })) : null,
      D.rule !== "none" ? h("p", { class: "small", text: "A miss repeats the weight. Misses in a row at the same weight drop it by the deload %. 0 turns deloads off. StrongLifts uses 3 and 10%." }) : null,
      h("div", { class: "flds" }, f("rest", "Rest after a set", { ph: fmtMin((num(DB.set.rest) || 0) / 60) }), f("restMiss", "Rest after a miss", { ph: fmtMin((num(DB.set.restMiss) || 300) / 60) })),
      h("div", { class: "f" }, h("span", { class: "fl", text: "Warm-up sets" }), seg([["", "Barbell lifts"], ["on", "Every lift"], ["off", "Off"]], D.wu || "", x => { D.wu = x; save(); rr(); }, "Warm-up sets"))));
}
function phaseCard(ph, pi, k) {
  const P = DB.prog;
  const len = inp(ph.len, x => { const n = clamp(parseInt(x, 10) || ph.len, 1, 42); lenTo = n === ph.len ? null : n; }, { im: "numeric", label: "Days per cycle" }); let lenTo = null;
  len.addEventListener("change", () => { if (lenTo == null) return; const n = lenTo; lenTo = null;
    if (n < ph.len && ph.days.slice(n).some(d => d.sessions.length)) { toast("Days " + (n + 1) + " to " + ph.len + " have sessions. Clear them first."); len.value = ph.len; return; }
    while (ph.days.length < n) ph.days.push(restDay()); ph.days.length = n; ph.len = n; Object.keys(ph.over).forEach(c => Object.keys(ph.over[c]).forEach(t => { if (+t >= n) delete ph.over[c][t]; })); save(); render(); });
  const reps = inp(ph.reps, x => { ph.reps = clamp(parseInt(x, 10) || ph.reps, 1, 104); save(); }, { im: "numeric", label: "Cycles" });
  reps.addEventListener("change", () => render());
  const cycOpts = [["all", "Every cycle"]].concat(Array.from({ length: Math.min(ph.reps, 52) }, (_, i) => ["c" + i, "Cycle " + (i + 1) + (ph.over[i] && Object.keys(ph.over[i]).length ? " (has its own days)" : "")]));
  const csel = h("select", { class: "in", "aria-label": "Which cycle to edit" }, cycOpts.map(([v2, l]) => h("option", { value: v2 }, l))); csel.value = k == null ? "all" : "c" + k;
  csel.addEventListener("change", () => { ui.b = { phase: ph.id, cyc: csel.value === "all" ? null : +csel.value.slice(1) }; ui.ix = null; render(); });
  const addPh = () => { const n = { id: uid(), name: "Phase " + (P.phases.length + 1), len: ph.len, reps: 4, days: [], over: {} }; for (let i = 0; i < n.len; i++) n.days.push(restDay()); P.phases.push(n); save(); ui.b = { phase: n.id }; render(); };
  return h("details", { class: "fold card", open: ui.popen ? true : null, ontoggle: ev => { ui.popen = ev.currentTarget.open; } },
    h("summary", null, h("span", null, P.phases.length > 1 ? ph.name : "Cycle", h("span", { class: "sumx", text: P.free ? plural(ph.len, "routine") + " a cycle, " + plural(ph.reps, "cycle") : plural(ph.len, "day") + " a cycle, " + plural(ph.reps, "cycle") + ", " + plural(ph.len * ph.reps, "day") + " in all" }))),
    h("div", { class: "stack" }, field("Phase name", inp(ph.name, x => { ph.name = x || "Phase"; save(); })), h("div", { class: "flds" }, field(P.free ? "Routines per cycle" : "Days per cycle", len), field("Cycles", reps)),
      h("p", { class: "small", text: P.free ? "A cycle is one pass through the routines. Values typed by cycle (8, 9, 10) step up each pass." : "A cycle is the run of days that repeats: 7 for a week, 8 or 10 for a shift roster." }),
      field("Editing", csel, "Give one cycle its own version of a day (a test week, say)."),
      h("div", { class: "row" }, h("button", { type: "button", class: "btn ghost sm", onclick: addPh }, "+ Add a phase"),
        h("button", { type: "button", class: "btn ghost sm", onclick: () => { const c = clone(ph); c.id = uid(); c.name = ph.name + " (copy)"; P.phases.splice(pi + 1, 0, c); save(); ui.b = { phase: c.id }; render(); } }, "Duplicate phase"),
        pi > 0 ? h("button", { type: "button", class: "btn ghost sm", onclick: () => { P.phases.splice(pi - 1, 0, P.phases.splice(pi, 1)[0]); save(); render(); } }, "Move earlier") : null,
        P.phases.length > 1 ? twoTap("Delete phase", "Tap again to delete " + ph.name, () => { P.phases.splice(pi, 1); save(); ui.b = null; render(); }, "btn ghost sm danger") : null)));
}
function dayCard(ph, t, k, open) {
  const own = k != null && ph.over[k] && ph.over[k][t], d = own || ph.days[t], b = { phase: ph.id, day: t, cyc: k };
  const head = h("button", { type: "button", class: "dayh", "aria-expanded": String(!!open), onclick: () => { ui.b = open ? { phase: ph.id, cyc: k } : b; ui.ix = null; render(); if (!open) setTimeout(() => { const c = $("#day-" + t); if (c) c.scrollIntoView({ block: "start" }); }, 30); } },
    h("span", { class: "dn" }, h("b", { text: (isFree() ? "" : "Day ") + (t + 1) }), d.label ? h("span", { text: d.label }) : null),
    h("span", { class: "dt" }, d.sessions.length ? d.sessions.map(s => mark(s.type)) : null, h("span", { text: d.sessions.length ? d.sessions.map(s => s.title).join(" + ") : isFree() ? "Empty, skipped" : "Rest" }), own ? h("span", { class: "small", text: " (cycle " + (k + 1) + " version)" }) : null),
    h("span", { class: "ed", text: open ? "Close" : "Edit" }));
  const card = h("section", { class: "dayc" + (open ? " open" : "") + (d.sessions.length ? "" : " rest"), id: "day-" + t, "aria-label": (isFree() ? "Routine " : "Day ") + (t + 1) }, head);
  if (!open) { const lines = d.sessions.reduce((a, s) => a.concat(s.items.map(itemSummary)), []); if (lines.length) card.append(h("p", { class: "dsum", text: lines.join(", ") })); return card; }
  card.append(dayEditor(d, b, ph, own));
  return card;
}
// one day's editor: label, its session inline (or a list when it has two or more), add and copy
function dayEditor(d, b, ph, own) {
  const box = h("div", { class: "stack dayed" });
  if (b.cyc != null && !b.date) {
    if (!own) { box.append(h("div", { class: "banner" }, "Cycle " + (b.cyc + 1) + " uses the plan for every cycle on this day. ", h("button", { type: "button", class: "lnk", onclick: () => { ph.over[b.cyc] = ph.over[b.cyc] || {}; ph.over[b.cyc][b.day] = cloneDay(ph.days[b.day], true); save(); render(); } }, "Make a cycle " + (b.cyc + 1) + " version"))); return box; }
    box.append(h("div", { class: "banner" }, "Cycle " + (b.cyc + 1) + " has its own version of this day. ", h("button", { type: "button", class: "lnk", onclick: () => { delete ph.over[b.cyc][b.day]; save(); render(); } }, "Go back to the plan for every cycle")));
  }
  box.append(field("Label (optional)", inp(d.label, x => { d.label = x; save(); }, { ph: isFree() ? "e.g. Push day, Long run" : "e.g. Day shift, Monday, Long day" })));
  const rm = s => () => { d.sessions.splice(d.sessions.indexOf(s), 1); if (!d.sessions.length) d.rest = true; save(); render(); };
  if (d.sessions.length === 1) box.append(sessionBody(d.sessions[0], rm(d.sessions[0])));
  else d.sessions.forEach((s, i) => box.append(h("div", { class: "row", style: "flex-wrap:nowrap" },
    h("button", { type: "button", class: "bitem", onclick: () => { ui.b = Object.assign({}, b, { sess: s.id }); ui.ix = null; render(); window.scrollTo(0, 0); } },
      h("div", null, h("div", { class: "t" }, mark(s.type), " ", s.title), h("div", { class: "d", text: s.items.length ? s.items.map(itemSummary).join(", ") : "Nothing in it yet" })), h("span", { text: "›" })),
    h("button", { type: "button", class: "mini-btn", "aria-label": "Move " + s.title + " up", disabled: i === 0 ? true : null, onclick: () => { d.sessions.splice(i - 1, 0, d.sessions.splice(i, 1)[0]); save(); render(); } }, "↑"))));
  const copy = h("select", { class: "in", "aria-label": "Copy sessions from another day" }, h("option", { value: "" }, "Copy from another day…"));
  DB.prog.phases.forEach(p2 => p2.days.forEach((x, t) => { if (x.sessions.length && x !== d) copy.append(h("option", { value: p2.id + "|" + t }, (DB.prog.phases.length > 1 ? p2.name + ", d" : "D") + "ay " + (t + 1) + ": " + x.sessions.map(s => s.title).join(" + "))); }));
  copy.addEventListener("change", () => { if (!copy.value) return; const [pid, t] = copy.value.split("|"); cloneDay(phaseById(pid).days[+t], false).sessions.forEach(s => d.sessions.push(s)); d.rest = false; save(); render(); });
  box.append(h("div", { class: "addses" }, h("button", { type: "button", class: "btn ghost sm", onclick: () => { d.sessions.push(newSession(d.sessions.length ? "Session " + (d.sessions.length + 1) : "Session", "strength")); d.rest = false; save(); render(); } }, d.sessions.length ? "+ Another session" : "+ Add a session"), copy.options.length > 1 ? copy : null));
  return box;
}
function buildDay(v, b) {
  const ref = editDayRef(b), d = ref.day;
  v.append(crumbs([["Today", "today"], [fmt(b.date), b]]));
  v.append(h("h1", { text: fmtLong(b.date) }));
  v.append(h("div", { class: "banner" }, "Changes here apply to " + fmt(b.date) + " only. ", h("button", { type: "button", class: "lnk", onclick: () => { delete DB.dates[b.date]; save(); ui.sel = b.date; ui.flash = "This date is back to the program."; go("today"); } }, "Put it back to the program")));
  v.append(h("div", { class: "card" }, dayEditor(d, b, null, null)), h("button", { type: "button", class: "btn", onclick: () => { ui.b = null; ui.sel = b.date; go("today"); } }, "Back to the day"));
  focusNew();
}
// copy a day; keepIds keeps session and item ids so a cycle's version still counts as the same session for hold steps
function cloneDay(d, keepIds) { const c = clone(d); if (!keepIds) c.sessions.forEach(s => { s.id = uid(); s.items.forEach(it => { it.id = uid(); }); }); return c; }
function itemSummary(it) {
  switch (it.type) {
    case "lift": { const w = it.mode === "kg" && cyc(it.load, 0) ? " " + cyc(it.load, 0) + " " + U() : it.mode === "pct" && it.load ? " " + cyc(it.load, 0) + "%" : ""; return (it.name || "Lift") + " " + cyc(it.sets, 0) + "×" + cyc(it.reps, 0) + w; }
    case "cardio": return cardioName(it) + (it.how === "int" ? (it.reps ? " " + cyc(it.reps, 0) + "×" + (it.per === "time" ? cyc(it.rtime, 0) : it.rdist ? cyc(it.rdist, 0) + " " + SU(it.sport) : "") : ", intervals") : (it.dist ? " " + cyc(it.dist, 0) + " " + SU(it.sport) : ""));
    case "list": return (it.name || "Circuit") + (it.rounds ? ", " + plural(parseInt(cyc(it.rounds, 0), 10) || 0, "round") : "");
    case "fields": return "Log " + it.labels.filter(Boolean).join(", ");
    case "ticks": return (it.label || "Ticks") + " ×" + cyc(it.n, 0);
    default: return "Note";
  }
}
function buildOwn(v, b) {
  const s = DB.own[b.own]; if (!s) { ui.b = null; return buildProgram(v, {}); }
  v.append(crumbs([["Today", "today"], ["Your extra session", b]]), h("h1", { text: s.title }));
  v.append(h("div", { class: "card" }, sessionBody(s, null)), h("button", { type: "button", class: "btn", onclick: () => { ui.b = null; go("today"); } }, "Back to the day"));
  focusNew();
}
function buildSession(v, b) {
  const ref = editDayRef(b), s = ref.day.sessions.find(x => x.id === b.sess);
  if (!s) { ui.b = Object.assign({}, b, { sess: null }); return render(); }
  const back = Object.assign({}, b, { sess: null });
  if (b.date) v.append(crumbs([["Today", "today"], [fmt(b.date), back], [s.title, b]]));
  else v.append(crumbs([["Program", { phase: ref.ph.id, cyc: b.cyc }], ["Day " + (b.day + 1), back], [s.title, b]]));
  v.append(h("h1", { text: s.title }), h("div", { class: "card" }, sessionBody(s, () => { ref.day.sessions.splice(ref.day.sessions.indexOf(s), 1); save(); ui.b = back; render(); })),
    h("button", { type: "button", class: "btn", onclick: () => { ui.b = back; ui.ix = null; render(); window.scrollTo(0, 0); } }, "Done"));
  focusNew();
}
const LIFT_NAMES = () => { const out = new Set(); (DB.prog ? DB.prog.phases : []).forEach(ph => ph.days.forEach(d => d.sessions.forEach(s => s.items.forEach(it => { if (it.type === "lift" && it.name) out.add(it.name); })))); return Array.from(out).sort(); };
const ADD_TYPES = [["lift", "Lift"], ["cardio", "Cardio"], ["list", "Circuit"], ["fields", "Things to log"], ["ticks", "Tick boxes"], ["note", "Note"]];
// a session: title and type on one row, one compact row per exercise, then add buttons and instructions
function sessionBody(s, onRemove, o) {
  const box = h("div", { class: "stack sessb" });
  const tsel = h("select", { class: "in", "aria-label": "Session type" }, TYPES.map(t => h("option", { value: t[0] }, t[2]))); tsel.value = s.type;
  tsel.addEventListener("change", () => { s.type = tsel.value; save(); render(); });
  box.append(h("div", { class: "strow" }, field("Session", inp(s.title, x => { s.title = x || "Session"; save(); }, { label: "Session title" })), field("Type", tsel)));
  box.append(h("datalist", { id: "liftnames" }, LIFT_NAMES().map(n => h("option", { value: n }))));
  if (s.items.length) box.append(h("div", { class: "irows" }, s.items.map((it, i) => itemRow(s, it, i, o))));
  else box.append(h("p", { class: "small", text: "Nothing in it yet. Add a lift, some cardio or anything else." }));
  box.append(h("div", { class: "addrow", role: "group", "aria-label": "Add to " + s.title }, h("span", { class: "fl", text: "Add" }),
    ADD_TYPES.map(([kk, l]) => h("button", { type: "button", class: "chip", onclick: () => { const it = newItem(kk); if (o && o.adhoc && kk === "lift") it.rule = "none"; s.items.push(it); save(); ui.ix = kk === "lift" || kk === "note" || kk === "fields" ? null : it.id; ui.focus = it.id; render(); } }, "+ " + l))));
  box.append(h("details", { class: "fold", open: s.notes ? true : null }, h("summary", { text: "Instructions" }), area(s.notes, x => { s.notes = x; save(); }, "Warm-up, how hard, anything to remember", 3)));
  if (onRemove) box.append(twoTap("Remove this session", "Tap again to remove it", onRemove, "btn ghost sm danger"));
  return box;
}
// one exercise as a compact row; More opens the rest of its settings
function itemRow(s, it, i, o) {
  const open = ui.ix === it.id, row = h("div", { class: "irow" + (open ? " open" : "") });
  const set = key => x => { it[key] = x; save(); };
  const title = it.type === "lift" ? it.name || "Lift" : it.type === "cardio" ? cardioName(it) : it.type === "list" ? it.name || "Circuit" : it.type === "ticks" ? it.label || "Tick boxes" : it.type === "fields" ? "Things to log" : "Note";
  const more = h("button", { type: "button", class: "more", "aria-expanded": String(open), "aria-label": (open ? "Close the options for " : "More options for ") + title, onclick: () => { ui.ix = open ? null : it.id; render(); } }, open ? "Close" : "More");
  // a box that holds a by-cycle list (8, 9, 10) widens to fit it
  const sm = (v0, key, o) => { o = Object.assign({ cls: "n" }, o); const cy = x => String(x || "").indexOf(",") >= 0; if (cy(v0)) o.cls += " cy"; return inp(v0, (x, el) => { it[key] = x; save(); el.classList.toggle("cy", cy(x)); }, o); };
  const unit = t => h("span", { class: "u", text: t });
  if (it.type === "lift") {
    const name = inp(it.name, set("name"), { ph: "Lift, e.g. Back squat", label: "Lift name" }); name.setAttribute("list", "liftnames"); name.dataset.focus = it.id;
    // in a session of your own, a lift you've done before fills in last time's sets, reps and weight
    if (o && o.adhoc) name.addEventListener("change", () => { const L = lastLift(it.name, o.occ); if (!L) return; const V = L.val, rr = V.rr;
      it.sets = String(V.n || (V.sets || []).length || it.sets); if (rr) it.reps = rr[0] === rr[1] ? String(rr[0]) : rr[0] + "-" + rr[1]; const w = workKg(V); if (w != null) { it.mode = "kg"; it.load = fmtKg(w); } save(); render(); });
    const own = LKEYS.some(kk => it[kk] != null && it[kk] !== "");
    row.append(h("div", { class: "itop" }, name, more),
      h("div", { class: "iq" }, sm(it.sets, "sets", { label: "Sets", im: "text" }), unit("×"), sm(it.reps, "reps", { label: "Reps" }),
        it.mode === "free" ? unit("weight on the day") : [unit("at"), sm(it.load, "load", { label: it.mode === "pct" ? "% of 1RM" : "Weight in " + U(), ph: it.mode === "pct" ? "70" : "", cls: "n w" }), unit(it.mode === "pct" ? "%" : U())]),
      h("p", { class: "isum", text: o && o.adhoc && it.rule === "none" ? "Starts from last time's weight" + (wuOn(it) ? ", warm-ups." : ".") : (own ? ruleText(liftCfg(it), it) : "Lift defaults") + (wuOn(it) ? ", warm-ups" : "") + (own ? ". Own settings." : ".") }));
  } else if (it.type === "cardio") {
    const sp = h("select", { class: "in n sp", "aria-label": "Sport" }, SPORTS.map(x => h("option", { value: x[0] }, x[1]))); sp.value = it.sport; sp.addEventListener("change", () => { it.sport = sp.value; save(); render(); });
    const name = inp(it.name, set("name"), { ph: sportLabel(it.sport) + ", or name it", label: "Name on the day" }); name.dataset.focus = it.id;
    const u = SU(it.sport);
    row.append(h("div", { class: "itop" }, h("div", { class: "spn" }, sp, name), more),
      it.how === "int" ? h("div", { class: "iq" }, sm(it.reps, "reps", { label: "Reps", im: "text" }), unit("×"), it.per === "time" ? sm(it.rtime, "rtime", { label: "Rep time", ph: "1:00", cls: "n w" }) : [sm(it.rdist, "rdist", { label: "Rep distance in " + u, im: "text", cls: "n w" }), unit(u)], unit("rest"), sm(it.rest, "rest", { label: "Rest between reps", ph: "1:00", cls: "n w" }))
        : h("div", { class: "iq" }, sm(it.dist, "dist", { label: "Distance in " + u, im: "text", cls: "n w" }), unit(u), unit("in"), sm(it.time, "time", { label: "Time", ph: "30:00", cls: "n w" })),
      h("p", { class: "isum", text: [it.how === "int" ? "Intervals" : "One effort", it.zone ? "zone " + it.zone : "", it.hr ? "log heart rate" : "", it.rpe ? "log effort" : "", it.sport === "swim" && it.pool ? fmtD("swim", num(it.pool)) + " pool" : ""].filter(Boolean).join(", ") + "." }));
  } else if (it.type === "list") {
    const name = inp(it.name, set("name"), { ph: "Circuit", label: "Circuit name" }); name.dataset.focus = it.id;
    row.append(h("div", { class: "itop" }, name, more), h("div", { class: "iq" }, sm(it.rounds, "rounds", { label: "Rounds", im: "text" }), unit("rounds, rest"), sm(it.rest, "rest", { label: "Rest", ph: "1:00", cls: "n w" })));
    it.rows.forEach((r, j) => row.append(h("div", { class: "lrow" },
      inp(r.name, x => { r.name = x; save(); }, { ph: "Exercise", label: "Exercise " + (j + 1) }), inp(r.reps, x => { r.reps = x; save(); }, { ph: "Reps / dist", label: "Reps " + (j + 1) }), inp(r.load, x => { r.load = x; save(); }, { ph: "Load", label: "Load " + (j + 1) }),
      h("button", { type: "button", class: "mini-btn del", "aria-label": "Remove exercise " + (j + 1), onclick: () => { it.rows.splice(j, 1); save(); render(); } }, "×"))));
    row.append(h("button", { type: "button", class: "btn ghost sm", onclick: () => { it.rows.push({ name: "", reps: "", load: "" }); save(); render(); } }, "+ Exercise"));
  } else if (it.type === "fields") {
    const i2 = inp(it.labels.join(", "), x => { it.labels = x.split(",").map(normT); save(); }, { ph: "e.g. Time, Sleep hours, Notes", label: "Things to log, separated by commas" }); i2.dataset.focus = it.id;
    row.append(h("div", { class: "itop" }, h("div", { class: "f" }, h("span", { class: "fl", text: "Things to log, separated by commas" }), i2), more));
  } else if (it.type === "ticks") {
    const name = inp(it.label, set("label"), { ph: "Rounds", label: "Tick box label" }); name.dataset.focus = it.id;
    row.append(h("div", { class: "itop" }, name, more), h("div", { class: "iq" }, sm(it.n, "n", { label: "Boxes", im: "text" }), unit("boxes")));
  } else {
    const t = area(it.text, x => { it.text = x; save(); }, "A note to read on the day", 2); t.dataset.focus = it.id;
    row.append(h("div", { class: "itop" }, t, more));
  }
  if (open) row.append(itemMore(s, it, i));
  return row;
}
// the rest of an exercise's settings, plus move and remove
function itemMore(s, it, i) {
  const box = h("div", { class: "imore stack" }), D = pdef();
  const f = (key, l, o) => field(l, inp(it[key], x => { it[key] = x; save(); }, o || {}), o && o.hint);
  const tick = (key, text) => h("label", { class: "chk small" }, (() => { const c = h("input", { type: "checkbox" }); c.checked = !!it[key]; c.addEventListener("change", () => { it[key] = c.checked; save(); }); return c; })(), text);
  const hold = () => tick("hold", "Hold on a miss: step up only after you complete it (values that change by cycle only)");
  const mv = dl => { const j = i + dl; if (j < 0 || j >= s.items.length) return; s.items.splice(j, 0, s.items.splice(i, 1)[0]); save(); render(); };
  const ctl = h("div", { class: "row" }, h("button", { type: "button", class: "mini-btn", disabled: i === 0 ? true : null, onclick: () => mv(-1) }, "↑ Move up"), h("button", { type: "button", class: "mini-btn", disabled: i === s.items.length - 1 ? true : null, onclick: () => mv(1) }, "↓ Move down"),
    h("button", { type: "button", class: "mini-btn del", onclick: () => { s.items.splice(i, 1); ui.ix = null; save(); render(); } }, "Remove"));
  const byc = h("p", { class: "small", text: "Different each cycle? Type a list in any box: 8, 9, 10 is 8 in cycle 1, 9 in cycle 2 and 10 from cycle 3 on." });
  if (it.type === "lift") {
    const c = liftCfg(it), dflt = (key, show) => "Program: " + (show || D[key] || "none");
    put(box, h("div", { class: "f" }, h("span", { class: "fl", text: "Load" }), seg([["kg", "Weight"], ["pct", "% of 1RM"], ["free", "On the day"]], it.mode, x => { it.mode = x; save(); render(); }, "Load type")),
      it.mode === "pct" ? h("p", { class: "small", text: "The weight comes from your 1RM, or scales from what you lifted last time when the % changes." }) : null,
      h("div", { class: "f" }, h("span", { class: "fl", text: "Progression" }), seg([["", "Program"]].concat(RULES), it.rule || "", x => { it.rule = x; save(); render(); }, "Progression"), h("span", { class: "small", text: "Program: " + ruleText(D).charAt(0).toLowerCase() + ruleText(D).slice(1) + "." })),
      c.rule !== "none" ? h("div", { class: "flds c3" }, f("inc", "Add (" + U() + ")", { im: "decimal", ph: D.inc || String(stepKg()) }), f("dlN", "Deload after misses", { im: "numeric", ph: D.dlN }), f("dlPct", "Deload by %", { im: "decimal", ph: D.dlPct })) : null,
      h("div", { class: "flds" }, f("rest", "Rest after a set", { ph: D.rest || fmtMin((num(DB.set.rest) || 0) / 60) }), f("restMiss", "Rest after a miss", { ph: D.restMiss || fmtMin((num(DB.set.restMiss) || 300) / 60) })),
      h("div", { class: "f" }, h("span", { class: "fl", text: "Warm-up sets" }), seg([["", "Program"], ["on", "On"], ["off", "Off"]], it.wu || "", x => { it.wu = x; save(); render(); }, "Warm-up sets")),
      h("p", { class: "small", text: "Empty boxes follow the lift defaults at the top of Program." }), byc, hold());
  } else if (it.type === "cardio") {
    const sp = it.sport, u = SU(sp), Z = hrZones();
    put(box, h("div", { class: "f" }, h("span", { class: "fl", text: "Format" }), seg([["steady", "One effort"], ["int", "Intervals"]], it.how, x => { it.how = x; save(); render(); }, "Format")),
      it.how === "int" ? h("div", { class: "f" }, h("span", { class: "fl", text: "Each rep is set by" }), seg([["dist", "Distance"], ["time", "Time"]], it.per, x => { it.per = x; save(); render(); }, "Each rep is set by")) : null,
      f("desc", "How to do it", { ph: sp === "swim" ? "e.g. 200 m warm-up, then any stroke" : "e.g. hard, even pace" }),
      hasLoad(sp) ? f("load", "Load in " + U(), { im: "text", ph: sp === "ruck" ? "20" : "" }) : null,
      sp === "swim" ? f("pool", "Pool length in " + u, { im: "decimal", ph: "25 or 50" }) : null);
    const zs = h("select", { class: "in", "aria-label": "Heart rate zone" }, h("option", { value: "" }, "No target zone"), [1, 2, 3, 4, 5].map(n => h("option", { value: String(n) }, "Zone " + n + (Z ? " (" + Z.z[n - 1].lo + " to " + Z.z[n - 1].hi + " bpm)" : ""))));
    zs.value = it.zone || ""; zs.addEventListener("change", () => { it.zone = zs.value; save(); });
    put(box, field("Heart rate zone", zs, Z ? null : "Add your heart rates in Setup to see the bpm for each zone."), tick("hr", "Log average heart rate"), tick("rpe", "Log effort (RPE 1 to 10)"), byc, hold());
  } else if (it.type === "list") put(box, h("p", { class: "small", text: "A load with a weight (24kg, DB, vest, pack) gets a weight box on the day that remembers what you used." }), byc, hold());
  else if (it.type === "ticks") put(box, byc, hold());
  put(box, ctl);
  return box;
}
function shareCard() {
  const P = DB.prog, out = h("div", { class: "stack" });
  const file = h("input", { type: "file", accept: "application/json,.json", class: "hidden" });
  file.addEventListener("change", () => readFile(file, x => { if (x && x.prog) { ui.incoming = normProg(x.prog); go("today"); } else toast("That file has no program in it."); }));
  return h("div", { class: "card stack" }, h("h2", { text: "Share or swap programs" }),
    h("p", { class: "small", text: "Send this program to someone: they open the link, Askesis loads the program into their browser, and their logs stay theirs. Your logs never go with it." }),
    h("button", { type: "button", class: "btn", onclick: () => shareProgram() }, "Share this program"),
    h("button", { type: "button", class: "btn ghost", onclick: () => downloadJSON({ app: "askesis", kind: "program", v: 1, prog: P }, slug(P.name) + ".askesis.json") }, "Save it as a file"),
    h("button", { type: "button", class: "btn ghost", onclick: () => file.click() }, "Load a program file"), file,
    h("details", { class: "fold" }, h("summary", { text: "Start a new program" }), h("div", { class: "stack" }, h("p", { class: "small", text: "Lay out a new program step by step. It replaces " + P.name + " when you finish. Logs, 1RMs, measurements and goals stay." }),
      h("button", { type: "button", class: "btn ghost", onclick: () => startGuide(3) }, "Start a new program"))), out);
}
// the day being edited: a date-only day, a cycle's own day, or the phase day
function editDayRef(b) {
  if (b.date) return { day: DB.dates[b.date] || (DB.dates[b.date] = restDay()), kind: "date" };
  const ph = phaseById(b.phase);
  if (b.cyc != null) { const o = ph.over[b.cyc] && ph.over[b.cyc][b.day]; return o ? { day: o, kind: "cycle", ph } : { day: ph.days[b.day], kind: "phase-view", ph }; }
  return { day: ph.days[b.day], kind: "phase", ph };
}

/* ---------------- sharing and files ---------------- */
const slug = s => String(s || "program").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "program";
const b64u = bytes => { let s = ""; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/")); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
async function packProg(p) {
  const json = JSON.stringify(p);
  if (window.CompressionStream) { const st = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw")); return "z" + b64u(new Uint8Array(await new Response(st).arrayBuffer())); }
  return "j" + b64u(new TextEncoder().encode(json));
}
async function unpackProg(s) {
  const kind = s.charAt(0), bytes = unb64u(s.slice(1));
  if (kind === "z") { const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")); return JSON.parse(await new Response(st).text()); }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function shareProgram() {
  const P = clone(DB.prog); delete P.start;
  const url = location.origin + location.pathname + "#p=" + await packProg(P);
  if (url.length > 60000) toast("This program is long for a link. Save it as a file and send that instead.");
  const text = P.name + ": open this link to load the program into Askesis.";
  if (navigator.share) { try { await navigator.share({ title: P.name, text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url); toast("Link copied. Paste it to whoever you're sending it to."); } catch (e) { prompt("Copy this link:", url); }
}
function downloadJSON(obj, name) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
  const f = new File([blob], name, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [f] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { navigator.share({ files: [f], title: name }).catch(() => {}); return; }
  const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function readFile(input, cb) {
  const f = input.files && input.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { let x = null; try { x = JSON.parse(r.result); } catch (e) { toast("That file isn't valid JSON."); input.value = ""; return; } input.value = ""; cb(x); }; r.readAsText(f);
}
async function checkHash() {
  const m = /[#&]p=([A-Za-z0-9_-]+)/.exec(location.hash || ""); if (!m) return;
  try { ui.incoming = normProg(await unpackProg(m[1])); ui.tab = "today"; } catch (e) { toast("That program link is broken or cut off. Ask for the file instead."); }
  history.replaceState(null, "", location.pathname + location.search);
  render();
}

/* ---------------- guided setup ----------------
   First open: about you, goals, the program's shape, what each day holds, then the builder.
   Starting a new program later skips to the program steps and replaces the old one at the end. */
const GSTEPS = [[1, "About you"], [2, "Goals"], [3, "Program"], [4, "Days"]];
function startGuide(step) {
  step = DB.prog ? Math.max(3, step || 3) : (step || 1);
  ui.su = { step, first: step, mode: DB.prog && DB.prog.free ? "free" : "dates", name: "", start: todayISO(), phase: "Phase 1", len: "7", reps: "8", loop: false, days: [] };
  ui.gd = null; go(DB.prog ? "build" : "today");
}
function viewGuide(v) {
  const S = ui.su, steps = GSTEPS.filter(x => x[0] >= S.first && !(S.mode === "log" && x[0] === 4)).map(x => x[0] === 4 && S.mode === "free" ? [4, "Routines"] : x), at = Math.max(0, steps.findIndex(x => x[0] === S.step));
  const to = n => { S.step = n; render(); window.scrollTo(0, 0); };
  const back = () => { if (at > 0) to(steps[at - 1][0]); else { ui.su = null; render(); window.scrollTo(0, 0); } };
  const nav = (label, next) => h("div", { class: "gnav" }, h("button", { type: "button", class: "btn ghost", onclick: back }, at > 0 ? "Back" : "Cancel"), h("button", { type: "button", class: "btn", onclick: next }, label));
  v.append(h("ol", { class: "steps", "aria-label": "Setup steps" }, steps.map((x, i) => h("li", { class: i < at ? "past" : i === at ? "now" : null, "aria-current": i === at ? "step" : null }, x[1]))));
  if (S.step === 1) {
    v.append(h("h1", { text: "About you" }), h("p", { class: "small", text: "Fill in what you know and skip the rest. Your heart rates set your training zones and your weight starts your body chart. Change any of it later in Setup." }),
      aboutCard(true), nav("Next", () => to(2)));
    return;
  }
  if (S.step === 2) {
    v.append(h("h1", { text: "Goals" }), h("p", { class: "small", text: "Add as many as you like, or none for now. Progress tracks each one, and events count down on the Day tab." }),
      h("div", { class: "card" }, goalsEditor()), nav("Next", () => to(3)));
    return;
  }
  const msg = h("p", { class: "small warnt", role: "alert" });
  if (S.step === 3) {
    const st = h("input", { class: "in", type: "date", value: S.start, "aria-label": "Day 1 is on" }); st.addEventListener("change", () => { if (isISO(st.value)) S.start = st.value; });
    const free = S.mode === "free", log = S.mode === "log";
    const how = h("div", { class: "f" }, h("span", { class: "fl", text: "How you train" }), seg([["dates", "On set dates"], ["free", "When I can"], ["log", "Just log it"]], S.mode, k => { if (k === "free" && S.len === "7") S.len = "3"; if (k === "dates" && S.len === "3") S.len = "7"; S.mode = k; render(); }, "How you train"),
      h("span", { class: "small", text: log ? "No program: log each session as you do it, with last time's weights to beat. Build routines in Program any time." : free ? "Routines in order with no start date. Each session saves to the day you do it, and Askesis keeps your place." : "Day 1 lands on a date and each day of the cycle follows the calendar." }));
    const card = h("div", { class: "card stack" }, how, field(log ? "Name" : "Program name", inp(S.name, x => { S.name = x; }, { label: "Program name", ph: log ? "Training log" : "e.g. Selection prep" })));
    if (!log) {
      if (!free) card.append(field("Day 1 is on", st));
      card.append(field("First phase", inp(S.phase, x => { S.phase = x; }, { label: "First phase name" }), "Base, Build, Peak: whatever you call this block. Add more phases in the builder."),
        h("div", { class: "flds" }, field(free ? "Routines per cycle" : "Days per cycle", inp(S.len, x => { S.len = x; }, { im: "numeric", label: free ? "Routines per cycle" : "Days per cycle" })), field("Cycles", inp(S.reps, x => { S.reps = x; }, { im: "numeric", label: "Cycles" }))),
        h("p", { class: "small", text: free ? "A cycle is one pass through the routines; values you type by cycle step up each pass. 3 routines and 8 cycles makes 24 sessions." : "A cycle is the run of days that repeats: 7 for a week, 8 or 10 for a shift roster. 7 days and 8 cycles makes an 8-week phase." }),
        h("div", { class: "f" }, h("span", { class: "fl", text: "When it ends" }), seg([["stop", "Stop"], ["loop", "Repeat from the top"]], S.loop ? "loop" : "stop", k => { S.loop = k === "loop"; render(); }, "When it ends")));
    }
    v.append(h("h1", { text: DB.prog ? "New program" : "Your program" }), card,
      log && DB.prog ? h("p", { class: "small", text: "Creating it replaces " + DB.prog.name + ". Your logs, 1RMs, measurements and goals stay." }) : null,
      msg, nav(log ? "Start logging" : "Next", () => {
        if (log) return finishGuide();
        const L = parseInt(S.len, 10), R = parseInt(S.reps, 10);
        if (!(L >= 1 && L <= 42)) { msg.textContent = (free ? "Routines" : "Days") + " per cycle runs from 1 to 42."; return; }
        if (!(R >= 1 && R <= 104)) { msg.textContent = "Cycles runs from 1 to 104."; return; }
        if (!free && !isISO(S.start)) { msg.textContent = "Pick the date of day 1."; return; }
        S.len = String(L); S.reps = String(R); to(4);
      }));
    return;
  }
  const L = clamp(parseInt(S.len, 10) || 7, 1, 42), list = h("div", { class: "gdays" });
  S.days = Array.from({ length: L }, (_, i) => S.days[i] || "");
  for (let i = 0; i < L; i++) {
    const sel = h("select", { class: "in", "aria-label": (S.mode === "free" ? "Routine " : "Day ") + (i + 1) }, h("option", { value: "" }, S.mode === "free" ? "Empty" : "Rest"), TYPES.map(t => h("option", { value: t[0] }, t[2])));
    sel.value = S.days[i]; sel.addEventListener("change", () => { S.days[i] = sel.value; });
    list.append(h("div", { class: "gday" }, h("div", null, h("b", { text: (S.mode === "free" ? "Routine " : "Day ") + (i + 1) }), S.mode === "free" ? null : h("span", { class: "small", text: fmt(addDays(S.start, i)) })), sel));
  }
  v.append(...[h("h1", { text: S.mode === "free" ? "Routines" : "Training days" }),
    h("p", { class: "small", text: S.mode === "free" ? "Pick what each routine holds, in the order you'll do them. In the builder next you add the lifts, runs and the rest." : "Pick what each day of the cycle holds. In the builder next you add the lifts, runs and the rest, and you can give any cycle or date its own version later." }),
    h("div", { class: "card" }, list),
    DB.prog ? h("p", { class: "small", text: "Creating it replaces " + DB.prog.name + ". Your logs, 1RMs, measurements and goals stay." }) : null,
    nav("Create program", finishGuide)].filter(Boolean));
}
function finishGuide() {
  const S = ui.su;
  if (S.mode === "log") {
    // just a log: no routines yet, sessions you start blank on Today
    DB.prog = normProg({ id: uid(), name: normT(S.name) || "Training log", free: true, loop: true, phases: [{ id: uid(), name: "Routines", len: 1, reps: 1, days: [restDay()], over: {} }] });
    saveNow(); ui.su = null; ui.gd = null; ui.sel = null; ui.b = null;
    ui.flash = "Log a session whenever you train. Build routines in Program any time.";
    return go("today");
  }
  const L = clamp(parseInt(S.len, 10) || 7, 1, 42), R = clamp(parseInt(S.reps, 10) || 1, 1, 104), start = isISO(S.start) ? S.start : todayISO();
  const wday = i => new Date(dnum(addDays(start, i)) * 864e5).toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" });
  const days = Array.from({ length: L }, (_, i) => { const t = S.days[i], label = L === 7 && S.mode !== "free" ? wday(i) : ""; return t ? { rest: false, label, sessions: [newSession(typeOf(t)[2], t)] } : { rest: true, label, sessions: [] }; });
  const pid = uid();
  DB.prog = normProg({ id: uid(), name: normT(S.name) || "My program", start: S.mode === "free" ? "" : start, free: S.mode === "free", loop: !!S.loop, phases: [{ id: pid, name: normT(S.phase) || "Phase 1", len: L, reps: R, days, over: {} }] });
  saveNow(); ui.su = null; ui.gd = null; ui.sel = null; ui.b = { phase: pid };
  ui.flash = DB.prog.name + " is set up. Tap a " + (DB.prog.free ? "routine" : "day") + " to add what's in it.";
  go("build");
}
/* ---------------- progress ---------------- */
function allVals(pred) { const out = []; logsByDate().forEach(x => Object.values(x.v || {}).forEach(o => { if (o && pred(o)) out.push({ log: x, o }); })); return out; }
function liftNames() { const s = new Map(); allVals(o => o.lift).forEach(({ o }) => { if (o.name && bestSetAny(o)) s.set(liftKey(o.name), o.name); }); return Array.from(s.values()); }
function bestSetAny(val) { let best = null; (val.sets || []).forEach(st => { const kg = num(st.kg), r = num(st.reps); if ((st.ok || r) && kg > 0 && r > 0 && r <= 20) { const e = e1rm(kg, r); if (!best || e > best.e) best = { e, kg, reps: r }; } }); return best; }
function liftSeries(name) {
  const k = liftKey(name), by = new Map();
  allVals(o => o.lift && liftKey(o.name) === k).forEach(({ log, o }) => {
    const b = bestSetAny(o); if (!b) return;
    const top = Math.max.apply(null, (o.sets || []).filter(st => (st.ok || num(st.reps)) && num(st.kg) > 0).map(st => num(st.kg)));
    const cur = by.get(log.date) || { date: log.date, top: 0, e: 0, b };
    cur.top = Math.max(cur.top, top); if (b.e > cur.e) { cur.e = b.e; cur.b = b; } by.set(log.date, cur);
  });
  return Array.from(by.values()).sort((a, b) => a.date < b.date ? -1 : 1);
}
// one cardio log as sport, distance and time; interval reps add up
function cEff(o) {
  const sp = o.sport || guessSport(o.name);
  if (o.how === "int") {
    const perT = o.per === "time", R = (o.reps || []).filter(x => x != null && x !== ""), vals = R.map(x => x === "✓" ? null : perT ? num(x) : parseTime(x)).filter(x => x > 0);
    const dist = perT ? vals.reduce((a, x) => a + x, 0) : R.length * (num(o.rdist) || 0), time = perT ? vals.length * (num(o.rtime) || 0) : vals.reduce((a, x) => a + x, 0);
    return { sp, dist: dist || null, time: time || null, reps: R.length, pdist: perT ? dist : vals.length * (num(o.rdist) || 0) };
  }
  return { sp, dist: num(o.dist), time: parseTime(o.time), reps: 0, pdist: num(o.dist) };
}
const cKey = o => (normT(o.name) || sportLabel(o.sport || guessSport(o.name))).toLowerCase();
function cardioNames() { const s = new Map(); allVals(o => o.cardio).forEach(({ o }) => { const e = cEff(o); if (e.dist || e.time) s.set(cKey(o), normT(o.name) || sportLabel(e.sp)); }); return Array.from(s.values()); }
function cardioSeries(name) {
  const k = normT(name).toLowerCase();
  return allVals(o => o.cardio && cKey(o) === k).map(({ log, o }) => { const e = cEff(o); return { date: log.date, sp: e.sp, dist: e.dist, time: e.time, pace: rateOf(e.sp, e.pdist, e.time), load: num(o.load), hr: num(o.hr), rpe: num(o.rpe), reps: e.reps }; }).filter(x => x.dist || x.time);
}
function fieldNames() { const s = new Set(); allVals(o => o.fields).forEach(({ o }) => Object.keys(o.f || {}).forEach(l => { if (num(o.f[l]) != null) s.add(l); })); return Array.from(s); }
function sessionsOn(date) { return Object.values(DB.logs).filter(x => x && x.date === date && x.done && x.key.indexOf("day:") !== 0).length; }
function viewProgress(v) {
  v.append(h("h1", { text: "Progress" }));
  const today = todayISO(), doneLogs = Object.values(DB.logs).filter(x => x && x.done && isISO(x.date) && x.date <= today && x.key.indexOf("day:") !== 0);
  const inDays = n => doneLogs.filter(x => dnum(x.date) > dnum(today) - n).length;
  let streak = 0; for (let w = 0; w < 104; w++) { const a = dnum(today) - 7 * w - 6, b = dnum(today) - 7 * w; if (doneLogs.some(x => dnum(x.date) >= a && dnum(x.date) <= b)) streak++; else break; }
  v.append(h("div", { class: "stats" }, h("div", { class: "stat" }, h("b", { text: String(inDays(7)) }), h("span", { text: (inDays(7) === 1 ? "session" : "sessions") + ", last 7 days" })),
    h("div", { class: "stat" }, h("b", { text: String(inDays(28)) }), h("span", { text: "last 28 days" })), h("div", { class: "stat" }, h("b", { text: String(streak) }), h("span", { text: streak === 1 ? "week in a row" : "weeks in a row" }))));
  v.append(goalsCard());
  v.append(calendarCard());
  v.append(prCard());
  // lifts
  const ln = liftNames();
  if (ln.length) {
    if (ln.indexOf(ui.lift) < 0) ui.lift = ln[0];
    const S = liftSeries(ui.lift), est = ui.pv === "e1rm", rm = num(DB.rm[liftKey(ui.lift)]);
    const pts = S.map(x => ({ x: fmtShort(x.date), y: est ? x.e : x.top, sub: fmtKg(x.b.kg) + " x " + x.b.reps }));
    const pick = h("select", { class: "in", "aria-label": "Lift" }, ln.map(n => h("option", { value: n }, n))); pick.value = ui.lift; pick.addEventListener("change", () => { ui.lift = pick.value; render(); });
    const c = lineChart(pts, { title: "Lifts: " + ui.lift, sub: est ? "Estimated 1RM from your best set each day (SASR load table)" : "Heaviest set each day", yfmt: y => fmtKg(Math.round(y * 10) / 10) + " " + U(), ref: est && rm ? rm : null, refLabel: "1RM " + fmtKg(rm) });
    c.insertBefore(h("div", { class: "stack" }, pick, seg([["kg", "Heaviest set"], ["e1rm", "Est. 1RM"]], ui.pv, k => { ui.pv = k; render(); }, "Measure")), c.children[1]);
    v.append(c);
  } else v.append(emptyChart("Lifts", "Tick a set on any lift and its chart starts here."));
  // cardio
  const cn = cardioNames();
  if (cn.length) {
    if (cn.indexOf(ui.cardio) < 0) ui.cardio = cn[0];
    const all = cardioSeries(ui.cardio), sp = (all[all.length - 1] || {}).sp || "other";
    const opts = [["dist", "Distance"], ["time", "Time"], ["pace", rateName(sp)]].concat(all.some(x => x.hr) ? [["hr", "Heart rate"]] : [], all.some(x => x.rpe) ? [["rpe", "Effort"]] : []);
    const m = opts.some(o => o[0] === ui.cm) ? ui.cm : "dist", S = all.filter(x => x[m]);
    const yf = y => m === "dist" ? fmtD(sp, y) : m === "pace" ? rateFmt(sp, y) : m === "hr" ? Math.round(y) + " bpm" : m === "rpe" ? String(r1(y)) : fmtMin(y);
    const sub = m === "pace" ? rateSub(sp) : m === "hr" ? "Average heart rate" : m === "rpe" ? "Effort (RPE), 1 easy to 10 flat out" : m === "dist" ? "Distance (" + SU(sp) + ")" : "Time";
    const pick = h("select", { class: "in", "aria-label": "Activity" }, cn.map(n => h("option", { value: n }, n))); pick.value = ui.cardio; pick.addEventListener("change", () => { ui.cardio = pick.value; render(); });
    const c = S.length ? lineChart(S.map(x => ({ x: fmtShort(x.date), y: x[m], sub: [x.reps ? plural(x.reps, "rep") : "", x.load ? x.load + " " + U() : "", m !== "hr" && x.hr ? x.hr + " bpm" : ""].filter(Boolean).join(", ") })), { title: "Cardio: " + ui.cardio, sub, yfmt: yf, int: m === "rpe" || m === "hr" || (m === "dist" && fineUnit(sp)) })
      : emptyChart("Cardio: " + ui.cardio, "No " + (m === "pace" ? "distance and time pairs" : opts.find(o => o[0] === m)[1].toLowerCase()) + " logged yet.");
    c.insertBefore(h("div", { class: "stack" }, pick, seg(opts, m, k => { ui.cm = k; render(); }, "Measure")), c.children[1]);
    v.append(c);
  }
  // logged fields
  const fn = fieldNames();
  if (fn.length) {
    if (fn.indexOf(ui.fld) < 0) ui.fld = fn[0];
    const pts = allVals(o => o.fields && o.f && num(o.f[ui.fld]) != null).map(({ log, o }) => ({ x: fmtShort(log.date), y: num(o.f[ui.fld]), sub: log.title }));
    const pick = h("select", { class: "in", "aria-label": "Field" }, fn.map(n => h("option", { value: n }, n))); pick.value = ui.fld; pick.addEventListener("change", () => { ui.fld = pick.value; render(); });
    const c = lineChart(pts, { title: "Logged: " + ui.fld, sub: "Every number you've entered for it" }); c.insertBefore(pick, c.children[1]); v.append(c);
  }
  v.append(bodyCard());
  v.append(weeksChart());
  const subs = logsByDate().filter(x => x.sub && (x.sub.what || x.sub.type || x.sub.notes));
  if (subs.length) v.append(h("div", { class: "card stack" }, h("h2", { text: "What you did instead" }), h("div", { class: "tw" }, h("table", { class: "bm" }, h("tr", null, ["Day", "What", "Min", DU(), U(), "Counted"].map(t => h("th", { text: t }))),
    subs.slice(-25).reverse().map(x => h("tr", null, [fmtShort(x.date), x.sub.type === SUB_REST ? "Rest" + (x.sub.notes ? ": " + x.sub.notes : "") : (x.sub.what || "") + (x.sub.type ? " (" + x.sub.type + ")" : ""), x.sub.mins || "", x.sub.km || "", x.sub.kg || "", x.done ? "Yes" : "No"].map(c => h("td", { text: String(c) }))))))));
}
function calendarCard() {
  const today = todayISO(), months = ui.calm || 3, box = h("div", { class: "cal", role: "grid", "aria-label": "Days trained" });
  ["M", "T", "W", "T", "F", "S", "S"].forEach(d => box.append(h("span", { class: "dh", text: d, "aria-hidden": "true" })));
  const t = new Date(dnum(today) * 864e5); let y = t.getUTCFullYear(), m = t.getUTCMonth() - (months - 1);
  while (m < 0) { m += 12; y--; }
  for (let i = 0; i < months; i++) {
    const first = y + "-" + pad(m + 1) + "-01", days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    box.append(h("div", { class: "mo", text: new Date(Date.UTC(y, m, 1)).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" }) }));
    for (let b = 0; b < (dow(first) + 6) % 7; b++) box.append(h("span"));
    for (let dd = 1; dd <= days; dd++) {
      const date = y + "-" + pad(m + 1) + "-" + pad(dd), n = sessionsOn(date), aw = awayOf(date);
      box.append(h("button", { type: "button", class: (n >= 2 ? "l2" : n ? "l1" : "") + (aw && !n ? " away" : "") + (date === today ? " today" : ""), "aria-label": fmt(date) + ": " + (n ? plural(n, "session") + " done" : aw ? "away" : "nothing logged"), disabled: date > today ? true : null,
        onclick: () => { ui.sel = date; go("today"); } }, String(dd)));
    }
    m++; if (m > 11) { m = 0; y++; }
  }
  return h("div", { class: "card stack" }, h("h2", { text: "Days trained" }), h("p", { class: "small", text: "Lighter: one session done. Darker: two or more. Hatched: away." }), box,
    months < 12 ? h("button", { type: "button", class: "btn ghost sm", onclick: () => { ui.calm = 12; render(); } }, "Show the last 12 months") : null);
}
function prCard() {
  const rows = [];
  liftNames().forEach(n => {
    const S = liftSeries(n); if (!S.length) return;
    const be = S.reduce((a, x) => x.e > a.e ? x : a, S[0]), hv = S.reduce((a, x) => x.top > a.top ? x : a, S[0]);
    rows.push(h("div", { class: "p" }, h("span", null, h("b", { text: n })), h("b", { class: "pr", text: fmtKg(Math.round(be.e * 10) / 10) + " " + U() + " est. 1RM" }),
      h("span", { class: "small", text: "Best set " + fmtKg(be.b.kg) + " x " + be.b.reps + " on " + fmtShort(be.date) + ". Heaviest " + fmtKg(hv.top) + " " + U() + " on " + fmtShort(hv.date) + "." })));
  });
  cardioNames().forEach(n => {
    const S = cardioSeries(n); if (!S.length) return;
    const sp = S[S.length - 1].sp, far = S.filter(x => x.dist).sort((a, b) => b.dist - a.dist)[0];
    const fast = S.filter(x => x.pace && x.dist >= minDist(sp)).sort((a, b) => rateHigh(sp) ? b.pace - a.pace : a.pace - b.pace)[0];
    if (!far && !fast) return;
    rows.push(h("div", { class: "p" }, h("span", null, h("b", { text: n })), h("b", { class: "pr", text: far ? fmtD(sp, far.dist) + " longest" : rateFmt(sp, fast.pace) }),
      h("span", { class: "small", text: [far ? "Longest on " + fmtShort(far.date) : "", fast ? "best " + rateName(sp).toLowerCase() + " " + rateFmt(sp, fast.pace) + " (" + fmtD(sp, fast.dist) + ", " + fmtShort(fast.date) + ")" : ""].filter(Boolean).join(", ") + "." })));
  });
  return rows.length ? h("div", { class: "card stack" }, h("h2", { text: "Personal bests" }), h("div", { class: "prs" }, rows)) : emptyChart("Personal bests", "Your best lifts, longest efforts and best paces, speeds and splits collect here as you log.");
}
function bodyCard() {
  const ms = (DB.set.measures || []).filter(Boolean), today = todayISO(), date = ui.bdate || today, cur = DB.body[date] || {};
  const box = h("div", { class: "card stack" }, h("h2", { text: "Body" }));
  if (!ms.length) { box.append(h("p", { class: "small", text: "Add measurements to track in Setup." })); return box; }
  const di = h("input", { class: "in", type: "date", value: date }); di.addEventListener("change", () => { if (isISO(di.value)) { ui.bdate = di.value; render(); } });
  box.append(field("Date", di), h("div", { class: "flds" }, ms.map(m => field(m + (/weight/i.test(m) ? " (" + U() + ")" : ""), inp(cur[m], x => { DB.body[date] = DB.body[date] || {}; if (x === "") delete DB.body[date][m]; else DB.body[date][m] = x; if (!Object.keys(DB.body[date]).length) delete DB.body[date]; save(); }, { im: "decimal" })))));
  const have = ms.filter(m => Object.keys(DB.body).some(d => num(DB.body[d][m]) != null));
  if (have.length) {
    if (have.indexOf(ui.meas) < 0) ui.meas = have[0];
    const pts = Object.keys(DB.body).sort().filter(d => num(DB.body[d][ui.meas]) != null).map(d => ({ x: fmtShort(d), y: num(DB.body[d][ui.meas]) }));
    const pick = seg(have.map(m => [m, m]), ui.meas, k => { ui.meas = k; render(); }, "Measurement");
    const gl = DB.goals.filter(g => g.kind === "body" && (g.measure || BW) === ui.meas && num(g.target) != null).pop();
    const c = lineChart(pts, { title: ui.meas, sub: plural(pts.length, "entry", "entries"), ref: gl ? num(gl.target) : null, refLabel: gl ? "Goal " + fmtKg(num(gl.target)) : "" }); c.insertBefore(pick, c.children[1]); box.append(c);
  }
  return box;
}
function weeksChart() {
  const today = todayISO(), pts = [];
  for (let w = 11; w >= 0; w--) {
    const end = dnum(today) - 7 * w, start = end - 6;
    const n = Object.values(DB.logs).filter(x => x && x.done && isISO(x.date) && dnum(x.date) >= start && dnum(x.date) <= end && x.key.indexOf("day:") !== 0).length;
    pts.push({ x: fmtShort(fromNum(start)), y: n, sub: "week to " + fmtShort(fromNum(end)) });
  }
  return pts.some(p => p.y) ? barChart(pts, { title: "Sessions a week", sub: "Last 12 weeks", yfmt: y => String(Math.round(y)) }) : emptyChart("Sessions a week", "Mark sessions done and your weekly count shows here.");
}

/* ---------------- you: body stats, heart rate zones, goals ---------------- */
const BW = "Body weight";
const r1 = x => Math.round(x * 10) / 10;
// max heart rate: yours, or estimated from age (Tanaka, Monahan and Seals 2001: 208 - 0.7 x age)
function hrMax() {
  const m = num(DB.me.mhr); if (m > 0) return { bpm: Math.round(m), est: false };
  const a = num(DB.me.age); return a > 0 ? { bpm: Math.round(208 - 0.7 * a), est: true } : null;
}
// five zones, 10% each from 50% to 100%: of heart rate reserve (Karvonen) when resting HR is known, otherwise of max
function hrZones() {
  const mx = hrMax(); if (!mx) return null;
  const r = num(DB.me.rhr), base = r > 0 && r < mx.bpm ? r : 0, at = p => Math.round(base + (mx.bpm - base) * p);
  return { max: mx, rest: base || null, z: [5, 6, 7, 8, 9].map((p, i) => ({ n: i + 1, lo: at(p / 10), hi: at((p + 1) / 10) })) };
}
function zoneOf(bpm) { const Z = hrZones(); if (!Z || !(bpm > 0)) return null; for (let i = 4; i >= 0; i--) if (bpm >= Z.z[i].lo) return i + 1; return 0; }
function bodyDates(m) { return Object.keys(DB.body).filter(d => isISO(d) && DB.body[d] && num(DB.body[d][m]) != null).sort(); }
function latestBody(m) { const ds = bodyDates(m); return ds.length ? { date: ds[ds.length - 1], val: num(DB.body[ds[ds.length - 1]][m]) } : null; }
function firstBodyFrom(m, from) { const d = bodyDates(m).find(x => !isISO(from) || x >= from); return d ? { date: d, val: num(DB.body[d][m]) } : null; }
function logBody(m, val, date) {
  date = date || todayISO(); val = String(val == null ? "" : val).trim();
  DB.body[date] = DB.body[date] || {};
  if (val === "") delete DB.body[date][m]; else DB.body[date][m] = val;
  if (!Object.keys(DB.body[date]).length) delete DB.body[date];
  if (val !== "" && DB.set.measures.indexOf(m) < 0) DB.set.measures.push(m);
  save();
}
const bodyUnit = m => /weight/i.test(m) ? " " + U() : "";
const htUnit = () => U() === "lb" ? "in" : "cm";
const htShow = () => { const c = num(DB.me.height); return c == null ? "" : String(U() === "lb" ? r1(c / 2.54) : r1(c)); };

function aboutCard(withUnits) {
  const M = DB.me, box = h("div", { class: "card stack" }, withUnits ? null : h("h2", { text: "About you" }));
  if (withUnits) box.append(h("div", { class: "flds" },
    h("div", { class: "f" }, h("span", { class: "fl", text: "Weight in" }), seg([["kg", "kg"], ["lb", "lb"]], U(), k => { DB.set.units = k; if (k === "lb" && DB.set.step === 2.5) DB.set.step = 5; if (k === "kg" && DB.set.step === 5) DB.set.step = 2.5; save(); render(); }, "Weight unit")),
    h("div", { class: "f" }, h("span", { class: "fl", text: "Distance in" }), seg([["km", "km"], ["mi", "mi"]], DU(), k => { DB.set.dist = k; save(); render(); }, "Distance unit"))));
  const bw = latestBody(BW), zbox = h("div");
  const sx = h("select", { class: "in", "aria-label": "Sex" }, [["", "Not set"], ["f", "Female"], ["m", "Male"]].map(([k, l]) => h("option", { value: k }, l)));
  sx.value = M.sex || ""; sx.addEventListener("change", () => { M.sex = sx.value; save(); });
  const mhr = inp(M.mhr, x => { M.mhr = x.trim(); save(); paintZ(); }, { im: "numeric", label: "Max heart rate" });
  const paintZ = () => { const e = hrMax(); mhr.placeholder = e && e.est ? "est. " + e.bpm : ""; zbox.innerHTML = ""; zbox.append(zoneTable()); };
  box.append(h("div", { class: "flds" },
    field("Height (" + htUnit() + ")", inp(htShow(), x => { const n = num(x); M.height = n == null ? "" : String(U() === "lb" ? r1(n * 2.54) : n); save(); }, { im: "decimal", label: "Height" })),
    field("Body weight (" + U() + ")", inp(bw ? fmtKg(bw.val) : "", x => logBody(BW, x), { im: "decimal", label: "Body weight" }), bw && bw.date !== todayISO() ? "Last logged " + fmtShort(bw.date) + ". Type a new number to log today's." : null),
    field("Sex", sx),
    field("Age (years)", inp(M.age, x => { M.age = x.trim(); save(); paintZ(); }, { im: "numeric", label: "Age" })),
    field("Resting heart rate (bpm)", inp(M.rhr, x => { M.rhr = x.trim(); save(); paintZ(); }, { im: "numeric", label: "Resting heart rate" })),
    field("Max heart rate (bpm)", mhr, "Leave it blank to estimate it from your age.")));
  box.append(zbox); paintZ();
  return box;
}
function zoneTable() {
  const Z = hrZones();
  if (!Z) return h("p", { class: "small", text: "Add your age or your max heart rate to get five heart rate zones for cardio." });
  const how = (Z.max.est ? "Max " + Z.max.bpm + " bpm, estimated from your age (208 − 0.7 × age). " : "Max " + Z.max.bpm + " bpm. ")
    + (Z.rest ? "Zones are % of your heart rate reserve (Karvonen), from a resting rate of " + Z.rest + " bpm." : "Zones are % of max until you add a resting heart rate.");
  return h("div", { class: "stack" }, h("h3", { text: "Heart rate zones" }), h("p", { class: "small", text: how }),
    h("dl", { class: "kv" }, Z.z.map(z => [h("dt", { text: "Zone " + z.n + ", " + (40 + z.n * 10) + " to " + (50 + z.n * 10) + "%" }), h("dd", { text: z.lo + " to " + z.hi + " bpm" })])));
}

/* ---------------- goals ---------------- */
const GOAL_KINDS = [["body", "Body"], ["lift", "Lift"], ["cardio", "Cardio"], ["event", "Event"]];
function bestLift(name) {
  const k = liftKey(name); let best = null;
  liftSeries(name).forEach(x => { if (!best || x.e > best.e) best = { e: x.e, date: x.date }; });
  const rm = num(DB.rm[k]); if (rm && (!best || rm > best.e)) best = { e: rm, date: DB.rmsrc[k] && DB.rmsrc[k].date, set: true };
  return best;
}
// efforts at a distance (within 2%), from single efforts and from interval reps of that distance
function cardioEfforts(sp, dist) {
  const out = [], near = d => d > 0 && Math.abs(d - dist) <= dist * 0.02;
  allVals(o => o.cardio && (o.sport || guessSport(o.name)) === sp).forEach(({ log, o }) => {
    if (o.how === "int") { if (o.per !== "time" && near(num(o.rdist))) (o.reps || []).forEach(x => { const t = parseTime(x); if (t > 0) out.push({ t, date: log.date }); }); }
    else { const d = num(o.dist), t = parseTime(o.time); if (near(d) && t > 0) out.push({ t, date: log.date }); }
  });
  return out;
}
function goalStatus(g) {
  const today = todayISO();
  if (g.kind === "event") {
    const d = isISO(g.date) ? dnum(g.date) - dnum(today) : null;
    return { title: g.label || "Event", note: g.note || "", frac: null, done: d != null && d < 0,
      line: d == null ? "No date set." : d > 0 ? plural(d, "day") + " to go, " + fmt(g.date, { year: "numeric" }) + "." : d === 0 ? "Today." : "Was " + fmt(g.date, { year: "numeric" }) + "." };
  }
  if (g.kind === "body") {
    const m = g.measure || BW, tg = num(g.target), u = bodyUnit(m), L = latestBody(m), title = m + " to " + fmtKg(tg) + u;
    if (tg == null) return { title, line: "No target set.", frac: null };
    if (!L) return { title, line: "Log " + m.toLowerCase() + " in Progress, Body, to track this.", frac: null };
    const f0 = num(g.start) != null ? num(g.start) : (firstBodyFrom(m, g.made) || L).val;
    const dir = Math.sign(tg - f0) || Math.sign(tg - L.val), done = dir === 0 || (dir < 0 ? L.val <= tg : L.val >= tg);
    const frac = f0 !== tg ? clamp((f0 - L.val) / (f0 - tg), 0, 1) : (done ? 1 : 0);
    return { title, frac, done, line: done ? "Reached: " + fmtKg(L.val) + u + " on " + fmtShort(L.date) + "." : fmtKg(r1(Math.abs(tg - L.val))) + u + " to go. Latest " + fmtKg(L.val) + u + " on " + fmtShort(L.date) + "." };
  }
  if (g.kind === "lift") {
    const tg = num(g.target), b = g.lift ? bestLift(g.lift) : null, title = (g.lift || "Lift") + ": 1RM " + fmtKg(tg) + " " + U();
    if (!b) return { title, line: "Log a set of " + (g.lift || "it") + " to track this.", frac: null };
    const done = b.e >= tg - 1e-9;
    return { title, frac: clamp(b.e / tg, 0, 1), done, line: (b.set ? "Your 1RM " : "Best est. 1RM ") + fmtKg(r1(b.e)) + " " + U() + (isISO(b.date) ? " (" + fmtShort(b.date) + ")" : "") + (done ? ". Reached." : ": " + fmtKg(r1(tg - b.e)) + " " + U() + " to go.") };
  }
  const sp = g.sport || "run", d = num(g.dist), tt = parseTime(g.time), title = sportLabel(sp) + " " + fmtD(sp, d) + (tt ? " in " + fmtMin(tt) : "");
  if (!d || !tt) return { title, line: "Set a distance and a time.", frac: null };
  const E = cardioEfforts(sp, d);
  if (!E.length) return { title, line: "No " + fmtD(sp, d) + " logged yet. Efforts within 2% of the distance count, interval reps included.", frac: null };
  const b = E.reduce((a, x) => x.t < a.t ? x : a, E[0]), done = b.t <= tt + 1e-9;
  return { title, frac: clamp(tt / b.t, 0, 1), done, line: "Best " + fmtMin(b.t) + " on " + fmtShort(b.date) + (done ? ". Reached." : ": " + fmtMin(b.t - tt) + " to go.") };
}
function goalRow(g, ctl) {
  const st = goalStatus(g);
  return h("div", { class: "goal" + (st.done ? " hit" : "") }, h("div", { class: "gt" }, h("b", { text: st.title }), ctl || null),
    st.frac != null ? h("div", { class: "gbar", role: "progressbar", "aria-label": st.title, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(st.frac * 100)) }, h("i", { style: "width:" + (st.frac * 100).toFixed(1) + "%" })) : null,
    h("span", { class: "small", text: st.line }), st.note ? h("span", { class: "gn", text: st.note }) : null);
}
function goalsCard() {
  if (!DB.goals.length) return emptyChart("Goals", "Set body, lift, cardio and event goals in Setup and track them here.");
  return h("div", { class: "card stack" }, h("h2", { text: "Goals" }), h("div", { class: "goals" }, DB.goals.map(g => goalRow(g))));
}
// the next event on or after a date
function nextEvent(date) {
  return DB.goals.filter(g => g.kind === "event" && isISO(g.date) && g.date >= date).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
}
const gdBlank = kind => ({ kind: kind || "body", measure: BW, target: "", lift: "", sport: "run", dist: "", time: "", date: "", label: "", note: "" });
function goalsEditor() {
  const box = h("div", { class: "stack" });
  if (DB.goals.length) box.append(h("div", { class: "goals" }, DB.goals.map(g => goalRow(g, h("button", { type: "button", class: "mini-btn del", "aria-label": "Remove goal: " + goalStatus(g).title, onclick: () => { DB.goals = DB.goals.filter(x => x !== g); save(); render(); } }, "Remove")))));
  else box.append(h("div", { class: "empty", text: "No goals yet." }));
  const D = ui.gd = ui.gd || gdBlank();
  const fx = (k, label, o) => field(label, inp(D[k], x => { D[k] = x; }, Object.assign({ label }, o || {})));
  const form = h("div", { class: "stack gform" }, h("h3", { text: "Add a goal" }), seg(GOAL_KINDS, D.kind, k => { D.kind = k; render(); }, "Kind of goal"));
  if (D.kind === "body") {
    const mi = inp(D.measure, x => { D.measure = x; }, { label: "Measurement" }); mi.setAttribute("list", "measnames");
    form.append(h("datalist", { id: "measnames" }, (DB.set.measures || []).filter(Boolean).map(n => h("option", { value: n }))),
      h("div", { class: "flds" }, field("Measurement", mi), fx("target", "Target" + (/weight/i.test(D.measure) ? " (" + U() + ")" : ""), { im: "decimal" })));
  } else if (D.kind === "lift") {
    const li = inp(D.lift, x => { D.lift = x; }, { label: "Lift", ph: "e.g. Back squat" }); li.setAttribute("list", "goallifts");
    form.append(h("datalist", { id: "goallifts" }, Array.from(new Set(LIFT_NAMES().concat(liftNames()))).map(n => h("option", { value: n }))),
      h("div", { class: "flds" }, field("Lift", li), fx("target", "Target 1RM (" + U() + ")", { im: "decimal" })));
  } else if (D.kind === "cardio") {
    const ss = h("select", { class: "in", "aria-label": "Sport" }, SPORTS.map(([k, l]) => h("option", { value: k }, l)));
    ss.value = D.sport; ss.addEventListener("change", () => { D.sport = ss.value; render(); });
    form.append(field("Sport", ss), h("div", { class: "flds" }, fx("dist", "Distance (" + SU(D.sport) + ")", { im: "decimal", ph: fineUnit(D.sport) ? "400" : "5" }), fx("time", "Target time", { ph: "22:00" })));
  } else {
    const di = h("input", { class: "in", type: "date", value: D.date || "", "aria-label": "Date" }); di.addEventListener("change", () => { D.date = di.value; });
    form.append(h("div", { class: "flds" }, field("Date", di), fx("label", "What it is", { ph: "e.g. Selection course" })),
      field("What you want from it", area(D.note, x => { D.note = x; }, "e.g. pass every test, finish strong", 2)));
  }
  const msg = h("p", { class: "small", role: "alert" });
  form.append(msg, h("button", { type: "button", class: "btn ghost", onclick: () => { const g = makeGoal(D); if (typeof g === "string") { msg.textContent = g; return; } DB.goals.push(g); ui.gd = gdBlank(D.kind); save(); render(); } }, "Add goal"));
  box.append(form);
  return box;
}
function makeGoal(D) {
  const g = { id: uid(), kind: D.kind, made: todayISO() };
  if (D.kind === "body") {
    const m = normT(D.measure) || BW, t = num(D.target); if (t == null) return "Enter a target number.";
    g.measure = m; g.target = String(t); const L = latestBody(m); if (L) g.start = String(L.val);
    if (DB.set.measures.indexOf(m) < 0) DB.set.measures.push(m);
  } else if (D.kind === "lift") {
    const t = num(D.target); if (!normT(D.lift)) return "Enter the lift."; if (!(t > 0)) return "Enter a target 1RM.";
    g.lift = normT(D.lift); g.target = String(t);
  } else if (D.kind === "cardio") {
    const d = num(D.dist), t = parseTime(D.time); if (!(d > 0)) return "Enter a distance."; if (!(t > 0)) return "Enter a target time, like 22:00.";
    g.sport = D.sport; g.dist = String(d); g.time = String(D.time).trim();
  } else {
    if (!isISO(D.date)) return "Pick a date.";
    g.date = D.date; g.label = normT(D.label) || "Event"; g.note = String(D.note || "").trim();
  }
  return g;
}
/* ---------------- setup ---------------- */
function viewSetup(v) {
  const S = DB.set;
  v.append(h("h1", { text: "Setup" }));
  if (!storeOK) v.append(h("div", { class: "banner warn", text: "This browser isn't saving. Private browsing blocks it. Export a backup now and open Askesis in a normal window." }));
  v.append(aboutCard(false));
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Goals" }), goalsEditor()));
  if (DB.prog) v.append(datesCard());
  // units and gym
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Units and gym" }),
    h("div", { class: "flds" }, h("div", { class: "f" }, h("span", { class: "fl", text: "Weight" }), seg([["kg", "kg"], ["lb", "lb"]], U(), k => { S.units = k; if (k === "lb" && S.step === 2.5) S.step = 5; if (k === "kg" && S.step === 5) S.step = 2.5; save(); render(); }, "Weight unit")),
      h("div", { class: "f" }, h("span", { class: "fl", text: "Distance" }), seg([["km", "km"], ["mi", "mi"]], DU(), k => { S.dist = k; save(); render(); }, "Distance unit"))),
    h("div", { class: "flds" }, field("Smallest jump (" + U() + ")", inp(S.step, x => { S.step = num(x) || S.step; save(); }, { im: "decimal" }), "Weights round to this."),
      field("Rest after a set", inp(fmtMin((num(S.rest) || 0) / 60), x => { const m = parseTime(x); if (m != null) { S.rest = Math.round(String(x).indexOf(":") >= 0 ? m * 60 : m); save(); } }, { ph: "3:00" }), "Counts up from each set you log. A program's lift defaults or a lift's own setting comes first."),
      field("Rest after a missed set", inp(fmtMin((num(S.restMiss) || 300) / 60), x => { const m = parseTime(x); if (m != null) { S.restMiss = Math.round(String(x).indexOf(":") >= 0 ? m * 60 : m); save(); } }, { ph: "5:00" }), "A set short of its reps. A program's lift defaults come first."),
      field("Bar (" + U() + ")", inp(S.bar, x => { S.bar = num(x) || 0; save(); }, { im: "decimal" })),
      field("Plates you have (" + U() + ")", inp((S.plates || []).join(", "), x => { S.plates = x.split(/[,\s]+/).map(Number).filter(n => n > 0); save(); }, { ph: "25, 20, 15, 10, 5, 2.5, 1.25" })))));
  v.append(awayCard());
  v.append(rmCard());
  // body measures
  const ms = h("div", { class: "stack" });
  (S.measures || []).forEach((m, i) => ms.append(h("div", { class: "row", style: "flex-wrap:nowrap" }, inp(m, x => { S.measures[i] = x; save(); }, { label: "Measurement " + (i + 1) }), h("button", { type: "button", class: "mini-btn del", "aria-label": "Remove " + m, onclick: () => { S.measures.splice(i, 1); save(); render(); } }, "×"))));
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Body measurements" }), h("p", { class: "small", text: "What you track in Progress, Body." }), ms, h("button", { type: "button", class: "btn ghost sm", onclick: () => { S.measures.push(""); save(); render(); } }, "+ Measurement")));
  v.append(lookCard());
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Put it on your home screen" }),
    h("p", { text: "iPhone: open this page in Safari, tap Share, then Add to Home Screen. Android: open it in Chrome, tap the menu, then Install app or Add to Home screen." }),
    h("p", { class: "small", text: "It then opens full screen and works offline after the first visit." })));
  // backup
  const file = h("input", { type: "file", accept: "application/json,.json", class: "hidden" });
  file.addEventListener("change", () => readFile(file, x => { if (x && x.db) restoreBackup(x); else if (x && x.prog) { ui.incoming = normProg(x.prog); go("today"); } else toast("That file isn't an Askesis backup."); }));
  const nLogs = Object.keys(DB.logs).length;
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Backup" }),
    h("p", { text: "Your program and " + plural(nLogs, "log entry", "log entries") + " live in this browser only. Clearing site data, or a new phone, loses them. Save a backup now and then, and keep it somewhere safe." }),
    h("button", { type: "button", class: "btn", onclick: () => { downloadJSON({ app: "askesis", kind: "backup", v: 1, saved: new Date().toISOString(), db: DB }, "askesis-backup-" + todayISO() + ".json"); } }, "Save a backup"),
    h("button", { type: "button", class: "btn ghost", onclick: () => file.click() }, "Restore from a backup"), file));
  v.append(h("div", { class: "card stack" }, h("h2", { text: "Erase" }), h("p", { class: "small", text: "Deletes your program, logs, 1RMs, measurements, goals and details about you from this browser. Save a backup first if you might want them." }),
    twoTap("Erase everything", "Tap again to erase everything", () => { DB = blankDB(); saveNow(); ui.sel = null; ui.b = null; toast("Erased."); go("today"); })));
  v.append(h("div", { class: "card stack" }, h("h2", { text: "About" }),
    h("p", { class: "small", text: "Askesis (ἄσκησις) is Greek for training. Musonius Rufus, a Roman Stoic of the first century, taught that since a person is body and soul, we should train both." }),
    h("p", { class: "small", text: "1RM estimates use the SASR load-to-reps table (1 rep 100%, 5 reps 85%, 10 reps 75%, 15 reps 65%). No account, no tracking, no server: the app is a page and your data stays on your device." })));
}
function restoreBackup(x) {
  if (!confirm("Replace everything in this browser with the backup from " + (x.saved ? fmt(x.saved.slice(0, 10), { year: "numeric" }) : "that file") + "?")) return;
  DB = normDB(x.db); saveNow(); ui.sel = null; ui.b = null; ui.flash = "Backup restored."; go("today");
}
function awayCard() {
  const box = h("div", { class: "card stack" }, h("h2", { text: "Away dates" }),
    h("p", { class: "small", text: "Leave, courses, travel. Those days keep the plan, open with a 'What you did instead' entry, and stay out of your missed list." }));
  (DB.set.away || []).slice().sort((a, b) => a.from < b.from ? -1 : 1).forEach(a => box.append(h("div", { class: "awrow" }, h("div", null, h("b", { text: a.label || "Away" }), h("div", { class: "small", text: fmt(a.from) + " to " + fmt(a.to) })),
    h("button", { type: "button", class: "mini-btn del", onclick: () => { DB.set.away = DB.set.away.filter(x => x !== a); save(); render(); } }, "Remove"))));
  const f = h("input", { class: "in", type: "date" }), t = h("input", { class: "in", type: "date" }), l = inp("", () => {}, { ph: "Annual leave" }), msg = h("p", { class: "small", role: "alert" });
  box.append(h("div", { class: "flds" }, field("From", f), field("To", t)), field("Label", l), msg,
    h("button", { type: "button", class: "btn ghost", onclick: () => { const a = f.value, b = t.value || f.value; if (!isISO(a) || !isISO(b) || b < a) { msg.textContent = "Pick a start date and an end date on or after it."; return; } DB.set.away.push({ from: a, to: b, label: normT(l.value) || "Away" }); save(); render(); } }, "Add away dates"));
  return box;
}
function rmCard() {
  const names = new Map(); LIFT_NAMES().forEach(n => names.set(liftKey(n), n)); Object.keys(DB.rm).forEach(k => { if (!names.has(k)) names.set(k, k); });
  const box = h("div", { class: "card stack" }, h("h2", { text: "1RMs" }), h("p", { class: "small", text: "Lifts set as % of 1RM use these. Ticking a set updates them on its own, only upward, from the SASR load table; a lower estimate offers a 'Use as 1RM' button instead. Type here to set one yourself." }));
  if (!names.size) { box.append(h("div", { class: "empty", text: "Add lifts to your program and they list here." })); return box; }
  names.forEach((n, k) => {
    const sr = DB.rmsrc[k], note = h("span", { class: "small", text: DB.rm[k] && sr && sr.kg != null ? "From " + fmtKg(sr.kg) + " x " + sr.reps + (isISO(sr.date) ? " on " + fmtShort(sr.date) : "") : DB.rm[k] ? "Entered by you" : "Not set" });
    box.append(h("div", { class: "awrow" }, h("div", null, h("b", { text: n }), h("div", null, note)), h("div", { style: "width:110px" }, inp(DB.rm[k] != null ? fmtKg(DB.rm[k]) : "", x => { const y = num(x); if (y) { DB.rm[k] = y; DB.rmsrc[k] = { date: todayISO() }; } else { delete DB.rm[k]; delete DB.rmsrc[k]; } note.textContent = y ? "Entered by you" : "Not set"; save(); }, { im: "decimal", label: n + " 1RM", ph: U() }))));
  });
  return box;
}
function lookCard() {
  const L = DB.set.look, box = h("div", { class: "card stack" }, h("h2", { text: "Look" }));
  const set = (k, val) => { L[k] = val; save(); applyLook(); render(); };
  box.append(h("div", { class: "f" }, h("span", { class: "fl", text: "Light or dark" }), seg([["auto", "Match phone"], ["light", "Light"], ["dark", "Dark"]], L.mode || "auto", k => set("mode", k), "Light or dark")),
    h("div", { class: "f" }, h("span", { class: "fl", text: "Accent: " + (ACC[L.acc] || ACC.verdigris)[0] }), h("div", { class: "swatches" }, Object.keys(ACC).map(k => h("button", { type: "button", class: "sw", "aria-label": ACC[k][0], title: ACC[k][0], "aria-pressed": String((L.acc || "verdigris") === k), style: "--swl:" + ACC[k][1] + ";--swd:" + ACC[k][2], onclick: () => set("acc", k) })))));
  const bg = (ACC[L.acc] || ACC.verdigris)[1], src = iconSrc();
  const opt = (k, lab, img) => h("button", { type: "button", class: "icopt", "aria-pressed": String((L.icon || "phi") === k), onclick: () => set("icon", k) }, img, lab);
  const grid = h("div", { class: "icons" }, ICONS.map(([k, lab]) => opt(k, lab, h("img", { alt: "", src: drawIcon(k, 120, false, bg).toDataURL("image/png") }))));
  if (src) grid.append(opt("custom", "Your picture", h("img", { alt: "", src })));
  const file = h("input", { type: "file", accept: "image/*", class: "hidden" });
  file.addEventListener("change", () => {
    const f = file.files && file.files[0]; if (!f) return;
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
      const sc = Math.max(512 / im.naturalWidth, 512 / im.naturalHeight), w = im.naturalWidth * sc, hh = im.naturalHeight * sc; g.drawImage(im, (512 - w) / 2, (512 - hh) / 2, w, hh); URL.revokeObjectURL(url);
      try { localStorage.setItem(ICONK, c.toDataURL("image/jpeg", 0.9)); } catch (e) { toast("Not enough space for that picture. Try a smaller one."); return; }
      iconImg = null; iconSig = ""; set("icon", "custom"); };
    im.onerror = () => { URL.revokeObjectURL(url); toast("That file didn't open as a picture."); };
    im.src = url;
  });
  grid.append(h("button", { type: "button", class: "icopt", onclick: () => file.click() }, h("span", { class: "icup", "aria-hidden": "true" }, "+"), src ? "New picture" : "Your picture"));
  box.append(h("h3", { text: "Home screen icon" }), grid, file, h("p", { class: "small", text: "Icons use your accent colour. Your phone keeps the icon it had when you added the app: remove it from the home screen and add it again to see a new one. Your data stays." }));
  return box;
}


// on set dates, or when you can: the program keeps its start date either way, so switching back restores it
function datesCard() {
  const P = DB.prog;
  return h("div", { class: "card stack" }, h("h2", { text: "How you train" }),
    seg([["dates", "On set dates"], ["free", "When I can"]], P.free ? "free" : "dates", k => {
      const f = k === "free"; if (f === !!P.free) return;
      P.free = f; ui.sel = null; ui.wo = null;
      if (!f && !isISO(P.start)) P.start = todayISO();
      save(); toast(f ? "No dates: Askesis keeps your place in the routines." : "Back on dates: day 1 is " + fmt(P.start, { year: "numeric" }) + "."); render();
    }, "How you train"),
    h("p", { class: "small", text: P.free ? "No start date or calendar cycles. Each session saves to the day you do it. The training days of " + P.name + " become routines you take in order, and progression counts sessions done. Plan becomes your History." : "Day 1 of " + P.name + " lands on a start date and each day follows the calendar. Pick When I can to log as you go instead." }),
    h("p", { class: "small", text: "Your logs, 1RMs and progress stay either way." }));
}
/* ---------------- tabs and render ---------------- */
const VIEWS = { today: viewDay, plan: viewPlan, build: viewBuild, progress: viewProgress, setup: viewSetup };
function render() {
  applyLook();
  $$("nav.tabs button").forEach(b => { if (b.dataset.tab === ui.tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  $("#pname").textContent = DB.prog ? DB.prog.name : "";
  const pb = $("nav.tabs button[data-tab=plan]"); if (pb && pb.lastChild) pb.lastChild.textContent = isFree() ? "History" : "Plan";
  const v = $("#view"); v.innerHTML = "";
  (VIEWS[ui.tab] || viewDay)(v);
  renderStrip();
}
function go(tab) { ui.tab = tab; if (tab !== "plan") ui.pc = null; if (tab !== "today") ui.sub = null; render(); window.scrollTo(0, 0); }
$$("[data-tab]").forEach(b => b.addEventListener("click", () => {
  const t = b.dataset.tab;
  if (t === ui.tab) { if (t === "today") ui.sel = null; if (t === "plan") ui.pc = null; if (t === "build") ui.b = null; }
  go(t);
}));
$$("#timer button").forEach(b => b.addEventListener("click", () => {
  const t = b.dataset.t; if (!TMR) return;
  if (t === "x") return stopTimer();
  TMR.target = Math.max(15, TMR.target + (+t)); if (Date.now() - TMR.t0 < TMR.target * 1000) TMR.rang = false; tickTimer();
}));
if (typeof window.__askesisTest === "function") window.__askesisTest({ get DB() { return DB; }, set DB(x) { DB = x; }, ui, render, go, instAt, resolveDay, dayAt, liftPlan, warmups, openWorkout, get TMR() { return TMR; }, stepOf, normProg, normDB, liftCfg, freePlace, freeDay, freeSlots, packProg, unpackProg, adoptProgram, saveNow, e1rm, hrZones, zoneOf, goalStatus, rateOf, startGuide });
load();
render();
checkHash();
window.addEventListener("hashchange", checkHash);
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
// Askesis service worker: network first for the app's own files, so updates arrive; cached copy when offline.
const CACHE = "askesis-__VER__";
const CORE = ["./", "index.html", "app.js", "style.css", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-512-maskable.png", "fonts/neohellenic-700.woff2", "fonts/neohellenic-greek-700.woff2", "fonts/atkinson-400.woff2", "fonts/atkinson-700.woff2", "fonts/atkinson-400-italic.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => null))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match("index.html"))));
  }
});
