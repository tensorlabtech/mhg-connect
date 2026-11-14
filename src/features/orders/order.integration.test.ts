import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const actor = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/session", () => ({
  getSession: vi.fn(async () => (actor.id ? { user: { id: actor.id } } : null)),
  requireSession: vi.fn(async () => ({ user: { id: actor.id } })),
  requireAdmin: vi.fn(async () => ({ user: { id: actor.id, role: "admin" } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import { closeDatabase, db } from "@/db";
import {
  cardOrderEvents,
  cardOrders,
  qrCardPresets,
  qrCodes,
  user,
  userConsents,
} from "@/db/schema";
import {
  adminOrderAction,
  cancelOrderAction,
  createOrderAction,
} from "@/features/orders/order-actions";
import {
  applyAdminOrderChange,
  getOrderForUser,
  getOrdersForUser,
  OrderError,
} from "@/features/orders/order-service";
import { recordRegistrationConsentAction } from "@/features/policies/consent-actions";

const enabled = process.env.ALLOW_DATABASE_TESTS === "true";
const url = new URL(process.env.DATABASE_URL || "postgres://localhost/disabled");
if (
  enabled &&
  (!["localhost", "127.0.0.1"].includes(url.hostname) ||
    !/^\/mhg_cards_qa_/.test(url.pathname))
)
  throw new Error("Only the dedicated local card QA database is allowed");

describe.skipIf(!enabled)("card orders on local PostgreSQL", () => {
  const run = randomUUID();
  const [admin, alice, bob, carol] = ["admin", "alice", "bob", "carol"].map(
    (name) => `order-qa-${name}-${run}`,
  );
  const presetId = `qa-preset-${run.slice(0, 8)}`;
  const tokens = [`QA-ORD-A-${run}`, `QA-ORD-B-${run}`];
  let aliceQr = "";
  let bobQr = "";

  function submit(userId: string, values: Record<string, string>) {
    actor.id = userId;
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    return createOrderAction({}, form).then(
      (state) => ({ message: state.message, redirect: null as string | null }),
      (error: Error) => ({
        message: undefined,
        redirect: error.message.replace("NEXT_REDIRECT:", ""),
      }),
    );
  }
  function run_(action: (form: FormData) => Promise<unknown>, userId: string, values: Record<string, string>) {
    actor.id = userId;
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    return action(form).then(
      () => "no-redirect",
      (error: Error) => error.message.replace("NEXT_REDIRECT:", ""),
    );
  }
  const base = {
    consent: "on",
    note: "",
    recipientAddress: "12 Phố Huế, Hai Bà Trưng, Hà Nội",
    recipientName: "Nguyễn An",
    recipientPhone: "0912 345 678",
  };
  const latest = async (userId: string) =>
    (await getOrdersForUser(userId))[0];

  beforeAll(async () => {
    await db.insert(user).values(
      [admin, alice, bob, carol].map((id) => ({
        email: `${id}@example.invalid`,
        id,
        name: "Order QA",
      })),
    );
    const now = new Date();
    const [a, b] = await db
      .insert(qrCodes)
      .values([
        { activatedAt: now, ownerId: alice, publicToken: tokens[0], status: "active" },
        { activatedAt: now, ownerId: bob, publicToken: tokens[1], status: "active" },
      ])
      .returning({ id: qrCodes.id });
    aliceQr = a.id;
    bobQr = b.id;
    await db.insert(qrCardPresets).values({
      backgroundUrl: "/brand/card-backgrounds/nano-xanh-doc.jpg",
      category: "QA",
      id: presetId,
      name: "Mẫu QA",
    });
  });

  afterAll(async () => {
    const ids = (
      await db
        .select({ id: cardOrders.id })
        .from(cardOrders)
        .where(inArray(cardOrders.userId, [alice, bob, carol]))
    ).map((row) => row.id);
    if (ids.length) await db.delete(cardOrders).where(inArray(cardOrders.id, ids));
    await db.delete(qrCodes).where(inArray(qrCodes.publicToken, tokens));
    await db.delete(qrCardPresets).where(eq(qrCardPresets.id, presetId));
    await db.delete(user).where(inArray(user.id, [admin, alice, bob, carol]));
    await closeDatabase();
  });

  it("creates a custom order for the owner's own card and waits for a quote", async () => {
    const result = await submit(alice, { ...base, kind: "own", qrCodeId: aliceQr, quantity: "6" });
    expect(result.redirect).toMatch(/^\/orders\/[0-9a-f-]{36}\?created=1$/);
    const order = await latest(alice);
    expect(order).toMatchObject({
      amountPaid: 0,
      depositPercent: 100,
      kind: "own",
      quantity: 6,
      recipientPhone: "0912345678",
      status: "quote",
      total: null,
    });
    expect(order.code).toMatch(/^DT-[2-9A-HJKMNP-Z]{8}$/);
    expect(order).not.toHaveProperty("paymentToken");
    const events = await db
      .select()
      .from(cardOrderEvents)
      .where(eq(cardOrderEvents.orderId, order.id));
    expect(events.map((event) => event.action)).toEqual(["created"]);
  });

  it("refuses to print a card that belongs to someone else", async () => {
    const result = await submit(alice, { ...base, kind: "team", qrCodeId: bobQr, quantity: "20" });
    expect(result.message).toContain("thẻ đang hoạt động");
    expect(await getOrdersForUser(alice)).toHaveLength(1);
  });

  it("enforces the six-card minimum in the database too", async () => {
    await expect(
      db.insert(cardOrders).values({
        code: `DT-QA${run.slice(0, 5)}`,
        consentAt: new Date(),
        consentText: "x",
        depositPercent: 100,
        kind: "own",
        quantity: 5,
        recipientAddress: "x",
        recipientName: "x",
        recipientPhone: "x",
        userId: alice,
      }),
    ).rejects.toThrow();
  });

  it("sells retail cards from an active preset only, from one card", async () => {
    const bad = await submit(carol, { ...base, kind: "retail", presetId: "qa-khong-co", quantity: "1" });
    expect(bad.message).toBeTruthy();
    const ok = await submit(carol, { ...base, kind: "retail", presetId, quantity: "1" });
    expect(ok.redirect).toContain("created=1");
    expect((await latest(carol)).presetId).toBe(presetId);
  });

  it("asks large team orders for a 50% deposit", async () => {
    const ok = await submit(bob, { ...base, kind: "team", qrCodeId: bobQr, quantity: "50" });
    expect(ok.redirect).toContain("created=1");
    expect((await latest(bob)).depositPercent).toBe(50);
  });

  it("hides other people's orders", async () => {
    const order = await latest(bob);
    expect(await getOrderForUser(alice, order.id)).toBeNull();
    expect(await run_(cancelOrderAction, alice, { id: order.id })).toBe(
      `/orders/${order.id}?error=cancel`,
    );
    expect((await latest(bob)).status).toBe("quote");
  });

  it("walks a deposit order through quote, deposit, printing, full payment and shipping", async () => {
    let order = await latest(bob);
    const step = (values: Record<string, string>) =>
      run_(adminOrderAction, admin, { expectedVersion: String(order.version), id: order.id, ...values });
    const refresh = async () => {
      order = await latest(bob);
    };

    expect(await step({ amount: "1000000", op: "total" })).toContain("updated=1");
    await refresh();
    expect(order).toMatchObject({ status: "awaiting-payment", total: 1000000 });

    // Chưa có tiền thì không được in.
    expect(await step({ op: "status", status: "printing" })).toContain("error=invalid");

    expect(await step({ amount: "500000", op: "payment" })).toContain("updated=1");
    await refresh();
    expect(order.status).toBe("deposit-paid");

    // Đã có tiền thì không đổi giá được nữa.
    expect(await step({ amount: "1", op: "total" })).toContain("error=invalid");
    // Không ghi nhận vượt quá tổng tiền.
    expect(await step({ amount: "600000", op: "payment" })).toContain("error=invalid");

    expect(await step({ op: "status", status: "printing" })).toContain("updated=1");
    await refresh();
    // Đang in mà chưa trả đủ thì chưa được giao.
    expect(await step({ op: "status", status: "shipped" })).toContain("error=invalid");
    await refresh();
    expect(order.status).toBe("printing");
  });

  it("rejects a stale version so two admins cannot overwrite each other", async () => {
    const order = await latest(alice);
    await applyAdminOrderChange(admin, order.id, order.version, { total: 300000, type: "total" });
    await expect(
      applyAdminOrderChange(admin, order.id, order.version, { total: 1, type: "total" }),
    ).rejects.toBeInstanceOf(OrderError);
    expect((await latest(alice)).total).toBe(300000);
  });

  it("lets the owner cancel an unpaid order but not a paid one", async () => {
    const order = await latest(alice);
    expect(await run_(cancelOrderAction, alice, { id: order.id })).toBe(
      `/orders/${order.id}?cancelled=1`,
    );
    expect((await latest(alice)).status).toBe("cancelled");
    const paid = await latest(bob);
    expect(await run_(cancelOrderAction, bob, { id: paid.id })).toBe(
      `/orders/${paid.id}?error=cancel`,
    );
  });

  it("limits each account to five orders an hour", async () => {
    for (let index = 0; index < 4; index += 1) {
      const ok = await submit(carol, { ...base, kind: "retail", presetId, quantity: "1" });
      expect(ok.redirect).toContain("created=1");
    }
    const blocked = await submit(carol, { ...base, kind: "retail", presetId, quantity: "1" });
    expect(blocked.message).toContain("một giờ");
  });

  it("records registration consent once per account", async () => {
    actor.id = carol;
    await recordRegistrationConsentAction();
    await recordRegistrationConsentAction();
    const rows = await db
      .select()
      .from(userConsents)
      .where(eq(userConsents.userId, carol));
    expect(rows).toHaveLength(1);
    expect(rows[0].policyDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
