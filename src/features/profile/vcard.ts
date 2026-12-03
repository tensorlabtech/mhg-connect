import {
  normalizeExternalUrl,
  type PublicProfileViewModel,
} from "@/features/profile/profile-view-model";

function escapeVCard(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function splitVietnameseName(fullName: string) {
  // Tên người Việt: từ cuối là tên, phần còn lại là họ và tên đệm.
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { family: "", given: words[0] ?? "" };
  return {
    family: words.slice(0, -1).join(" "),
    given: words[words.length - 1],
  };
}

export function buildVCard(
  profile: PublicProfileViewModel,
  options: {
    profileUrl?: string;
    whatsapp?: string | null;
    zalo?: string | null;
  } = {},
) {
  const { family, given } = splitVietnameseName(profile.name);
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCard(family)};${escapeVCard(given)};;;`,
    `FN:${escapeVCard(profile.name)}`,
  ];

  if (profile.company && profile.visibleFields.company)
    lines.push(`ORG:${escapeVCard(profile.company)}`);
  if (profile.title && profile.visibleFields.title)
    lines.push(`TITLE:${escapeVCard(profile.title)}`);
  if (profile.phone && profile.visibleFields.phone)
    lines.push(`TEL;TYPE=CELL:${escapeVCard(profile.phone)}`);
  if (profile.contactEmail && profile.visibleFields.email)
    lines.push(`EMAIL:${escapeVCard(profile.contactEmail)}`);
  if (profile.website && profile.visibleFields.website)
    lines.push(`URL:${escapeVCard(normalizeExternalUrl(profile.website))}`);
  if (profile.location && profile.visibleFields.location)
    lines.push(`ADR:;;${escapeVCard(profile.location)};;;;`);
  if (options.zalo)
    lines.push(
      `X-SOCIALPROFILE;TYPE=zalo:${escapeVCard(`https://zalo.me/${options.zalo.replace(/\D/g, "")}`)}`,
    );
  if (options.whatsapp) {
    const digits = options.whatsapp.replace(/\D/g, "");
    lines.push(
      `X-SOCIALPROFILE;TYPE=whatsapp:${escapeVCard(`https://wa.me/${digits.startsWith("0") ? `84${digits.slice(1)}` : digits}`)}`,
    );
  }
  if (options.profileUrl)
    lines.push(`NOTE:${escapeVCard(`Danh thiếp: ${options.profileUrl}`)}`);

  return [...lines, "END:VCARD"].join("\r\n");
}
