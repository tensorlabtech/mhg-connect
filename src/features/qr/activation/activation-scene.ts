import * as THREE from "three";

/*
  Cảnh 3D trang kích hoạt Danh Thiết (Three.js, không thư viện phụ):
  - Chữ "Danh Thiết" nổi khối: mặt là đúng logo, thân là chồng lớp mỏng cắt theo đường viền logo (cách làm
    giống logo 3D trang chủ Lộc Lá), nên nhìn nghiêng vẫn thấy dày như chữ đúc.
  - Tấm thẻ khách đang cầm: bo góc 4 mm, có độ dày, có vệt sáng chạy theo góc nghiêng.
  - Bụi sáng vàng, xanh trôi nhẹ phía sau.
  - Điện thoại: nghiêng máy là cảnh nghiêng theo (iPhone hỏi quyền một lần khi bấm nút). Máy tính: theo chuột.
    Khi chưa có cảm biến thì cảnh tự đung đưa nhẹ.
*/

export type ActivationScene = {
  /** Thẻ xoay một vòng bay lên, bụi sáng bung ra — gọi cùng lúc phát tiếng "vút". */
  launch: () => void;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
};

const LOGO_ASPECT = 1400 / 355;
const LOGO_LAYERS = 40;
const LOGO_DEPTH = 0.07;
const CARD_ASPECT = 54 / 86;
const CARD_LAYERS = 10;
const CARD_DEPTH = 0.035;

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
varying vec2 vUv;
varying float vL;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;
  gl_FragColor = vec4(c.rgb * mix(0.55, 1.25, vL * vL), 1.0);
  #include <colorspace_fragment>
}`;
const CARD_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uFace;
uniform float uAspect;
uniform vec2 uTilt;
varying vec2 vUv;
varying float vL;
float rounded(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
  float r = 0.047;
  vec2 b = vec2(uAspect, 1.0) * 0.5 - r;
  return length(max(abs(p) - b, 0.0)) - r;
}
void main() {
  if (rounded(vUv) > 0.0) discard;
  vec3 col;
  if (uFace > 0.5) {
    col = texture2D(map, vUv).rgb;
    float band = smoothstep(0.16, 0.0, abs((vUv.x + vUv.y * 0.55) - (0.75 + uTilt.x * 0.9 - uTilt.y * 0.5)));
    col += vec3(1.0, 0.97, 0.9) * band * 0.22;
  } else {
    col = vec3(0.93, 0.9, 0.83) * mix(0.45, 0.85, vL);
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

const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const easeOutBack = (x: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export function createActivationScene(
  canvas: HTMLCanvasElement,
  { cardUrl }: { cardUrl: string },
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
        uniforms: { map: { value: body } },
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
    const faceMat = keep(
      new THREE.MeshBasicMaterial({
        depthWrite: false,
        map: face,
        toneMapped: false,
        transparent: true,
      }),
    );
    const faceMesh = new THREE.Mesh(quad, faceMat);
    faceMesh.position.z = 0.001;
    faceMesh.renderOrder = 2;
    logo.add(faceMesh);
  }

  // --- tấm thẻ
  const card = new THREE.Group();
  world.add(card);
  const cardUniforms = {
    map: { value: loadTex(cardUrl) },
    uAspect: { value: CARD_ASPECT },
    uFace: { value: 0 },
    uTilt: { value: new THREE.Vector2() },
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
    card.add(stack);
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
    card.add(face);
  }

  // --- bụi sáng
  const COUNT = 360;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  const palette = [
    new THREE.Color("#f3d27a"),
    new THREE.Color("#9fe0a8"),
    new THREE.Color("#ffffff"),
    new THREE.Color("#ffb46b"),
  ];
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 7;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 9;
    pos[i * 3 + 2] = -Math.random() * 4 + 0.6;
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

  // --- bố cục theo khung
  let portrait = true;
  function layout() {
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    portrait = w / h < 1;
    const viewH =
      2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const viewW = viewH * camera.aspect;
    if (portrait) {
      // Phần dưới màn hình dành cho chữ và nút (trang đo và ghi vào data-reserve), cảnh 3D nằm gọn phía trên.
      const reserve = Math.min(0.7, Number(canvas.dataset.reserve || 0) / h);
      const usable = 1 - reserve;
      const lw = Math.min(viewW * 0.84, viewH * 0.62);
      const logoFrac = lw / LOGO_ASPECT / viewH;
      const fLogo = 0.05 + logoFrac / 2;
      logo.scale.setScalar(lw);
      logo.position.set(0, (0.5 - fLogo) * viewH, 0.2);
      const fTop = fLogo + logoFrac / 2 + 0.035;
      const fBot = usable - 0.03;
      const cardH = Math.max(
        viewH * 0.12,
        Math.min(
          (fBot - fTop) * viewH,
          (viewW * 0.56) / CARD_ASPECT,
          viewH * 0.32,
        ),
      );
      card.scale.setScalar(cardH);
      card.position.set(0, (0.5 - (fTop + fBot) / 2) * viewH, 0);
      card.userData.baseY = card.position.y;
    } else {
      const lw = Math.min(viewW * 0.42, viewH * 0.95);
      logo.scale.setScalar(lw);
      logo.position.set(-viewW * 0.2, viewH * 0.06, 0.2);
      card.scale.setScalar(viewH * 0.62);
      card.position.set(viewW * 0.22, -viewH * 0.02, 0);
      card.userData.baseY = card.position.y;
    }
  }
  layout();
  const ro = new ResizeObserver(layout);
  if (canvas.parentElement) ro.observe(canvas.parentElement);

  // --- điều khiển nghiêng
  const tilt = { x: 0, y: 0 };
  let pointerAt = -1e9;
  let sensorAt = -1e9;
  let rest: { x: number; y: number } | null = null;
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    tilt.x = clamp((e.clientX / window.innerWidth) * 2 - 1);
    tilt.y = clamp(-((e.clientY / window.innerHeight) * 2 - 1));
    pointerAt = performance.now();
  };
  const onOrientation = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    const x = e.gamma;
    const y = e.beta;
    rest ??= { x, y };
    rest.x += (x - rest.x) * 0.004;
    rest.y += (y - rest.y) * 0.004;
    tilt.x = clamp((x - rest.x) / 22);
    tilt.y = clamp(-(y - rest.y) / 22);
    sensorAt = performance.now();
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("deviceorientation", onOrientation, {
    passive: true,
  });

  // --- vòng vẽ
  const clock = new THREE.Clock();
  let raf = 0;
  let paused = false;
  let launchAt = -1;
  const smooth = { x: 0, y: 0 };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function frame() {
    raf = requestAnimationFrame(frame);
    if (paused) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const now = performance.now();
    let tx = tilt.x;
    let ty = tilt.y;
    if (now - sensorAt > 900 && now - pointerAt > 2500) {
      tx = Math.sin(t * 0.52) * 0.35 + Math.sin(t * 0.21 + 1.3) * 0.15;
      ty = Math.sin(t * 0.37 + 0.7) * 0.18;
    }
    if (reduced) tx = ty = 0;
    const k = 1 - Math.exp(-dt * 5);
    smooth.x += (tx - smooth.x) * k;
    smooth.y += (ty - smooth.y) * k;
    cardUniforms.uTilt.value.set(smooth.x, smooth.y);

    // vào cảnh: chữ bay từ xa tới, thẻ trồi lên
    const enter = Math.min(1, t / 1.3);
    const e = easeOutBack(enter);
    logo.rotation.y = smooth.x * 0.42 + (1 - e) * 0.9;
    logo.rotation.x = -smooth.y * 0.25;
    logo.position.z = 0.2 - (1 - e) * 4;

    let spin = 0;
    let lift = 0;
    if (launchAt >= 0) {
      const p = Math.min(1, (t - launchAt) / 1.25);
      const s = 1 - Math.pow(1 - p, 3);
      spin = s * Math.PI * 2;
      lift = Math.sin(p * Math.PI) * 0.6;
      if (p >= 1) launchAt = -1;
    }
    const cardEnter = easeOutBack(Math.min(1, Math.max(0, (t - 0.25) / 1.2)));
    card.rotation.y = smooth.x * 0.55 + spin;
    card.rotation.x = -smooth.y * 0.35 + Math.sin(t * 0.9) * 0.03;
    card.rotation.z = portrait ? Math.sin(t * 0.6) * 0.02 : -0.06;
    const baseY = card.userData.baseY as number;
    card.position.y =
      baseY - (1 - cardEnter) * 3 + Math.sin(t * 1.1) * 0.04 + lift * 0.3;
    card.position.z = lift;

    const boost = launchAt >= 0 ? 6 : 1;
    const arr = pGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] += speed[i] * dt * boost;
      arr[i * 3] += Math.sin(t * 0.5 + i) * 0.0015;
      if (arr[i * 3 + 1] > 4.6) arr[i * 3 + 1] = -4.6;
    }
    pGeo.attributes.position.needsUpdate = true;
    dust.rotation.y = smooth.x * 0.12;
    dust.rotation.x = -smooth.y * 0.08;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    launch() {
      launchAt = clock.elapsedTime;
    },
    setPaused(p) {
      paused = p;
      if (!p) clock.getDelta();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onOrientation);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
