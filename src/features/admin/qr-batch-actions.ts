"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  createQrBatch,
  QR_BATCH_MAX_QUANTITY,
  regenerateActivationCodes,
  unlockQrActivation,
  type IssuedQrCode,
} from "@/features/admin/qr-batch-service";
import { requireAdmin } from "@/lib/session";

/**
 * Kết quả cấp mã. `items` chứa mã kích hoạt ở dạng đọc được và chỉ đi một lần duy nhất trong câu
 * trả lời này tới trình duyệt của admin vừa bấm; máy chủ không giữ lại bản nào.
 */
export type QrCodesIssuedState =
  | { status: "idle" }
  | { message: string; status: "error" }
  | {
      batchName: string;
      issuedAt: string;
      items: IssuedQrCode[];
      kind: "created" | "regenerated";
      status: "issued";
    };

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^\u0000-\u001f\u007f<>]+$/),
  quantity: z.coerce.number().int().min(1).max(QR_BATCH_MAX_QUANTITY),
});

const regenerateSchema = z.discriminatedUnion("scope", [
  z.object({ id: z.uuid(), scope: z.literal("batch") }),
  z.object({ id: z.uuid(), scope: z.literal("qr") }),
]);

export async function createQrBatchAction(
  _state: QrCodesIssuedState,
  formData: FormData,
): Promise<QrCodesIssuedState> {
  const session = await requireAdmin();
  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    return {
      message: `Tên lô cần 1 đến 80 ký tự, số lượng từ 1 đến ${QR_BATCH_MAX_QUANTITY} mã mỗi lô.`,
      status: "error",
    };
  }

  try {
    const { batch, items } = await createQrBatch({
      adminId: session.user.id,
      name: parsed.data.name,
      quantity: parsed.data.quantity,
    });
    revalidatePath("/admin");
    revalidatePath("/admin/batches");
    return {
      batchName: batch.name,
      issuedAt: batch.createdAt.toISOString(),
      items,
      kind: "created",
      status: "issued",
    };
  } catch (error) {
    console.error("QR batch creation failed", error);
    return {
      message: "Chưa tạo được lô mã. Không có mã nào được lưu, hãy thử lại.",
      status: "error",
    };
  }
}

export async function regenerateActivationCodesAction(
  _state: QrCodesIssuedState,
  formData: FormData,
): Promise<QrCodesIssuedState> {
  const session = await requireAdmin();
  const parsed = regenerateSchema.safeParse({
    id: formData.get("id"),
    scope: formData.get("scope"),
  });
  if (!parsed.success) {
    return { message: "Yêu cầu không hợp lệ.", status: "error" };
  }

  try {
    const items = await regenerateActivationCodes({
      adminId: session.user.id,
      scope:
        parsed.data.scope === "batch"
          ? { batchId: parsed.data.id }
          : { qrCodeId: parsed.data.id },
    });
    if (!items.length) {
      return {
        message:
          "Không có mã nào để cấp lại: chỉ cấp lại được cho mã chưa kích hoạt và có mã kích hoạt.",
        status: "error",
      };
    }
    revalidatePath("/admin/batches", "layout");
    revalidatePath("/admin/qr", "layout");
    return {
      batchName: String(formData.get("label") ?? "").slice(0, 80) || "ma-qr",
      issuedAt: new Date().toISOString(),
      items,
      kind: "regenerated",
      status: "issued",
    };
  } catch (error) {
    console.error("QR activation code regeneration failed", error);
    return {
      message: "Chưa cấp lại được mã. Mã cũ vẫn giữ nguyên, hãy thử lại.",
      status: "error",
    };
  }
}

export async function unlockQrActivationAction(formData: FormData) {
  const session = await requireAdmin();
  const parsed = z.uuid().safeParse(formData.get("id"));
  if (!parsed.success) redirect("/admin?error=invalid-action");

  const unlocked = await unlockQrActivation({
    adminId: session.user.id,
    qrCodeId: parsed.data,
  });
  revalidatePath(`/admin/qr/${parsed.data}`);
  redirect(
    `/admin/qr/${parsed.data}?${unlocked ? "updated=activation-unlock" : "error=invalid-transition"}`,
  );
}
