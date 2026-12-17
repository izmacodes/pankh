/** Meshes for the paper-kite bird, its freed flock, every entity type, particles and lane markers. */
import * as THREE from "three";
import type { Entity } from "./levels";
import { LANES, CORRIDOR } from "./levels";
import { ghostAt, type Ghost } from "./ghost";

const paper = (color: number, emissive = 0x000000, ei = 0) =>
  new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, flatShading: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });

export function makeBirdMesh(scale = 1, palette = [0xe08a1e, 0xd6336c, 0x232069]) {
  const g = new THREE.Group();
  const [cBody, cWing, cAccent] = palette;
  // Body: a faceted paper-craft teardrop.
  const bodyGeo = new THREE.SphereGeometry(0.42, 8, 6);
  bodyGeo.scale(0.8, 0.7, 1.6);
  const body = new THREE.Mesh(bodyGeo, paper(cBody, cBody, 0.18));
  g.add(body);
  // Head, beak and eyes.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6), paper(cBody, cBody, 0.18));
  head.position.set(0, 0.12, -0.62);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), paper(0xffc93c, 0xffa000, 0.3));
  beak.rotation.x = -Math.PI / 2; beak.position.set(0, 0.08, -0.9);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x111122 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), eyeM); eyeL.position.set(0.15, 0.2, -0.75);
  const eyeR = eyeL.clone(); eyeR.position.x = -0.15;
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 4), paper(cAccent));
  crest.position.set(0, 0.42, -0.58); crest.rotation.x = -0.5;
  g.add(head, beak, eyeL, eyeR, crest);
  // Two-jointed wings: inner panel + outer tip, so the flap bends like a real wing.
  const shape = (pts: [number, number][]) => { const sh = new THREE.Shape(); sh.moveTo(...pts[0]); pts.slice(1).forEach((p) => sh.lineTo(...p)); const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2); return geo; };
  const innerGeo = shape([[0, 0.25], [0.95, 0.3], [0.95, -0.25], [0, -0.35]]);
  const outerGeo = shape([[0, 0.3], [1.05, 0.05], [0.55, -0.22], [0, -0.25]]);
  const wing = (side: 1 | -1) => {
    const root = new THREE.Group(), tip = new THREE.Group();
    const inner = new THREE.Mesh(innerGeo, paper(cWing, cWing, 0.15));
    const outer = new THREE.Mesh(outerGeo, paper(cAccent, cWing, 0.1));
    tip.position.x = 0.95; tip.add(outer);
    root.add(inner, tip);
    root.scale.x = side;
    root.position.set(0.12 * side, 0.08, -0.05);
    return { root, tip };
  };
  const L = wing(1), R = wing(-1);
  g.add(L.root, R.root);
  // Tail fan.
  const tail = new THREE.Group();
  for (let i = -1; i <= 1; i++) {
    const f = new THREE.Mesh(shape([[0, 0], [0.12, 0.7], [-0.12, 0.7]]), paper(i === 0 ? cAccent : cWing));
    f.rotation.y = i * 0.35;
    tail.add(f);
  }
  tail.position.set(0, 0.05, 0.6);
  g.add(tail);
  g.scale.setScalar(scale);
  g.userData = { wl: L.root, wr: R.root, tl: L.tip, tr: R.tip, tail };
  return g;
}

/** Soft round shadow under the bird on the ground (cheap depth cue). */
export function makeBlobShadow() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** The lantern gate at the end of every sky: two pillars, an arch of glowing lanterns and a portal. */
export function makeGate(z: number) {
  const g = new THREE.Group();
  const stone = paper(0xc75d12, 0x7a2e00, 0.15);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 14, 0.9), stone);
    p.position.set(side * 7.4, -2, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 4), paper(0xffd166, 0xe08a1e, 0.4));
    cap.position.set(side * 7.4, 5.7, 0); cap.rotation.y = Math.PI / 4;
    g.add(p, cap);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(7.4, 0.35, 8, 40, Math.PI), stone);
  arch.position.y = 5;
  g.add(arch);
  const lampM = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.6, 6), lampM);
    l.position.set(Math.cos(a) * 7.4, 5 + Math.sin(a) * 7.4 - 0.7, 0);
    g.add(l);
  }
  const portal = new THREE.Mesh(new THREE.CircleGeometry(6.6, 40), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  portal.position.y = 1.2;
  g.add(portal);
  g.userData.portal = portal;
  g.position.set(0, 0, z);
  return g;
}

