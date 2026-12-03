import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ProductHeader } from "@/components/product/product-header";
import { ProductPage, ProductSurface } from "@/components/product/product-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  cancelOrderAction,
  refreshOrderPaymentAction,
} from "@/features/orders/order-actions";
import {
  depositDue,
  formatVnd,
  orderKindLabels,
  orderStatusLabels,
} from "@/features/orders/order-rules";
import { getOrderForUser } from "@/features/orders/order-service";
import { createPaymentQrDataUri } from "@/features/orders/payment-qr";
import { getSeller } from "@/features/policies/seller";
import { ordersEnabled } from "@/lib/runtime-env";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">{value}</dd>
    </div>
  );
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!ordersEnabled) redirect("/dashboard");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const session = await requireSession("/orders");
  if (!z.uuid().safeParse(id).success) notFound();
  // Chỉ tìm trong đơn của chính người đang đăng nhập: đơn của người khác coi như không tồn tại.
  const order = await getOrderForUser(session.user.id, id);
  if (!order) notFound();

  const seller = getSeller();
  const unpaid = ["awaiting-payment", "deposit-paid"].includes(order.status);
  const deposit =
    order.total === null ? 0 : depositDue(order.total, order.depositPercent);
  const dueNow =
    order.total === null
      ? 0
      : Math.max(
          0,
          (order.amountPaid < deposit ? deposit : order.total) -
            order.amountPaid,
        );
  const info = unpaid ? order.paymentInfo : null;
  const qr = info ? await createPaymentQrDataUri(info.qr) : null;
  const canCancel =
    order.amountPaid === 0 &&
    ["quote", "awaiting-payment"].includes(order.status);
  const notice =
    query.created === "1"
      ? "Đã nhận đơn của bạn."
      : query.cancelled === "1"
        ? "Đơn đã được huỷ."
        : query.checked === "1"
          ? unpaid
            ? "Chưa thấy khoản thanh toán mới. Chuyển khoản có thể mất vài phút để ghi nhận."
            : "Đã cập nhật tình trạng thanh toán."
          : null;

  return (
    <>
      <ProductHeader email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8" width="narrow">
        <Button asChild className="mb-6 w-fit" size="sm" variant="ghost">
          <Link href="/orders">
            <ArrowLeft /> Đơn của tôi
          </Link>
        </Button>
        {notice ? (
          <Alert className="mb-6">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        ) : null}
        {query.error === "cancel" ? (
          <Alert className="mb-6" variant="destructive">
            <AlertDescription>
              Đơn này không còn tự huỷ được. Hãy liên hệ để được hỗ trợ.
            </AlertDescription>
          </Alert>
        ) : null}

        <p className="text-xs tracking-[0.14em] text-gold uppercase">
          {orderStatusLabels[order.status]}
        </p>
        <h1
          className="mt-4 font-heading text-4xl leading-none tracking-[-0.035em] sm:text-5xl"
          data-order-code
        >
          Đơn {order.code}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {orderKindLabels[order.kind]} · {order.quantity} tấm · đặt lúc{" "}
          {dateFormatter.format(order.createdAt)}
        </p>

        <div className="mt-8 grid gap-4">
          <ProductSurface data-order-payment>
            <h2 className="text-lg font-medium">Thanh toán</h2>
            {order.total === null ? (
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                Đơn đang chờ báo giá. Tổng tiền và cách chuyển khoản sẽ hiện ở
                đây khi đơn được xác nhận; bạn chưa phải trả gì lúc này.
              </p>
            ) : (
              <dl className="mt-4 divide-y divide-border/60">
                <Row label="Tổng tiền" value={formatVnd(order.total)} />
                {order.depositPercent < 100 ? (
                  <Row
                    label={`Đặt cọc ${order.depositPercent}% để bắt đầu in`}
                    value={formatVnd(deposit)}
                  />
                ) : null}
                <Row
                  label="Đã thanh toán"
                  value={formatVnd(order.amountPaid)}
                />
                {unpaid ? (
                  <Row
                    label="Cần chuyển lần này"
                    value={<strong>{formatVnd(dueNow)}</strong>}
                  />
                ) : null}
              </dl>
            )}

            {info ? (
              <div className="mt-6 grid gap-6 sm:grid-cols-[13rem_1fr] sm:items-start">
                {qr ? (
                  <Image
                    alt="Mã QR chuyển khoản"
                    className="w-52 rounded-md bg-white p-3"
                    data-payment-qr
                    height={208}
                    src={qr}
                    unoptimized
                    width={208}
                  />
                ) : null}
                <div>
                  <dl className="divide-y divide-border/60">
                    <Row label="Ngân hàng" value={info.bankName} />
                    <Row label="Số tài khoản" value={info.bankAccount} />
                    <Row label="Chủ tài khoản" value={info.bankAccountName} />
                    <Row
                      label="Nội dung chuyển khoản"
                      value={<strong>{info.transferContent}</strong>}
                    />
                  </dl>
                  <p className="mt-4 text-xs leading-5 text-muted-foreground">
                    Ghi đúng nội dung chuyển khoản để hệ thống tự nhận ra đơn.
                    {order.depositPercent < 100 && order.amountPaid < deposit
                      ? ` Mã QR ghi sẵn tổng tiền; nếu chỉ đặt cọc, hãy sửa số tiền trong ứng dụng ngân hàng thành ${formatVnd(dueNow)}.`
                      : ""}
                  </p>
                  {info.mode !== "live" ? (
                    <p className="mt-2 text-xs leading-5 text-destructive">
                      Hệ thống thanh toán đang ở chế độ thử. Chưa chuyển tiền
                      thật.
                    </p>
                  ) : null}
                  <form action={refreshOrderPaymentAction} className="mt-5">
                    <input name="id" type="hidden" value={order.id} />
                    <Button type="submit" variant="secondary">
                      Tôi đã chuyển khoản, kiểm tra
                    </Button>
                  </form>
                </div>
              </div>
            ) : unpaid ? (
              <p className="mt-6 text-sm leading-6 text-muted-foreground">
                {seller.name} sẽ gửi hướng dẫn chuyển khoản qua số điện thoại
                bạn đã ghi trong đơn
                {seller.hotline ? ` (hotline ${seller.hotline})` : ""}. Chỉ
                chuyển khoản vào tài khoản mang tên công ty, không chuyển vào
                tài khoản cá nhân.
              </p>
            ) : null}
          </ProductSurface>

          <ProductSurface>
            <h2 className="text-lg font-medium">Nhận hàng</h2>
            <dl className="mt-4 divide-y divide-border/60">
              <Row label="Người nhận" value={order.recipientName} />
              <Row label="Số điện thoại" value={order.recipientPhone} />
              <Row label="Địa chỉ" value={order.recipientAddress} />
              {order.note ? <Row label="Ghi chú" value={order.note} /> : null}
            </dl>
          </ProductSurface>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              className="text-sm text-muted-foreground underline underline-offset-4"
              href="/chinh-sach"
            >
              Chính sách thanh toán, giao hàng, đổi trả
            </Link>
            {canCancel ? (
              <form action={cancelOrderAction}>
                <input name="id" type="hidden" value={order.id} />
                <Button size="sm" type="submit" variant="ghost">
                  Huỷ đơn
                </Button>
              </form>
            ) : null}
          </div>
        </div>
      </ProductPage>
    </>
  );
}
