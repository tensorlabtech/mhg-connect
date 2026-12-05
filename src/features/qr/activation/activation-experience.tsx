"use client";

import {
  Award,
  Cake,
  Camera,
  ChevronDown,
  ChevronLeft,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Leaf,
  LoaderCircle,
  Phone,
  ScanLine,
  Smartphone,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import {
  activateWithSignupAction,
  type ActivationSignupState,
} from "@/features/qr/claim-qr";
import {
  DANH_THIET_LOGO_URL,
  DANH_THIET_MAKER_LINE,
} from "@/features/enterprise/enterprise-branding";
import { playChime, playWhoosh } from "./activation-sound";
import type { ActivationScene, ProfilePreview } from "./activation-scene";
import { askTiltFromTap, startTilt, type TiltStatus } from "./tilt-input";
import "./activation-experience.css";
import "./activation-steps.css";
import "./nano-lab.css";
import { NanoLabButton, NanoLabDialog } from "./nano-lab";

/*
  Trang kích hoạt thẻ Danh Thiết, làm theo cách các app có lần đầu tốt nhất:
  - Cho thấy giá trị trước khi đòi điền (Duolingo cho học thử rồi mới bắt đăng ký): cuộn xuống là phóng vào
    tấm thẻ, lật sang mặt sau thấy ngay hồ sơ người quét sẽ thấy.
  - Mỗi màn một câu hỏi (kiểu Typeform), có thanh tiến độ, ô nào không bắt buộc thì nói rõ và cho bỏ qua.
  - Điền tới đâu thẻ 3D hiện tới đó (tên, ảnh, số), mỗi bước xong được một huy hiệu, xong hết thì ăn mừng.
  - Xin quyền nghiêng (iPhone) ở lần chạm đầu tiên, nhớ trên máy; Android nghiêng ngay không cần hỏi.
*/

type StepKey = "photo" | "cover" | "name" | "phone" | "birthDate" | "account" | "finish";
type Field = NonNullable<ActivationSignupState["fields"]>;

type Step = {
  key: StepKey;
  title: string;
  sub: string;
  icon: LucideIcon;
  badge?: string;
  optional?: boolean;
};

const STEPS: Step[] = [
  {
    badge: "Gương mặt thân quen",
    icon: Camera,
    key: "photo",
    optional: true,
    sub: "Người quét nhận ra bạn ngay. Không có ảnh thì thẻ hiện chữ cái đầu tên bạn.",
    title: "Thêm ảnh của bạn",
  },
  {
    badge: "Phông nền riêng",
    icon: ImagePlus,
    key: "cover",
    optional: true,
    sub: "Ảnh rộng phía sau ảnh đại diện: cảnh đẹp, cửa hàng, sản phẩm hay logo công ty của bạn.",
    title: "Chọn ảnh nền",
  },
  {
    badge: "Danh chính ngôn thuận",
    icon: UserRound,
    key: "name",
    sub: "Tên hiện to nhất trên hồ sơ của bạn.",
    title: "Bạn tên là gì?",
  },
  {
    badge: "Một chạm là gọi",
    icon: Phone,
    key: "phone",
    sub: "Người quét bấm một lần là lưu danh bạ hoặc gọi cho bạn.",
    title: "Số điện thoại của bạn",
  },
  {
    badge: "Ngày vui đã nhớ",
    icon: Cake,
    key: "birthDate",
    optional: true,
    sub: "Chỉ bạn thấy, không hiện công khai.",
    title: "Ngày sinh của bạn",
  },
  {
    badge: "Chủ thẻ chính chủ",
    icon: KeyRound,
    key: "account",
    sub: "Để sau này bạn đăng nhập sửa thẻ, đổi ảnh, thêm Zalo, Facebook.",
    title: "Tạo chỗ đăng nhập",
  },
  {
    icon: Sparkles,
    key: "finish",
    sub: "Bấm một lần là thẻ sáng lên, ai quét cũng thấy hồ sơ của bạn.",
    title: "Sẵn sàng kích hoạt",
  },
];
const BADGE_TOTAL = STEPS.filter((s) => s.badge).length;

const FIELD_STEP: Record<keyof Field, StepKey> = {
  activationCode: "account",
  birthDate: "birthDate",
  consent: "finish",
  email: "account",
  name: "name",
  password: "account",
  phone: "phone",
};

/** Thu nhỏ ảnh ngay trên máy trước khi gửi (tối đa 1024 px, JPEG) cho nhanh, kể cả ảnh 12 MP từ điện thoại. */
async function shrinkPhoto(file: File, max = 1024): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.86),
  );
}

