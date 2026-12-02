// Serves the quiz page, with a random question in its Discord/OpenGraph link preview,
// and a Discord app: /quiz posts a question, "Answer" opens a text box, every answer is listed on the message
// (behind spoilers), and "Show answer" privately shows the answer to people who have answered.
// Diagrams are sent to Discord as PNG (rendered with resvg). Env: PORT (3000), DISCORD_PUBLIC_KEY (enables /interactions),
// DISCORD_APP_ID + DISCORD_TOKEN (registers the /quiz command at start-up).
import http from "node:http";
import { readFileSync } from "node:fs";
import { createPublicKey, verify } from "node:crypto";
import { Resvg } from "@resvg/resvg-js";

export const HTML = readFileSync(new URL("index.html", import.meta.url), "utf8");
new Function(HTML.match(/<script id="quiz">([\s\S]*?)<\/script>/)[1])();
export const QZ = globalThis.QZ;
const { GROUPS, card, newCid, idsIn, grade, isMulti, drawExec, drawOps } = QZ;
const NAME = Object.fromEntries(GROUPS.map(g => [g.id, g.name]));

/* ── text ── */
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };
// Question HTML to Discord markdown (or plain text for link previews).
export function md(html, plain = false) {
  const b = plain ? "" : "**", i = plain ? "" : "*";
  return String(html)
    .replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<\/?b>/gi, b).replace(/<\/?em>/gi, i)
    .replace(/<sub>(.*?)<\/sub>/gi, plain ? "_$1" : "\\_$1").replace(/<sup>(.*?)<\/sup>/gi, "^$1")
    .replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENT[e])
    .replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
