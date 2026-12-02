// Sanity check for the quiz page: node check.mjs
// Every static question must accept its own shown answer (A) and reject blank/nonsense input;
// every generator must produce self-consistent questions; clock maths must match the teacher's tables.
import { readFileSync } from "node:fs";
import assert from "node:assert";
const html = readFileSync(new URL("index.html", import.meta.url), "utf8");
const src = html.match(/<script id="quiz">([\s\S]*?)<\/script>/)[1];
new Function(src)();
const { Q, G, GROUPS, SID, grade, execRun, idsIn, A3X, M19X } = globalThis.QZ;
const GRADERS = ["n", "k", "seq", "rel", "pts"];
let bad = 0;
const fail = (msg) => { bad++; console.error("FAIL", msg); };

Q.forEach((q, i) => {
  const at = `#${i} ${q.s}`;
  for (const f of ["t", "s", "q", "A"]) if (!q[f]) fail(`${at}: missing ${f}`);
  if (!GRADERS.some(g => q[g] != null)) fail(`${at}: no grader`);
  if (!grade(q, q.A).ok) fail(`${at}: own answer rejected: ${q.A}`);
  if (grade(q, "").ok || grade(q, "banana").ok || grade(q, "I don't know").ok) fail(`${at}: accepts nonsense`);
  if (q.x) execRun(q.x);
});

for (const [name, g] of Object.entries(G)) for (let i = 0; i < 400; i++) {
  const q = g();
  if (!q.q || !q.A || !q.t) { fail(`gen ${name}: missing field`); break; }
  if (!grade(q, q.A).ok) { fail(`gen ${name}: own answer rejected: ${q.A} | ${q.q}`); break; }
  if (grade(q, "banana").ok) { fail(`gen ${name}: accepts nonsense`); break; }
  if (q.x) execRun(q.x);
}

// Assignment 3 (e)/(g) teacher table, mock 19
const a3 = execRun(A3X).ev, by = name => a3.find(e => e.name === name);
const T = [["send(m1) at A", 1, [1,0,0,0]], ["receive(m1) at B", 2, [1,1,0,0]], ["receive(m2) at C", 3, [2,0,1,0]],
  ["receive(m3) at D", 4, [3,0,0,1]], ["send(m4) at B", 3, [1,2,0,0]], ["receive(m4) at D", 5, [3,2,0,2]],
  ["send(m5) at B", 4, [1,3,0,0]], ["receive(m5) at C", 5, [2,3,2,0]], ["send(m6) at C", 6, [2,3,3,0]],
  ["receive(m6) at D", 7, [3,3,3,3]], ["receive(m7) at A", 8, [4,3,4,0]], ["send(m7) at C", 7, [2,3,4,0]],
  ["send(m8) at A", 9, [5,3,4,0]], ["receive(m8) at B", 10, [5,4,4,0]], ["receive(m9) at B", 11, [5,5,5,0]], ["send(m9) at C", 8, [2,3,5,0]]];
for (const [n, L, V] of T) {
  const e = by(n);
  if (!e || e.L !== L || JSON.stringify(e.V) !== JSON.stringify(V)) fail(`A3 ${n}: got ${e && e.L} ${e && e.V}`);
}
const m19 = execRun(M19X).ev.map(e => `${e.name}=${e.L}`).join(" ");
assert.equal(m19, "send(m1) at B=1 send(m2) at C=1 receive(m1) at A=2 receive(m2) at B=2 send(m4) at B=3 send(m3) at A=3 receive(m4) at C=4 receive(m3) at C=5");

// a few wrong answers that must be rejected, and right answers in other words
const byS = s => Q.find(q => q.s === s);
const cases = [
  ["Mock Q17a", "43.2", false], ["Mock Q17a", "21,6 min", true], ["Mock Q19a", "3, 3, 4", false],
  ["Mock Q19b", "concurrent, b->a, a->b", true], ["Mock Q19b", "a->b, b->a, a->b", false],
  ["Mock Q20a", "p -> q -> r -> s", true], ["Mock Q20a", "s, r, q, p", false],
  ["Mock Q23a", "term 6, voted for nobody", true], ["Mock Q23a", "5, B", false],
  ["Mock Q24a", "red", false], ["Mock Q24a", "both red and blue", false],
  ["Mock Q20c", "fifo not causal; not fifo", true], ["Mock Q20c", "fifo and causal, not fifo", false],
  ["Mock Q18c", "perfect, eventually perfect", true], ["Mock Q18c", "eventually perfect, perfect", false],
  ["Mock Q21c", "causal broadcast", false], ["Mock Q22a", "6", false],
  ["Mock Q5 · Assignment 3 · 1a", "500ms", true], ["Assignment 3 · 1b", "δ/2", true],
  ["Mock Q13", "to avoid split votes", true], ["Mock Q17c", "idempotent", true], ["Mock Q17c", "deterministic", false],
];
for (const [s, input, want] of cases) {
  const q = byS(s);
  if (!q) { fail(`no question ${s}`); continue; }
  if (grade(q, input).ok !== want) fail(`${s}: "${input}" should be ${want ? "right" : "wrong"}`);
}

// progress tracking relies on unique, stable card ids and every card belonging to a chapter
if (new Set(SID).size !== SID.length) fail("duplicate card id (two identical questions?)");
const chapters = new Set(GROUPS.filter(g => g.n).map(g => g.id));
Q.forEach((q, i) => { if (!chapters.has(q.t)) fail(`#${i} ${q.s}: unknown chapter ${q.t}`); });
for (const [name, g] of Object.entries(G)) if (!chapters.has(g().t)) fail(`gen ${name}: unknown chapter`);
const sizes = GROUPS.map(g => `${g.id}:${idsIn(g.id).length}`);
for (const g of GROUPS) if (!idsIn(g.id).length) fail(`group ${g.id} is empty`);
if (idsIn("mock").length < 30) fail("mock group too small");

if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log(`ok: ${Q.length} fixed questions, ${Object.keys(G).length} generators; cards per group ${sizes.join(" ")}`);
