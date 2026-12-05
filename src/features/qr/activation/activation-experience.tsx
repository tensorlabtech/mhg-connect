"use client";

import {
  Award,
  Cake,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  Crop,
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
  Upload,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  startTransition,
  useActionState,
  useCallback,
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
  checkEmailTakenAction,
  type ActivationSignupState,
} from "@/features/qr/claim-qr";
import { DANH_THIET_LOGO_URL } from "@/features/enterprise/enterprise-branding";
import { DICT, LANG_LABEL, LANGS, rememberLang, type Lang } from "./activation-i18n";
import type { ActivationScene, ProfilePreview } from "./activation-scene";
import { playChime, playWhoosh } from "./activation-sound";
import { ImageCropper, type CropResult } from "./image-cropper";
import { NanoLabButton, NanoLabDialog } from "./nano-lab";
import { askTiltFromTap, startTilt, type TiltStatus } from "./tilt-input";
import "./activation-experience.css";
import "./activation-steps.css";
import "./nano-lab.css";
import "./activation-extra.css";

/*
  Trang kích hoạt thẻ Danh Thiết, làm theo cách các app có lần đầu tốt nhất:
  - Ba thứ tiếng (Việt, Anh, Trung): đoán theo máy, đổi ở nút trên cùng, chọn rồi thì nhớ.
  - Cho thấy giá trị trước khi đòi điền (Duolingo cho học thử rồi mới bắt đăng ký): cuộn xuống là phóng vào
    tấm thẻ, lật sang mặt sau thấy ngay hồ sơ người quét sẽ thấy.
  - Mỗi màn một câu hỏi (kiểu Typeform), có thanh tiến độ; ô nào không bắt buộc luôn có nút bỏ qua.
  - Điền tới đâu thẻ 3D hiện tới đó (ảnh đã cắt vừa khung tròn, ảnh nền phủ kín thẻ, tên, số), mỗi bước một huy hiệu.
  - Email đã có tài khoản thì báo ngay lúc gõ, không đợi bấm gửi.
  - Kích hoạt xong: sang trang chúc mừng (/q/[mã]/chuc-mung), trình chiếu 3D thẻ diệt khuẩn ra sao, rồi vào trang riêng.
*/

type StepKey = "photo" | "cover" | "name" | "phone" | "birthDate" | "account" | "finish";
type Field = NonNullable<ActivationSignupState["fields"]>;

const STEP_KEYS: StepKey[] = ["photo", "cover", "name", "phone", "birthDate", "account", "finish"];
const OPTIONAL = new Set<StepKey>(["photo", "cover", "birthDate"]);
const ICONS: Record<StepKey, LucideIcon> = {
  account: KeyRound,
  birthDate: Cake,
  cover: ImagePlus,
  finish: Sparkles,
  name: UserRound,
  phone: Phone,
  photo: Camera,
};
const BADGE_KEYS = STEP_KEYS.filter((k) => k !== "finish");
const BADGE_TOTAL = BADGE_KEYS.length;

const FIELD_STEP: Record<keyof Field, StepKey> = {
  activationCode: "account",
  birthDate: "birthDate",
  consent: "finish",
  email: "account",
  name: "name",
  password: "account",
  phone: "phone",
};

/** Tranh của bộ thẻ in sẵn (đúng tỉ lệ thẻ 54 x 86 mm), dùng làm ảnh nền có sẵn. */
const PRESETS = [
  "thuy-hoa-sung-xanh",
  "thuy-dem-day-sao",
  "moc-ao-sung",
  "moc-nhung-cay-bach",
  "hoa-vuon-nho-do",
  "hoa-hoang-hon-london",
  "tho-hoa-huong-duong",
  "tho-dong-rom-cuoi-ha",
  "kim-hoa-hanh-nhan",
  "kim-chim-ac-la",
].map((id) => `/the-mau/${id}.webp`);

const CARD_ASPECT = 54 / 86;
const ELEMENT_NAME: Record<Lang, Record<string, string>> = {
  en: { Hỏa: "Fire", Kim: "Metal", Mộc: "Wood", Thổ: "Earth", Thủy: "Water" },
  vi: {},
  zh: { Hỏa: "火", Kim: "金", Mộc: "木", Thổ: "土", Thủy: "水" },
};

