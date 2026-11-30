// DevPulse server — Node 22.5+ built-ins only (http + node:sqlite), no npm install needed.
import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const ENV_FILE = path.join(ROOT, ".env");

/* ---------- Config (.env) ---------- */
if (existsSync(ENV_FILE)) {
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
if (!process.env.ADMIN_PASSWORD) {
  const pw = crypto.randomBytes(12).toString("base64url");
  appendFileSync(ENV_FILE, `ADMIN_PASSWORD=${pw}\n`);
  process.env.ADMIN_PASSWORD = pw;
  console.log("สร้างรหัสผ่านแอดมินใหม่ บันทึกไว้ในไฟล์ .env (ADMIN_PASSWORD)");
}
const PORT = Number(process.env.PORT) || 5510;
const HOST = process.env.HOST || "127.0.0.1";
const ADMIN_HASH = crypto.createHash("sha256").update(process.env.ADMIN_PASSWORD).digest();
const SESSION_HOURS = 8;

/* ---------- Database ---------- */
mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, "survey.db"));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS responses (
    id          TEXT PRIMARY KEY,
    created_at  TEXT NOT NULL,
    role        TEXT NOT NULL,
    exp         TEXT NOT NULL,
    org         TEXT NOT NULL,
    freq        TEXT NOT NULL,
    tools       TEXT NOT NULL,   -- JSON array
    likert      TEXT NOT NULL,   -- JSON object { s_speed: 1..5, ... }
    overall     INTEGER NOT NULL,
    areas       TEXT NOT NULL,   -- JSON array
    problems    TEXT NOT NULL,   -- JSON array
    career      TEXT NOT NULL,
    worry       TEXT NOT NULL DEFAULT '',
    solutions   TEXT NOT NULL,   -- JSON array
    support     TEXT NOT NULL,
    idea        TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_responses_created ON responses(created_at);
`);

const insertStmt = db.prepare(`
  INSERT INTO responses (id, created_at, role, exp, org, freq, tools, likert, overall, areas, problems, career, worry, solutions, support, idea)
  VALUES (:id, :created_at, :role, :exp, :org, :freq, :tools, :likert, :overall, :areas, :problems, :career, :worry, :solutions, :support, :idea)
`);
const listStmt = db.prepare("SELECT * FROM responses ORDER BY created_at DESC");
const deleteStmt = db.prepare("DELETE FROM responses WHERE id = ?");

const JSON_COLS = ["tools", "likert", "areas", "problems", "solutions"];
const rowOut = (r) => {
  const o = { ...r };
  for (const c of JSON_COLS) o[c] = JSON.parse(o[c]);
  return o;
};

/* ---------- Validation ---------- */
const STATEMENT_IDS = ["s_speed", "s_quality", "s_review", "s_skill", "s_replace", "s_expect", "s_junior", "s_security", "s_focus", "s_enjoy"];

function cleanText(v, max) {
  return typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max) : "";
}
function cleanList(v, maxItems) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((x) => cleanText(x, 120)).filter(Boolean))].slice(0, maxItems);
}

function validate(body) {
  const errors = [];
  const out = {
    role: cleanText(body.role, 120),
    exp: cleanText(body.exp, 60),
    org: cleanText(body.org, 120),
    freq: cleanText(body.freq, 60),
    tools: cleanList(body.tools, 12),
    areas: cleanList(body.areas, 3),
    problems: cleanList(body.problems, 3),
    career: cleanText(body.career, 60),
    worry: cleanText(body.worry, 600),
    solutions: cleanList(body.solutions, 4),
    support: cleanText(body.support, 80),
    idea: cleanText(body.idea, 600),
    overall: Number(body.overall),
    likert: {},
  };
  for (const k of ["role", "exp", "org", "freq", "career", "support"]) if (!out[k]) errors.push(k);
  for (const k of ["tools", "areas", "problems", "solutions"]) if (!out[k].length) errors.push(k);
  if (!Number.isInteger(out.overall) || out.overall < -5 || out.overall > 5) errors.push("overall");
  const lk = body.likert && typeof body.likert === "object" ? body.likert : {};
  for (const id of STATEMENT_IDS) {
    const v = Number(lk[id]);
    if (!Number.isInteger(v) || v < 1 || v > 5) { errors.push(`likert.${id}`); continue; }
    out.likert[id] = v;
  }
  return { out, errors };
}

/* ---------- Sessions & rate limits ---------- */
const sessions = new Map(); // token -> expires (ms)
const hits = new Map();     // key -> [timestamps]

function rateLimited(key, limit, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > limit;
}
setInterval(() => {
  const now = Date.now();
  for (const [t, exp] of sessions) if (exp < now) sessions.delete(t);
  for (const [k, list] of hits) if (!list.some((t) => now - t < 3600_000)) hits.delete(k);
}, 600_000).unref();

function getCookie(req, name) {
  const m = (req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function isAdmin(req) {
  const t = getCookie(req, "dp_admin");
  const exp = t && sessions.get(t);
  return !!exp && exp > Date.now();
}

/* ---------- HTTP helpers ---------- */
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

function send(res, status, body, headers = {}) {
  const isObj = typeof body === "object" && !Buffer.isBuffer(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": isObj ? "application/json; charset=utf-8" : headers["Content-Type"] || "text/plain; charset=utf-8",
    ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readJson(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("payload too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(Object.assign(new Error("invalid json"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

const clientIp = (req) => req.socket.remoteAddress || "unknown";

function toCSV(rows) {
  const cols = ["id", "created_at", "role", "exp", "org", "freq", "tools", ...STATEMENT_IDS, "overall", "areas", "problems", "career", "worry", "solutions", "support", "idea"];
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = rows.map((r) => cols.map((c) => {
    const v = STATEMENT_IDS.includes(c) ? r.likert[c] : r[c];
    return cell(Array.isArray(v) ? v.join(" | ") : v);
  }).join(","));
  return "﻿" + [cols.join(","), ...lines].join("\r\n");
}

/* ---------- Static files ---------- */
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json",
};
const PAGES = { "/": "index.html", "/admin": "admin.html" };

async function serveStatic(req, res, pathname) {
  const rel = PAGES[pathname] || pathname.replace(/^\/+/, "");
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, "Forbidden");
  try {
    const data = await readFile(file);
    const type = MIME[path.extname(file)] || "application/octet-stream";
    send(res, 200, data, { "Content-Type": type, "Cache-Control": type.startsWith("text/html") ? "no-cache" : "public, max-age=300" });
  } catch {
    send(res, 404, "Not found");
  }
}

/* ---------- Routes ---------- */
async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const { pathname } = url;
  const method = req.method;

  // Public: submit a response
  if (pathname === "/api/responses" && method === "POST") {
    if (rateLimited(`submit:${clientIp(req)}`, 20, 10 * 60_000)) return send(res, 429, { error: "ส่งบ่อยเกินไป ลองใหม่ภายหลัง" });
    const body = await readJson(req);
    const { out, errors } = validate(body);
    if (errors.length) return send(res, 400, { error: "ข้อมูลไม่ครบหรือไม่ถูกต้อง", fields: errors });
    const id = crypto.randomUUID();
    insertStmt.run({
      id, created_at: new Date().toISOString(),
      role: out.role, exp: out.exp, org: out.org, freq: out.freq,
      tools: JSON.stringify(out.tools), likert: JSON.stringify(out.likert), overall: out.overall,
      areas: JSON.stringify(out.areas), problems: JSON.stringify(out.problems), career: out.career,
      worry: out.worry, solutions: JSON.stringify(out.solutions), support: out.support, idea: out.idea,
    });
    return send(res, 201, { ok: true, id });
  }

  // Admin auth
  if (pathname === "/api/admin/login" && method === "POST") {
    if (rateLimited(`login:${clientIp(req)}`, 10, 15 * 60_000)) return send(res, 429, { error: "ลองเข้าสู่ระบบบ่อยเกินไป รอ 15 นาที" });
    const { password } = await readJson(req, 2048);
    const given = crypto.createHash("sha256").update(String(password || "")).digest();
    if (!crypto.timingSafeEqual(given, ADMIN_HASH)) {
      await new Promise((r) => setTimeout(r, 400));
      return send(res, 401, { error: "รหัสผ่านไม่ถูกต้อง" });
    }
    const token = crypto.randomBytes(32).toString("base64url");
    sessions.set(token, Date.now() + SESSION_HOURS * 3600_000);
    return send(res, 200, { ok: true }, {
      "Set-Cookie": `dp_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 3600}`,
    });
  }
  if (pathname === "/api/admin/logout" && method === "POST") {
    const t = getCookie(req, "dp_admin");
    if (t) sessions.delete(t);
    return send(res, 200, { ok: true }, { "Set-Cookie": "dp_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
  }

  if (pathname.startsWith("/api/admin/")) {
    if (!isAdmin(req)) return send(res, 401, { error: "ต้องเข้าสู่ระบบ" });

    if (pathname === "/api/admin/me" && method === "GET") return send(res, 200, { ok: true });

    if (pathname === "/api/admin/responses" && method === "GET") {
      return send(res, 200, { responses: listStmt.all().map(rowOut) }, { "Cache-Control": "no-store" });
    }

    const del = pathname.match(/^\/api\/admin\/responses\/([0-9a-f-]{36})$/);
    if (del && method === "DELETE") {
      const r = deleteStmt.run(del[1]);
      return r.changes ? send(res, 200, { ok: true }) : send(res, 404, { error: "ไม่พบคำตอบนี้" });
    }

    if (pathname === "/api/admin/export.csv" && method === "GET") {
      const stamp = new Date().toISOString().slice(0, 10);
      return send(res, 200, toCSV(listStmt.all().map(rowOut)), {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="devpulse-${stamp}.csv"`,
        "Cache-Control": "no-store",
      });
    }
    if (pathname === "/api/admin/export.json" && method === "GET") {
      const stamp = new Date().toISOString().slice(0, 10);
      return send(res, 200, JSON.stringify(listStmt.all().map(rowOut), null, 2), {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="devpulse-${stamp}.json"`,
        "Cache-Control": "no-store",
      });
    }
    return send(res, 404, { error: "not found" });
  }

  if (pathname.startsWith("/api/")) return send(res, 404, { error: "not found" });
  if (method !== "GET" && method !== "HEAD") return send(res, 405, "Method not allowed");
  return serveStatic(req, res, pathname);
}

http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (!err.status) console.error(err);
    if (!res.headersSent) send(res, err.status || 500, { error: err.status ? err.message : "server error" });
  });
}).listen(PORT, HOST, () => {
  console.log(`DevPulse พร้อมใช้งาน`);
  console.log(`  แบบสอบถาม  http://localhost:${PORT}/`);
  console.log(`  แอดมิน     http://localhost:${PORT}/admin`);
});