const PHONE_RE = /^(\+?84|0)[0-9 .-]{8,13}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Kiểm nhanh trên máy cho từng bước (máy chủ vẫn kiểm lại đầy đủ). */
function checkStep(key: StepKey, form: HTMLFormElement, requiresCode: boolean) {
  const v = (name: string) =>
    String(new FormData(form).get(name) ?? "").trim();
  const errors: Field = {};
  if (key === "name" && v("name").length < 2)
    errors.name = "Nhập họ và tên (ít nhất 2 chữ).";
  if (key === "phone" && !PHONE_RE.test(v("phone")))
    errors.phone = "Số điện thoại chưa đúng (vd 0912 345 678).";
  if (key === "birthDate" && v("birthDate")) {
    const y = Number(v("birthDate").slice(0, 4));
    if (y < 1920 || y > new Date().getFullYear() - 6)
      errors.birthDate = "Ngày sinh chưa đúng.";
  }
  if (key === "account") {
    if (!EMAIL_RE.test(v("email")))
      errors.email = "Email chưa đúng (vd ten@gmail.com).";
    if (String(new FormData(form).get("password") ?? "").length < 8)
      errors.password = "Mật khẩu ít nhất 8 ký tự.";
    if (requiresCode && !v("activationCode"))
      errors.activationCode = "Nhập mã in bên trong bao bì.";
  }
  if (key === "finish" && !new FormData(form).get("consent"))
    errors.consent = "Hãy đồng ý điều khoản để kích hoạt.";
  return errors;
}

