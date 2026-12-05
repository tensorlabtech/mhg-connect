"use server";

import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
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
  user,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { uploadProfileMedia } from "@/lib/profile-media-storage";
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
  seed,
  token,
}: {
  activationCode: FormDataEntryValue | null;
  owner: { email: string; id: string; name: string | null | undefined };
  profileId: string | null;
  /** Thông tin khách nhập ngay ở trang kích hoạt, đưa luôn vào hồ sơ đầu tiên. */
  seed?: {
    avatarUrl: string | null;
    coverUrl?: string | null;
    /** Ảnh nền phủ cả trang hồ sơ (khách chọn tranh có sẵn hoặc ảnh riêng, đã cắt trên máy). */
    backgroundUrl?: string | null;
    phone: string | null;
  };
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
      avatarUrl: seed?.avatarUrl ?? null,
      bio: null,
      company: null,
      contactEmail: owner.email,
      coverUrl: seed?.coverUrl ?? null,
      linkedIn: null,
      location: null,
      name: owner.name?.trim() || "Chủ danh thiếp",
      phone: seed?.phone ?? null,
      status: "published",
      telegram: null,
      // có ảnh nền phủ cả trang thì bỏ ảnh bìa mặc định ở đầu trang cho khỏi chồng hình
      template: seed?.backgroundUrl ? "minimal" : "cover",
      title: null,
      visibleFields: defaultProfileVisibility,
      website: null,
      zalo: null,
    });
    if (seed?.backgroundUrl) {
      document.theme = {
        ...document.theme,
        background: { imageUrl: seed.backgroundUrl, overlay: 0.45, type: "image" },
      };
    }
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

