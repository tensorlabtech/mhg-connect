import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ProductHeader } from "@/components/product/product-header";
import {
  ProductPage,
  ProductPageIntro,
  ProductSurface,
} from "@/components/product/product-page";
import { Button } from "@/components/ui/button";
import { cardOrderKinds, type CardOrderKind } from "@/db/schema/product";
import { OrderForm } from "@/features/orders/order-form";
import { ORDER_CONSENT_TEXT } from "@/features/policies/policy-content";
import { getQrCardPresets } from "@/features/qr/qr-card-preset-data";
import { groupQrCardPresets } from "@/features/qr/qr-card-presets";
import { getOwnedQr } from "@/features/qr/qr-data";
import { ordersEnabled } from "@/lib/runtime-env";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function NewOrderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!ordersEnabled) redirect("/dashboard");
  const query = await searchParams;
  const session = await requireSession("/orders/new");
  const [owned, presets] = await Promise.all([
    getOwnedQr(session.user.id),
    getQrCardPresets(),
  ]);
  const cards = owned
    .filter((qr) => qr.status === "active")
    .map((qr) => ({
      id: qr.id,
      label: `${qr.profileName ?? "Chưa gắn hồ sơ"} · ${qr.publicToken}`,
    }));
  const wantedCard = typeof query.qr === "string" ? query.qr : "";
  const defaultCardId =
    cards.find((card) => card.id === wantedCard)?.id ?? cards[0]?.id ?? "";
  const wantedKind = cardOrderKinds.find((kind) => kind === query.kind);
  const defaultKind: CardOrderKind =
    wantedKind && (wantedKind === "retail" || cards.length)
      ? wantedKind
      : cards.length
        ? "own"
        : "retail";

  return (
    <>
      <ProductHeader email={session.user.email} />
      <ProductPage className="pt-6 sm:pt-8" width="narrow">
        <Button asChild className="mb-6 w-fit" size="sm" variant="ghost">
          <Link href="/orders">
            <ArrowLeft /> Đơn của tôi
          </Link>
        </Button>
        <ProductPageIntro
          description="Chọn loại thẻ, số lượng và nơi nhận. Thẻ in theo thiết kế riêng đặt tối thiểu 4 tấm; thẻ lẻ theo mẫu có sẵn mua từ 1 tấm."
          title="Đặt in thẻ"
        />
        <ProductSurface>
          <OrderForm
            cards={cards}
            consentText={ORDER_CONSENT_TEXT}
            defaultCardId={defaultCardId}
            defaultKind={defaultKind}
            presetGroups={groupQrCardPresets(presets).map((group) => ({
              category: group.category,
              presets: group.presets.map((preset) => ({
                id: preset.id,
                name: preset.name,
              })),
            }))}
          />
        </ProductSurface>
      </ProductPage>
    </>
  );
}