export class BirdView {
  mesh = makeBirdMesh(1);
  /** In the menus the bird soars level with its nose up, so both wings are seen whole from behind. */
  soaring = false;
  /** Recolour the player's bird (customisation). */
  setPalette(scene: THREE.Scene, colors: number[]) {
    const old = this.mesh;
    this.mesh = makeBirdMesh(1, colors);
    this.mesh.position.copy(old.position);
    scene.remove(old); scene.add(this.mesh);
  }
  /** Ribbon colour: co-op shows Player 1's steering as a saffron trail. */
  setTrail(hex?: number) {
    const c = new THREE.Color(hex ?? 0xfa7399), a = this.trail.geometry.attributes.color as THREE.BufferAttribute, N = a.count / 2;
    for (let i = 0; i < a.count; i++) { const f = 1 - Math.floor(i / 2) / N; a.setXYZ(i, c.r * f + 0.08, c.g * f + 0.08, c.b * f + 0.12); }
    a.needsUpdate = true;
  }
  private trail: THREE.Mesh;
  private trailPts: THREE.Vector3[] = [];
  private t = 0;
  constructor(scene: THREE.Scene) {
    scene.add(this.mesh);
    const N = 24;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const colors = new Float32Array(N * 2 * 3);
    for (let i = 0; i < N * 2; i++) { const f = 1 - Math.floor(i / 2) / N; colors.set([0.88 * f + 0.1, 0.35 * f + 0.1, 0.55 * f + 0.2], i * 3); }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.trail = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    this.trail.frustumCulled = false;
    scene.add(this.trail);
    for (let i = 0; i < N; i++) this.trailPts.push(new THREE.Vector3());
  }
  update(dt: number, x: number, y: number, z: number, roll: number, pitch: number, boosting: boolean, invuln: boolean) {
    this.t += dt * (boosting ? 22 : 11);
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.set(this.soaring ? 0.6 + pitch * 0.4 : pitch, 0, this.soaring ? roll * 0.25 : roll);
    const flap = Math.sin(this.t) * (boosting ? 0.9 : 0.55);
    const ud = this.mesh.userData;
    ud.wl.rotation.z = flap; ud.wr.rotation.z = -flap;
    const bend = Math.sin(this.t - 0.6) * 0.45;            // wing tips lag behind → a natural wave
    ud.tl.rotation.z = bend; ud.tr.rotation.z = bend;
    ud.tail.rotation.x = Math.sin(this.t * 0.5) * 0.1 - pitch * 0.5;
    this.trail.visible = true;
    this.mesh.visible = !invuln || Math.floor(this.t * 0.8) % 2 === 0;
    // Ribbon tail: a short rope that trails behind the bird (each segment follows the previous one).
    const anchor = new THREE.Vector3(0, 0, 1.25).applyEuler(this.mesh.rotation).add(this.mesh.position);
    const SEG = 0.11;
    this.trailPts[0].copy(anchor);
    for (let i = 1; i < this.trailPts.length; i++) {
      const p = this.trailPts[i], q = this.trailPts[i - 1];
      if (p.lengthSq() === 0 || p.distanceTo(q) > 5) p.copy(q).add(new THREE.Vector3(0, 0, SEG));
      p.y -= dt * 0.25;                                          // a little droop
      p.x += Math.sin(this.t * 0.5 + i * 0.6) * 0.004 * i;       // flutter
      const d = p.clone().sub(q);
      if (d.length() > SEG) p.copy(q).add(d.setLength(SEG));
    }
    const pos = this.trail.geometry.attributes.position as THREE.BufferAttribute;
    this.trailPts.forEach((p, i) => {
      const w = 0.13 * (1 - i / this.trailPts.length) + 0.02;
      pos.setXYZ(i * 2, p.x - w, p.y, p.z);
      pos.setXYZ(i * 2 + 1, p.x + w, p.y, p.z);
    });
    pos.needsUpdate = true;
  }
  hide() { this.mesh.visible = false; this.trail.visible = false; }
  reset(scene: THREE.Scene) { scene.add(this.mesh, this.trail); }
}

