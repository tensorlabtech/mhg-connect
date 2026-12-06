"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { cardOrderKinds, cardOrderStatuses } from "@/db/schema/product";
import {
  isValidQuantity,
  minQuantity,
  normalizePhone,
  ORDER_MAX_QUANTITY,
} from "@/features/orders/order-rules";
import {
  applyAdminOrderChange,
  cancelOrderByUser,
  createCardOrder,
  getOrderForUser,
  OrderError,
  syncOrderPayment,
} from "@/features/orders/order-service";
import { ORDER_CONSENT_TEXT } from "@/features/policies/policy-content";
import { qrCardPresetIdPattern } from "@/features/qr/qr-card-presets";
import { requireAdmin, requireSession } from "@/lib/session";

/**
 * Kết quả trả về form. Khi lỗi, gửi lại những gì khách đã nhập để form không bị xoá trắng
 * (React tự đặt lại form sau mỗi lần gửi).
 */
export type OrderFormState = {
  message?: string;
  values?: Record<string, string>;
};

const keptFields = [
  "consent",
  "kind",
  "note",
  "presetId",
  "qrCodeId",
  "quantity",
  "recipientAddress",
  "recipientName",
  "recipientPhone",
] as const;

const plainText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^\u0000-\u0008\u000b-\u001f\u007f<>]+$/);

const createSchema = z.object({
  consent: z.literal("on"),
  kind: z.enum(cardOrderKinds),
  note: z.union([plainText(1, 500), z.literal("")]),
  presetId: z.union([z.string().regex(qrCardPresetIdPattern), z.literal("")]),
  qrCodeId: z.union([z.uuid(), z.literal("")]),
  quantity: z.coerce.number().int().min(1).max(ORDER_MAX_QUANTITY),
  recipientAddress: plainText(10, 300),
  recipientName: plainText(2, 80),
  recipientPhone: z.string().max(30),
});

export async function createOrderAction(
  _state: OrderFormState,
  formData: FormData,
): Promise<OrderFormState> {
  const session = await requireSession("/orders/new");
  const text = (name: string) => String(formData.get(name) ?? "");
  const values = Object.fromEntries(
    keptFields.map((name) => [name, text(name).slice(0, 600)]),
  );
  const fail = (message: string): OrderFormState => ({ message, values });
  const parsed = createSchema.safeParse({
    consent: formData.get("consent"),
    kind: formData.get("kind"),
    note: text("note").trim(),
    presetId: text("presetId"),
    qrCodeId: text("qrCodeId"),
    quantity: formData.get("quantity"),
    recipientAddress: formData.get("recipientAddress"),
    recipientName: formData.get("recipientName"),
    recipientPhone: text("recipientPhone"),
  });
  if (!parsed.success) {
    const consentMissing = formData.get("consent") !== "on";
    return fail(
      consentMissing
        ? "Hãy đọc và đánh dấu đồng ý với điều khoản và chính sách trước khi đặt."
        : "Thông tin chưa hợp lệ. Hãy kiểm tra họ tên, địa chỉ nhận hàng (ít nhất 10 ký tự) và số lượng.",
    );
  }
  const data = parsed.data;
  const phone = normalizePhone(data.recipientPhone);
  if (!phone) return fail("Số điện thoại chưa đúng.");
  if (!isValidQuantity(data.kind, data.quantity)) {
    return fail(
      `Loại thẻ này đặt tối thiểu ${minQuantity(data.kind)} tấm, tối đa ${ORDER_MAX_QUANTITY} tấm.`,
    );
  }

  let created: { id: string };
  try {
    created = await createCardOrder({
      consentText: ORDER_CONSENT_TEXT,
      kind: data.kind,
      note: data.note || null,
      presetId: data.presetId || null,
      qrCodeId: data.qrCodeId || null,
      quantity: data.quantity,
      recipientAddress: data.recipientAddress,
      recipientName: data.recipientName,
      recipientPhone: phone,
      userId: session.user.id,
    });
  } catch (error) {
    if (error instanceof OrderError) {
      return fail(
        error.reason === "rate-limit"
          ? "Bạn vừa đặt nhiều đơn liên tiếp. Vui lòng thử lại sau một giờ."
          : error.reason === "not-owner"
            ? "Hãy chọn một thẻ đang hoạt động của bạn để in."
            : "Mẫu thẻ hoặc số lượng không hợp lệ.",
      );
    }
    console.error("Card order creation failed", error);
    return fail("Chưa đặt được đơn. Vui lòng thử lại.");
  }
  revalidatePath("/orders");
  redirect(`/orders/${created.id}?created=1`);
}