export type ActivationSignupState = {
  error: string | null;
  /** Mã lỗi để trang hiện lời báo đúng ngôn ngữ khách chọn. */
  code?:
    | "check_fields"
    | "used"
    | "need_code"
    | "avatar_type"
    | "cover_type"
    | "email_exists"
    | "signup_failed";
  emailExists?: boolean;
  /** Kích hoạt xong: trang ăn mừng, giới thiệu rồi mới chuyển sang `next`. */
  done?: boolean;
  next?: string;
  fields?: Partial<
    Record<
      | "name"
      | "phone"
      | "email"
      | "password"
      | "birthDate"
      | "consent"
      | "activationCode",
      string
    >
  >;
};

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const signupSchema = z.object({
  token: z.string().trim().min(1).max(160),
  name: z.string().trim().min(2, "Nhập họ và tên (ít nhất 2 chữ).").max(80),
  phone: z
    .string()
    .trim()
    .regex(
      /^(\+?84|0)[0-9 .-]{8,13}$/,
      "Số điện thoại chưa đúng (vd 0912 345 678).",
    ),
  birthDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày sinh chưa đúng.")
    .refine((v) => {
      const y = Number(v.slice(0, 4));
      return y >= 1920 && y <= new Date().getFullYear() - 6;
    }, "Ngày sinh chưa đúng.")
    .or(z.literal("")),
  email: z.email("Email chưa đúng (vd ten@gmail.com).").max(160),
  password: z
    .string()
    .min(8, "Mật khẩu ít nhất 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
  consent: z.literal("on", { error: "Hãy đồng ý điều khoản để kích hoạt." }),
});

/**
 * Kích hoạt thẻ một bước cho khách mới (chưa có tài khoản): nhập tên, số điện thoại, ngày sinh, email,
 * mật khẩu, ảnh → tạo tài khoản, đăng nhập, nhận mã, tạo hồ sơ công khai có sẵn tên, số, ảnh.
 * Kiểm mã còn trống TRƯỚC khi tạo tài khoản, nên mỗi mã trống chỉ dẫn tới tối đa một tài khoản mới.
 */
export async function activateWithSignupAction(
  _prev: ActivationSignupState,
  formData: FormData,
): Promise<ActivationSignupState> {
  const parsed = signupSchema.safeParse({
    token: formData.get("token"),
    name: formData.get("name") ?? "",
    phone: formData.get("phone") ?? "",
    birthDate: formData.get("birthDate") ?? "",
    email: String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
    password: formData.get("password") ?? "",
    consent: formData.get("consent") ?? "",
  });
  if (!parsed.success) {
    const fields: ActivationSignupState["fields"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<
        ActivationSignupState["fields"]
      >;
      if (key && !fields[key]) fields[key] = issue.message;
    }
    return { code: "check_fields", error: "Kiểm tra lại các ô được đánh dấu.", fields };
  }
  const { token, name, phone, birthDate, email, password } = parsed.data;

  const [qr] = await db
    .select({
      id: qrCodes.id,
      status: qrCodes.status,
      ownerId: qrCodes.ownerId,
    })
    .from(qrCodes)
    .where(eq(qrCodes.publicToken, token))
    .limit(1);
  if (!qr || qr.status !== "available" || qr.ownerId) {
    return {
      code: "used",
      error: "Mã thẻ này đã được kích hoạt hoặc không còn dùng được.",
    };
  }
  const [lot] = await db
    .select({ qrCodeId: qrActivationCodes.qrCodeId })
    .from(qrActivationCodes)
    .where(eq(qrActivationCodes.qrCodeId, qr.id))
    .limit(1);
  if (lot && !normalizeActivationCode(formData.get("activationCode"))) {
    return {
      code: "need_code",
      error: "Nhập mã kích hoạt in trong bao bì.",
      fields: { activationCode: "Mã kích hoạt gồm chữ và số in trong bao bì." },
    };
  }

  const picked = formData.get("avatar");
  const avatar =
    picked instanceof File && picked.size > 0
      ? picked
      : formData.get("avatarPick");
  const avatarFile = avatar instanceof File && avatar.size > 0 ? avatar : null;
  if (
    avatarFile &&
    (!AVATAR_TYPES.includes(avatarFile.type) ||
      avatarFile.size > 5 * 1024 * 1024)
  ) {
    return { code: "avatar_type", error: "Ảnh cần là JPG, PNG hoặc WebP, nhỏ hơn 5 MB." };
  }
  // Ảnh nền hồ sơ (không bắt buộc): khách chọn ở bước "Ảnh nền" của trang kích hoạt.
  const coverPicked = formData.get("cover");
  const coverFile =
    coverPicked instanceof File && coverPicked.size > 0 ? coverPicked : null;
  if (
    coverFile &&
    (!AVATAR_TYPES.includes(coverFile.type) || coverFile.size > 8 * 1024 * 1024)
  ) {
    return { code: "cover_type", error: "Ảnh nền cần là JPG, PNG hoặc WebP, nhỏ hơn 8 MB." };
  }

  let userId: string;
  try {
    const created = await auth.api.signUpEmail({
      body: { email, name, password },
      headers: await headers(),
    });
    userId = created.user.id;
  } catch (error) {
    if (
      error instanceof APIError &&
      /exist/i.test(String(error.body?.code ?? error.message))
    ) {
      return {
        code: "email_exists",
        emailExists: true,
        error: "Email này đã có tài khoản. Đăng nhập để kích hoạt thẻ.",
        fields: { email: "Email này đã có tài khoản." },
      };
    }
    console.error("activation signup failed", error);
    return { code: "signup_failed", error: "Chưa tạo được tài khoản. Thử lại sau ít phút." };
  }

  if (birthDate) {
    await db
      .update(user)
      .set({ birthDate })
      .where(eq(user.id, userId))
      .catch(() => undefined);
  }
  let avatarUrl: string | null = null;
  if (avatarFile) {
    try {
      avatarUrl = (await uploadProfileMedia(avatarFile, "avatar")).url;
    } catch (error) {
      console.error("activation avatar upload failed", error);
    }
  }
  let backgroundUrl: string | null = null;
  if (coverFile) {
    try {
      backgroundUrl = (await uploadProfileMedia(coverFile, "background")).url;
    } catch (error) {
      console.error("activation cover upload failed", error);
    }
  }

  const { outcome, createdProfileId } = await claimQr({
    activationCode: formData.get("activationCode"),
    owner: { email, id: userId, name },
    profileId: null,
    seed: { avatarUrl, backgroundUrl, phone: phone.replace(/[ .-]/g, "") },
    token,
  });
  const tokenPath = `/q/${encodeURIComponent(token)}`;
  if (outcome !== "claimed") {
    // Tài khoản đã tạo và đã đăng nhập: trang mã hiện bước nhận mã kèm lý do.
    redirect(`${tokenPath}?error=${outcome}`);
  }
  revalidatePath("/dashboard");
  // Sang màn chúc mừng: thẻ 3D đủ thông tin vừa điền, trình chiếu thẻ diệt khuẩn ra sao, rồi mới vào trang sửa có hướng dẫn.
  redirect(createdProfileId ? `${tokenPath}/chuc-mung` : tokenPath);
}

/**
 * Kiểm email đã có tài khoản chưa, ngay lúc khách gõ xong ô email ở trang kích hoạt (để báo sớm, không đợi bấm gửi).
 * Chỉ trả có hay không; trang kích hoạt vốn đã báo điều này khi gửi form, nên không lộ thêm gì.
 */
export async function checkEmailTakenAction(email: string): Promise<{ taken: boolean }> {
  const value = String(email ?? "").trim().toLowerCase();
  if (!z.email().safeParse(value).success || value.length > 160) return { taken: false };
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, value))
    .limit(1);
  return { taken: Boolean(row) };
}
