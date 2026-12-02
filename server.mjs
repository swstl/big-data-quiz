// Serves the quiz page, with a random question in its Discord/OpenGraph link preview, and runs it as a
// Discord Activity: /quiz (or the app launcher) opens the quiz inside Discord, where everyone in the activity
// sees each other's avatars with a ✓ or ✗ for a few seconds after each answer.
// Diagrams are rendered to PNG for previews. Env: PORT (3000), DISCORD_APP_ID, DISCORD_PUBLIC_KEY (/interactions),
// DISCORD_TOKEN (registers the commands at start-up), DISCORD_CLIENT_SECRET (Activity login).
import http from "node:http";
import { readFileSync } from "node:fs";
import { createPublicKey, verify, randomUUID } from "node:crypto";
import { Resvg } from "@resvg/resvg-js";

export const HTML = readFileSync(new URL("index.html", import.meta.url), "utf8");
new Function(HTML.match(/<script id="quiz">([\s\S]*?)<\/script>/)[1])();
export const QZ = globalThis.QZ;
const { GROUPS, card, newCid, idsIn, drawExec, drawOps } = QZ;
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
  const app = process.env.DISCORD_APP_ID;
  return HTML.replace("</head>", `${app ? `<meta name="discord-client-id" content="${esc(app)}">\n` : ""}<meta property="og:site_name" content="IKT433 quiz">
<meta property="og:title" content="${esc(cutBytes(NAME[q.t], 70))}">
<meta property="og:description" content="${esc(cutBytes(question(q, true), 340))}">
<meta property="og:url" content="${esc(link)}">
<meta name="theme-color" content="#${COLOR[q.t].toString(16).padStart(6, "0")}">${img ? `
<meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="${w}"><meta property="og:image:height" content="${h}">
<meta name="twitter:card" content="summary_large_image">` : ""}
<script id="discord:component-embed" type="application/json">${JSON.stringify(embed).replace(/</g, "\\u003c")}</script>
</head>`);
}

/* ── Discord Activity: login, and a shared scoreboard per activity instance (in memory) ── */
const sessions = new Map();   // session id -> { id, name, avatar, at }
const rooms = new Map();      // activity instance id -> Map(user id -> { name, avatar, right, answered, mark, seen })
const MARK_MS = 4000, GONE_MS = 20000;

// Swaps the code from discordSdk.commands.authorize for an access token, and remembers who the player is.
export async function login(code, fetchFn = fetch) {
  const { DISCORD_APP_ID: client_id, DISCORD_CLIENT_SECRET: client_secret } = process.env;
  if (!client_id || !client_secret) throw new Error("the server has no DISCORD_APP_ID or DISCORD_CLIENT_SECRET");
  const tok = await (await fetchFn("https://discord.com/api/oauth2/token", { method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id, client_secret, grant_type: "authorization_code", code: String(code) }) })).json();
  if (!tok.access_token) throw new Error(`Discord did not accept the login (${String(tok.error || "no token").slice(0, 40)})`);
  const u = await (await fetchFn("https://discord.com/api/users/@me", { headers: { authorization: `Bearer ${tok.access_token}` } })).json();
  if (!/^\d{1,20}$/.test(u.id || "")) throw new Error("could not read the Discord user");
  const sid = randomUUID(), now = Date.now();
  for (const [k, x] of sessions) if (now - x.at > 864e5) sessions.delete(k);
  sessions.set(sid, { id: u.id, name: String(u.global_name || u.username || "player").slice(0, 32),
    avatar: /^[a-z0-9_]{1,64}$/i.test(u.avatar || "") ? u.avatar : null, at: now });
  return { access_token: tok.access_token, sid };
}
// Polled by every player: marks them present and returns everyone in the activity.
export function roomState(instance, sid, now = Date.now()) {
  const me = sessions.get(sid);
  if (!me || typeof instance !== "string" || !instance || instance.length > 100) return null;
  if (!rooms.has(instance)) rooms.set(instance, new Map());
  const room = rooms.get(instance), p = room.get(me.id) || { right: 0, answered: 0, mark: null };
  room.set(me.id, Object.assign(p, { name: me.name, avatar: me.avatar, seen: now }));
  for (const [id, x] of room) if (now - x.seen > GONE_MS) room.delete(id);
  return [...room].map(([id, x]) => ({ id, name: x.name, avatar: x.avatar, right: x.right, answered: x.answered, me: id === me.id,
    mark: x.mark && now - x.mark.at < MARK_MS ? x.mark : null }));
}
export function answer(instance, sid, ok, now = Date.now()) {
  const me = sessions.get(sid), p = me && rooms.get(instance)?.get(me.id);
  if (!p) return false;
  p.answered++;
  if (ok === true) p.right++;
  p.mark = { ok: ok === true, at: now };
  return true;
}
const sweep = (now = Date.now()) => { for (const [k, room] of rooms) if ([...room.values()].every(x => now - x.seen > GONE_MS)) rooms.delete(k); };

