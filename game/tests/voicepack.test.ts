import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { allSpokenLines, voiceKey, type Lang } from "../src/i18n";

const manifestPath = new URL("../public/voice/manifest.json", import.meta.url);

describe("Voice pack", () => {
  it("has a recorded clip for every spoken line", () => {
    expect(existsSync(manifestPath)).toBe(true);
    const manifest: Record<string, string[]> = JSON.parse(readFileSync(manifestPath, "utf8"));
    const missing: string[] = [];
    for (const line of allSpokenLines())
      for (const lang of ["en"] as Lang[])
        if (!manifest[lang]?.includes(voiceKey(lang, line[lang]))) missing.push(`${lang}: ${line[lang]}`);
    expect(missing, `run tools/voicepack/generate.py — missing clips:\n${missing.join("\n")}`).toEqual([]);
  });
  it("clip keys are stable", () => {
    expect(voiceKey("en", "Look up")).toBe(voiceKey("en", "Look up"));
    expect(voiceKey("en", "Look up")).not.toBe(voiceKey("en", "Look down"));
  });
});
