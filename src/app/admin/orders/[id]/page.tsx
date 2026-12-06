import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmSubmitButton } from "@/features/orders/confirm-submit-button";
import { z } from "zod";

import { ProductHeader } from "@/components/product/product-header";
import { ProductPage, ProductSurface } from "@/components/product/product-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CardOrderStatus } from "@/db/schema/product";
import { adminOrderAction } from "@/features/orders/order-actions";
import {
  adminStatusMoves,
  canMoveStatus,
  depositDue,
  formatVnd,
  orderKindLabels,
  orderStatusLabels,
} from "@/features/orders/order-rules";
import {
  getOrderEvents,
  getOrderForAdmin,
} from "@/features/orders/order-service";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

const errors: Record<string, string> = {
  conflict: "Đơn vừa được thay đổi ở nơi khác. Hãy xem lại rồi thao tác lại.",
  invalid: "Thao tác này không hợp lệ với tình trạng hiện tại của đơn.",
  "not-found": "Không tìm thấy đơn.",
};

const moveLabels: Partial<Record<CardOrderStatus, string>> = {
  cancelled: "Huỷ đơn",
  printing: "Chuyển sang đang in",
  shipped: "Đánh dấu đã giao",
};

function eventLabel(action: string) {
  if (action.startsWith("status:")) {
    const status = action.slice(7) as CardOrderStatus;
    return `Chuyển trạng thái: ${orderStatusLabels[status] ?? status}`;
  }
  return (
    {
      "cancelled-by-user": "Khách tự huỷ",
      created: "Khách đặt đơn",
      payment: "Ghi nhận tiền đã nhận",
      "payment-synced": "Hệ thống thanh toán báo đã nhận",
      total: "Báo giá",
    }[action] ?? action
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">{value}</dd>
    </div>
  );
}

