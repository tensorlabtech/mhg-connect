import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { tilt } from "./tilt-input";

/*
  Kính hiển vi soi bề mặt thẻ Danh Thiết (cùng cách làm với "Phòng thí nghiệm nano" trên locla.vn,
  components/nanolab/NanoLabScene.tsx, viết lại bằng three.js thuần):
  ×1 tấm thẻ → ×1.000 bề mặt thẻ lấp lánh hạt nano → ×10.000 hạt bạc, đồng, kẽm; virus, vi khuẩn, nấm, phân tử
  mùi rơi xuống, bị đánh vỡ rồi rơi tiếp. Hình minh hoạ cơ chế, con số nằm ở phiếu kiểm nghiệm.
*/

export type AgentKind =
  | "hcov"
  | "ecoli"
  | "salmonella"
  | "klebsiella"
  | "staph"
  | "fungi"
  | "nh3"
  | "tma";

export type NanoLab = {
  setLevel: (level: number) => void;
  setKind: (kind: AgentKind) => void;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
};

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

const CARD_ASPECT = 54 / 86;

function capsule(r: number, len: number) {
  return new THREE.CapsuleGeometry(r, len, 6, 14);
}
function flagella(n: number, seed: number) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const o = new THREE.Vector3(Math.cos(a) * 0.1, (r() - 0.5) * 0.4, Math.sin(a) * 0.1);
    const pts = Array.from({ length: 6 }, (_, k) =>
      o.clone().add(new THREE.Vector3(Math.cos(a) * k * 0.09, Math.sin(k * 1.4) * 0.05, Math.sin(a) * k * 0.09 + Math.cos(k * 1.4) * 0.05)),
    );
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.008, 4));
  }
  return mergeGeometries(parts);
}
function spikes(n: number, R: number) {
  const parts: THREE.BufferGeometry[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const th = golden * i;
    const dir = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
    const stalk = new THREE.CylinderGeometry(0.012, 0.012, 0.09, 5);
    stalk.translate(0, R + 0.045, 0);
    const club = new THREE.SphereGeometry(0.035, 6, 5);
    club.translate(0, R + 0.1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    for (const g of [stalk, club]) {
      g.applyQuaternion(q);
      parts.push(g.index ? g.toNonIndexed() : g);
    }
  }
  return mergeGeometries(parts);
}
function ballStick(arms: THREE.Vector3[], armR: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (const a of arms) {
    const len = a.length();
    const stick = new THREE.CylinderGeometry(0.018, 0.018, len, 6);
    stick.translate(0, len / 2, 0);
    stick.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().normalize()));
    parts.push(stick.toNonIndexed());
    const ball = new THREE.SphereGeometry(armR, 12, 10);
    ball.translate(a.x, a.y, a.z);
    parts.push(ball.toNonIndexed());
  }
  return mergeGeometries(parts);
}

type Look = {
  body: THREE.BufferGeometry;
  bodyColor: string;
  extra?: THREE.BufferGeometry;
  extraColor?: string;
  halo?: boolean;
  size: number;
};

function makeLooks(): Record<AgentKind, Look> {
  const tet = [
    new THREE.Vector3(0.24, -0.09, 0),
    new THREE.Vector3(-0.12, -0.09, 0.21),
    new THREE.Vector3(-0.12, -0.09, -0.21),
  ];
  const staph = mergeGeometries(
    [
      [0, 0, 0],
      [0.2, 0.05, 0],
      [-0.18, 0.08, 0.05],
      [0.05, 0.2, -0.1],
      [0.02, -0.18, 0.1],
      [-0.12, -0.12, -0.14],
      [0.16, -0.12, -0.12],
    ].map(([x, y, z]) => new THREE.SphereGeometry(0.11, 14, 12).translate(x, y, z).toNonIndexed()),
  );
  const r = rng(3);
  const hyphaeParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const pts = Array.from({ length: 5 }, (_, k) => new THREE.Vector3(Math.cos(a) * k * 0.09, -k * 0.06 + Math.sin(k) * 0.03, Math.sin(a) * k * 0.09));
    hyphaeParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.018, 5));
  }
  return {
    ecoli: { body: capsule(0.11, 0.5), bodyColor: "#9bcc58", extra: flagella(3, 2), extraColor: "#cfe8a6", size: 1 },
    fungi: { body: new THREE.SphereGeometry(0.13, 16, 12), bodyColor: "#8aa58a", extra: mergeGeometries(hyphaeParts), extraColor: "#c6d6bf", size: 1 },
    hcov: { body: new THREE.SphereGeometry(0.3, 24, 18), bodyColor: "#d0564b", extra: spikes(42, 0.3), extraColor: "#f08a5d", size: 1 },
    klebsiella: { body: capsule(0.13, 0.42), bodyColor: "#a58ae0", halo: true, size: 1 },
    nh3: { body: new THREE.SphereGeometry(0.15, 18, 14), bodyColor: "#4b7ddb", extra: ballStick(tet, 0.08), extraColor: "#f2f2f2", size: 0.9 },
    salmonella: { body: capsule(0.1, 0.55), bodyColor: "#e27aa9", extra: flagella(8, 7), extraColor: "#f5b9d3", size: 1 },
    staph: { body: staph, bodyColor: "#e8b83c", size: 1 },
    tma: { body: new THREE.SphereGeometry(0.15, 18, 14), bodyColor: "#4b7ddb", extra: ballStick(tet.map((v) => v.clone().multiplyScalar(1.2)), 0.12), extraColor: "#6d7278", size: 0.9 },
  };
}

