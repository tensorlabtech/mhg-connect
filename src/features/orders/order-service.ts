import "server-only";

import { and, count, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  cardOrderEvents,
  cardOrders,
  qrCardPresets,
  qrCodes,
  user,
  type CardOrderKind,
  type CardOrderStatus,
} from "@/db/schema";
import {
  createMhgShopOrder,
  fetchMhgShopStatus,
  isMhgShopReady,
} from "@/features/orders/mhg-shop";
import {
  fetchLocalPaymentTotal,
  isLocalPaymentFallbackEnabled,
} from "@/features/orders/local-payment";
import {
  canMoveStatus,
  depositPercentFor,
  isValidQuantity,
  orderTotal,
  ORDERS_PER_HOUR,
  paymentUpdateFromReceivedTotal,
  statusAfterPayment,
} from "@/features/orders/order-rules";
import { randomReadableCode } from "@/features/qr/activation-code";

/**
 * Nghiệp vụ đơn đặt thẻ. Không phải "use server": mọi hàm nhận sẵn userId / quyền admin từ
 * server action đã kiểm phiên đăng nhập, nên không hàm nào ở đây lộ ra thành endpoint.
 */

export class OrderError extends Error {
  constructor(
    public reason:
      "conflict" | "invalid" | "not-found" | "not-owner" | "rate-limit",
  ) {
    super(reason);
  }
}

/** Cột an toàn để đưa ra giao diện. Không bao giờ có payment_token. */
const publicColumns = {
  amountPaid: cardOrders.amountPaid,
  code: cardOrders.code,
  createdAt: cardOrders.createdAt,
  depositPercent: cardOrders.depositPercent,
  id: cardOrders.id,
  kind: cardOrders.kind,
  note: cardOrders.note,
  paymentInfo: cardOrders.paymentInfo,
  presetId: cardOrders.presetId,
  qrCodeId: cardOrders.qrCodeId,
  quantity: cardOrders.quantity,
  recipientAddress: cardOrders.recipientAddress,
  recipientName: cardOrders.recipientName,
  recipientPhone: cardOrders.recipientPhone,
  status: cardOrders.status,
  total: cardOrders.total,
  updatedAt: cardOrders.updatedAt,
  userId: cardOrders.userId,
  version: cardOrders.version,
};

