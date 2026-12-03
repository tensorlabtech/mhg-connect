import { cn } from "cn";
import Image from "next/image";
import {
  DANH_THIET_LOGO_URL,
  DANH_THIET_MAKER_LINE,
} from "@/features/enterprise/enterprise-branding";

export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      alt="Danh Thiết"
      src={DANH_THIET_LOGO_URL}
      width={720}
      height={183}
      unoptimized
      priority
      className={cn("h-8 w-auto shrink-0 object-contain sm:h-9", className)}
    />
  );
}

export function BrandLockup({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex flex-col items-start gap-0.5", className)}>
      <BrandMark />
      <span className="pl-1 text-[10px] leading-none font-semibold tracking-[0.16em] text-muted-foreground uppercase">
        {DANH_THIET_MAKER_LINE}
      </span>
    </span>
  );
}
