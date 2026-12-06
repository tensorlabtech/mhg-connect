import type { CardOrderKind, CardOrderStatus } from "@/db/schema/product";

/** Quy tắc đặt thẻ, dùng chung cho form, server action và trang quản trị. */

export const ORDER_KINDS: readonly CardOrderKind[] = ["own", "team", "retail"];
export const ORDER_MAX_QUANTITY = 5000;
export const CUSTOM_MIN_QUANTITY = 4;
/** Đơn cho tổ chức từ mức này trở lên được đặt cọc một phần; còn lại trả đủ trước khi in. */
export const DEPOSIT_FROM_QUANTITY = 50;
export const DEPOSIT_PERCENT = 50;
export const ORDERS_PER_HOUR = 5;
/** Giá một thẻ Danh Thiết (in sẵn hoặc in theo thiết kế riêng), đồng. */
export const PRICE_PER_CARD = 150_000;

export function orderTotal(quantity: number) {
  return quantity * PRICE_PER_CARD;
}

export const orderKindLabels: Record<CardOrderKind, string> = {
  own: "In thẻ của tôi",
  retail: "Thẻ lẻ theo mẫu có sẵn",
  team: "In theo thiết kế riêng cho nhiều người",
};

export const orderStatusLabels: Record<CardOrderStatus, string> = {
  "awaiting-payment": "Chờ thanh toán",
  cancelled: "Đã huỷ",
  "deposit-paid": "Đã đặt cọc",
  paid: "Đã thanh toán đủ",
  printing: "Đang in",
  quote: "Chờ báo giá",
  shipped: "Đã giao",
};

export function minQuantity(kind: CardOrderKind) {
  return kind === "retail" ? 1 : CUSTOM_MIN_QUANTITY;
}

export function isValidQuantity(kind: CardOrderKind, quantity: number) {
  return (
    Number.isInteger(quantity) &&
    quantity >= minQuantity(kind) &&
    quantity <= ORDER_MAX_QUANTITY
  );
}

/** Phần trăm phải trả trước khi bắt đầu in. */
export function depositPercentFor(kind: CardOrderKind, quantity: number) {
  return kind === "team" && quantity >= DEPOSIT_FROM_QUANTITY
    ? DEPOSIT_PERCENT
    : 100;
}

export function depositDue(total: number, depositPercent: number) {
  return Math.ceil((total * depositPercent) / 100);
}

/** Số tiền cần chuyển ở lần hiện tại: tiền cọc trước, phần còn lại sau khi đã đủ cọc. */
export function paymentDueNow(order: {
  amountPaid: number;
  depositPercent: number;
  total: number | null;
}) {
  if (order.total === null) return 0;
  const deposit = depositDue(order.total, order.depositPercent);
  const target = order.amountPaid < deposit ? deposit : order.total;
  return Math.max(0, target - order.amountPaid);
}

/**
 * Trạng thái thanh toán suy ra từ số tiền đã nhận. Chỉ áp dụng khi đơn còn ở bước thanh toán;
 * đơn đang in, đã giao hoặc đã huỷ thì giữ nguyên.
 */
export function statusAfterPayment(order: {
  amountPaid: number;
  depositPercent: number;
  status: CardOrderStatus;
  total: number | null;
}): CardOrderStatus {
  if (order.total === null) return order.status;
  if (!["awaiting-payment", "deposit-paid", "paid"].includes(order.status)) {
    return order.status;
  }
  if (order.amountPaid >= order.total) return "paid";
  if (
    order.depositPercent < 100 &&
    order.amountPaid >= depositDue(order.total, order.depositPercent)
  ) {
    return "deposit-paid";
  }
  return "awaiting-payment";
}

/** Áp tổng tiền bên ngoài đã thấy theo kiểu idempotent: chỉ tăng, không cộng lặp và không giảm. */
export function paymentUpdateFromReceivedTotal(
  order: {
    amountPaid: number;
    depositPercent: number;
    status: CardOrderStatus;
    total: number | null;
  },
  receivedTotal: number,
) {
  const amountPaid = Math.max(order.amountPaid, receivedTotal);
  return {
    amountPaid,
    status: statusAfterPayment({ ...order, amountPaid }),
  };
}

/** Các bước admin được chuyển tay; thanh toán thì đi qua ghi nhận tiền, không sửa trạng thái trực tiếp. */
export const adminStatusMoves: Partial<
  Record<CardOrderStatus, readonly CardOrderStatus[]>
> = {
  "awaiting-payment": ["cancelled"],
  "deposit-paid": ["printing", "cancelled"],
  paid: ["printing", "shipped", "cancelled"],
  printing: ["shipped"],
  quote: ["cancelled"],
};

/** Giao hàng chỉ khi đã nhận đủ tiền. */
export function canMoveStatus(
  order: { amountPaid: number; status: CardOrderStatus; total: number | null },
  next: CardOrderStatus,
) {
  if (!adminStatusMoves[order.status]?.includes(next)) return false;
  if (next === "shipped") {
    return order.total !== null && order.amountPaid >= order.total;
  }
  return true;
}

export function formatVnd(amount: number) {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} đ`;
}

const phonePattern = /^(?:\+84|0)\d{9,10}$/;
/** Số điện thoại Việt Nam, bỏ khoảng trắng, chấm, gạch. Trả về null nếu không hợp lệ. */
export function normalizePhone(input: string) {
  const phone = input.replace(/[\s.\-()]/g, "");
  return phonePattern.test(phone) ? phone : null;
}
