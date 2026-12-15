/**
 * Privacy preview: only glowing face dots on a dark background — the real camera image is
 * never drawn. Landmarks are normalised 0..1 (mirrored so it moves like a mirror).
 */
export function drawFaceDots(c: HTMLCanvasElement, landmarks: ArrayLike<number> | undefined, face: boolean) {
  const ctx = c.getContext("2d")!;
  const w = c.width, h = c.height;
  const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
  g.addColorStop(0, "#1b1760"); g.addColorStop(1, "#07061f");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (!face || !landmarks || landmarks.length < 4) {
    ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.font = `${Math.round(w / 20)}px system-ui`; ctx.textAlign = "center";
    ctx.fillText("Looking for your face…", w / 2, h / 2);
    return;
  }
  const r = Math.max(1.6, w / 170);
  ctx.shadowColor = "#5ce1e6"; ctx.shadowBlur = r * 3;
  for (let i = 0; i < landmarks.length; i += 2) {
    const x = (1 - landmarks[i]) * w, y = landmarks[i + 1] * h;       // mirrored
    ctx.fillStyle = i >= 2 * 88 && i < 2 * 90 ? "#ffd166" : "#5ce1e6"; // irises (points 88–89) in gold
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
}