export async function cancelOrderAction(formData: FormData) {
  const session = await requireSession("/orders");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) redirect("/orders");
  let ok = true;
  try {
    await cancelOrderByUser(session.user.id, id.data);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    ok = false;
  }
  revalidatePath("/orders");
  redirect(`/orders/${id.data}?${ok ? "cancelled=1" : "error=cancel"}`);
}

export async function refreshOrderPaymentAction(formData: FormData) {
  const session = await requireSession("/orders");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) redirect("/orders");
  // Chỉ chủ đơn mới được yêu cầu kiểm tra thanh toán cho đơn đó.
  const order = await getOrderForUser(session.user.id, id.data);
  if (!order) redirect("/orders");
  const result = await syncOrderPayment(order.id);
  revalidatePath("/orders");
  revalidatePath(`/orders/${order.id}`);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  redirect(
    `/orders/${order.id}?checked=${
      result.state === "unavailable"
        ? "unavailable"
        : result.state === "updated"
          ? "updated"
          : "1"
    }`,
  );
}

/** Kiểm tra nền từ Client Component; vẫn xác thực phiên và quyền sở hữu như nút kiểm tra tay. */
export async function pollOrderPaymentAction(idValue: string) {
  const session = await requireSession("/orders");
  const id = z.uuid().safeParse(idValue);
  if (!id.success) return { state: "not-found" } as const;
  const order = await getOrderForUser(session.user.id, id.data);
  if (!order) return { state: "not-found" } as const;

  const result = await syncOrderPayment(order.id);
  if (result.state === "updated") {
    revalidatePath("/orders");
    revalidatePath(`/orders/${order.id}`);
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${order.id}`);
  }
  return result;
}

/** Ô tiền gõ kiểu Việt Nam: "200.000", "200,000", "200 000 đ" đều là hai trăm nghìn đồng. */
function moneySchema(min: number) {
  return z.preprocess(
    (value) =>
      // Số âm giữ nguyên để bị từ chối.
      typeof value === "string" && !value.trim().startsWith("-")
        ? value.replace(/[^\d]/g, "")
        : value,
    z.coerce.number().int().min(min).max(50_000_000_000),
  );
}

const adminSchema = z.discriminatedUnion("op", [
  z.object({
    amount: moneySchema(0),
    op: z.literal("total"),
  }),
  z.object({
    amount: moneySchema(1),
    op: z.literal("payment"),
  }),
  z.object({ op: z.literal("status"), status: z.enum(cardOrderStatuses) }),
  z.object({ op: z.literal("sync") }),
]);

export async function adminOrderAction(formData: FormData) {
  const session = await requireAdmin();
  const id = z.uuid().safeParse(formData.get("id"));
  const version = z.coerce
    .number()
    .int()
    .positive()
    .safeParse(formData.get("expectedVersion"));
  const parsed = adminSchema.safeParse({
    amount: formData.get("amount"),
    op: formData.get("op"),
    status: formData.get("status"),
  });
  if (!id.success || !version.success || !parsed.success) {
    redirect("/admin/orders?error=invalid");
  }
  const back = `/admin/orders/${id.data}`;
  let failed: string | null = null;
  try {
    if (parsed.data.op === "sync") {
      await syncOrderPayment(id.data);
    } else {
      await applyAdminOrderChange(
        session.user.id,
        id.data,
        version.data,
        parsed.data.op === "total"
          ? { total: parsed.data.amount, type: "total" }
          : parsed.data.op === "payment"
            ? { amount: parsed.data.amount, type: "payment" }
            : { status: parsed.data.status, type: "status" },
      );
    }
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    failed = error.reason;
  }
  revalidatePath("/admin/orders");
  revalidatePath(back);
  redirect(failed ? `${back}?error=${failed}` : `${back}?updated=1`);
}
