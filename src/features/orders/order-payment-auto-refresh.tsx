"use client";

import { CheckCircle2, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { pollOrderPaymentAction } from "@/features/orders/order-actions";

const POLL_INTERVAL_MS = 10_000;
const POLL_DURATION_MS = 15 * 60_000;

export function OrderPaymentAutoRefresh({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<
    { kind: "success" | "warning"; text: string } | null
  >(null);

  useEffect(() => {
    const startedAt = Date.now();
    let active = true;
    let inFlight = false;
    let stopped = false;

    async function check() {
      if (
        !active ||
        stopped ||
        inFlight ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      if (Date.now() - startedAt >= POLL_DURATION_MS) {
        stopped = true;
        return;
      }
      inFlight = true;
      try {
        const result = await pollOrderPaymentAction(orderId);
        if (!active) return;
        if (result.state === "updated") {
          setMessage({
            kind: "success",
            text: "Đã nhận tiền. Đang cập nhật tình trạng đơn…",
          });
          router.refresh();
        } else if (result.state === "unavailable") {
          setMessage({
            kind: "warning",
            text: "Chưa kết nối được hệ thống kiểm tra thanh toán. Đơn vẫn được giữ nguyên và hệ thống sẽ thử lại.",
          });
        } else if (result.state === "unsupported" || result.state === "not-found") {
          stopped = true;
        } else {
          setMessage(null);
        }
      } catch {
        if (active) {
          setMessage({
            kind: "warning",
            text: "Chưa kiểm tra được thanh toán lúc này. Đơn vẫn được giữ nguyên và hệ thống sẽ thử lại.",
          });
        }
      } finally {
        inFlight = false;
      }
    }

    const interval = window.setInterval(check, POLL_INTERVAL_MS);
    const stop = window.setTimeout(() => {
      stopped = true;
      window.clearInterval(interval);
    }, POLL_DURATION_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.clearTimeout(stop);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [orderId, router]);

  return message ? (
    <p
      aria-live="polite"
      className={`mt-4 flex items-start gap-2 text-xs leading-5 ${
        message.kind === "success" ? "text-success" : "text-muted-foreground"
      }`}
      data-payment-poll-status={message.kind}
    >
      {message.kind === "success" ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      ) : (
        <WifiOff className="mt-0.5 size-4 shrink-0" />
      )}
      {message.text}
    </p>
  ) : (
    <span aria-live="polite" className="sr-only">
      Tự động kiểm tra thanh toán mỗi 10 giây trong khi trang đang mở.
    </span>
  );
}
