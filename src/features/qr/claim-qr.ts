"use server";

import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import {
  defaultProfileVisibility,
  profiles,
  qrActivationCodes,
  qrClaimRateLimits,
  qrCodes,
} from "@/db/schema";
import {
  createProfileDocument,
  profileDocumentToFlat,
} from "@/features/profile/profile-document";
import { createDefaultProfileLabel } from "@/features/profile/profile-label";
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

  const { outcome, createdProfileId } = await claimQr({
    activationCode: formData.get("activationCode"),
    owner: {
      email: session.user.email,
      id: session.user.id,
      name: session.user.name,
    },
    profileId: selectedProfileId,
    token: parsed.data.token,
  });

  if (outcome !== "claimed") {
    redirect(`${tokenPath}?error=${outcome}`);
  }

  revalidatePath("/dashboard");
  if (createdProfileId) {
    redirect(`/profiles/${createdProfileId}/edit?moi=1`);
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
  owner,
  profileId,
  token,
}: {
  activationCode: FormDataEntryValue | null;
  owner: { email: string; id: string; name: string | null | undefined };
  profileId: string | null;
  token: string;
}): Promise<{ createdProfileId: string | null; outcome: ClaimOutcome }> {
  const ownerId = owner.id;
  const outcome = (value: ClaimOutcome) => ({
    createdProfileId: null,
    outcome: value,
  });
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
    if (!qr) return outcome("claim-conflict");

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
        return outcome("code-locked");
      }
      const code = normalizeActivationCode(activationCode);
      // Sai dạng (thiếu ký tự, ký tự lạ) thì chắc chắn không thể đúng: báo lại, không trừ lượt.
      if (!code) return outcome("code-format");

      const check = await verifyActivationCode(code, activation.codeHash);
      if (check === "unavailable") {
        console.error("QR activation code hash cannot be verified", qr.id);
        return outcome("code-unavailable");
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
        return outcome(lockSeconds ? "code-locked" : "code-invalid");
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
    if (!claimed) return outcome("claim-conflict");

    if (activation) {
      await tx
        .update(qrActivationCodes)
        .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
        .where(eq(qrActivationCodes.qrCodeId, qr.id));
    }
    if (profileId)
      return { createdProfileId: null, outcome: "claimed" as const };

    // Khách mới: tạo ngay hồ sơ công khai tối thiểu (tên + email) để ai quét cũng thấy danh thiếp,
    // không để trang "Hồ sơ chưa sẵn sàng" trong lúc khách chưa bấm Lưu.
    const claimedAt = new Date();
    const document = createProfileDocument({
      avatarUrl: null,
      bio: null,
      company: null,
      contactEmail: owner.email,
      coverUrl: null,
      linkedIn: null,
      location: null,
      name: owner.name?.trim() || "Chủ danh thiếp",
      phone: null,
      status: "published",
      telegram: null,
      template: "cover",
      title: null,
      visibleFields: defaultProfileVisibility,
      website: null,
      zalo: null,
    });
    const [created] = await tx
      .insert(profiles)
      .values({
        ...profileDocumentToFlat(document),
        documentVersion: 1,
        ownerId,
        profileLabel:
          owner.name?.trim() || createDefaultProfileLabel(claimedAt),
        publishedAt: claimedAt,
        publishedDocument: document,
        status: "published",
        updatedAt: claimedAt,
      })
      .returning({ id: profiles.id });
    await tx
      .update(qrCodes)
      .set({ activeProfileId: created.id })
      .where(eq(qrCodes.id, qr.id));
    return { createdProfileId: created.id, outcome: "claimed" as const };
  });
}
