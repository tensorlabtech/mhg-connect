import { ArrowLeft, ArrowRight, LockKeyhole, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";

import { QrStateShell } from "@/components/product/qr-state-shell";
import { Button } from "@/components/ui/button";
import { ActivationExperience } from "@/features/qr/activation/activation-experience";
import { LANG_COOKIE, pickLang } from "@/features/qr/activation/activation-i18n";
import { defaultArtDesign, getPrintedCard } from "@/features/qr/printed-cards";
import { QrActivationClaim } from "@/features/qr/qr-activation-claim";
import {
  getOwnedProfiles,
  getQrActivationState,
  getQrByToken,
  recordScan,
} from "@/features/qr/qr-data";
import { PublicProfile } from "@/features/profile/public-profile";
import {
  localizeProfileDocument,
  resolveProfileLocale,
} from "@/features/profile/profile-article";
import { profileDocumentToFlat } from "@/features/profile/profile-document";
import { getPublishedProfileSnapshot } from "@/features/profile/published-profile-snapshot";
import { getSession } from "@/lib/session";
import { PublicBusinessCard } from "@/features/qr/public-business-card";
import { OwnerEditBar, ViewerJoinCta } from "@/features/qr/viewer-join-cta";

export const dynamic = "force-dynamic";
const getQrPageData = cache(getQrByToken);

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { token } = await params;
  const query = await searchParams;
  const result = await getQrPageData(token);
  const snapshot = getPublishedProfileSnapshot(result?.profile);
  const document = snapshot
    ? localizeProfileDocument(
        snapshot,
        resolveProfileLocale(snapshot, query.lang),
      )
    : null;

  if (!result || result.qr.status !== "active" || !document) {
    return {
      description: "Trạng thái mã QR trên Danh Thiết.",
      robots: { follow: false, index: false },
      title: "Mã QR",
    };
  }

  const profile = profileDocumentToFlat(document);
  const details = [
    profile.visibleFields.title ? profile.title : null,
    profile.visibleFields.company ? profile.company : null,
  ].filter(Boolean);
  const description = details.length
    ? `${details.join(" · ")} — Hồ sơ số trên Danh Thiết.`
    : `Hồ sơ số của ${profile.name} trên Danh Thiết.`;

  return {
    alternates: { canonical: `/q/${encodeURIComponent(token)}` },
    description,
    openGraph: {
      description,
      images: profile.avatarUrl
        ? [{ alt: profile.name, url: profile.avatarUrl }]
        : [
            {
              alt: "Danh Thiết — Kết nối sản phẩm với con người",
              height: 630,
              url: "/og-image.png",
              width: 1200,
            },
          ],
      locale: "vi_VN",
      siteName: "Danh Thiết",
      title: profile.name.trim() || "Hồ sơ",
      type: "website",
      url: `/q/${encodeURIComponent(token)}`,
    },
    title: profile.name.trim() || "Hồ sơ",
    twitter: {
      card: "summary_large_image",
      description,
      images: [profile.avatarUrl || "/og-image.png"],
      title: profile.name.trim() || "Hồ sơ",
    },
  };
}

