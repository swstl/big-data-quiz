// Sanity check for the quiz page: node check.mjs
// Every static question must accept its own shown answer (A) and reject blank/nonsense input;
// every generator must produce self-consistent questions; clock maths must match the teacher's tables.
import assert from "node:assert";
import { generateKeyPairSync, sign } from "node:crypto";
import { QZ, md, page, pick, interact, png, login, roomState, answer } from "./server.mjs";
const { Q, G, GROUPS, SID, grade, execRun, idsIn, card, newCid, A3X, M19X } = QZ;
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

// generated cards are reproducible from their id (links and Discord buttons rely on it)
for (const name of Object.keys(G)) {
  const cid = newCid("g:" + name);
  if (JSON.stringify(card(cid)) !== JSON.stringify(card(cid))) fail(`gen ${name}: same seed gave different cards`);
}
if (card("g:constructor:1") || card("g:ntp:x") || card("s:nope")) fail("card() accepts bad ids");

// server: link preview within Discord's limits
for (let i = 0; i < 300; i++) {
  const h = page("https://example.test");
  const desc = h.match(/og:description" content="([^"]*)"/)[1], json = h.match(/component-embed" type="application\/json">(.*?)<\/script>/)[1];
  if (Buffer.byteLength(desc) > 350 || Buffer.byteLength(json) > 3000 || JSON.parse(json).type !== 17) { fail("link preview over the limits"); break; }
}
for (const g of GROUPS) pick(g.id);

// server: every diagram card renders to a PNG for Discord, and its preview/message points at it
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
for (const q of [...Q.filter(q => q.x || q.ops), ...Array.from({ length: 30 }, () => card(newCid("g:lamportExec")))]) {
  const img = png(q);
  if (!img || !img.subarray(0, 4).equals(PNG) || img.length < 2000) { fail(`diagram PNG failed for ${q.s}`); break; }
}
if (png(Q.find(q => !q.x && !q.ops))) fail("PNG for a card without a diagram");
{
  let seen = 0;
  for (let i = 0; i < 400 && seen < 3; i++) {
    const h = page("https://example.test");
    if (!h.includes('"type":12')) continue;
    seen++;
    if (!/og:image" content="https:\/\/example\.test\/img\/[^"]+\.png"/.test(h) || !h.includes("summary_large_image")) fail("diagram preview has no og:image");
  }
  if (!seen) fail("no diagram card in 400 previews");
}

// server: Discord interactions end to end, signed with a throwaway key
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const call = (body, good = true) => {
  const raw = Buffer.from(JSON.stringify(body)), ts = "1700000000";
  const sig = sign(null, Buffer.concat([Buffer.from(ts), good ? raw : Buffer.from("x")]), privateKey).toString("hex");
  return interact(raw, { "x-signature-timestamp": ts, "x-signature-ed25519": sig }, publicKey);
};
assert.deepEqual(call({ type: 1 }), [200, { type: 1 }]);
assert.equal(call({ type: 1 }, false)[0], 401);
assert.equal(interact(Buffer.from("{}"), {}, null)[0], 404);
// /quiz opens the Activity; buttons on old quiz messages get a short private note
assert.deepEqual(call({ type: 2, data: { name: "quiz" } }), [200, { type: 12 }]);
if (call({ type: 3, data: { custom_id: "a|all|s:x" } })[1].data.flags !== 64) fail("old buttons not handled");

// Activity: login through a fake Discord, then two players in one activity see each other's ✓/✗ for a few seconds
process.env.DISCORD_APP_ID = "123"; process.env.DISCORD_CLIENT_SECRET = "secret";
const fakeDiscord = user => async (url, opts) => ({ json: async () => url.endsWith("/oauth2/token")
  ? (String(opts.body).includes("code=good") && String(opts.body).includes("client_secret=secret") ? { access_token: "tok-" + user.id } : { error: "invalid_grant" })
  : user });
const ann = await login("good", fakeDiscord({ id: "11", global_name: "Ann", avatar: "a1b2" }));
const bob = await login("good", fakeDiscord({ id: "22", username: "bob", avatar: "<script>" }));
assert.equal(ann.access_token, "tok-11");
await login("bad", fakeDiscord({ id: "33" })).then(() => fail("bad login code accepted"), () => {});
if (!page("https://example.test").includes('<meta name="discord-client-id" content="123">')) fail("page has no Discord client id");
const t0 = 1e12;
roomState("room1", ann.sid, t0); roomState("room1", bob.sid, t0);
if (!answer("room1", ann.sid, true, t0 + 100) || answer("room1", "nobody", true, t0)) fail("answer() accepts the wrong players");
answer("room1", bob.sid, false, t0 + 200);
let view = roomState("room1", bob.sid, t0 + 1000);
const a1 = view.find(p => p.id === "11"), b1 = view.find(p => p.id === "22");
if (view.length !== 2 || !a1.mark?.ok || b1.mark?.ok !== false || a1.right !== 1 || b1.answered !== 1 || !b1.me || a1.me) fail(`room view wrong: ${JSON.stringify(view)}`);
if (b1.avatar !== null || b1.name !== "bob" || a1.avatar !== "a1b2") fail("player name/avatar not cleaned");
view = roomState("room1", bob.sid, t0 + 5000);
if (view.some(p => p.mark)) fail("✓/✗ did not disappear after a few seconds");
view = roomState("room1", bob.sid, t0 + 30000);
if (view.length !== 1) fail("a player who left is still shown");
if (roomState("room2", "nobody") || roomState("x".repeat(101), bob.sid)) fail("room accepts bad input");

if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log(`ok: ${Q.length} fixed questions, ${Object.keys(G).length} generators; cards per group ${sizes.join(" ")}`);
