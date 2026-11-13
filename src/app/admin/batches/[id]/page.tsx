import { ArrowLeft, Download, Printer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  DashboardBentoLayout,
  DashboardBentoSidebarCard,
  DashboardMetric,
  DashboardMetricGrid,
} from "@/components/product/dashboard-bento";
import { ProductHeader } from "@/components/product/product-header";
import {
  ProductPage,
  ProductSectionHeading,
  ProductSurface,
} from "@/components/product/product-page";
import { StatusBadge } from "@/components/product/status-badge";
import { Button } from "@/components/ui/button";
import { AdminQrRegenerateCodes } from "@/features/admin/admin-qr-batch-forms";
import { getAdminQrBatch } from "@/features/admin/qr-batch-data";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function AdminQrBatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  const batch = id.success ? await getAdminQrBatch(id.data) : null;
  if (!batch) notFound();

  const activated = batch.items.filter((item) => item.status !== "available");
  const waiting = batch.items.length - activated.length;
  const now = new Date();
  const lockedOut = batch.items.filter(
    (item) => item.lockedUntil && item.lockedUntil > now,
  ).length;

  return (
    <>
      <ProductHeader admin email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8">
        <DashboardBentoLayout
          sidebar={
            <>
              <Button asChild className="w-fit" size="sm" variant="ghost">
                <Link href="/admin/batches">
                  <ArrowLeft /> Các lô mã
                </Link>
              </Button>
              <DashboardBentoSidebarCard>
                <h2 className="text-lg font-medium">In sticker</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Ảnh QR và danh sách link không chứa mã kích hoạt, gửi nhà in
                  được.
                </p>
                <div className="mt-6 grid gap-2">
                  <Button asChild className="w-full">
                    <Link
                      href={`/admin/batches/${batch.id}/print`}
                      target="_blank"
                    >
                      <Printer /> Trang in mã QR
                    </Link>
                  </Button>
                  <Button asChild className="w-full" variant="outline">
                    <a href={`/admin/batches/${batch.id}/download`}>
                      <Download /> Tải ảnh QR (ZIP)
                    </a>
                  </Button>
                </div>
              </DashboardBentoSidebarCard>
            </>
          }
        >
          <header>
            <p className="text-xs tracking-[0.14em] text-gold uppercase">
              Lô mã QR
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] break-words sm:text-4xl">
              {batch.name}
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Tạo {dateFormatter.format(batch.createdAt)}
              {batch.createdByEmail ? ` bởi ${batch.createdByEmail}` : ""}
            </p>
          </header>

          <div className="mt-8">
            <DashboardMetricGrid>
              <DashboardMetric label="Tổng mã" value={batch.items.length} />
              <DashboardMetric label="Đã kích hoạt" value={activated.length} />
              <DashboardMetric label="Chưa kích hoạt" value={waiting} />
            </DashboardMetricGrid>
          </div>

          <section className="mt-10">
            <ProductSectionHeading title="Mã kích hoạt" />
            <ProductSurface>
              <p className="mb-5 max-w-2xl text-sm leading-6 text-muted-foreground">
                Mã kích hoạt chỉ hiện một lần lúc tạo lô và hệ thống không lưu
                bản đọc được. Nếu mất file trước khi in, hãy cấp lại mã cho các
                sticker chưa kích hoạt. Mã cũ của những sticker đó sẽ hết hiệu
                lực ngay, nên chỉ làm khi chưa giao sticker cho khách.
                {lockedOut
                  ? ` Hiện có ${lockedOut} mã đang tạm khoá vì nhập sai nhiều lần.`
                  : ""}
              </p>
              <AdminQrRegenerateCodes
                description={`Cấp mã kích hoạt mới cho ${waiting} sticker chưa kích hoạt trong lô này. Mã đã in trước đó cho các sticker này sẽ không dùng được nữa. Sticker đã kích hoạt không bị ảnh hưởng.`}
                id={batch.id}
                label={batch.name}
                scope="batch"
                triggerLabel="Cấp lại mã kích hoạt cho cả lô"
              />
            </ProductSurface>
          </section>

          <section className="mt-10">
            <ProductSectionHeading
              count={`${batch.items.length} mã`}
              title="Các mã trong lô"
            />
            <div className="grid gap-1.5">
              {batch.items.map((item) => (
                <Link
                  className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 rounded-overlay bg-card px-4 py-3 text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 md:grid-cols-[3.5rem_12rem_auto_1fr]"
                  href={`/admin/qr/${item.id}`}
                  key={item.id}
                >
                  <span className="text-muted-foreground tabular-nums">
                    {item.serial}
                  </span>
                  <span className="font-mono">{item.token}</span>
                  <StatusBadge status={item.status} />
                  <span className="col-span-3 truncate text-xs text-muted-foreground md:col-span-1 md:text-right">
                    {item.ownerEmail ??
                      (item.lockedUntil && item.lockedUntil > now
                        ? "Đang tạm khoá nhập mã"
                        : item.failedAttempts
                          ? `Nhập sai ${item.failedAttempts} lần`
                          : "")}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </DashboardBentoLayout>
      </ProductPage>
    </>
  );
}
