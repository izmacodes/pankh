/** Report export for therapists: CSV, and a small real PDF written by hand (no library, works offline). */
import type { ReportRow } from "./history";

const n = (v: number | null, d = 0) => (v === null ? "" : v.toFixed(d));
export const NOTE = "Play metrics only. Informational, not a diagnosis or a medical measure.";
const pad = (x: number) => String(x).padStart(2, "0");
const when = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function toCsv(rows: ReportRow[], sky: (l: number) => string): string {
  const q = (s: string) => { const safe = /^[=+\-@]/.test(s) ? "'" + s : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const head = ["When", "Sky", "Mode", "Channel", "Finished", "Score", "Stars", "Flight time (s)", "Range of motion left-right", "Range of motion up-down", "Reaction (ms, approx.)", "Accuracy (%)", "Rest prompts"];
  const lines = rows.map((r) => [when(r.startedAt), sky(r.level), r.mode, r.channel, r.completed ? "yes" : "no", String(r.score), String(r.stars), r.durationMs === null ? "" : n(r.durationMs / 1000), n(r.romYaw, 2), n(r.romPitch, 2), n(r.reactionMs), r.accuracy === null ? "" : n(r.accuracy * 100), String(r.restPrompts)].map(q).join(","));
  return [head.map(q).join(","), ...lines, "", q(NOTE)].join("\r\n");
}

/** Builds a one-or-more-page A4 PDF with a summary, two trend charts and the flight table. */
export function toPdf(player: string, rows: ReportRow[], sky: (l: number) => string): Uint8Array {
  const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1");
  const text = (x: number, y: number, s: string, size = 10, bold = false) => `BT /F${bold ? 2 : 1} ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET\n`;
  const chart = (x: number, y: number, w: number, hgt: number, title: string, values: (number | null)[]) => {
    const pts = values.flatMap((v, i) => (v === null ? [] : [[i, v]]));
    let s = text(x, y + hgt + 8, title, 10, true) + `0.8 G ${x} ${y} ${w} ${hgt} re S 0 G\n`;
    if (!pts.length) return s + text(x + 10, y + hgt / 2, "No data for this input", 9);
    const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]), lo + 1e-6), m = Math.max(1, values.length - 1);
    const P = (p: number[]) => `${(x + 6 + (p[0] / m) * (w - 12)).toFixed(1)} ${(y + 6 + ((p[1] - lo) / (hi - lo)) * (hgt - 12)).toFixed(1)}`;
    s += `0.12 0.45 0.45 RG 1.5 w ${pts.map((p, i) => P(p) + (i ? " l" : " m")).join(" ")} S 0 G 1 w\n`;
    return s + text(x + w - 60, y + hgt + 8, `${lo.toFixed(0)} - ${hi.toFixed(0)}`, 8);
  };
  const chrono = [...rows].reverse();
  const pages: string[] = [];
  let y = 800, c = "";
  c += text(40, y, "PANKH progress report", 18, true);
  c += text(40, y - 20, `${player}  |  ${rows.length} flights  |  printed ${when(Date.now())}`);
  c += text(40, y - 34, NOTE, 9);
  c += chart(40, 640, 250, 90, "Reaction time (ms, approx.), oldest to newest", chrono.map((r) => r.reactionMs));
  c += chart(305, 640, 250, 90, "Range of motion left-right", chrono.map((r) => r.romYaw));
  y = 610;
  const cols = [40, 130, 225, 285, 345, 385, 420, 470, 515];
  const header = () => { ["When", "Sky", "Mode", "Channel", "Score", "Stars", "Time", "Reaction", "Rests"].forEach((t, i) => (c += text(cols[i], y, t, 9, true))); y -= 14; };
  header();
  for (const r of rows) {
    if (y < 50) { pages.push(c); c = ""; y = 800; header(); }
    [when(r.startedAt), sky(r.level), r.mode, r.channel, String(r.score), String(r.stars), r.durationMs === null ? "-" : `${Math.round(r.durationMs / 1000)} s`, r.reactionMs === null ? "-" : `${r.reactionMs.toFixed(0)} ms`, String(r.restPrompts)].forEach((t, i) => (c += text(cols[i], y, t, 9)));
    y -= 13;
  }
  pages.push(c);
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  pages.forEach((p, i) => objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${p.length} >>\nstream\n${p}endstream`));
  let pdf = "%PDF-1.4\n"; const at: number[] = [];
  objs.forEach((o, i) => { at.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => String(a).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Uint8Array.from(pdf, (ch) => ch.charCodeAt(0));
}

export function download(name: string, data: string | Uint8Array, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data as BlobPart], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
