import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
  title: "Đơn đặt thẻ",
};

export default function OrdersLayout({ children }: { children: ReactNode }) {
  return children;
}
