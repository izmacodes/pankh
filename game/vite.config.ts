import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5173,
    // The API runs on :8000 in development; the Edge Engine on :8765.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
} as any);
