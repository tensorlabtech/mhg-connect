"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";

import "./guided-tour.css";

/*
  Hướng dẫn tận tay sau khi kích hoạt (kiểu coach mark của các app lớn): làm tối cả trang, khoét sáng đúng nút
  cần bấm, vòng sáng nhấp nháy quanh nút, một đường kẻ từ khung lời dẫn chỉ thẳng vào nút. Theo tiếng khách đã
  chọn ở trang kích hoạt (cookie dt_lang). Bước nào không tìm thấy nút trên màn hình thì tự bỏ qua.
*/

type Lang = "vi" | "en" | "zh";
type TourStep = { selector: string; title: Record<Lang, string>; text: Record<Lang, string> };

const STEPS: TourStep[] = [
  {
    selector: ".profile-avatar",
    text: {
      en: "Tap your photo to change it or adjust the frame.",
      vi: "Bấm vào ảnh để đổi ảnh đại diện hoặc chỉnh lại khung.",
      zh: "点击照片即可更换头像或调整取景。",
    },
    title: { en: "Your photo", vi: "Ảnh của bạn", zh: "您的照片" },
  },
  {
    selector: "[data-editable]",
    text: {
      en: "Tap any text to edit it right on the page: job title, company, introduction…",
      vi: "Bấm vào chữ bất kỳ để sửa ngay trên trang: chức danh, công ty, lời giới thiệu…",
      zh: "点击任意文字即可直接在页面上修改：职位、公司、简介……",
    },
    title: { en: "Edit right here", vi: "Sửa ngay tại chỗ", zh: "直接修改" },
  },
  {
    selector: '[data-tour="giao-dien"]',
    text: {
      en: "Change the look and style, and turn on English or Chinese for visitors from abroad.",
      vi: "Đổi giao diện, phong cách, và bật bản tiếng Anh, tiếng Trung cho khách nước ngoài.",
      zh: "更换外观与风格，并为外国访客开启英文或中文版本。",
    },
    title: { en: "Look & languages", vi: "Giao diện và ngôn ngữ", zh: "外观与语言" },
  },
  {
    selector: '[data-tour="xem"]',
    text: {
      en: "See your page exactly as people who scan your card will see it.",
      vi: "Xem trang đúng như người quét thẻ của bạn sẽ thấy.",
      zh: "以扫码访客的视角查看您的主页。",
    },
    title: { en: "Preview", vi: "Xem như khách", zh: "预览" },
  },
  {
    selector: '[data-tour="luu"]',
    text: {
      en: "Done editing? Tap Save so every scan shows the latest version.",
      vi: "Sửa xong bấm Lưu để người quét luôn thấy bản mới nhất.",
      zh: "修改完成后点击保存，扫码即可看到最新版本。",
    },
    title: { en: "Save", vi: "Lưu", zh: "保存" },
  },
  {
    selector: '[data-tour="ve"]',
    text: {
      en: "Your dashboard: the card you hold, how many scans, and custom printing (from 4 cards).",
      vi: "Về trang quản lý: thẻ bạn đang cầm, số lượt quét, đặt in thẻ theo ý bạn (từ 4 thẻ).",
      zh: "回到管理页：您手中的卡片、扫码次数，以及定制印刷（4 张起）。",
    },
    title: { en: "Dashboard", vi: "Trang quản lý", zh: "管理页" },
  },
];

const UI: Record<Lang, { next: string; back: string; skip: string; done: string; of: (a: number, b: number) => string }> = {
  en: { back: "Back", done: "Got it", next: "Next", of: (a, b) => `${a}/${b}`, skip: "Skip" },
  vi: { back: "Quay lại", done: "Đã hiểu", next: "Tiếp", of: (a, b) => `${a}/${b}`, skip: "Bỏ qua" },
  zh: { back: "上一步", done: "知道了", next: "下一步", of: (a, b) => `${a}/${b}`, skip: "跳过" },
};

function readLang(): Lang {
  const m = typeof document !== "undefined" ? document.cookie.match(/(?:^|; )dt_lang=(vi|en|zh)/) : null;
  return (m?.[1] as Lang) ?? "vi";
}

