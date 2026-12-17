/**
 * PANKH for Windows — a desktop window around the same game.
 * Serves the built game from a tiny local web server on http://127.0.0.1:5180 (so the camera,
 * MediaPipe WASM and the local Intel Edge Engine all work exactly as in the browser), forwards
 * /api/* to the hosted PANKH server for leaderboards (the game also works fully offline), and
 * allows camera/microphone for this window only.
 */
const { app, BrowserWindow, session, shell } = require("electron");
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "app");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".task": "application/octet-stream", ".gz": "application/octet-stream", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".csv": "text/csv" };

/**
 * Optional pankh-config.json next to PANKH.exe, all fields optional:
 *   { "api": "https://your-server", "port": 5180, "engine": "http://127.0.0.1:8765" }
 */
function readConfig() {
  const dirs = [process.env.PORTABLE_EXECUTABLE_DIR, path.dirname(process.execPath), __dirname].filter(Boolean);
  for (const d of dirs) {
    const f = path.join(d, "pankh-config.json");
    if (!fs.existsSync(f)) continue;
    try { return JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")); } catch (e) { console.error(`${f} is not valid JSON and was ignored:`, e.message); }
  }
  return {};
}
const config = readConfig();
const API = String(process.env.PANKH_API || config.api || "https://pankh-m6b3.onrender.com").replace(/\/$/, "");
const PORT = Number(process.env.PANKH_PORT || config.port) || 5180;

function proxy(req, res) {
  const offline = () => { if (!res.headersSent) res.writeHead(503, { "Content-Type": "application/json" }); res.end('{"detail":"offline"}'); };
  let target;
  try { target = new URL(API + req.url); } catch { return offline(); }
  const headers = { ...req.headers, host: target.host };
  const r = (target.protocol === "http:" ? http : https).request(target, { method: req.method, headers, timeout: 15000 }, (up) => {
    res.writeHead(up.statusCode || 502, up.headers);
    up.pipe(res);
  });
  r.on("timeout", () => r.destroy(new Error("timeout")));
  r.on("error", offline);
  req.pipe(r);
}

function answer(req, res) {
  if (req.url.startsWith("/api/")) return proxy(req, res);
  let p = "/";
  try { p = decodeURIComponent(req.url.split("?")[0]); } catch { /* broken address → start page */ }
  let f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    if (path.extname(p)) { res.writeHead(404); return res.end(); }
    f = path.join(ROOT, "index.html");
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Content-Length": fs.statSync(f).size });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(f).pipe(res);
}

/** Saved settings belong to the address, so the same ports are tried in the same order every time. */
async function serve() {
  for (const port of [...Array.from({ length: 10 }, (_, i) => PORT + i), 0]) {
    const server = http.createServer(answer);
    const ok = await new Promise((done) => { server.once("error", () => done(false)); server.listen(port, "127.0.0.1", () => done(true)); });
    if (ok) return server;
  }
  throw new Error("no free port");
}

let win;
// A second start shows the running game instead of opening a copy on another port.
if (!app.requestSingleInstanceLock()) app.quit();
else app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  if (!app.hasSingleInstanceLock()) return;
  const server = await serve();
  const { port } = server.address();
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(["media", "microphone", "camera", "speaker-selection", "persistent-storage"].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ["media", "microphone", "camera"].includes(perm));
  win = new BrowserWindow({
    width: 1366, height: 820, backgroundColor: "#0d0b3a", title: "PANKH", autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, autoplayPolicy: "no-user-gesture-required" },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.loadURL(`http://127.0.0.1:${port}/${config.engine ? `?engine=${encodeURIComponent(config.engine)}` : ""}`);
  win.maximize();
});
app.on("window-all-closed", () => app.quit());
