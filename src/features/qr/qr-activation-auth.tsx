import { ProductSurface } from "@/components/product/product-page";
import { AuthTabs } from "@/features/auth/auth-tabs";
import { createPublicQrSvg } from "@/features/qr/create-public-qr-svg";
import { PrintedCardImage } from "@/features/qr/printed-card-image";
import { getPrintedCard } from "@/features/qr/printed-cards";
import { QrVisualCard } from "@/features/qr/qr-visual-card";

export async function QrActivationAuth({
  requiresCode = false,
  token,
}: {
  requiresCode?: boolean;
  token: string;
}) {
  const svg = await createPublicQrSvg(token);
  const printed = getPrintedCard(token);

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
          Nhập tên, email và mật khẩu là xong. Danh thiếp hiện ngay cho người
          quét, bạn bổ sung số điện thoại, ảnh sau.
        </p>
        {requiresCode ? (
          <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
            Hãy chuẩn bị mã kích hoạt in bên trong bao bì sản phẩm. Bạn sẽ nhập
            mã này ở bước tiếp theo.
          </p>
        ) : null}
        <ProductSurface
          className="mt-8 min-w-0 p-5 sm:p-6"
          aria-label="Xác thực tài khoản"
        >
          <AuthTabs
            defaultMode="register"
            returnTo={`/q/${encodeURIComponent(token)}?kichhoat=1`}
          />
        </ProductSurface>
      </section>
    </main>
  );
}
