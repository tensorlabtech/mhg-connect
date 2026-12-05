import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { getProfileBlock, resolveProfileDocument } from "@/features/profile/profile-document";
import type { ProfileFormValues } from "@/features/profile/profile-form-types";
import { ActivationCelebration } from "@/features/qr/activation/activation-celebration";
import { LANG_COOKIE, pickLang } from "@/features/qr/activation/activation-i18n";
import { defaultArtDesign, getPrintedCard } from "@/features/qr/printed-cards";
import { getQrByToken } from "@/features/qr/qr-data";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { follow: false, index: false }, title: "Danh Thiết" };

/**
 * Ngay sau khi kích hoạt: chúc mừng, thẻ 3D hiện đủ ảnh, ảnh nền, tên, số khách vừa điền, rồi trình chiếu
 * thẻ diệt khuẩn ra sao, cuối cùng mới vào trang sửa hồ sơ có hướng dẫn. Chỉ chủ thẻ mới xem được.
 */
export default async function CelebrationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const tokenPath = `/q/${encodeURIComponent(token)}`;
  const session = await requireSession(`${tokenPath}/chuc-mung`);
  const result = await getQrByToken(token);
  if (!result || result.qr.ownerId !== session.user.id || !result.profile) redirect(tokenPath);

  const profile = result.profile;
  const document = resolveProfileDocument(
    profile.publishedDocument ?? profile.draftDocument,
    profile as unknown as ProfileFormValues,
  );
  const identity = getProfileBlock(document, "identity");
  const contact = getProfileBlock(document, "contact");
  const background = document.theme.background.type === "image" ? document.theme.background.imageUrl : null;
  const printed = getPrintedCard(token);
  const lang = pickLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language"));

  return (
    <ActivationCelebration
      avatarUrl={identity.data.avatarUrl}
      backgroundUrl={background}
      cardUrl={printed?.imageUrl ?? `/the-mau/${defaultArtDesign(token).id}.webp`}
      email={contact.data.contactEmail ?? ""}
      lang={lang}
      name={identity.data.name}
      next={`/profiles/${profile.id}/edit?moi=1`}
      phone={contact.data.phone ?? ""}
    />
  );
}
