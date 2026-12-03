import type { Metadata } from "next";

import { HomeExperience } from "@/features/home/home-experience";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/** Danh thiếp mẫu (đã kích hoạt): mã QR trên ảnh mẫu, trang chủ đều mở hồ sơ này. */
const DEMO_HREF = "/q/DEMO-NEW";

export default function HomePage() {
  return <HomeExperience demoHref={DEMO_HREF} />;
}
