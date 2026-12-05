"use client";

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";

/*
  Cắt ảnh ngay trên máy: kéo để di chuyển, chụm hai ngón (hoặc kéo thanh) để phóng to.
  Khung tròn cho ảnh đại diện, khung chữ nhật đúng tỉ lệ thẻ 54 x 86 mm cho ảnh nền.
  Trả về ảnh JPEG đã cắt đúng cỡ (đỡ tốn dung lượng khi gửi).
*/

export type CropResult = { blob: Blob; url: string };

export function ImageCropper({
  aspect,
  labels,
  onCancel,
  onDone,
  outWidth,
  shape,
  src,
}: {
  aspect: number;
  labels: { title: string; zoom: string; done: string; cancel: string; hint: string };
  onCancel: () => void;
  onDone: (r: CropResult) => void;
  outWidth: number;
  shape: "circle" | "rect";
  src: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState({ h: 300, w: 300 });
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const [zoom, setZoom] = useState(1); // 1..4 so với cỡ vừa khung
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  // cỡ khung theo màn hình
  useEffect(() => {
    const fit = () => {
      const maxW = Math.min(window.innerWidth - 48, 380);
      const maxH = window.innerHeight * 0.56;
      let w = maxW;
      let h = w / aspect;
      if (h > maxH) {
        h = maxH;
        w = h * aspect;
      }
      setFrame({ h: Math.round(h), w: Math.round(w) });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [aspect]);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      setNat({ h: img.naturalHeight, w: img.naturalWidth });
    };
    img.src = src;
  }, [src]);

  const base = nat ? Math.max(frame.w / nat.w, frame.h / nat.h) : 1;

  // giữ ảnh luôn phủ kín khung
  const clampView = (s: number, x: number, y: number) => {
    if (!nat) return { s, x, y };
    const w = nat.w * s;
    const h = nat.h * s;
    return {
      s,
      x: Math.min(0, Math.max(frame.w - w, x)),
      y: Math.min(0, Math.max(frame.h - h, y)),
    };
  };

  // ảnh mới hoặc khung mới: căn giữa, vừa khung
  useEffect(() => {
    if (!nat) return;
    const s = base;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- căn lại khi ảnh hoặc khung đổi cỡ
    setView({ s, x: (frame.w - nat.w * s) / 2, y: (frame.h - nat.h * s) / 2 });
    setZoom(1);
  }, [nat, frame.w, frame.h, base]);

  function zoomTo(z: number, cx = frame.w / 2, cy = frame.h / 2) {
    const nz = Math.max(1, Math.min(4, z));
    setZoom(nz);
    setView((v) => {
      const s = base * nz;
      // giữ điểm (cx, cy) đứng yên khi phóng
      const ix = (cx - v.x) / v.s;
      const iy = (cy - v.y) / v.s;
      return clampView(s, cx - ix * s, cy - iy * s);
    });
  }

  function down(e: RPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  }
  function move(e: RPointerEvent<HTMLDivElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = e.currentTarget.getBoundingClientRect();
      zoomTo(pinch.current.zoom * (d / pinch.current.d), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      return;
    }
    setView((v) => clampView(v.s, v.x + cur.x - prev.x, v.y + cur.y - prev.y));
  }
  function up(e: RPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  }

  function finish() {
    const img = imgRef.current;
    if (!img || !nat) return;
    const outH = Math.round(outWidth / aspect);
    const c = document.createElement("canvas");
    c.width = outWidth;
    c.height = outH;
    const g = c.getContext("2d");
    if (!g) return;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, -view.x / view.s, -view.y / view.s, frame.w / view.s, frame.h / view.s, 0, 0, outWidth, outH);
    c.toBlob(
      (blob) => {
        if (blob) onDone({ blob, url: URL.createObjectURL(blob) });
      },
      "image/jpeg",
      0.88,
    );
  }

  return (
    <div aria-label={labels.title} aria-modal="true" className="cr" role="dialog">
      <p className="cr-title">{labels.title}</p>
      <div
        className="cr-frame"
        data-shape={shape}
        onPointerCancel={up}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onWheel={(e) => zoomTo(zoom * (e.deltaY < 0 ? 1.08 : 0.92))}
        style={{ height: frame.h, width: frame.w }}
      >
        {nat ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt=""
            draggable={false}
            src={src}
            style={{
              height: nat.h * view.s,
              transform: `translate(${view.x}px, ${view.y}px)`,
              width: nat.w * view.s,
            }}
          />
        ) : null}
        <span aria-hidden="true" className="cr-mask" />
      </div>
      <p className="cr-hint">{labels.hint}</p>
      <label className="cr-zoom">
        <span>{labels.zoom}</span>
        <input max={4} min={1} onChange={(e) => zoomTo(Number(e.target.value))} step={0.01} type="range" value={zoom} />
      </label>
      <div className="cr-actions">
        <button className="cr-cancel" onClick={onCancel} type="button">
          {labels.cancel}
        </button>
        <button className="cr-done" disabled={!nat} onClick={finish} type="button">
          {labels.done}
        </button>
      </div>
    </div>
  );
}
