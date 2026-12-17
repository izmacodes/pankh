/**
 * The Intel "Engine" panel — the measurable demonstration:
 * active perception source & device (from OpenVINO), latency p50/p95, end-to-end p95,
 * motion-aware inference rate & inferences/min, engine FPS, CPU %, game FPS,
 * live latency chart, CPU/GPU/NPU/AUTO hot-switch and an on-device benchmark.
 */
import type { App } from "../main";
import { $, h, toast, fmt } from "./dom";
import { barChart, sparkline } from "./charts";
import type { BenchRow } from "../input/providers/edgeEngine";

export class EnginePanel {
  private root = $("#engine");
  open = false;
  private last = 0;
  private lat: number[] = [];
  private rateHist: number[] = [];
  private els: Record<string, HTMLElement> = {};
  private bench: BenchRow[] = [];

  constructor(private app: App) { this.render(); }

  toggle(force?: boolean) {
    this.open = force ?? !this.open;
    this.root.classList.toggle("open", this.open);
    if (this.open) { this.render(); this.app.edge.refreshStatus().then(() => this.render()); }
  }
  refresh() { if (this.open) this.render(); }

  private render() {
    const a = this.app;
    const st = a.engineStats();
    const edge = a.edgeUp;
    const usingEdge = a.source === a.edge;
    const e = (k: string, el: HTMLElement) => (this.els[k] = el);
    const devs = (a.edge.stats().devices ?? []).length ? a.edge.stats().devices! : ["CPU", "GPU", "NPU"];
    this.root.innerHTML = "";
    this.root.append(
      h("div.row", { style: { justifyContent: "space-between" } }, h("h2.title", { style: { fontSize: "1.5rem" } }, "Intel Engine"), h("button.btn.small", { onclick: () => this.toggle(false), "aria-label": "Close engine panel" }, "✕")),
      h("p.note", {}, "Perception runs on this device. ", h("b", {}, "0 camera frames"), " and ", h("b", {}, "0 audio"), " leave it — only numeric scores are stored."),
      h("div.row", { style: { justifyContent: "flex-start", margin: "8px 0" } },
        h("span.chip" + (edge ? ".live" : ".warn"), {}, edge ? "Edge Engine connected" : "Edge Engine offline"),
        h("span.chip" + (st ? ".live" : ".warn"), {}, usingEdge ? "Source: OpenVINO" : st ? "Source: Browser AI" : "Camera AI not started"),
      ),
      !st ? h("div.row", { style: { justifyContent: "flex-start", marginBottom: "6px" } },
        h("button.btn.small", { onclick: () => a.ensureSource().then(() => this.render()).catch(() => toast("Camera unavailable — allow camera access", "warn")) }, "Start camera AI"),
        h("span.note", {}, "Starts automatically when you play with face controls.")) : "",
      e("metrics", h("div.eng-grid")),
      h("div.note", {}, "Inference latency (ms), last ~4 s"),
      e("chart", h("canvas.eng-chart", { role: "img", "aria-label": "latency chart" })),
      h("div.note", { style: { marginTop: "6px" } }, "Inference rate (Hz) — motion-aware scheduler"),
      e("rchart", h("canvas.eng-chart", { style: { height: "60px" }, role: "img", "aria-label": "rate chart" })),
      h("h3", {}, "Scheduler"),
      h("div.seg", { role: "group", "aria-label": "Scheduler mode" },
        h("button" + ((st?.adaptive ?? true) ? ".on" : ""), { onclick: () => { a.source?.setAdaptive(true); a.edge.setAdaptive(true); setTimeout(() => this.render(), 50); } }, "Motion-aware 10/20/30 Hz"),
        h("button" + (st && !st.adaptive ? ".on" : ""), { onclick: () => { a.source?.setAdaptive(false); a.edge.setAdaptive(false); setTimeout(() => this.render(), 50); } }, "Fixed 30 Hz"),
      ),
      h("p.note", {}, "Fewer inferences when you're still → less CPU/GPU/NPU load on long sessions, with an instant jump to 30 Hz on any action onset and a p95-latency guard (100 ms budget)."),
      h("h3", {}, "OpenVINO device"),
      edge
        ? h("div.row", { style: { justifyContent: "flex-start" } }, ...[...new Set([...devs, "AUTO"])].map((d) =>
            h("button.btn.small" + (a.edge.stats().device === d ? ".on" : ""), { onclick: async () => { try { await a.edge.setDevice(d); toast(`Switched inference to ${d}`, "good"); } catch (err) { toast(String((err as Error).message), "warn"); } this.render(); } }, d)))
        : h("p.note", {}, "Optional: start the Edge Engine on this Intel PC (", h("span.kbd", {}, "run.bat engine"), ") to run face perception with OpenVINO on the Intel CPU, integrated GPU or NPU, then press Connect. Without it, the game uses the in-browser AI."),
      edge && a.edge.notes.length ? h("div", { role: "status" }, ...a.edge.notes.map((n) => h("p.note.bad", {}, n))) : "",
      h("div.row", { style: { justifyContent: "flex-start", marginTop: "8px" } },
        !edge ? h("button.btn.small", { onclick: async () => { try { await a.edge.start(); a.edgeUp = true; toast("Edge Engine connected", "good"); } catch { toast("Edge Engine not reachable at " + a.s.engineUrl, "warn"); } this.render(); } }, "Connect") : null,
        edge && !usingEdge ? h("button.btn.small", { onclick: () => a.switchSource("edge").then(() => this.render()).catch(() => toast("Could not switch", "warn")) }, "Use Edge for face") : null,
        usingEdge ? h("button.btn.small", { onclick: () => a.switchSource("browser").then(() => this.render()).catch(() => toast("Camera unavailable", "warn")) }, "Use Browser AI") : null,
        edge ? h("button.btn.small", { onclick: () => this.runBench() }, "Run benchmark") : null,
      ),
      e("bench", h("div")),
      h("h3", {}, "Adaptation"),
      h("div.row", { style: { justifyContent: "flex-start" } },
        h("button.btn.small", { onclick: () => { a.fatigue.simulated = true; toast("Fatigue simulation armed — a rest suggestion will appear within a second of play", "info"); } }, "Fatigue sim (demo)"),
        h("button.btn.small" + (a.game?.dda.locked ? ".on" : ""), { onclick: () => { if (a.game) { a.game.dda.locked = !a.game.dda.locked; this.render(); } } }, a.game?.dda.locked ? "Difficulty: locked" : "Difficulty: adaptive"),
      ),
      h("p.note", { style: { marginTop: "14px" } }, "Shortcut: press ", h("span.kbd", {}, "E"), " to open/close. Numbers are measured live, never typed in."),
    );
    this.renderBench();
    this.tick(performance.now(), true);
  }

