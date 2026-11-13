import { z } from "zod";

import { getAdminQrBatch } from "@/features/admin/qr-batch-data";
import {
  createPublicQrSvg,
  getPublicQrUrl,
} from "@/features/qr/create-public-qr-svg";
import { getSession } from "@/lib/session";
import { createStoredZip } from "@/lib/zip-store";

export const dynamic = "force-dynamic";

/**
 * Tải ảnh QR (SVG, in nét ở mọi cỡ) của cả lô kèm danh sách token và link.
 * File này KHÔNG chứa mã kích hoạt: mã kích hoạt chỉ hiện một lần lúc tạo lô.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  // Người không phải admin nhận 404 như thể đường dẫn không tồn tại.
  if (session?.user.role !== "admin") {
    return new Response("Not found", { status: 404 });
  }
  const id = z.uuid().safeParse((await params).id);
  const batch = id.success ? await getAdminQrBatch(id.data) : null;
  if (!batch) return new Response("Not found", { status: 404 });

  const width = String(batch.items.length).length;
  const files = await Promise.all(
    batch.items.map(async (item) => ({
      data: await createPublicQrSvg(item.token),
      name: `${String(item.serial ?? 0).padStart(width, "0")}-${item.token}.svg`,
    })),
  );
  const list = [
    "STT,Ma QR tren sticker,Duong link trong ma QR",
    ...batch.items.map(
      (item) => `${item.serial ?? ""},${item.token},${getPublicQrUrl(item.token)}`,
    ),
  ].join("\r\n");
  const archive = createStoredZip([
    ...files,
    { data: `﻿${list}\r\n`, name: "danh-sach-ma-qr.csv" },
  ]);

  return new Response(archive, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="lo-ma-qr-${batch.id.slice(0, 8)}.zip"`,
      "Content-Length": String(archive.length),
      "Content-Type": "application/zip",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
