import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PublicBusinessCard } from "./public-business-card";
import {
  ART_CARD_DESIGNS,
  ELEMENT_GENERATES,
  defaultArtDesign,
  getPrintedCard,
} from "./printed-cards";

describe("public profile 3D business card (thẻ dọc)", () => {
  it("shows the exact pre-printed card the owner holds", async () => {
    const html = renderToStaticMarkup(
      await PublicBusinessCard({
        name: "Nguyễn Văn An",
        token: "LL26-W3F4-JPAT",
      }),
    );
    expect(html).toContain("/the-in-san/LL26-W3F4-JPAT.webp");
    expect(html).toContain("data-card-interactive");
    expect(html).not.toContain("digital-card-brand-pair");
  });
  it("falls back to a portrait art card carrying this code's own QR", async () => {
    const html = renderToStaticMarkup(
      await PublicBusinessCard({ name: "Khách", token: "KHONG-IN-SAN" }),
    );
    const design = defaultArtDesign("KHONG-IN-SAN");
    expect(html).toContain(`/the-mau/${design.id}.webp`);
    expect(html).toContain("<svg");
    expect(html).toContain(`Sắc ${design.element}`);
    expect(html).toContain("QUÉT ĐỂ KẾT NỐI");
  });
  it("covers the five elements with two paintings each and the generating cycle", () => {
    const count = new Map<string, number>();
    for (const d of ART_CARD_DESIGNS)
      count.set(d.element, (count.get(d.element) ?? 0) + 1);
    expect([...count.values()]).toEqual([2, 2, 2, 2, 2]);
    expect(ELEMENT_GENERATES.Kim).toBe("Thủy");
    expect(ELEMENT_GENERATES.Thổ).toBe("Kim");
    expect(getPrintedCard("LL26-W3F4-JPAT")?.element).toBeTruthy();
    expect(defaultArtDesign("ABC")).toEqual(defaultArtDesign("ABC"));
  });
  it("keeps the card's own link colour inside themed profile pages", () => {
    const css = readFileSync(
      path.join(process.cwd(), "src/features/qr/digital-identity-card.css"),
      "utf8",
    );
    expect(css).toMatch(
      /\.digital-identity-card\[data-digital-identity-card\] \.digital-card-contacts a[^{]*\{[^}]*color:\s*inherit/s,
    );
  });
});
