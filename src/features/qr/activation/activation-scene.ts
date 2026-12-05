import * as THREE from "three";

import { tilt } from "./tilt-input";

/*
  Cảnh 3D Danh Thiết (Three.js, không thư viện phụ), dùng chung cho trang chủ và trang kích hoạt:
  - Chữ "Danh Thiết" nổi khối: mặt là đúng logo, thân là chồng lớp mỏng cắt theo đường viền logo.
  - Tấm thẻ khách đang cầm: bo góc 4 mm, có độ dày, vệt sáng chạy theo góc nghiêng. Mặt sau (trang kích hoạt)
    là bản xem trước hồ sơ số của khách, vẽ lại mỗi khi khách điền thêm một ô.
  - Bụi sáng vàng, xanh; khi cuộn trang thì bụi bay ngược về phía người xem như đang lao tới gần thẻ.
  - Nghiêng: cảm biến điện thoại (tilt-input), chuột trên máy tính, vuốt ngang; không có gì thì tự đung đưa.
  - Kịch bản theo cuộn (setStage): 0 = màn đầu (chữ + thẻ), 1 = phóng to vào thẻ rồi lật sang mặt hồ sơ,
    2 = thẻ thu lên nửa trên màn hình làm bản xem trước sống bên cạnh các bước điền.
*/

export type ProfilePreview = {
  name: string;
  phone: string;
  email: string;
  photo: HTMLImageElement | null;
  /** Số huy hiệu đã mở / tổng số. */
  badges: number;
  total: number;
  done: boolean;
};

export type ActivationScene = {
  /** Thẻ xoay một vòng bay lên, bụi sáng bung ra — gọi cùng lúc phát tiếng "vút". */
  launch: () => void;
  /** 0..2, xem chú thích đầu tệp. */
  setStage: (stage: number) => void;
  setProfile: (p: ProfilePreview) => void;
  /** Nảy nhẹ khi khách vừa điền xong một bước (0..1). */
  pulse: (strength?: number) => void;
  /** Kích hoạt xong: thẻ quay hai vòng, bụi sáng nổ tung. */
  celebrate: () => void;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
};

const LOGO_ASPECT = 1400 / 355;
const LOGO_LAYERS = 40;
const LOGO_DEPTH = 0.07;
const CARD_ASPECT = 54 / 86;
const CARD_LAYERS = 10;
const CARD_DEPTH = 0.035;
const PROFILE_W = 600;
const PROFILE_H = Math.round(PROFILE_W / CARD_ASPECT);

