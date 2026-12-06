import "server-only";

import {
  resolveAuthUrl,
  resolvePreviewBranchUrl,
} from "@/lib/resolve-auth-url";

const runtime = globalThis.process?.["env"] ?? {};
const isProductionBuild = runtime["NEXT_PHASE"] === "phase-production-build";

/** Mở trang đặt in cho khách. Chỉ bật khi đã có giá và đủ thông tin bên bán. */
export const ordersEnabled = runtime["ORDERS_ENABLED"] !== "false";

export const runtimeEnv = {
  databaseUrl: runtime["DATABASE_URL"],
  authSecret:
    runtime["BETTER_AUTH_SECRET"] ??
    (isProductionBuild ? crypto.randomUUID().repeat(2) : undefined),
  authUrl:
    resolveAuthUrl(runtime) ??
    (isProductionBuild ? "http://localhost:3000" : undefined),
  blobToken: runtime["BLOB_READ_WRITE_TOKEN"],
  authBranchUrl: resolvePreviewBranchUrl(runtime),
  /** Khoá riêng để băm mã kích hoạt QR; bỏ trống thì dẫn xuất từ BETTER_AUTH_SECRET. */
  qrActivationPepper: runtime["QR_ACTIVATION_PEPPER"],
  /** Hệ thống đơn hàng và thanh toán sẵn có của MaiHoa Group; bỏ trống thì đơn chờ admin báo giá. */
  mhgShopApiUrl: runtime["MHG_SHOP_API_URL"],
  mhgShopSlugRetail: runtime["MHG_SHOP_SLUG_RETAIL"],
  mhgShopSlugOwn: runtime["MHG_SHOP_SLUG_OWN"],
  mhgShopSlugTeam: runtime["MHG_SHOP_SLUG_TEAM"],
  mhgShopSize: runtime["MHG_SHOP_SIZE"],
  /** Cấu hình chuyển khoản công khai; bỏ trống thì dùng tài khoản ACB mặc định trong code. */
  payBankBin: runtime["PAY_BANK_BIN"],
  payBankAccount: runtime["PAY_BANK_ACCOUNT"],
  payBankName: runtime["PAY_BANK_NAME"],
  payBankHolder: runtime["PAY_BANK_HOLDER"],
  /** API công khai trả tổng tiền đã nhận theo mã đơn Danh Thiết. */
  loclaPaymentLookupUrl: runtime["LOCLA_PAYMENT_LOOKUP_URL"],
  sellerName: runtime["SELLER_NAME"],
  sellerTaxCode: runtime["SELLER_TAX_CODE"],
  sellerAddress: runtime["SELLER_ADDRESS"],
  sellerHotline: runtime["SELLER_HOTLINE"],
  sellerEmail: runtime["SELLER_EMAIL"],
  b2ApplicationKey: runtime["B2_APPLICATION_KEY"],
  b2BucketName: runtime["B2_BUCKET_NAME"],
  b2KeyId: runtime["B2_KEY_ID"],
  b2PublicUrlBase: runtime["B2_PUBLIC_URL_BASE"],
  b2Region: runtime["B2_REGION"],
  b2S3Endpoint: runtime["B2_S3_ENDPOINT"],
  /** "local": khi chạy thử trên máy, lưu ảnh vào public/_uploads thay vì kho ảnh B2. */
  mediaStorage: runtime["MEDIA_STORAGE"],
  /** Khoá riêng cho Google Sheet sổ quản lý thẻ đọc trạng thái thẻ đã in; bỏ trống thì tắt đường đọc này. */
  sheetSyncKey: runtime["SHEET_SYNC_KEY"],
  /** Tài khoản Google (phẩy phân cách) được đọc sổ qua Apps Script; trống thì dùng chủ sổ. */
  sheetSyncEmails: runtime["SHEET_SYNC_EMAILS"],
  /** Mã ứng dụng Apps Script (aud) được nhận; trống thì dùng danh sách trong code. */
  sheetSyncAudiences: runtime["SHEET_SYNC_AUDIENCES"],
  adminEmail: runtime["ADMIN_EMAIL"],
  adminPassword: runtime["ADMIN_PASSWORD"],
  adminName: runtime["ADMIN_NAME"],
  demoUserEmail: runtime["DEMO_USER_EMAIL"],
  demoUserPassword: runtime["DEMO_USER_PASSWORD"],
  nodeEnv: runtime["NODE_ENV"],
  isProductionBuild,
} as const;

export function requireRuntimeEnv(
  key: Exclude<keyof typeof runtimeEnv, "isProductionBuild">,
  purpose: string,
): string {
  const value = runtimeEnv[key];

  if (!value) {
    throw new Error(`Missing environment variable for ${purpose}.`);
  }

  return value;
}
