import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  authSecret: "a".repeat(40) as string | undefined,
  isProductionBuild: false,
  qrActivationPepper: undefined as string | undefined,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/runtime-env", () => ({ runtimeEnv: env }));

import {
  ACTIVATION_CODE_LENGTH,
  activationAttemptsLeft,
  activationLockSeconds,
  CODE_ALPHABET,
  formatActivationCode,
  generateActivationCode,
  generatePublicToken,
  hashActivationCode,
  normalizeActivationCode,
  verifyActivationCode,
} from "./activation-code";

beforeEach(() => {
  env.authSecret = "a".repeat(40);
  env.isProductionBuild = false;
  env.qrActivationPepper = undefined;
});

describe("generated identifiers", () => {
  it("uses an alphabet without look-alike characters", () => {
    expect(CODE_ALPHABET).toHaveLength(31);
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(new Set(CODE_ALPHABET).size).toBe(31);
  });

  it("creates sticker tokens accepted by the existing token rule", () => {
    const tokens = Array.from({ length: 2000 }, generatePublicToken);
    for (const token of tokens) {
      expect(token).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
      expect(token).toMatch(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/);
    }
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it("creates random activation codes over the whole alphabet", () => {
    const codes = Array.from({ length: 2000 }, generateActivationCode);
    expect(new Set(codes).size).toBe(codes.length);
    const used = new Set(codes.join(""));
    expect(used.size).toBe(CODE_ALPHABET.length);
    for (const code of codes) expect(code).toHaveLength(ACTIVATION_CODE_LENGTH);
    expect(formatActivationCode("ABCD2345")).toBe("ABCD-2345");
  });
});

describe("normalizeActivationCode", () => {
  it("accepts the printed form with spaces, dashes and lower case", () => {
    expect(normalizeActivationCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(normalizeActivationCode("ABCD 2345")).toBe("ABCD2345");
    expect(normalizeActivationCode("abcd2345")).toBe("ABCD2345");
  });

  it("rejects anything that cannot be a code", () => {
    for (const value of [
      null,
      undefined,
      42,
      "",
      "ABCD234",
      "ABCD23456",
      "ABCD-234O",
      "ABCD-2341",
      "ABCD2345' or 1=1",
      "A".repeat(65),
    ]) {
      expect(normalizeActivationCode(value)).toBeNull();
    }
  });
});

describe("lock schedule", () => {
  it("locks on every fifth failure and grows up to one day", () => {
    expect([1, 2, 3, 4, 6, 9].map(activationLockSeconds)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
    expect(activationLockSeconds(5)).toBe(15 * 60);
    expect(activationLockSeconds(10)).toBe(60 * 60);
    expect(activationLockSeconds(15)).toBe(4 * 60 * 60);
    expect(activationLockSeconds(20)).toBe(16 * 60 * 60);
    expect(activationLockSeconds(25)).toBe(24 * 60 * 60);
    expect(activationLockSeconds(5000)).toBe(24 * 60 * 60);
    expect(activationLockSeconds(0)).toBe(0);
  });

  it("reports attempts left before the next lock", () => {
    expect([0, 1, 4, 5, 7].map(activationAttemptsLeft)).toEqual([
      5, 4, 1, 5, 3,
    ]);
  });
});

describe("hashing", () => {
  it("verifies the right code and rejects a wrong one", async () => {
    const stored = await hashActivationCode("ABCD2345");
    expect(await verifyActivationCode("ABCD2345", stored)).toBe("match");
    expect(await verifyActivationCode("ABCD2346", stored)).toBe("mismatch");
  });

  it("never stores the code and salts every hash", async () => {
    const first = await hashActivationCode("ABCD2345");
    const second = await hashActivationCode("ABCD2345");
    expect(first).not.toBe(second);
    expect(first).not.toContain("ABCD2345");
    expect(first.split(".")).toHaveLength(4);
  });

  it("depends on the server secret", async () => {
    const stored = await hashActivationCode("ABCD2345");
    env.authSecret = "b".repeat(40);
    expect(await verifyActivationCode("ABCD2345", stored)).toBe("unavailable");
    env.authSecret = "a".repeat(40);
    env.qrActivationPepper = "c".repeat(40);
    expect(await verifyActivationCode("ABCD2345", stored)).toBe("unavailable");
    const dedicated = await hashActivationCode("ABCD2345");
    expect(await verifyActivationCode("ABCD2345", dedicated)).toBe("match");
  });

  it("refuses to work without a strong secret", async () => {
    env.authSecret = undefined;
    await expect(hashActivationCode("ABCD2345")).rejects.toThrow(/32\+/);
    env.authSecret = "short";
    await expect(hashActivationCode("ABCD2345")).rejects.toThrow(/32\+/);
    env.authSecret = "a".repeat(40);
    env.isProductionBuild = true;
    await expect(hashActivationCode("ABCD2345")).rejects.toThrow(/32\+/);
  });

  it("treats malformed stored hashes as unavailable, never as a match", async () => {
    for (const stored of ["", "v1", "v0.x.y.z", "v1.a.b", "v1.a.b.c.d"]) {
      expect(await verifyActivationCode("ABCD2345", stored)).toBe(
        "unavailable",
      );
    }
    const [version, key, salt] = (await hashActivationCode("ABCD2345")).split(".");
    expect(
      await verifyActivationCode("ABCD2345", [version, key, salt, "AAAA"].join(".")),
    ).toBe("unavailable");
  });

  it("only hashes normalized codes", async () => {
    await expect(hashActivationCode("abcd-2345")).rejects.toThrow();
  });
});