const LAYER_VERT = /* glsl */ `
attribute float aL;
varying vec2 vUv;
varying float vL;
void main() {
  vUv = uv;
  vL = aL;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const LOGO_BODY_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uFade;
varying vec2 vUv;
varying float vL;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5 || uFade < 0.02) discard;
  gl_FragColor = vec4(c.rgb * mix(0.55, 1.25, vL * vL), 1.0);
  #include <colorspace_fragment>
}`;
const CARD_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uFace;
uniform float uAspect;
uniform vec2 uTilt;
uniform float uGlow;
varying vec2 vUv;
varying float vL;
float rounded(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
  float r = 0.047;
  vec2 b = vec2(uAspect, 1.0) * 0.5 - r;
  return length(max(abs(p) - b, 0.0)) - r;
}
void main() {
  float d = rounded(vUv);
  if (d > 0.0) discard;
  vec3 col;
  if (uFace > 0.5) {
    col = texture2D(map, vUv).rgb;
    float band = smoothstep(0.16, 0.0, abs((vUv.x + vUv.y * 0.55) - (0.75 + uTilt.x * 0.9 - uTilt.y * 0.5)));
    col += vec3(1.0, 0.97, 0.9) * band * 0.22;
    // viền vàng loé lên khi khách vừa xong một bước
    col += vec3(1.0, 0.82, 0.4) * uGlow * smoothstep(-0.03, 0.0, d) * 1.4;
  } else {
    col = vec3(0.93, 0.9, 0.83) * mix(0.45, 0.85, vL);
    col += vec3(1.0, 0.82, 0.4) * uGlow * 0.6;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function spriteTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Chữ dài thì thu cỡ cho vừa một dòng. */
function fitText(
  g: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  size: number,
  weight: number,
) {
  let s = size;
  g.font = `${weight} ${s}px ${FONT}`;
  while (g.measureText(text).width > maxW && s > 18) {
    s -= 2;
    g.font = `${weight} ${s}px ${FONT}`;
  }
}

/** Vẽ mặt hồ sơ số: đúng những gì người quét sẽ thấy, điền tới đâu hiện tới đó. */
function drawProfile(g: CanvasRenderingContext2D, p: ProfilePreview) {
  const W = PROFILE_W;
  const H = PROFILE_H;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1f5634");
  bg.addColorStop(0.55, "#0f2f1c");
  bg.addColorStop(1, "#08180e");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // vầng sáng sau ảnh
  const halo = g.createRadialGradient(W / 2, 300, 20, W / 2, 300, 320);
  halo.addColorStop(0, "rgba(243,210,122,0.35)");
  halo.addColorStop(1, "rgba(243,210,122,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);

  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillStyle = "#e8c46a";
  g.font = `800 26px ${FONT}`;
  g.fillText("DANH THIẾT · HỒ SƠ CỦA BẠN", W / 2, 84);

  // ảnh đại diện
  const cx = W / 2;
  const cy = 290;
  const r = 132;
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.closePath();
  if (p.photo && p.photo.naturalWidth > 0) {
    g.clip();
    const iw = p.photo.naturalWidth;
    const ih = p.photo.naturalHeight;
    const s = Math.max((2 * r) / iw, (2 * r) / ih);
    g.drawImage(p.photo, cx - (iw * s) / 2, cy - (ih * s) / 2, iw * s, ih * s);
  } else {
    g.fillStyle = "rgba(246,241,227,0.08)";
    g.fill();
    const initials = p.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("");
    g.fillStyle = initials ? "#f6f1e3" : "rgba(246,241,227,0.4)";
    g.font = `800 ${initials ? 104 : 46}px ${FONT}`;
    g.textBaseline = "middle";
    g.fillText(initials || "+ Ảnh", cx, cy + 4);
    g.textBaseline = "alphabetic";
  }
  g.restore();
  g.lineWidth = 8;
  g.strokeStyle = "#e8c46a";
  g.beginPath();
  g.arc(cx, cy, r + 6, 0, Math.PI * 2);
  g.stroke();

  // tên
  const name = p.name.trim();
  g.fillStyle = name ? "#f6f1e3" : "rgba(246,241,227,0.35)";
  fitText(g, name || "Tên của bạn", W - 80, 54, 800);
  g.fillText(name || "Tên của bạn", W / 2, 500);

  // số điện thoại, email
  const phone = p.phone.trim();
  g.fillStyle = phone ? "rgba(246,241,227,0.92)" : "rgba(246,241,227,0.32)";
  fitText(g, phone || "Số điện thoại", W - 100, 36, 600);
  g.fillText(phone || "Số điện thoại", W / 2, 562);
  const email = p.email.trim();
  g.fillStyle = email ? "rgba(246,241,227,0.75)" : "rgba(246,241,227,0.28)";
  fitText(g, email || "Email", W - 100, 28, 500);
  g.fillText(email || "Email", W / 2, 608);

  // hai nút người quét sẽ bấm
  const btnY = 650;
  const bw = 236;
  const gap = 24;
  const ready = Boolean(phone);
  [
    { x: W / 2 - bw - gap / 2, label: "Lưu danh bạ", gold: true },
    { x: W / 2 + gap / 2, label: "Gọi ngay", gold: false },
  ].forEach((b) => {
    roundRect(g, b.x, btnY, bw, 74, 37);
    if (b.gold) {
      g.fillStyle = ready ? "#e8c46a" : "rgba(232,196,106,0.25)";
      g.fill();
      g.fillStyle = ready ? "#1d2b12" : "rgba(29,43,18,0.6)";
    } else {
      g.lineWidth = 3;
      g.strokeStyle = ready ? "rgba(246,241,227,0.7)" : "rgba(246,241,227,0.2)";
      g.stroke();
      g.fillStyle = ready ? "#f6f1e3" : "rgba(246,241,227,0.35)";
    }
    g.font = `800 28px ${FONT}`;
    g.fillText(b.label, b.x + bw / 2, btnY + 47);
  });

  // dải huy hiệu
  const total = Math.max(1, p.total);
  const dot = 22;
  const span = 44;
  const startX = W / 2 - ((total - 1) * span) / 2;
  for (let i = 0; i < total; i++) {
    const on = i < p.badges;
    g.beginPath();
    g.arc(startX + i * span, 800, dot / 2 + (on ? 3 : 0), 0, Math.PI * 2);
    g.fillStyle = on ? "#e8c46a" : "rgba(246,241,227,0.14)";
    g.fill();
  }
  g.fillStyle = p.done ? "#9fe0a8" : "rgba(246,241,227,0.6)";
  g.font = `700 24px ${FONT}`;
  g.fillText(
    p.done
      ? "Đã kích hoạt · ai quét cũng thấy"
      : `Hoàn thiện ${Math.round((p.badges / total) * 100)}%`,
    W / 2,
    858,
  );
  g.fillStyle = "rgba(232,196,106,0.7)";
  g.font = `700 20px ${FONT}`;
  g.fillText("sản xuất bởi MHG", W / 2, 912);
}

/* ---------- cảnh nền: núi nhiều lớp, sương, trăng vàng, bệ đá trên đỉnh núi ---------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Đường sống núi (0..1 theo chiều cao, 0 = trên cùng), nhiều tầng nhiễu, kiểu núi đá vôi tranh thuỷ mặc. */
function ridgeLine(seed: number, n: number, base: number, amp: number) {
  const r = rng(seed);
  // nền đồi lượn sóng chậm + những khối núi đá vôi tròn đỉnh, vách đứng (Tràng An, Hạ Long)
  const waves = Array.from({ length: 2 }, (_, i) => ({
    f: (i + 1) * (0.9 + r() * 0.7),
    p: r() * Math.PI * 2,
    a: (amp * 0.35) / (i + 1),
  }));
  const towers = Array.from({ length: 7 }, () => ({
    c: r() * 1.1 - 0.05,
    h: amp * (0.6 + r() * 1.6),
    w: 0.025 + r() * 0.06,
  }));
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    let y = base + amp * 0.6;
    for (const w of waves) y -= Math.sin(x * w.f * Math.PI + w.p) * w.a;
    let tower = 0;
    for (const t of towers) {
      const d = (x - t.c) / t.w;
      tower = Math.max(tower, t.h * Math.exp(-Math.pow(Math.abs(d), 2.6)));
    }
    pts.push(y - tower + (r() - 0.5) * amp * 0.012);
  }
  return pts;
}

function mountainTexture(
  pts: number[],
  top: string,
  bottom: string,
  rim: string,
) {
  const W = 1024;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const minY = Math.min(...pts) * H;
  g.beginPath();
  g.moveTo(0, H);
  pts.forEach((y, i) => g.lineTo((i / (pts.length - 1)) * W, y * H));
  g.lineTo(W, H);
  g.closePath();
  const grad = g.createLinearGradient(0, minY, 0, H);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fill();
  // viền trăng chiếu trên sống núi
  g.beginPath();
  pts.forEach((y, i) =>
    i ? g.lineTo((i / (pts.length - 1)) * W, y * H) : g.moveTo(0, y * H),
  );
  g.strokeStyle = rim;
  g.lineWidth = 1.6;
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, outer);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mistTexture(seed: number) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  for (let i = 0; i < 70; i++) {
    const x = r() * 1024;
    const y = 40 + r() * 50;
    const rx = 60 + r() * 160;
    const grad = g.createRadialGradient(x, y, 0, x, y, rx);
    grad.addColorStop(0, "rgba(220,240,225,0.08)");
    grad.addColorStop(1, "rgba(220,240,225,0)");
    g.fillStyle = grad;
    g.fillRect(x - rx, y - rx, rx * 2, rx * 2);
  }
  // mờ dần lên trên và xuống dưới, không thành vệt kẻ ngang
  g.globalCompositeOperation = "destination-in";
  const fade = g.createLinearGradient(0, 0, 0, 128);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(0.5, "rgba(0,0,0,1)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 1024, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Đỉnh núi gần nhất: hai sườn đá dốc lên một mặt bằng ở giữa (nơi đặt bệ thẻ). */
const PEAK_TOP = 0.16;
const PEAK_HALF = 0.1;
function peakLine(n: number) {
  const r = rng(7);
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    const d = Math.abs(x - 0.5) - PEAK_HALF;
    let y = PEAK_TOP;
    if (d > 0) {
      y += Math.pow(d * 2.2, 1.25) * 0.9;
      y += Math.sin(x * 37 + 1.7) * 0.012 * (d * 8) + (r() - 0.5) * 0.018 * d * 6;
      y -= Math.pow(Math.max(0, Math.sin(x * 14.2)), 20) * 0.06;
    } else y += (r() - 0.5) * 0.004;
    pts.push(Math.min(0.98, y));
  }
  return pts;
}

const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutBack = (x: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

type Pose = { x: number; y: number; h: number };

export function createActivationScene(
  canvas: HTMLCanvasElement,
  {
    cardUrl,
    profile = false,
    environment = true,
  }: { cardUrl: string; profile?: boolean; environment?: boolean },
): ActivationScene {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    canvas,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 0, 6);
  const world = new THREE.Group();
  scene.add(world);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };
  const loader = new THREE.TextureLoader();
  const loadTex = (url: string) => {
    const t = keep(loader.load(url));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // --- chữ Danh Thiết nổi khối
  const logo = new THREE.Group();
  world.add(logo);
  const logoFade = { value: 1 };
  let logoFaceMat: THREE.MeshBasicMaterial;
  {
    const face = loadTex("/brand/danh-thiet-3d-mat.webp");
    const body = loadTex("/brand/danh-thiet-3d-than.webp");
    const quad = keep(new THREE.PlaneGeometry(1, 1 / LOGO_ASPECT));
    const level = new Float32Array(LOGO_LAYERS);
    for (let i = 0; i < LOGO_LAYERS; i++) level[i] = i / (LOGO_LAYERS - 1);
    quad.setAttribute("aL", new THREE.InstancedBufferAttribute(level, 1));
    const bodyMat = keep(
      new THREE.ShaderMaterial({
        fragmentShader: LOGO_BODY_FRAG,
        uniforms: { map: { value: body }, uFade: logoFade },
        vertexShader: LAYER_VERT,
      }),
    );
    const stack = new THREE.InstancedMesh(quad, bodyMat, LOGO_LAYERS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < LOGO_LAYERS; i++)
      stack.setMatrixAt(
        i,
        m.makeTranslation(0, 0, LOGO_DEPTH * (level[i] - 1)),
      );
    stack.instanceMatrix.needsUpdate = true;
    stack.frustumCulled = false;
    logo.add(stack);
    logoFaceMat = keep(
      new THREE.MeshBasicMaterial({
        depthWrite: false,
        map: face,
        toneMapped: false,
        transparent: true,
      }),
    );
    const faceMesh = new THREE.Mesh(quad, logoFaceMat);
    faceMesh.position.z = 0.001;
    faceMesh.renderOrder = 2;
    logo.add(faceMesh);
  }

  // --- tấm thẻ
  const card = new THREE.Group();
  const cardSpin = new THREE.Group(); // lớp trong: lật, quay, nảy; lớp ngoài: vị trí, cỡ
  card.add(cardSpin);
  world.add(card);
  const glow = { value: 0 };
  const tiltU = { value: new THREE.Vector2() };
  const cardUniforms = {
    map: { value: loadTex(cardUrl) },
    uAspect: { value: CARD_ASPECT },
    uFace: { value: 0 },
    uGlow: glow,
    uTilt: tiltU,
  };
  {
    const quad = keep(new THREE.PlaneGeometry(CARD_ASPECT, 1));
    const level = new Float32Array(CARD_LAYERS);
    for (let i = 0; i < CARD_LAYERS; i++) level[i] = i / (CARD_LAYERS - 1);
    quad.setAttribute("aL", new THREE.InstancedBufferAttribute(level, 1));
    const edgeMat = keep(
      new THREE.ShaderMaterial({
        fragmentShader: CARD_FRAG,
        side: THREE.DoubleSide,
        uniforms: { ...cardUniforms, uFace: { value: 0 } },
        vertexShader: LAYER_VERT,
      }),
    );
    const stack = new THREE.InstancedMesh(quad, edgeMat, CARD_LAYERS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < CARD_LAYERS; i++)
      stack.setMatrixAt(
        i,
        m.makeTranslation(0, 0, -CARD_DEPTH * (1 - level[i])),
      );
    stack.instanceMatrix.needsUpdate = true;
    stack.frustumCulled = false;
    cardSpin.add(stack);
    const one = new Float32Array([1]);
    const faceQuad = keep(new THREE.PlaneGeometry(CARD_ASPECT, 1));
    faceQuad.setAttribute("aL", new THREE.InstancedBufferAttribute(one, 1));
    const faceMat = keep(
      new THREE.ShaderMaterial({
        fragmentShader: CARD_FRAG,
        uniforms: { ...cardUniforms, uFace: { value: 1 } },
        vertexShader: LAYER_VERT,
      }),
    );
    const face = new THREE.InstancedMesh(faceQuad, faceMat, 1);
    face.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 0.001));
    face.frustumCulled = false;
    cardSpin.add(face);
  }

  // --- mặt sau: hồ sơ số
  let profileCtx: CanvasRenderingContext2D | null = null;
  let profileTex: THREE.CanvasTexture | null = null;
  if (profile) {
    const pc = document.createElement("canvas");
    pc.width = PROFILE_W;
    pc.height = PROFILE_H;
    profileCtx = pc.getContext("2d");
    profileTex = keep(new THREE.CanvasTexture(pc));
    profileTex.colorSpace = THREE.SRGBColorSpace;
    profileTex.anisotropy = 8;
    if (profileCtx)
      drawProfile(profileCtx, {
        badges: 0,
        done: false,
        email: "",
        name: "",
        phone: "",
        photo: null,
        total: 5,
      });
    const backQuad = keep(new THREE.PlaneGeometry(CARD_ASPECT, 1));
    backQuad.setAttribute(
      "aL",
      new THREE.InstancedBufferAttribute(new Float32Array([1]), 1),
    );
    const backMat = keep(
      new THREE.ShaderMaterial({
        fragmentShader: CARD_FRAG,
        uniforms: {
          ...cardUniforms,
          map: { value: profileTex },
          uFace: { value: 1 },
        },
        vertexShader: LAYER_VERT,
      }),
    );
    const back = new THREE.InstancedMesh(backQuad, backMat, 1);
    back.setMatrixAt(
      0,
      new THREE.Matrix4()
        .makeRotationY(Math.PI)
        .setPosition(0, 0, -CARD_DEPTH - 0.001),
    );
    back.frustumCulled = false;
    cardSpin.add(back);
  }

  // --- bụi sáng
  const COUNT = 420;
  const pos = new Float32Array(COUNT * 3);
  const baseZ = new Float32Array(COUNT);
  const col = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  const vx = new Float32Array(COUNT);
  const vy = new Float32Array(COUNT);
  const palette = [
    new THREE.Color("#f3d27a"),
    new THREE.Color("#9fe0a8"),
    new THREE.Color("#ffffff"),
    new THREE.Color("#ffb46b"),
  ];
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 7;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 9;
    baseZ[i] = -Math.random() * 4.4 + 0.6;
    pos[i * 3 + 2] = baseZ[i];
    const c = palette[i % palette.length];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    speed[i] = 0.05 + Math.random() * 0.18;
  }
  const pGeo = keep(new THREE.BufferGeometry());
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const pMat = keep(
    new THREE.PointsMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: keep(spriteTexture()),
      opacity: 0.85,
      size: 0.07,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true,
    }),
  );
  const dust = new THREE.Points(pGeo, pMat);
  scene.add(dust);

  // --- cảnh nền có chiều sâu: trăng vàng, bốn lớp núi xa dần trong sương, đỉnh núi gần có bệ đá đỡ thẻ
  type Layer = {
    mesh: THREE.Mesh;
    z: number;
    ridge: number;
    near: number;
    baseY: number;
    h: number;
  };
  const layers: Layer[] = [];
  const mists: { mesh: THREE.Mesh; tex: THREE.Texture; z: number; ridge: number; speed: number; baseY: number }[] = [];
  let moon: THREE.Sprite | null = null;
  const stand = new THREE.Group();
  const standMats: THREE.Material[] = [];
  let peak: THREE.Mesh | null = null;
  let peakMat: THREE.MeshBasicMaterial | null = null;
  let beam: THREE.Mesh | null = null;
  let beamMat: THREE.MeshBasicMaterial | null = null;
  if (environment) {
    const plane = keep(new THREE.PlaneGeometry(1, 1));
    moon = new THREE.Sprite(
      keep(
        new THREE.SpriteMaterial({
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          map: keep(glowTexture("rgba(255,236,180,0.95)", "rgba(243,196,106,0.28)")),
          transparent: true,
        }),
      ),
    );
    moon.position.z = -30;
    moon.renderOrder = -10;
    scene.add(moon);
    const specs = [
      { z: -24, ridge: 0.4, seed: 11, amp: 0.1, top: "rgba(92,132,108,0.95)", bottom: "rgba(30,64,46,0.1)", rim: "rgba(255,228,160,0.35)" },
      { z: -16, ridge: 0.47, seed: 23, amp: 0.12, top: "rgba(52,94,72,0.97)", bottom: "rgba(16,42,28,0.25)", rim: "rgba(255,228,160,0.3)" },
      { z: -9.5, ridge: 0.55, seed: 37, amp: 0.13, top: "rgba(28,62,44,1)", bottom: "rgba(10,30,19,0.6)", rim: "rgba(255,228,160,0.28)" },
      { z: -4.5, ridge: 0.63, seed: 53, amp: 0.11, top: "rgba(15,38,26,1)", bottom: "rgba(6,20,12,0.95)", rim: "rgba(255,228,160,0.25)" },
    ];
    specs.forEach((s, i) => {
      const mat = keep(
        new THREE.MeshBasicMaterial({
          depthWrite: false,
          map: keep(mountainTexture(ridgeLine(s.seed, 256, 0.3, s.amp), s.top, s.bottom, s.rim)),
          toneMapped: false,
          transparent: true,
        }),
      );
      const mesh = new THREE.Mesh(plane, mat);
      mesh.position.z = s.z;
      mesh.renderOrder = -9 + i * 2;
      scene.add(mesh);
      layers.push({ baseY: 0, h: 1, mesh, near: i / (specs.length - 1), ridge: s.ridge, z: s.z });
      if (i < 3) {
        const tex = keep(mistTexture(s.seed + 5));
        const m = new THREE.Mesh(
          plane,
          keep(new THREE.MeshBasicMaterial({ depthWrite: false, map: tex, opacity: 0.55, toneMapped: false, transparent: true })),
        );
        m.position.z = s.z + 0.5;
        m.renderOrder = -8 + i * 2;
        scene.add(m);
        mists.push({ baseY: 0, mesh: m, ridge: s.ridge + 0.06, speed: 0.004 + i * 0.003, tex, z: s.z + 0.5 });
      }
    });

    // đỉnh núi gần: mặt bằng ở giữa đỡ bệ thẻ
    peakMat = keep(
      new THREE.MeshBasicMaterial({
        depthWrite: false,
        map: keep(mountainTexture(peakLine(400), "rgba(22,48,33,1)", "rgba(6,18,11,1)", "rgba(255,224,150,0.55)")),
        toneMapped: false,
        transparent: true,
      }),
    );
    peak = new THREE.Mesh(plane, peakMat);
    peak.position.z = -0.8;
    peak.renderOrder = 0;
    scene.add(peak);

    // vệt sáng rọi từ trên xuống thẻ
    const bc = document.createElement("canvas");
    bc.width = 128;
    bc.height = 256;
    const bg = bc.getContext("2d")!;
    const vg = bg.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, "rgba(255,232,170,0)");
    vg.addColorStop(0.55, "rgba(255,232,170,0.16)");
    vg.addColorStop(1, "rgba(255,232,170,0.30)");
    bg.fillStyle = vg;
    bg.beginPath();
    bg.moveTo(52, 0);
    bg.lineTo(76, 0);
    bg.lineTo(128, 256);
    bg.lineTo(0, 256);
    bg.closePath();
    bg.fill();
    const beamTex = keep(new THREE.CanvasTexture(bc));
    beamTex.colorSpace = THREE.SRGBColorSpace;
    beamMat = keep(
      new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, depthWrite: false, map: beamTex, toneMapped: false, transparent: true }),
    );
    beam = new THREE.Mesh(plane, beamMat);
    beam.position.z = -0.4;
    beam.renderOrder = 1;
    scene.add(beam);

    // bệ đá xanh ngọc, viền vàng trên và dưới, mặt bệ có vầng sáng
    scene.add(new THREE.HemisphereLight("#d9efd9", "#0a140d", 1.1));
    const key = new THREE.DirectionalLight("#ffe2a8", 2.2);
    key.position.set(1.5, 4, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight("#9fe0a8", 0.6);
    fill.position.set(-3, 1, 2);
    scene.add(fill);
    const stone = keep(
      new THREE.MeshStandardMaterial({ color: "#1d4431", metalness: 0.15, roughness: 0.42, transparent: true }),
    );
    const gold = keep(
      new THREE.MeshStandardMaterial({ color: "#e8c46a", emissive: "#6b4f14", metalness: 0.75, roughness: 0.28, transparent: true }),
    );
    const body = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.56, 0.3, 72)), stone);
    const step = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.62, 0.66, 0.07, 72)), stone);
    step.position.y = -0.185;
    const rimTop = new THREE.Mesh(keep(new THREE.TorusGeometry(0.5, 0.016, 12, 120)), gold);
    rimTop.rotation.x = Math.PI / 2;
    rimTop.position.y = 0.15;
    const rimLow = new THREE.Mesh(keep(new THREE.TorusGeometry(0.62, 0.014, 12, 120)), gold);
    rimLow.rotation.x = Math.PI / 2;
    rimLow.position.y = -0.15;
    const poolMat = keep(
      new THREE.MeshBasicMaterial({
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        map: keep(glowTexture("rgba(255,230,160,0.9)", "rgba(243,196,106,0.25)")),
        toneMapped: false,
        transparent: true,
      }),
    );
    const pool = new THREE.Mesh(keep(new THREE.CircleGeometry(0.5, 64)), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.152;
    stand.add(step, body, rimTop, rimLow, pool);
    standMats.push(stone, gold, poolMat);
    stand.rotation.x = 0.36;
    world.add(stand);
  }

  // --- bố cục theo khung: ba tư thế của thẻ (màn đầu, phóng to, xem trước khi điền)
  let portrait = true;
  let viewW = 1;
  let viewH = 1;
  const poses: [Pose, Pose, Pose] = [
    { h: 1, x: 0, y: 0 },
    { h: 1, x: 0, y: 0 },
    { h: 1, x: 0, y: 0 },
  ];
  const logoBase = { s: 1, x: 0, y: 0 };
  function layout() {
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    portrait = w / h < 1;
    viewH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    viewW = viewH * camera.aspect;
    if (portrait) {
      // Phần dưới màn hình dành cho chữ và nút (trang đo và ghi vào data-reserve), cảnh 3D nằm gọn phía trên.
      const reserve = Math.min(0.7, Number(canvas.dataset.reserve || 0) / h);
      const usable = 1 - reserve;
      const lw = Math.min(viewW * 0.84, viewH * 0.62);
      const logoFrac = lw / LOGO_ASPECT / viewH;
      const fLogo = 0.05 + logoFrac / 2;
      logoBase.s = lw;
      logoBase.x = 0;
      logoBase.y = (0.5 - fLogo) * viewH;
      const fTop = fLogo + logoFrac / 2 + 0.035;
      const fBot = usable - 0.03;
      // có bệ đá thì chừa thêm chỗ cho bệ dưới chân thẻ (khoảng 0,34 chiều cao thẻ)
      const room = environment ? 1.36 : 1;
      const cardH = Math.max(
        viewH * 0.12,
        Math.min(
          ((fBot - fTop) * viewH) / room,
          (viewW * 0.56) / CARD_ASPECT,
          viewH * 0.32,
        ),
      );
      const fCard = environment
        ? fTop + cardH / viewH / 2 + 0.012
        : (fTop + fBot) / 2;
      poses[0] = { h: cardH, x: 0, y: (0.5 - fCard) * viewH };
      const zoomH = Math.min(viewH * 0.6, (viewW * 0.8) / CARD_ASPECT);
      poses[1] = { h: zoomH, x: 0, y: viewH * 0.07 };
      // trang kích hoạt: thẻ nằm trong 40% trên của màn hình, khung các bước ở dưới
      const formH = Math.min(viewH * 0.34, (viewW * 0.62) / CARD_ASPECT);
      poses[2] = { h: formH, x: 0, y: (0.5 - 0.215) * viewH };
    } else {
      const lw = Math.min(viewW * 0.42, viewH * 0.95);
      logoBase.s = lw;
      logoBase.x = -viewW * 0.2;
      logoBase.y = viewH * 0.06;
      poses[0] = environment
        ? { h: viewH * 0.5, x: viewW * 0.22, y: viewH * 0.08 }
        : { h: viewH * 0.62, x: viewW * 0.22, y: -viewH * 0.02 };
      poses[1] = { h: viewH * 0.74, x: viewW * 0.2, y: 0 };
      poses[2] = { h: viewH * 0.7, x: -viewW * 0.22, y: 0 };
    }
    // cảnh nền: mỗi lớp phủ rộng hơn khung nhìn ở đúng độ sâu của nó, sống núi đặt ở tỉ lệ màn hình đã chọn
    const depth = (z: number) => (camera.position.z - z) / camera.position.z;
    for (const l of layers) {
      const k = depth(l.z);
      const w = viewW * k * 1.7;
      const h = Math.max(w * 0.5, viewH * k * 0.75);
      l.mesh.scale.set(w, h, 1);
      l.h = h;
      // đường sống núi trong ảnh nằm khoảng 0,3 tính từ trên xuống
      l.baseY = (0.5 - (portrait ? l.ridge : l.ridge + 0.04)) * viewH * k - h * 0.2;
    }
    for (const m of mists) {
      const k = depth(m.z);
      const w = viewW * k * 1.7;
      const h = viewH * k * 0.22;
      m.mesh.scale.set(w, h, 1);
      m.baseY = (0.5 - m.ridge) * viewH * k;
    }
    if (moon) {
      const k = depth(moon.position.z);
      const s = viewH * k * (portrait ? 0.42 : 0.55);
      moon.scale.set(s, s, 1);
      moon.position.x = viewW * k * (portrait ? 0.22 : 0.05);
      moon.position.y = viewH * k * (portrait ? 0.27 : 0.22);
    }
  }
  layout();
  const ro = new ResizeObserver(layout);
  if (canvas.parentElement) ro.observe(canvas.parentElement);

  // --- chuột (máy tính)
  const mouse = { x: 0, y: 0, at: -1e9 };
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    mouse.x = clamp((e.clientX / window.innerWidth) * 2 - 1);
    mouse.y = clamp(-((e.clientY / window.innerHeight) * 2 - 1));
    mouse.at = performance.now();
  };
  window.addEventListener("pointermove", onPointer, { passive: true });

  // --- vòng vẽ
  const clock = new THREE.Clock();
  let raf = 0;
  let paused = false;
  let launchAt = -1;
  let pulseAt = -1;
  let pulseK = 0;
  let celebrateAt = -1;
  let stageTarget = 0;
  let stage = 0;
  let stageVel = 0;
  let dragSpin = 0;
  let dragVel = 0;
  let lastDrag = 0;
  let lastActive = 0;
  let hopAt = -1;
  const smooth = { x: 0, y: 0 };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onVisibility = () => {
    if (!document.hidden) clock.getDelta();
  };
  document.addEventListener("visibilitychange", onVisibility);

  function frame() {
    raf = requestAnimationFrame(frame);
    if (paused || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const now = performance.now();

    // nguồn nghiêng: cảm biến > chuột > tự đung đưa
    let tx: number;
    let ty: number;
    if (now - tilt.at < 900) {
      tx = tilt.x;
      ty = tilt.y;
    } else if (now - mouse.at < 2500) {
      tx = mouse.x;
      ty = mouse.y;
    } else {
      tx = Math.sin(t * 0.52) * 0.35 + Math.sin(t * 0.21 + 1.3) * 0.15;
      ty = Math.sin(t * 0.37 + 0.7) * 0.18;
    }
    if (reduced) tx = ty = 0;
    const k = 1 - Math.exp(-dt * 5);
    smooth.x += (tx - smooth.x) * k;
    smooth.y += (ty - smooth.y) * k;
    tiltU.value.set(smooth.x, smooth.y);
    // máy quay nhích theo tay, luôn nhìn về thẻ: núi xa trôi chậm, núi gần trôi nhanh, ra chiều sâu thật
    if (environment) {
      camera.position.x = smooth.x * 0.45;
      camera.position.y = smooth.y * 0.28;
      camera.lookAt(0, 0, 0);
    }

    // vuốt ngang: quay thẻ có quán tính rồi tự về
    const dragDelta = tilt.drag - lastDrag;
    lastDrag = tilt.drag;
    dragVel = dragVel * Math.exp(-dt * 3) + dragDelta * 5.5;
    dragSpin += dragVel * dt * 8;
    dragSpin *= Math.exp(-dt * (Math.abs(dragVel) > 0.05 ? 0.2 : 1.8));
    if (Math.abs(dragDelta) > 0 || now - mouse.at < 100) lastActive = t;

    // theo cuộn: lò xo mềm, ghi tốc độ để bụi lao nhanh hơn khi cuộn mạnh
    const prevStage = stage;
    stage += (stageTarget - stage) * (1 - Math.exp(-dt * 7));
    stageVel = Math.abs(stage - prevStage) / Math.max(dt, 1e-3);
    if (stageVel > 0.05) lastActive = t;

    // chữ: bay tới lúc vào trang, bay vụt lên khi cuộn phóng vào thẻ
    const enter = easeOutBack(Math.min(1, t / 1.3));
    const away = smooth01(0, 0.5, stage);
    logo.visible = away < 0.99;
    logoFade.value = 1 - away;
    logoFaceMat.opacity = 1 - away;
    logo.scale.setScalar(logoBase.s * (1 + away * 0.5));
    logo.position.set(
      logoBase.x,
      logoBase.y + away * viewH * 0.55,
      0.2 - (1 - enter) * 4 + away * 1.2,
    );
    logo.rotation.y = smooth.x * 0.42 + (1 - enter) * 0.9;
    logo.rotation.x = -smooth.y * 0.25 - away * 0.5;

    // thẻ: nội suy giữa ba tư thế
    const a = smooth01(0, 1, Math.min(stage, 1));
    const b = smooth01(1, 2, Math.max(stage, 1));
    const [p0, p1, p2] = poses;
    let pose: Pose = {
      h: lerp(p0.h, p1.h, a),
      x: lerp(p0.x, p1.x, a),
      y: lerp(p0.y, p1.y, a),
    };
    if (stage > 1)
      pose = { h: lerp(p1.h, p2.h, b), x: lerp(p1.x, p2.x, b), y: lerp(p1.y, p2.y, b) };

    let spin = 0;
    let lift = 0;
    if (launchAt >= 0) {
      const p = Math.min(1, (t - launchAt) / 1.25);
      spin = (1 - Math.pow(1 - p, 3)) * Math.PI * 2;
      lift = Math.sin(p * Math.PI) * 0.6;
      if (p >= 1) launchAt = -1;
    }
    if (celebrateAt >= 0) {
      const p = Math.min(1, (t - celebrateAt) / 2.2);
      spin += (1 - Math.pow(1 - p, 4)) * Math.PI * 4;
      lift += Math.sin(p * Math.PI) * 0.8;
      glow.value = Math.max(glow.value, 1 - p);
      if (p >= 1) celebrateAt = -1;
    }
    // không ai đụng vào một lúc ở màn đầu: thẻ nhún nhẹ một cái để mời
    if (stage < 0.2 && t - lastActive > 7 && hopAt < 0 && !reduced) hopAt = t;
    let hop = 0;
    if (hopAt >= 0) {
      const p = Math.min(1, (t - hopAt) / 0.9);
      hop = Math.sin(p * Math.PI);
      if (p >= 1) {
        hopAt = -1;
        lastActive = t;
      }
    }
    let bump = 0;
    if (pulseAt >= 0) {
      const p = Math.min(1, (t - pulseAt) / 0.7);
      bump = Math.sin(p * Math.PI * 2.5) * (1 - p) * pulseK;
      glow.value = Math.max(glow.value, (1 - p) * pulseK);
      if (p >= 1) pulseAt = -1;
    } else if (celebrateAt < 0) glow.value *= Math.exp(-dt * 4);

    const cardEnter = easeOutBack(Math.min(1, Math.max(0, (t - 0.25) / 1.2)));
    card.scale.setScalar(pose.h * (1 + bump * 0.07 + hop * 0.04));
    card.position.set(
      pose.x,
      pose.y - (1 - cardEnter) * 3 + Math.sin(t * 1.1) * 0.04 + lift * 0.3 + hop * 0.08,
      lift,
    );
    // lật sang mặt hồ sơ khi đã phóng vào gần
    const flip = profile ? smooth01(0.45, 0.95, stage) * Math.PI : 0;
    const look = stage > 0.3 ? 1 - smooth01(0.3, 0.6, stage) * 0.55 : 1;
    cardSpin.rotation.y = smooth.x * 0.55 * look + spin + flip + dragSpin + hop * 0.25;
    cardSpin.rotation.x = -smooth.y * 0.35 * look + Math.sin(t * 0.9) * 0.03;
    cardSpin.rotation.z =
      (portrait ? Math.sin(t * 0.6) * 0.02 : -0.06 * (1 - a)) + bump * 0.05;

    // bụi: trôi lên; khi cuộn thì lao về phía người xem; khi ăn mừng thì nổ tung
    const boost = launchAt >= 0 ? 6 : 1;
    const fly = stage * 2.6;
    const rush = Math.min(4, stageVel * 2.2);
    const arr = pGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] += (speed[i] * boost + vy[i]) * dt;
      arr[i * 3] += Math.sin(t * 0.5 + i) * 0.0015 + vx[i] * dt;
      vx[i] *= Math.exp(-dt * 1.4);
      vy[i] *= Math.exp(-dt * 1.4);
      baseZ[i] += rush * dt * (0.6 + speed[i] * 3);
      let z = baseZ[i] + fly;
      z = ((((z + 4) % 7.6) + 7.6) % 7.6) - 4;
      arr[i * 3 + 2] = z;
      if (arr[i * 3 + 1] > 4.6) arr[i * 3 + 1] = -4.6;
      if (arr[i * 3 + 1] < -4.6) arr[i * 3 + 1] = 4.6;
    }
    pGeo.attributes.position.needsUpdate = true;
    dust.rotation.y = smooth.x * 0.12;
    dust.rotation.x = -smooth.y * 0.08;
    if (environment) {
      // cuộn: bay qua núi, lớp gần tụt nhanh, lớp xa tụt chậm
      const dive = smooth01(0, 1.2, stage);
      const depth = (z: number) => (camera.position.z - z) / camera.position.z;
      for (const l of layers) {
        const k = depth(l.z);
        l.mesh.position.y = l.baseY - dive * viewH * k * (0.08 + 0.42 * l.near);
        l.mesh.position.x = p0.x * 0.15;
      }
      for (const m of mists) {
        m.tex.offset.x = (t * m.speed) % 1;
        m.mesh.position.y = m.baseY - dive * viewH * depth(m.z) * 0.2;
      }
      if (moon) moon.material.opacity = 1 - dive * 0.4;
      // bệ đá đứng dưới chân thẻ ở màn đầu, cuộn thì rơi xuống và mờ đi
      const drop = smooth01(0, 0.45, stage);
      const fade = 1 - smooth01(0.08, 0.42, stage);
      const sH = p0.h;
      const standY = p0.y - (1 - cardEnter) * 3 - sH * 0.5 - sH * 0.16 - drop * viewH * 0.5;
      stand.visible = fade > 0.01;
      stand.scale.setScalar(sH * 0.95);
      stand.position.set(p0.x, standY, -0.05);
      for (const m of standMats) m.opacity = fade;
      if (peak && peakMat) {
        const k = depth(peak.position.z);
        const w = (sH * 0.95 * 0.62 * 2 * 1.08 * k) / (PEAK_HALF * 2);
        const h = w * 0.5;
        peak.scale.set(w, h, 1);
        const flatY = (standY - sH * 0.95 * 0.2) * k;
        peak.position.set(p0.x * k, flatY - h * 0.5 + h * PEAK_TOP, -0.8);
        peakMat.opacity = Math.max(0, 1 - smooth01(0.15, 0.6, stage));
        peak.visible = peakMat.opacity > 0.01;
      }
      if (beam && beamMat) {
        beam.scale.set(sH * 1.5, viewH * 0.9, 1);
        beam.position.set(p0.x, standY + viewH * 0.45, -0.4);
        beamMat.opacity = fade * (0.75 + Math.sin(t * 1.3) * 0.08);
        beam.visible = fade > 0.01;
      }
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function burst(power: number) {
    const cx = card.position.x;
    const cy = card.position.y;
    for (let i = 0; i < COUNT; i++) {
      const dx = pos[i * 3] - cx;
      const dy = pos[i * 3 + 1] - cy;
      const d = Math.hypot(dx, dy) + 0.3;
      const f = (power * (0.6 + Math.random())) / d;
      vx[i] += (dx / d) * f;
      vy[i] += (dy / d) * f + power * 0.3;
    }
  }

  return {
    launch() {
      launchAt = clock.elapsedTime;
      burst(0.6);
    },
    setStage(s) {
      stageTarget = clamp(s, 0, 2);
    },
    setProfile(p) {
      if (!profileCtx || !profileTex) return;
      drawProfile(profileCtx, p);
      profileTex.needsUpdate = true;
    },
    pulse(strength = 1) {
      pulseAt = clock.elapsedTime;
      pulseK = clamp(strength, 0, 1);
      if (strength >= 0.6) burst(0.5 * strength);
    },
    celebrate() {
      celebrateAt = clock.elapsedTime;
      burst(2.2);
    },
    setPaused(p) {
      paused = p;
      if (!p) clock.getDelta();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
