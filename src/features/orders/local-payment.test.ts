import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  loclaPaymentLookupUrl: undefined as string | undefined,
  mhgShopApiUrl: undefined as string | undefined,
  nodeEnv: "test" as string | undefined,
  payBankAccount: undefined as string | undefined,
  payBankBin: undefined as string | undefined,
  payBankHolder: undefined as string | undefined,
  payBankName: undefined as string | undefined,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/runtime-env", () => ({ runtimeEnv: env }));

import {
  createLocalPaymentInfo,
  fetchLocalPaymentTotal,
  localBankAccount,
} from "./local-payment";

const fetchMock = vi.fn();

beforeEach(() => {
  for (const key of Object.keys(env) as (keyof typeof env)[]) {
    env[key] = undefined;
  }
  env.nodeEnv = "test";
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("local payment information", () => {
  it("uses the public ACB defaults and puts the current instalment in the QR", () => {
    expect(localBankAccount()).toEqual({
      account: "8888383888",
      bankBin: "970416",
      bankName: "ACB",
      holder: "CONG TY CO PHAN TAP DOAN MAI HOA",
    });
    const info = createLocalPaymentInfo({
      amountPaid: 0,
      code: "DT-3YXR56G8",
      depositPercent: 50,
      status: "awaiting-payment",
      total: 600_000,
    });
    expect(info).toMatchObject({
      bankAccount: "8888383888",
      mode: "live",
      transferContent: "DT3YXR56G8",
    });
    expect(info?.qr).toContain("5406300000");
  });

  it("allows valid environment overrides but falls back from malformed values", () => {
    env.payBankBin = "970422";
    env.payBankAccount = "123456789";
    env.payBankName = "MB Bank";
    env.payBankHolder = "CONG TY TEST";
    expect(localBankAccount()).toEqual({
      account: "123456789",
      bankBin: "970422",
      bankName: "MB Bank",
      holder: "CONG TY TEST",
    });
    env.payBankBin = "bad";
    expect(localBankAccount().bankBin).toBe("970416");
  });
});

describe("fetchLocalPaymentTotal", () => {
  it("sends the normalised order code and accepts a matching validated total", async () => {
    env.loclaPaymentLookupUrl = "https://payments.example.vn/lookup";
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          da_nhan: 600_000,
          lan_cuoi: "2026-12-06T01:02:03.000Z",
          ma: "DT3YXR56G8",
        }),
      ),
    );
    await expect(fetchLocalPaymentTotal("DT-3YXR56G8")).resolves.toEqual({
      amountPaid: 600_000,
      lastReceivedAt: "2026-12-06T01:02:03.000Z",
      state: "ok",
    });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get("ma")).toBe("DT3YXR56G8");
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("does not trust mismatched, malformed or failed responses", async () => {
    env.loclaPaymentLookupUrl = "https://payments.example.vn/lookup";
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ da_nhan: 600_000, lan_cuoi: null, ma: "DTOTHER" }),
      ),
    );
    await expect(fetchLocalPaymentTotal("DT-3YXR56G8")).resolves.toEqual({
      state: "unavailable",
    });
    fetchMock.mockRejectedValue(new Error("network"));
    await expect(fetchLocalPaymentTotal("DT-3YXR56G8")).resolves.toEqual({
      state: "unavailable",
    });
  });
});