function visible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

type Box = { x: number; y: number; w: number; h: number };

export function GuidedTour({ onFinish }: { onFinish?: () => void }) {
  const [lang] = useState<Lang>(readLang);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ h: 800, w: 400 });
  const [open, setOpen] = useState(true);

  // chỉ giữ các bước có nút thật đang hiện (trang vẽ xong mới tìm)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSteps(STEPS.filter((s) => visible(document.querySelector(s.selector))));
    }, 700);
    const url = new URL(window.location.href);
    url.searchParams.delete("moi");
    window.history.replaceState(null, "", url.toString());
    return () => window.clearTimeout(timer);
  }, []);

  const measure = useCallback(() => {
    const s = steps[i];
    if (!s) return;
    const el = document.querySelector(s.selector);
    if (!visible(el)) return;
    const r = el.getBoundingClientRect();
    const pad = 6;
    setBox({ h: r.height + pad * 2, w: r.width + pad * 2, x: r.left - pad, y: r.top - pad });
    setVp({ h: window.innerHeight, w: window.innerWidth });
  }, [steps, i]);

  useLayoutEffect(() => {
    const s = steps[i];
    if (!s) return;
    const el = document.querySelector(s.selector);
    if (el instanceof HTMLElement) {
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > window.innerHeight - 220) el.scrollIntoView({ block: "center" });
    }
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [steps, i, measure]);

  const finish = () => {
    setOpen(false);
    onFinish?.();
  };

  if (!open || !steps.length || !box) return null;
  const s = steps[i];
  const ui = UI[lang];
  const last = i === steps.length - 1;

  // khung lời dẫn: dưới nút nếu còn chỗ, không thì trên; nằm gọn trong màn hình
  const cardW = Math.min(320, vp.w - 24);
  const below = box.y + box.h + 190 < vp.h;
  const cardX = Math.min(Math.max(12, box.x + box.w / 2 - cardW / 2), vp.w - cardW - 12);
  const cardY = below ? box.y + box.h + 64 : Math.max(12, box.y - 64 - 170);
  // đường kẻ từ khung lời dẫn tới nút
  const tx = box.x + box.w / 2;
  const ty = below ? box.y + box.h : box.y;
  const fx = Math.min(Math.max(cardX + 24, tx), cardX + cardW - 24);
  const fy = below ? cardY : cardY + 170;

  return (
    <div aria-live="polite" className="gt" role="dialog">
      <svg className="gt-svg" height={vp.h} width={vp.w}>
        <defs>
          <mask id="gt-hole">
            <rect fill="white" height={vp.h} width={vp.w} />
            <rect fill="black" height={box.h} rx={12} width={box.w} x={box.x} y={box.y} />
          </mask>
        </defs>
        <rect fill="rgba(2,8,5,0.72)" height={vp.h} mask="url(#gt-hole)" width={vp.w} />
        <line className="gt-line" x1={fx} x2={tx} y1={fy} y2={ty} />
        <circle className="gt-dot" cx={tx} cy={ty} r={5} />
      </svg>
      <div className="gt-ring" style={{ height: box.h, left: box.x, top: box.y, width: box.w }} />
      <div className="gt-card" key={i} style={{ left: cardX, top: cardY, width: cardW }}>
        <p className="gt-count">{ui.of(i + 1, steps.length)}</p>
        <p className="gt-title">{s.title[lang]}</p>
        <p className="gt-text">{s.text[lang]}</p>
        <div className="gt-actions">
          {i > 0 ? (
            <button className="gt-ghost" onClick={() => setI(i - 1)} type="button">
              {ui.back}
            </button>
          ) : (
            <button className="gt-ghost" onClick={finish} type="button">
              {ui.skip}
            </button>
          )}
          <button className="gt-main" onClick={() => (last ? finish() : setI(i + 1))} type="button">
            {last ? ui.done : ui.next}
          </button>
        </div>
      </div>
    </div>
  );
}
