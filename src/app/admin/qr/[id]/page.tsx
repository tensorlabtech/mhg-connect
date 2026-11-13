import { ArrowLeft, ArrowUpRight, Printer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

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
import { StatusBadge } from "@/components/product/status-badge";
import { Button } from "@/components/ui/button";
import { AdminQrActions } from "@/features/admin/admin-qr-actions";
import { AdminQrActivationActions } from "@/features/admin/admin-qr-activation-actions";
import { getAdminQrDetail } from "@/features/admin/admin-data";
import { AdminQrPreviewDialog } from "@/features/admin/admin-qr-preview-dialog";
import { createPublicQrSvg } from "@/features/qr/create-public-qr-svg";
import { getQrActivationState, getQrCardDesigns } from "@/features/qr/qr-data";
import { getEnterpriseBrand } from "@/features/enterprise/enterprise-data";
import { requireAdmin } from "@/lib/session";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function AdminQrDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireAdmin();
  const { id } = await params;
  const qr = await getAdminQrDetail(id);
  if (!qr) notFound();
  const brand = await getEnterpriseBrand(qr.ownerId);
  const query = await searchParams;
  const updated = typeof query.updated === "string" ? query.updated : "";
  const created = query.created === "1";
  const hasTransitionError = query.error === "invalid-transition";
  const svg = await createPublicQrSvg(qr.publicToken);
  const designs = (await getQrCardDesigns([qr.id])).get(qr.id) ?? [];
  const activation = await getQrActivationState(qr.id);
  const rows = [
    { label: "Ngày tạo", value: dateFormatter.format(qr.createdAt) },
    {
      label: "Kích hoạt",
      value: qr.activatedAt
        ? dateFormatter.format(qr.activatedAt)
        : "Chưa kích hoạt",
    },
    { label: "Chủ sở hữu", value: qr.ownerEmail ?? "Chưa có" },
    { label: "Hồ sơ đang dùng", value: qr.profileName ?? "Chưa liên kết" },
    { label: "Lượt quét", value: String(qr.scanCount) },
    ...(qr.batchId
      ? [{ label: "Lô", value: `${qr.batchName} · số ${qr.batchSerial}` }]
      : []),
    {
      label: "Mã kích hoạt",
      value: !activation
        ? "Không yêu cầu"
        : activation.lockedUntil
          ? `Bắt buộc · đang tạm khoá đến ${dateFormatter.format(activation.lockedUntil)}`
          : activation.failedAttempts
            ? `Bắt buộc · đã nhập sai ${activation.failedAttempts} lần`
            : "Bắt buộc",
    },
  ];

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
                <div>
                  <h2 className="text-lg font-medium">Chia sẻ và in</h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    Mở thẻ QR để gửi cho người nhận hoặc tạo bản in.
                  </p>
                </div>
                <div className="mt-6 grid gap-2">
                  <AdminQrPreviewDialog
                    backgroundUrl={qr.cardBackgroundUrl}
                    className="w-full"
                    defaultOpen={created}
                    id={qr.id}
                    location={qr.profileLocation}
                    profileDescription={[qr.profileTitle, qr.profileCompany]
                      .filter(Boolean)
                      .join(" · ")}
                    profileName={qr.profileName}
                    publicToken={qr.publicToken}
                    status={qr.status}
                    orientation={qr.cardOrientation}
                    position={qr.cardPosition}
                    logoUrl={brand.url}
                    logoName={brand.name}
          appearance={qr.cardAppearance}
          identity={{ avatarUrl: qr.profileAvatarUrl, phone: qr.profileVisibleFields?.phone === false ? null : qr.profilePhone, website: qr.profileVisibleFields?.website === false ? null : qr.profileWebsite, title: qr.profileVisibleFields?.title === false ? null : qr.profileTitle, company: qr.profileVisibleFields?.company === false ? null : qr.profileCompany }}
                    svg={svg}
                    font={qr.cardFont}
                    tagline={qr.cardTagline}
                    textColor={qr.cardTextColor}
                    textStyle={qr.cardTextStyle}
                  />
                  <Button asChild className="w-full" variant="outline">
                    <Link href={`/admin/qr/${qr.id}/print`} target="_blank">
                      <Printer /> Bản in mã QR
                    </Link>
                  </Button>
                  {designs.map((design) => (
                    <Button
                      asChild
                      className="w-full"
                      key={design.id}
                      variant="ghost"
                    >
                      <Link
                        href={`/admin/qr/${qr.id}/print?design=${design.id}`}
                        target="_blank"
                      >
                        <Printer /> In mẫu “{design.name}”
                      </Link>
                    </Button>
                  ))}
                </div>
              </DashboardBentoSidebarCard>
            </>
          }
        >
          <header className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-[-0.03em] text-gold sm:text-4xl">
                {qr.publicToken}
              </h1>
              <StatusBadge status={qr.status} />
            </div>
            <Button asChild variant="outline">
              <Link href={`/q/${qr.publicToken}`} target="_blank">
                Mở trang mã <ArrowUpRight />
              </Link>
            </Button>
          </header>
          {created ? (
            <p className="mt-6 text-sm text-success" role="status">
              Đã tạo mã QR. Bạn có thể mở bản in ngay.
            </p>
          ) : null}
          {updated ? (
            <p className="mt-6 text-sm text-success" role="status">
              {updated === "activation-unlock"
                ? "Đã mở khoá nhập mã kích hoạt."
                : "Đã cập nhật trạng thái mã QR."}
            </p>
          ) : null}
          {hasTransitionError ? (
            <p className="mt-6 text-sm text-destructive" role="alert">
              Trạng thái mã đã thay đổi. Hãy tải lại trang và thử lại.
            </p>
          ) : null}
          <section className="mt-10">
            <ProductSectionHeading title="Thông tin mã" />
            <ProductSurface>
              <dl className="grid gap-6 sm:grid-cols-2">
                {rows.map((row) => (
                  <div key={row.label}>
                    <dt className="text-xs text-muted-foreground">
                      {row.label}
                    </dt>
                    <dd className="mt-2 text-sm break-words">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </ProductSurface>
          </section>
          {activation ? (
            <section className="mt-10">
              <ProductSectionHeading title="Mã kích hoạt" />
              <ProductSurface>
                <AdminQrActivationActions
                  available={qr.status === "available"}
                  failedAttempts={activation.failedAttempts}
                  id={qr.id}
                  token={qr.publicToken}
                />
              </ProductSurface>
            </section>
          ) : null}
          <section className="mt-10">
            <ProductSectionHeading title="Vận hành mã QR" />
            <ProductSurface>
              <AdminQrActions
                id={qr.id}
                status={qr.status}
                version={qr.version}
              />
            </ProductSurface>
          </section>
        </DashboardBentoLayout>
      </ProductPage>
    </>
  );
}
