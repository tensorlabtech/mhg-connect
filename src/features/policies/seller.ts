import "server-only";

import { runtimeEnv } from "@/lib/runtime-env";

/**
 * Thông tin bên bán hiện ở cuối trang chính sách. Mã số thuế, địa chỉ, hotline lấy từ cấu hình
 * máy chủ (SELLER_*); chưa cấu hình thì không hiện, không tự điền thông tin phỏng đoán.
 */
export function getSeller() {
  return {
    address: runtimeEnv.sellerAddress || null,
    email: runtimeEnv.sellerEmail || null,
    hotline: runtimeEnv.sellerHotline || null,
    name: runtimeEnv.sellerName || "MaiHoa Group",
    taxCode: runtimeEnv.sellerTaxCode || null,
  };
}
