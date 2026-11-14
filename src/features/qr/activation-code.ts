import "server-only";

import {
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

import { runtimeEnv } from "@/lib/runtime-env";

/**
 * Mã QR tạo theo lô và mã kích hoạt in trong bao bì.
 *
 * - Token trên sticker và mã kích hoạt đều sinh bằng bộ sinh số ngẫu nhiên mật mã (CSPRNG),
 *   không theo thứ tự, không đoán được mã kế tiếp.
 * - Mã kích hoạt không bao giờ được lưu dạng đọc được: chỉ lưu bản băm scrypt có muối riêng
 *   từng mã, sau khi trộn với khoá bí mật của máy chủ (pepper). Lộ database cũng không dò ra mã.
 * - So sánh bằng timingSafeEqual để thời gian trả lời không tiết lộ mã đúng tới đâu.
 */

/** 31 ký tự dễ đọc khi in: không có 0/O và 1/I/L để khách không gõ nhầm. */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const PUBLIC_TOKEN_LENGTH = 12; // 31^12 ≈ 2^59
export const ACTIVATION_CODE_LENGTH = 8; // 31^8 ≈ 2^40, kèm giới hạn số lần nhập
export const ACTIVATION_ATTEMPTS_PER_LOCK = 5;

const HASH_VERSION = "v1";
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_INFO = "mhg-connect:qr-activation-code:v1";
const activationCodePattern = new RegExp(
  `^[${CODE_ALPHABET}]{${ACTIVATION_CODE_LENGTH}}$`,
);

/** Chuỗi ngẫu nhiên dễ đọc (CSPRNG), dùng cho token, mã kích hoạt và mã đơn hàng. */
export function randomReadableCode(length: number) {
  return randomString(length);
}

function randomString(length: number) {
  let value = "";
  for (let index = 0; index < length; index += 1) {
    value += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return value;
}

function group(value: string, size: number) {
  return value.match(new RegExp(`.{1,${size}}`, "g"))!.join("-");
}

/** Token công khai in trên sticker, dạng XXXX-XXXX-XXXX. */
export function generatePublicToken() {
  return group(randomString(PUBLIC_TOKEN_LENGTH), 4);
}

/** Mã kích hoạt ở dạng chuẩn hoá (8 ký tự liền nhau). */
export function generateActivationCode() {
  return randomString(ACTIVATION_CODE_LENGTH);
}

/** Dạng in cho khách đọc: XXXX-XXXX. */
export function formatActivationCode(code: string) {
  return group(code, 4);
}

/** Bỏ khoảng trắng, gạch nối, đổi sang chữ hoa. Trả về null nếu không đúng dạng mã. */
export function normalizeActivationCode(input: unknown) {
  if (typeof input !== "string" || input.length > 64) return null;
  const code = input.replace(/[\s\-–—_.]/g, "").toUpperCase();
  return activationCodePattern.test(code) ? code : null;
}

/**
 * Số giây tạm khoá sau lần nhập sai thứ `failedAttempts`.
 * Cứ 5 lần sai thì khoá một lần, mỗi lần khoá dài gấp 4 lần trước: 15 phút, 1 giờ, 4 giờ, 16 giờ, tối đa 24 giờ.
 */
export function activationLockSeconds(failedAttempts: number) {
  if (failedAttempts <= 0 || failedAttempts % ACTIVATION_ATTEMPTS_PER_LOCK) {
    return 0;
  }
  const round = failedAttempts / ACTIVATION_ATTEMPTS_PER_LOCK;
  return Math.min(86_400, 900 * 4 ** Math.min(round - 1, 6));
}

/** Còn bao nhiêu lần thử trước lần tạm khoá kế tiếp. */
export function activationAttemptsLeft(failedAttempts: number) {
  return (
    ACTIVATION_ATTEMPTS_PER_LOCK -
    (failedAttempts % ACTIVATION_ATTEMPTS_PER_LOCK)
  );
}

function pepperKey() {
  // Không dùng khoá tạm sinh lúc build: thiếu khoá thật thì dừng hẳn, không băm bằng khoá yếu.
  const secret = runtimeEnv.isProductionBuild
    ? undefined
    : runtimeEnv.qrActivationPepper || runtimeEnv.authSecret;
  if (!secret || secret.length < 32) {
    throw new Error(
      "Missing a 32+ character QR_ACTIVATION_PEPPER or BETTER_AUTH_SECRET for activation codes.",
    );
  }
  return Buffer.from(hkdfSync("sha256", secret, "", KEY_INFO, 32));
}

/** Dấu nhận diện khoá (không phải bí mật) để biết bản băm được tạo bằng khoá nào. */
function keyId(key: Buffer) {
  return createHmac("sha256", key).update("key-id").digest("hex").slice(0, 8);
}

function derive(code: string, salt: Buffer, key: Buffer) {
  const peppered = createHmac("sha256", key).update(code).digest();
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(peppered, salt, 32, SCRYPT_PARAMS, (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}

/** Băm mã kích hoạt (đã chuẩn hoá) để lưu database. */
export async function hashActivationCode(code: string) {
  if (!activationCodePattern.test(code)) {
    throw new Error("Activation code is not normalized.");
  }
  const key = pepperKey();
  const salt = randomBytes(16);
  const derived = await derive(code, salt, key);
  return [
    HASH_VERSION,
    keyId(key),
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join(".");
}

export type ActivationCodeCheck = "match" | "mismatch" | "unavailable";

/**
 * Kiểm tra mã khách nhập với bản băm đã lưu.
 * "unavailable": bản băm hỏng hoặc được tạo bằng khoá khác với khoá máy chủ đang dùng
 * (ví dụ khoá bị đổi). Trường hợp này không tính là khách nhập sai.
 */
export async function verifyActivationCode(
  code: string,
  stored: string,
): Promise<ActivationCodeCheck> {
  const [version, storedKeyId, saltText, hashText, ...rest] = stored.split(".");
  if (version !== HASH_VERSION || !saltText || !hashText || rest.length) {
    return "unavailable";
  }
  const key = pepperKey();
  if (storedKeyId !== keyId(key)) return "unavailable";
  const expected = Buffer.from(hashText, "base64url");
  if (expected.length !== 32) return "unavailable";
  const derived = await derive(code, Buffer.from(saltText, "base64url"), key);
  return timingSafeEqual(derived, expected) ? "match" : "mismatch";
}
