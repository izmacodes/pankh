import { defineConfig } from "@playwright/test";

// Smoke test against the real stack: FastAPI serves the built game + API (SQLite).
export default defineConfig({
  workers: 2,   // more 3D browsers at once starve the simulated camera of frames, and short blinks are missed
  testDir: "e2e",
  timeout: 90_000,
  use: {
    baseURL: "http://127.0.0.1:8011",
    viewport: { width: 1366, height: 768 },
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] },
    permissions: ["camera", "microphone"],
  },
  webServer: {
    // Uses the repo's .venv Python.
    command: `${process.platform === "win32" ? ".venv\\Scripts\\python" : ".venv/bin/python"} -m uvicorn server.app.main:app --port 8011`,
    cwd: "..",
    env: { DATABASE_URL: "sqlite:///./server/e2e.db", TOKEN_SECRET: "e2e", ALLOWED_ORIGINS: "http://127.0.0.1:8011" },
    url: "http://127.0.0.1:8011/api/health",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
