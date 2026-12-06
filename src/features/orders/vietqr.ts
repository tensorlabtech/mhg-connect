/** Bộ tạo chuỗi VietQR/NAPAS theo định dạng EMVCo, không gọi dịch vụ bên ngoài. */

const MAX_VND = 50_000_000_000;

function tlv(id: string, value: string) {
  const length = Buffer.byteLength(value, "utf8");
  if (!/^\d{2}$/.test(id) || length > 99) {
    throw new Error("Invalid VietQR TLV field");
  }
  return `${id}${String(length).padStart(2, "0")}${value}`;
}

function crc16Ccitt(value: string) {
  let crc = 0xffff;
  for (const byte of Buffer.from(value, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc =
        ((crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff) >>>
        0;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Tạo QR chuyển khoản 24/7 tới tài khoản (`QRIBFTTA`) với số tiền và nội dung cố định.
 * Chỉ nhận ký tự ASCII ở các trường do ngân hàng xử lý để tránh khác biệt độ dài byte.
 */
export function createVietQrPayload(input: {
  account: string;
  amount: number;
  bankBin: string;
  transferContent: string;
}) {
  if (!/^\d{6}$/.test(input.bankBin)) throw new Error("Invalid bank BIN");
  if (!/^[0-9A-Za-z]{4,19}$/.test(input.account)) {
    throw new Error("Invalid bank account");
  }
  if (
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0 ||
    input.amount > MAX_VND
  ) {
    throw new Error("Invalid transfer amount");
  }
  if (!/^[A-Z0-9]{1,25}$/.test(input.transferContent)) {
    throw new Error("Invalid transfer content");
  }

  const beneficiary =
    tlv("00", input.bankBin) + tlv("01", input.account);
  const merchant =
    tlv("00", "A000000727") +
    tlv("01", beneficiary) +
    tlv("02", "QRIBFTTA");
  const withoutCrc =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("38", merchant) +
    tlv("53", "704") +
    tlv("54", String(input.amount)) +
    tlv("58", "VN") +
    tlv("62", tlv("08", input.transferContent)) +
    "6304";

  return withoutCrc + crc16Ccitt(withoutCrc);
}
