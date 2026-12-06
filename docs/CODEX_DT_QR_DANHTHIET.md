# Việc cho Codex: thanh toán QR ngân hàng cho đơn Danh Thiết (repo mhg-connect)

Repo: thư mục này (Next 16, drizzle, better-auth). Nhánh `minh/thanh-toan-qr` tách từ `origin/main`.
KHÔNG push, KHÔNG deploy. File lưu UTF-8 không BOM, giữ nguyên dấu tiếng Việt.

## Hiện trạng
- Trang đơn `src/app/orders/[id]/page.tsx` đã có sẵn phần hiện mã QR (`order.paymentInfo`, `createPaymentQrDataUri`,
  nút "Tôi đã chuyển khoản, kiểm tra" → `refreshOrderPaymentAction`), nhưng chỉ chạy khi có `MHG_SHOP_API_URL`
  (hệ thống shop cũ). Hiện biến này trống nên khách chỉ thấy câu "MaiHoa Group sẽ gửi hướng dẫn chuyển khoản qua số
  điện thoại…". Ví dụ đơn thật: `DT-3YXR56G8`, 4 tấm, 600.000đ, trạng thái chờ thanh toán.
- Không sửa được biến môi trường trên Vercel của app này, nên mọi giá trị mặc định phải nằm trong code
  (số tài khoản công ty là thông tin công khai, được phép để trong code). Không đưa bí mật nào vào code.

## Việc phải làm
1. Khi không có `MHG_SHOP_API_URL`: tự tạo thông tin chuyển khoản cho mọi đơn đã có tổng tiền và chưa trả đủ:
   - Ngân hàng ACB (mã BIN 970416), số tài khoản `8888383888`, chủ tài khoản `CONG TY CO PHAN TAP DOAN MAI HOA`.
     Cho phép ghi đè bằng env `PAY_BANK_BIN`, `PAY_BANK_ACCOUNT`, `PAY_BANK_NAME`, `PAY_BANK_HOLDER` nếu có.
   - Nội dung chuyển khoản = mã đơn bỏ dấu gạch, viết hoa (vd `DT3YXR56G8`).
   - Số tiền trên QR = số "Cần chuyển lần này" (đặt cọc nếu chưa cọc, còn lại nếu đã cọc).
   - Mã QR theo chuẩn VietQR/NAPAS EMVCo (tham khảo cách làm đã chạy thật ở repo locla.vn:
     `C:\SutraLab_Tam\locla_qt\src\lib\vietqr.ts` và `src\components\checkout\PayByTransfer.tsx`, đọc được, không sửa repo đó).
     QR phải quét được bằng app ngân hàng Việt Nam (đã thử thật với MBBank trên locla.vn: đúng tài khoản, số tiền, nội dung).
   - `mode` = "live". Hiện: ngân hàng, số tài khoản (có nút sao chép), chủ tài khoản, số tiền (nút sao chép),
     nội dung (nút sao chép), nút "Mở app ngân hàng" trên điện thoại nếu làm được bằng deeplink VietQR chuẩn; câu dặn
     chỉ chuyển vào tài khoản đứng tên công ty.
2. Tự xác nhận tiền về: locla.vn đang nhận báo biến động số dư của tài khoản ACB này qua SePay và sẽ có một API
   tra cứu công khai: `GET https://locla.vn/api/thanh-toan/danh-thiet?ma=DT3YXR56G8` trả
   `{ "ma": "DT3YXR56G8", "da_nhan": <tổng số tiền đã nhận, số nguyên VND>, "lan_cuoi": "<ISO time>|null" }`.
   (API này đang được làm song song ở repo locla.vn; base URL cho phép ghi đè bằng env `LOCLA_PAYMENT_LOOKUP_URL`.)
   - `refreshOrderPaymentAction` (khi không có shop API): gọi API này, cập nhật `amountPaid = max(amountPaid, da_nhan)`
     (idempotent, không bao giờ cộng dồn hai lần), rồi chuyển trạng thái theo luật sẵn có trong `order-rules`
     (đủ cọc → đã cọc; đủ tổng → đã thanh toán). Timeout 8s, lỗi mạng thì giữ nguyên và báo câu nhẹ nhàng.
   - Trang đơn khi còn chờ thanh toán: tự kiểm tra mỗi 10 giây (client component nhỏ gọi server action hoặc route nội bộ,
     không lộ thông tin đơn của người khác), tiền về thì tự đổi sang màn "Đã nhận tiền" đẹp, có dấu tích, không cần tải lại.
     Dừng tự kiểm khi tab ẩn hoặc sau 15 phút.
   - Trang danh sách đơn và trang admin đơn (nếu có) cũng hiện đúng trạng thái sau khi đã cập nhật.
3. Bỏ câu "sẽ gửi hướng dẫn chuyển khoản qua số điện thoại" khi đã có QR. Giữ câu đó chỉ cho đơn chưa có tổng tiền (chờ báo giá).
4. Kiểm thử:
   - Unit test cho chuỗi VietQR (CRC đúng, đúng BIN/số TK/số tiền/nội dung) và cho luật cập nhật `amountPaid` idempotent.
   - `tsc`, lint, test hiện có qua hết; `npm run build` thành công.
   - Chạy thử local, tạo một đơn thử, chụp ảnh màn hình trang đơn có QR (giả lập iPhone 13), lưu `docs/anh_thanh_toan_qr/`.
     Dùng mock cho API locla.vn để chụp cả màn "Đã nhận tiền".
   - Giải mã ngược mã QR từ ảnh chụp (vd thư viện jsQR) và kiểm tra chuỗi EMV khớp.
5. Viết `docs/THANH_TOAN_QR.md` ngắn bằng tiếng Việt: luồng, vì sao chọn cách tra cứu qua locla.vn (app này không đặt
   được biến bí mật trên Vercel), cách thử. Commit với message rõ. Không push.