const question = (q, plain) => md(q.q, plain) + (q.pre ? (plain ? "\n" : "\n```\n") + md(q.pre, true) + (plain ? "" : "\n```") : "");
const cut = (s, n) => s.length <= n ? s : s.slice(0, n - 1) + "…";
const cutBytes = (s, n) => Buffer.byteLength(s) <= n ? s : Buffer.from(s).subarray(0, n - 3).toString().replace(/\uFFFD+$/, "") + "…";
const esc = s => s.replace(/[&<>"]/g, c => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[c]};`);

export function pick(gid = "all") {
  const ids = idsIn(Object.hasOwn(NAME, gid) ? gid : "all"), cid = newCid(ids[Math.floor(Math.random() * ids.length)]);
  return { cid, q: card(cid) };
}

/* ── diagrams: Discord cannot show SVG, so the page's SVG is rendered to PNG ── */
const svgOf = q => q.x ? drawExec(q.x) : q.ops ? drawOps(q.ops) : null;
const imgUrl = (base, cid) => `${base}/img/${encodeURIComponent(cid)}.png`;
const ZOOM = 2, PAD = 16;
export function png(q) {
  const svg = svgOf(q);
  if (!svg) return null;
  const s = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/currentColor/g, "#1d1c1a")
    .replace(/viewBox="0 0 ([\d.]+) ([\d.]+)" width="[\d.]+" height="[\d.]+"/, (_, w, h) =>   // white margin around the drawing
      `viewBox="-${PAD} -${PAD} ${+w + 2 * PAD} ${+h + 2 * PAD}" width="${+w + 2 * PAD}" height="${+h + 2 * PAD}"`)
    .replace(/style="stroke:var\(--card\)"/g, 'stroke="#ffffff"').replace(/class="mono"/g, 'font-family="monospace"');
  return new Resvg(s, { background: "#ffffff", fitTo: { mode: "zoom", value: ZOOM },
    font: { defaultFontFamily: "DejaVu Sans", sansSerifFamily: "DejaVu Sans", monospaceFamily: "DejaVu Sans Mono" } }).render().asPng();
}
const imgSize = q => { const [, w, h] = svgOf(q).match(/width="([\d.]+)" height="([\d.]+)"/); return [Math.round((+w + 2 * PAD) * ZOOM), Math.round((+h + 2 * PAD) * ZOOM)]; };

/* ── look ── */
const COLOR = { i: 0x3b82f6, m: 0x14b8a6, c: 0xf59e0b, b: 0x8b5cf6, r: 0x10b981, l: 0xec4899, k: 0x6366f1, e: 0x06b6d4, f: 0xf97316 };
const header = q => `-# IKT433 quiz  ·  ${NAME[q.t]}  ·  ${q.s}`;
// Short one-line questions read as a heading, longer ones as plain text.
const body = q => { const t = question(q); return t.length <= 160 && !t.includes("\n") ? "### " + t : t; };
const hint = q => q.pts ? "A few sentences; the key points are checked" : isMulti(q) ? "Separate the answers with commas" : "Short answer";
const siteUrl = (base, cid) => `${base}/?q=${encodeURIComponent(cid)}`;

/* ── link preview ── */
export function page(base) {
  const { cid, q } = pick(), link = siteUrl(base, cid);
  const img = svgOf(q) && imgUrl(base, cid), [w, h] = img ? imgSize(q) : [];
  const embed = { type: 17, accent_color: COLOR[q.t], components: [
    { type: 10, content: cutBytes(`${header(q)}\n${body(q)}`, 2000) },
    ...(img ? [{ type: 12, items: [{ media: { url: img } }] }] : []),
    { type: 14 },
    { type: 1, components: [{ type: 2, style: 5, label: "Answer it", url: link }] }] };
  return HTML.replace("</head>", `<meta property="og:site_name" content="IKT433 quiz">
<meta property="og:title" content="${esc(cutBytes(NAME[q.t], 70))}">
<meta property="og:description" content="${esc(cutBytes(question(q, true), 340))}">
<meta property="og:url" content="${esc(link)}">
<meta name="theme-color" content="#${COLOR[q.t].toString(16).padStart(6, "0")}">${img ? `
<meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="${w}"><meta property="og:image:height" content="${h}">
<meta name="twitter:card" content="summary_large_image">` : ""}
<script id="discord:component-embed" type="application/json">${JSON.stringify(embed).replace(/</g, "\\u003c")}</script>
</head>`);
}

/* ── Discord: one public message per question, and everyone's answers are listed on it ── */
// custom_id "<action>|<chapter>|<card id>": a = open answer box, m = answer sent, s = show answer, n = next question.
// The answers are stored in the message itself (text display id 50), one line each:
//   [Name](https://discord.com/users/<id>) ||✓ answer||
const ANS_ID = 50, V2 = 1 << 15, EPHEMERAL = 1 << 6, NO_PINGS = { parse: [] };
const LINE = /^\[([^\]]*)\]\(https:\/\/discord\.com\/users\/(\d+)\) \|\|([✓✗]) (.*)\|\|$/;
const clean = s => String(s).replace(/\s+/g, " ").replace(/\|/g, "¦").trim();
const escMd = s => s.replace(/[\\*_~`[\]<]/g, "\\$&");
const unescMd = s => s.replace(/\\([\\*_~`[\]<])/g, "$1");
const userOf = it => it.member?.user || it.user || {};
const nameOf = it => clean(it.member?.nick || userOf(it).global_name || userOf(it).username || "").replace(/[[\]()\\*_~`]/g, "") || "someone";
const findText = (cs, id) => { for (const c of cs || []) { const v = c.id === id ? c.content : findText(c.components, id); if (v != null) return v; } };
const textLength = cs => (cs || []).reduce((n, c) => n + (c.content?.length || 0) + textLength(c.components), 0);
const maxLen = q => q.pts ? 500 : 200;

export const answersOf = msg => (findText(msg?.components, ANS_ID) || "").split("\n").map(l => l.match(LINE)).filter(Boolean)
  .map(([, name, id, mark, text]) => ({ name, id, ok: mark === "✓", text: unescMd(text) }));

function message(gid, cid, q, answers, base) {
  const btn = (act, label, emoji, style = 2) => ({ type: 2, style, label, emoji: { name: emoji }, custom_id: `${act}|${gid}|${act === "n" ? "" : cid}` });
  const list = answers.map(a => `[${a.name}](https://discord.com/users/${a.id}) ||${a.ok ? "✓" : "✗"} ${escMd(a.text)}||`).join("\n");
  return { flags: V2, allowed_mentions: NO_PINGS, components: [{ type: 17, accent_color: COLOR[q.t], components: [
    { type: 10, content: `${header(q)}\n${body(q)}` },
    ...(svgOf(q) ? [{ type: 12, items: [{ media: { url: imgUrl(base, cid) }, description: "Diagram for the question" }] }] : []),
    { type: 10, content: `-# ✏️ ${hint(q)}` },
    { type: 14, spacing: 2 },
    { type: 10, id: ANS_ID, content: answers.length
      ? `**Answers · ${answers.length}**\n${list}\n-# The answers are hidden behind spoilers. Answer first, then press Show answer.`
      : "**Answers**\n-# No answers yet. Press Answer to be the first." },
    { type: 1, components: [btn("a", "Answer", "✏️", 1), btn("s", "Show answer", "👀"), btn("n", "Next question", "➡️"),
      { type: 2, style: 5, label: "Site", url: siteUrl(base, cid) }] }] }] };
}
const ask = (gid, base) => { const { cid, q } = pick(gid); return message(gid, cid, q, [], base); };
const modal = (gid, cid, q, prev) => ({ custom_id: `m|${gid}|${cid}`, title: cut(`Your answer · ${q.s}`, 45), components: [
  { type: 10, content: cut(question(q) + (svgOf(q) ? "\n\n-# The diagram is in the message behind this box." : ""), 3800) },
  { type: 18, label: "Your answer", description: hint(q),
    component: { type: 4, custom_id: "answer", style: q.pts ? 2 : 1, required: true, max_length: maxLen(q), ...(prev ? { value: cut(prev, maxLen(q)) } : {}) } }] });
const value = cs => { for (const c of cs || []) { const v = c.custom_id === "answer" ? c.value : value(c.components || (c.component && [c.component])); if (v != null) return v; } };
// Only the person who pressed "Show answer" sees this.
function reveal(q, a) {
  const r = grade(q, a.text), parts = [
    `## ${r.ok ? "✓ You got it right" : "✗ Not quite"}`,
    `-# Your answer\n> ${escMd(a.text)}`,
    `**Answer**\n${md(q.A)}`,
    ...(q.pts ? [`**Key points**\n${q.pts.map(([l], i) => (r.hits[i] ? "✓ " : "✗ ") + md(l)).join("\n")}`] : []),
    ...(q.ex ? [`**Why**\n${md(q.ex)}`] : [])];
  return { flags: V2 | EPHEMERAL, allowed_mentions: NO_PINGS, components: [{ type: 17, accent_color: r.ok ? 0x22c55e : 0xef4444,
    components: [{ type: 10, content: cut(parts.join("\n\n"), 3900) }] }] };
}
const note = content => ({ type: 4, data: { flags: EPHEMERAL, allowed_mentions: NO_PINGS, content } });

const hexKey = hex => createPublicKey({ format: "jwk", key: { kty: "OKP", crv: "Ed25519", x: Buffer.from(hex, "hex").toString("base64url") } });
const KEY = process.env.DISCORD_PUBLIC_KEY ? hexKey(process.env.DISCORD_PUBLIC_KEY) : null;

// raw: request body (Buffer). Returns [status, json].
export function interact(raw, headers, base, key = KEY) {
  if (!key) return [404, { error: "Discord is not set up on this server" }];
  let ok = false;
  try { ok = verify(null, Buffer.concat([Buffer.from(String(headers["x-signature-timestamp"])), raw]), key, Buffer.from(String(headers["x-signature-ed25519"]), "hex")); } catch {}
  if (!ok) return [401, { error: "invalid request signature" }];
  const it = JSON.parse(raw), d = it.data || {};
  if (it.type === 1) return [200, { type: 1 }];
  if (it.type === 2) return [200, { type: 4, data: ask(d.options?.find(o => o.name === "chapter")?.value || "all", base) }];
  const [act, gid = "all", cid = ""] = String(d.custom_id).split("|"), q = card(cid);
  if (it.type === 3 && act === "n") return [200, { type: 4, data: ask(gid, base) }];
  if (!q) return [200, note("That question is gone (the quiz was updated). Run /quiz again.")];
  const answers = answersOf(it.message), me = String(userOf(it).id), mine = answers.find(a => a.id === me);
  if (it.type === 3 && act === "a") return [200, { type: 9, data: modal(gid, cid, q, mine?.text) }];
  if (it.type === 3 && act === "s") return [200, mine ? { type: 4, data: reveal(q, mine) } : note("Answer first, then you can see the answer. Anything counts, even “no idea”.")];
  if (it.type === 5 && act === "m") {
    const text = cut(clean(value(d.components) || ""), maxLen(q));
    if (!text) return [200, note("The answer was empty.")];
    const entry = { id: me, name: nameOf(it), ok: grade(q, text).ok, text };
    const msg = message(gid, cid, q, mine ? answers.map(a => a.id === me ? entry : a) : [...answers, entry], base);
    if (textLength(msg.components) > 4000) return [200, note("No room for more answers on this question. Press Next question.")];
    return [200, { type: 7, data: msg }];   // ponytail: two answers in the same instant can overwrite each other; fine for a few friends
  }
  return [200, note("Unknown button.")];
}

export const COMMAND = { name: "quiz", type: 1, description: "Random IKT433 exam practice question",
  integration_types: [0, 1], contexts: [0, 1, 2],
  options: [{ type: 3, name: "chapter", description: "Only questions from this chapter", required: false,
    choices: GROUPS.map(g => ({ name: cut((g.n ? g.n + ". " : "") + g.name, 100), value: g.id })) }] };

async function register() {
  const { DISCORD_APP_ID: app, DISCORD_TOKEN: token } = process.env;
  if (!app || !token) return;
  const r = await fetch(`https://discord.com/api/v10/applications/${app}/commands`,
    { method: "PUT", headers: { authorization: `Bot ${token}`, "content-type": "application/json" }, body: JSON.stringify([COMMAND]) });
  console.log(r.ok ? "registered /quiz" : `registering /quiz failed: ${r.status} ${await r.text()}`);
}

if (import.meta.main) {
  register().catch(e => console.error("registering /quiz failed:", e.message));
  http.createServer((req, res) => {
    const host = /^[a-z0-9.-]+(:\d+)?$/i.test(req.headers.host || "") ? req.headers.host : "localhost";
    const base = `${req.headers["x-forwarded-proto"] === "http" ? "http" : "https"}://${host}`;
    const send = (status, body, type) => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
    const path = req.url.split("?")[0];
    if (req.method === "POST" && path === "/interactions") {
      const chunks = []; let size = 0;
      req.on("data", c => { chunks.push(c); if ((size += c.length) > 1e6) req.destroy(); });
      req.on("end", () => {
        let out;
        try { out = interact(Buffer.concat(chunks), req.headers, base); } catch (e) { console.error(e); out = [500, { error: "server error" }]; }
        send(out[0], JSON.stringify(out[1]), "application/json");
      });
    } else if ((req.method === "GET" || req.method === "HEAD") && (path === "/" || path === "/index.html")) {
      send(200, page(base), "text/html; charset=utf-8");
    } else if (req.method === "GET" && /^\/img\/[^/]+\.png$/.test(path)) {
      let img = null;
      try { const q = card(decodeURIComponent(path.slice(5, -4))); img = q && png(q); } catch {}
      if (!img) return send(404, "not found", "text/plain");
      res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); res.end(img);
    } else send(404, "not found", "text/plain");
  }).listen(+process.env.PORT || 3000);
}