  private async runBench() {
    const box = this.els.bench;
    box.innerHTML = ""; box.append(h("p.note", {}, "Running 300-frame benchmark on every device & precision… (the game keeps running)"));
    try { this.bench = await this.app.edge.bench(); this.renderBench(); toast("Benchmark complete — saved to bench/results.csv", "good"); }
    catch { box.innerHTML = ""; box.append(h("p.note.bad", {}, "Benchmark failed — is the engine running?")); }
  }

  private renderBench() {
    const box = this.els.bench; if (!box || !this.bench.length) return;
    box.innerHTML = "";
    const c = h("canvas.bench-chart", { role: "img" }) as HTMLCanvasElement;
    box.append(h("h3", {}, "Benchmark (p50 latency, lower is better)"), c,
      h("table.t", {}, h("tr", {}, ...["Device", "Prec.", "p50", "p95", "FPS", "CPU%"].map((x) => h("th", {}, x))),
        ...this.bench.map((r) => h("tr", {}, h("td", {}, r.device), h("td", {}, r.precision), h("td", {}, fmt(r.p50_ms, 1)), h("td", {}, fmt(r.p95_ms, 1)), h("td", {}, fmt(r.fps, 0)), h("td", {}, fmt(r.cpu_pct, 0))))));
    requestAnimationFrame(() => barChart(c, this.bench.map((r) => ({ label: `${r.device} ${r.precision}`, value: r.p50_ms, color: r.device === "NPU" ? "#5ce1e6" : r.device === "GPU" ? "#e08a1e" : "#c9c4e8" })), { unit: " ms" }));
  }

  tick(now: number, force = false) {
    if (!this.open || (!force && now - this.last < 250)) return;
    this.last = now;
    const a = this.app, st = a.engineStats();
    if (st) { this.lat.push(st.latP50); this.rateHist.push(st.rateHz); if (this.lat.length > 16) this.lat.shift(); if (this.rateHist.length > 60) this.rateHist.shift(); }
    const lat = (a.source as any)?.latencies as number[] | undefined;
    const m = this.els.metrics; if (!m) return;
    const cell = (v: string, l: string) => h("div.metric", {}, h("b", {}, v), h("span", {}, l));
    m.innerHTML = "";
    m.append(
      cell(st ? st.device : "–", st ? st.label : "no source"),
      cell(st ? `${fmt(st.latP50, 1)} / ${fmt(st.latP95, 1)}` : "–", "inference p50 / p95 ms"),
      cell(st?.e2eP95 !== undefined ? fmt(st.e2eP95, 1) : "–", "end-to-end p95 ms (capture→intent)"),
      cell(st ? `${fmt(st.rateHz, 0)} Hz` : "–", "inference rate now"),
      cell(st ? fmt(st.perMin, 0) : "–", "inferences / min"),
      cell(st ? fmt(st.fps, 0) : "–", "perception FPS"),
      cell(st?.cpu !== undefined ? `${fmt(st.cpu, 0)}%` : "n/a", "engine CPU (psutil)"),
      cell(fmt(a.fps, 0), "game render FPS"),
    );
    const c = this.els.chart as HTMLCanvasElement;
    sparkline(c, lat && lat.length > 2 ? lat : this.lat, "#5ce1e6");
    sparkline(this.els.rchart as HTMLCanvasElement, this.rateHist, "#e08a1e", 32);
  }
}
