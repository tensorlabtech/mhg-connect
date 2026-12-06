import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  apply: vi.fn(),
  cancel: vi.fn(),
  create: vi.fn(),
  getForUser: vi.fn(),
  session: vi.fn(),
  sync: vi.fn(),
}));
vi.mock("@/lib/session", () => ({
  requireAdmin: mocks.admin,
  requireSession: mocks.session,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("@/features/orders/order-service", () => {
  class OrderError extends Error {
    constructor(public reason: string) {
      super(reason);
    }
  }
  return {
    applyAdminOrderChange: mocks.apply,
    cancelOrderByUser: mocks.cancel,
    createCardOrder: mocks.create,
    getOrderForUser: mocks.getForUser,
    OrderError,
    syncOrderPayment: mocks.sync,
  };
});

import {
  adminOrderAction,
  createOrderAction,
  pollOrderPaymentAction,
  refreshOrderPaymentAction,
} from "./order-actions";

const id = "0c111111-1111-4111-8111-111111111111";
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const valid = {
  consent: "on",
  kind: "own",
  note: "",
  presetId: "",
  qrCodeId: id,
  quantity: "6",
  recipientAddress: "12 Phố Huế, Hà Nội",
  recipientName: "Nguyễn An",
  recipientPhone: "0912 345 678",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ user: { id: "user-1" } });
  mocks.admin.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  mocks.create.mockResolvedValue({ code: "DT-1", id });
});

describe("createOrderAction", () => {
  it("creates the order for the signed-in user with the normalised phone and stored consent", async () => {
    await expect(createOrderAction({}, form(valid))).rejects.toThrow(
      `NEXT_REDIRECT:/orders/${id}?created=1`,
    );
    const input = mocks.create.mock.calls[0][0];
    expect(input.userId).toBe("user-1");
    expect(input.recipientPhone).toBe("0912345678");
    expect(input.consentText).toContain("MaiHoa Group");
  });

  it("refuses to order without consent", async () => {
    const result = await createOrderAction({}, form({ ...valid, consent: "" }));
    expect(result.message).toContain("đồng ý");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("enforces the four-card minimum for custom cards and hands back what was typed", async () => {
    const result = await createOrderAction(
      {},
      form({ ...valid, quantity: "3" }),
    );
    expect(result.message).toContain("tối thiểu 4");
    expect(result.values).toMatchObject({
      consent: "on",
      recipientAddress: valid.recipientAddress,
      recipientName: valid.recipientName,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects markup, bad phones and unknown kinds", async () => {
    for (const values of [
      { recipientName: "<script>" },
      { recipientPhone: "12345" },
      { kind: "free" },
      { qrCodeId: "../../etc" },
      { quantity: "6000" },
    ]) {
      const result = await createOrderAction({}, form({ ...valid, ...values }));
      expect(result.message).toBeTruthy();
    }
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("requires a session before doing anything", async () => {
    mocks.session.mockRejectedValue(new Error("NEXT_REDIRECT:/login"));
    await expect(createOrderAction({}, form(valid))).rejects.toThrow("/login");
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("refreshOrderPaymentAction", () => {
  it("only syncs orders that belong to the caller", async () => {
    mocks.getForUser.mockResolvedValue(null);
    await expect(refreshOrderPaymentAction(form({ id }))).rejects.toThrow(
      "NEXT_REDIRECT:/orders",
    );
    expect(mocks.getForUser).toHaveBeenCalledWith("user-1", id);
    expect(mocks.sync).not.toHaveBeenCalled();
  });

  it("reports an unavailable lookup without changing ownership checks", async () => {
    mocks.getForUser.mockResolvedValue({ id });
    mocks.sync.mockResolvedValue({ state: "unavailable" });
    await expect(refreshOrderPaymentAction(form({ id }))).rejects.toThrow(
      `NEXT_REDIRECT:/orders/${id}?checked=unavailable`,
    );
    expect(mocks.sync).toHaveBeenCalledWith(id);
  });

  it("keeps background polling private to the order owner", async () => {
    mocks.getForUser.mockResolvedValue(null);
    await expect(pollOrderPaymentAction(id)).resolves.toEqual({
      state: "not-found",
    });
    expect(mocks.sync).not.toHaveBeenCalled();
  });
});

describe("adminOrderAction", () => {
  it("is closed to non-admins", async () => {
    mocks.admin.mockRejectedValue(
      new Error("NEXT_REDIRECT:/dashboard?error=admin-only"),
    );
    await expect(
      adminOrderAction(
        form({ amount: "100", expectedVersion: "1", id, op: "total" }),
      ),
    ).rejects.toThrow("admin-only");
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it("passes the expected version so concurrent edits are detected", async () => {
    await expect(
      adminOrderAction(
        form({ amount: "250000", expectedVersion: "3", id, op: "payment" }),
      ),
    ).rejects.toThrow(`NEXT_REDIRECT:/admin/orders/${id}?updated=1`);
    expect(mocks.apply).toHaveBeenCalledWith("admin-1", id, 3, {
      amount: 250000,
      type: "payment",
    });
  });

  it("rejects unknown statuses and negative amounts", async () => {
    const cases: Record<string, string>[] = [
      { op: "status", status: "free" },
      { amount: "-1", op: "payment" },
      { op: "delete" },
    ];
    for (const values of cases) {
      await expect(
        adminOrderAction(form({ expectedVersion: "1", id, ...values })),
      ).rejects.toThrow("NEXT_REDIRECT:/admin/orders?error=invalid");
    }
    expect(mocks.apply).not.toHaveBeenCalled();
  });
});
