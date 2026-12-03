import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandLockup } from "@/components/product/brand-lockup";
import { ProductSurface } from "@/components/product/product-page";
import { Button } from "@/components/ui/button";

/** Nền xanh lục ánh vàng giống trang chủ, trang kích hoạt (không còn nền đen trơn). */
const AUTH_BACKGROUND =
  "radial-gradient(2px 2px at 18% 22%, rgb(243 210 122 / 0.55), transparent 60%), radial-gradient(2px 2px at 72% 14%, rgb(159 224 168 / 0.5), transparent 60%), radial-gradient(1.5px 1.5px at 84% 58%, rgb(255 255 255 / 0.45), transparent 60%), radial-gradient(1.5px 1.5px at 30% 74%, rgb(243 210 122 / 0.4), transparent 60%), radial-gradient(120% 70% at 50% 0%, #1d4a2e 0%, #0b2416 45%, #06140c 100%)";

export function AuthShell({
  children,
  description,
  title,
}: {
  children: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <div
      className="min-h-dvh w-full"
      style={{ background: AUTH_BACKGROUND, backgroundAttachment: "fixed" }}
    >
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-10 flex items-center justify-between gap-4">
          <Button asChild className="w-fit" size="sm" variant="secondary">
            <Link href="/">
              <ArrowLeft /> Về trang chủ
            </Link>
          </Button>
          <Link
            aria-label="Về trang chủ Danh Thiết"
            className="w-fit rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring"
            href="/"
          >
            <BrandLockup />
          </Link>
        </div>
        <h1 className="font-heading text-5xl leading-[1.12] font-medium tracking-[-0.02em]">
          {title}
        </h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          {description}
        </p>
        <ProductSurface className="mt-10 p-5 sm:p-6">{children}</ProductSurface>
      </main>
    </div>
  );
}
