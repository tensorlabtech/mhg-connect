/**
 * Gói nhiều file thành một file .zip không nén (phương thức "stored"), đủ cho ảnh SVG và CSV.
 * Viết gọn tại chỗ để không phải thêm thư viện ngoài chỉ cho việc tải ảnh QR của một lô.
 */

const crcTable = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

export function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { data: Uint8Array | string; name: string };

export function createStoredZip(entries: ZipEntry[], modified = new Date()) {
  const encoder = new TextEncoder();
  const time =
    (modified.getHours() << 11) |
    (modified.getMinutes() << 5) |
    (modified.getSeconds() >> 1);
  const date =
    (Math.max(0, modified.getFullYear() - 1980) << 9) |
    ((modified.getMonth() + 1) << 5) |
    modified.getDate();
  const seen = new Set<string>();
  const chunks: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    // Chỉ nhận tên file đơn giản: không thư mục, không "..", không trùng.
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(entry.name)) {
      throw new Error("Unsafe zip entry name.");
    }
    if (seen.has(entry.name)) throw new Error("Duplicate zip entry name.");
    seen.add(entry.name);

    const name = encoder.encode(entry.name);
    const data =
      typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
    const checksum = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true); // version made by
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, time, true);
    central.setUint16(14, date, true);
    central.setUint32(16, checksum, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);

    chunks.push(new Uint8Array(local.buffer), name, data);
    directory.push(new Uint8Array(central.buffer), name);
    offset += 30 + name.length + data.length;
  }

  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  if (entries.length > 0xfffe || offset + directorySize > 0xfffffffe) {
    throw new Error("Zip archive is too large.");
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);

  const archive = new Uint8Array(offset + directorySize + 22);
  let cursor = 0;
  for (const part of [...chunks, ...directory, new Uint8Array(end.buffer)]) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  return archive;
}
