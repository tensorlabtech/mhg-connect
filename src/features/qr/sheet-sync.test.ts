import { describe, expect, it } from "vitest";

import {
  acceptGoogleTokenInfo,
  DEFAULT_SHEET_SYNC_EMAILS,
  isSheetSyncEnabled,
  isValidSheetKey,
  parseSheetSyncEmails,
  toSheetRow,
} from "./sheet-sync";

describe("Google ID token của Apps Script", () => {
  const now = Date.UTC(2026, 11, 4);
  const good = {
    aud: "apps-script-client",
    email: "Owner@Gmail.com",
    email_verified: "true",
    iss: "https://accounts.google.com",
    exp: String(now / 1000 + 600),
  };
  const allowed = ["owner@gmail.com"];

  it("nhận đúng chủ sổ", () => {
    expect(acceptGoogleTokenInfo(good, allowed, now)).toBe("owner@gmail.com");
    expect(
      acceptGoogleTokenInfo(good, allowed, now, ["apps-script-client"]),
    ).toBe("owner@gmail.com");
  });

  it("từ chối người khác, token hết hạn, email chưa xác minh, sai ứng dụng", () => {
    expect(
      acceptGoogleTokenInfo({ ...good, email: "x@gmail.com" }, allowed, now),
    ).toBeNull();
    expect(
      acceptGoogleTokenInfo(
        { ...good, exp: String(now / 1000 - 1) },
        allowed,
        now,
      ),
    ).toBeNull();
    expect(
      acceptGoogleTokenInfo({ ...good, email_verified: "false" }, allowed, now),
    ).toBeNull();
    expect(
      acceptGoogleTokenInfo({ ...good, iss: "evil.com" }, allowed, now),
    ).toBeNull();
    expect(acceptGoogleTokenInfo(good, allowed, now, ["khac"])).toBeNull();
  });

  it("danh sách email mặc định là chủ sổ", () => {
    expect(parseSheetSyncEmails(undefined)).toEqual(DEFAULT_SHEET_SYNC_EMAILS);
    expect(parseSheetSyncEmails(" A@x.com , b@y.com")).toEqual([
      "a@x.com",
      "b@y.com",
    ]);
  });
});

const KEY = "k".repeat(32);

describe("sheet sync key", () => {
  it("tắt khi chưa cài khoá hoặc khoá quá ngắn", () => {
    expect(isSheetSyncEnabled(undefined)).toBe(false);
    expect(isSheetSyncEnabled("ngan")).toBe(false);
    expect(isSheetSyncEnabled(KEY)).toBe(true);
  });

  it("chỉ nhận đúng khoá", () => {
    expect(isValidSheetKey(KEY, KEY)).toBe(true);
    expect(isValidSheetKey(null, KEY)).toBe(false);
    expect(isValidSheetKey("", KEY)).toBe(false);
    expect(isValidSheetKey(`${KEY}x`, KEY)).toBe(false);
  });
});

describe("toSheetRow", () => {
  const base = {
    token: "LL26-AAAA-BBBB",
    status: "available",
    activatedAt: null,
    batchName: "Lô 2",
    batchSerial: 7,
    profileName: null,
    profileStatus: null,
    scanCount: 0,
    lastScanAt: null,
    designName: "Đêm đầy sao (Van Gogh)",
    element: "Thủy" as const,
  };

  it("thẻ chưa kích hoạt", () => {
    const row = toSheetRow(base);
    expect(row.trangThai).toBe("chua_kich_hoat");
    expect(row.kichHoatLuc).toBeNull();
    expect(row.sac).toBe("Thủy");
  });

  it("thẻ đã kích hoạt: có giờ, lượt quét; tên chỉ khi hồ sơ công khai", () => {
    const at = new Date("2026-12-04T01:02:03Z");
    const row = toSheetRow({
      ...base,
      status: "active",
      activatedAt: at,
      profileName: "Nguyễn Văn A",
      profileStatus: "published",
      scanCount: 5,
      lastScanAt: at,
    });
    expect(row).toMatchObject({
      trangThai: "da_kich_hoat",
      kichHoatLuc: at.toISOString(),
      tenTrenHoSo: "Nguyễn Văn A",
      luotQuet: 5,
    });
    expect(
      toSheetRow({
        ...base,
        status: "active",
        profileName: "Nháp",
        profileStatus: "draft",
      }).tenTrenHoSo,
    ).toBeNull();
  });

  it("mã chưa có trên hệ thống", () => {
    expect(toSheetRow({ ...base, status: null }).trangThai).toBe(
      "khong_co_tren_he_thong",
    );
  });
});
