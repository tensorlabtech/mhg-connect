import { describe, expect, it } from "vitest";

import { crc32, createStoredZip } from "./zip-store";

const text = (value: string) => new TextEncoder().encode(value);

describe("zip-store", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("writes entries that can be read back", () => {
    const archive = createStoredZip(
      [
        { data: "<svg/>", name: "001-ABCD-EFGH-JKMN.svg" },
        { data: text("a,b\r\n"), name: "danh-sach-ma-qr.csv" },
      ],
      new Date(2026, 10, 13, 9, 30, 0),
    );
    const view = new DataView(archive.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const end = archive.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);

    let cursor = view.getUint32(end + 16, true);
    const read: Record<string, string> = {};
    for (let index = 0; index < 2; index += 1) {
      expect(view.getUint32(cursor, true)).toBe(0x02014b50);
      const size = view.getUint32(cursor + 24, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const offset = view.getUint32(cursor + 42, true);
      const name = new TextDecoder().decode(
        archive.subarray(cursor + 46, cursor + 46 + nameLength),
      );
      const start = offset + 30 + nameLength;
      const data = archive.subarray(start, start + size);
      expect(view.getUint32(cursor + 16, true)).toBe(crc32(data));
      read[name] = new TextDecoder().decode(data);
      cursor += 46 + nameLength;
    }
    expect(read).toEqual({
      "001-ABCD-EFGH-JKMN.svg": "<svg/>",
      "danh-sach-ma-qr.csv": "a,b\r\n",
    });
  });

  it("rejects unsafe or duplicate file names", () => {
    for (const name of ["../x.svg", "a/b.svg", "", ".hidden", "a b.svg"]) {
      expect(() => createStoredZip([{ data: "x", name }])).toThrow();
    }
    expect(() =>
      createStoredZip([
        { data: "x", name: "a.svg" },
        { data: "y", name: "a.svg" },
      ]),
    ).toThrow(/Duplicate/);
  });
});
