// Writes every spoken line (en/hi/kn) with its clip key to tools/voicepack/lines.json.
// Run: node scripts/export-voice-lines.mjs   (Node 22.6+ strips TypeScript types natively)
import { writeFileSync } from "node:fs";
const m = await import("../src/i18n.ts");
const out = [], seen = new Set();
for (const line of m.allSpokenLines()) {
  for (const lang of ["en", "hi", "kn"]) {
    const text = line[lang];
    const key = m.voiceKey(lang, text);
    if (seen.has(lang + key)) continue;
    seen.add(lang + key);
    out.push({ lang, key, text });
  }
}
writeFileSync(new URL("../../tools/voicepack/lines.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(`exported ${out.length} lines`);