/** Freed birds follow in a V formation. */
export class FlockView {
  birds: THREE.Group[] = [];
  private t = 0;
  constructor(private scene: THREE.Scene) {}
  add(from: THREE.Vector3) {
    const pal = [[0x5ce1e6, 0xffd166, 0x232069], [0xffd166, 0x1e9e9a, 0x232069], [0xff8fab, 0xe08a1e, 0x232069]][this.birds.length % 3];
    const b = makeBirdMesh(0.5, pal);
    b.position.copy(from);
    this.scene.add(b);
    this.birds.push(b);
  }
  update(dt: number, x: number, y: number, z: number) {
    this.t += dt * 12;
    this.birds.forEach((b, i) => {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) + 1;
      const tgt = new THREE.Vector3(x + side * row * 0.9, y + 0.2 + Math.sin(this.t * 0.2 + i) * 0.15, z + row * 1.1);
      b.position.lerp(tgt, Math.min(1, dt * 4));
      const f = Math.sin(this.t + i) * 0.6;
      b.userData.wl.rotation.z = f; b.userData.wr.rotation.z = -f;
    });
  }
  clear() { this.birds.forEach((b) => this.scene.remove(b)); this.birds = []; }
}

/** Soft round sprite (canvas-generated, no asset files). */
function dotTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.8)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Burst particles (diya sparks, feathers, rain splashes). */
export class Particles {
  private pts: THREE.Points;
  private vel: Float32Array;
  private life: Float32Array;
  private n = 600;
  private i = 0;
  constructor(scene: THREE.Scene, size = 0.28, private lasts = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.n * 3).fill(9999), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }
  burst(p: THREE.Vector3, color: number, count = 30, speed = 4) {
    const c = new THREE.Color(color);
    const pos = this.pts.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.pts.geometry.attributes.color as THREE.BufferAttribute;
    for (let k = 0; k < count; k++) {
      const i = this.i = (this.i + 1) % this.n;
      pos.setXYZ(i, p.x, p.y, p.z);
      col.setXYZ(i, c.r, c.g, c.b);
      const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.vel.set([Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s + 1, Math.sin(ph) * Math.sin(th) * s], i * 3);
      this.life[i] = (0.6 + Math.random() * 0.5) * this.lasts;
    }
  }
  update(dt: number) {
    const pos = this.pts.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.pts.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { pos.setXYZ(i, 9999, 9999, 9999); continue; }
      this.vel[i * 3 + 1] -= 4 * dt;
      pos.setXYZ(i, pos.getX(i) + this.vel[i * 3] * dt, pos.getY(i) + this.vel[i * 3 + 1] * dt, pos.getZ(i) + this.vel[i * 3 + 2] * dt);
      col.setXYZ(i, col.getX(i) * (1 - dt * 1.2), col.getY(i) * (1 - dt * 1.2), col.getZ(i) * (1 - dt * 1.2));
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
}

