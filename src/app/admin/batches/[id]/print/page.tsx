import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ProductPage } from "@/components/product/product-page";
import { Button } from "@/components/ui/button";
import { AdminPrintButton } from "@/features/admin/admin-qr-batch-forms";
import { getAdminQrBatch } from "@/features/admin/qr-batch-data";
import { createPublicQrSvg } from "@/features/qr/create-public-qr-svg";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

const sizes = [20, 25, 30, 40, 50];

/** Trang in cả lô: mỗi ô một mã QR, không có mã kích hoạt. */
export default async function AdminQrBatchPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  const batch = id.success ? await getAdminQrBatch(id.data) : null;
  if (!batch) notFound();

  const query = await searchParams;
  const size = sizes.includes(Number(query.size)) ? Number(query.size) : 30;
  const labels = query.labels !== "0";
  const cells = await Promise.all(
    batch.items.map(async (item) => ({
      ...item,
      svg: await createPublicQrSvg(item.token),
    })),
  );
  const href = (next: { labels?: boolean; size?: number }) =>
    `/admin/batches/${batch.id}/print?size=${next.size ?? size}&labels=${(next.labels ?? labels) ? 1 : 0}`;

  return (
    <ProductPage className="print:max-w-none print:p-0">
      <div className="mb-8 grid gap-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild size="sm" variant="ghost">
            <Link href={`/admin/batches/${batch.id}`}>Quay lại lô mã</Link>
          </Button>
          <AdminPrintButton />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Cỡ mã QR:</span>
          {sizes.map((option) => (
            <Button
              asChild
              key={option}
              size="xs"
              variant={option === size ? "default" : "secondary"}
            >
              <Link href={href({ size: option })}>{option} mm</Link>
            </Button>
          ))}
          <Button asChild size="xs" variant="secondary">
            <Link href={href({ labels: !labels })}>
              {labels ? "Ẩn số thứ tự" : "Hiện số thứ tự"}
            </Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {batch.name} · {cells.length} mã. Trang này không chứa mã kích hoạt.
        </p>
      </div>
      <main
        className="flex flex-wrap gap-[3mm] [print-color-adjust:exact]"
        data-batch-print
      >
        {cells.map((cell) => (
          <figure
            className="break-inside-avoid bg-white text-center text-black"
            key={cell.id}
            style={{ width: `${size}mm` }}
          >
            <div
              className="[&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: cell.svg }}
            />
            {labels ? (
              <figcaption className="pb-[1mm] font-mono text-[6pt] leading-tight">
                {cell.serial} · {cell.token}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </main>
    </ProductPage>
  );
}
