import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";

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
import { getOrdersForAdmin } from "@/features/orders/order-service";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function AdminOrdersPage() {
  const session = await requireAdmin();
  const orders = await getOrdersForAdmin();
  const waiting = orders.filter((order) => order.status === "quote").length;

  return (
    <>
      <ProductHeader admin email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8">
        <Button asChild className="mb-6 w-fit" size="sm" variant="ghost">
          <Link href="/admin">
            <ArrowLeft /> Quay lại
          </Link>
        </Button>
        <ProductPageIntro
          description={`${orders.length} đơn gần nhất · ${waiting} đơn đang chờ báo giá.`}
          eyebrow="Vận hành"
          title="Đơn đặt thẻ"
        />
        {orders.length ? (
          <div className="grid gap-2">
            {orders.map((order) => (
              <Link
                className="group grid gap-2 rounded-surface bg-card p-5 transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 md:grid-cols-[1.1fr_1.4fr_1fr_1fr_auto] md:items-center md:px-6"
                data-admin-order-row
                href={`/admin/orders/${order.id}`}
                key={order.id}
              >
                <div>
                  <p className="text-sm font-medium">{order.code}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {dateFormatter.format(order.createdAt)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm">{order.recipientName}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {order.userEmail}
                  </p>
                </div>
                <p className="text-sm">
                  {order.quantity} tấm
                  <span className="block text-xs text-muted-foreground">
                    {orderKindLabels[order.kind]}
                  </span>
                </p>
                <p className="text-sm">
                  {orderStatusLabels[order.status]}
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {order.total === null
                      ? "Chưa báo giá"
                      : `${formatVnd(order.amountPaid)} / ${formatVnd(order.total)}`}
                  </span>
                </p>
                <ArrowRight className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-1 md:block" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="py-16 text-center">
            <p className="font-heading text-3xl">Chưa có đơn nào</p>
          </div>
        )}
      </ProductPage>
    </>
  );
}
