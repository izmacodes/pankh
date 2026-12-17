/**
 * The 3D world: gradient sky dome, stars, moon/sun, procedural ground (fields / city / monsoon
 * water), scrolling scenery, sky lanterns, rain, lightning and optional bloom glow.
 * Low-poly "paper-craft" look: flat shading, festival palette, cheap on an Intel iGPU.
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { ThemeId } from "./levels";

export interface Theme {
  skyTop: number; skyMid: number; skyBottom: number; fog: number; fogFar: number;
  ambient: number; ambientI: number; sun: number; sunI: number; groundMode: number;
  groundA: number; groundB: number; stars: number; moon: boolean; rain: boolean; lanterns: boolean; city: boolean; hills: number;
  kites?: boolean;
}

export const THEMES: Record<ThemeId | "menu", Theme> = {
  menu:     { skyTop: 0x0d0b3a, skyMid: 0x2a2478, skyBottom: 0xe08a1e, fog: 0x2a2266, fogFar: 170, ambient: 0x9a92e8, ambientI: 1.5, sun: 0xffc27a, sunI: 1.9, groundMode: 0, groundA: 0x1d4a45, groundB: 0x2a6358, stars: 1, moon: true, rain: false, lanterns: true, city: false, hills: 0x2c2670 },
  dawn:     { skyTop: 0x3d4fa8, skyMid: 0xf29a8a, skyBottom: 0xffd59a, fog: 0xf3b38f, fogFar: 180, ambient: 0xffe2c8, ambientI: 1.3, sun: 0xfff0d0, sunI: 2.0, groundMode: 0, groundA: 0x6a9a3a, groundB: 0x9cbc4a, stars: 0.15, moon: false, rain: false, lanterns: false, city: false, hills: 0x5a6aa0 },
  festival: { skyTop: 0x07061f, skyMid: 0x232069, skyBottom: 0x6b2f6a, fog: 0x1d1850, fogFar: 160, ambient: 0x7d77d0, ambientI: 1.0, sun: 0xffb36b, sunI: 1.3, groundMode: 1, groundA: 0x1a173f, groundB: 0x2c2766, stars: 1, moon: true, rain: false, lanterns: true, city: true, hills: 0x151240 },
  sankranti:{ skyTop: 0x2f8fd8, skyMid: 0x8fd3f4, skyBottom: 0xfff1c1, fog: 0xcfe9f5, fogFar: 190, ambient: 0xffffff, ambientI: 1.4, sun: 0xfff4d6, sunI: 2.1, groundMode: 0, groundA: 0xc9a24a, groundB: 0xe6c66a, stars: 0, moon: false, rain: false, lanterns: false, city: true, hills: 0x7a9cc6, kites: true },
  monsoon:  { skyTop: 0x0b1a22, skyMid: 0x1f3a44, skyBottom: 0x3f6a6a, fog: 0x2a4448, fogFar: 120, ambient: 0x9fc4c4, ambientI: 1.0, sun: 0xcfe7ff, sunI: 0.9, groundMode: 2, groundA: 0x0f4d4f, groundB: 0x1e9e9a, stars: 0, moon: false, rain: true, lanterns: false, city: false, hills: 0x1a2c33 },
};

const skyVert = `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const skyFrag = `
uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform float flash;
varying vec3 vPos;
void main(){
  float h = normalize(vPos).y;
  vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bottom, smoothstep(0.0, 0.25, -h));
  c = mix(mid, c, 1.0); c = h < 0.12 && h > -0.05 ? mix(c, bottom, 0.55 * (1.0 - abs(h - 0.03) / 0.09)) : c;
  gl_FragColor = vec4(c + vec3(flash), 1.0);
}`;
const groundVert = `varying vec3 vW; uniform float time; uniform int mode;
void main(){ vec4 w = modelMatrix * vec4(position,1.0);
  if (mode == 2) w.y += sin(w.x*0.25 + time*1.3)*0.35 + cos(w.z*0.18 + time)*0.35;
  vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const groundFrag = `
uniform vec3 a; uniform vec3 b; uniform int mode; uniform float time; uniform vec3 fogColor; uniform float fogFar;
varying vec3 vW;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 c;
  if (mode == 0) {            // patchwork fields
    vec2 cell = floor(vW.xz / vec2(9.0, 7.0));
    float h = hash(cell);
    c = mix(a, b, h);
    float furrow = sin(vW.z * (1.5 + h * 2.0)) * 0.5 + 0.5;
    c *= 0.88 + 0.12 * furrow;
  } else if (mode == 1) {     // city streets glow
    vec2 g = abs(fract(vW.xz / 14.0) - 0.5);
    float street = smoothstep(0.47, 0.5, max(g.x, g.y));
    c = mix(a, b, 0.3) + vec3(0.9, 0.55, 0.2) * street * 0.35;
  } else {                    // monsoon water
    float w = sin(vW.x * 0.6 + time * 2.0) * sin(vW.z * 0.4 - time * 1.5);
    c = mix(a, b, 0.35 + 0.25 * w);
    c += vec3(0.6) * pow(max(0.0, w), 8.0) * 0.4;
  }
  float d = length(vW.xz - cameraPosition.xz);
  float f = smoothstep(fogFar * 0.25, fogFar, d);
  gl_FragColor = vec4(mix(c, fogColor, f), 1.0);
}`;

function cloudTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const x = c.getContext("2d")!;
  for (let i = 0; i < 14; i++) {
    const cx = 40 + Math.random() * 176, cy = 50 + Math.random() * 40, r = 22 + Math.random() * 30;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  return new THREE.CanvasTexture(c);
}

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
  composer?: EffectComposer;
  bloom?: UnrealBloomPass;
  glow = true;
  theme: Theme = THEMES.menu;
  themeId: ThemeId | "menu" = "menu";
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points;
  private moon: THREE.Mesh;
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private ambient = new THREE.HemisphereLight(0xffffff, 0x222244, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1.5);
  private scenery = new THREE.Group();
  private sceneryItems: THREE.Object3D[] = [];
  private lanterns: THREE.InstancedMesh;
  private lanternData: { x: number; y: number; z: number; s: number }[] = [];
  private rain: THREE.LineSegments;
  private flashT = 0;
  photosafe = false;
  reducedMotion = false;
  shake = 0;
  /** Menus look up at the bird from a low camera this far behind it, so the sky fills the picture. 0 = flying view. */
  low = 0;
  private shift = { x: 0, y: 0 };
  time = 0;
  bank = 0;            // camera roll that follows the bird's turns
  fovKick = 0;         // 0..1, widens the view while boosting
  quality: "high" | "low" = "high";
  gpuName = "";
  private clouds: THREE.Sprite[] = [];
  private streaks: THREE.LineSegments;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.fog = new THREE.Fog(0x000000, 30, 170);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, flash: { value: 0 } },
      vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    this.scene.add(this.sky);

    const sp = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.95);
      sp.set([Math.sin(ph) * Math.cos(th) * 380, Math.cos(ph) * 380, Math.sin(ph) * Math.sin(th) * 380], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff6e0, size: 1.6, sizeAttenuation: false, fog: false, transparent: true }));
    this.scene.add(this.stars);

    this.moon = new THREE.Mesh(new THREE.CircleGeometry(14, 40), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false }));
    this.scene.add(this.moon);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520, 90, 90), new THREE.ShaderMaterial({
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, mode: { value: 0 }, time: { value: 0 }, fogColor: { value: new THREE.Color() }, fogFar: { value: 170 } },
      vertexShader: groundVert, fragmentShader: groundFrag,
    }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -9;
    this.scene.add(this.ground);

    this.sun.position.set(-30, 50, 20);
    this.scene.add(this.ambient, this.sun, this.scenery);

    const lg = new THREE.CylinderGeometry(0.35, 0.25, 0.7, 6);
    this.lanterns = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: 0xffa640 }), 70);
    for (let i = 0; i < 70; i++) this.lanternData.push({ x: (Math.random() - 0.5) * 120, y: Math.random() * 40 + 4, z: -Math.random() * 220, s: Math.random() * 0.6 + 0.5 });
    this.scene.add(this.lanterns);

    const rp = new Float32Array(900 * 6);
    for (let i = 0; i < 900; i++) {
      const x = (Math.random() - 0.5) * 60, y = Math.random() * 30 - 8, z = -Math.random() * 70 + 5;
      rp.set([x, y, z, x - 0.15, y - 1.1, z + 0.3], i * 6);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xa8d4dc, transparent: true, opacity: 0.45 }));
    this.scene.add(this.rain);

    // Soft drifting clouds (canvas texture → sprites): cheap volumetric-looking depth.
    const ctex = cloudTexture();
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex, transparent: true, depthWrite: false, opacity: 0.55, fog: true }));
      const sc = 14 + Math.random() * 18;
      sp.scale.set(sc, sc * 0.45, 1);
      sp.position.set((Math.random() - 0.5) * 220, 14 + Math.random() * 34, -Math.random() * 300);
      this.clouds.push(sp); this.scene.add(sp);
    }
    // Speed streaks shown while boosting.
    const sg2 = new THREE.BufferGeometry();
    const sp2 = new Float32Array(120 * 6);
    for (let i = 0; i < 120; i++) {
      const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 5, z = -Math.random() * 30;
      sp2.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z + 2.5], i * 6);
    }
    sg2.setAttribute("position", new THREE.BufferAttribute(sp2, 3));
    this.streaks = new THREE.LineSegments(sg2, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
    this.streaks.frustumCulled = false;
    this.scene.add(this.streaks);

    // Detect the GPU: integrated Intel UHD / HD graphics start in the lighter quality level.
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      this.gpuName = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    } catch { /* ignore */ }

    this.setupComposer();
    this.setTheme("menu");
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  private setupComposer() {
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.5, 0.72);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } catch { this.composer = undefined; }
  }

  /** high = bloom + sharper pixels; low = no bloom, 1× pixels, fewer clouds (Intel UHD 620 friendly). */
  setQuality(q: "high" | "low") {
    this.quality = q;
    this.renderer.setPixelRatio(q === "high" ? Math.min(devicePixelRatio, 1.75) : Math.min(devicePixelRatio, 1));
    this.clouds.forEach((c, i) => (c.visible = q === "high" || i % 3 === 0));
    this.resize();
  }
  /** Integrated Intel UHD/HD graphics, or a software renderer → start at the light quality level. */
  get isIntegratedIntel() { return /Intel.*(UHD|HD) Graphics|Intel\(R\) (UHD|HD)|SwiftShader|llvmpipe|Software/i.test(this.gpuName); }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(w, h);
  }

  setTheme(id: ThemeId | "menu") {
    const t = THEMES[id];
    const cloudCol = id === "monsoon" ? 0x5d6f78 : id === "dawn" ? 0xfff0e6 : id === "sankranti" ? 0xffffff : 0x8f86c8;
    this.clouds?.forEach((c) => { (c.material as THREE.SpriteMaterial).color.setHex(cloudCol); (c.material as THREE.SpriteMaterial).opacity = id === "monsoon" ? 0.85 : 0.55; });
    this.theme = t; this.themeId = id;
    const u = this.sky.material.uniforms;
    u.top.value.setHex(t.skyTop); u.mid.value.setHex(t.skyMid); u.bottom.value.setHex(t.skyBottom);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(t.fog); fog.far = t.fogFar; fog.near = t.fogFar * 0.2;
    const g = this.ground.material.uniforms;
    g.a.value.setHex(t.groundA); g.b.value.setHex(t.groundB); g.mode.value = t.groundMode; g.fogColor.value.setHex(t.fog); g.fogFar.value = t.fogFar;
    this.ambient.color.setHex(t.ambient); this.ambient.intensity = t.ambientI; this.ambient.groundColor.setHex(id === "menu" ? 0x9a6a78 : 0x222244);
    this.sun.color.setHex(t.sun); this.sun.intensity = t.sunI;
    (this.stars.material as THREE.PointsMaterial).opacity = t.stars;
    this.stars.visible = t.stars > 0;
    this.moon.visible = t.moon;
    this.lanterns.visible = t.lanterns;
    this.rain.visible = t.rain;
    this.buildScenery(t);
  }

  /** Recyclable scenery strip: hills (all), rooftops + lit windows (city), trees (fields). */
  private buildScenery(t: Theme) {
    this.scenery.clear();
    this.sceneryItems = [];
    const hillMat = new THREE.MeshLambertMaterial({ color: t.hills, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const h = new THREE.Mesh(new THREE.ConeGeometry(14 + Math.random() * 14, 10 + Math.random() * 18, 5), hillMat);
      h.position.set(side * (40 + Math.random() * 50), -9, -i * 18);
      h.rotation.y = Math.random() * 3;
      this.scenery.add(h); this.sceneryItems.push(h);
    }
    if (t.city) {
      // Night: deep indigo houses with lit windows. Day (Sankranti): bright painted houses.
      const day = t.kites, cols = day ? [0xf4a261, 0xe9c46a, 0x2a9d8f, 0xe76f51, 0xf6bd60, 0x84a59d] : [0x2b2560, 0x3a2f70, 0x47306b, 0x231e55];
      const win = new THREE.MeshBasicMaterial({ color: day ? 0x3d405b : 0xffc36b });
      for (let i = 0; i < 60; i++) {
        const side = i % 2 ? 1 : -1;
        const w = 4 + Math.random() * 5, hgt = 4 + Math.random() * 14;
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, w), new THREE.MeshLambertMaterial({ color: cols[i % cols.length], flatShading: true }));
        box.position.y = hgt / 2;
        g.add(box);
        for (let k = 0; k < 5; k++) {
          const wm = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), win);
          // Windows face the flight corridor.
          wm.position.set(-side * (w / 2 + 0.02), 1 + Math.random() * (hgt - 2), (Math.random() - 0.5) * (w - 1));
          wm.rotation.y = -side * Math.PI / 2;
          g.add(wm);
        }
        if (Math.random() < 0.4) { // rooftop festive string lights
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 4), new THREE.MeshBasicMaterial({ color: [0xff5f8a, 0xffd166, 0x5ce1e6][i % 3] }));
          bulb.position.y = hgt + 0.3; g.add(bulb);
        }
        g.position.set(side * (15 + w / 2 + Math.random() * 22), -9, -i * 7);
        this.scenery.add(g); this.sceneryItems.push(g);
      }
    }
    if (t.kites) {
      const cols = [0xff5f8a, 0xffd166, 0x5ce1e6, 0x8c5cf6, 0xff8a3d, 0x2ec4b6];
      for (let i = 0; i < 40; i++) {
        const k = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: cols[i % cols.length], flatShading: true, side: THREE.DoubleSide }));
        k.scale.set(1.1, 1.5, 0.08);
        k.position.set((i % 2 ? 1 : -1) * (9 + Math.random() * 40), 6 + Math.random() * 26, -i * 11);
        k.rotation.z = Math.PI / 4;
        k.userData.sway = Math.random() * 6;
        this.scenery.add(k); this.sceneryItems.push(k);
      }
    }
    if (t.groundMode === 0) {
      const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), leaf = new THREE.MeshLambertMaterial({ color: 0x3f7a3a, flatShading: true });
      for (let i = 0; i < 50; i++) {
        const g = new THREE.Group();
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 5), trunk); tr.position.y = 1.1;
        const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 + Math.random(), 0), leaf); lf.position.y = 3;
        g.add(tr, lf);
        g.position.set((i % 2 ? 1 : -1) * (9 + Math.random() * 30), -9, -i * 9);
        this.scenery.add(g); this.sceneryItems.push(g);
      }
    }
  }

  lightning() {
    if (this.photosafe) { this.flashT = -1.2; return; } // gentle dim pulse instead of a flash
    this.flashT = 0.35;
  }

  /** Per-frame world update; follows the bird position (bx, by, bz). */
  update(dt: number, bx: number, by: number, bz: number, speed: number) {
    this.time += dt;
    const cam = this.camera;
    const targetPos = new THREE.Vector3(bx * 0.55, by * 0.55 + 2.4, bz + 7.5);
    if (this.low) cam.position.set(0, 0.2, bz + this.low); else cam.position.lerp(targetPos, Math.min(1, dt * 5));
    if (this.shake > 0 && !this.reducedMotion) {
      cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.shake = Math.max(0, this.shake - dt * 2);
    if (this.low) cam.lookAt(0, 0.2, bz - 100); else cam.lookAt(bx * 0.8, by * 0.8 + 0.4, bz - 10);
    if (!this.reducedMotion && !this.low) cam.rotateZ(this.bank);
    const fov = 62 + this.fovKick * 10;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
    // Speed streaks follow the camera and fade in while boosting.
    this.streaks.position.set(bx, by, bz - 4);
    (this.streaks.material as THREE.LineBasicMaterial).opacity = this.reducedMotion ? 0 : this.fovKick * 0.35;
    // Clouds drift slowly and recycle.
    for (const c of this.clouds) {
      c.position.x += dt * 0.6;
      if (c.position.z > cam.position.z + 20) c.position.z -= 320;
      if (c.position.x > cam.position.x + 120) c.position.x -= 240;
    }

    this.sky.position.copy(cam.position);
    this.stars.position.copy(cam.position);
    this.stars.rotation.y = this.time * 0.003;
    this.moon.position.set(cam.position.x + 190, cam.position.y + 110, cam.position.z - 300);
    this.moon.lookAt(cam.position);
    this.ground.position.x = cam.position.x;
    this.ground.position.z = cam.position.z - 150;
    this.ground.material.uniforms.time.value = this.time;

    // Recycle scenery that fell behind the camera; festival kites sway in the breeze.
    for (const it of this.sceneryItems) {
      if (it.userData.sway !== undefined) { it.rotation.y = Math.sin(this.time * 0.8 + it.userData.sway) * 0.5; it.position.y += Math.sin(this.time + it.userData.sway) * 0.01; }
      if (it.position.z > cam.position.z + 20) it.position.z -= 460;
      if (it.position.z < cam.position.z - 460) it.position.z += 460;
    }
    // Sky lanterns drift upward.
    if (this.lanterns.visible) {
      const m = new THREE.Matrix4();
      this.lanternData.forEach((l, i) => {
        l.y += dt * 0.6 * l.s; if (l.y > 50) l.y = 3;
        if (l.z > cam.position.z + 10) l.z -= 230;
        m.makeTranslation(l.x + Math.sin(this.time * 0.5 + i) * 0.6, l.y, l.z);
        m.scale(new THREE.Vector3(l.s, l.s, l.s));
        this.lanterns.setMatrixAt(i, m);
      });
      this.lanterns.instanceMatrix.needsUpdate = true;
    }
    if (this.rain.visible) {
      this.rain.position.set(cam.position.x, 0, cam.position.z - 30);
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      const a = pos.array as Float32Array;
      const fall = dt * (28 + speed);
      for (let i = 0; i < a.length; i += 6) { a[i + 1] -= fall; a[i + 4] -= fall; if (a[i + 1] < -10) { a[i + 1] += 30; a[i + 4] += 30; } }
      pos.needsUpdate = true;
    }
    // Lightning.
    const u = this.sky.material.uniforms;
    if (this.flashT > 0) { this.flashT -= dt; u.flash.value = Math.max(0, this.flashT) * 1.6; this.ambient.intensity = this.theme.ambientI + Math.max(0, this.flashT) * 5; }
    else if (this.flashT < 0) { this.flashT = Math.min(0, this.flashT + dt); u.flash.value = 0; this.ambient.intensity = this.theme.ambientI * (1 - 0.4 * Math.sin((-this.flashT / 1.2) * Math.PI)); }
    else { u.flash.value = 0; this.ambient.intensity = this.theme.ambientI; }
  }

  /** Slides the picture so that `p` appears at this point of the window (menus keep the bird clear of the panels). */
  aim(p: THREE.Vector3, x: number, y: number, k = 1) {
    this.camera.updateMatrixWorld();
    const q = p.clone().project(this.camera), w = innerWidth, h = innerHeight;
    this.shift.x += ((q.x + 1) / 2 * w - x) * k; this.shift.y += ((1 - q.y) / 2 * h - y) * k;
    this.camera.setViewOffset(w, h, this.shift.x, this.shift.y, w, h);
  }
  /** Back to the normal view for flying. */
  unaim() { if (this.camera.view?.enabled) { this.shift = { x: 0, y: 0 }; this.camera.clearViewOffset(); this.low = 0; } }

  render() {
    if (this.glow && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
