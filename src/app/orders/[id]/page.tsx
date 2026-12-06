import { ArrowLeft, CheckCircle2, ExternalLink } from "lucide-react";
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
  paymentDueNow,
} from "@/features/orders/order-rules";
import { getOrderForUser } from "@/features/orders/order-service";
import { createLocalPaymentInfo } from "@/features/orders/local-payment";
import { OrderPaymentAutoRefresh } from "@/features/orders/order-payment-auto-refresh";
import { PaymentCopyButton } from "@/features/orders/payment-copy-button";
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

function CopyableValue({
  copyValue,
  label,
  value,
}: {
  copyValue: string;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      <span>{value}</span>
      <PaymentCopyButton label={label} value={copyValue} />
    </span>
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
  const paymentOutstanding =
    order.total !== null &&
    order.amountPaid < order.total &&
    !["cancelled", "quote"].includes(order.status);
  const deposit =
    order.total === null ? 0 : depositDue(order.total, order.depositPercent);
  const dueNow = paymentDueNow(order);
  const info = paymentOutstanding
    ? (order.paymentInfo ?? createLocalPaymentInfo(order))
    : null;
  const qr = info ? await createPaymentQrDataUri(info.qr) : null;
  const hasReceivedPayment = order.amountPaid > 0 && order.status !== "cancelled";
  const canCancel =
    order.amountPaid === 0 &&
    ["quote", "awaiting-payment"].includes(order.status);
  const notice =
    query.created === "1"
      ? "Đã nhận đơn của bạn."
      : query.cancelled === "1"
        ? "Đơn đã được huỷ."
        : query.checked === "unavailable"
          ? "Chưa kết nối được hệ thống kiểm tra thanh toán. Đơn của bạn vẫn được giữ nguyên; vui lòng thử lại sau ít phút."
          : query.checked === "updated"
            ? "Đã nhận tiền và cập nhật tình trạng đơn."
            : query.checked === "1"
              ? paymentOutstanding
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
              <div className="mt-4 grid gap-3 text-sm leading-6 text-muted-foreground">
                <p>
                  Đơn đang chờ báo giá. Tổng tiền và cách chuyển khoản sẽ hiện ở
                  đây khi đơn được xác nhận; bạn chưa phải trả gì lúc này.
                </p>
                <p>
                  {seller.name} sẽ gửi hướng dẫn chuyển khoản qua số điện thoại
                  bạn đã ghi trong đơn
                  {seller.hotline ? ` (hotline ${seller.hotline})` : ""}.
                </p>
              </div>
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
                {paymentOutstanding ? (
                  <Row
                    label="Cần chuyển lần này"
                    value={<strong>{formatVnd(dueNow)}</strong>}
                  />
                ) : null}
              </dl>
            )}

            {hasReceivedPayment ? (
              <div
                className="mt-6 flex gap-3 rounded-overlay border border-success/25 bg-success/10 p-4"
                data-payment-received
              >
                <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" />
                <div>
                  <h3 className="font-medium text-success">Đã nhận tiền</h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Hệ thống đã ghi nhận {formatVnd(order.amountPaid)}.
                    {order.status === "paid"
                      ? " Đơn đã được thanh toán đủ. Cảm ơn bạn."
                      : order.amountPaid >= deposit && order.depositPercent < 100
                        ? ` Đơn đã đủ tiền cọc; phần còn lại là ${formatVnd(
                            Math.max(0, (order.total ?? 0) - order.amountPaid),
                          )}.`
                        : " Khoản tiền đã được cộng vào đơn."}
                  </p>
                </div>
              </div>
            ) : null}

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
                    <Row
                      label="Số tài khoản"
                      value={
                        <CopyableValue
                          copyValue={info.bankAccount}
                          label="số tài khoản"
                          value={info.bankAccount}
                        />
                      }
                    />
                    <Row label="Chủ tài khoản" value={info.bankAccountName} />
                    <Row
                      label="Số tiền"
                      value={
                        <CopyableValue
                          copyValue={String(dueNow)}
                          label="số tiền"
                          value={<strong>{formatVnd(dueNow)}</strong>}
                        />
                      }
                    />
                    <Row
                      label="Nội dung chuyển khoản"
                      value={
                        <CopyableValue
                          copyValue={info.transferContent}
                          label="nội dung chuyển khoản"
                          value={<strong>{info.transferContent}</strong>}
                        />
                      }
                    />
                  </dl>
                  <p className="mt-4 text-xs leading-5 text-muted-foreground">
                    Quét QR hoặc nhập đúng số tiền và nội dung để hệ thống tự
                    nhận ra đơn. Chỉ chuyển vào tài khoản đứng tên{" "}
                    <strong className="text-foreground">
                      {info.bankAccountName}
                    </strong>
                    ; không chuyển vào tài khoản cá nhân.
                  </p>
                  {info.mode !== "live" ? (
                    <p className="mt-2 text-xs leading-5 text-destructive">
                      Hệ thống thanh toán đang ở chế độ thử. Chưa chuyển tiền
                      thật.
                    </p>
                  ) : null}
                  <div className="mt-5 flex flex-wrap gap-2">
                    <form action={refreshOrderPaymentAction}>
                      <input name="id" type="hidden" value={order.id} />
                      <Button type="submit" variant="secondary">
                        Tôi đã chuyển khoản, kiểm tra
                      </Button>
                    </form>
                    {info.checkoutUrl ? (
                      <Button asChild className="sm:hidden" variant="outline">
                        <a
                          href={info.checkoutUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <ExternalLink /> Mở app ngân hàng
                        </a>
                      </Button>
                    ) : null}
                  </div>
                  <OrderPaymentAutoRefresh orderId={order.id} />
                </div>
              </div>
            ) : paymentOutstanding ? (
              <p className="mt-6 text-sm leading-6 text-muted-foreground">
                Chưa tạo được mã chuyển khoản cho đơn này. Vui lòng thử lại sau
                hoặc liên hệ hỗ trợ; chưa chuyển tiền vào tài khoản cá nhân.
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
