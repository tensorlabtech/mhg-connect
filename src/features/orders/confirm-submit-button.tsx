"use client";

import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";

/**
 * Nút gửi form có hỏi lại. Trong câu hỏi, "{so}" được thay bằng số tiền đang gõ trong ô "amount"
 * của cùng form (gõ "200.000" hay "200,000" đều hiểu là hai trăm nghìn đồng).
 */
export function ConfirmSubmitButton({
  question,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "type"> & {
  question: string;
}) {
  return (
    <Button
      {...props}
      onClick={(event) => {
        const field = event.currentTarget.form?.elements.namedItem("amount");
        const digits =
          field instanceof HTMLInputElement
            ? field.value.replace(/[^\d]/g, "")
            : "";
        const text = question.replace(
          "{so}",
          `${Number(digits || 0).toLocaleString("vi-VN")} đ`,
        );
        if (!window.confirm(text)) event.preventDefault();
      }}
      type="submit"
    />
  );
}
