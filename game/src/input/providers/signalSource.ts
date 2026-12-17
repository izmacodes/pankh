import type { SignalFrame } from "../../adapt/signals";

/** A perception backend (browser MediaPipe or OpenVINO Edge Engine) producing face signals. */
export interface SourceFrame {
  t: number;
  signals: SignalFrame;
  face: boolean;
  landmarks?: ArrayLike<number>;   // flat [x0,y0,x1,y1,…] normalised 0..1 (subset for preview)
  latMs: number;
}

export interface EngineStats {
  source: "browser" | "edge";
  label: string;
  device: string;
  latP50: number;
  latP95: number;
  e2eP95?: number;
  rateHz: number;
  perMin: number;
  fps: number;
  cpu?: number;
  adaptive: boolean;
  precision?: string;
  devices?: string[];
}

export interface SignalSource {
  name: string;
  start(): Promise<void>;
  stop(): void;
  onFrame(cb: (f: SourceFrame) => void): void;
  stats(): EngineStats;
  setAdaptive(on: boolean): void;
  /** Slowest allowed inference rate (higher while the player is steering). */
  setMinHz?(hz: number): void;
  video?: HTMLVideoElement;
}
