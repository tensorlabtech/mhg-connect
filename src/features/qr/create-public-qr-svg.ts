import QRCode from "qrcode";

import { runtimeEnv } from "@/lib/runtime-env";

/** Đường link nằm trong mã QR của một token. */
export function getPublicQrUrl(token: string) {
  const baseUrl = runtimeEnv.authUrl ?? "http://localhost:3000";
  return new URL(`/q/${encodeURIComponent(token)}`, baseUrl).toString();
}

/** Mã QR cho thẻ tranh dọc: nền màu kem trùng khung thẻ, viền trắng hẹp. */
export async function createArtCardQrSvg(token: string) {
  return QRCode.toString(getPublicQrUrl(token), {
    color: { dark: "#14261a", light: "#f7f0e2" },
    errorCorrectionLevel: "H",
    margin: 2,
    type: "svg",
  });
}

export async function createPublicQrSvg(token: string) {
  return QRCode.toString(getPublicQrUrl(token), {
    color: { dark: "#0a0a0a", light: "#ffffff" },
    errorCorrectionLevel: "H",
    margin: 4,
    type: "svg",
  });
}
