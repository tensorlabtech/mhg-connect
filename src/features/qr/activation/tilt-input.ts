/*
  Nghiêng theo tay cho mọi cảnh 3D Danh Thiết (trang chủ, trang kích hoạt).

  - Android, máy tính bảng Android: trình duyệt gửi cảm biến không cần hỏi, nên nghe ngay khi trang mở.
  - iPhone, iPad (Safari 13+): Apple chỉ cho trang xin quyền "chuyển động và hướng" bên trong một lần chạm
    (https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static),
    không xin được lúc trang vừa mở. Vì thế lần chạm ĐẦU TIÊN vào bất kỳ đâu trên trang là lúc hỏi; khách trả
    lời một lần thì nhớ trên máy (localStorage), đã từ chối thì không bao giờ hỏi lại.
  - Trong lúc chưa có cảm biến: vuốt ngang xoay thẻ, cuộn trang làm cảnh ngả theo; không chạm gì thì cảnh tự
    đung đưa nhẹ (do từng cảnh tự lo).
*/

export type TiltStatus = "idle" | "needs-tap" | "on" | "denied" | "unsupported";

export const tilt = {
  /** Góc nghiêng so với cách đang cầm máy, -1..1 mỗi trục. */
  x: 0,
  y: 0,
  /** Thời điểm nhận sự kiện cảm biến gần nhất (performance.now). */
  at: -1e9,
  /** Lượng vuốt ngang cộng dồn (đơn vị: một chiều rộng màn hình), cảnh đọc rồi tự giảm dần. */
  drag: 0,
  /** Thời điểm chạm, vuốt gần nhất. */
  touchAt: -1e9,
};

type OrientationPermission = {
  requestPermission?: () => Promise<"granted" | "denied" | "default">;
};

const KEY = "danh-thiet-nghieng";
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
let status: TiltStatus = "idle";
const listeners = new Set<(s: TiltStatus) => void>();
let rest: { x: number; y: number } | null = null;
let started = false;

function setStatus(s: TiltStatus) {
  if (status === s) return;
  status = s;
  for (const fn of listeners) fn(s);
}

function remembered(): "granted" | "denied" | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}
function remember(v: "granted" | "denied") {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // trình duyệt chặn bộ nhớ: lần sau hỏi lại, không sao
  }
}

function screenAngle() {
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return screen.orientation?.angle ?? legacy ?? 0;
}

function onOrientation(e: DeviceOrientationEvent) {
  if (e.beta == null || e.gamma == null) return;
  let x = e.gamma;
  let y = e.beta;
  const a = screenAngle();
  if (a === 90) [x, y] = [e.beta, -e.gamma];
  else if (a === -90 || a === 270) [x, y] = [-e.beta, e.gamma];
  // Tư thế cầm máy thoải mái nào cũng thành "giữa": điểm nghỉ trôi chậm theo tay.
  rest ??= { x, y };
  rest.x += (x - rest.x) * 0.004;
  rest.y += (y - rest.y) * 0.004;
  tilt.x = clamp((x - rest.x) / 20);
  tilt.y = clamp(-(y - rest.y) / 20);
  tilt.at = performance.now();
  if (status !== "on") {
    setStatus("on");
    remember("granted");
  }
}

function listen() {
  window.addEventListener("deviceorientation", onOrientation, {
    passive: true,
  });
}

function needsPermission() {
  return (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof (DeviceOrientationEvent as unknown as OrientationPermission)
      .requestPermission === "function"
  );
}

/** Gọi trong một lần chạm. "retry": Safari không tính lần chạm này (vd. hết một cú cuộn), chờ lần sau. */
async function askNow(): Promise<"granted" | "denied" | "retry"> {
  const api = DeviceOrientationEvent as unknown as OrientationPermission;
  try {
    const answer = await api.requestPermission!();
    if (answer === "granted") {
      remember("granted");
      listen();
      setStatus("on");
      return "granted";
    }
    remember("denied");
    setStatus("denied");
    return "denied";
  } catch {
    return "retry";
  }
}

/**
 * Bắt đầu nghe nghiêng và vuốt. Gọi một lần khi trang mở; gọi lại nhiều lần cũng không sao.
 * Trả về hàm huỷ đăng ký theo dõi trạng thái.
 */
export function startTilt(onStatus?: (s: TiltStatus) => void) {
  if (onStatus) {
    listeners.add(onStatus);
    onStatus(status);
  }
  const unsubscribe = () => {
    if (onStatus) listeners.delete(onStatus);
  };
  if (started || typeof window === "undefined") return unsubscribe;
  started = true;

  // Vuốt ngang xoay thẻ (mọi máy), kể cả trước khi có cảm biến.
  let last: { x: number; y: number } | null = null;
  window.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      last = t ? { x: t.clientX, y: t.clientY } : null;
      tilt.touchAt = performance.now();
    },
    { passive: true },
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      const t = e.touches[0];
      if (!t || !last) return;
      const dx = t.clientX - last.x;
      const dy = t.clientY - last.y;
      // chỉ tính phần vuốt ngang rõ ràng, để cuộn dọc không làm thẻ quay
      if (Math.abs(dx) > Math.abs(dy) * 0.6) tilt.drag += dx / window.innerWidth;
      last = { x: t.clientX, y: t.clientY };
      tilt.touchAt = performance.now();
    },
    { passive: true },
  );

  if (typeof DeviceOrientationEvent === "undefined") {
    setStatus("unsupported");
    return unsubscribe;
  }
  if (!needsPermission()) {
    // Android và trình duyệt khác: nghe ngay, không hỏi.
    listen();
    return unsubscribe;
  }
  if (remembered() === "denied") {
    setStatus("denied");
    return unsubscribe;
  }
  // iPhone: nếu Safari vẫn giữ lời "cho phép" từ trước, sự kiện tự tới ngay, không cần hỏi.
  listen();
  setStatus("needs-tap");
  const onTap = () => {
    if (status === "on" || status === "denied") return detach();
    void askNow().then((r) => {
      if (r !== "retry") detach();
    });
  };
  const detach = () => {
    window.removeEventListener("touchend", onTap, true);
    window.removeEventListener("click", onTap, true);
  };
  // Pha bắt (capture): chạm vào nút, ô nhập hay khoảng trống đều tính là "lần chạm đầu tiên".
  window.addEventListener("touchend", onTap, { capture: true, passive: true });
  window.addEventListener("click", onTap, { capture: true });
  return unsubscribe;
}

/** Cho nút "Chạm để 3D nghiêng theo tay" gọi trực tiếp. */
export function askTiltFromTap() {
  if (status === "needs-tap" && needsPermission()) void askNow();
}