export default async function QrPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const result = await getQrPageData(token);

  if (!result) {
    // Khách gõ tay mã in trên thẻ: chữ thường, thừa khoảng trắng, thiếu gạch nối.
    const canonical = canonicalQrToken(token);
    if (canonical && canonical !== token && (await getQrPageData(canonical))) {
      redirect(`/q/${encodeURIComponent(canonical)}`);
    }
    return (
      <QrStateShell
        actions={
          <Button asChild variant="outline">
            <Link href="/">
              <ArrowLeft /> Về trang chủ
            </Link>
          </Button>
        }
        eyebrow="Không tìm thấy mã"
        title="Mã QR không hợp lệ"
      >
        <p>
          Mã này chưa tồn tại trong hệ thống. Vui lòng kiểm tra lại đường dẫn
          hoặc tem QR.
        </p>
      </QrStateShell>
    );
  }

  if (result.qr.status === "locked") {
    return (
      <QrStateShell
        actions={
          <Button asChild variant="outline">
            <Link href={`/q/${encodeURIComponent(token)}`}>
              <RefreshCw /> Tải lại trạng thái
            </Link>
          </Button>
        }
        eyebrow={token}
        title="Hồ sơ đang tạm khóa"
      >
        <LockKeyhole className="mx-auto mb-5 size-8 text-destructive" />
        <p>
          Hồ sơ liên kết với mã QR này hiện chưa thể truy cập. Vui lòng quay lại
          sau.
        </p>
      </QrStateShell>
    );
  }

  const session = await getSession();

  if (result.qr.status === "available") {
    const activation = await getQrActivationState(result.qr.id);
    if (!session) {
      // Khách mới quét thẻ: trang kích hoạt 3D + điền một lần là có tài khoản, có hồ sơ.
      const printed = getPrintedCard(token);
      const returnTo = `/q/${encodeURIComponent(token)}?kichhoat=1`;
      // Tiếng hiển thị: khách đã chọn (cookie) hoặc theo ngôn ngữ máy, để trang ra đúng tiếng ngay, không nháy chữ.
      const initialLang = pickLang(
        (await cookies()).get(LANG_COOKIE)?.value,
        (await headers()).get("accept-language"),
      );
      return (
        <ActivationExperience
          initialLang={initialLang}
          cardElement={printed?.element ?? null}
          cardName={printed?.designName ?? null}
          cardUrl={
            printed?.imageUrl ?? `/the-mau/${defaultArtDesign(token).id}.webp`
          }
          loginHref={`/login?returnTo=${encodeURIComponent(returnTo)}`}
          requiresCode={Boolean(activation)}
          token={token}
        />
      );
    }

    const ownedProfiles = await getOwnedProfiles(session.user.id);
    const error = typeof query.error === "string" ? query.error : null;

    return (
      <QrActivationClaim
        activation={activation}
        autoClaim={query.kichhoat === "1"}
        email={session.user.email}
        error={error}
        profiles={ownedProfiles}
        token={token}
      />
    );
  }

  const isOwner = session?.user.id === result.qr.ownerId;
  const publishedDocument = getPublishedProfileSnapshot(result.profile);
  if (!result.profile || !publishedDocument) {
    return (
      <QrStateShell
        actions={
          isOwner ? (
            <Button asChild size="lg">
              <Link
                href={
                  result.profile
                    ? `/profiles/${result.profile.id}/edit`
                    : `/profiles/new?qr=${encodeURIComponent(token)}`
                }
              >
                {result.profile ? "Cập nhật hồ sơ" : "Tạo hồ sơ"} <ArrowRight />
              </Link>
            </Button>
          ) : undefined
        }
        eyebrow={token}
        title="Hồ sơ chưa sẵn sàng"
      >
        <p>
          {isOwner
            ? "Lưu hồ sơ để người quét mã có thể xem thông tin của bạn."
            : "Chủ sở hữu đang hoàn thiện hồ sơ. Vui lòng quay lại sau."}
        </p>
      </QrStateShell>
    );
  }

  const userAgent = (await headers()).get("user-agent");
  if (!isOwner) {
    after(async () => {
      await recordScan(result.qr.id, userAgent).catch(() => undefined);
    });
  }
  const profile = { ...result.profile, publicToken: token };
  const locale = resolveProfileLocale(publishedDocument, query.lang);
  const localized = localizeProfileDocument(publishedDocument, locale);
  const flat = profileDocumentToFlat(localized);

  return (
    <>
      <PublicProfile
        document={publishedDocument}
        digitalCard={<PublicBusinessCard name={flat.name} token={token} />}
        locale={locale}
        profile={profile}
      />
      {isOwner ? (
        <OwnerEditBar profileId={result.profile.id} />
      ) : (
        <ViewerJoinCta signedIn={Boolean(session)} />
      )}
    </>
  );
}

function canonicalQrToken(raw: string) {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // giữ nguyên nếu không giải mã được
  }
  value = value.replace(/\s+/g, "").toUpperCase();
  if (/^[A-Z0-9]{12}$/.test(value))
    value = value.replace(/(.{4})(.{4})(.{4})/, "$1-$2-$3");
  return value || null;
}
