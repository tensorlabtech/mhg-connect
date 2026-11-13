import type { IssuedQrCode } from "@/features/admin/qr-batch-service";

/** Chống "CSV injection": ô bắt đầu bằng = + - @ sẽ không bị Excel coi là công thức. */
function cell(value: string | number | null) {
  const text = value === null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** File CSV mở được bằng Excel (UTF-8 có BOM), mỗi dòng là một sticker. */
export function issuedCodesCsv(items: IssuedQrCode[]) {
  const rows = [
    [
      "STT",
      "Mã QR trên sticker",
      "Đường link trong mã QR",
      "Mã kích hoạt (in trong bao bì)",
    ],
    ...items.map((item) => [
      item.serial,
      item.token,
      item.url,
      item.activationCode,
    ]),
  ];
  return `﻿${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function issuedCodesFileName(batchName: string, issuedAt: string) {
  const slug = batchName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `ma-kich-hoat-${slug || "lo-ma-qr"}-${issuedAt.slice(0, 10)}.csv`;
}
