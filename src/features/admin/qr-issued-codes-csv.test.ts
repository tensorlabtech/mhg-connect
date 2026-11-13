import { describe, expect, it } from "vitest";

import { issuedCodesCsv, issuedCodesFileName } from "./qr-issued-codes-csv";

describe("issued codes CSV", () => {
  it("writes one row per sticker in an Excel-readable file", () => {
    const csv = issuedCodesCsv([
      {
        activationCode: "ABCD-2345",
        serial: 1,
        token: "7KQ2-M9XR-4THP",
        url: "https://example.test/q/7KQ2-M9XR-4THP",
      },
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      '"1","7KQ2-M9XR-4THP","https://example.test/q/7KQ2-M9XR-4THP","ABCD-2345"',
    );
  });

  it("neutralises spreadsheet formulas and quotes", () => {
    const csv = issuedCodesCsv([
      { activationCode: "=1+1", serial: null, token: 'a"b', url: "@x" },
    ]);
    expect(csv).toContain(`"","a""b","'@x","'=1+1"`);
  });

  it("builds a safe file name from the batch name", () => {
    expect(
      issuedCodesFileName("Sticker điện thoại / tháng 11", "2026-11-13T02:00:00Z"),
    ).toBe("ma-kich-hoat-sticker-dien-thoai-thang-11-2026-11-13.csv");
    expect(issuedCodesFileName("../..", "2026-11-13T02:00:00Z")).toBe(
      "ma-kich-hoat-lo-ma-qr-2026-11-13.csv",
    );
  });
});