/** Ảnh 12 MP từ điện thoại: thu nhỏ trước khi mở khung cắt cho mượt. */
async function shrinkPhoto(file: File, max = 1800): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.9));
}

const PHONE_RE = /^(\+?84|0)[0-9 .-]{8,13}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Birth = { d: string; m: string; y: string };
function birthValue(b: Birth) {
  return b.d && b.m && b.y ? `${b.y}-${b.m.padStart(2, "0")}-${b.d.padStart(2, "0")}` : "";
}
function birthValid(b: Birth) {
  if (!b.d && !b.m && !b.y) return true;
  if (!b.d || !b.m || !b.y) return false;
  const y = Number(b.y);
  const date = new Date(y, Number(b.m) - 1, Number(b.d));
  return date.getDate() === Number(b.d) && y >= 1920 && y <= new Date().getFullYear() - 6;
}

type Img = CropResult & { img: HTMLImageElement };
function loadImg(r: CropResult): Promise<Img> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ ...r, img });
    img.src = r.url;
  });
}

export function ActivationExperience({
  cardElement,
  cardName,
  cardUrl,
  initialLang = "vi",
  loginHref,
  requiresCode,
  token,
}: {
  cardElement: string | null;
  cardName: string | null;
  cardUrl: string;
  initialLang?: Lang;
  loginHref: string;
  requiresCode: boolean;
  token: string;
}) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = DICT[lang];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const formWrapRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<ActivationScene | null>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const capRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [inHero, setInHero] = useState(true);
  const [photo, setPhoto] = useState<Img | null>(null);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [cover, setCover] = useState<Img | null>(null);
  const [coverSrc, setCoverSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<{ kind: "photo" | "cover"; src: string } | null>(null);
  const [preview, setPreview] = useState({ email: "", name: "", phone: "" });
  const [birth, setBirth] = useState<Birth>({ d: "", m: "", y: "" });
  const [emailStatus, setEmailStatus] = useState<"idle" | "checking" | "free" | "taken">("idle");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(0);
  const [earned, setEarned] = useState<StepKey[]>([]);
  const [toast, setToast] = useState<{ id: number; title: string } | null>(null);
  const [localErr, setLocalErr] = useState<Partial<Record<keyof Field, true>>>({});
  const [tiltStatus, setTiltStatus] = useState<TiltStatus>("idle");
  const [tiltJustOn, setTiltJustOn] = useState(false);
  const [lab, setLab] = useState<"off" | "free">("off");
  const [state, formAction, pending] = useActionState<ActivationSignupState, FormData>(
    activateWithSignupAction,
    { error: null },
  );

  function switchLang(l: Lang) {
    setLang(l);
    rememberLang(l);
  }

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
        canvasRef.current.dataset.reserve = String((copyRef.current?.getBoundingClientRect().height ?? 0) + 56);
        sceneRef.current = createActivationScene(canvasRef.current, { cardUrl, profile: true });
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
        const s = y <= scrollable ? Math.max(0, y / scrollable) : 1 + Math.min(1, (y - scrollable) / (vh * 0.75));
        sceneRef.current?.setStage(s);
        setInHero(s < 0.12);
        const fade = (a: number, b: number, c: number, d: number) =>
          Math.max(0, Math.min(1, (s - a) / (b - a), (d - s) / (d - c)));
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

  // Bản xem trước trên mặt sau thẻ: vẽ lại mỗi khi khách gõ, chọn ảnh, được huy hiệu hay đổi tiếng.
  useEffect(() => {
    const draw = () =>
      sceneRef.current?.setProfile({
        badges: earned.length,
        cover: cover?.img ?? null,
        done: pending,
        email: preview.email,
        labels: t.card,
        name: preview.name,
        phone: preview.phone,
        photo: photo?.img ?? null,
        total: BADGE_TOTAL,
      } satisfies ProfilePreview);
    draw();
    const timer = window.setTimeout(draw, 600);
    return () => window.clearTimeout(timer);
  }, [preview, earned, photo, cover, pending, t]);

  // Lỗi từ máy chủ: nhảy về bước có ô sai đầu tiên. Kích hoạt xong: sang màn chúc mừng.
  useEffect(() => {
    const keys = Object.keys(state.fields ?? {}) as (keyof Field)[];
    if (!keys.length && !state.error) return;
    const target = keys.length
      ? Math.min(...keys.map((k) => STEP_KEYS.indexOf(FIELD_STEP[k])))
      : STEP_KEYS.length - 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ bước theo kết quả máy chủ trả về
    setStep(target);
    setLocalErr({});
    if (state.emailExists) setEmailStatus("taken");
  }, [state]);

  // Đổi bước: đưa con trỏ vào ô đầu tiên của bước, kéo nút chính vào tầm mắt.
  useEffect(() => {
    const panel = formRef.current?.querySelector<HTMLElement>(`[data-step="${STEP_KEYS[step]}"]`);
    const input = panel?.querySelector<HTMLInputElement>(
      "input:not([type=hidden]):not([type=file]):not([type=checkbox])",
    );
    if (input && document.activeElement?.closest("form") === formRef.current) input.focus({ preventScroll: true });
    const button = formRef.current?.querySelector<HTMLElement>(".activation-submit");
    const box = button?.getBoundingClientRect();
    if (box && box.bottom > window.innerHeight - 8 && window.scrollY > 0)
      window.scrollBy({ behavior: "smooth", top: box.bottom - window.innerHeight + 24 });
  }, [step]);

  // Email: gõ xong (dừng 0,6 giây) là hỏi máy chủ email đã có tài khoản chưa.
  useEffect(() => {
    const email = preview.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- trạng thái kiểm email đi theo ô email
      setEmailStatus("idle");
      return;
    }
    setEmailStatus("checking");
    let live = true;
    const timer = window.setTimeout(() => {
      checkEmailTakenAction(email)
        .then((r) => live && setEmailStatus(r.taken ? "taken" : "free"))
        .catch(() => live && setEmailStatus("idle"));
    }, 600);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [preview.email]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function start() {
    playWhoosh();
    askTiltFromTap();
    sceneRef.current?.launch();
    const target = formWrapRef.current;
    if (!target) return;
    window.setTimeout(() => window.scrollTo({ behavior: "smooth", top: target.offsetTop }), 350);
  }

  const openLab = () => {
    askTiltFromTap();
    playWhoosh(0.5);
    sceneRef.current?.setPaused(true);
    setLab("free");
  };
  const closeLab = useCallback(() => {
    setLab("off");
    sceneRef.current?.setPaused(false);
  }, []);

  async function pickFile(kind: "photo" | "cover", file: File | undefined) {
    if (!file) return;
    const blob = await shrinkPhoto(file);
    const src = URL.createObjectURL(blob);
    if (kind === "photo") setPhotoSrc(src);
    else setCoverSrc(src);
    setCrop({ kind, src });
  }

  async function onCropped(r: CropResult) {
    const kind = crop?.kind;
    setCrop(null);
    const img = await loadImg(r);
    if (kind === "photo") setPhoto(img);
    else setCover(img);
    sceneRef.current?.pulse(0.8);
    playChime(0.4);
  }

  function readPreview() {
    const form = formRef.current;
    if (!form) return;
    const d = new FormData(form);
    const next = { email: String(d.get("email") ?? ""), name: String(d.get("name") ?? ""), phone: String(d.get("phone") ?? "") };
    setPreview((p) => (p.email === next.email && p.name === next.name && p.phone === next.phone ? p : next));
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
    const badge = t.steps[key].badge;
    if (!badge || earned.includes(key)) return;
    setEarned((e) => [...e, key]);
    setToast({ id: Date.now(), title: badge });
    playChime(0.7);
    sceneRef.current?.pulse(1);
  }

  function hasValue(key: StepKey) {
    if (key === "photo") return Boolean(photo);
    if (key === "cover") return Boolean(cover);
    if (key === "birthDate") return Boolean(birthValue(birth));
    return true;
  }

  /** Kiểm nhanh trên máy cho từng bước (máy chủ vẫn kiểm lại đầy đủ). */
  function checkStep(key: StepKey): Partial<Record<keyof Field, true>> {
    const form = formRef.current;
    if (!form) return {};
    const d = new FormData(form);
    const v = (n: string) => String(d.get(n) ?? "").trim();
    const e: Partial<Record<keyof Field, true>> = {};
    if (key === "name" && v("name").length < 2) e.name = true;
    if (key === "phone" && !PHONE_RE.test(v("phone"))) e.phone = true;
    if (key === "birthDate" && !birthValid(birth)) e.birthDate = true;
    if (key === "account") {
      if (!EMAIL_RE.test(v("email")) || emailStatus === "taken") e.email = true;
      if (String(d.get("password") ?? "").length < 8) e.password = true;
      if (requiresCode && !v("activationCode")) e.activationCode = true;
    }
    if (key === "finish" && !d.get("consent")) e.consent = true;
    return e;
  }

  function next() {
    const cur = STEP_KEYS[step];
    const errors = checkStep(cur);
    if (Object.keys(errors).length) {
      setLocalErr(errors);
      sceneRef.current?.pulse(0.3);
      return;
    }
    setLocalErr({});
    if (hasValue(cur)) award(cur);
    else playWhoosh(0.25);
    setStep((s) => Math.min(STEP_KEYS.length - 1, s + 1));
  }

  function skip() {
    const cur = STEP_KEYS[step];
    if (cur === "photo") setPhoto(null);
    if (cur === "cover") setCover(null);
    if (cur === "birthDate") setBirth({ d: "", m: "", y: "" });
    setLocalErr({});
    playWhoosh(0.25);
    setStep((s) => Math.min(STEP_KEYS.length - 1, s + 1));
  }

  function back() {
    setLocalErr({});
    setStep((s) => Math.max(0, s - 1));
    playWhoosh(0.2);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < STEP_KEYS.length - 1) return next();
    for (let i = 0; i < STEP_KEYS.length; i++) {
      const errors = checkStep(STEP_KEYS[i]);
      if (Object.keys(errors).length) {
        setLocalErr(errors);
        setStep(i);
        return;
      }
    }
    const data = new FormData(event.currentTarget);
    data.delete("avatarPick");
    data.delete("coverPick");
    if (photo) data.set("avatar", photo.blob, "anh-dai-dien.jpg");
    if (cover) data.set("cover", cover.blob, "anh-nen.jpg");
    playWhoosh(0.9);
    sceneRef.current?.pulse(1);
    startTransition(() => formAction(data));
  }

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    const el = e.target as HTMLElement;
    if (e.key === "Enter" && el.tagName === "INPUT") {
      e.preventDefault();
      if (step < STEP_KEYS.length - 1) next();
      else formRef.current?.requestSubmit();
    }
  }

  // Gõ lại ô nào thì lời báo lỗi của ô đó ẩn ngay.
  const [fixed, setFixed] = useState<{ forState: ActivationSignupState | null; names: string[] }>({
    forState: null,
    names: [],
  });
  const fixedNow = fixed.forState === state ? fixed.names : [];
  function clearFieldError(name: string) {
    if (localErr[name as keyof Field]) setLocalErr((e) => ({ ...e, [name]: undefined }));
    if (!fixedNow.includes(name)) setFixed({ forState: state, names: [...fixedNow, name] });
  }
  const errKeys = new Set<keyof Field>([
    ...(Object.keys(state.fields ?? {}) as (keyof Field)[]).filter((k) => !fixedNow.includes(k)),
    ...(Object.keys(localErr) as (keyof Field)[]).filter((k) => localErr[k]),
  ]);
  const errText = (k: keyof Field) => {
    if (!errKeys.has(k)) return undefined;
    if (k === "email" && emailStatus === "taken") return t.err.email_exists;
    return t.err[k];
  };

  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const cur = STEP_KEYS[step];
  const curText = t.steps[cur];
  const CurIcon = ICONS[cur];
  const last = step === STEP_KEYS.length - 1;
  const percent = Math.round((earned.length / BADGE_TOTAL) * 100);
  const optional = OPTIONAL.has(cur);
  const optionalEmpty = optional && !hasValue(cur);
  const generalError = state.code ? t.err[state.code] : state.error;
  const yearNow = new Date().getFullYear();
  const birthOrder: ("d" | "m" | "y")[] = lang === "en" ? ["m", "d", "y"] : lang === "zh" ? ["y", "m", "d"] : ["d", "m", "y"];

  return (
    <main className="activation-page act2" lang={lang === "zh" ? "zh-CN" : lang}>
      <div aria-hidden="true" className="act-stage">
        <canvas className="activation-canvas" ref={canvasRef} />
      </div>

      {inHero ? (
        <div aria-label="Language" className="act-lang" role="radiogroup">
          {LANGS.map((l) => (
            <button aria-checked={lang === l} key={l} onClick={() => switchLang(l)} role="radio" title={DICT[l].langName} type="button">
              {LANG_LABEL[l]}
            </button>
          ))}
        </div>
      ) : null}

      {tiltStatus === "needs-tap" || tiltJustOn ? (
        <button className="act-tilt-chip" data-on={tiltJustOn ? "true" : undefined} onClick={askTiltFromTap} type="button">
          <Smartphone aria-hidden="true" />
          {tiltJustOn ? t.tiltOn : t.tiltAsk}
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
          <h1 className="sr-only">Danh Thiết</h1>
          <div className="activation-hero-copy act-hero-copy" ref={copyRef}>
            <p className="activation-maker">{t.maker}</p>
            <p className="activation-lead">{t.lead}</p>
            <button className="activation-cta" onClick={start} type="button">
              <Sparkles aria-hidden="true" /> {t.cta}
            </button>
            <Link className="activation-login" href={loginHref}>
              {t.login}
            </Link>
            <NanoLabButton label={t.lab} onOpen={openLab} />
            <span className="act-scroll-hint">
              <ChevronDown aria-hidden="true" /> {t.scrollHint}
            </span>
          </div>

          <div className="act-caption" ref={(el) => { capRefs.current[0] = el; }}>
            <Leaf aria-hidden="true" />
            <p>
              <b>{t.cap1[0]}</b>
              {t.cap1[1]}
              <button className="act-cap-link" onClick={openLab} type="button">
                {t.cap1Link}
              </button>
            </p>
          </div>
          <div className="act-caption" ref={(el) => { capRefs.current[1] = el; }}>
            <ScanLine aria-hidden="true" />
            <p>
              <b>{t.cap2[0]}</b>
              {t.cap2[1]}
              {cardElement ? (
                <span className="act-element">
                  {t.cap2Card(cardName, ELEMENT_NAME[lang][cardElement] ?? cardElement)}
                </span>
              ) : null}
            </p>
          </div>
          <div className="act-caption" ref={(el) => { capRefs.current[2] = el; }}>
            <UserRound aria-hidden="true" />
            <p>
              <b>{t.cap3[0]}</b>
              {t.cap3[1]}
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
          onInput={(e) => onFormInput(e.target as HTMLInputElement, e.timeStamp)}
          onKeyDown={onKeyDown}
          onSubmit={submit}
          ref={formRef}
        >
          <h2 className="sr-only" id="kich-hoat-title">
            {t.cta}
          </h2>
          <input name="token" type="hidden" value={token} />
          <input name="birthDate" type="hidden" value={birthValue(birth)} />

          <div className="act-progress">
            <button aria-label={t.back} className="act-back" disabled={step === 0} onClick={back} type="button">
              <ChevronLeft aria-hidden="true" />
            </button>
            <div
              aria-label={t.stepOf(step + 1, STEP_KEYS.length)}
              aria-valuemax={STEP_KEYS.length}
              aria-valuemin={1}
              aria-valuenow={step + 1}
              className="act-bar"
              role="progressbar"
            >
              {STEP_KEYS.map((k, i) => (
                <span data-state={i < step ? "done" : i === step ? "current" : undefined} key={k} />
              ))}
            </div>
            <span className="act-percent" title={t.progress}>
              <Award aria-hidden="true" /> {percent}%
            </span>
          </div>

          <div className="act-step-head" key={`${cur}-${lang}`}>
            <CurIcon aria-hidden="true" className="act-step-icon" />
            <p className="act-step-count">
              {t.stepOf(step + 1, STEP_KEYS.length)}
              {optional ? ` · ${t.optional}` : ""}
            </p>
            <h3>{curText.title}</h3>
            <p className="act-step-sub">{curText.sub}</p>
          </div>

          {/* Mọi ô nằm sẵn trong một form (ẩn bớt theo bước), nên lần gửi cuối mang đủ dữ liệu. */}
          <div className="act-step" data-step="photo" hidden={cur !== "photo"}>
            <label className="activation-photo act-photo">
              <span className="activation-photo-ring">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="" src={photo.url} />
                ) : (
                  <Camera aria-hidden="true" />
                )}
              </span>
              <span className="activation-photo-text">
                {photo ? t.photoChange : t.photoPick}
                <small>{t.photoHint}</small>
              </span>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                name="avatarPick"
                onChange={(e) => {
                  void pickFile("photo", e.target.files?.[0]);
                  e.target.value = "";
                }}
                type="file"
              />
            </label>
            {photo && photoSrc ? (
              <button className="act-mini" onClick={() => setCrop({ kind: "photo", src: photoSrc })} type="button">
                <Crop aria-hidden="true" /> {t.photoCrop}
              </button>
            ) : null}
          </div>

          <div className="act-step" data-step="cover" hidden={cur !== "cover"}>
            <p className="act-sublabel">{t.coverPresets}</p>
            <div className="act-presets">
              {PRESETS.map((src) => (
                <button
                  aria-label={src}
                  className="act-preset"
                  data-on={coverSrc === src ? "true" : undefined}
                  key={src}
                  onClick={() => {
                    setCoverSrc(src);
                    setCrop({ kind: "cover", src });
                  }}
                  type="button"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" loading="lazy" src={src} />
                  {coverSrc === src && cover ? <Check aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
            <div className="act-cover-row">
              <label className="act-mini act-upload">
                <Upload aria-hidden="true" /> {t.coverUpload}
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  name="coverPick"
                  onChange={(e) => {
                    void pickFile("cover", e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  type="file"
                />
              </label>
              {cover && coverSrc ? (
                <button className="act-mini" onClick={() => setCrop({ kind: "cover", src: coverSrc })} type="button">
                  <Crop aria-hidden="true" /> {t.coverCrop}
                </button>
              ) : null}
            </div>
            <p className="act-cover-hint">{t.coverHint}</p>
          </div>

          <div className="act-step" data-step="name" hidden={cur !== "name"}>
            <FieldBox error={errText("name")} label={t.nameLabel}>
              <input autoComplete="name" enterKeyHint="next" name="name" placeholder={t.namePh} required />
            </FieldBox>
          </div>

          <div className="act-step" data-step="phone" hidden={cur !== "phone"}>
            <FieldBox error={errText("phone")} label={t.phoneLabel}>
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

          <div className="act-step" data-step="birthDate" hidden={cur !== "birthDate"}>
            <div className="activation-field" data-invalid={errText("birthDate") ? "true" : undefined}>
              <span className="activation-field-label">
                {t.birthLabel}
                <small>{t.birthHint}</small>
              </span>
              <div className="act-birth">
                {birthOrder.map((part) => (
                  <select
                    aria-label={part === "d" ? t.day : part === "m" ? t.month : t.year}
                    key={part}
                    onChange={(e) => {
                      setBirth((b) => ({ ...b, [part]: e.target.value }));
                      setLocalErr((x) => ({ ...x, birthDate: undefined }));
                    }}
                    value={birth[part]}
                  >
                    <option value="">{part === "d" ? t.day : part === "m" ? t.month : t.year}</option>
                    {(part === "d"
                      ? Array.from({ length: 31 }, (_, i) => i + 1)
                      : part === "m"
                        ? Array.from({ length: 12 }, (_, i) => i + 1)
                        : Array.from({ length: yearNow - 6 - 1920 + 1 }, (_, i) => yearNow - 6 - i)
                    ).map((n) => (
                      <option key={n} value={String(n)}>
                        {n}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
              {errText("birthDate") ? <span className="activation-field-error">{errText("birthDate")}</span> : null}
            </div>
          </div>

          <div className="act-step" data-step="account" hidden={cur !== "account"}>
            <FieldBox error={errText("email")} label={t.emailLabel}>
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
            {emailStatus === "checking" ? (
              <p className="act-email act-email-wait">
                <LoaderCircle aria-hidden="true" className="animate-spin" /> {t.emailChecking}
              </p>
            ) : emailStatus === "taken" ? (
              <p className="act-email act-email-taken" role="alert">
                {t.emailTaken} <Link href={loginHref}>{t.loginLink}</Link>
              </p>
            ) : emailStatus === "free" ? (
              <p className="act-email act-email-free">
                <Check aria-hidden="true" /> {t.emailFree}
              </p>
            ) : null}
            <FieldBox error={errText("password")} hint={t.passwordHint} label={t.passwordLabel}>
              <span className="activation-password">
                <input
                  autoComplete="new-password"
                  enterKeyHint={requiresCode ? "next" : "done"}
                  minLength={8}
                  name="password"
                  required
                  type={showPassword ? "text" : "password"}
                />
                <button aria-label={showPassword ? t.hidePw : t.showPw} onClick={() => setShowPassword((v) => !v)} type="button">
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </FieldBox>
            {requiresCode ? (
              <FieldBox error={errText("activationCode")} hint={t.codeHint} label={t.codeLabel}>
                <input autoCapitalize="characters" autoComplete="one-time-code" name="activationCode" required />
              </FieldBox>
            ) : null}
          </div>

          <div className="act-step" data-step="finish" hidden={cur !== "finish"}>
            <ul aria-label={t.badgesLabel} className="act-badges">
              {BADGE_KEYS.map((k) => {
                const Icon = ICONS[k];
                return (
                  <li data-on={earned.includes(k) ? "true" : undefined} key={k}>
                    <Icon aria-hidden="true" />
                    <span>{t.steps[k].badge}</span>
                  </li>
                );
              })}
            </ul>
            <label className="activation-consent">
              <input name="consent" required type="checkbox" />
              <span>
                {t.consentA}
                <Link href="/chinh-sach" target="_blank">
                  {t.consentLink}
                </Link>
                {t.consentB}
              </span>
            </label>
            {errText("consent") ? <p className="activation-field-error">{errText("consent")}</p> : null}
          </div>

          {generalError ? (
            <p className="activation-error" role="alert">
              {generalError} {state.emailExists ? <Link href={loginHref}>{t.loginLink}</Link> : null}
            </p>
          ) : null}

          {last ? (
            <button className="activation-submit" disabled={pending || !hydrated} key="gui" type="submit">
              {pending ? (
                <>
                  <LoaderCircle aria-hidden="true" className="animate-spin" /> {t.activating}
                </>
              ) : (
                <>
                  <Sparkles aria-hidden="true" /> {t.activate}
                </>
              )}
            </button>
          ) : (
            <button
              className="activation-submit"
              data-quiet={optionalEmpty ? "true" : undefined}
              disabled={!hydrated}
              key="tiep"
              onClick={optionalEmpty ? skip : next}
              type="button"
            >
              {optionalEmpty ? t.skip : t.next}
            </button>
          )}
          {optional && !optionalEmpty ? (
            <button className="act-skip" onClick={skip} type="button">
              {t.skipNow}
            </button>
          ) : null}
          <p className="activation-login-line">
            {t.loginLine} <Link href={loginHref}>{t.loginLink}</Link>
          </p>
        </form>
      </section>

      {lab !== "off" ? (
        <NanoLabDialog cardUrl={cardUrl} lang={lang} onClose={closeLab} />
      ) : null}

      {crop ? (
        <ImageCropper
          aspect={crop.kind === "photo" ? 1 : CARD_ASPECT}
          labels={t.crop}
          onCancel={() => setCrop(null)}
          onDone={(r) => void onCropped(r)}
          outWidth={crop.kind === "photo" ? 640 : 810}
          shape={crop.kind === "photo" ? "circle" : "rect"}
          src={crop.src}
        />
      ) : null}

      {toast ? (
        <div className="act-toast" key={toast.id} role="status">
          <Award aria-hidden="true" />
          <span>
            <small>{t.newBadge}</small>
            {toast.title}
          </span>
        </div>
      ) : null}
    </main>
  );
}

const noopSubscribe = () => () => undefined;

function FieldBox({ children, error, hint, label }: { children: ReactNode; error?: string; hint?: string; label: string }) {
  return (
    <label className="activation-field" data-invalid={error ? "true" : undefined}>
      <span className="activation-field-label">
        {label}
        {hint ? <small>{hint}</small> : null}
      </span>
      {children}
      {error ? <span className="activation-field-error">{error}</span> : null}
    </label>
  );
}
