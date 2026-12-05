"use client";

import { Microscope, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { AgentKind, NanoLab } from "./nano-lab-scene";

/*
  "Soi bề mặt thẻ ×100.000": kính hiển vi 3D mở toàn màn hình. Tự phóng ×1 → ×1.000 → ×100.000, khách chọn một loại
  virus, vi khuẩn, nấm hay mùi, xem bề mặt nano phá vỡ nó, kèm con số thật trong phiếu kiểm nghiệm vật liệu
  Nano Airpurity (cùng bộ số liệu trang locla.vn/chung-nhan).
*/

const LEVELS = [
  { name: "Thẻ của bạn", note: "Tấm thẻ Danh Thiết dán lưng điện thoại.", zoom: "×1" },
  { name: "Sợi vải", note: "Vải không dệt Freetex: hàng nghìn sợi đan chéo, lấp lánh hạt nano.", zoom: "×1.000" },
  { name: "Bề mặt nano", note: "Hạt bạc, đồng, kẽm trên sợi vải hút mầm bệnh và phân tử mùi về, rồi phá vỡ chúng.", zoom: "×100.000" },
];

const AGENTS: { kind: AgentKind; label: string; type: string; value: string; source: string }[] = [
  { kind: "hcov", label: "Virus cảm lạnh HCoV-229E", source: "ALG (Mỹ)", type: "Virus", value: "chống 99,99% sau 60 phút" },
  { kind: "ecoli", label: "E. coli", source: "FITI (Hàn Quốc)", type: "Vi khuẩn", value: "> 99,9999% sau 24 giờ" },
  { kind: "salmonella", label: "Salmonella", source: "FITI (Hàn Quốc)", type: "Vi khuẩn", value: "> 99,999% sau 24 giờ" },
  { kind: "klebsiella", label: "Klebsiella pneumoniae", source: "FITI (Hàn Quốc)", type: "Vi khuẩn", value: "> 99,999% sau 24 giờ" },
  { kind: "staph", label: "Tụ cầu vàng", source: "FITI (Hàn Quốc)", type: "Vi khuẩn", value: "> 99,99% sau 24 giờ" },
  { kind: "fungi", label: "Nấm mốc", source: "FITI (Hàn Quốc)", type: "Nấm", value: "5 chủng: bảo vệ trên 90% bề mặt" },
  { kind: "nh3", label: "Mùi khai (amoniac)", source: "FITI (Hàn Quốc)", type: "Mùi", value: "khử 99,8%" },
  { kind: "tma", label: "Mùi tanh cá", source: "FITI (Hàn Quốc)", type: "Mùi", value: "khử 99,6%" },
];
const NANO = [
  { color: "#d9dde3", label: "Bạc (Ag)" },
  { color: "#c87a43", label: "Đồng (Cu)" },
  { color: "#9fb6c9", label: "Kẽm (Zn)" },
];

/** Nút mở kính hiển vi (đặt ở màn đầu). */
export function NanoLabButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button className="nl-open" onClick={onOpen} type="button">
      <Microscope aria-hidden="true" /> Soi bề mặt thẻ ×100.000
    </button>
  );
}

export function NanoLabDialog({
  cardUrl,
  onClose,
}: {
  cardUrl: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labRef = useRef<NanoLab | null>(null);
  const timers = useRef<number[]>([]);
  const [level, setLevel] = useState(0);
  const [kind, setKind] = useState<AgentKind>("hcov");
  const [kills, setKills] = useState(0);
  const [failed, setFailed] = useState(false);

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
          window.setTimeout(() => setLevel(1), 1200),
          window.setTimeout(() => setLevel(2), 3400),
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

  const stopAuto = () => timers.current.forEach(clearTimeout);
  const agent = AGENTS.find((a) => a.kind === kind) ?? AGENTS[0];

  return (
    <div aria-label="Soi bề mặt thẻ" aria-modal="true" className="nl" role="dialog">
      <div className="nl-scope">
        <canvas className="nl-canvas" ref={canvasRef} />
        <div aria-hidden="true" className="nl-lens" />
        <div className="nl-read">
          <p className="nl-zoom">{LEVELS[level].zoom}</p>
          <p className="nl-name">{LEVELS[level].name}</p>
        </div>
        {level === 2 ? (
          <p aria-live="polite" className="nl-kills">
            Đã phá vỡ <b>{kills}</b>
          </p>
        ) : null}
        <button aria-label="Đóng kính hiển vi" className="nl-close" onClick={onClose} type="button">
          <X aria-hidden="true" />
        </button>
        <div className="nl-foot">
          {level === 2 ? (
            <ul className="nl-nano">
              {NANO.map((n) => (
                <li key={n.label}>
                  <span style={{ background: n.color }} />
                  {n.label}
                </li>
              ))}
            </ul>
          ) : (
            <p>{failed ? "Máy này chưa chạy được hình 3D." : LEVELS[level].note}</p>
          )}
        </div>
      </div>

      <div className="nl-panel">
        <div aria-label="Độ phóng đại" className="nl-levels" role="radiogroup">
          {LEVELS.map((l, i) => (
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
        <p className="nl-label">Thả xuống bề mặt nano</p>
        <div aria-label="Chọn vi sinh vật hoặc mùi" className="nl-agents" role="radiogroup">
          {AGENTS.map((a) => (
            <button
              aria-checked={kind === a.kind}
              key={a.kind}
              onClick={() => {
                stopAuto();
                setKind(a.kind);
                setKills(0);
                setLevel(2);
                labRef.current?.setKind(a.kind);
              }}
              role="radio"
              type="button"
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="nl-result">
          <p className="nl-result-type">{agent.type.toUpperCase()} · KẾT QUẢ KIỂM NGHIỆM</p>
          <p className="nl-result-name">{agent.label}</p>
          <p className="nl-result-value">{agent.value}</p>
          <p className="nl-result-src">
            Vật liệu Nano Airpurity, kiểm nghiệm bởi {agent.source} ·{" "}
            <a href="https://locla.vn/chung-nhan" rel="noopener" target="_blank">
              xem phiếu gốc
            </a>
          </p>
        </div>
        <p className="nl-note">
          Hình 3D mô phỏng minh hoạ cơ chế, không phải ảnh chụp kính hiển vi. Con số lấy từ phiếu kiểm nghiệm trong phòng
          thí nghiệm; hiệu quả thực tế tuỳ điều kiện sử dụng.
        </p>
      </div>
    </div>
  );
}