// ---------- entity meshes (shared geometry/materials) ----------
const G = {
  clay: new THREE.LatheGeometry([[0, -0.3], [0.2, -0.28], [0.36, -0.14], [0.46, 0.04], [0.38, 0.02], [0, -0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 12),   // a shallow bowl
  flame: new THREE.ConeGeometry(0.16, 0.5, 8),
  glow: new THREE.SphereGeometry(0.5, 10, 8),
  ring: new THREE.TorusGeometry(1.35, 0.1, 8, 36),
  cage: new THREE.CylinderGeometry(0.75, 0.75, 1.5, 10, 3, true),
  cageTop: new THREE.ConeGeometry(0.85, 0.5, 10),
  puff: new THREE.IcosahedronGeometry(1, 0),
  pole: new THREE.CylinderGeometry(0.03, 0.03, 1, 4),
  kite: new THREE.OctahedronGeometry(0.4, 0),
  streak: new THREE.PlaneGeometry(0.06, 3),
  bolt: new THREE.CylinderGeometry(0.9, 0.9, 6.5, 12, 1, true),
  boltRing: new THREE.TorusGeometry(1.15, 0.08, 6, 28),
};
const M = {
  clay: paper(0xa5532a),
  flame: new THREE.MeshBasicMaterial({ color: 0xffd166 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffa630, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }),
  ring: new THREE.MeshStandardMaterial({ color: 0x5ce1e6, emissive: 0x1e9e9a, emissiveIntensity: 1.4 }),
  cage: new THREE.MeshBasicMaterial({ color: 0xe8b44a, wireframe: true }),
  cageTop: paper(0xc9902a),
  cloud: new THREE.MeshLambertMaterial({ color: 0x4a4f63, flatShading: true }),
  cloudStorm: new THREE.MeshLambertMaterial({ color: 0x2e3442, flatShading: true, emissive: 0x6a5acd, emissiveIntensity: 0 }),
  string: new THREE.MeshBasicMaterial({ color: 0xf5f0e6 }),
  kite: [paper(0xff5f8a), paper(0xffd166), paper(0x5ce1e6)],
  bolt: new THREE.MeshBasicMaterial({ color: 0xb9a8ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  boltContrast: new THREE.MeshBasicMaterial({ color: 0xff3b3b }),
  streak: new THREE.MeshBasicMaterial({ color: 0xcfe7ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
};

export interface HighContrast { on: boolean }

export function makeEntityMesh(e: Entity, storm: boolean, contrast: boolean): THREE.Object3D {
  const g = new THREE.Group();
  switch (e.kind) {
    case "diya": {
      const clay = new THREE.Mesh(G.clay, M.clay);
      const flame = new THREE.Mesh(G.flame, M.flame); flame.position.y = 0.3;
      const glow = new THREE.Mesh(G.glow, M.glow); glow.position.y = 0.25;
      g.add(clay, flame, glow); g.userData.flame = flame; g.userData.glow = glow;
      if (contrast) glow.scale.setScalar(1.8);
      break;
    }
    case "ring": { const r = new THREE.Mesh(G.ring, M.ring); g.add(r); break; }
    case "cage": {
      const c = new THREE.Mesh(G.cage, M.cage);
      const top = new THREE.Mesh(G.cageTop, M.cageTop); top.position.y = 1;
      const bird = makeBirdMesh(0.45, [0x5ce1e6, 0xffd166, 0x232069]);
      g.add(c, top, bird); g.userData.bird = bird;
      break;
    }
    case "power": {
      // Three shapes as well as three colours, so they can be told apart without colour.
      const col = e.power === "shield" ? 0x5ce1e6 : e.power === "magnet" ? 0xff5f8a : 0xffd166;
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, flatShading: true });
      const core = new THREE.Mesh(e.power === "shield" ? new THREE.IcosahedronGeometry(0.5, 0) : e.power === "magnet" ? new THREE.TorusGeometry(0.42, 0.16, 6, 14, Math.PI * 1.25) : new THREE.OctahedronGeometry(0.55, 0), mat);
      const halo = new THREE.Mesh(G.glow, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(2);
      g.add(core, halo); g.userData.core = core;
      break;
    }
    case "cloud": {
      const mat = storm ? M.cloudStorm : M.cloud;
      for (let i = 0; i < 5; i++) {
        const p = new THREE.Mesh(G.puff, mat);
        p.position.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.8);
        p.scale.setScalar(0.55 + Math.random() * 0.5);
        g.add(p);
      }
      if (contrast) g.add(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 4, 24), new THREE.MeshBasicMaterial({ color: 0xff3b3b })));
      break;
    }
    case "string": {
      const len = Math.abs((e.x2 ?? e.x) - e.x);
      const line = new THREE.Mesh(G.pole, contrast ? new THREE.MeshBasicMaterial({ color: 0xff3b3b }) : M.string);
      line.scale.set(contrast ? 3 : 1.4, len, contrast ? 3 : 1.4); line.rotation.z = Math.PI / 2;
      line.position.x = len / 2 * Math.sign((e.x2 ?? e.x) - e.x);
      g.add(line);
      const kite = new THREE.Mesh(G.kite, M.kite[e.id % 3]); kite.scale.set(1, 1.3, 0.2);
      kite.position.set(((e.x2 ?? e.x) - e.x), 0.4, 0);
      g.add(kite);
      break;
    }
    case "bolt": {
      // A steady glowing column (never a flash): this lane is about to be struck.
      const col = new THREE.Mesh(G.bolt, contrast ? M.boltContrast : M.bolt); col.position.y = 0.5;
      const ring = new THREE.Mesh(G.boltRing, contrast ? M.boltContrast : M.bolt); ring.rotation.x = Math.PI / 2; ring.position.y = -2.4;
      g.add(col, ring); g.userData.col = col;
      break;
    }
    case "gust": {
      for (let i = 0; i < 14; i++) {
        const s = new THREE.Mesh(G.streak, M.streak);
        s.rotation.z = Math.PI / 2; s.rotation.y = Math.PI / 2;
        s.position.set((Math.random() - 0.5) * 12, (Math.random() - 0.2) * 5, -Math.random() * (e.len ?? 18));
        g.add(s);
      }
      break;
    }
  }
  g.position.set(e.x, e.y, e.z);
  return g;
}

export function animateEntity(obj: THREE.Object3D, e: Entity, t: number) {
  const u = obj.userData;
  obj.position.set(e.x, e.y, e.z);
  if (e.kind === "diya") { u.flame.scale.set(1, 0.85 + Math.sin(t * 17 + e.id) * 0.15, 1); u.glow.scale.setScalar(0.9 + Math.sin(t * 7 + e.id) * 0.1); obj.rotation.y = t; }
  else if (e.kind === "power") { u.core.rotation.y = t * 1.6; obj.position.y += Math.sin(t * 2 + e.id) * 0.12; }
  else if (e.kind === "ring") obj.rotation.z = t * 0.6 + e.id;
  else if (e.kind === "cage") { obj.rotation.y = t * 0.5; u.bird.userData.wl.rotation.z = Math.sin(t * 10) * 0.4; u.bird.userData.wr.rotation.z = -Math.sin(t * 10) * 0.4; }
  else if (e.kind === "cloud") obj.rotation.y = Math.sin(t * 0.3 + e.id) * 0.3;
  else if (e.kind === "bolt") u.col.scale.set(1 + Math.sin(t * 2 + e.id) * 0.12, 1, 1 + Math.sin(t * 2 + e.id) * 0.12);
  else if (e.kind === "gust") obj.children.forEach((c, i) => { c.position.x += (e.force ?? 1) * 0.08; if (Math.abs(c.position.x) > 7) c.position.x = -Math.sign(e.force ?? 1) * 7 + (i % 3); });
}

/** Lane markers used by 2D-lanes and scanning modes (the highlighted lane pulses). */
export class LaneMarkers {
  group = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  constructor(scene: THREE.Scene) {
    LANES.forEach(() => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.06, 6, 30), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 }));
      this.rings.push(m); this.group.add(m);
    });
    scene.add(this.group);
    this.group.visible = false;
  }
  update(z: number, highlight: number, selected: number, progress: number, t: number) {
    this.rings.forEach((r, i) => {
      r.position.set(LANES[i], CORRIDOR.yMid, z - 6);
      const mat = r.material as THREE.MeshBasicMaterial;
      if (i === highlight) { mat.color.setHex(0xffd166); mat.opacity = 0.9; r.scale.setScalar(1 + 0.25 * Math.sin(t * 8) + 0.2 * progress); }
      else if (i === selected) { mat.color.setHex(0x5ce1e6); mat.opacity = 0.5; r.scale.setScalar(1); }
      else { mat.color.setHex(0xffffff); mat.opacity = 0.18; r.scale.setScalar(1); }
    });
  }
}

