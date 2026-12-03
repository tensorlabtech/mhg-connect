"use client";

import { LayoutDashboard, PencilLine, ScanLine } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const steps = [
  {
    icon: ScanLine,
    title: "Danh thiếp của bạn đã hoạt động",
    text: "Từ giờ ai quét thẻ của bạn sẽ thấy ngay trang này và lưu được liên hệ của bạn vào danh bạ.",
  },
  {
    icon: PencilLine,
    title: "Bấm vào chữ để sửa",
    text: "Bấm vào tên, chức danh, cơ quan hoặc dòng còn trống để điền. Thêm số điện thoại, Zalo, WhatsApp, ảnh đại diện rồi bấm Lưu ở góc trên.",
  },
  {
    icon: LayoutDashboard,
    title: "Quản lý thẻ và đặt in",
    text: "Bấm mũi tên ← ở góc trên bên trái để về trang quản lý: xem thẻ bạn đang cầm và số lượt quét.",
  },
] as const;

/** Lần đầu vào trang sửa sau khi kích hoạt: hướng dẫn tổng quan 3 bước. */
export function ProfileWelcomeGuide() {
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("moi");
    window.history.replaceState(null, "", url.toString());
  }, []);
  const current = steps[step];
  const Icon = current.icon;
  const last = step === steps.length - 1;
  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogContent
        className="max-w-md"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <span className="mb-2 inline-flex size-11 items-center justify-center rounded-full bg-secondary text-gold">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <DialogTitle>{current.title}</DialogTitle>
          <DialogDescription className="text-base leading-7">
            {current.text}
          </DialogDescription>
        </DialogHeader>
        <div aria-hidden="true" className="flex gap-1.5">
          {steps.map((item, index) => (
            <span
              className={
                index === step
                  ? "h-1.5 w-6 rounded-full bg-foreground"
                  : "h-1.5 w-1.5 rounded-full bg-muted-foreground/40"
              }
              key={item.title}
            />
          ))}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {step > 0 ? (
            <Button
              onClick={() => setStep(step - 1)}
              type="button"
              variant="ghost"
            >
              Quay lại
            </Button>
          ) : (
            <Button
              onClick={() => setOpen(false)}
              type="button"
              variant="ghost"
            >
              Bỏ qua
            </Button>
          )}
          <Button
            onClick={() => (last ? setOpen(false) : setStep(step + 1))}
            type="button"
          >
            {last ? "Bắt đầu sửa" : `Tiếp (${step + 1}/${steps.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
