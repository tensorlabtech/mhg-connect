"use client";

import {
  Download,
  KeyRound,
  LoaderCircle,
  Plus,
  Printer,
  ShieldAlert,
} from "lucide-react";
import { useActionState, useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createQrBatchAction,
  regenerateActivationCodesAction,
  type QrCodesIssuedState,
} from "@/features/admin/qr-batch-actions";
import {
  issuedCodesCsv,
  issuedCodesFileName,
} from "@/features/admin/qr-issued-codes-csv";

const initial: QrCodesIssuedState = { status: "idle" };
type Issued = Extract<QrCodesIssuedState, { status: "issued" }>;

export function AdminQrBatchCreateForm({ maxQuantity }: { maxQuantity: number }) {
  const [state, action, pending] = useActionState(createQrBatchAction, initial);

  return (
    <div className="grid gap-6">
      <form action={action} className="grid gap-4 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="batch-name">Tên lô</Label>
          <Input
            autoComplete="off"
            disabled={pending}
            id="batch-name"
            maxLength={80}
            name="name"
            placeholder="Ví dụ Sticker điện thoại tháng 11"
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="batch-quantity">Số lượng mã</Label>
          <Input
            defaultValue={50}
            disabled={pending}
            id="batch-quantity"
            inputMode="numeric"
            max={maxQuantity}
            min={1}
            name="quantity"
            required
            type="number"
          />
        </div>
        <Button disabled={pending} type="submit">
          {pending ? <LoaderCircle className="animate-spin" /> : <Plus />}
          {pending ? "Đang tạo…" : "Tạo lô mã"}
        </Button>
      </form>
      <p className="text-xs leading-5 text-muted-foreground">
        Mỗi mã là một định danh ngẫu nhiên riêng, không đoán được mã kế tiếp.
        Tối đa {maxQuantity} mã mỗi lô; cần nhiều hơn thì tạo thêm lô.
      </p>
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.status === "issued" ? <IssuedCodesPanel issued={state} key={state.issuedAt} /> : null}
    </div>
  );
}

export function AdminQrRegenerateCodes({
  description,
  id,
  label,
  scope,
  triggerLabel,
}: {
  description: string;
  id: string;
  label: string;
  scope: "batch" | "qr";
  triggerLabel: string;
}) {
  const [state, action, pending] = useActionState(
    regenerateActivationCodesAction,
    initial,
  );
  const [open, setOpen] = useState(false);

  return (
    <div className="grid gap-4">
      <AlertDialog onOpenChange={setOpen} open={open}>
        <AlertDialogTrigger asChild>
          <Button className="w-fit" disabled={pending} variant="secondary">
            {pending ? <LoaderCircle className="animate-spin" /> : <KeyRound />}
            {pending ? "Đang cấp mã…" : triggerLabel}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{triggerLabel}?</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <form action={action} onSubmit={() => setOpen(false)}>
              <input name="id" type="hidden" value={id} />
              <input name="label" type="hidden" value={label} />
              <input name="scope" type="hidden" value={scope} />
              <Button className="w-full" type="submit">
                Xác nhận
              </Button>
            </form>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.status === "issued" ? <IssuedCodesPanel issued={state} key={state.issuedAt} /> : null}
    </div>
  );
}

/**
 * Hiện mã kích hoạt đúng một lần. Mã chỉ nằm trong bộ nhớ của trang này: rời trang là mất,
 * máy chủ không giữ bản đọc được nào để hiện lại.
 */
function IssuedCodesPanel({ issued }: { issued: Issued }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (saved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  function download() {
    const blob = new Blob([issuedCodesCsv(issued.items)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = issuedCodesFileName(issued.batchName, issued.issuedAt);
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSaved(true);
  }

  return (
    <section
      aria-label="Mã kích hoạt vừa cấp"
      className="grid gap-4 rounded-surface bg-secondary p-5 sm:p-6"
      data-issued-codes
    >
      <Alert>
        <ShieldAlert />
        <AlertTitle>
          {issued.kind === "created"
            ? `Đã tạo ${issued.items.length} mã QR`
            : `Đã cấp lại ${issued.items.length} mã kích hoạt`}
        </AlertTitle>
        <AlertDescription>
          Mã kích hoạt chỉ hiện một lần ở đây. Hệ thống không lưu bản đọc được
          nên không thể xem lại sau khi rời trang. Hãy tải file ngay và giữ
          file như giữ tiền: ai có file này đều kích hoạt được sticker.
        </AlertDescription>
      </Alert>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={download} type="button">
          <Download /> Tải file mã kích hoạt (CSV)
        </Button>
        {saved ? (
          <span className="text-sm text-success" role="status">
            Đã tải file. Bạn có thể rời trang.
          </span>
        ) : (
          <span className="text-sm text-warning">Chưa tải file.</span>
        )}
      </div>
      <div className="max-h-80 overflow-auto rounded-overlay bg-card">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">STT</th>
              <th className="px-4 py-3 font-medium">Mã QR trên sticker</th>
              <th className="px-4 py-3 font-medium">Mã kích hoạt</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {issued.items.map((item) => (
              <tr className="border-t border-border/50" key={item.token}>
                <td className="px-4 py-2 tabular-nums">{item.serial ?? "—"}</td>
                <td className="px-4 py-2">{item.token}</td>
                <td className="px-4 py-2" data-activation-code>
                  {item.activationCode}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AdminPrintButton() {
  return (
    <Button onClick={() => window.print()} type="button">
      <Printer /> In hoặc lưu PDF
    </Button>
  );
}
