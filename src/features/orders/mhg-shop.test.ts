import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  mhgShopApiUrl: "https://shop.example.vn" as string | undefined,
  mhgShopSize: "std" as string | undefined,
  mhgShopSlugOwn: "the-in-rieng" as string | undefined,
  mhgShopSlugRetail: undefined as string | undefined,
  mhgShopSlugTeam: "the-to-chuc" as string | undefined,
  nodeEnv: "production" as string | undefined,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/runtime-env", () => ({ runtimeEnv: env }));

import {
  createMhgShopOrder,
  fetchMhgShopStatus,
  isMhgShopReady,
} from "./mhg-shop";

const okOrder = {
  bank: { account: "000111", accountName: "CONG TY MAI HOA", name: "Ngân hàng A" },
  checkoutUrl: "https://shop.example.vn/pay/1",
  code: "LL-1",
  mode: "sandbox",
  qr: "00020101021238...",
  token: "secret-token",
  total: 600000,
  transferContent: "LL1",
};
const input = {
  consentText: "Đồng ý",
  customer: { address: "1 Đường A, Hà Nội", name: "An", phone: "0912345678" },
  kind: "own" as const,
  note: "DT-ABC",
  quantity: 6,
};
const fetchMock = vi.fn();

beforeEach(() => {
  env.mhgShopApiUrl = "https://shop.example.vn";
  env.nodeEnv = "production";
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("configuration", () => {
  it("is ready only for kinds that have a product slug", () => {
    expect(isMhgShopReady("own")).toBe(true);
    expect(isMhgShopReady("retail")).toBe(false);
  });

  it("refuses insecure, credentialed or malformed endpoints", () => {
    for (const url of [
      "http://shop.example.vn",
      "https://user:pass@shop.example.vn",
      "ftp://shop.example.vn",
      "not a url",
      "",
    ]) {
      env.mhgShopApiUrl = url;
      expect(isMhgShopReady("own")).toBe(false);
    }
    env.mhgShopApiUrl = "http://localhost:4000";
    expect(isMhgShopReady("own")).toBe(false);
    env.nodeEnv = "development";
    expect(isMhgShopReady("own")).toBe(true);
  });
});

describe("createMhgShopOrder", () => {
  it("sends the order to the configured origin only and keeps the payment details", async () => {
    env.mhgShopApiUrl = "https://shop.example.vn/some/path?x=1";
    fetchMock.mockResolvedValue(new Response(JSON.stringify(okOrder)));
    const result = await createMhgShopOrder(input);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://shop.example.vn/api/shop/checkout");
    expect(init.redirect).toBe("error");
    const body = JSON.parse(init.body);
    expect(body.items).toEqual([{ qty: 6, size: "std", slug: "the-in-rieng" }]);
    expect(body.method).toBe("qr");
    expect(result).toMatchObject({ code: "LL-1", token: "secret-token", total: 600000 });
    expect(result?.info.checkoutUrl).toBe("https://shop.example.vn/pay/1");
  });

  it("drops non-https checkout links", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ...okOrder, checkoutUrl: "javascript:alert(1)" })),
    );
    expect((await createMhgShopOrder(input))?.info.checkoutUrl).toBeNull();
  });

  it("rejects malformed or failing responses instead of trusting them", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ...okOrder, total: -5 })));
    await expect(createMhgShopOrder(input)).rejects.toThrow();
    fetchMock.mockResolvedValue(new Response("oops", { status: 500 }));
    await expect(createMhgShopOrder(input)).rejects.toThrow("500");
  });

  it("does nothing when the kind has no product slug", async () => {
    expect(await createMhgShopOrder({ ...input, kind: "retail" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("fetchMhgShopStatus", () => {
  it("passes code and token as query parameters and validates the answer", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ paidAmount: 300000, status: "thieu-tien", total: 600000 })),
    );
    const status = await fetchMhgShopStatus("LL 1", "t&k");
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe("https://shop.example.vn/api/shop/order-status");
    expect(url.searchParams.get("code")).toBe("LL 1");
    expect(url.searchParams.get("token")).toBe("t&k");
    expect(status?.paidAmount).toBe(300000);
  });

  it("returns null on HTTP errors", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 404 }));
    expect(await fetchMhgShopStatus("LL-1", "t")).toBeNull();
  });
});
