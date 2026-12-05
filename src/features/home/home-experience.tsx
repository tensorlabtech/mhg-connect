"use client";

import {
  ChevronDown,
  Leaf,
  LogIn,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  DANH_THIET_LOGO_URL,
  DANH_THIET_MAKER_LINE,
} from "@/features/enterprise/enterprise-branding";
import type { ActivationScene } from "@/features/qr/activation/activation-scene";
import { playWhoosh } from "@/features/qr/activation/activation-sound";
import {
  askTiltFromTap,
  startTilt,
  type TiltStatus,
} from "@/features/qr/activation/tilt-input";
import "@/features/qr/activation/activation-experience.css";
import "@/features/qr/activation/activation-steps.css";
import "@/features/qr/activation/nano-lab.css";
import {
  NanoLabButton,
  NanoLabDialog,
} from "@/features/qr/activation/nano-lab";

/**
 * Trang chủ Danh Thiết: cùng cảnh 3D với trang kích hoạt (chữ Danh Thiết nổi khối, tấm thẻ mẫu nghiêng
 * theo máy, bụi sáng), nút xem danh thiếp mẫu, đăng nhập, tạo tài khoản; kéo xuống là giới thiệu ngắn.
 */
export function HomeExperience({ demoHref }: { demoHref: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<ActivationScene | null>(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [tiltStatus, setTiltStatus] = useState<TiltStatus>("idle");
  const [labOpen, setLabOpen] = useState(false);
  const router = useRouter();

  // Nghiêng theo tay: Android chạy ngay; iPhone hỏi ở lần chạm đầu tiên rồi nhớ trên máy.
  useEffect(() => startTilt(setTiltStatus), []);

  useEffect(() => {
    let disposed = false;
    let io: IntersectionObserver | null = null;
    import("@/features/qr/activation/activation-scene")
      .then(({ createActivationScene }) => {
        if (disposed || !canvasRef.current) return;
        const copy = heroRef.current?.querySelector(".activation-hero-copy");
        canvasRef.current.dataset.reserve = String(
          (copy?.getBoundingClientRect().height ?? 0) + 56,
        );
        sceneRef.current = createActivationScene(canvasRef.current, {
          cardUrl: "/the-mau/the-mau-dem-day-sao.webp",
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
  }, []);

  function openDemo() {
    playWhoosh();
    askTiltFromTap();
    sceneRef.current?.launch();
    window.setTimeout(() => router.push(demoHref), 900);
  }

  return (
    <main className="activation-page">
      {tiltStatus === "needs-tap" ? (
        <button
          className="act-tilt-chip"
          onClick={askTiltFromTap}
          type="button"
        >
          <Smartphone aria-hidden="true" />
          Chạm vào màn hình để thẻ 3D nghiêng theo tay
        </button>
      ) : null}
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
          </div>
        ) : null}
        <h1 className="sr-only">Danh Thiết — danh thiếp dán lưng điện thoại</h1>
        <div className="activation-hero-copy">
          <p className="activation-maker">{DANH_THIET_MAKER_LINE}</p>
          <p className="activation-lead">
            Danh thiếp dán lưng điện thoại: ai quét cũng lưu được số của bạn,
            xem hồ sơ của bạn.
          </p>
          <button className="activation-cta" onClick={openDemo} type="button">
            <Sparkles aria-hidden="true" /> Xem danh thiếp mẫu
          </button>
          <div className="home-auth-row">
            <Link className="home-auth-link" href="/login">
              <LogIn aria-hidden="true" /> Đăng nhập
            </Link>
            <Link className="home-auth-link" href="/register">
              <UserPlus aria-hidden="true" /> Tạo tài khoản
            </Link>
          </div>
          <NanoLabButton
            label="Soi bề mặt thẻ ×100.000"
            onOpen={() => {
              askTiltFromTap();
              sceneRef.current?.setPaused(true);
              setLabOpen(true);
            }}
          />
        </div>
        <ChevronDown aria-hidden="true" className="activation-scroll-cue" />
      </section>

      <section className="activation-intro">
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
        <div className="activation-intro-row">
          <Sparkles aria-hidden="true" />
          <p>
            <b>Bộ 5 sắc ngũ hành</b>: 10 tranh Van Gogh, Monet chia theo Kim,
            Thủy, Mộc, Hỏa, Thổ — chọn thẻ hợp mệnh của bạn.
          </p>
        </div>
      </section>
      {labOpen ? (
        <NanoLabDialog
          cardUrl="/the-mau/the-mau-dem-day-sao.webp"
          onClose={() => {
            setLabOpen(false);
            sceneRef.current?.setPaused(false);
          }}
        />
      ) : null}
    </main>
  );
}
