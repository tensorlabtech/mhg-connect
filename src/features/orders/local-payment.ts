import "server-only";

import { z } from "zod";

import type {
  CardOrderPaymentInfo,
  CardOrderStatus,
} from "@/db/schema/product";
import { paymentDueNow } from "@/features/orders/order-rules";
import { createVietQrPayload } from "@/features/orders/vietqr";
import { runtimeEnv } from "@/lib/runtime-env";

const DEFAULT_BANK = {
  account: "8888383888",
  bankBin: "970416",
  bankName: "ACB",
  holder: "CONG TY CO PHAN TAP DOAN MAI HOA",
} as const;
const DEFAULT_LOOKUP_URL = "https://locla.vn/api/thanh-toan/danh-thiet";
const LOOKUP_TIMEOUT_MS = 8_000;

const lookupSchema = z.object({
  da_nhan: z.number().int().nonnegative().max(50_000_000_000),
  lan_cuoi: z.union([
    z.null(),
    z
      .string()
      .max(40)
      .refine((value) => !Number.isNaN(Date.parse(value))),
  ]),
  ma: z.string().min(1).max(64),
});

function clean(value: string | undefined) {
  return value?.replace(/^\uFEFF/, "").trim() ?? "";
}

export function transferContentForOrder(code: string) {
  return code.replaceAll("-", "").toUpperCase();
}

export function isLocalPaymentFallbackEnabled() {
  return !clean(runtimeEnv.mhgShopApiUrl);
}

export function localBankAccount() {
  const bankBin = clean(runtimeEnv.payBankBin);
  const account = clean(runtimeEnv.payBankAccount);
  const bankName = clean(runtimeEnv.payBankName);
  const holder = clean(runtimeEnv.payBankHolder);
  return {
    account: /^[0-9A-Za-z]{4,19}$/.test(account)
      ? account
      : DEFAULT_BANK.account,
    bankBin: /^\d{6}$/.test(bankBin) ? bankBin : DEFAULT_BANK.bankBin,
    bankName: bankName.slice(0, 120) || DEFAULT_BANK.bankName,
    holder: holder.slice(0, 120) || DEFAULT_BANK.holder,
  };
}

export function createLocalPaymentInfo(order: {
  amountPaid: number;
  code: string;
  depositPercent: number;
  status: CardOrderStatus;
  total: number | null;
}): CardOrderPaymentInfo | null {
  if (
    !isLocalPaymentFallbackEnabled() ||
    order.total === null ||
    order.amountPaid >= order.total ||
    ["cancelled", "quote"].includes(order.status)
  ) {
    return null;
  }
  const amount = paymentDueNow(order);
  const transferContent = transferContentForOrder(order.code);
  if (amount <= 0 || !/^[A-Z0-9]{1,25}$/.test(transferContent)) return null;
  const bank = localBankAccount();
  return {
    bankAccount: bank.account,
    bankAccountName: bank.holder,
    bankName: bank.bankName,
    checkoutUrl: null,
    mode: "live",
    qr: createVietQrPayload({
      account: bank.account,
      amount,
      bankBin: bank.bankBin,
      transferContent,
    }),
    transferContent,
  };
}

function paymentLookupUrl() {
  const raw = clean(runtimeEnv.loclaPaymentLookupUrl) || DEFAULT_LOOKUP_URL;
  try {
    const url = new URL(raw);
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    const allowHttp = local && runtimeEnv.nodeEnv !== "production";
    if (
      (url.protocol !== "https:" && !(url.protocol === "http:" && allowHttp)) ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export type LocalPaymentLookupResult =
  | { amountPaid: number; lastReceivedAt: string | null; state: "ok" }
  | { state: "unavailable" };

export async function fetchLocalPaymentTotal(
  orderCode: string,
): Promise<LocalPaymentLookupResult> {
  const url = paymentLookupUrl();
  const code = transferContentForOrder(orderCode);
  if (!url || !/^[A-Z0-9]{1,25}$/.test(code)) {
    return { state: "unavailable" };
  }
  url.searchParams.set("ma", code);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!response.ok) return { state: "unavailable" };
    const parsed = lookupSchema.safeParse(await response.json());
    if (
      !parsed.success ||
      transferContentForOrder(parsed.data.ma) !== code
    ) {
      return { state: "unavailable" };
    }
    return {
      amountPaid: parsed.data.da_nhan,
      lastReceivedAt: parsed.data.lan_cuoi,
      state: "ok",
    };
  } catch {
    return { state: "unavailable" };
  }
}
