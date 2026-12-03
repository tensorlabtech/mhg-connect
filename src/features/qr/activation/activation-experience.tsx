"use client";

import {
  Camera,
  ChevronDown,
  Eye,
  EyeOff,
  Leaf,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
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
import type { ActivationScene } from "./activation-scene";
import "./activation-experience.css";

type OrientationPermission = { requestPermission?: () => Promise<string> };

/** Thu nhỏ ảnh ngay trên máy trước khi gửi (tối đa 1024 px, JPEG) cho nhanh, kể cả ảnh 12 MP từ điện thoại. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.86),
  );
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
  const sceneRef = useRef<ActivationScene | null>(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, pending] = useActionState<
    ActivationSignupState,
    FormData
  >(activateWithSignupAction, { error: null });

  // Cảnh 3D chỉ tải trên trình duyệt (three.js tách thành gói riêng), dừng vẽ khi cuộn khỏi màn hình.
  useEffect(() => {
    let disposed = false;
    let io: IntersectionObserver | null = null;
    import("./activation-scene")
      .then(({ createActivationScene }) => {
        if (disposed || !canvasRef.current) return;
        const copy = heroRef.current?.querySelector(".activation-hero-copy");
        canvasRef.current.dataset.reserve = String(
          (copy?.getBoundingClientRect().height ?? 0) + 56,
        );
        sceneRef.current = createActivationScene(canvasRef.current, {
          cardUrl,
        });
        io = new IntersectionObserver(([entry]) =>
          sceneRef.current?.setPaused(!entry?.isIntersecting),
        );
        if (heroRef.current) io.observe(heroRef.current);
      })
      .catch(() => setSceneFailed(true));
    return () => {
      disposed = true;
      io?.disconnect();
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

  function askTilt() {
    const request = (
      globalThis.DeviceOrientationEvent as unknown as OrientationPermission
    )?.requestPermission;
    if (request) request.call(DeviceOrientationEvent).catch(() => undefined);
  }

  function start() {
    playWhoosh();
    askTilt();
    sceneRef.current?.launch();
    window.setTimeout(() => {
      document
        .getElementById("gioi-thieu")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 650);
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    const blob = await shrinkPhoto(file);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.delete("avatarPick");
    if (photo) data.set("avatar", photo.blob, "anh-dai-dien.jpg");
    playWhoosh(0.8);
    playChime();
    startTransition(() => formAction(data));
  }

  // Gõ lại ô nào thì lời báo lỗi của ô đó ẩn ngay, không đợi bấm Kích hoạt lần nữa.
  const [fixed, setFixed] = useState<{
    forState: ActivationSignupState | null;
    names: string[];
  }>({ forState: null, names: [] });
  const fixedNow = fixed.forState === state ? fixed.names : [];
  const err = Object.fromEntries(
    Object.entries(state.fields ?? {}).filter(([k]) => !fixedNow.includes(k)),
  ) as NonNullable<ActivationSignupState["fields"]>;
  function onFieldInput(name: string) {
    if (!name || fixedNow.includes(name)) return;
    setFixed({ forState: state, names: [...fixedNow, name] });
  }
  // Trước khi trang chạy xong JS, nút Kích hoạt khoá lại; form luôn gửi POST, mật khẩu không bao giờ lên đường dẫn.
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return (
    <main className="activation-page">
      <section className="activation-hero" ref={heroRef}>
        <canvas
          aria-hidden="true"
          className="activation-canvas"
          ref={canvasRef}
        />
        {sceneFailed ? (
          <div className="activation-fallback">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="Danh Thiết" src={DANH_THIET_LOGO_URL} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" className="activation-fallback-card" src={cardUrl} />
          </div>
        ) : null}
        <h1 className="sr-only">Kích hoạt thẻ Danh Thiết</h1>
        <div className="activation-hero-copy">
          <p className="activation-maker">{DANH_THIET_MAKER_LINE}</p>
          <p className="activation-lead">
            Thẻ của bạn đã sẵn sàng. Kích hoạt một lần, ai quét cũng lưu được số
            của bạn.
          </p>
          <button className="activation-cta" onClick={start} type="button">
            <Sparkles aria-hidden="true" /> Kích hoạt thẻ của bạn
          </button>
          <Link className="activation-login" href={loginHref}>
            Đã có tài khoản? Đăng nhập
          </Link>
        </div>
        <ChevronDown aria-hidden="true" className="activation-scroll-cue" />
      </section>

      <section className="activation-intro" id="gioi-thieu">
        <div className="activation-intro-row">
          <Leaf aria-hidden="true" />
          <p>
            <b>MHG – Tập đoàn Mai Hoa</b> làm vật liệu Nano Airpurity: bảo vệ
            khỏi virus, vi khuẩn và nấm trên những thứ bạn chạm mỗi ngày.
          </p>
        </div>
        <div className="activation-intro-row">
          <ShieldCheck aria-hidden="true" />
          <p>
            <b>Danh Thiết</b> là danh thiếp dán lưng điện thoại: người khác quét
            là lưu được số của bạn và xem hồ sơ, không cần cài ứng dụng.
          </p>
        </div>
        {cardElement ? (
          <p className="activation-element">
            Thẻ của bạn{cardName ? ` · ${cardName}` : ""} · sắc {cardElement}
          </p>
        ) : null}
      </section>

      <section
        aria-labelledby="kich-hoat-title"
        className="activation-form-wrap"
        id="kich-hoat"
      >
        <form
          action={formAction}
          className="activation-form"
          noValidate
          onInput={(e) => onFieldInput((e.target as HTMLInputElement).name)}
          onSubmit={submit}
        >
          <h2 id="kich-hoat-title">Kích hoạt thẻ</h2>
          <p className="activation-form-sub">
            Điền một lần là xong. Danh thiếp của bạn hiện ngay cho người quét.
          </p>
          <input name="token" type="hidden" value={token} />

          <label className="activation-photo">
            <span className="activation-photo-ring">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt="Ảnh của bạn" src={photo.url} />
              ) : (
                <Camera aria-hidden="true" />
              )}
            </span>
            <span className="activation-photo-text">
              {photo ? "Đổi ảnh" : "Thêm ảnh của bạn"}
              <small>Không bắt buộc, thêm sau cũng được</small>
            </span>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              name="avatarPick"
              onChange={(e) => void onPhoto(e.target.files?.[0])}
              type="file"
            />
          </label>

          <Field error={err.name} label="Họ và tên">
            <input
              autoComplete="name"
              name="name"
              placeholder="Nguyễn Văn An"
              required
            />
          </Field>
          <Field error={err.phone} label="Số điện thoại">
            <input
              autoComplete="tel"
              inputMode="tel"
              name="phone"
              placeholder="0912 345 678"
              required
              type="tel"
            />
          </Field>
          <Field
            error={err.birthDate}
            label="Ngày sinh"
            hint="Không hiện công khai"
          >
            <input autoComplete="bday" name="birthDate" type="date" />
          </Field>
          <Field error={err.email} label="Email">
            <input
              autoComplete="email"
              inputMode="email"
              name="email"
              placeholder="ten@gmail.com"
              required
              type="email"
            />
          </Field>
          <Field
            error={err.password}
            label="Mật khẩu"
            hint="Ít nhất 8 ký tự, để đăng nhập sửa thẻ sau này"
          >
            <span className="activation-password">
              <input
                autoComplete="new-password"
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
          </Field>
          {requiresCode ? (
            <Field
              error={err.activationCode}
              label="Mã kích hoạt"
              hint="In bên trong bao bì"
            >
              <input
                autoCapitalize="characters"
                autoComplete="one-time-code"
                name="activationCode"
                required
              />
            </Field>
          ) : null}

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

          {state.error ? (
            <p className="activation-error" role="alert">
              {state.error}{" "}
              {state.emailExists ? (
                <Link href={loginHref}>Đăng nhập</Link>
              ) : null}
            </p>
          ) : null}

          <button
            className="activation-submit"
            disabled={pending || !hydrated}
            type="submit"
          >
            {pending ? (
              <>
                <LoaderCircle aria-hidden="true" className="animate-spin" />{" "}
                Đang kích hoạt…
              </>
            ) : (
              "Kích hoạt"
            )}
          </button>
          <p className="activation-login-line">
            Đã có tài khoản?{" "}
            <Link href={loginHref}>Đăng nhập để kích hoạt</Link>
          </p>
        </form>
      </section>
    </main>
  );
}

const noopSubscribe = () => () => undefined;

function Field({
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
