// Copies the built web game (game/dist) into the desktop app.
import { cpSync, rmSync, existsSync } from "node:fs";
const src = new URL("../game/dist", import.meta.url), dst = new URL("./app", import.meta.url);
if (!existsSync(src)) { console.error("Build the game first: cd game && npm run build"); process.exit(1); }
rmSync(dst, { recursive: true, force: true });
cpSync(src, dst, { recursive: true });
console.log("game copied into desktop/app");
