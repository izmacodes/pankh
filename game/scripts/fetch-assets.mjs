// Copies the MediaPipe WASM runtime into public/ and downloads the Face Landmarker model,
// so the game works offline (Wi-Fi off) once built. If the download fails, the game
// falls back to the CDN copy at runtime.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasmSrc = join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const wasmDst = join(root, "public/mediapipe/wasm");
const modelDst = join(root, "public/models/face_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

mkdirSync(wasmDst, { recursive: true });
mkdirSync(dirname(modelDst), { recursive: true });
cpSync(wasmSrc, wasmDst, { recursive: true });
console.log("[assets] MediaPipe wasm copied");

if (existsSync(modelDst)) {
  console.log("[assets] face_landmarker.task present");
} else {
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(modelDst, Buffer.from(await res.arrayBuffer()));
    console.log("[assets] face_landmarker.task downloaded");
  } catch (e) {
    console.warn("[assets] model download failed, runtime will use CDN:", e.message);
  }
}

// Offline voice control: small Indian-English Vosk model (Apache-2.0, 37 MB). Not kept in git.
const voskDst = join(root, "public/models/vosk-en-in.tar.gz");
const VOSK_URL = "https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-in-0.4.tar.gz";
const VOSK_SHA = "9baa24e2049fba77164fdf01a538b59d49102efbf980d240431b8c4a91f1cc8d";
const sha = (b) => createHash("sha256").update(b).digest("hex");
if (existsSync(voskDst) && sha(readFileSync(voskDst)) === VOSK_SHA) {
  console.log("[assets] offline voice model present");
} else {
  try {
    console.log("[assets] downloading the offline voice model (37 MB, once)…");
    const res = await fetch(VOSK_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (sha(buf) !== VOSK_SHA) throw new Error("checksum does not match");
    writeFileSync(voskDst, buf);
    console.log("[assets] offline voice model downloaded");
  } catch (e) {
    console.warn("[assets] VOICE MODEL MISSING — offline voice control will not work in this build:", e.message);
  }
}
