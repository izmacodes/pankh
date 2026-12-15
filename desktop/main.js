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
const PORT = 5180;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".task": "application/octet-stream", ".svg": "image/svg+xml", ".png": "image/png", ".csv": "text/csv" };

// Optional pankh-config.json next to PANKH.exe: { "api": "https://your-app.onrender.com" }
function apiBase() {
  const dirs = [process.env.PORTABLE_EXECUTABLE_DIR, path.dirname(process.execPath), __dirname].filter(Boolean);
  for (const d of dirs) {
    try { return JSON.parse(fs.readFileSync(path.join(d, "pankh-config.json"), "utf8")).api.replace(/\/$/, ""); } catch { /* next */ }
  }
  return process.env.PANKH_API || "https://pankh-m6b3.onrender.com";
}

function proxy(req, res) {
  const target = new URL(apiBase() + req.url);
  const r = https.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (up) => {
    res.writeHead(up.statusCode || 502, up.headers);
    up.pipe(res);
  });
  r.on("error", () => { res.writeHead(503, { "Content-Type": "application/json" }); res.end('{"detail":"offline"}'); });
  req.pipe(r);
}

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url.startsWith("/api/")) return proxy(req, res);
      let p = decodeURIComponent(req.url.split("?")[0]);
      let f = path.normalize(path.join(ROOT, p));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, "index.html");
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(res);
    });
    server.on("error", () => { server.listen(0, "127.0.0.1"); });   // port busy → any free port
    server.listen(PORT, "127.0.0.1", () => resolve(server));
    server.on("listening", () => resolve(server));
  });
}

app.whenReady().then(async () => {
  const server = await serve();
  const { port } = server.address();
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(["media", "microphone", "camera", "speaker-selection"].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ["media", "microphone", "camera"].includes(perm));
  const win = new BrowserWindow({
    width: 1366, height: 820, backgroundColor: "#0d0b3a", title: "PANKH", autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, autoplayPolicy: "no-user-gesture-required" },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.loadURL(`http://127.0.0.1:${port}/`);
  win.maximize();
});
app.on("window-all-closed", () => app.quit());
