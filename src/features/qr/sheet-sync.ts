import { createHash, timingSafeEqual } from "node:crypto";

import type { CardElement } from "@/features/qr/printed-cards";

/**
 * Sổ quản lý thẻ (Google Sheet) đọc trạng thái thẻ đã in qua /api/so-the.
 * Chỉ trả những gì cần để quản lý thẻ: không có email, số điện thoại, ngày sinh hay mã kích hoạt.
 */

/** Khoá ngắn hơn mức này coi như chưa cài, đường đọc bị tắt. */
export const SHEET_SYNC_KEY_MIN_LENGTH = 24;

export function isSheetSyncEnabled(
  expected: string | undefined,
): expected is string {
  return (
    typeof expected === "string" && expected.length >= SHEET_SYNC_KEY_MIN_LENGTH
  );
}

/** So khoá theo thời gian cố định (băm trước để hai chuỗi luôn cùng độ dài). */
export function isValidSheetKey(
  given: string | null,
  expected: string,
): boolean {
  if (!given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Tài khoản Google được đọc sổ khi chưa cài SHEET_SYNC_EMAILS: chủ sổ quản lý thẻ. */
export const DEFAULT_SHEET_SYNC_EMAILS = ["wangmeng015@gmail.com"];

export function parseSheetSyncEmails(value: string | undefined): string[] {
  const list = (value ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes("@"));
  return list.length ? list : DEFAULT_SHEET_SYNC_EMAILS;
}

/**
 * Ứng dụng Google được nhận token (aud): dự án Apps Script gắn với sổ. Trống thì chỉ xét email.
 * Cài SHEET_SYNC_AUDIENCES để thay danh sách này.
 */
export const DEFAULT_SHEET_SYNC_AUDIENCES: string[] = [];

export function parseList(
  value: string | undefined,
  fallback: string[],
): string[] {
  const list = (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length ? list : fallback;
}

export type GoogleTokenInfo = {
  aud?: string;
  email?: string;
  email_verified?: string | boolean;
  iss?: string;
  exp?: string | number;
};

/**
 * Google Apps Script gửi ID token của chủ sổ (ScriptApp.getIdentityToken), nên không phải
 * chép khoá bí mật nào vào Sheet. Token do Google kiểm (tokeninfo), ở đây chỉ xét kết quả.
 */
export function acceptGoogleTokenInfo(
  info: GoogleTokenInfo,
  allowedEmails: string[],
  nowMs: number,
  allowedAudiences: string[] = [],
): string | null {
  if (allowedAudiences.length && !allowedAudiences.includes(info.aud ?? "")) {
    return null;
  }
  const email = info.email?.toLowerCase();
  const verified =
    info.email_verified === true || info.email_verified === "true";
  const issuerOk =
    info.iss === "accounts.google.com" ||
    info.iss === "https://accounts.google.com";
  const exp = Number(info.exp);
  if (!email || !verified || !issuerOk) return null;
  if (!Number.isFinite(exp) || exp * 1000 <= nowMs) return null;
  return allowedEmails.includes(email) ? email : null;
}

export async function verifyGoogleIdToken(
  idToken: string,
  allowedEmails: string[],
  allowedAudiences: string[] = [],
): Promise<string | null> {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(idToken)) return null;
  try {
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const info = (await response.json()) as GoogleTokenInfo;
    return acceptGoogleTokenInfo(
      info,
      allowedEmails,
      Date.now(),
      allowedAudiences,
    );
  } catch {
    return null;
  }
}

export type SheetCardStatus =
  "chua_kich_hoat" | "da_kich_hoat" | "da_khoa" | "khong_co_tren_he_thong";

export type SheetCardSource = {
  token: string;
  status: string | null;
  activatedAt: Date | null;
  batchName: string | null;
  batchSerial: number | null;
  profileName: string | null;
  profileStatus: string | null;
  scanCount: number;
  lastScanAt: Date | null;
  designName: string | null;
  element: CardElement | null;
};

export type SheetCardRow = {
  token: string;
  trangThai: SheetCardStatus;
  kichHoatLuc: string | null;
  lo: string | null;
  soTrongLo: number | null;
  tenTrenHoSo: string | null;
  luotQuet: number;
  quetLanCuoi: string | null;
  tranh: string | null;
  sac: CardElement | null;
};

function toStatus(status: string | null): SheetCardStatus {
  if (status === "available") return "chua_kich_hoat";
  if (status === "active") return "da_kich_hoat";
  if (status === "locked") return "da_khoa";
  return "khong_co_tren_he_thong";
}

export function toSheetRow(source: SheetCardSource): SheetCardRow {
  return {
    token: source.token,
    trangThai: toStatus(source.status),
    kichHoatLuc: source.activatedAt ? source.activatedAt.toISOString() : null,
    lo: source.batchName,
    soTrongLo: source.batchSerial,
    // Tên chỉ đưa ra khi hồ sơ đã công khai (ai quét thẻ cũng thấy tên này).
    tenTrenHoSo:
      source.profileStatus === "published" ? source.profileName : null,
    luotQuet: source.scanCount,
    quetLanCuoi: source.lastScanAt ? source.lastScanAt.toISOString() : null,
    tranh: source.designName,
    sac: source.element,
  };
}
