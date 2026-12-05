#!/usr/bin/env node
/**
 * Zero-dependency local preview server for Web AI Mascot.
 * Serves the standalone demo, static assets, mock note editor API, and /api/companion/chat proxy.
 */
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { onRequestGet, onRequestPost } from "../functions/api/companion/chat.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const port = Number(process.env.PORT || 4173);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml",
};

// In-memory demo notes for testing note binding & note edit proposals locally
const sampleNotes = JSON.parse(await readFile(path.join(root, "demo/sample-notes.json"), "utf8"));
const noteStore = new Map(sampleNotes.rows.map((n) => [n.path, { ...n }]));

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
  const pathname = url.pathname;

  try {
    // 1. Companion chat API (same handler as Cloudflare Pages Functions)
    if (pathname === "/api/companion/chat") {
      const env = {
        OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
        OPENAI_BASE_URL: process.env.OPENAI_BASE_URL || "",
        OPENAI_MODEL: process.env.OPENAI_MODEL || "",
      };
      if (req.method === "GET") {
        const resp = await onRequestGet({ env });
        res.writeHead(resp.status, Object.fromEntries(resp.headers.entries()));
        res.end(await resp.text());
        return;
      }
      if (req.method === "POST") {
        const raw = await readBody(req);
        const webReq = new Request(url.href, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: raw,
        });
        const resp = await onRequestPost({ request: webReq, env });
        res.writeHead(resp.status, Object.fromEntries(resp.headers.entries()));
        res.end(await resp.text());
        return;
      }
    }

    // 2. Demo notes index & in-memory editor API
    if (pathname === "/archive/data.json") {
      sendJson(res, 200, { rows: [...noteStore.values()] });
      return;
    }
    if (pathname === "/api/editor/notes") {
      sendJson(res, 200, {
        notes: [...noteStore.values()].map((n) => ({ name: n.title, path: n.path })),
      });
      return;
    }
    if (pathname === "/api/editor/note" && req.method === "GET") {
      const p = url.searchParams.get("path") || "";
      const hit = noteStore.get(p);
      if (!hit) return sendJson(res, 404, { ok: false, error: "示例笔记不存在" });
      return sendJson(res, 200, { ok: true, path: hit.path, sha: "demo-sha", content: hit.content });
    }
    if (pathname === "/api/editor/note" && req.method === "POST") {
      const body = JSON.parse((await readBody(req)) || "{}");
      const p = String(body.path || "").trim();
      const content = String(body.content || "");
      const title = p.split("/").pop().replace(/\.md$/i, "");
      noteStore.set(p, { title, path: p, summary: "演示模式已更新", url: "#demo-notes", content });
      return sendJson(res, 200, { ok: true, path: p, sha: "demo-sha-" + Date.now() });
    }

    // 3. Static files mapping
    let filePath = null;
    if (pathname === "/" || pathname === "/index.html") {
      filePath = path.join(root, "demo/index.html");
    } else if (pathname === "/css/gpt-mascot.css") {
      filePath = path.join(root, "src/gpt-mascot.css");
    } else if (pathname === "/js/gpt-mascot-client.js") {
      filePath = path.join(root, "src/gpt-mascot-client.js");
    } else if (pathname.startsWith("/icons/gpt-mascot/")) {
      filePath = path.join(root, "assets/sprites", path.basename(pathname));
    } else if (pathname.startsWith("/audio/gpt-mascot/")) {
      filePath = path.join(root, "assets/voice", path.basename(pathname));
    }

    if (!filePath) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const buf = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(buf);
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || "Server error" });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Web AI Mascot demo running at http://127.0.0.1:${port}`);
});
