"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** Lan dau vao trang sua sau khi kich hoat: bao danh thiep da hien cho nguoi quet. */
export function ProfileWelcomeToast() {
  useEffect(() => {
    toast.success("Danh thiếp đã hiện cho người quét mã", {
      description:
        "Bấm vào từng dòng để thêm số điện thoại, chức danh, ảnh rồi bấm Lưu.",
      duration: 8000,
      id: "chao-danh-thiet",
    });
    const url = new URL(window.location.href);
    url.searchParams.delete("moi");
    window.history.replaceState(null, "", url.toString());
  }, []);
  return null;
}
