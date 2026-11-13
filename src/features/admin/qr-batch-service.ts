import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  adminActions,
  qrActivationCodes,
  qrBatches,
  qrCodes,
} from "@/db/schema";
import {
  formatActivationCode,
  generateActivationCode,
  generatePublicToken,
  hashActivationCode,
} from "@/features/qr/activation-code";
import { getPublicQrUrl } from "@/features/qr/create-public-qr-svg";

/**
 * Việc tạo lô và cấp mã kích hoạt. File này KHÔNG phải "use server": các hàm ở đây nhận sẵn
 * `adminId` nên không được lộ ra thành endpoint. Chỉ gọi từ server action đã qua `requireAdmin`.
 */

export const QR_BATCH_MAX_QUANTITY = 500;

/** Mã vừa cấp, ở dạng đọc được. Chỉ tồn tại trong câu trả lời của lần tạo, không lưu ở đâu. */
export type IssuedQrCode = {
  activationCode: string;
  serial: number | null;
  token: string;
  url: string;
};

function isUniqueViolation(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    if ((current as { code?: unknown }).code === "23505") return true;
    seen.add(current);
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** Băm song song có giới hạn để tạo cả lô trong vài giây mà không chiếm hết bộ nhớ. */
async function issueCodes(count: number) {
  const codes = Array.from({ length: count }, generateActivationCode);
  const hashes = new Array<string>(count);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, count) }, async () => {
      while (next < count) {
        const index = next;
        next += 1;
        hashes[index] = await hashActivationCode(codes[index]);
      }
    }),
  );
  return { codes, hashes };
}

function uniqueTokens(count: number) {
  const tokens = new Set<string>();
  while (tokens.size < count) tokens.add(generatePublicToken());
  return [...tokens];
}

export async function createQrBatch({
  adminId,
  name,
  quantity,
}: {
  adminId: string;
  name: string;
  quantity: number;
}) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error("Invalid batch quantity.");
  }
  if (quantity > QR_BATCH_MAX_QUANTITY) {
    throw new Error("Batch quantity exceeds the limit.");
  }
  const { codes, hashes } = await issueCodes(quantity);

  for (let attempt = 0; ; attempt += 1) {
    const tokens = uniqueTokens(quantity);
    try {
      return await db.transaction(async (tx) => {
        const [batch] = await tx
          .insert(qrBatches)
          .values({ createdBy: adminId, name, quantity })
          .returning({
            createdAt: qrBatches.createdAt,
            id: qrBatches.id,
            name: qrBatches.name,
          });
        const rows = await tx
          .insert(qrCodes)
          .values(
            tokens.map((publicToken, index) => ({
              batchId: batch.id,
              batchSerial: index + 1,
              publicToken,
            })),
          )
          .returning({
            id: qrCodes.id,
            publicToken: qrCodes.publicToken,
            serial: qrCodes.batchSerial,
          });
        if (rows.length !== quantity) {
          throw new Error("Batch insert did not create every QR code.");
        }
        await tx.insert(qrActivationCodes).values(
          rows.map((row) => ({
            codeHash: hashes[row.serial! - 1],
            qrCodeId: row.id,
          })),
        );
        await tx.insert(adminActions).values(
          rows.map((row) => ({
            action: "batch-create",
            adminId,
            qrCodeId: row.id,
          })),
        );
        const items: IssuedQrCode[] = rows
          .map((row) => ({
            activationCode: formatActivationCode(codes[row.serial! - 1]),
            serial: row.serial,
            token: row.publicToken,
            url: getPublicQrUrl(row.publicToken),
          }))
          .sort((a, b) => (a.serial ?? 0) - (b.serial ?? 0));
        return { batch, items };
      });
    } catch (error) {
      // Trùng token gần như không thể xảy ra (2^59 khả năng); nếu có thì sinh lại cả lô.
      if (attempt < 2 && isUniqueViolation(error)) continue;
      throw error;
    }
  }
}

/**
 * Cấp mã kích hoạt mới cho các mã QR CHƯA kích hoạt (cả lô, hoặc một mã). Mã cũ hết hiệu lực
 * ngay, bộ đếm nhập sai về 0. Mã đã kích hoạt không bị đụng tới.
 */
export async function regenerateActivationCodes({
  adminId,
  scope,
}: {
  adminId: string;
  scope: { batchId: string } | { qrCodeId: string };
}) {
  const targets = await db
    .select({
      id: qrCodes.id,
      serial: qrCodes.batchSerial,
      token: qrCodes.publicToken,
    })
    .from(qrCodes)
    .innerJoin(qrActivationCodes, eq(qrActivationCodes.qrCodeId, qrCodes.id))
    .where(
      and(
        eq(qrCodes.status, "available"),
        "batchId" in scope
          ? eq(qrCodes.batchId, scope.batchId)
          : eq(qrCodes.id, scope.qrCodeId),
      ),
    )
    .orderBy(qrCodes.batchSerial);
  if (!targets.length) return [];

  const { codes, hashes } = await issueCodes(targets.length);
  return db.transaction(async (tx) => {
    const pairs = sql.join(
      targets.map(
        (target, index) => sql`(${target.id}::uuid, ${hashes[index]}::text)`,
      ),
      sql`, `,
    );
    // Một câu lệnh duy nhất; chỉ đổi mã của những QR vẫn còn "chưa kích hoạt" tại thời điểm ghi.
    const updated = (await tx.execute(sql`
      update ${qrActivationCodes} as a
      set code_hash = v.code_hash, failed_attempts = 0, locked_until = null, updated_at = now()
      from (values ${pairs}) as v(qr_code_id, code_hash)
      join ${qrCodes} as q on q.id = v.qr_code_id
      where a.qr_code_id = v.qr_code_id and q.status = 'available'
      returning a.qr_code_id as id
    `)) as unknown as { id: string }[];
    const changed = new Set(updated.map((row) => row.id));
    if (!changed.size) return [];
    await tx.insert(adminActions).values(
      [...changed].map((qrCodeId) => ({
        action: "activation-code-regenerate",
        adminId,
        qrCodeId,
      })),
    );
    return targets.flatMap<IssuedQrCode>((target, index) =>
      changed.has(target.id)
        ? [
            {
              activationCode: formatActivationCode(codes[index]),
              serial: target.serial,
              token: target.token,
              url: getPublicQrUrl(target.token),
            },
          ]
        : [],
    );
  });
}

/** Xoá bộ đếm nhập sai và bỏ tạm khoá cho một mã QR; mã kích hoạt giữ nguyên. */
export async function unlockQrActivation({
  adminId,
  qrCodeId,
}: {
  adminId: string;
  qrCodeId: string;
}) {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(qrActivationCodes)
      .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(qrActivationCodes.qrCodeId, qrCodeId))
      .returning({ id: qrActivationCodes.qrCodeId });
    if (!updated.length) return false;
    await tx
      .insert(adminActions)
      .values({ action: "activation-unlock", adminId, qrCodeId });
    return true;
  });
}