/** Kite & Charkhi co-op: the kite string from the bird down to the charkhi holder. */
export class CharkhiString {
  line: THREE.Line;
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(20 * 3), 3));
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.7 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.line);
  }
  private tension = 0.5;
  /** pull −1…1 is Player 2's height control: up draws the string tight, down lets it sag. */
  update(bird: THREE.Vector3, cam: THREE.Camera, t: number, pull = 0, dt = 0.016) {
    this.tension += (0.5 + pull * 0.5 - this.tension) * Math.min(1, dt * 5);
    const sag = 1.7 * (1 - this.tension) + 0.05;
    (this.line.material as THREE.LineBasicMaterial).color.setRGB(0.36 + 0.64 * this.tension, 0.88, 0.9 - 0.3 * this.tension);
    const anchor = new THREE.Vector3(0, -0.9, -2).applyMatrix4(cam.matrixWorld);
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 20; i++) {
      const f = i / 19;
      const p = new THREE.Vector3().lerpVectors(anchor, bird, f);
      p.y -= Math.sin(f * Math.PI) * (sag + Math.sin(t * 2) * 0.1 * (1 - this.tension));
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
  }
}

/** Sankranti's signature moment: two friendly kites fly beside the bird and show the way. */
export class EscortKites {
  group = new THREE.Group();
  private k = 0;
  constructor(scene: THREE.Scene) {
    [0xff5f8a, 0xffd166, 0x5ce1e6, 0x8c5cf6].forEach((c) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
      body.scale.set(0.9, 1.2, 0.08);
      g.add(body);
      for (let i = 1; i < 5; i++) { const t = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: c })); t.position.set(Math.sin(i) * 0.15, -1.1 - i * 0.35, 0.1 * i); g.add(t); }
      this.group.add(g);
    });
    this.group.visible = false;
    scene.add(this.group);
  }
  update(on: boolean, dt: number, x: number, y: number, z: number, t: number, still: boolean) {
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 1.6);
    this.group.visible = this.k > 0.02;
    if (!this.group.visible) return;
    this.group.children.forEach((g, i) => {
      const side = i % 2 ? 1 : -1, far = 1 + Math.floor(i / 2);
      g.position.set(x * 0.6 + side * (2.6 + far * 1.5 + (1 - this.k) * 14), y * 0.6 + 1.4 + far * 0.7 + (still ? 0 : Math.sin(t * 1.3 + i) * 0.5), z - 5 - far * 3);
      g.rotation.z = still ? 0 : Math.sin(t * 1.1 + i) * 0.25;
    });
  }
}

