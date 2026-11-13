"use server";

import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import {
  profiles,
  qrActivationCodes,
  qrClaimRateLimits,
  qrCodes,
} from "@/db/schema";
import {
  activationLockSeconds,
  normalizeActivationCode,
  verifyActivationCode,
} from "@/features/qr/activation-code";
import { requireSession } from "@/lib/session";

const claimSchema = z.object({
  token: z.string().trim().min(1).max(160),
  profileId: z.union([z.literal("new"), z.uuid()]).default("new"),
});

type ClaimOutcome =
  | "claimed"
  | "claim-conflict"
  | "code-format"
  | "code-invalid"
  | "code-locked"
  | "code-unavailable";

export async function claimQrAction(formData: FormData) {
  const parsed = claimSchema.safeParse({
    token: formData.get("token"),
    profileId: formData.get("profileId") || "new",
  });

  if (!parsed.success) {
    redirect("/?error=invalid-token");
  }

  const session = await requireSession(`/q/${parsed.data.token}`);
  const now = Date.now();
  const bucketStart = new Date(Math.floor(now / 60_000) * 60_000);
  const [rateLimit] = await db
    .insert(qrClaimRateLimits)
    .values({ userId: session.user.id, bucketStart })
    .onConflictDoUpdate({
      target: [qrClaimRateLimits.userId, qrClaimRateLimits.bucketStart],
      set: { attempts: sql`${qrClaimRateLimits.attempts} + 1` },
    })
    .returning({ attempts: qrClaimRateLimits.attempts });

  after(async () => {
    await db
      .delete(qrClaimRateLimits)
      .where(lt(qrClaimRateLimits.bucketStart, new Date(now - 86_400_000)))
      .catch(() => undefined);
  });

  const tokenPath = `/q/${encodeURIComponent(parsed.data.token)}`;
  if (rateLimit.attempts > 10) {
    redirect(`${tokenPath}?error=rate-limit`);
  }
  const selectedProfileId =
    parsed.data.profileId === "new" ? null : parsed.data.profileId;

  if (selectedProfileId) {
    const [ownedProfile] = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(
        and(
          eq(profiles.id, selectedProfileId),
          eq(profiles.ownerId, session.user.id),
          eq(profiles.status, "published"),
        ),
      )
      .limit(1);

    if (!ownedProfile) {
      redirect(`${tokenPath}?error=profile-owner`);
    }
  }

  const outcome = await claimQr({
    activationCode: formData.get("activationCode"),
    ownerId: session.user.id,
    profileId: selectedProfileId,
    token: parsed.data.token,
  });

  if (outcome !== "claimed") {
    redirect(`${tokenPath}?error=${outcome}`);
  }

  redirect(
    selectedProfileId
      ? `/profiles/${selectedProfileId}/edit?linked=${encodeURIComponent(parsed.data.token)}`
      : `/profiles/new?qr=${encodeURIComponent(parsed.data.token)}`,
  );
}

/**
 * Nhận quyền sở hữu một mã QR còn trống. Mã thuộc lô có mã kích hoạt thì phải nhập đúng mã in
 * trong bao bì. Cả bước kiểm tra lẫn bước đếm lần sai chạy trong một giao dịch có khoá dòng
 * (SELECT … FOR UPDATE), nên gửi nhiều yêu cầu song song cũng không thử được quá số lần cho phép.
 */
async function claimQr({
  activationCode,
  ownerId,
  profileId,
  token,
}: {
  activationCode: FormDataEntryValue | null;
  ownerId: string;
  profileId: string | null;
  token: string;
}): Promise<ClaimOutcome> {
  return db.transaction(async (tx) => {
    const [qr] = await tx
      .select({ id: qrCodes.id })
      .from(qrCodes)
      .where(
        and(
          eq(qrCodes.publicToken, token),
          eq(qrCodes.status, "available"),
          isNull(qrCodes.ownerId),
        ),
      )
      .limit(1);
    if (!qr) return "claim-conflict";

    const [activation] = await tx
      .select({
        codeHash: qrActivationCodes.codeHash,
        failedAttempts: qrActivationCodes.failedAttempts,
        lockedUntil: qrActivationCodes.lockedUntil,
      })
      .from(qrActivationCodes)
      .where(eq(qrActivationCodes.qrCodeId, qr.id))
      .for("update");

    if (activation) {
      const checkedAt = new Date();
      if (activation.lockedUntil && activation.lockedUntil > checkedAt) {
        return "code-locked";
      }
      const code = normalizeActivationCode(activationCode);
      // Sai dạng (thiếu ký tự, ký tự lạ) thì chắc chắn không thể đúng: báo lại, không trừ lượt.
      if (!code) return "code-format";

      const check = await verifyActivationCode(code, activation.codeHash);
      if (check === "unavailable") {
        console.error("QR activation code hash cannot be verified", qr.id);
        return "code-unavailable";
      }
      if (check === "mismatch") {
        const failedAttempts = activation.failedAttempts + 1;
        const lockSeconds = activationLockSeconds(failedAttempts);
        await tx
          .update(qrActivationCodes)
          .set({
            failedAttempts,
            lockedUntil: lockSeconds
              ? new Date(checkedAt.getTime() + lockSeconds * 1000)
              : null,
            updatedAt: checkedAt,
          })
          .where(eq(qrActivationCodes.qrCodeId, qr.id));
        return lockSeconds ? "code-locked" : "code-invalid";
      }
    }

    const [claimed] = await tx
      .update(qrCodes)
      .set({
        ownerId,
        activeProfileId: profileId,
        status: "active",
        activatedAt: new Date(),
        updatedAt: new Date(),
        version: sql`${qrCodes.version} + 1`,
      })
      .where(
        and(
          eq(qrCodes.id, qr.id),
          eq(qrCodes.status, "available"),
          isNull(qrCodes.ownerId),
          // Mã có mã kích hoạt không bao giờ đi được qua nhánh "không cần mã".
          activation
            ? undefined
            : sql`not exists (select 1 from ${qrActivationCodes} where ${qrActivationCodes.qrCodeId} = ${qrCodes.id})`,
        ),
      )
      .returning({ id: qrCodes.id });
    if (!claimed) return "claim-conflict";

    if (activation) {
      await tx
        .update(qrActivationCodes)
        .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
        .where(eq(qrActivationCodes.qrCodeId, qr.id));
    }
    return "claimed";
  });
}
