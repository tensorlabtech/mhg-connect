"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { claimQrAction } from "@/features/qr/claim-qr";

/** Vua tao tai khoan tu trang quet ma: tu gui lenh kich hoat mot lan, khong bat khach bam them. */
export function QrAutoClaim({ token }: { token: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    formRef.current?.requestSubmit();
  }, []);
  return (
    <form action={claimQrAction} className="mt-6 grid gap-4" ref={formRef}>
      <input name="token" type="hidden" value={token} />
      <input name="profileId" type="hidden" value="new" />
      <p className="flex items-center gap-2 rounded-overlay bg-secondary px-4 py-3 text-sm leading-6 text-foreground">
        <LoaderCircle
          aria-hidden="true"
          className="size-4 animate-spin motion-reduce:animate-none"
        />
        Đang kích hoạt danh thiếp của bạn…
      </p>
      <Button size="lg" type="submit" variant="outline">
        Bấm vào đây nếu trang chưa tự chuyển
      </Button>
    </form>
  );
}
