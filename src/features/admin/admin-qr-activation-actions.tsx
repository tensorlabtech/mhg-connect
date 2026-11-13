"use client";

import { LoaderCircle, UnlockKeyhole } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { AdminQrRegenerateCodes } from "@/features/admin/admin-qr-batch-forms";
import { unlockQrActivationAction } from "@/features/admin/qr-batch-actions";

export function AdminQrActivationActions({
  available,
  failedAttempts,
  id,
  token,
}: {
  available: boolean;
  failedAttempts: number;
  id: string;
  token: string;
}) {
  return (
    <div className="grid gap-6">
      <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
        Sticker này chỉ kích hoạt được khi nhập đúng mã in trong bao bì. Nhập
        sai 5 lần thì tạm khoá 15 phút, sai tiếp thì khoá lâu dần, tối đa 24
        giờ. Nếu reset mã QR, người kích hoạt lại vẫn phải nhập mã này.
      </p>
      {failedAttempts ? (
        <form action={unlockQrActivationAction}>
          <input name="id" type="hidden" value={id} />
          <UnlockButton />
        </form>
      ) : null}
      {available ? (
        <AdminQrRegenerateCodes
          description="Cấp mã kích hoạt mới cho sticker này, ví dụ khi khách làm mất mã. Mã cũ hết hiệu lực ngay. Hãy xác minh đúng người mua trước khi gửi mã mới."
          id={id}
          label={token}
          scope="qr"
          triggerLabel="Cấp mã kích hoạt mới"
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Sticker đã kích hoạt nên không cần cấp lại mã.
        </p>
      )}
    </div>
  );
}

function UnlockButton() {
  const { pending } = useFormStatus();
  return (
    <Button disabled={pending} type="submit" variant="secondary">
      {pending ? <LoaderCircle className="animate-spin" /> : <UnlockKeyhole />}
      {pending ? "Đang mở khoá…" : "Mở khoá nhập mã (xoá số lần nhập sai)"}
    </Button>
  );
}
