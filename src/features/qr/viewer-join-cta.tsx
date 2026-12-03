import { ExternalLink } from "lucide-react";

/** Cuối trang hồ sơ công khai: người xem tự tạo danh thiếp hoặc đăng nhập, mở ở tab mới. */
export function ViewerJoinCta({ signedIn }: { signedIn: boolean }) {
  const linkClass =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300";
  return (
    <aside
      aria-label="Tạo danh thiếp của bạn"
      className="mx-auto mt-10 mb-16 w-[min(100%-2rem,40rem)] rounded-3xl bg-neutral-950 px-6 py-6 text-neutral-50 shadow-[0_18px_40px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/10"
    >
      <p className="text-lg font-semibold">
        Bạn cũng muốn có danh thiếp như thế này?
      </p>
      <p className="mt-1 text-sm leading-6 text-neutral-300">
        Dán thẻ lên điện thoại, ai quét cũng lưu được liên hệ của bạn.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {signedIn ? (
          <a
            className={`${linkClass} bg-neutral-50 text-neutral-950 hover:bg-white`}
            href="/dashboard"
            rel="noopener"
            target="_blank"
          >
            Mở trang quản lý{" "}
            <ExternalLink aria-hidden="true" className="size-4" />
          </a>
        ) : (
          <>
            <a
              className={`${linkClass} bg-neutral-50 text-neutral-950 hover:bg-white`}
              href="/register?returnTo=%2Fdashboard"
              rel="noopener"
              target="_blank"
            >
              Tạo danh thiếp của bạn{" "}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
            <a
              className={`${linkClass} bg-white/10 text-neutral-50 hover:bg-white/15`}
              href="/login?returnTo=%2Fdashboard"
              rel="noopener"
              target="_blank"
            >
              Đăng nhập
            </a>
          </>
        )}
      </div>
    </aside>
  );
}

/** Chủ thẻ tự quét thẻ của mình: lối tắt sửa hồ sơ và về trang quản lý. */
export function OwnerEditBar({ profileId }: { profileId: string }) {
  return (
    <aside
      aria-label="Đây là danh thiếp của bạn"
      className="sticky bottom-3 z-40 mx-auto mt-8 mb-6 flex w-[min(100%-2rem,32rem)] items-center justify-between gap-3 rounded-full bg-neutral-950/95 py-2 pr-2 pl-5 text-sm text-neutral-50 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.7)] ring-1 ring-white/15 backdrop-blur"
    >
      <span className="min-w-0 truncate">Đây là danh thiếp của bạn</span>
      <span className="flex shrink-0 gap-2">
        <a
          className="inline-flex min-h-11 items-center rounded-full px-4 font-medium text-neutral-200 hover:bg-white/10"
          href="/dashboard"
        >
          Quản lý
        </a>
        <a
          className="inline-flex min-h-11 items-center rounded-full bg-neutral-50 px-4 font-medium text-neutral-950 hover:bg-white"
          href={`/profiles/${encodeURIComponent(profileId)}/edit`}
        >
          Sửa hồ sơ
        </a>
      </span>
    </aside>
  );
}