/** See-through birds with a name above them: earlier real flights that fly along. */
export class GhostView {
  private birds: { g: Ghost; mesh: THREE.Group; tag: THREE.Sprite; mats: THREE.Material[] }[] = [];
  private t = 0;
  constructor(private scene: THREE.Scene) {}
  set(ghosts: Ghost[]) {
    this.birds.forEach((b) => { this.scene.remove(b.mesh, b.tag); b.mats.forEach((m) => m.dispose()); b.tag.material.map?.dispose(); b.tag.material.dispose(); });
    this.birds = ghosts.map((g) => {
      const mesh = makeBirdMesh(0.8, [g.color, g.color, g.color]), mats: THREE.Material[] = [];
      mesh.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.transparent = true; m.depthWrite = false; mats.push(m); } });
      const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d")!;
      x.font = "800 34px 'Nunito Variable', sans-serif"; const w = Math.min(250, x.measureText(g.name).width + 28);
      x.fillStyle = "rgba(10,8,40,.8)"; x.beginPath(); x.roundRect((256 - w) / 2, 8, w, 48, 24); x.fill();
      x.fillStyle = "#" + g.color.toString(16).padStart(6, "0"); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(g.name, 128, 33, 230);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false })); tag.scale.set(2.8, 0.7, 1);
      this.scene.add(mesh, tag);
      return { g, mesh, tag, mats };
    });
  }
  update(dt: number, tMs: number, bird: { x: number; y: number; z: number }, still: boolean) {
    this.t += dt * 11;
    for (const b of this.birds) {
      const p = ghostAt(b.g, tMs), ahead = bird.z - p.z, show = !p.over && ahead > -6 && ahead < 90;
      b.mesh.visible = b.tag.visible = show; if (!show) continue;
      b.mesh.position.set(p.x, p.y, p.z); b.tag.position.set(p.x, p.y + 1.3, p.z);
      // Right next to the player's own bird it almost disappears, so it never hides the way.
      const near = Math.hypot(p.x - bird.x, p.y - bird.y, p.z - bird.z), o = near < 2.5 ? 0.14 : 0.45;
      b.mats.forEach((m) => { m.opacity = o; }); b.tag.material.opacity = near < 2.5 ? 0.25 : 0.9;
      const f = still ? 0.1 : Math.sin(this.t) * 0.55; b.mesh.userData.wl.rotation.z = f; b.mesh.userData.wr.rotation.z = -f;
    }
  }
}

