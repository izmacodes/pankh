/**
 * Speech recognisers behind one interface, tried in this order:
 *   1. "edge"  Whisper on the PANKH Edge Engine (OpenVINO, offline)
 *   2. "vosk"  built-in offline recogniser (WebAssembly, also inside PANKH.exe with Wi-Fi off)
 *   3. "web"   the browser's speech recognition — last resort, may use an online service
 * onWord fires as early as possible while flying; onFinal gives the finished phrase for menus.
 */
import { matchCommand } from "./voiceCommands";

export type VoiceEngine = "edge" | "vosk" | "web";
export const ENGINE_LABEL: Record<VoiceEngine, string> = { edge: "Edge Engine Whisper (offline)", vosk: "Built-in recogniser (offline)", web: "Browser speech (may be online)" };

/** Emits each word of a growing transcript once. */
export class WordTracker {
  private count = 0; private prev = "";
  /** Interim text may still change: its last word counts only when it is a clear command seen twice. */
  feed(text: string, final: boolean): string[] {
    const words = text.split(/\s+/).filter((w) => w && w !== "[unk]");
    const out: string[] = [];
    for (let i = this.count; i < words.length; i++) {
      const last = i === words.length - 1;
      if (!final && last) { const m = matchCommand(words[i]); if (!m || m.conf < 0.85 || this.prev !== text) break; }
      out.push(words[i]); this.count = i + 1;
    }
    this.prev = text;
    if (final) { this.count = 0; this.prev = ""; }
    return out;
  }
}

/**
 * Passes on only the sound around speech (100 ms blocks, 300 ms of lead-in), measured against the
 * room's own noise level. Short words are recognised more surely than after minutes of background
 * noise, the answer comes sooner, and the recogniser rests while nobody speaks.
 */
export class SpeechGate {
  open = false;
  private floor = 0.003; private quiet = 0; private lead: Float32Array[] = [];
  constructor(private endBlocks = 7, private leadBlocks = 3) {}
  /** Blocks to recognise now, and whether the phrase just ended. */
  push(block: Float32Array): { blocks: Float32Array[]; ended: boolean } {
    let sum = 0; for (const v of block) sum += v * v;
    const rms = Math.sqrt(sum / block.length);
    const loud = rms > Math.max(0.004, this.floor * (this.open ? 1.8 : 2.5));
    // The floor falls quickly and rises slowly, so a fan is learned but a long phrase is not.
    this.floor += (rms - this.floor) * (rms < this.floor ? 0.3 : this.open ? 0.005 : 0.02);
    if (!this.open) {
      if (!loud) { this.lead.push(block); if (this.lead.length > this.leadBlocks) this.lead.shift(); return { blocks: [], ended: false }; }
      this.open = true; this.quiet = 0;
      return { blocks: [...this.lead.splice(0), block], ended: false };
    }
    this.quiet = loud ? 0 : this.quiet + 1;
    if (this.quiet < this.endBlocks) return { blocks: [block], ended: false };
    this.open = false;
    return { blocks: [block], ended: true };
  }
}

interface Recogniser { start(): Promise<void>; stop(): void; setGrammar?(g: string[]): void; setOpen?(on: boolean): void; /** The game is speaking: hear nothing. */ setMuted?(on: boolean): void; }
interface Sink { word(w: string): void; final(text: string, conf: number): void; failed(why: string): void; }

/** Browser speech recognition. */
class WebRecogniser implements Recogniser {
  private rec: any; private on = false; private muted = false;
  constructor(private sink: Sink, private lang: string) {}
  static supported() { return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) && !/Electron/i.test(navigator.userAgent); }
  async start() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const rec = (this.rec = new SR());
    rec.continuous = true; rec.interimResults = true; rec.lang = this.lang;
    const trackers = new Map<number, WordTracker>();
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i], text = String(r[0].transcript).trim();
        const t = trackers.get(i) ?? new WordTracker(); trackers.set(i, t);
        t.feed(text.toLowerCase(), r.isFinal).forEach((w) => this.sink.word(w));
        if (r.isFinal) { trackers.delete(i); if (text) this.sink.final(text, r[0].confidence || 1); }
      }
    };
    rec.onend = () => { trackers.clear(); if (this.on && !this.muted) setTimeout(() => { if (this.on && !this.muted) try { rec.start(); } catch { /* running */ } }, 250); };
    rec.onerror = (ev: any) => { if (["not-allowed", "service-not-allowed", "audio-capture"].includes(ev?.error)) { this.on = false; this.sink.failed("microphone not allowed"); } };
    this.on = true;
    rec.start();
  }
  setMuted(on: boolean) { if (on === this.muted) return; this.muted = on; try { if (on) this.rec?.abort(); else if (this.on) this.rec?.start(); } catch { /* already in that state */ } }
  stop() { this.on = false; try { this.rec?.stop(); } catch { /* */ } }
}

