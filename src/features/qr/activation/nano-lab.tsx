"use client";

import { ArrowRight, Microscope, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { DICT, type Lang } from "./activation-i18n";
import type { AgentKind, NanoLab } from "./nano-lab-scene";

/*
  Kính hiển vi 3D soi bề mặt thẻ, mở toàn màn hình (cùng cách làm "Phòng thí nghiệm nano" trên locla.vn):
  tự phóng ×1 → ×1.000 → ×100.000; khách chọn virus, vi khuẩn, nấm hay mùi để xem bề mặt nano phá vỡ nó,
  kèm con số thật trong phiếu kiểm nghiệm vật liệu Nano Airpurity (cùng bộ số liệu locla.vn/chung-nhan).
  Chế độ "showcase" (màn chúc mừng sau kích hoạt): tự lần lượt chiếu từng loại, có nút đi tiếp.
*/

const KINDS: AgentKind[] = ["hcov", "ecoli", "salmonella", "klebsiella", "staph", "fungi", "nh3", "tma"];
const SOURCE: Record<Lang, { alg: string; fiti: string }> = {
  en: { alg: "ALG (USA)", fiti: "FITI (Korea)" },
  vi: { alg: "ALG (Mỹ)", fiti: "FITI (Hàn Quốc)" },
  zh: { alg: "ALG（美国）", fiti: "FITI（韩国）" },
};
const NANO_COLORS = ["#d9dde3", "#c87a43", "#9fb6c9"];

/** Nút mở kính hiển vi. */
export function NanoLabButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button className="nl-open" onClick={onOpen} type="button">
      <Microscope aria-hidden="true" /> {label}
    </button>
  );
}

export function NanoLabDialog({
  cardUrl,
  lang = "vi",
  onClose,
  showcase,
}: {
  cardUrl: string;
  lang?: Lang;
  onClose: () => void;
  /** Màn chúc mừng: tự chiếu lần lượt các loại, nút cuối dẫn đi tiếp. */
  showcase?: { cta: string; onCta: () => void };
}) {
  const t = DICT[lang].labUi;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labRef = useRef<NanoLab | null>(null);
  const timers = useRef<number[]>([]);
  const [level, setLevel] = useState(0);
  const [kind, setKind] = useState<AgentKind>("hcov");
  const kindRef = useRef<AgentKind>("hcov");
  const [kills, setKills] = useState(0);
  const [failed, setFailed] = useState(false);
  const [auto, setAuto] = useState(Boolean(showcase));

  useEffect(() => {
    let gone = false;
    import("./nano-lab-scene")
      .then(({ createNanoLab }) => {
        if (gone || !canvasRef.current) return;
        labRef.current = createNanoLab(canvasRef.current, {
          cardUrl,
          onKill: () => setKills((v) => v + 1),
        });
        // tự phóng to như nhìn qua kính hiển vi
        timers.current = [
          window.setTimeout(() => setLevel(1), 1400),
          window.setTimeout(() => setLevel(2), 3800),
        ];
      })
      .catch(() => setFailed(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      gone = true;
      timers.current.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      labRef.current?.dispose();
      labRef.current = null;
    };
  }, [cardUrl, onClose]);

  useEffect(() => labRef.current?.setLevel(level), [level]);

  // chế độ trình chiếu: ở ×100.000 thì mỗi 5,5 giây đổi sang một loại khác
  useEffect(() => {
    if (!auto || level !== 2) return;
    const id = window.setInterval(() => {
      const next = KINDS[(KINDS.indexOf(kindRef.current) + 1) % KINDS.length];
      kindRef.current = next;
      labRef.current?.setKind(next);
      setKind(next);
      setKills(0);
    }, 5500);
    return () => window.clearInterval(id);
  }, [auto, level]);

  const stopAuto = () => {
    timers.current.forEach(clearTimeout);
    setAuto(false);
  };
  const agent = t.agents[kind];
  const source = kind === "hcov" ? SOURCE[lang].alg : SOURCE[lang].fiti;
  const lv = t.levels[level];

  return (
    <div aria-label={showcase ? t.showTitle : t.open} aria-modal="true" className="nl" role="dialog">
      <div className="nl-scope">
        <canvas className="nl-canvas" ref={canvasRef} />
        <div aria-hidden="true" className="nl-lens" />
        <div className="nl-read">
          {showcase ? <p className="nl-show">{t.showTitle}</p> : null}
          <p className="nl-zoom">{lv.zoom}</p>
          <p className="nl-name">{lv.name}</p>
        </div>
        {level === 2 ? (
          <p aria-live="polite" className="nl-kills">
            {t.broken} <b>{kills}</b>
          </p>
        ) : null}
        <button aria-label={t.close} className="nl-close" onClick={onClose} type="button">
          <X aria-hidden="true" />
        </button>
        <div className="nl-foot">
          {level === 2 ? (
            <ul className="nl-nano">
              {t.nano.map((label, i) => (
                <li key={label}>
                  <span style={{ background: NANO_COLORS[i] }} />
                  {label}
                </li>
              ))}
            </ul>
          ) : (
            <p>{failed ? t.failed : lv.note}</p>
          )}
        </div>
      </div>

      <div className="nl-panel">
        <div aria-label={t.magnification} className="nl-levels" role="radiogroup">
          {t.levels.map((l, i) => (
            <button
              aria-checked={level === i}
              key={l.zoom}
              onClick={() => {
                stopAuto();
                setLevel(i);
              }}
              role="radio"
              type="button"
            >
              {l.zoom}
            </button>
          ))}
        </div>
        <p className="nl-label">{t.drop}</p>
        <div aria-label={t.pick} className="nl-agents" role="radiogroup">
          {KINDS.map((k) => (
            <button
              aria-checked={kind === k}
              key={k}
              onClick={() => {
                stopAuto();
                kindRef.current = k;
                setKind(k);
                setKills(0);
                setLevel(2);
                labRef.current?.setKind(k);
              }}
              role="radio"
              type="button"
            >
              {t.agents[k].label}
            </button>
          ))}
        </div>
        <div className="nl-result" key={kind}>
          <p className="nl-result-type">
            {agent.type.toUpperCase()} · {t.result}
          </p>
          <p className="nl-result-name">{agent.label}</p>
          <p className="nl-result-value">{agent.value}</p>
          <p className="nl-result-src">
            {t.source(source)} ·{" "}
            <a href="https://locla.vn/chung-nhan" rel="noopener" target="_blank">
              {t.seeCert}
            </a>
          </p>
        </div>
        {showcase ? (
          <button className="nl-cta" onClick={showcase.onCta} type="button">
            {showcase.cta} <ArrowRight aria-hidden="true" />
          </button>
        ) : null}
        <p className="nl-note">{t.note}</p>
      </div>
    </div>
  );
}
