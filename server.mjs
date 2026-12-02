// Serves the quiz page, with a random question in its Discord/OpenGraph link preview,
// and a Discord app: /quiz posts a question, "Answer" opens a text box, the reply says right or wrong.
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

/* ── link preview ── */
export function page(base) {
  const { cid, q } = pick(), link = `${base}/?q=${encodeURIComponent(cid)}`;
  const img = svgOf(q) && imgUrl(base, cid), [w, h] = img ? imgSize(q) : [];
  const embed = { type: 17, accent_color: 0x2d5bd7, components: [
    { type: 10, content: cutBytes(`**${NAME[q.t]}** · ${q.s}\n\n${question(q)}`, 2000) },
    ...(img ? [{ type: 12, items: [{ media: { url: img } }] }] : []),
    { type: 1, components: [{ type: 2, style: 5, label: "Answer it", url: link }] }] };
  return HTML.replace("</head>", `<meta property="og:site_name" content="IKT433 quiz">
<meta property="og:title" content="${esc(cutBytes(NAME[q.t], 70))}">
<meta property="og:description" content="${esc(cutBytes(question(q, true), 340))}">
<meta property="og:url" content="${esc(link)}">
<meta name="theme-color" content="#2d5bd7">${img ? `
<meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="${w}"><meta property="og:image:height" content="${h}">
<meta name="twitter:card" content="summary_large_image">` : ""}
<script id="discord:component-embed" type="application/json">${JSON.stringify(embed).replace(/</g, "\\u003c")}</script>
</head>`);
}

/* ── Discord interactions ── */
// custom_id: "<action>|<chapter>|<card id>"; a = open answer box, m = answer submitted, n = next question
function ask(gid, base) {
  const { cid, q } = pick(gid);
  return { embeds: [{ title: cut(`${NAME[q.t]} · ${q.s}`, 256), description: cut(question(q), 4000), color: 0x2d5bd7,
      ...(svgOf(q) ? { image: { url: imgUrl(base, cid) } } : {}) }],
    components: [{ type: 1, components: [
      { type: 2, style: 1, label: "Answer", custom_id: `a|${gid}|${cid}` },
      { type: 2, style: 5, label: "Open on the site", url: `${base}/?q=${encodeURIComponent(cid)}` }] }] };
}
const modal = (gid, cid, q) => ({ custom_id: `m|${gid}|${cid}`, title: cut(`IKT433 · ${q.s}`, 45), components: [
  { type: 10, content: cut(question(q) + (svgOf(q) ? "\n\n*The diagram is in the message above.*" : ""), 3800) },
  { type: 18, label: "Your answer", description: q.pts ? "A few sentences; the key points are checked" : isMulti(q) ? "Separate the answers with commas" : "Short answer",
    component: { type: 4, custom_id: "answer", style: 2, required: true, max_length: 2000 } }] });
const value = cs => { for (const c of cs || []) { const v = c.custom_id === "answer" ? c.value : value(c.components || (c.component && [c.component])); if (v != null) return v; } };
function result(gid, q, val) {
  const r = grade(q, val), field = (name, v) => ({ name, value: cut(v || "-", 1024) });
  return { flags: 64, embeds: [{ title: r.ok ? "✓ Correct" : "✗ Not quite", color: r.ok ? 0x1f7a4d : 0xb3261e, fields: [
      field("Your answer", val), field("Answer", md(q.A)),
      ...(q.pts ? [field("Key points", q.pts.map(([l], i) => (r.hits[i] ? "✓ " : "✗ ") + md(l)).join("\n"))] : []),
      ...(q.ex ? [field("Why", md(q.ex))] : [])] }],
    components: [{ type: 1, components: [{ type: 2, style: 2, label: "Next question", custom_id: `n|${gid}|` }] }] };
}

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
  if (it.type === 3 && act === "a" && q) return [200, { type: 9, data: modal(gid, cid, q) }];
  if (it.type === 5 && act === "m" && q) return [200, { type: 4, data: result(gid, q, String(value(d.components) || "")) }];
  return [200, { type: 4, data: { flags: 64, content: "That question is gone (the quiz was updated). Run /quiz again." } }];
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
