import { describe, expect, it } from "vitest";

import { createVietQrPayload } from "./vietqr";

function readTlv(value: string) {
  const fields = new Map<string, string>();
  for (let offset = 0; offset < value.length; ) {
    const id = value.slice(offset, offset + 2);
    const length = Number(value.slice(offset + 2, offset + 4));
    const start = offset + 4;
    fields.set(id, value.slice(start, start + length));
    offset = start + length;
  }
  return fields;
}

describe("createVietQrPayload", () => {
  it("encodes the ACB BIN, account, amount and order content with a valid known CRC", () => {
    const payload = createVietQrPayload({
      account: "8888383888",
      amount: 600_000,
      bankBin: "970416",
      transferContent: "DT3YXR56G8",
    });

    expect(payload).toBe(
      "00020101021238540010A00000072701240006970416011088883838880208QRIBFTTA530370454066000005802VN62140810DT3YXR56G86304FF85",
    );

    const root = readTlv(payload);
    const merchant = readTlv(root.get("38") ?? "");
    const beneficiary = readTlv(merchant.get("01") ?? "");
    const extra = readTlv(root.get("62") ?? "");
    expect(beneficiary.get("00")).toBe("970416");
    expect(beneficiary.get("01")).toBe("8888383888");
    expect(root.get("54")).toBe("600000");
    expect(extra.get("08")).toBe("DT3YXR56G8");
    expect(root.get("63")).toBe("FF85");
  });

  it("rejects malformed or unsafe payment fields", () => {
    expect(() =>
      createVietQrPayload({
        account: "8888383888",
        amount: -1,
        bankBin: "970416",
        transferContent: "DT1",
      }),
    ).toThrow("amount");
    expect(() =>
      createVietQrPayload({
        account: "8888383888",
        amount: 1,
        bankBin: "970416",
        transferContent: "DT-1",
      }),
    ).toThrow("content");
  });
});
