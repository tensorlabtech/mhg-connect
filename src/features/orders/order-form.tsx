"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { CardOrderKind } from "@/db/schema/product";
import {
  createOrderAction,
  type OrderFormState,
} from "@/features/orders/order-actions";
import {
  DEPOSIT_FROM_QUANTITY,
  DEPOSIT_PERCENT,
  depositPercentFor,
  minQuantity,
  ORDER_KINDS,
  ORDER_MAX_QUANTITY,
  PRICE_PER_CARD,
  orderKindLabels,
} from "@/features/orders/order-rules";

const initial: OrderFormState = {};

const kindHints: Record<CardOrderKind, string> = {
  own: "In nhiều tấm của cùng một thẻ bạn đang dùng, theo đúng thiết kế bạn đã chỉnh.",
  retail:
    "Thẻ in sẵn theo mẫu của Lộc Lá, mua từ một tấm. Nhận thẻ rồi quét để kích hoạt.",
  team: "Dùng thiết kế của bạn (có logo riêng) cho nhiều người; mỗi thẻ một mã QR riêng.",
};

export function OrderForm({
  cards,
  consentText,
  defaultCardId,
  defaultKind,
  presetGroups,
}: {
  cards: { id: string; label: string }[];
  consentText: string;
  defaultCardId: string;
  defaultKind: CardOrderKind;
  presetGroups: { category: string; presets: { id: string; name: string }[] }[];
}) {
  const [state, formAction, pending] = useActionState(
    createOrderAction,
    initial,
  );
  const [kind, setKind] = useState<CardOrderKind>(defaultKind);
  const [quantity, setQuantity] = useState(String(minQuantity(defaultKind)));
  const kept = state.values ?? {};
  // Lần gửi lỗi nào cũng dựng lại ô nhập với giá trị khách đã gõ.
  const round = state.message
    ? `${state.message}-${kept.recipientName}`
    : "new";
  const min = minQuantity(kind);
  const count = Number(quantity);
  const deposit = depositPercentFor(kind, Number.isFinite(count) ? count : 0);
  const hasPresets = presetGroups.some((group) => group.presets.length);
  const blocked =
    (kind === "retail" && !hasPresets) || (kind !== "retail" && !cards.length);

  function chooseKind(next: CardOrderKind) {
    setKind(next);
    if (Number(quantity) < minQuantity(next)) {
      setQuantity(String(minQuantity(next)));
    }
  }

  return (
    <form
      action={formAction}
      className="grid gap-8"
      data-order-form
      key={round}
    >
      {state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">Loại thẻ</legend>
        {ORDER_KINDS.map((item) => (
          <label
            className="flex cursor-pointer items-start gap-3 rounded-surface bg-input/30 p-4 transition-colors hover:bg-accent has-[:checked]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/60"
            key={item}
          >
            <input
              checked={kind === item}
              className="mt-1 size-4 accent-current"
              name="kind"
              onChange={() => chooseKind(item)}
              type="radio"
              value={item}
            />
            <span>
              <span className="block text-sm font-medium">
                {orderKindLabels[item]}
              </span>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground">
                {kindHints[item]}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {kind === "retail" ? (
        <div className="grid gap-2">
          <Label htmlFor="order-preset">Mẫu thẻ</Label>
          {hasPresets ? (
            <NativeSelect
              className="w-full"
              defaultValue={kept.presetId ?? ""}
              id="order-preset"
              name="presetId"
              required
            >
              <NativeSelectOption disabled value="">
                Chọn một mẫu
              </NativeSelectOption>
              {presetGroups.map((group) => (
                <NativeSelectOptGroup
                  key={group.category}
                  label={group.category}
                >
                  {group.presets.map((preset) => (
                    <NativeSelectOption key={preset.id} value={preset.id}>
                      {preset.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ))}
            </NativeSelect>
          ) : (
            <p className="text-sm text-muted-foreground">
              Chưa có mẫu thẻ lẻ nào đang mở bán.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor="order-card">
            {kind === "own" ? "Thẻ cần in" : "Thẻ dùng làm mẫu thiết kế"}
          </Label>
          {cards.length ? (
            <NativeSelect
              className="w-full"
              defaultValue={kept.qrCodeId || defaultCardId}
              id="order-card"
              name="qrCodeId"
              required
            >
              {cards.map((card) => (
                <NativeSelectOption key={card.id} value={card.id}>
                  {card.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">
              Bạn chưa có thẻ nào đang hoạt động. Hãy kích hoạt một thẻ và chỉnh
              thiết kế trước, hoặc chọn thẻ lẻ theo mẫu có sẵn.
            </p>
          )}
          <p className="text-xs leading-5 text-muted-foreground">
            Thẻ được in theo thiết kế đang lưu của thẻ này. Muốn đổi nền, logo
            hay chữ, hãy{" "}
            <Link className="underline underline-offset-4" href="/dashboard">
              chỉnh thẻ
            </Link>{" "}
            trước khi đặt.
          </p>
        </div>
      )}

      <div className="grid gap-2 sm:max-w-xs">
        <Label htmlFor="order-quantity">Số lượng thẻ</Label>
        <Input
          id="order-quantity"
          inputMode="numeric"
          max={ORDER_MAX_QUANTITY}
          min={min}
          name="quantity"
          onChange={(event) => setQuantity(event.target.value)}
          required
          type="number"
          value={quantity}
        />
        {count > 0 && count < min ? (
          <p className="text-sm leading-5 text-destructive" role="alert">
            Thẻ in theo thiết kế riêng đặt tối thiểu {min} tấm.
          </p>
        ) : null}
        <p className="text-sm leading-6 text-foreground" data-order-price>
          Đơn giá {PRICE_PER_CARD.toLocaleString("vi-VN")}đ/thẻ
          {count >= min
            ? ` · Tạm tính ${(count * PRICE_PER_CARD).toLocaleString("vi-VN")}đ`
            : ""}
        </p>
        <p className="text-xs leading-5 text-muted-foreground" data-order-rule>
          {kind === "retail"
            ? "Thẻ in sẵn đặt từ 1 tấm, gửi đi ngay khi nhận tiền."
            : `Thẻ in theo thiết kế riêng đặt tối thiểu ${min} tấm.`}{" "}
          {deposit < 100
            ? `Đơn từ ${DEPOSIT_FROM_QUANTITY} tấm: đặt cọc ${DEPOSIT_PERCENT}% để bắt đầu in, trả phần còn lại trước khi giao.`
            : "Thanh toán đủ trước khi in."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="order-name">Họ tên người nhận</Label>
          <Input
            autoComplete="name"
            defaultValue={kept.recipientName}
            id="order-name"
            maxLength={80}
            minLength={2}
            name="recipientName"
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="order-phone">Số điện thoại</Label>
          <Input
            autoComplete="tel"
            defaultValue={kept.recipientPhone}
            id="order-phone"
            inputMode="tel"
            maxLength={30}
            name="recipientPhone"
            placeholder="09xx xxx xxx"
            required
            type="tel"
          />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="order-address">Địa chỉ nhận hàng</Label>
          <Input
            autoComplete="street-address"
            defaultValue={kept.recipientAddress}
            id="order-address"
            maxLength={300}
            minLength={10}
            name="recipientAddress"
            placeholder="Số nhà, đường, phường/xã, tỉnh/thành"
            required
          />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="order-note">Ghi chú (không bắt buộc)</Label>
          <Textarea
            defaultValue={kept.note}
            id="order-note"
            maxLength={500}
            name="note"
            placeholder="Ví dụ: danh sách tên in trên thẻ sẽ gửi sau, cần xuất hoá đơn…"
          />
        </div>
      </div>

      <label className="flex items-start gap-3 text-sm leading-6">
        <input
          className="mt-1 size-4 shrink-0 accent-current"
          defaultChecked={kept.consent === "on"}
          name="consent"
          required
          type="checkbox"
        />
        <span>
          {consentText}{" "}
          <Link
            className="underline underline-offset-4"
            href="/chinh-sach"
            target="_blank"
          >
            Xem điều khoản và chính sách
          </Link>
        </span>
      </label>

      <div className="grid gap-3">
        <Button
          className="w-full sm:w-fit"
          disabled={pending || blocked}
          size="lg"
          type="submit"
        >
          {pending ? <LoaderCircle className="animate-spin" /> : null}
          {pending ? "Đang đặt…" : "Đặt thẻ"}
        </Button>
        <p className="text-xs leading-5 text-muted-foreground">
          Bấm đặt chưa mất tiền. Tổng tiền và cách chuyển khoản hiện trên trang
          đơn hàng; bạn chỉ thanh toán sau khi đã thấy tổng tiền.
        </p>
      </div>
    </form>
  );
}
