import Image from "next/image";
import { cn } from "cn";

import type { PrintedCard } from "@/features/qr/printed-cards";

/** Ảnh đúng tấm thẻ in sẵn khách đang cầm (tranh nền + mã QR nghệ thuật). */
export function PrintedCardImage({
  caption,
  className,
  printed,
}: {
  caption?: string;
  className?: string;
  printed: PrintedCard;
}) {
  return (
    <figure className={cn("mx-auto w-full max-w-[17rem]", className)}>
      <Image
        alt={`Thẻ Danh Thiết in sẵn, mẫu ${printed.designName}`}
        className="h-auto w-full rounded-[14px] shadow-[0_18px_40px_-18px_rgb(0_0_0/0.7)]"
        height={669}
        priority
        src={printed.imageUrl}
        unoptimized
        width={420}
      />
      <figcaption className="mt-3 text-center text-sm text-muted-foreground">
        {caption ?? `Thẻ in sẵn · mẫu ${printed.designName}`}
      </figcaption>
    </figure>
  );
}
