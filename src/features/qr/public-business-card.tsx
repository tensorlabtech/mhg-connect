import { ArtCardFace } from "./art-card-face";
import { createArtCardQrSvg } from "./create-public-qr-svg";
import { defaultArtDesign, getPrintedCard } from "./printed-cards";
import { QrInteractiveSurface } from "./qr-interactive-surface";

/**
 * Danh thiếp 3D (thẻ dọc) trên trang hồ sơ công khai và bảng quản lý: đúng tấm thẻ in sẵn khách đang cầm;
 * chưa có thẻ in sẵn thì dùng thẻ tranh dọc mặc định với mã QR của chính mã này.
 */
export async function PublicBusinessCard({
  name,
  token,
}: {
  name: string;
  token: string;
}) {
  const printed = getPrintedCard(token);
  const design = defaultArtDesign(token);
  const svg = printed ? null : await createArtCardQrSvg(token);
  return (
    <div className="mx-auto w-full max-w-[19rem]" data-public-business-card>
      <QrInteractiveSurface label={`Danh thiếp 3D ${name}`}>
        {printed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt={`Danh thiếp ${name}, thẻ in sẵn mẫu ${printed.designName}`}
            className="block h-auto w-full rounded-[4.4cqw] select-none"
            draggable={false}
            height={669}
            src={printed.imageUrl}
            width={420}
          />
        ) : (
          <ArtCardFace
            design={design}
            label={`Danh thiếp ${name}`}
            svg={svg ?? ""}
          />
        )}
      </QrInteractiveSurface>
    </div>
  );
}
