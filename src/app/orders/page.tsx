import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ProductHeader } from "@/components/product/product-header";
import {
  ProductPage,
  ProductPageIntro,
} from "@/components/product/product-page";
import { Button } from "@/components/ui/button";
import {
  formatVnd,
  orderKindLabels,
  orderStatusLabels,
} from "@/features/orders/order-rules";
import { getOrdersForUser } from "@/features/orders/order-service";
import { ordersEnabled } from "@/lib/runtime-env";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" });

export default async function OrdersPage() {
  if (!ordersEnabled) redirect("/dashboard");
  const session = await requireSession("/orders");
  const orders = await getOrdersForUser(session.user.id);

  return (
    <>
      <ProductHeader email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8" width="narrow">
        <Button asChild className="mb-6 w-fit" size="sm" variant="ghost">
          <Link href="/dashboard">
            <ArrowLeft /> Bảng điều khiển
          </Link>
        </Button>
        <ProductPageIntro
          actions={
            <Button asChild>
              <Link href="/orders/new">
                <Plus /> Đặt in thẻ
              </Link>
            </Button>
          }
          description="Theo dõi báo giá, thanh toán và giao hàng của từng đơn."
          title="Đơn của tôi"
        />
        {orders.length ? (
          <div className="grid gap-2">
            {orders.map((order) => (
              <Link
                className="group grid gap-2 rounded-surface bg-card p-5 transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 sm:grid-cols-[1.4fr_1fr_auto] sm:items-center sm:px-6"
                data-order-row
                href={`/orders/${order.id}`}
                key={order.id}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {order.code} · {order.quantity} tấm
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {orderKindLabels[order.kind]} ·{" "}
                    {dateFormatter.format(order.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-sm">{orderStatusLabels[order.status]}</p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {order.total === null
                      ? "Chưa có tổng tiền"
                      : formatVnd(order.total)}
                  </p>
                </div>
                <ArrowRight className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-1 sm:block" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="py-16 text-center">
            <p className="font-heading text-3xl">Chưa có đơn nào</p>
            <p className="mt-3 text-sm text-muted-foreground">
              Đặt in thẻ của bạn hoặc mua thẻ lẻ theo mẫu có sẵn.
            </p>
          </div>
        )}
      </ProductPage>
    </>
  );
}
