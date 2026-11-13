import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  create: vi.fn(),
  regenerate: vi.fn(),
  unlock: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ requireAdmin: mocks.admin }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("@/features/admin/qr-batch-service", () => ({
  QR_BATCH_MAX_QUANTITY: 500,
  createQrBatch: mocks.create,
  regenerateActivationCodes: mocks.regenerate,
  unlockQrActivation: mocks.unlock,
}));

import {
  createQrBatchAction,
  regenerateActivationCodesAction,
  unlockQrActivationAction,
} from "./qr-batch-actions";

const id = "0c111111-1111-4111-8111-111111111111";
const idle = { status: "idle" } as const;
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.admin.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
});

describe("admin-only access", () => {
  it("stops every action before any work when the caller is not an admin", async () => {
    mocks.admin.mockRejectedValue(
      new Error("NEXT_REDIRECT:/dashboard?error=admin-only"),
    );
    await expect(
      createQrBatchAction(idle, form({ name: "Lô", quantity: "5" })),
    ).rejects.toThrow("admin-only");
    await expect(
      regenerateActivationCodesAction(idle, form({ id, scope: "batch" })),
    ).rejects.toThrow("admin-only");
    await expect(unlockQrActivationAction(form({ id }))).rejects.toThrow(
      "admin-only",
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.regenerate).not.toHaveBeenCalled();
    expect(mocks.unlock).not.toHaveBeenCalled();
  });
});

describe("createQrBatchAction", () => {
  it("rejects invalid names and quantities without creating anything", async () => {
    for (const values of [
      { name: "", quantity: "5" },
      { name: "Lô", quantity: "0" },
      { name: "Lô", quantity: "501" },
      { name: "Lô", quantity: "2.5" },
      { name: "Lô", quantity: "-3" },
      { name: "Lô", quantity: "abc" },
      { name: "x".repeat(81), quantity: "5" },
      { name: "<script>", quantity: "5" },
      { name: "a\u0000b", quantity: "5" },
    ]) {
      const state = await createQrBatchAction(idle, form(values));
      expect(state.status).toBe("error");
    }
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates the batch for the signed-in admin and returns the codes once", async () => {
    const items = [
      { activationCode: "ABCD-2345", serial: 1, token: "T", url: "u" },
    ];
    mocks.create.mockResolvedValue({
      batch: { createdAt: new Date("2026-11-13T02:00:00Z"), id, name: "Lô A" },
      items,
    });
    const state = await createQrBatchAction(
      idle,
      form({ adminId: "someone-else", name: "  Lô A ", quantity: "1" }),
    );
    expect(mocks.create).toHaveBeenCalledWith({
      adminId: "admin-1",
      name: "Lô A",
      quantity: 1,
    });
    expect(state).toMatchObject({ items, kind: "created", status: "issued" });
  });

  it("hides internal errors", async () => {
    mocks.create.mockRejectedValue(new Error("connection string leaked"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = await createQrBatchAction(
      idle,
      form({ name: "Lô", quantity: "5" }),
    );
    expect(state).toEqual({
      message: expect.not.stringContaining("connection"),
      status: "error",
    });
    error.mockRestore();
  });
});

describe("regenerateActivationCodesAction", () => {
  it("validates scope and id", async () => {
    for (const values of [
      { id: "not-a-uuid", scope: "batch" },
      { id, scope: "everything" },
    ]) {
      expect(
        (await regenerateActivationCodesAction(idle, form(values))).status,
      ).toBe("error");
    }
    expect(mocks.regenerate).not.toHaveBeenCalled();
  });

  it("passes the right scope and reports when nothing can be reissued", async () => {
    mocks.regenerate.mockResolvedValue([]);
    expect(
      (await regenerateActivationCodesAction(idle, form({ id, scope: "qr" })))
        .status,
    ).toBe("error");
    expect(mocks.regenerate).toHaveBeenCalledWith({
      adminId: "admin-1",
      scope: { qrCodeId: id },
    });
    mocks.regenerate.mockResolvedValue([
      { activationCode: "ABCD-2345", serial: 1, token: "T", url: "u" },
    ]);
    const state = await regenerateActivationCodesAction(
      idle,
      form({ id, label: "Lô A", scope: "batch" }),
    );
    expect(mocks.regenerate).toHaveBeenLastCalledWith({
      adminId: "admin-1",
      scope: { batchId: id },
    });
    expect(state).toMatchObject({ kind: "regenerated", status: "issued" });
  });
});
