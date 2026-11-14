import "server-only";

import QRCode from "qrcode";

/**
 * Vẽ mã chuyển khoản do hệ thống thanh toán trả về thành ảnh SVG nhúng thẳng vào trang.
 * Nội dung mã không bao giờ được chèn vào trang dưới dạng HTML.
 */
export async function createPaymentQrDataUri(payload: string) {
  if (!payload || payload.length > 1200) return null;
  try {
    const svg = await QRCode.toString(payload, {
      color: { dark: "#0a0a0a", light: "#ffffff" },
      errorCorrectionLevel: "M",
      margin: 2,
      type: "svg",
    });
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  } catch {
    return null;
  }
}
