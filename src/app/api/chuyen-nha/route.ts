import { createHash, timingSafeEqual } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";

/*
  Xuất một lần toàn bộ dữ liệu để chuyển Danh Thiết sang hạ tầng mới (danhthiet.locla.vn), anh Quang Minh duyệt 06/12/2026.
  Chỉ trả dữ liệu khi gửi đúng mã bí mật (ở đây chỉ lưu SHA-256 của mã) và trước hạn; sau đó trả 404. Route sẽ bị xoá sau khi chuyển xong.
*/
export const dynamic = "force-dynamic";

const TOKEN_SHA256 = "60e05bd1b195af2f94112fa7197a5c88289058840ce7c6df9693756bc6250f55";
const UNTIL = Date.parse("2026-12-08T17:00:00Z");
const SKIP = new Set(["session", "verification", "qr_claim_rate_limits"]);

function allowed(request: Request) {
  if (Date.now() > UNTIL) return false;
  const token = request.headers.get("x-chuyen-nha") ?? "";
  if (token.length !== 64) return false;
  const got = createHash("sha256").update(token).digest();
  return timingSafeEqual(got, Buffer.from(TOKEN_SHA256, "hex"));
}

export async function POST(request: Request) {
  if (!allowed(request)) return new Response(null, { status: 404 });
  const names = (await db.execute(
    sql`select table_name::text as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
  )) as unknown as { name: string }[];
  const tables: Record<string, unknown> = {};
  for (const { name } of names) {
    if (SKIP.has(name) || !/^[a-z_][a-z0-9_]*$/.test(name)) continue;
    const rows = (await db.execute(
      sql.raw(`select coalesce(json_agg(t), '[]'::json) as rows from "${name}" t`),
    )) as unknown as { rows: unknown }[];
    tables[name] = rows[0]?.rows ?? [];
  }
  const ledger = (await db.execute(
    sql`select hash, created_at::text as created_at from drizzle.__drizzle_migrations order by id`,
  )) as unknown as unknown[];
  return Response.json(
    { at: new Date().toISOString(), ledger, tables },
    { headers: { "cache-control": "no-store" } },
  );
}