const WORKLET = `registerProcessor("pankh-mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1600); this.n = 0; }
  process(inputs) { const x = inputs[0][0]; if (x) for (const v of x) { this.b[this.n++] = v; if (this.n === 1600) { this.port.postMessage(this.b); this.b = new Float32Array(1600); this.n = 0; } } return true; }
});`;
const RATE = 16000;
let voskModel: Promise<any> | null = null;

/** Vosk in WebAssembly, limited to the words that make sense on the current screen. */
class VoskRecogniser implements Recogniser {
  private ctx?: AudioContext; private stream?: MediaStream; private rec: any; private model: any;
  private gate = new SpeechGate(); private tracker = new WordTracker(); private grammar: string[] = []; private open = true; private dead = false; private muted = false;
  constructor(private sink: Sink) {}
  async start() {
    voskModel ??= (async () => {
      const url = new URL(`${import.meta.env.BASE_URL}models/vosk-en-in.tar.gz`, location.href).href;
      const head = await fetch(url, { method: "HEAD" });
      if (!head.ok || /html/.test(head.headers.get("content-type") ?? "")) throw new Error("offline voice model is not in this build");
      const { createModel } = await import("vosk-browser");
      return Promise.race([createModel(url, -1), new Promise((_, no) => setTimeout(() => no(new Error("offline voice model did not load")), 60000))]);
    })();
    voskModel.catch(() => { voskModel = null; });
    const [model, stream] = await Promise.all([voskModel, navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })]);
    this.model = model; this.stream = stream;
    if (this.dead) { this.stop(); return; }
    this.ctx = new AudioContext({ sampleRate: RATE });
    const blob = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await this.ctx.audioWorklet.addModule(blob); URL.revokeObjectURL(blob);
    if (this.dead) { this.stop(); return; }
    const node = new AudioWorkletNode(this.ctx, "pankh-mic", { numberOfOutputs: 0 });
    node.port.onmessage = (e) => {
      if (!this.open || this.muted) return;
      const { blocks, ended } = this.gate.push(e.data);
      blocks.forEach((b) => this.rec?.acceptWaveformFloat(b, RATE));
      if (ended) this.rec?.retrieveFinalResult();
    };
    this.ctx.createMediaStreamSource(stream).connect(node);
    this.create();
  }
  private create() {
    if (!this.model) return;
    this.rec?.remove();
    this.tracker = new WordTracker();
    const rec = (this.rec = new this.model.KaldiRecognizer(RATE, this.grammar.length ? JSON.stringify(this.grammar) : undefined));
    rec.setWords(true);
    let spoke = false;
    rec.on("partialresult", (m: any) => { if (rec !== this.rec || !m.result.partial) return; spoke = true; this.tracker.feed(m.result.partial, false).forEach((w) => this.sink.word(w)); });
    rec.on("result", (m: any) => {
      if (rec !== this.rec) return;
      const all = String(m.result.text ?? "").split(/\s+/).filter(Boolean), ws = (m.result.result ?? []).filter((w: any) => w.word !== "[unk]");
      const text = all.filter((w) => w !== "[unk]").join(" ");
      this.tracker.feed(text, true).forEach((w) => this.sink.word(w));
      // Words mixed with unknown speech are less sure; speech that led nowhere still gets an answer.
      if (text) this.sink.final(text, (ws.reduce((a: number, w: any) => a + w.conf, 0) / Math.max(1, ws.length)) * (ws.length / all.length));
      else if (all.length || spoke) this.sink.final("", 0);
      spoke = false;
    });
  }
  setGrammar(g: string[]) { if (g.join("|") === this.grammar.join("|")) return; this.grammar = g; this.create(); }
  /** Push to talk: closing the gate finishes the phrase at once. */
  setOpen(on: boolean) { if (this.open && !on) this.rec?.retrieveFinalResult(); this.open = on; }
  /** Muting drops what was heard so far: it may already hold the first words of the narrator. */
  setMuted(on: boolean) { if (on === this.muted) return; this.muted = on; this.gate = new SpeechGate(); this.create(); }
  stop() { this.dead = true; this.rec?.remove(); this.rec = undefined; this.stream?.getTracks().forEach((t) => t.stop()); this.ctx?.close().catch(() => {}); this.ctx = undefined; }
}