/** Company for the menu's bird: two small birds in formation and kites drifting in the sky behind. */
export class MenuFriends {
  group = new THREE.Group();
  private birds = [makeBirdMesh(0.42, [0x5ce1e6, 0xffd166, 0x232069]), makeBirdMesh(0.42, [0xffd166, 0x1e9e9a, 0x232069])];
  private kites: THREE.Group[] = [];
  constructor(scene: THREE.Scene) {
    this.birds.forEach((b) => this.group.add(b));
    [0xff5f8a, 0x5ce1e6, 0xffd166, 0x8c5cf6, 0xff8a3d].forEach((c, i) => {
      const k = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, flatShading: true });
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat); body.scale.set(0.95, 1.25, 0.08); k.add(body);
      for (let j = 1; j < 6; j++) { const t = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), mat); t.position.y = -1.2 - j * 0.38; k.add(t); }
      k.scale.setScalar(0.8 + (i % 3) * 0.2); this.kites.push(k); this.group.add(k);
    });
    this.group.visible = false; scene.add(this.group);
  }
  update(dt: number, t: number, b: { x: number; y: number; z: number }, calm: boolean, kites: boolean) {
    this.group.visible = true;
    this.birds.forEach((m, i) => {
      const side = i ? 1 : -1, bob = calm ? 0 : Math.sin(t * 1.7 + i * 2.2);
      const to = new THREE.Vector3(b.x * 0.8 + side * (2.9 + bob * 0.25), b.y - 0.35 + bob * 0.22, b.z + 0.9);
      if (Math.abs(m.position.z - b.z) > 12 || calm) m.position.copy(to); else { m.position.z = to.z; m.position.x += (to.x - m.position.x) * Math.min(1, dt * 3); m.position.y += (to.y - m.position.y) * Math.min(1, dt * 3); }
      m.rotation.set(0.6, 0, 0);
      const f = calm ? 0.1 : Math.sin(t * 13 + i * 1.4) * 0.6; m.userData.wl.rotation.z = f; m.userData.wr.rotation.z = -f;
    });
    this.kites.forEach((k, i) => {
      k.visible = kites;
      const a = calm ? 0 : t;
      k.position.set([-17, -10.5, 11.5, 18, 24][i] + Math.sin(a * 0.35 + i * 1.9) * 1.6, [6.5, 4.2, 5.4, 3.6, 7.5][i] + Math.sin(a * 0.6 + i) * 0.7, b.z - 16 - (i % 2) * 5);
      k.rotation.z = Math.sin(a * 0.8 + i) * 0.16;
      k.children.forEach((c, j) => { if (j) c.position.x = Math.sin(a * 2.2 + j * 0.8) * 0.09 * j; });      // the tail ripples
    });
  }
}