const GREY = new THREE.Color("#7d857f");
const surfaceY = (x: number, z: number) => Math.sin(x * 1.3) * 0.06 + Math.cos(z * 2.1 + x) * 0.05 - z * z * 0.05;

/** Một con vi sinh / phân tử: rơi xuống bề mặt, bị gốc tự do tấn công, vỡ tung, lát sau rơi lại. */
class Agent {
  root = new THREE.Group();
  body = new THREE.Group();
  bodyMat: THREE.MeshStandardMaterial;
  shards: THREE.InstancedMesh;
  ring: THREE.Mesh;
  phase: "wait" | "fall" | "hit" | "burst" = "wait";
  t: number;
  x = 0;
  z = 0;
  h = 3;
  spin = new THREE.Vector3();
  v: THREE.Vector3[] = [];
  r: () => number;
  base: THREE.Color;
  tmp = new THREE.Object3D();
  constructor(
    public look: Look,
    public seed: number,
    private onKill: () => void,
    mats: THREE.Material[],
  ) {
    this.r = rng(seed * 97 + 13);
    this.t = -this.r() * 3;
    this.base = new THREE.Color(look.bodyColor);
    this.bodyMat = new THREE.MeshStandardMaterial({ color: look.bodyColor, metalness: 0.05, roughness: 0.45 });
    mats.push(this.bodyMat);
    this.body.add(new THREE.Mesh(look.body, this.bodyMat));
    if (look.extra) {
      const m = new THREE.MeshStandardMaterial({ color: look.extraColor, roughness: 0.5 });
      mats.push(m);
      this.body.add(new THREE.Mesh(look.extra, m));
    }
    if (look.halo) {
      const m = new THREE.MeshStandardMaterial({ color: "#d8c8ff", depthWrite: false, opacity: 0.25, transparent: true });
      mats.push(m);
      const h = new THREE.Mesh(look.body, m);
      h.scale.setScalar(1.35);
      this.body.add(h);
    }
    this.body.visible = false;
    const shardMat = new THREE.MeshStandardMaterial({ color: look.bodyColor, roughness: 0.5, transparent: true });
    mats.push(shardMat);
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.06, 0), shardMat, 14);
    this.shards.visible = false;
    const ringMat = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, color: "#8ff5d0", depthWrite: false, opacity: 0.9, transparent: true });
    mats.push(ringMat);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 32), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.root.add(this.body, this.shards, this.ring);
  }
  update(dt: number, fade: number) {
    const r = this.r;
    const g = this.body;
    this.t += dt;
    if (this.phase === "wait") {
      g.visible = this.shards.visible = this.ring.visible = false;
      if (this.t > 0) {
        this.phase = "fall";
        this.t = 0;
        this.x = (r() - 0.5) * 5;
        this.z = (r() - 0.5) * 2.4;
        this.h = 2.6 + r() * 1.4;
        this.spin.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.6);
        this.bodyMat.color.copy(this.base);
        g.scale.setScalar(this.look.size);
      }
      return;
    }
    if (this.phase === "fall") {
      g.visible = true;
      // bị bề mặt tích điện hút về: càng gần càng rơi nhanh
      this.h -= dt * (0.35 + (3.2 - Math.min(3.2, this.h)) * 0.45);
      g.position.set(this.x + Math.sin(this.t * 1.7 + this.seed) * 0.15, Math.max(0.28, this.h), this.z + Math.cos(this.t * 1.3 + this.seed) * 0.1);
      g.rotation.x += this.spin.x * dt;
      g.rotation.y += this.spin.y * dt;
      g.rotation.z += this.spin.z * dt;
      if (this.h <= 0.3) {
        this.phase = "hit";
        this.t = 0;
      }
      return;
    }
    if (this.phase === "hit") {
      this.ring.visible = true;
      this.ring.position.set(g.position.x, 0.02, g.position.z);
      this.ring.scale.setScalar(0.2 + this.t * 2.2);
      (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - this.t * 1.6) * fade;
      this.bodyMat.color.copy(this.base).lerp(GREY, Math.min(1, this.t * 2));
      g.position.x += Math.sin(this.t * 60) * 0.004;
      if (this.t > 0.55) {
        this.phase = "burst";
        this.t = 0;
        g.visible = false;
        this.shards.visible = true;
        this.v = Array.from({ length: 14 }, () => new THREE.Vector3(r() - 0.5, r() * 0.8, r() - 0.5).normalize().multiplyScalar(0.6 + r() * 0.9));
        this.onKill();
      }
      return;
    }
    this.ring.visible = false;
    const k = this.t;
    for (let i = 0; i < 14; i++) {
      const v = this.v[i];
      this.tmp.position.set(g.position.x + v.x * k, g.position.y + v.y * k - k * k * 0.4, g.position.z + v.z * k);
      this.tmp.rotation.set(k * 4 + i, k * 3, 0);
      this.tmp.scale.setScalar(Math.max(0.001, 1 - k * 0.9));
      this.tmp.updateMatrix();
      this.shards.setMatrixAt(i, this.tmp.matrix);
    }
    this.shards.instanceMatrix.needsUpdate = true;
    (this.shards.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - k) * fade;
    if (k > 1.1) {
      this.phase = "wait";
      this.t = -0.6 - r() * 1.8;
    }
  }
}