export function ActivationExperience({
  cardElement,
  cardName,
  cardUrl,
  loginHref,
  requiresCode,
  token,
}: {
  cardElement: string | null;
  cardName: string | null;
  cardUrl: string;
  loginHref: string;
  requiresCode: boolean;
  token: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const formWrapRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<ActivationScene | null>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const capRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const photoImg = useRef<HTMLImageElement | null>(null);
  const [cover, setCover] = useState<{ blob: Blob; url: string } | null>(null);
  const coverImg = useRef<HTMLImageElement | null>(null);
  const [preview, setPreview] = useState({
    birthDate: "",
    email: "",
    name: "",
    phone: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(0);
  const [earned, setEarned] = useState<StepKey[]>([]);
  const [toast, setToast] = useState<{ id: number; title: string } | null>(
    null,
  );
  const [localErr, setLocalErr] = useState<Field>({});
  const [tiltStatus, setTiltStatus] = useState<TiltStatus>("idle");
  const [tiltJustOn, setTiltJustOn] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [state, formAction, pending] = useActionState<
    ActivationSignupState,
    FormData
  >(activateWithSignupAction, { error: null });

  // Nghiêng theo tay: Android chạy ngay; iPhone hỏi ở lần chạm đầu tiên rồi nhớ.
  useEffect(() => {
    let wasNeeding = false;
    let timer = 0;
    return startTilt((s) => {
      setTiltStatus(s);
      if (s === "needs-tap") wasNeeding = true;
      if (s === "on" && wasNeeding) {
        setTiltJustOn(true);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setTiltJustOn(false), 2600);
      }
    });
  }, []);

  // Cảnh 3D chỉ tải trên trình duyệt (three.js tách thành gói riêng). Canvas đứng yên phía sau cả trang.
  useEffect(() => {
    let disposed = false;
    import("./activation-scene")
      .then(({ createActivationScene }) => {
        if (disposed || !canvasRef.current) return;
        const copy = copyRef.current;
        canvasRef.current.dataset.reserve = String(
          (copy?.getBoundingClientRect().height ?? 0) + 56,
        );
        sceneRef.current = createActivationScene(canvasRef.current, {
          cardUrl,
          profile: true,
        });
        onScroll();
      })
      .catch(() => setSceneFailed(true));

    // Cuộn → kịch bản: 0 màn đầu, 1 phóng vào thẻ và lật sang hồ sơ, 2 thẻ thu lên làm bản xem trước.
    let ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const hero = heroRef.current;
        if (!hero) return;
        const vh = window.innerHeight;
        const scrollable = Math.max(1, hero.offsetHeight - vh);
        const y = window.scrollY - hero.offsetTop;
        const s =
          y <= scrollable
            ? Math.max(0, y / scrollable)
            : 1 + Math.min(1, (y - scrollable) / (vh * 0.75));
        sceneRef.current?.setStage(s);
        const fade = (a: number, b: number, c: number, d: number) =>
          Math.max(
            0,
            Math.min(1, (s - a) / (b - a), d === c ? 1 : (d - s) / (d - c)),
          );
        if (copyRef.current) {
          const o = 1 - Math.min(1, Math.max(0, (s - 0.04) / 0.14));
          copyRef.current.style.opacity = String(o);
          copyRef.current.style.transform = `translateY(${(1 - o) * -40}px)`;
          copyRef.current.style.visibility = o < 0.02 ? "hidden" : "visible";
        }
        const windows: [number, number, number, number][] = [
          [0.14, 0.2, 0.36, 0.42],
          [0.42, 0.48, 0.62, 0.68],
          [0.68, 0.74, 1.05, 1.25],
        ];
        windows.forEach(([a, b, c, d], i) => {
          const el = capRefs.current[i];
          if (!el) return;
          const o = fade(a, b, c, d);
          el.style.opacity = String(o);
          el.style.transform = `translateY(${(1 - o) * 24}px)`;
          el.style.visibility = o < 0.02 ? "hidden" : "visible";
        });
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      disposed = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [cardUrl]);

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );
  useEffect(
    () => () => {
      if (cover) URL.revokeObjectURL(cover.url);
    },
    [cover],
  );

  // Bản xem trước trên mặt sau thẻ: vẽ lại mỗi khi khách gõ, thêm ảnh hay được huy hiệu.
  const done = pending;
  useEffect(() => {
    const draw = () =>
      sceneRef.current?.setProfile({
        badges: earned.length,
        done,
        email: preview.email,
        name: preview.name,
        phone: preview.phone,
        cover: coverImg.current,
        photo: photoImg.current,
        total: BADGE_TOTAL,
      } satisfies ProfilePreview);
    draw();
    // cảnh có thể tải xong sau lần vẽ đầu
    const t = window.setTimeout(draw, 600);
    return () => window.clearTimeout(t);
  }, [preview, earned, photo, cover, done]);

  // Lỗi từ máy chủ: nhảy về bước có ô sai đầu tiên.
  useEffect(() => {
    const keys = Object.keys(state.fields ?? {}) as (keyof Field)[];
    if (!keys.length && !state.error) return;
    const target = keys.length
      ? Math.min(
          ...keys.map((k) => STEPS.findIndex((s) => s.key === FIELD_STEP[k])),
        )
      : STEPS.length - 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ bước theo kết quả máy chủ trả về
    setStep(target);
    setLocalErr({});
  }, [state]);

  // Đổi bước: đưa con trỏ vào ô đầu tiên của bước (bàn phím điện thoại mở luôn).
  useEffect(() => {
    const panel = formRef.current?.querySelector<HTMLElement>(
      `[data-step="${STEPS[step]?.key}"]`,
    );
    const input = panel?.querySelector<HTMLInputElement>(
      "input:not([type=hidden]):not([type=file]):not([type=checkbox])",
    );
    if (input && document.activeElement?.closest("form") === formRef.current)
      input.focus({ preventScroll: true });
    // khung bước dài hơn màn hình (bước cuối): cuộn cho nút chính lộ ra
    const button = formRef.current?.querySelector<HTMLElement>(
      ".activation-submit",
    );
    const box = button?.getBoundingClientRect();
    if (box && box.bottom > window.innerHeight - 8 && window.scrollY > 0)
      window.scrollBy({
        behavior: "smooth",
        top: box.bottom - window.innerHeight + 24,
      });
  }, [step]);

  function openLab() {
    askTiltFromTap();
    playWhoosh(0.5);
    sceneRef.current?.setPaused(true);
    setLabOpen(true);
  }
  function closeLab() {
    setLabOpen(false);
    sceneRef.current?.setPaused(false);
  }

  function start() {
    playWhoosh();
    askTiltFromTap();
    sceneRef.current?.launch();
    const target = formWrapRef.current;
    if (!target) return;
    window.setTimeout(() => {
      window.scrollTo({ behavior: "smooth", top: target.offsetTop });
    }, 350);
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    const blob = await shrinkPhoto(file);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      photoImg.current = img;
      setPhoto({ blob, url });
      sceneRef.current?.pulse(0.8);
    };
    img.src = url;
  }

  async function onCover(file: File | undefined) {
    if (!file) return;
    const blob = await shrinkPhoto(file, 1600);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      coverImg.current = img;
      setCover({ blob, url });
      sceneRef.current?.pulse(0.8);
    };
    img.src = url;
  }

  function readPreview() {
    const form = formRef.current;
    if (!form) return;
    const d = new FormData(form);
    const next = {
      birthDate: String(d.get("birthDate") ?? ""),
      email: String(d.get("email") ?? ""),
      name: String(d.get("name") ?? ""),
      phone: String(d.get("phone") ?? ""),
    };
    setPreview((p) =>
      p.email === next.email &&
      p.name === next.name &&
      p.phone === next.phone &&
      p.birthDate === next.birthDate
        ? p
        : next,
    );
  }

  const lastNudge = useRef(0);
  function onFormInput(target: HTMLInputElement, now: number) {
    if (target.name) clearFieldError(target.name);
    readPreview();
    if (now - lastNudge.current > 160) {
      lastNudge.current = now;
      sceneRef.current?.pulse(0.12);
    }
  }

  function award(key: StepKey) {
    const s = STEPS.find((x) => x.key === key);
    if (!s?.badge || earned.includes(key)) return;
    setEarned((e) => [...e, key]);
    setToast({ id: Date.now(), title: s.badge });
    playChime(0.7);
    sceneRef.current?.pulse(1);
  }
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  function hasValue(key: StepKey) {
    if (key === "photo") return Boolean(photo);
    if (key === "cover") return Boolean(cover);
    if (key === "birthDate") return Boolean(preview.birthDate);
    return true;
  }

  function next() {
    const form = formRef.current;
    const cur = STEPS[step];
    if (!form || !cur) return;
    const errors = checkStep(cur.key, form, requiresCode);
    if (Object.keys(errors).length) {
      setLocalErr(errors);
      sceneRef.current?.pulse(0.3);
      return;
    }
    setLocalErr({});
    if (hasValue(cur.key)) award(cur.key);
    else playWhoosh(0.25);
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  function back() {
    setLocalErr({});
    setStep((s) => Math.max(0, s - 1));
    playWhoosh(0.2);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < STEPS.length - 1) return next();
    const form = event.currentTarget;
    // kiểm lại mọi bước trước khi gửi (khách có thể đã quay lại sửa)
    for (let i = 0; i < STEPS.length; i++) {
      const errors = checkStep(STEPS[i].key, form, requiresCode);
      if (Object.keys(errors).length) {
        setLocalErr(errors);
        setStep(i);
        return;
      }
    }
    const data = new FormData(form);
    data.delete("avatarPick");
    data.delete("coverPick");
    if (photo) data.set("avatar", photo.blob, "anh-dai-dien.jpg");
    if (cover) data.set("cover", cover.blob, "anh-nen.jpg");
    playWhoosh(0.9);
    playChime();
    sceneRef.current?.celebrate();
    startTransition(() => formAction(data));
  }

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    const el = e.target as HTMLElement;
    if (e.key === "Enter" && el.tagName === "INPUT") {
      e.preventDefault();
      if (step < STEPS.length - 1) next();
      else formRef.current?.requestSubmit();
    }
  }

  // Gõ lại ô nào thì lời báo lỗi của ô đó ẩn ngay.
  const [fixed, setFixed] = useState<{
    forState: ActivationSignupState | null;
    names: string[];
  }>({ forState: null, names: [] });
  const fixedNow = fixed.forState === state ? fixed.names : [];
  function clearFieldError(name: string) {
    if (localErr[name as keyof Field])
      setLocalErr((e) => ({ ...e, [name]: undefined }));
    if (!fixedNow.includes(name))
      setFixed({ forState: state, names: [...fixedNow, name] });
  }
  const serverErr = Object.fromEntries(
    Object.entries(state.fields ?? {}).filter(([k]) => !fixedNow.includes(k)),
  ) as Field;
  const err: Field = { ...serverErr, ...stripEmpty(localErr) };

  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const cur = STEPS[step];
  const last = step === STEPS.length - 1;
  const percent = Math.round((earned.length / BADGE_TOTAL) * 100);
  const optionalEmpty = cur.optional && !hasValue(cur.key);

  return (
    <main className="activation-page act2">
      <div className="act-stage" aria-hidden="true">
        <canvas className="activation-canvas" ref={canvasRef} />
      </div>

      {tiltStatus === "needs-tap" || tiltJustOn ? (
        <button
          className="act-tilt-chip"
          data-on={tiltJustOn ? "true" : undefined}
          onClick={askTiltFromTap}
          type="button"
        >
          <Smartphone aria-hidden="true" />
          {tiltJustOn
            ? "Đã bật: nghiêng máy là thẻ nghiêng theo"
            : "Chạm vào màn hình để thẻ 3D nghiêng theo tay"}
        </button>
      ) : null}

      <section className="act-hero" ref={heroRef}>
        <div className="act-hero-sticky">
          {sceneFailed ? (
            <div className="activation-fallback">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="Danh Thiết" src={DANH_THIET_LOGO_URL} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="" className="activation-fallback-card" src={cardUrl} />
            </div>
          ) : null}
          <h1 className="sr-only">Kích hoạt thẻ Danh Thiết</h1>
          <div className="activation-hero-copy act-hero-copy" ref={copyRef}>
            <p className="activation-maker">{DANH_THIET_MAKER_LINE}</p>
            <p className="activation-lead">
              Thẻ của bạn đã sẵn sàng. Kích hoạt một lần, ai quét cũng lưu được
              số của bạn.
            </p>
            <button className="activation-cta" onClick={start} type="button">
              <Sparkles aria-hidden="true" /> Kích hoạt thẻ của bạn
            </button>
            <Link className="activation-login" href={loginHref}>
              Đã có tài khoản? Đăng nhập
            </Link>
            <NanoLabButton onOpen={() => openLab()} />
            <span className="act-scroll-hint">
              <ChevronDown aria-hidden="true" /> Hoặc vuốt lên để xem thẻ
            </span>
          </div>

          <div
            className="act-caption"
            ref={(el) => {
              capRefs.current[0] = el;
            }}
          >
            <Leaf aria-hidden="true" />
            <p>
              <b>MHG – Tập đoàn Mai Hoa</b> làm vật liệu Nano Airpurity: bảo vệ
              khỏi virus, vi khuẩn và nấm trên những thứ bạn chạm mỗi ngày.
              <button className="act-cap-link" onClick={() => openLab()} type="button">
                Soi bề mặt thẻ ×100.000 →
              </button>
            </p>
          </div>
          <div
            className="act-caption"
            ref={(el) => {
              capRefs.current[1] = el;
            }}
          >
            <ScanLine aria-hidden="true" />
            <p>
              <b>Danh Thiết</b> dán lưng điện thoại. Ai mở camera quét thẻ này
              là thấy ngay bạn, không cần cài ứng dụng.
              {cardElement ? (
                <span className="act-element">
                  Thẻ của bạn{cardName ? ` · ${cardName}` : ""} · sắc{" "}
                  {cardElement}
                </span>
              ) : null}
            </p>
          </div>
          <div
            className="act-caption"
            ref={(el) => {
              capRefs.current[2] = el;
            }}
          >
            <UserRound aria-hidden="true" />
            <p>
              <b>Mặt sau là hồ sơ của bạn</b>: lưu danh bạ, gọi chỉ một chạm.
              Đang trống, mình cùng điền nhé, chưa tới một phút.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="kich-hoat-title"
        className="act-form-wrap"
        data-noscene={sceneFailed ? "true" : undefined}
        id="kich-hoat"
        ref={formWrapRef}
      >
        <form
          action={formAction}
          className="act-form"
          noValidate
          onInput={(e) =>
            onFormInput(e.target as HTMLInputElement, e.timeStamp)
          }
          onKeyDown={onKeyDown}
          onSubmit={submit}
          ref={formRef}
        >
          <h2 className="sr-only" id="kich-hoat-title">
            Kích hoạt thẻ
          </h2>
          <input name="token" type="hidden" value={token} />

          <div className="act-progress">
            <button
              aria-label="Quay lại bước trước"
              className="act-back"
              disabled={step === 0}
              onClick={back}
              type="button"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <div
              aria-label={`Bước ${step + 1} trên ${STEPS.length}`}
              className="act-bar"
              role="progressbar"
              aria-valuemax={STEPS.length}
              aria-valuemin={1}
              aria-valuenow={step + 1}
            >
              {STEPS.map((s, i) => (
                <span
                  data-state={
                    i < step ? "done" : i === step ? "current" : undefined
                  }
                  key={s.key}
                />
              ))}
            </div>
            <span className="act-percent" title="Hồ sơ hoàn thiện">
              <Award aria-hidden="true" /> {percent}%
            </span>
          </div>

          <div className="act-step-head" key={cur.key}>
            <cur.icon aria-hidden="true" className="act-step-icon" />
            <p className="act-step-count">
              Bước {step + 1}/{STEPS.length}
              {cur.optional ? " · không bắt buộc" : ""}
            </p>
            <h3>{cur.title}</h3>
            <p className="act-step-sub">{cur.sub}</p>
          </div>

          {/* Mọi ô nằm sẵn trong một form (ẩn bớt theo bước), nên lần gửi cuối mang đủ dữ liệu. */}
          <div className="act-step" data-step="photo" hidden={cur.key !== "photo"}>
            <label className="activation-photo act-photo">
              <span className="activation-photo-ring">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="Ảnh của bạn" src={photo.url} />
                ) : (
                  <Camera aria-hidden="true" />
                )}
              </span>
              <span className="activation-photo-text">
                {photo ? "Đổi ảnh khác" : "Chọn ảnh hoặc chụp ngay"}
                <small>Ảnh rõ mặt, sáng là đẹp nhất</small>
              </span>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                name="avatarPick"
                onChange={(e) => void onPhoto(e.target.files?.[0])}
                type="file"
              />
            </label>
          </div>

          <div className="act-step" data-step="cover" hidden={cur.key !== "cover"}>
            <label className="act-cover">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt="Ảnh nền của bạn" src={cover.url} />
              ) : (
                <span className="act-cover-empty">
                  <ImagePlus aria-hidden="true" />
                  Chọn ảnh nền
                </span>
              )}
              <span className="act-cover-hint">
                {cover ? "Đổi ảnh nền khác" : "Ảnh ngang, sáng, rõ là đẹp nhất"}
              </span>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                name="coverPick"
                onChange={(e) => void onCover(e.target.files?.[0])}
                type="file"
              />
            </label>
          </div>

          <div className="act-step" data-step="name" hidden={cur.key !== "name"}>
            <FieldBox error={err.name} label="Họ và tên">
              <input
                autoComplete="name"
                enterKeyHint="next"
                name="name"
                placeholder="Nguyễn Văn An"
                required
              />
            </FieldBox>
          </div>

          <div className="act-step" data-step="phone" hidden={cur.key !== "phone"}>
            <FieldBox error={err.phone} label="Số điện thoại">
              <input
                autoComplete="tel"
                enterKeyHint="next"
                inputMode="tel"
                name="phone"
                placeholder="0912 345 678"
                required
                type="tel"
              />
            </FieldBox>
          </div>

          <div
            className="act-step"
            data-step="birthDate"
            hidden={cur.key !== "birthDate"}
          >
            <FieldBox error={err.birthDate} label="Ngày sinh">
              <input autoComplete="bday" name="birthDate" type="date" />
            </FieldBox>
          </div>

          <div
            className="act-step"
            data-step="account"
            hidden={cur.key !== "account"}
          >
            <FieldBox error={err.email} label="Email">
              <input
                autoComplete="email"
                enterKeyHint="next"
                inputMode="email"
                name="email"
                placeholder="ten@gmail.com"
                required
                type="email"
              />
            </FieldBox>
            <FieldBox
              error={err.password}
              hint="Ít nhất 8 ký tự"
              label="Mật khẩu"
            >
              <span className="activation-password">
                <input
                  autoComplete="new-password"
                  enterKeyHint={requiresCode ? "next" : "done"}
                  minLength={8}
                  name="password"
                  required
                  type={showPassword ? "text" : "password"}
                />
                <button
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowPassword((v) => !v)}
                  type="button"
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </FieldBox>
            {requiresCode ? (
              <FieldBox
                error={err.activationCode}
                hint="In bên trong bao bì"
                label="Mã kích hoạt"
              >
                <input
                  autoCapitalize="characters"
                  autoComplete="one-time-code"
                  name="activationCode"
                  required
                />
              </FieldBox>
            ) : null}
          </div>

          <div className="act-step" data-step="finish" hidden={cur.key !== "finish"}>
            <ul className="act-badges" aria-label="Huy hiệu của bạn">
              {STEPS.filter((s) => s.badge).map((s) => (
                <li data-on={earned.includes(s.key) ? "true" : undefined} key={s.key}>
                  <s.icon aria-hidden="true" />
                  <span>{s.badge}</span>
                </li>
              ))}
            </ul>
            <label className="activation-consent">
              <input name="consent" required type="checkbox" />
              <span>
                Tôi đồng ý với{" "}
                <Link href="/chinh-sach" target="_blank">
                  điều khoản và chính sách
                </Link>{" "}
                của Danh Thiết.
              </span>
            </label>
            {err.consent ? (
              <p className="activation-field-error">{err.consent}</p>
            ) : null}
          </div>

          {state.error ? (
            <p className="activation-error" role="alert">
              {state.error}{" "}
              {state.emailExists ? (
                <Link href={loginHref}>Đăng nhập</Link>
              ) : null}
            </p>
          ) : null}

          {last ? (
            // key riêng: không dùng lại nút "Tiếp tục" vừa bấm, nếu không cú bấm đó sẽ gửi luôn form
            <button
              className="activation-submit"
              disabled={pending || !hydrated}
              key="gui"
              type="submit"
            >
              {pending ? (
                <>
                  <LoaderCircle aria-hidden="true" className="animate-spin" />{" "}
                  Đang kích hoạt…
                </>
              ) : (
                <>
                  <Sparkles aria-hidden="true" /> Kích hoạt thẻ
                </>
              )}
            </button>
          ) : (
            <button
              className="activation-submit"
              data-quiet={optionalEmpty ? "true" : undefined}
              disabled={!hydrated}
              key="tiep"
              onClick={next}
              type="button"
            >
              {optionalEmpty ? "Bỏ qua, để sau" : "Tiếp tục"}
            </button>
          )}
          <p className="activation-login-line">
            Đã có tài khoản?{" "}
            <Link href={loginHref}>Đăng nhập để kích hoạt</Link>
          </p>
        </form>
      </section>

      {labOpen ? <NanoLabDialog cardUrl={cardUrl} onClose={closeLab} /> : null}

      {toast ? (
        <div className="act-toast" key={toast.id} role="status">
          <Award aria-hidden="true" />
          <span>
            <small>Huy hiệu mới</small>
            {toast.title}
          </span>
        </div>
      ) : null}
    </main>
  );
}

function stripEmpty(e: Field): Field {
  return Object.fromEntries(
    Object.entries(e).filter(([, v]) => Boolean(v)),
  ) as Field;
}

const noopSubscribe = () => () => undefined;

function FieldBox({
  children,
  error,
  hint,
  label,
}: {
  children: ReactNode;
  error?: string;
  hint?: string;
  label: string;
}) {
  return (
    <label
      className="activation-field"
      data-invalid={error ? "true" : undefined}
    >
      <span className="activation-field-label">
        {label}
        {hint ? <small>{hint}</small> : null}
      </span>
      {children}
      {error ? <span className="activation-field-error">{error}</span> : null}
    </label>
  );
}
