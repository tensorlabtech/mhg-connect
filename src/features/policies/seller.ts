import "server-only";

import { runtimeEnv } from "@/lib/runtime-env";

/**
 * Thông tin bên bán hiện ở cuối trang chính sách. Mã số thuế, địa chỉ, hotline lấy từ cấu hình
 * máy chủ (SELLER_*); chưa cấu hình thì không hiện, không tự điền thông tin phỏng đoán.
 */
export function getSeller() {
  return {
    address:
      runtimeEnv.sellerAddress ||
      "Số 43 biệt thự 2, khu đô thị Pháp Vân - Tứ Hiệp, P. Yên Sở, TP. Hà Nội",
    email: runtimeEnv.sellerEmail || "info@maihoagroup.vn",
    hotline: runtimeEnv.sellerHotline || "0986 602 288 · CSKH 1900 868 683",
    name: runtimeEnv.sellerName || "Công ty CP Tập đoàn Mai Hoa (MaiHoa Group)",
    taxCode: runtimeEnv.sellerTaxCode || "0106480028",
  };
}
