#!/usr/bin/env node
// Local-only air-gapped sandbox server for projects/ux-ui-33-v0937/docs.
// Uses Content-Security-Policy: connect-src 'self' data: blob: so outbound sync
// relays, license workers, Firebase, and Supabase are hard-blocked by the browser
// even if you import a real backup JSON with your own products and PINs.
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const DOCS_DIR = path.resolve(__dirname, "..", "docs");
const args = process.argv.slice(2);
const allowLan = args.includes("--lan");
const portArgIdx = args.indexOf("--port");
const PORT = Number((portArgIdx >= 0 && args[portArgIdx + 1]) || process.env.PORT || 4133);
const HOST = allowLan ? "0.0.0.0" : "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const srv = http.createServer((req, res) => {
  const clean = (req.url || "/").split("?")[0];
  if (clean === "/") {
    res.writeHead(302, { Location: "/ux-ui-33.html", "Cache-Control": "no-store" });
    res.end();
    return;
  }
  let rel = clean.replace(/^\/+/, "");
  try { rel = decodeURIComponent(rel); } catch (_) { res.writeHead(400); res.end("bad request"); return; }
  const fp = path.resolve(DOCS_DIR, rel);
  if (!fp.startsWith(DOCS_DIR + path.sep) && fp !== DOCS_DIR) {
    res.writeHead(403); res.end("forbidden"); return;
  }
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  const ext = path.extname(fp).toLowerCase();
  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  };
  if (ext === ".html") {
    // Hard browser-level air-gap: blocks all outbound WebSocket/fetch to relays/workers.
    headers["Content-Security-Policy"] = "connect-src 'self' data: blob:";
  }
  res.writeHead(200, headers);
  fs.createReadStream(fp).pipe(res);
});

srv.listen(PORT, HOST, () => {
  console.log(`friendly-123 UX-UI-33 air-gapped sandbox ready:`);
  console.log(`  App:         http://127.0.0.1:${PORT}/ux-ui-33.html`);
  console.log(`  Dashboard:   http://127.0.0.1:${PORT}/dashboard-ux-ui-33.html`);
  if (allowLan) {
    const ifaces = os.networkInterfaces();
    Object.values(ifaces).flat().forEach((info) => {
      if (info && info.family === "IPv4" && !info.internal) {
        console.log(`  LAN (phone): http://${info.address}:${PORT}/ux-ui-33.html`);
      }
    });
  }
  console.log(`  Air-gap CSP: connect-src 'self' data: blob: (zero sync/worker traffic)`);
});