/* ── Discord interactions: /quiz opens the game ── */
const note = content => ({ type: 4, data: { flags: 64, content } });
const hexKey = hex => createPublicKey({ format: "jwk", key: { kty: "OKP", crv: "Ed25519", x: Buffer.from(hex, "hex").toString("base64url") } });
const KEY = process.env.DISCORD_PUBLIC_KEY ? hexKey(process.env.DISCORD_PUBLIC_KEY) : null;

// raw: request body (Buffer). Returns [status, json].
export function interact(raw, headers, key = KEY) {
  if (!key) return [404, { error: "Discord is not set up on this server" }];
  let ok = false;
  try { ok = verify(null, Buffer.concat([Buffer.from(String(headers["x-signature-timestamp"])), raw]), key, Buffer.from(String(headers["x-signature-ed25519"]), "hex")); } catch {}
  if (!ok) return [401, { error: "invalid request signature" }];
  const it = JSON.parse(raw);
  if (it.type === 1) return [200, { type: 1 }];
  if (it.type === 2) return [200, { type: 12 }];   // LAUNCH_ACTIVITY
  return [200, note("This button is from an older version of the quiz. Use /quiz to play.")];
}

const WHERE = { integration_types: [0, 1], contexts: [0, 1, 2] };
export const COMMANDS = [
  { name: "quiz", type: 1, description: "Play the IKT433 quiz game with everyone here", ...WHERE },
  { name: "launch", type: 4, handler: 2, description: "Play the IKT433 quiz game", ...WHERE }];   // the app launcher entry

async function register() {
  const { DISCORD_APP_ID: app, DISCORD_TOKEN: token } = process.env;
  if (!app || !token) return;
  const r = await fetch(`https://discord.com/api/v10/applications/${app}/commands`,
    { method: "PUT", headers: { authorization: `Bot ${token}`, "content-type": "application/json" }, body: JSON.stringify(COMMANDS) });
  console.log(r.ok ? "registered /quiz and the launch command" : `registering commands failed: ${r.status} ${await r.text()}`);
}

const readBody = req => new Promise((resolve, reject) => {
  const chunks = []; let size = 0;
  req.on("data", c => { chunks.push(c); if ((size += c.length) > 1e6) { reject(new Error("request too large")); req.destroy(); } });
  req.on("end", () => resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});
// The Discord Embedded App SDK, bundled at build time (npm run build); only needed inside Discord.
let SDK = null;
try { SDK = readFileSync(new URL("sdk.js", import.meta.url)); } catch {}

if (import.meta.main) {
  register().catch(e => console.error("registering commands failed:", e.message));
  setInterval(sweep, 60000).unref();
  http.createServer(async (req, res) => {
    const host = /^[a-z0-9.-]+(:\d+)?$/i.test(req.headers.host || "") ? req.headers.host : "localhost";
    const base = `${req.headers["x-forwarded-proto"] === "http" ? "http" : "https"}://${host}`;
    const send = (status, body, type) => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
    const json = (status, obj) => send(status, JSON.stringify(obj), "application/json");
    const url = new URL(req.url, "http://x"), path = url.pathname.replace(/^\/\.proxy(?=\/)/, "");   // inside Discord, requests may carry /.proxy/
    try {
      const body = req.method === "POST" ? await readBody(req) : null;
      if (req.method === "POST" && path === "/interactions") return json(...interact(body, req.headers));
      if (req.method === "POST" && path === "/api/token") return json(200, await login(JSON.parse(body).code));
      if (req.method === "POST" && path === "/api/answer") { const b = JSON.parse(body); return answer(String(b.i), String(b.s), b.ok) ? json(200, { ok: true }) : json(401, { error: "not logged in" }); }
      if (req.method === "GET" && path === "/api/room") { const r = roomState(url.searchParams.get("i"), url.searchParams.get("s")); return r ? json(200, r) : json(401, { error: "not logged in" }); }
      if ((req.method === "GET" || req.method === "HEAD") && (path === "/" || path === "/index.html")) return send(200, page(base), "text/html; charset=utf-8");
      if (req.method === "GET" && path === "/sdk.js" && SDK) { res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=3600" }); return res.end(SDK); }
      if (req.method === "GET" && /^\/img\/[^/]+\.png$/.test(path)) {
        const q = card(decodeURIComponent(path.slice(5, -4))), img = q && png(q);
        if (img) { res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); return res.end(img); }
      }
      send(404, "not found", "text/plain");
    } catch (e) {
      console.error(path, e.message);
      json(400, { error: e.message });
    }
  }).listen(+process.env.PORT || 3000);
}