export type VoiceState = "off" | "starting" | "listening" | "failed";

export class SpeechListener {
  state: VoiceState = "off";
  engine: VoiceEngine | null = null;
  error = "";
  onWord: (word: string) => void = () => {};
  onFinal: (text: string, conf: number) => void = () => {};
  onState: () => void = () => {};
  private rec?: Recogniser; private grammar: string[] = []; private run = 0; private openUntil = Infinity; private open = true;
  private muted = false;
  /** Set by the app: the Edge Engine has its own microphone. */
  onMute: (on: boolean) => void = () => {};
  get active() { return this.state === "listening" || this.state === "starting"; }

  static webSupported() { return WebRecogniser.supported(); }

  async start(opts: { edge: boolean; lang?: string }): Promise<boolean> {
    if (this.active) return true;
    const run = ++this.run;
    this.state = "starting"; this.error = ""; this.onState();
    const live = () => run === this.run;
    const ok = () => !this.muted && (this.open || performance.now() < this.openUntil);
    const sink: Sink = {
      word: (w) => { if (live() && ok()) this.onWord(w); },
      final: (t, c) => { if (live() && ok()) this.onFinal(t, c); },
      failed: (why) => { if (live()) { this.state = "failed"; this.error = why; this.onState(); } },
    };
    const tries: [VoiceEngine, () => Recogniser][] = [];
    if (opts.edge) tries.push(["edge", () => ({ start: async () => {}, stop: () => {} })]);
    tries.push(["vosk", () => new VoskRecogniser(sink)]);
    if (WebRecogniser.supported()) tries.push(["web", () => new WebRecogniser(sink, opts.lang ?? "en-IN")]);
    for (const [name, make] of tries) {
      const rec = make();
      try {
        this.rec = rec; rec.setGrammar?.(this.grammar);
        await rec.start();
        if (!live()) { rec.stop(); return false; }
        rec.setGrammar?.(this.grammar); rec.setOpen?.(this.open); rec.setMuted?.(this.muted);
        this.engine = name; this.state = "listening"; this.onState();
        return true;
      } catch (e) {
        rec.stop();
        if (!live()) return false;
        this.error = (e as Error)?.name === "NotAllowedError" ? "the microphone is not allowed" : (e as Error)?.message || "speech recognition failed";
        console.warn(`[voice] ${name}:`, this.error);
        if ((e as Error)?.name === "NotAllowedError") break;
      }
    }
    this.state = "failed"; this.engine = null; this.onState();
    return false;
  }

  /** Phrases from the Edge Engine arrive over its socket. */
  fromEdge(text: string, conf: number) {
    if (this.engine !== "edge" || this.muted || !(this.open || performance.now() < this.openUntil)) return;
    text.split(/\s+/).filter(Boolean).forEach((w) => this.onWord(w));
    this.onFinal(text, conf);
  }
  setGrammar(g: string[]) { this.grammar = g; this.rec?.setGrammar?.(g); }
  /** Push to talk. The result may arrive a moment after the key is released. */
  setOpen(on: boolean) { if (this.open && !on) this.openUntil = performance.now() + 2500; this.open = on; this.rec?.setOpen?.(on); this.onState(); }
  get isOpen() { return this.open; }
  get isMuted() { return this.muted; }
  /** Stop hearing while the game speaks (and for a moment after). */
  setMuted(on: boolean) { if (on === this.muted) return; this.muted = on; this.rec?.setMuted?.(on); this.onMute(on); this.onState(); }
  stop() { this.run++; this.rec?.stop(); this.rec = undefined; this.state = "off"; this.engine = null; this.onState(); }
}
