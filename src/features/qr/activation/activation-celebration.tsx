"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import { DICT, type Lang } from "./activation-i18n";
import type { ActivationScene } from "./activation-scene";
import { playChime, playWhoosh } from "./activation-sound";
import { NanoLabDialog } from "./nano-lab";
import { startTilt } from "./tilt-input";
import "./activation-experience.css";
import "./activation-steps.css";
import "./nano-lab.css";
import "./activation-extra.css";

/*
  Màn chúc mừng sau khi kích hoạt (trang riêng /q/[mã]/chuc-mung, vì kích hoạt xong máy chủ đã đăng nhập khách
  và trang mã chuyển sang hồ sơ công khai):
  1. Thẻ 3D phóng to giữa màn, lật mặt hồ sơ đã đủ ảnh, ảnh nền, tên, số; giấy màu rơi, tiếng chuông.
  2. Sau 3 giây tự mở kính hiển vi trình chiếu: thẻ của bạn diệt được những gì, ra sao, số liệu kiểm nghiệm.
  3. Nút "Vào trang của tôi" → trang sửa hồ sơ, có hướng dẫn chỉ tận nút.
  Kính hiển vi đặt ở cuối hành trình: lúc này khách đã sở hữu thẻ, đang vui, là lúc đáng nhớ nhất để khoe thẻ làm được gì.
*/

function load(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function ActivationCelebration({
  avatarUrl,
  backgroundUrl,
  cardUrl,
  email,
  lang,
  name,
  next,
  phone,
}: {
  avatarUrl: string | null;
  backgroundUrl: string | null;
  cardUrl: string;
  email: string;
  lang: Lang;
  name: string;
  next: string;
  phone: string;
}) {
  const t = DICT[lang];
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ActivationScene | null>(null);
  const [lab, setLab] = useState(false);

  useEffect(() => startTilt(), []);

  useEffect(() => {
    let gone = false;
    Promise.all([import("./activation-scene"), load(avatarUrl), load(backgroundUrl)]).then(
      ([{ createActivationScene }, photo, cover]) => {
        if (gone || !canvasRef.current) return;
        const scene = createActivationScene(canvasRef.current, { cardUrl, profile: true });
        sceneRef.current = scene;
        scene.setProfile({ badges: 6, cover, done: true, email, labels: t.card, name, phone, photo, total: 6 });
        // thẻ đứng ở nửa trên màn hình, chữ chúc mừng ở nửa dưới không che thẻ
        scene.showcase(1.6);
        window.setTimeout(() => {
          scene.celebrate();
          playChime();
          playWhoosh(0.6);
        }, 500);
      },
    );
    const timer = window.setTimeout(() => setLab(true), 5200);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [avatarUrl, backgroundUrl, cardUrl, email, name, phone, t]);

  const go = useCallback(() => router.push(next), [router, next]);

  return (
    <main className="activation-page act2 act-celebrate" lang={lang === "zh" ? "zh-CN" : lang}>
      <div aria-hidden="true" className="act-stage">
        <canvas className="activation-canvas" ref={canvasRef} />
      </div>
      <section aria-live="polite" className="act-done">
        <div aria-hidden="true" className="act-confetti">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} style={{ "--i": i } as CSSProperties} />
          ))}
        </div>
        <div className="act-done-box">
          <p className="act-done-title">{t.done.title(name.trim())}</p>
          <p className="act-done-sub">
            {t.done.sub} {t.done.shareHint}
          </p>
          <button className="activation-cta" onClick={() => setLab(true)} type="button">
            <Sparkles aria-hidden="true" /> {t.done.what}
          </button>
          <button className="act-done-go" onClick={go} type="button">
            {t.done.goPage} →
          </button>
        </div>
      </section>
      {lab ? (
        <NanoLabDialog
          cardUrl={cardUrl}
          lang={lang}
          onClose={() => setLab(false)}
          showcase={{ cta: t.done.goPage, onCta: go }}
        />
      ) : null}
    </main>
  );
}
