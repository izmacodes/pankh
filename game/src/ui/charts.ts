/** Minimal, accessible canvas charts (line, bar, sparkline). Each canvas gets an aria-label summary. */
export interface Series { label: string; color: string; values: number[]; }

function setup(c: HTMLCanvasElement) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = c.clientWidth || c.width, hgt = c.clientHeight || c.height;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(hgt * dpr); }
  const ctx = c.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, hgt);
  return { ctx, w, h: hgt };
}

const css = (v: string, fb: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb;

export function lineChart(c: HTMLCanvasElement, series: Series[], opts: { min?: number; max?: number; yLabel?: string; xLabel?: string; target?: number } = {}) {
  const { ctx, w, h } = setup(c);
  const pad = { l: 38, r: 10, t: 12, b: 24 };
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  if (!all.length) { ctx.fillStyle = css("--muted", "#aaa"); ctx.font = "13px system-ui"; ctx.fillText("No data yet", pad.l, h / 2); return; }
  let min = opts.min ?? Math.min(...all), max = opts.max ?? Math.max(...all);
  if (max - min < 1e-6) { const room = Math.abs(max) * 0.2 || 1; min -= room; max += room; }      // one flight, or all the same
  const X = (i: number, n: number) => pad.l + (n <= 1 ? 0.5 : i / (n - 1)) * (w - pad.l - pad.r);
  const Y = (v: number) => h - pad.b - ((v - min) / (max - min || 1)) * (h - pad.t - pad.b);
  ctx.strokeStyle = css("--grid", "rgba(255,255,255,.12)"); ctx.fillStyle = css("--muted", "#aab"); ctx.font = "11px system-ui"; ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const v = min + ((max - min) * k) / 4, y = Y(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
    ctx.fillText(v.toFixed(max - min < 5 ? 2 : 0), 2, y + 4);
  }
  if (opts.target !== undefined) {
    ctx.setLineDash([5, 4]); ctx.strokeStyle = css("--saffron", "#e08a1e");
    ctx.beginPath(); ctx.moveTo(pad.l, Y(opts.target)); ctx.lineTo(w - pad.r, Y(opts.target)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const s of series) {
    ctx.strokeStyle = s.color; ctx.lineWidth = 2.2; ctx.beginPath();
    s.values.forEach((v, i) => { const x = X(i, s.values.length), y = Y(v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    if (s.values.length <= 12) { ctx.fillStyle = s.color; s.values.forEach((v, i) => { ctx.beginPath(); ctx.arc(X(i, s.values.length), Y(v), 4, 0, 7); ctx.fill(); }); ctx.fillStyle = css("--muted", "#aab"); }
  }
  if (opts.xLabel) ctx.fillText(opts.xLabel, w - pad.r - ctx.measureText(opts.xLabel).width, h - 6);
  c.setAttribute("aria-label", series.map((s) => `${s.label}: latest ${s.values.at(-1)?.toFixed(2) ?? "none"}`).join("; "));
}

export function barChart(c: HTMLCanvasElement, items: { label: string; value: number; color?: string; note?: string }[], opts: { max?: number; unit?: string } = {}) {
  const { ctx, w, h } = setup(c);
  if (!items.length) return;
  const max = opts.max ?? Math.max(...items.map((i) => i.value), 1e-6);
  const rowH = Math.min(26, (h - 6) / items.length), labelW = Math.min(150, w * 0.38);
  ctx.font = "12px system-ui"; ctx.textBaseline = "middle";
  items.forEach((it, i) => {
    const y = 4 + i * rowH;
    ctx.fillStyle = css("--text", "#fff"); ctx.fillText(it.label, 4, y + rowH / 2);
    const bw = Math.max(2, ((w - labelW - 70) * it.value) / max);
    ctx.fillStyle = it.color ?? css("--teal", "#1e9e9a");
    ctx.beginPath(); ctx.roundRect(labelW, y + 3, bw, rowH - 6, 4); ctx.fill();
    ctx.fillStyle = css("--muted", "#ccd"); ctx.fillText(`${it.value.toFixed(it.value < 10 ? 1 : 0)}${opts.unit ?? ""}${it.note ? " " + it.note : ""}`, labelW + bw + 6, y + rowH / 2);
  });
  c.setAttribute("aria-label", items.map((i) => `${i.label} ${i.value.toFixed(1)}${opts.unit ?? ""}`).join(", "));
}

export function sparkline(c: HTMLCanvasElement, values: number[], color: string, max?: number) {
  const { ctx, w, h } = setup(c);
  if (values.length < 2) return;
  const m = max ?? Math.max(...values, 1);
  ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath();
  values.forEach((v, i) => { const x = (i / (values.length - 1)) * w, y = h - (Math.min(v, m) / m) * (h - 2) - 1; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.globalAlpha = 0.15; ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1;
}
