/** Meshes for the paper-kite bird, its freed flock, every entity type, particles and lane markers. */
import * as THREE from "three";
import type { Entity } from "./levels";
import { LANES, CORRIDOR } from "./levels";

const paper = (color: number, emissive = 0x000000, ei = 0) =>
  new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, flatShading: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });

export function makeBirdMesh(scale = 1, palette = [0xe08a1e, 0xd6336c, 0x232069]) {
  const g = new THREE.Group();
  // Diamond kite body.
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), paper(palette[0], palette[0], 0.15));
  body.scale.set(0.75, 0.45, 1.5);
  g.add(body);
  // Paper wings: triangles pivoting at the body.
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0); wingShape.lineTo(1.7, 0.25); wingShape.lineTo(1.25, -0.2); wingShape.lineTo(0.2, -0.45); wingShape.lineTo(0, 0);
  const wg = new THREE.ShapeGeometry(wingShape);
  wg.rotateX(-Math.PI / 2);
  const wl = new THREE.Mesh(wg, paper(palette[1], palette[1], 0.12));
  const wr = new THREE.Mesh(wg, paper(palette[1], palette[1], 0.12));
  wr.scale.x = -1;
  const pl = new THREE.Group(), pr = new THREE.Group();
  pl.add(wl); pr.add(wr); pl.position.set(0.1, 0.05, 0); pr.position.set(-0.1, 0.05, 0);
  g.add(pl, pr);
  // Head crest stripe.
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 4), paper(palette[2]));
  crest.rotation.x = -Math.PI / 2; crest.position.set(0, 0.12, -0.75);
  g.add(crest);
  g.scale.setScalar(scale);
  g.userData = { wl: pl, wr: pr };
  return g;
}

export class BirdView {
  mesh = makeBirdMesh(1);
  /** Recolour the player's bird (customisation). */
  setPalette(scene: THREE.Scene, colors: number[]) {
    const old = this.mesh;
    this.mesh = makeBirdMesh(1, colors);
    this.mesh.position.copy(old.position);
    scene.remove(old); scene.add(this.mesh);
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
    this.mesh.rotation.set(pitch, 0, roll);
    const flap = Math.sin(this.t) * (boosting ? 0.9 : 0.55);
    this.mesh.userData.wl.rotation.z = flap;
    this.mesh.userData.wr.rotation.z = -flap;
    this.mesh.visible = !invuln || Math.floor(this.t * 0.8) % 2 === 0;
    // Ribbon tail: a short rope that trails behind the bird (each segment follows the previous one).
    const anchor = new THREE.Vector3(0, 0, 0.75).applyEuler(this.mesh.rotation).add(this.mesh.position);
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
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.n * 3).fill(9999), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.28, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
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
      this.life[i] = 0.6 + Math.random() * 0.5;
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
  clay: new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  flame: new THREE.ConeGeometry(0.16, 0.5, 8),
  glow: new THREE.SphereGeometry(0.5, 10, 8),
  ring: new THREE.TorusGeometry(1.35, 0.1, 8, 36),
  cage: new THREE.CylinderGeometry(0.75, 0.75, 1.5, 10, 3, true),
  cageTop: new THREE.ConeGeometry(0.85, 0.5, 10),
  puff: new THREE.IcosahedronGeometry(1, 0),
  pole: new THREE.CylinderGeometry(0.03, 0.03, 1, 4),
  kite: new THREE.OctahedronGeometry(0.4, 0),
  streak: new THREE.PlaneGeometry(0.06, 3),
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
  streak: new THREE.MeshBasicMaterial({ color: 0xcfe7ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
};

export interface HighContrast { on: boolean }

export function makeEntityMesh(e: Entity, storm: boolean, contrast: boolean): THREE.Object3D {
  const g = new THREE.Group();
  switch (e.kind) {
    case "diya": {
      const clay = new THREE.Mesh(G.clay, M.clay); clay.rotation.x = Math.PI;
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
  else if (e.kind === "ring") obj.rotation.z = t * 0.6 + e.id;
  else if (e.kind === "cage") { obj.rotation.y = t * 0.5; u.bird.userData.wl.rotation.z = Math.sin(t * 10) * 0.4; u.bird.userData.wr.rotation.z = -Math.sin(t * 10) * 0.4; }
  else if (e.kind === "cloud") obj.rotation.y = Math.sin(t * 0.3 + e.id) * 0.3;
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
  update(bird: THREE.Vector3, cam: THREE.Camera, t: number) {
    const anchor = new THREE.Vector3(0, -0.9, -2).applyMatrix4(cam.matrixWorld);
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 20; i++) {
      const f = i / 19;
      const p = new THREE.Vector3().lerpVectors(anchor, bird, f);
      p.y -= Math.sin(f * Math.PI) * (0.8 + Math.sin(t * 2) * 0.1);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
  }
}
