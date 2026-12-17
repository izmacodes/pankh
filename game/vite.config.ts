import { defineConfig } from "vite";

/**
 * MediaPipe Tasks posts usage metrics to Google about once a minute and has no setting to stop it.
 * PANKH promises that nothing leaves the device, so the queue is emptied instead of sent.
 * The build fails if a library update changes this code, so the logging cannot return unnoticed.
 */
function noMediaPipeMetrics() {
  const find = "flush(t,e){if(this.error)", put = "flush(t,e){this.i=[];if(this.error)";
  return {
    name: "no-mediapipe-metrics",
    transform(code: string, id: string) {
      if (!/@mediapipe[\\/]tasks-vision[\\/]vision_bundle\.mjs/.test(id)) return;
      if (code.split(find).length !== 2) throw new Error("MediaPipe changed: check how it sends usage metrics, then update noMediaPipeMetrics in vite.config.ts");
      return { code: code.replace(find, put), map: null };
    },
  };
}

export default defineConfig({
  plugins: [noMediaPipeMetrics()],
  optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] },      // so the plugin also applies to `npm run dev`
  server: {
    port: 5173,
    // The API runs on :8000 in development; the Edge Engine on :8765.
    proxy: { "/api": process.env.PANKH_API ?? "http://127.0.0.1:8000" },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
} as any);
