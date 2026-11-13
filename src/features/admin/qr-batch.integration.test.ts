import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const actor = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/session", () => ({
  requireSession: vi.fn(async () => ({ user: { id: actor.id } })),
  requireAdmin: vi.fn(async () => ({ user: { id: actor.id, role: "admin" } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import { closeDatabase, db } from "@/db";
import {
  adminActions,
  qrActivationCodes,
  qrBatches,
  qrCodes,
  user,
} from "@/db/schema";
import { adminQrAction } from "@/features/admin/qr-admin-actions";
import {
  createQrBatch,
  regenerateActivationCodes,
  unlockQrActivation,
} from "@/features/admin/qr-batch-service";
import { claimQrAction } from "@/features/qr/claim-qr";
import { getQrActivationState } from "@/features/qr/qr-data";

const enabled = process.env.ALLOW_DATABASE_TESTS === "true";
const url = new URL(
  process.env.DATABASE_URL || "postgres://localhost/disabled",
);
if (
  enabled &&
  (!["localhost", "127.0.0.1"].includes(url.hostname) ||
    !/^\/mhg_cards_qa_/.test(url.pathname))
)
  throw new Error("Only the dedicated local card QA database is allowed");

describe.skipIf(!enabled)("QR batches and activation codes on local PostgreSQL", () => {
  const run = randomUUID();
  const users = Array.from({ length: 8 }, (_, index) => `batch-qa-${index}-${run}`);
  const [admin, alice, bob, carol, dave, erin, frank, grace] = users;
  const batchIds: string[] = [];
  const legacyQrIds: string[] = [];

  /** Gọi claimQrAction với tư cách một người dùng, trả về URL được chuyển hướng tới. */
  function claim(userId: string, token: string, activationCode?: string) {
    actor.id = userId;
    const form = new FormData();
    form.set("token", token);
    form.set("profileId", "new");
    if (activationCode !== undefined) form.set("activationCode", activationCode);
    return claimQrAction(form).then(
      () => "no-redirect",
      (error: Error) => error.message.replace("NEXT_REDIRECT:", ""),
    );
  }
  async function newBatch(quantity: number) {
    const created = await createQrBatch({
      adminId: admin,
      name: `QA ${run}`,
      quantity,
    });
    batchIds.push(created.batch.id);
    return created;
  }
  const qrByToken = async (token: string) =>
    (await db.select().from(qrCodes).where(eq(qrCodes.publicToken, token)))[0];
  const wrongCode = (code: string) =>
    code.startsWith("2") ? `3${code.slice(1)}` : `2${code.slice(1)}`;

  beforeAll(async () => {
    await db.insert(user).values(
      users.map((id) => ({
        email: `${id}@example.invalid`,
        id,
        name: "Batch QA",
      })),
    );
  });

  afterAll(async () => {
    const qrIds = batchIds.length
      ? (
          await db
            .select({ id: qrCodes.id })
            .from(qrCodes)
            .where(inArray(qrCodes.batchId, batchIds))
        ).map((row) => row.id)
      : [];
    const all = [...qrIds, ...legacyQrIds];
    if (all.length) await db.delete(qrCodes).where(inArray(qrCodes.id, all));
    if (batchIds.length)
      await db.delete(qrBatches).where(inArray(qrBatches.id, batchIds));
    await db.delete(user).where(inArray(user.id, users));
    await closeDatabase();
  });

  it("creates a batch of unique random QR codes with hashed activation codes", async () => {
    const { batch, items } = await newBatch(25);
    expect(items).toHaveLength(25);
    expect(items.map((item) => item.serial)).toEqual(
      Array.from({ length: 25 }, (_, index) => index + 1),
    );
    expect(new Set(items.map((item) => item.token)).size).toBe(25);
    expect(new Set(items.map((item) => item.activationCode)).size).toBe(25);
    for (const item of items) {
      expect(item.token).toMatch(/^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){2}$/);
      expect(item.activationCode).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
      expect(item.url.endsWith(`/q/${item.token}`)).toBe(true);
    }

    const rows = await db
      .select({
        codeHash: qrActivationCodes.codeHash,
        ownerId: qrCodes.ownerId,
        status: qrCodes.status,
        token: qrCodes.publicToken,
      })
      .from(qrCodes)
      .innerJoin(qrActivationCodes, eq(qrActivationCodes.qrCodeId, qrCodes.id))
      .where(eq(qrCodes.batchId, batch.id));
    expect(rows).toHaveLength(25);
    const everyStoredValue = JSON.stringify(rows);
    for (const item of items) {
      expect(everyStoredValue).not.toContain(item.activationCode);
      expect(everyStoredValue).not.toContain(
        item.activationCode.replace("-", ""),
      );
    }
    expect(rows.every((row) => row.status === "available" && !row.ownerId)).toBe(true);
    expect(rows.every((row) => /^v1\.[0-9a-f]{8}\.[\w-]{22}\.[\w-]{43}$/.test(row.codeHash))).toBe(true);
    expect(new Set(rows.map((row) => row.codeHash)).size).toBe(25);

    const audit = await db
      .select({ action: adminActions.action, adminId: adminActions.adminId })
      .from(adminActions)
      .innerJoin(qrCodes, eq(adminActions.qrCodeId, qrCodes.id))
      .where(eq(qrCodes.batchId, batch.id));
    expect(audit).toHaveLength(25);
    expect(audit.every((row) => row.action === "batch-create" && row.adminId === admin)).toBe(true);
  });

  it("requires the printed code, counts wrong attempts and locks after five", async () => {
    const { items } = await newBatch(1);
    const [{ activationCode, token }] = items;
    const path = `/q/${token}`;

    expect(await claim(alice, token)).toBe(`${path}?error=code-format`);
    expect(await claim(alice, token, "")).toBe(`${path}?error=code-format`);
    expect(await claim(alice, token, "ABC")).toBe(`${path}?error=code-format`);
    let qr = await qrByToken(token);
    expect((await getQrActivationState(qr.id))?.failedAttempts).toBe(0);

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      expect(await claim(alice, token, wrongCode(activationCode))).toBe(
        `${path}?error=code-invalid`,
      );
      expect((await getQrActivationState(qr.id))?.failedAttempts).toBe(attempt);
    }
    expect((await getQrActivationState(qr.id))?.attemptsLeft).toBe(1);

    const before = Date.now();
    expect(await claim(alice, token, wrongCode(activationCode))).toBe(
      `${path}?error=code-locked`,
    );
    let state = await getQrActivationState(qr.id);
    expect(state?.failedAttempts).toBe(5);
    const lockMs = state!.lockedUntil!.getTime() - before;
    expect(lockMs).toBeGreaterThan(14 * 60_000);
    expect(lockMs).toBeLessThan(16 * 60_000);

    // Đang khoá thì mã đúng cũng không qua, và không ai nhận được mã QR.
    expect(await claim(bob, token, activationCode)).toBe(
      `${path}?error=code-locked`,
    );
    qr = await qrByToken(token);
    expect(qr.status).toBe("available");
    expect(qr.ownerId).toBeNull();

    expect(await unlockQrActivation({ adminId: admin, qrCodeId: qr.id })).toBe(true);
    expect(await claim(bob, token, activationCode.toLowerCase().replace("-", " "))).toBe(
      `/profiles/new?qr=${token}`,
    );
    qr = await qrByToken(token);
    expect(qr.status).toBe("active");
    expect(qr.ownerId).toBe(bob);
    state = await getQrActivationState(qr.id);
    expect(state).toMatchObject({ failedAttempts: 0, lockedUntil: null });

    // Đã có chủ: người khác có đúng mã cũng không lấy lại được.
    expect(await claim(carol, token, activationCode)).toBe(
      `${path}?error=claim-conflict`,
    );
    expect((await qrByToken(token)).ownerId).toBe(bob);
  });

  it("cannot be brute-forced with parallel requests", async () => {
    const { items } = await newBatch(1);
    const [{ activationCode, token }] = items;
    const guesses = ["2222-2222", "3333-3333", "4444-4444", "5555-5555", "6666-6666", "7777-7777", "8888-8888", "9999-9999"]
      .filter((guess) => guess !== activationCode);
    const results = await Promise.all(
      guesses.map((guess) => claim(carol, token, guess)),
    );
    const qr = await qrByToken(token);
    const state = await getQrActivationState(qr.id);
    // Chỉ đúng 5 lần được kiểm tra; các yêu cầu còn lại bị chặn vì đã khoá.
    expect(state?.failedAttempts).toBe(5);
    expect(results.filter((result) => result.endsWith("code-invalid"))).toHaveLength(4);
    expect(results.filter((result) => result.endsWith("code-locked"))).toHaveLength(guesses.length - 4);
    expect(qr.status).toBe("available");
  });

  it("lets exactly one person win when two submit the right code together", async () => {
    const { items } = await newBatch(1);
    const [{ activationCode, token }] = items;
    const results = await Promise.all([
      claim(dave, token, activationCode),
      claim(erin, token, activationCode),
    ]);
    expect(results.filter((result) => result === `/profiles/new?qr=${token}`)).toHaveLength(1);
    expect(results.filter((result) => result.endsWith("claim-conflict"))).toHaveLength(1);
    const qr = await qrByToken(token);
    expect([dave, erin]).toContain(qr.ownerId);
    expect(qr.version).toBe(2);
  });

  it("keeps hand-made QR codes without a code working as before", async () => {
    const token = `QA-LEGACY-${run}`.toUpperCase();
    const [legacy] = await db
      .insert(qrCodes)
      .values({ publicToken: token })
      .returning({ id: qrCodes.id });
    legacyQrIds.push(legacy.id);
    expect(await getQrActivationState(legacy.id)).toBeNull();
    expect(await claim(frank, token)).toBe(`/profiles/new?qr=${token}`);
    expect((await qrByToken(token)).ownerId).toBe(frank);
  });

  it("reissues codes only for stickers that are not activated yet", async () => {
    const { batch, items } = await newBatch(3);
    const [first, second, third] = items;
    expect(await claim(frank, first.token, first.activationCode)).toBe(
      `/profiles/new?qr=${first.token}`,
    );

    const reissued = await regenerateActivationCodes({
      adminId: admin,
      scope: { batchId: batch.id },
    });
    expect(reissued.map((item) => item.token)).toEqual([second.token, third.token]);
    const next = reissued[0];
    expect(next.activationCode).not.toBe(second.activationCode);

    expect(await claim(grace, second.token, second.activationCode)).toBe(
      `/q/${second.token}?error=code-invalid`,
    );
    expect(await claim(grace, second.token, next.activationCode)).toBe(
      `/profiles/new?qr=${second.token}`,
    );
    expect((await qrByToken(first.token)).ownerId).toBe(frank);

    const single = await regenerateActivationCodes({
      adminId: admin,
      scope: { qrCodeId: (await qrByToken(third.token)).id },
    });
    expect(single).toHaveLength(1);
    expect(
      await regenerateActivationCodes({
        adminId: admin,
        scope: { qrCodeId: (await qrByToken(first.token)).id },
      }),
    ).toEqual([]);
  });

  it("still asks for the code after an admin reset", async () => {
    const { items } = await newBatch(1);
    const [{ activationCode, token }] = items;
    expect(await claim(alice, token, activationCode)).toBe(`/profiles/new?qr=${token}`);
    const qr = await qrByToken(token);

    actor.id = admin;
    const form = new FormData();
    form.set("expectedStatus", "active");
    form.set("expectedVersion", String(qr.version));
    form.set("id", qr.id);
    form.set("operation", "reset");
    await expect(adminQrAction(form)).rejects.toThrow("updated=reset");
    expect((await qrByToken(token)).status).toBe("available");

    expect(await claim(carol, token)).toBe(`/q/${token}?error=code-format`);
    expect((await qrByToken(token)).ownerId).toBeNull();
    expect(await claim(bob, token, activationCode)).toBe(`/profiles/new?qr=${token}`);
  });

  it("enforces batch invariants in the database", async () => {
    const { batch } = await newBatch(1);
    await expect(
      db.insert(qrCodes).values({ batchId: batch.id, batchSerial: 1, publicToken: `QA-DUP-${run}` }),
    ).rejects.toThrow();
    await expect(
      db.insert(qrCodes).values({ batchSerial: 7, publicToken: `QA-ORPHAN-${run}` }),
    ).rejects.toThrow();
    await expect(
      db.insert(qrBatches).values({ createdBy: admin, name: "x", quantity: 0 }),
    ).rejects.toThrow();
    await expect(createQrBatch({ adminId: admin, name: "x", quantity: 501 })).rejects.toThrow();
  });
});
