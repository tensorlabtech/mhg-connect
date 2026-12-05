-- Đưa thẻ thử #001 (LL26-G5R2-8WZB) về như mới lần 2 và xoá tài khoản thử đã kích hoạt nó, để anh thử lại luồng kích hoạt mới từ đầu.
-- Anh Quang Minh duyệt 05/12/2026 16:06. Mã QR giữ nguyên (đã in trên thẻ), chỉ xoá dữ liệu kích hoạt, lượt quét, tài khoản thử.
-- Tài khoản chỉ bị xoá khi không phải admin và không còn thẻ, lô mã hay thao tác quản trị nào khác.
CREATE TEMP TABLE "_the_thu" ON COMMIT DROP AS
  SELECT "id", "owner_id" FROM "qr_codes" WHERE "public_token" IN ('LL26-G5R2-8WZB');
--> statement-breakpoint
UPDATE "qr_codes" SET
  "status" = 'available',
  "owner_id" = NULL,
  "active_profile_id" = NULL,
  "activated_at" = NULL,
  "card_background_url" = NULL,
  "card_appearance" = DEFAULT,
  "card_text_style" = DEFAULT,
  "card_position" = DEFAULT,
  "card_orientation" = DEFAULT,
  "card_tagline" = DEFAULT,
  "card_font" = DEFAULT,
  "card_text_color" = NULL,
  "version" = "version" + 1,
  "updated_at" = now()
WHERE "id" IN (SELECT "id" FROM "_the_thu");
--> statement-breakpoint
DELETE FROM "scan_events" WHERE "qr_code_id" IN (SELECT "id" FROM "_the_thu");
--> statement-breakpoint
CREATE TEMP TABLE "_tk_thu" ON COMMIT DROP AS
  SELECT DISTINCT t."owner_id" AS "id" FROM "_the_thu" t
  JOIN "user" u ON u."id" = t."owner_id"
  WHERE t."owner_id" IS NOT NULL
    AND coalesce(u."role", 'user') <> 'admin'
    AND NOT EXISTS (SELECT 1 FROM "qr_codes" q WHERE q."owner_id" = t."owner_id")
    AND NOT EXISTS (SELECT 1 FROM "qr_batches" b WHERE b."created_by" = t."owner_id")
    AND NOT EXISTS (SELECT 1 FROM "admin_actions" a WHERE a."admin_id" = t."owner_id");
--> statement-breakpoint
DELETE FROM "card_orders" WHERE "user_id" IN (SELECT "id" FROM "_tk_thu");
--> statement-breakpoint
DELETE FROM "user" WHERE "id" IN (SELECT "id" FROM "_tk_thu");