export default async function AdminOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const session = await requireAdmin();
  if (!z.uuid().safeParse(id).success) notFound();
  const order = await getOrderForAdmin(id);
  if (!order) notFound();
  const events = await getOrderEvents(order.id);

  const error = typeof query.error === "string" ? errors[query.error] : null;
  const canQuote =
    !order.hasOnlinePayment &&
    order.amountPaid === 0 &&
    ["quote", "awaiting-payment"].includes(order.status);
  const canRecord =
    order.total !== null &&
    order.amountPaid < order.total &&
    ["awaiting-payment", "deposit-paid"].includes(order.status);
  const moves = (adminStatusMoves[order.status] ?? []).filter((next) =>
    canMoveStatus(order, next),
  );
  const hidden = (
    <>
      <input name="id" type="hidden" value={order.id} />
      <input name="expectedVersion" type="hidden" value={order.version} />
    </>
  );

  return (
    <>
      <ProductHeader admin email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8" width="narrow">
        <Button asChild className="mb-6 w-fit" size="sm" variant="ghost">
          <Link href="/admin/orders">
            <ArrowLeft /> Đơn đặt thẻ
          </Link>
        </Button>
        {error ? (
          <Alert className="mb-6" variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : query.updated === "1" ? (
          <Alert className="mb-6">
            <AlertDescription>Đã cập nhật đơn.</AlertDescription>
          </Alert>
        ) : null}

        <p
          className="text-xs tracking-[0.14em] text-gold uppercase"
          data-admin-order-status
        >
          {orderStatusLabels[order.status]}
        </p>
        <h1 className="mt-4 font-heading text-4xl leading-none tracking-[-0.035em] sm:text-5xl">
          Đơn {order.code}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {orderKindLabels[order.kind]} · {order.quantity} tấm ·{" "}
          {dateFormatter.format(order.createdAt)}
        </p>

        <div className="mt-8 grid gap-4">
          <ProductSurface>
            <h2 className="text-lg font-medium">Tiền</h2>
            <dl className="mt-4 divide-y divide-border/60">
              <Row
                label="Tổng tiền"
                value={
                  order.total === null ? "Chưa báo giá" : formatVnd(order.total)
                }
              />
              {order.total !== null && order.depositPercent < 100 ? (
                <Row
                  label={`Đặt cọc ${order.depositPercent}%`}
                  value={formatVnd(
                    depositDue(order.total, order.depositPercent),
                  )}
                />
              ) : null}
              <Row label="Đã nhận" value={formatVnd(order.amountPaid)} />
              <Row
                label="Nguồn thanh toán"
                value={
                  order.hasOnlinePayment
                    ? order.paymentSource === "locla"
                      ? "Tra cứu chuyển khoản ACB qua locla.vn"
                      : "Hệ thống đơn hàng MaiHoa Group"
                    : "Báo giá và ghi nhận tay"
                }
              />
            </dl>

            <div className="mt-6 grid gap-5">
              {canQuote ? (
                <form
                  action={adminOrderAction}
                  className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
                >
                  {hidden}
                  <input name="op" type="hidden" value="total" />
                  <div className="grid gap-2">
                    <Label htmlFor="order-total">
                      Tổng tiền báo cho khách (đồng)
                    </Label>
                    <Input
                      defaultValue={order.total ?? undefined}
                      id="order-total"
                      inputMode="numeric"
                      name="amount"
                      placeholder="Ví dụ 600.000"
                      required
                      type="text"
                    />
                  </div>
                  <ConfirmSubmitButton question="Báo giá cho khách: {so}?">
                    Lưu báo giá
                  </ConfirmSubmitButton>
                </form>
              ) : null}
              {canRecord ? (
                <form
                  action={adminOrderAction}
                  className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
                >
                  {hidden}
                  <input name="op" type="hidden" value="payment" />
                  <div className="grid gap-2">
                    <Label htmlFor="order-payment">
                      Số tiền vừa nhận (đồng)
                    </Label>
                    <Input
                      id="order-payment"
                      inputMode="numeric"
                      name="amount"
                      placeholder="Ví dụ 600.000"
                      required
                      type="text"
                    />
                  </div>
                  <ConfirmSubmitButton
                    question="Ghi nhận đã nhận {so}? Không sửa lại được."
                    variant="secondary"
                  >
                    Ghi nhận đã nhận tiền
                  </ConfirmSubmitButton>
                </form>
              ) : null}
              {order.hasOnlinePayment && canRecord ? (
                <form action={adminOrderAction}>
                  {hidden}
                  <input name="op" type="hidden" value="sync" />
                  <Button type="submit" variant="outline">
                    Hỏi hệ thống thanh toán xem tiền đã về chưa
                  </Button>
                </form>
              ) : null}
            </div>
          </ProductSurface>

          {moves.length ? (
            <ProductSurface>
              <h2 className="text-lg font-medium">Bước tiếp theo</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {moves.map((next) => (
                  <form action={adminOrderAction} key={next}>
                    {hidden}
                    <input name="op" type="hidden" value="status" />
                    <input name="status" type="hidden" value={next} />
                    <ConfirmSubmitButton
                      question={
                        next === "cancelled"
                          ? order.amountPaid > 0
                            ? `Huỷ đơn đã thu ${order.amountPaid.toLocaleString("vi-VN")} đ? Nhớ hoàn tiền cho khách. Không hoàn tác được.`
                            : "Huỷ đơn này? Không hoàn tác được."
                          : `Chuyển đơn sang "${moveLabels[next] ?? orderStatusLabels[next]}"?`
                      }
                      variant={
                        next === "cancelled" ? "destructive" : "secondary"
                      }
                    >
                      {moveLabels[next] ?? orderStatusLabels[next]}
                    </ConfirmSubmitButton>
                  </form>
                ))}
              </div>
              <p className="mt-4 text-xs leading-5 text-muted-foreground">
                Chỉ chuyển sang đang in khi đã nhận đủ tiền cọc, và chỉ đánh dấu
                đã giao khi đã nhận đủ tổng tiền.
              </p>
            </ProductSurface>
          ) : null}

          <ProductSurface>
            <h2 className="text-lg font-medium">Khách và nơi nhận</h2>
            <dl className="mt-4 divide-y divide-border/60">
              <Row label="Tài khoản" value={order.userEmail ?? "Đã xoá"} />
              <Row label="Người nhận" value={order.recipientName} />
              <Row label="Số điện thoại" value={order.recipientPhone} />
              <Row label="Địa chỉ" value={order.recipientAddress} />
              {order.note ? <Row label="Ghi chú" value={order.note} /> : null}
              {order.qrCodeId ? (
                <Row
                  label="Thẻ mẫu"
                  value={
                    <Link
                      className="underline underline-offset-4"
                      href={`/admin/qr/${order.qrCodeId}`}
                    >
                      {order.qrToken}
                    </Link>
                  }
                />
              ) : null}
              {order.presetId ? (
                <Row label="Mẫu thẻ lẻ" value={order.presetId} />
              ) : null}
              <Row
                label="Đồng ý điều khoản lúc"
                value={dateFormatter.format(order.consentAt)}
              />
            </dl>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Nội dung đã đồng ý: {order.consentText}
            </p>
          </ProductSurface>

          <ProductSurface>
            <h2 className="text-lg font-medium">Nhật ký</h2>
            <ul className="mt-4 grid gap-3 text-sm">
              {events.map((event, index) => (
                <li className="flex justify-between gap-6" key={index}>
                  <span>
                    {eventLabel(event.action)}
                    {event.amount !== null
                      ? ` · ${formatVnd(event.amount)}`
                      : ""}
                    <span className="block text-xs text-muted-foreground">
                      {event.actorEmail ?? "Hệ thống"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {dateFormatter.format(event.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </ProductSurface>
        </div>
      </ProductPage>
    </>
  );
}