function isUniqueViolation(error: unknown) {
  let current = error;
  for (
    let depth = 0;
    current && typeof current === "object" && depth < 5;
    depth += 1
  ) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export type NewCardOrder = {
  consentText: string;
  kind: CardOrderKind;
  note: string | null;
  presetId: string | null;
  qrCodeId: string | null;
  quantity: number;
  recipientAddress: string;
  recipientName: string;
  recipientPhone: string;
  userId: string;
};

export async function createCardOrder(input: NewCardOrder) {
  if (!isValidQuantity(input.kind, input.quantity)) {
    throw new OrderError("invalid");
  }
  const [recent] = await db
    .select({ total: count() })
    .from(cardOrders)
    .where(
      and(
        eq(cardOrders.userId, input.userId),
        gte(cardOrders.createdAt, new Date(Date.now() - 3_600_000)),
      ),
    );
  if (recent.total >= ORDERS_PER_HOUR) throw new OrderError("rate-limit");

  let qrCodeId: string | null = null;
  let presetId: string | null = null;
  if (input.kind === "retail") {
    const [preset] = await db
      .select({ id: qrCardPresets.id })
      .from(qrCardPresets)
      .where(
        and(
          eq(qrCardPresets.id, input.presetId ?? ""),
          eq(qrCardPresets.active, true),
        ),
      )
      .limit(1);
    if (!preset) throw new OrderError("invalid");
    presetId = preset.id;
  } else {
    // Chỉ in được thẻ gắn với mã QR của chính người đặt.
    const [owned] = await db
      .select({ id: qrCodes.id })
      .from(qrCodes)
      .where(
        and(
          eq(
            qrCodes.id,
            input.qrCodeId ?? "00000000-0000-0000-0000-000000000000",
          ),
          eq(qrCodes.ownerId, input.userId),
          eq(qrCodes.status, "active"),
        ),
      )
      .limit(1);
    if (!owned) throw new OrderError("not-owner");
    qrCodeId = owned.id;
  }

  let created: { code: string; id: string } | undefined;
  for (let attempt = 0; !created; attempt += 1) {
    try {
      [created] = await db
        .insert(cardOrders)
        .values({
          code: `DT-${randomReadableCode(8)}`,
          consentAt: new Date(),
          consentText: input.consentText,
          depositPercent: depositPercentFor(input.kind, input.quantity),
          // Giá niêm yết: khách thấy ngay tổng tiền, bên bán gọi xác nhận và gửi thông tin chuyển khoản.
          status: "awaiting-payment",
          total: orderTotal(input.quantity),
          kind: input.kind,
          note: input.note,
          presetId,
          qrCodeId,
          quantity: input.quantity,
          recipientAddress: input.recipientAddress,
          recipientName: input.recipientName,
          recipientPhone: input.recipientPhone,
          userId: input.userId,
        })
        .returning({ code: cardOrders.code, id: cardOrders.id });
    } catch (error) {
      if (attempt < 2 && isUniqueViolation(error)) continue;
      throw error;
    }
  }

  await db
    .insert(cardOrderEvents)
    .values({ action: "created", actorId: input.userId, orderId: created.id });

  // Có nối hệ thống đơn hàng của MaiHoa Group thì lấy tổng tiền và mã chuyển khoản ngay.
  // Không nối, hoặc gọi lỗi, thì đơn ở trạng thái chờ báo giá để admin xử lý tay.
  if (isMhgShopReady(input.kind)) {
    try {
      const payment = await createMhgShopOrder({
        consentText: input.consentText,
        customer: {
          address: input.recipientAddress,
          name: input.recipientName,
          phone: input.recipientPhone,
        },
        kind: input.kind,
        note: `${created.code}${input.note ? ` · ${input.note}` : ""}`,
        quantity: input.quantity,
      });
      if (payment) {
        await db
          .update(cardOrders)
          .set({
            paymentCode: payment.code,
            paymentInfo: payment.info,
            paymentToken: payment.token,
            status: "awaiting-payment",
            total: payment.total,
            updatedAt: new Date(),
            version: sql`${cardOrders.version} + 1`,
          })
          .where(eq(cardOrders.id, created.id));
      }
    } catch (error) {
      console.error("MHG shop order could not be created", created.code, error);
    }
  }
  return created;
}

export async function getOrdersForUser(userId: string) {
  return db
    .select(publicColumns)
    .from(cardOrders)
    .where(eq(cardOrders.userId, userId))
    .orderBy(desc(cardOrders.createdAt))
    .limit(100);
}

export async function getOrderForUser(userId: string, id: string) {
  const [order] = await db
    .select(publicColumns)
    .from(cardOrders)
    .where(and(eq(cardOrders.id, id), eq(cardOrders.userId, userId)))
    .limit(1);
  return order ?? null;
}

export async function getOrdersForAdmin() {
  return db
    .select({ ...publicColumns, userEmail: user.email })
    .from(cardOrders)
    .leftJoin(user, eq(cardOrders.userId, user.id))
    .orderBy(desc(cardOrders.createdAt))
    .limit(300);
}

export async function getOrderForAdmin(id: string) {
  const [order] = await db
    .select({
      ...publicColumns,
      consentAt: cardOrders.consentAt,
      consentText: cardOrders.consentText,
      hasOnlinePayment: sql<boolean>`${cardOrders.paymentCode} is not null`,
      qrToken: qrCodes.publicToken,
      userEmail: user.email,
    })
    .from(cardOrders)
    .leftJoin(user, eq(cardOrders.userId, user.id))
    .leftJoin(qrCodes, eq(cardOrders.qrCodeId, qrCodes.id))
    .where(eq(cardOrders.id, id))
    .limit(1);
  if (!order) return null;
  const paymentSource = order.hasOnlinePayment
    ? ("mhg-shop" as const)
    : isLocalPaymentFallbackEnabled() && order.total !== null
      ? ("locla" as const)
      : ("manual" as const);
  return {
    ...order,
    hasOnlinePayment: paymentSource !== "manual",
    paymentSource,
  };
}

/** Khách tự huỷ khi chưa trả đồng nào và đơn chưa vào in. */
export async function cancelOrderByUser(userId: string, id: string) {
  const [cancelled] = await db
    .update(cardOrders)
    .set({
      status: "cancelled",
      updatedAt: new Date(),
      version: sql`${cardOrders.version} + 1`,
    })
    .where(
      and(
        eq(cardOrders.id, id),
        eq(cardOrders.userId, userId),
        eq(cardOrders.amountPaid, 0),
        sql`${cardOrders.status} in ('quote', 'awaiting-payment')`,
      ),
    )
    .returning({ id: cardOrders.id });
  if (!cancelled) throw new OrderError("conflict");
  await db
    .insert(cardOrderEvents)
    .values({ action: "cancelled-by-user", actorId: userId, orderId: id });
}

export type PaymentSyncResult =
  | {
      amountPaid: number;
      state: "updated";
      status: CardOrderStatus;
    }
  | { state: "unchanged" | "unavailable" | "unsupported" };

/** Hỏi nguồn thanh toán đang dùng xem tiền đã về chưa, rồi cập nhật đơn theo tổng luỹ kế. */
export async function syncOrderPayment(id: string) {
  const [order] = await db
    .select({
      amountPaid: cardOrders.amountPaid,
      code: cardOrders.code,
      depositPercent: cardOrders.depositPercent,
      paymentCode: cardOrders.paymentCode,
      paymentToken: cardOrders.paymentToken,
      status: cardOrders.status,
      total: cardOrders.total,
    })
    .from(cardOrders)
    .where(eq(cardOrders.id, id))
    .limit(1);
  if (!order) return { state: "unsupported" } satisfies PaymentSyncResult;

  let receivedTotal: number;
  if (isLocalPaymentFallbackEnabled()) {
    const remote = await fetchLocalPaymentTotal(order.code);
    if (remote.state === "unavailable") {
      return { state: "unavailable" } satisfies PaymentSyncResult;
    }
    receivedTotal = remote.amountPaid;
  } else {
    if (!order.paymentCode || !order.paymentToken) {
      return { state: "unsupported" } satisfies PaymentSyncResult;
    }
    const remote = await fetchMhgShopStatus(
      order.paymentCode,
      order.paymentToken,
    ).catch(() => null);
    if (!remote) return { state: "unavailable" } satisfies PaymentSyncResult;
    receivedTotal = remote.paidAmount;
  }

  // Khoá hàng trong transaction sau khi gọi mạng để hai lần kiểm tra đồng thời không ghi trùng sự kiện.
  return db.transaction(async (tx): Promise<PaymentSyncResult> => {
    const [current] = await tx
      .select({
        amountPaid: cardOrders.amountPaid,
        depositPercent: cardOrders.depositPercent,
        status: cardOrders.status,
        total: cardOrders.total,
      })
      .from(cardOrders)
      .where(eq(cardOrders.id, id))
      .for("update");
    if (!current) return { state: "unsupported" };
    const next = paymentUpdateFromReceivedTotal(current, receivedTotal);
    if (next.amountPaid === current.amountPaid) return { state: "unchanged" };

    await tx
      .update(cardOrders)
      .set({
        ...next,
        updatedAt: new Date(),
        version: sql`${cardOrders.version} + 1`,
      })
      .where(eq(cardOrders.id, id));
    await tx.insert(cardOrderEvents).values({
      action: "payment-synced",
      amount: next.amountPaid,
      orderId: id,
    });
    return { ...next, state: "updated" };
  });
}

export type AdminOrderChange =
  | { type: "total"; total: number }
  | { amount: number; type: "payment" }
  | { status: CardOrderStatus; type: "status" };

/** Thay đổi của admin, có kiểm phiên bản để hai người sửa cùng lúc không đè lên nhau. */
export async function applyAdminOrderChange(
  adminId: string,
  id: string,
  expectedVersion: number,
  change: AdminOrderChange,
) {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        amountPaid: cardOrders.amountPaid,
        depositPercent: cardOrders.depositPercent,
        paymentCode: cardOrders.paymentCode,
        status: cardOrders.status,
        total: cardOrders.total,
        version: cardOrders.version,
      })
      .from(cardOrders)
      .where(eq(cardOrders.id, id))
      .for("update");
    if (!order) throw new OrderError("not-found");
    if (order.version !== expectedVersion) throw new OrderError("conflict");

    let next: Partial<typeof cardOrders.$inferInsert>;
    if (change.type === "total") {
      // Tổng tiền do hệ thống thanh toán đặt thì không sửa tay; đơn đã có tiền về cũng không đổi giá.
      if (
        order.paymentCode ||
        order.amountPaid > 0 ||
        !["quote", "awaiting-payment"].includes(order.status)
      ) {
        throw new OrderError("invalid");
      }
      next = { status: "awaiting-payment", total: change.total };
    } else if (change.type === "payment") {
      if (
        order.total === null ||
        !["awaiting-payment", "deposit-paid"].includes(order.status) ||
        order.amountPaid + change.amount > order.total
      ) {
        throw new OrderError("invalid");
      }
      const amountPaid = order.amountPaid + change.amount;
      next = {
        amountPaid,
        status: statusAfterPayment({ ...order, amountPaid }),
      };
    } else {
      if (!canMoveStatus(order, change.status)) throw new OrderError("invalid");
      next = { status: change.status };
    }
    await tx
      .update(cardOrders)
      .set({
        ...next,
        updatedAt: new Date(),
        version: sql`${cardOrders.version} + 1`,
      })
      .where(eq(cardOrders.id, id));
    await tx.insert(cardOrderEvents).values({
      action:
        change.type === "status" ? `status:${change.status}` : change.type,
      actorId: adminId,
      amount:
        change.type === "total"
          ? change.total
          : change.type === "payment"
            ? change.amount
            : null,
      orderId: id,
    });
  });
}

export async function getOrderEvents(orderId: string) {
  return db
    .select({
      action: cardOrderEvents.action,
      actorEmail: user.email,
      amount: cardOrderEvents.amount,
      createdAt: cardOrderEvents.createdAt,
    })
    .from(cardOrderEvents)
    .leftJoin(user, eq(cardOrderEvents.actorId, user.id))
    .where(eq(cardOrderEvents.orderId, orderId))
    .orderBy(cardOrderEvents.createdAt);
}
