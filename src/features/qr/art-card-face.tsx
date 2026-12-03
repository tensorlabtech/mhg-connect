import type { CSSProperties } from "react";
import { cn } from "cn";

import {
  DANH_THIET_LOGO_URL,
  DANH_THIET_MAKER_LINE,
} from "@/features/enterprise/enterprise-branding";
import {
  ELEMENT_GENERATES,
  type ArtCardDesign,
} from "@/features/qr/printed-cards";
import "./art-card-face.css";

/** Màu mực từng tranh (khung QR, chữ trên thẻ) — đúng màu đã dùng khi in. */
const INK: Record<string, string> = {
  "kim-chim-ac-la": "#26303b",
  "kim-hoa-hanh-nhan": "#1d3b4a",
  "thuy-dem-day-sao": "#13264d",
  "thuy-hoa-sung-xanh": "#1a2f55",
  "moc-nhung-cay-bach": "#153324",
  "moc-ao-sung": "#1c4228",
  "hoa-vuon-nho-do": "#4f1710",
  "hoa-hoang-hon-london": "#3b1838",
  "tho-hoa-huong-duong": "#4a2f0c",
  "tho-dong-rom-cuoi-ha": "#4b3214",
};

/**
 * Thẻ Danh Thiết dọc mặc định (giống hệt bố cục thẻ in sẵn): nền tranh, logo Danh Thiết, mã QR của chính
 * mã này, nhãn sắc ngũ hành và dòng bảo vệ. Dùng cho người chưa có thẻ in sẵn (trang hồ sơ, bảng quản lý).
 */
export function ArtCardFace({
  className,
  design,
  label,
  svg,
}: {
  className?: string;
  design: ArtCardDesign;
  label: string;
  svg: string;
}) {
  const ink = INK[design.id] ?? "#153324";
  return (
    <div
      aria-label={label}
      className={cn("art-card-face", className)}
      data-art-card={design.id}
      role="img"
      style={{ "--art-ink": ink } as CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" className="art-card-bg" src={`/the-mau/${design.id}.webp`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt="Danh Thiết"
        className="art-card-logo"
        src={DANH_THIET_LOGO_URL}
      />
      <span className="art-card-by">{DANH_THIET_MAKER_LINE}</span>
      <div className="art-card-plate">
        <div
          className="art-card-qr"
          data-card-qr
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <span>QUÉT ĐỂ KẾT NỐI</span>
      </div>
      <p className="art-card-tag">
        <span>
          <b>Sắc {design.element}</b> · hợp mệnh {design.element},{" "}
          {ELEMENT_GENERATES[design.element]}
        </span>
      </p>
      <p className="art-card-claim">
        <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
          <path
            d="M12 2.2 4 5.3v6.2c0 5 3.3 8.9 8 10.3 4.7-1.4 8-5.3 8-10.3V5.3L12 2.2Z"
            fill="#1b7a3d"
          />
          <path
            d="m8.2 12.2 2.7 2.7 5-5.4"
            stroke="#f7f0e2"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.1"
          />
        </svg>
        <span>
          Bảo vệ khỏi virus,
          <br />
          vi khuẩn và nấm
        </span>
      </p>
    </div>
  );
}
