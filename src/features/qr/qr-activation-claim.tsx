import { AlertCircle, Clock } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { ProductSurface } from "@/components/product/product-page";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { claimQrAction } from "@/features/qr/claim-qr";
import { createPublicQrSvg } from "@/features/qr/create-public-qr-svg";
import { PrintedCardImage } from "@/features/qr/printed-card-image";
import { getPrintedCard } from "@/features/qr/printed-cards";
import { QrVisualCard } from "@/features/qr/qr-visual-card";
import { QrAutoClaim } from "@/features/qr/qr-auto-claim";
import { QrClaimSubmitButton } from "@/features/qr/qr-claim-submit-button";

type OwnedProfile = {
  id: string;
  linkedQrCount: number;
  name: string;
  profileLabel: string | null;
};

type ActivationState = {
  attemptsLeft: number;
  lockedMinutes: number;
} | null;

export async function QrActivationClaim({
  activation = null,
  autoClaim = false,
  email,
  error,
  profiles,
  token,
}: {
  activation?: ActivationState;
  autoClaim?: boolean;
  email: string;
  error: string | null;
  profiles: OwnedProfile[];
  token: string;
}) {
  const svg = await createPublicQrSvg(token);
  const printed = getPrintedCard(token);
  const lockedMinutes = activation?.lockedMinutes ?? 0;
  const message = lockedMinutes
    ? null
    : getClaimErrorMessage(error, activation);

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-5xl min-w-0 content-center gap-10 overflow-x-clip px-4 py-12 sm:px-8 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-20 lg:py-16">
      {printed ? (
        <PrintedCardImage
          caption="Thẻ bạn đang cầm"
          className="order-first max-w-[10.5rem] sm:max-w-[15rem] lg:order-1 lg:mx-0 lg:max-w-[17rem]"
          printed={printed}
        />
      ) : (
        <QrVisualCard
          className="order-2 mx-auto max-w-[20rem] lg:order-1 lg:mx-0"
          description="Quét để mở hồ sơ"
          heading="Hồ sơ của bạn"
          svg={svg}
        />
      )}

      <section className="order-1 min-w-0 max-w-lg self-center lg:order-2">
        <h1 className="text-balance font-heading text-5xl leading-[1.02] tracking-[-0.035em] sm:text-6xl">
          Kích hoạt mã QR
        </h1>
        <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground">
          {activation
            ? "Nhập mã kích hoạt 8 ký tự in bên trong bao bì để nhận thẻ này."
            : autoClaim && !profiles.length && !error
              ? "Đang tạo danh thiếp của bạn, chỉ mất vài giây."
              : "Chọn hồ sơ khách sẽ thấy khi quét mã. Bạn luôn có thể đổi hồ sơ này sau."}
        </p>
        <ProductSurface className="mt-8 min-w-0 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-medium">Sẵn sàng kích hoạt</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Đang dùng tài khoản{" "}
              <strong className="font-medium text-foreground">{email}</strong>
            </p>
          </div>
          {lockedMinutes ? (
            <Alert className="mt-6" variant="destructive">
              <Clock />
              <AlertDescription>
                Mã kích hoạt đã bị nhập sai nhiều lần nên đang tạm khoá. Vui
                lòng thử lại sau khoảng {formatWait(lockedMinutes)}.
              </AlertDescription>
            </Alert>
          ) : null}
          {message ? (
            <Alert className="mt-6" variant="destructive">
              <AlertCircle />
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          {autoClaim && !profiles.length && !error && !activation ? (
            <QrAutoClaim token={token} />
          ) : (
            <form action={claimQrAction} className="mt-6 grid gap-4">
              <input name="token" type="hidden" value={token} />
              {activation ? (
                <div className="grid gap-2">
                  <Label htmlFor="activation-code">Mã kích hoạt</Label>
                  <Input
                    aria-describedby="activation-code-hint"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    className="font-mono tracking-[0.18em] uppercase placeholder:tracking-normal placeholder:normal-case"
                    disabled={Boolean(lockedMinutes)}
                    id="activation-code"
                    inputMode="text"
                    maxLength={16}
                    name="activationCode"
                    placeholder="Ví dụ ABCD-2345"
                    required
                    spellCheck={false}
                  />
                  <p
                    className="text-xs leading-5 text-muted-foreground"
                    id="activation-code-hint"
                  >
                    Mã gồm 8 ký tự, in bên trong bao bì sản phẩm. Chỉ người có
                    mã này mới kích hoạt được sticker.
                  </p>
                </div>
              ) : null}
              {profiles.length ? (
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-foreground">
                    Hồ sơ hiển thị
                  </legend>
                  <RadioGroup defaultValue={profiles[0]?.id} name="profileId">
                    {profiles.map((profile) => (
                      <label
                        className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl bg-secondary px-4 py-3 text-left"
                        key={profile.id}
                      >
                        <RadioGroupItem value={profile.id} />
                        <span className="min-w-0 flex-1">
                          <strong className="block text-sm text-foreground">
                            {profile.profileLabel ?? profile.name}
                          </strong>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            Đã gắn {profile.linkedQrCount} mã QR
                          </span>
                        </span>
                      </label>
                    ))}
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4">
                      <RadioGroupItem value="new" />
                      <span className="text-sm text-foreground">
                        Tạo hồ sơ mới
                      </span>
                    </label>
                  </RadioGroup>
                </fieldset>
              ) : (
                <>
                  <input name="profileId" type="hidden" value="new" />
                  <p className="rounded-overlay bg-secondary px-4 py-3 text-sm leading-6 text-muted-foreground">
                    Bạn chưa có hồ sơ. Một hồ sơ mới sẽ được tạo sau khi kích
                    hoạt.
                  </p>
                </>
              )}
              <QrClaimSubmitButton disabled={Boolean(lockedMinutes)} />
            </form>
          )}
        </ProductSurface>
      </section>
    </main>
  );
}

function formatWait(minutes: number) {
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} giờ`;
}

function getClaimErrorMessage(
  error: string | null,
  activation: ActivationState,
) {
  if (!error) return null;
  if (error === "code-invalid") {
    return `Mã kích hoạt không đúng. Hãy kiểm tra lại mã in trong bao bì. Còn ${activation?.attemptsLeft ?? 0} lần thử trước khi tạm khoá.`;
  }
  if (error === "code-format") {
    return "Mã kích hoạt gồm 8 ký tự (chữ in hoa và số) in trong bao bì. Hãy nhập đủ mã.";
  }
  if (error === "code-locked") {
    return "Mã kích hoạt đã bị nhập sai nhiều lần nên đang tạm khoá. Vui lòng thử lại sau.";
  }
  if (error === "code-unavailable") {
    return "Chưa thể kiểm tra mã kích hoạt lúc này. Vui lòng liên hệ MHG để được hỗ trợ.";
  }
  if (error === "claim-conflict") {
    return "Mã vừa được một tài khoản khác kích hoạt. Hãy tải lại trang.";
  }
  if (error === "rate-limit") {
    return "Bạn thao tác quá nhanh. Vui lòng chờ một phút rồi thử lại.";
  }
  return "Không thể dùng hồ sơ đã chọn cho mã này.";
}