export function createNanoLab(
  canvas: HTMLCanvasElement,
  { cardUrl, onKill }: { cardUrl: string; onKill: () => void },
): NanoLab {
  const renderer = new THREE.WebGLRenderer({ antialias: true, canvas, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#05140f");
  scene.fog = new THREE.Fog("#05140f", 6.8, 12.5);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.45;
  scene.add(new THREE.AmbientLight("#ffffff", 0.45));
  const d1 = new THREE.DirectionalLight("#ffffff", 1.6);
  d1.position.set(3, 6, 4);
  const d2 = new THREE.DirectionalLight("#8fe3c0", 1.4);
  d2.position.set(-4, 2, -3);
  scene.add(d1, d2);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 40);
  camera.position.set(0, 0.4, 5.2);

  type Level = { group: THREE.Group; mats: THREE.Material[]; at: number };
  const levels: Level[] = [];
  const addLevel = (at: number) => {
    const level = { at, group: new THREE.Group(), mats: [] as THREE.Material[] };
    levels.push(level);
    scene.add(level.group);
    return level;
  };

  // ×1: tấm thẻ, có độ dày, quay nhẹ
  const lCard = addLevel(0);
  const cardTurn = new THREE.Group();
  {
    const tex = new THREE.TextureLoader().load(cardUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const face = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.05, roughness: 0.4 });
    const edge = new THREE.MeshStandardMaterial({ color: "#efe8d8", roughness: 0.6 });
    const back = new THREE.MeshStandardMaterial({ color: "#e9e3d4", roughness: 0.7 });
    lCard.mats.push(face, edge, back);
    const h = 2.6;
    const box = new THREE.Mesh(new THREE.BoxGeometry(h * CARD_ASPECT, h, 0.05), [edge, edge, edge, edge, face, back]);
    cardTurn.add(box);
    lCard.group.add(cardTurn);
  }

  // ×1.000: bề mặt thẻ nhìn gần: vân nổi gồ ghề, lấp lánh hạt nano
  const lSkin = addLevel(1);
  {
    const geo = new THREE.PlaneGeometry(11, 7, 140, 90);
    const p = geo.attributes.position;
    const r = rng(17);
    const bumps = Array.from({ length: 60 }, () => ({ x: (r() - 0.5) * 11, y: (r() - 0.5) * 7, s: 0.3 + r() * 0.8, h: 0.08 + r() * 0.22 }));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      let z = Math.sin(x * 3.1) * 0.03 + Math.cos(y * 2.7 + x) * 0.03;
      for (const b of bumps) z += b.h * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (b.s * b.s));
      p.setZ(i, z);
    }
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: "#9fb5a8", metalness: 0.1, roughness: 0.7 });
    lSkin.mats.push(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.x = -0.9;
    mesh.position.y = -0.6;
    const pts = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) pts.set([(r() - 0.5) * 11, (r() - 0.5) * 7, 0.12 + r() * 0.12], i * 3);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const pm2 = new THREE.PointsMaterial({ blending: THREE.AdditiveBlending, color: "#b8fff0", depthWrite: false, size: 0.045 });
    lSkin.mats.push(pm2);
    const glints = new THREE.Points(pg, pm2);
    mesh.add(glints);
    lSkin.group.add(mesh);
  }

  // ×10.000: hạt bạc, đồng, kẽm trên bề mặt, vi sinh rơi xuống và vỡ
  const lNano = addLevel(2);
  const holder = new THREE.Group();
  holder.rotation.x = 0.55;
  holder.position.y = -1.1;
  lNano.group.add(holder);
  {
    const geo = new THREE.PlaneGeometry(9, 5, 90, 50);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, surfaceY(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: "#6f8a7e", roughness: 0.85 });
    lNano.mats.push(m);
    holder.add(new THREE.Mesh(geo, m));
    const r = rng(21);
    const sphere = new THREE.SphereGeometry(1, 12, 10);
    for (const color of ["#d9dde3", "#c87a43", "#9fb6c9"]) {
      const mm = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.08, metalness: 1, roughness: 0.22 });
      lNano.mats.push(mm);
      const im = new THREE.InstancedMesh(sphere, mm, 170);
      const mx = new THREE.Matrix4();
      for (let i = 0; i < 170; i++) {
        const x = (r() - 0.5) * 9;
        const z = (r() - 0.5) * 5;
        const s = 0.028 + r() * 0.04;
        im.setMatrixAt(i, mx.compose(new THREE.Vector3(x, surfaceY(x, z) + 0.03, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
      }
      holder.add(im);
    }
  }
  const looks = makeLooks();
  let agents: Agent[] = [];
  const agentGroup = new THREE.Group();
  holder.add(agentGroup);
  const agentMats: THREE.Material[] = [];
  function spawn(kind: AgentKind) {
    for (const a of agents) {
      agentGroup.remove(a.root);
      a.shards.geometry.dispose();
      a.ring.geometry.dispose();
    }
    for (const m of agentMats) m.dispose();
    agentMats.length = 0;
    agents = Array.from({ length: 9 }, (_, i) => new Agent(looks[kind], i + 1, onKill, agentMats));
    for (const a of agents) agentGroup.add(a.root);
    for (const m of agentMats) {
      m.transparent = true;
      m.userData.base = m.opacity;
    }
  }
  spawn("hcov");

  for (const l of levels)
    for (const m of l.mats) {
      m.transparent = true;
      m.userData.base = m.opacity;
    }

  function layout() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // màn hình dọc: lùi máy quay cho vừa bề ngang
    camera.position.z = w / h < 1 ? 5.2 / Math.max(0.55, w / h) * 0.75 : 5.2;
    camera.updateProjectionMatrix();
  }
  layout();
  const ro = new ResizeObserver(layout);
  ro.observe(canvas);

  const mouse = { x: 0, y: 0, at: -1e9 };
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const b = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - b.left) / b.width) * 2 - 1;
    mouse.y = -(((e.clientY - b.top) / b.height) * 2 - 1);
    mouse.at = performance.now();
  };
  canvas.addEventListener("pointermove", onPointer);

  let target = 0;
  let zoom = 0;
  let paused = false;
  let raf = 0;
  const clock = new THREE.Clock();
  const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
  function frame() {
    raf = requestAnimationFrame(frame);
    if (paused || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    zoom = damp(zoom, target, 1.8, dt);
    for (const l of levels) {
      const d = zoom - l.at;
      const a = THREE.MathUtils.clamp(1 - Math.abs(d) * 1.15, 0, 1);
      l.group.visible = a > 0.01;
      l.group.scale.setScalar(Math.pow(7, d));
      for (const m of l.mats) m.opacity = (m.userData.base ?? 1) * a;
      if (l === lNano) {
        for (const m of agentMats) m.opacity = (m.userData.base ?? 1) * a;
        if (l.group.visible) for (const ag of agents) ag.update(dt, a);
      }
    }
    cardTurn.rotation.y = Math.sin(t * 0.3) * 0.3;
    const now = performance.now();
    const px = now - tilt.at < 900 ? tilt.x : now - mouse.at < 2500 ? mouse.x : 0;
    const py = now - tilt.at < 900 ? tilt.y : now - mouse.at < 2500 ? mouse.y : 0;
    camera.position.x = damp(camera.position.x, px * 0.9, 3, dt);
    camera.position.y = damp(camera.position.y, 0.4 + py * 0.5, 3, dt);
    camera.lookAt(0, -0.2, 0);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointermove", onPointer);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
          (x as THREE.MeshStandardMaterial).map?.dispose();
          x.dispose();
        });
      });
      env.dispose();
      renderer.dispose();
    },
    setKind(kind) {
      spawn(kind);
    },
    setLevel(level) {
      target = THREE.MathUtils.clamp(level, 0, 2);
    },
    setPaused(p) {
      paused = p;
      if (!p) clock.getDelta();
    },
  };
}
