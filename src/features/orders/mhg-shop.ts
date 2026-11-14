import "server-only";

import { z } from "zod";

import type {
  CardOrderKind,
  CardOrderPaymentInfo,
} from "@/db/schema/product";
import { runtimeEnv } from "@/lib/runtime-env";

/**
 * Nối với hệ thống đơn hàng và thanh toán sẵn có của MaiHoa Group (cùng hệ thống mà website Lộc Lá
 * đang gọi: /api/shop/checkout, /api/shop/order-status). Giá và tài khoản nhận tiền do hệ thống đó
 * quyết định; ứng dụng này không giữ số tài khoản hay khoá thanh toán nào.
 * Địa chỉ gọi tới lấy từ cấu hình máy chủ, không bao giờ từ dữ liệu người dùng.
 */

const TIMEOUT_MS = 10_000;

const orderSchema = z.object({
  bank: z.object({
    account: z.string().max(40),
    accountName: z.string().max(120),
    name: z.string().max(120),
  }),
  checkoutUrl: z.string().max(600).optional().default(""),
  code: z.string().min(1).max(64),
  mode: z.enum(["demo", "sandbox", "live"]),
  qr: z.string().min(1).max(1200),
  token: z.string().min(1).max(256),
  total: z.number().int().nonnegative().max(50_000_000_000),
  transferContent: z.string().max(120),
});

const statusSchema = z.object({
  paidAmount: z.number().int().nonnegative().max(50_000_000_000),
  status: z.string().max(40),
  total: z.number().int().nonnegative().max(50_000_000_000),
});

function baseUrl() {
  const raw = runtimeEnv.mhgShopApiUrl;
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  const allowHttp = local && runtimeEnv.nodeEnv !== "production";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && allowHttp)) {
    return null;
  }
  if (url.username || url.password) return null;
  return url.origin;
}

function slugFor(kind: CardOrderKind) {
  return {
    own: runtimeEnv.mhgShopSlugOwn,
    retail: runtimeEnv.mhgShopSlugRetail,
    team: runtimeEnv.mhgShopSlugTeam,
  }[kind];
}

export function isMhgShopReady(kind: CardOrderKind) {
  return Boolean(baseUrl() && slugFor(kind));
}

function safeCheckoutUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function createMhgShopOrder(input: {
  consentText: string;
  customer: { address: string; name: string; phone: string };
  kind: CardOrderKind;
  note: string | null;
  quantity: number;
}): Promise<{
  code: string;
  info: CardOrderPaymentInfo;
  token: string;
  total: number;
} | null> {
  const origin = baseUrl();
  const slug = slugFor(input.kind);
  if (!origin || !slug) return null;

  const response = await fetch(`${origin}/api/shop/checkout`, {
    body: JSON.stringify({
      consent: input.consentText,
      customer: { ...input.customer, note: input.note ?? "" },
      items: [
        { qty: input.quantity, size: runtimeEnv.mhgShopSize ?? "", slug },
      ],
      locale: "vi",
      method: "qr",
    }),
    cache: "no-store",
    headers: { "content-type": "application/json" },
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`MHG shop checkout failed with ${response.status}`);
  }
  const order = orderSchema.parse(await response.json());
  return {
    code: order.code,
    info: {
      bankAccount: order.bank.account,
      bankAccountName: order.bank.accountName,
      bankName: order.bank.name,
      checkoutUrl: safeCheckoutUrl(order.checkoutUrl),
      mode: order.mode,
      qr: order.qr,
      transferContent: order.transferContent,
    },
    token: order.token,
    total: order.total,
  };
}

export async function fetchMhgShopStatus(code: string, token: string) {
  const origin = baseUrl();
  if (!origin) return null;
  const url = new URL("/api/shop/order-status", origin);
  url.searchParams.set("code", code);
  url.searchParams.set("token", token);
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return null;
  return statusSchema.parse(await response.json());
}
