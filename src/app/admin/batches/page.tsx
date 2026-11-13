import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";

import {
  DashboardBentoLayout,
  DashboardBentoSidebarCard,
} from "@/components/product/dashboard-bento";
import { ProductHeader } from "@/components/product/product-header";
import {
  ProductPage,
  ProductSectionHeading,
  ProductSurface,
} from "@/components/product/product-page";
import { Button } from "@/components/ui/button";
import { AdminQrBatchCreateForm } from "@/features/admin/admin-qr-batch-forms";
import { getAdminQrBatches } from "@/features/admin/qr-batch-data";
import { QR_BATCH_MAX_QUANTITY } from "@/features/admin/qr-batch-service";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";
// Tạo một lô 500 mã cần băm 500 mã kích hoạt; cho phép chạy lâu hơn mặc định.
export const maxDuration = 60;

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function AdminQrBatchesPage() {
  const session = await requireAdmin();
  const batches = await getAdminQrBatches();

  return (
    <>
      <ProductHeader admin email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8">
        <DashboardBentoLayout
          sidebar={
            <>
              <Button asChild className="w-fit" size="sm" variant="ghost">
                <Link href="/admin">
                  <ArrowLeft /> Quay lại
                </Link>
              </Button>
              <DashboardBentoSidebarCard>
                <p className="text-xs tracking-[0.14em] text-gold uppercase">
                  In sticker
                </p>
                <h1 className="mt-4 font-heading text-4xl leading-none tracking-[-0.035em]">
                  Lô mã QR
                </h1>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  Tạo nhiều mã một lần để in sticker. Mỗi sticker đi kèm một mã
                  kích hoạt in bên trong bao bì: chỉ người mua mở hộp mới kích
                  hoạt được, sau đó ai quét cũng xem được hồ sơ.
                </p>
              </DashboardBentoSidebarCard>
            </>
          }
        >
          <section>
            <ProductSectionHeading title="Tạo lô mới" />
            <ProductSurface>
              <AdminQrBatchCreateForm maxQuantity={QR_BATCH_MAX_QUANTITY} />
            </ProductSurface>
          </section>

          <section className="mt-10">
            <ProductSectionHeading
              count={`${batches.length} lô`}
              title="Các lô đã tạo"
            />
            {batches.length ? (
              <div className="grid gap-2">
                {batches.map((batch) => (
                  <Link
                    className="group grid gap-3 rounded-surface bg-card p-5 transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 active:translate-y-px md:grid-cols-[1.6fr_1fr_1fr_auto] md:items-center md:px-6"
                    href={`/admin/batches/${batch.id}`}
                    key={batch.id}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {batch.name}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {dateFormatter.format(batch.createdAt)}
                      </p>
                    </div>
                    <p className="text-sm tabular-nums">
                      {batch.quantity}{" "}
                      <span className="text-muted-foreground">mã</span>
                    </p>
                    <p className="text-sm tabular-nums">
                      {batch.activatedCount}{" "}
                      <span className="text-muted-foreground">
                        đã kích hoạt
                      </span>
                    </p>
                    <ArrowRight className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-1 md:block" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-16 text-center">
                <p className="font-heading text-3xl">Chưa có lô nào</p>
                <p className="mt-3 text-sm text-muted-foreground">
                  Tạo lô đầu tiên ở phía trên.
                </p>
              </div>
            )}
          </section>
        </DashboardBentoLayout>
      </ProductPage>
    </>
  );
}
