import "server-only";

import { asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { qrActivationCodes, qrBatches, qrCodes, user } from "@/db/schema";

export async function getAdminQrBatches() {
  return db
    .select({
      activatedCount: sql<number>`(count(${qrCodes.id}) filter (where ${qrCodes.status} <> 'available'))::int`,
      createdAt: qrBatches.createdAt,
      createdByEmail: user.email,
      id: qrBatches.id,
      name: qrBatches.name,
      quantity: qrBatches.quantity,
    })
    .from(qrBatches)
    .leftJoin(user, eq(qrBatches.createdBy, user.id))
    .leftJoin(qrCodes, eq(qrCodes.batchId, qrBatches.id))
    .groupBy(qrBatches.id, user.id)
    .orderBy(desc(qrBatches.createdAt));
}

export async function getAdminQrBatch(id: string) {
  const [batch] = await db
    .select({
      createdAt: qrBatches.createdAt,
      createdByEmail: user.email,
      id: qrBatches.id,
      name: qrBatches.name,
      quantity: qrBatches.quantity,
    })
    .from(qrBatches)
    .leftJoin(user, eq(qrBatches.createdBy, user.id))
    .where(eq(qrBatches.id, id))
    .limit(1);
  if (!batch) return null;

  // Chỉ lấy trạng thái nhập mã (số lần sai, hạn tạm khoá); không bao giờ lấy bản băm.
  const items = await db
    .select({
      activatedAt: qrCodes.activatedAt,
      failedAttempts: qrActivationCodes.failedAttempts,
      id: qrCodes.id,
      lockedUntil: qrActivationCodes.lockedUntil,
      ownerEmail: user.email,
      serial: qrCodes.batchSerial,
      status: qrCodes.status,
      token: qrCodes.publicToken,
    })
    .from(qrCodes)
    .leftJoin(user, eq(qrCodes.ownerId, user.id))
    .leftJoin(qrActivationCodes, eq(qrActivationCodes.qrCodeId, qrCodes.id))
    .where(eq(qrCodes.batchId, id))
    .orderBy(asc(qrCodes.batchSerial));

  return { ...batch, items };
}
