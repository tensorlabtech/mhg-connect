"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordRegistrationConsentAction } from "@/features/policies/consent-actions";
import { REGISTER_CONSENT_LABEL } from "@/features/policies/policy-content";
import { authClient } from "@/lib/auth-client";

export function AuthForm({
  mode,
  returnTo,
  showModeLink = true,
}: {
  mode: "login" | "register";
  returnTo: string;
  showModeLink?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  // Chỉ cho gửi khi trang đã sẵn sàng: gửi sớm lúc mạng chậm sẽ thành gửi form thô của trình duyệt.
  const ready = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const idPrefix = `auth-${mode}`;

  function validate(form: HTMLFormElement) {
    const data = new FormData(form);
    const errors: Record<string, string> = {};
    if (mode === "register" && !String(data.get("name") ?? "").trim())
      errors.name = "Hãy nhập họ và tên để hiện trên danh thiếp.";
    const emailValue = String(data.get("email") ?? "").trim();
    if (!emailValue) errors.email = "Hãy nhập email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue))
      errors.email = "Email chưa đúng dạng, ví dụ ten@gmail.com.";
    const passwordValue = String(data.get("password") ?? "");
    if (!passwordValue) errors.password = "Hãy nhập mật khẩu.";
    else if (mode === "register" && passwordValue.length < 8)
      errors.password = "Mật khẩu cần ít nhất 8 ký tự.";
    if (mode === "register" && data.get("consent") !== "on")
      errors.consent = "Hãy đánh dấu đồng ý với điều khoản để tiếp tục.";
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      const target = form.querySelector<HTMLElement>(`#${idPrefix}-${first}`);
      target?.focus();
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    return !first;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    setDuplicateEmail(false);
    if (!validate(event.currentTarget)) return;
    setPending(true);
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(formData.get("password") ?? "");
    const fullName = String(formData.get("name") ?? "").trim();

    try {
      const response =
        mode === "login"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({
              email,
              password,
              name: fullName || "Chủ danh thiếp",
            });

      if (response.error) {
        const exists =
          mode === "register" &&
          /exist|already/i.test(
            `${response.error.code ?? ""} ${response.error.message ?? ""}`,
          );
        setDuplicateEmail(exists);
        setError(
          mode === "login"
            ? "Email hoặc mật khẩu chưa đúng. Vui lòng thử lại."
            : exists
              ? "Email này đã có tài khoản. Hãy đăng nhập bằng email này."
              : "Chưa thể tạo tài khoản. Vui lòng kiểm tra lại và thử lần nữa.",
        );
        setPending(false);
        return;
      }

      if (mode === "register") {
        // Lưu lại việc đã đồng ý; lỗi ở bước này không chặn người dùng vào tài khoản.
        await recordRegistrationConsentAction().catch(() => undefined);
      }
      router.replace(returnTo);
      return;
    } catch {
      setError("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
      setPending(false);
    }
  }

  const otherHref = `${mode === "login" ? "/register" : "/login"}?returnTo=${encodeURIComponent(returnTo)}`;

  return (
    <form className="grid gap-6" method="post" noValidate onSubmit={submit}>
      {error ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription>
            {error}
            {duplicateEmail ? (
              <>
                {" "}
                <Link
                  className="font-medium underline underline-offset-4"
                  href={`/login?returnTo=${encodeURIComponent(returnTo)}`}
                >
                  Đăng nhập
                </Link>
              </>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {mode === "register" ? (
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-name`}>Họ và tên</Label>
          <Input
            autoComplete="name"
            id={`${idPrefix}-name`}
            maxLength={80}
            name="name"
            aria-describedby={
              fieldErrors.name ? `${idPrefix}-name-error` : undefined
            }
            aria-invalid={fieldErrors.name ? true : undefined}
            placeholder="Nguyễn Văn A"
            required
          />
          {fieldErrors.name ? (
            <p
              className="text-sm leading-5 text-destructive"
              id={`${idPrefix}-name-error`}
            >
              {fieldErrors.name}
            </p>
          ) : null}
          <p className="text-xs leading-5 text-muted-foreground">
            Tên này hiện trên danh thiếp khi người khác quét mã.
          </p>
        </div>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-email`}>Email</Label>
        <Input
          autoComplete="email"
          id={`${idPrefix}-email`}
          name="email"
          aria-describedby={
            fieldErrors.email ? `${idPrefix}-email-error` : undefined
          }
          aria-invalid={fieldErrors.email ? true : undefined}
          inputMode="email"
          placeholder="ban@example.com"
          required
          type="email"
        />
        {fieldErrors.email ? (
          <p
            className="text-sm leading-5 text-destructive"
            id={`${idPrefix}-email-error`}
          >
            {fieldErrors.email}
          </p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-password`}>Mật khẩu</Label>
        <div className="relative">
          <Input
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            className="pr-12"
            id={`${idPrefix}-password`}
            minLength={8}
            name="password"
            aria-describedby={
              fieldErrors.password ? `${idPrefix}-password-error` : undefined
            }
            aria-invalid={fieldErrors.password ? true : undefined}
            placeholder={mode === "login" ? "Nhập mật khẩu" : "Ít nhất 8 ký tự"}
            required
            type={showPassword ? "text" : "password"}
          />
          <button
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => setShowPassword((value) => !value)}
            type="button"
          >
            {showPassword ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </button>
        </div>
        {fieldErrors.password ? (
          <p
            className="text-sm leading-5 text-destructive"
            id={`${idPrefix}-password-error`}
          >
            {fieldErrors.password}
          </p>
        ) : mode === "register" ? (
          <p className="text-xs leading-5 text-muted-foreground">
            Dùng ít nhất 8 ký tự.
          </p>
        ) : null}
      </div>
      {mode === "register" ? (
        <div className="grid gap-2">
          <label className="flex items-start gap-3 text-sm leading-6">
            <input
              aria-describedby={
                fieldErrors.consent ? `${idPrefix}-consent-error` : undefined
              }
              aria-invalid={fieldErrors.consent ? true : undefined}
              className="mt-0.5 size-6 shrink-0 accent-current"
              id={`${idPrefix}-consent`}
              name="consent"
              required
              type="checkbox"
            />
            <span>
              {REGISTER_CONSENT_LABEL}{" "}
              <Link
                className="font-medium underline underline-offset-4"
                href="/chinh-sach"
                target="_blank"
              >
                Xem nội dung
              </Link>
            </span>
          </label>
          {fieldErrors.consent ? (
            <p
              className="text-sm leading-5 text-destructive"
              id={`${idPrefix}-consent-error`}
            >
              {fieldErrors.consent}
            </p>
          ) : null}
        </div>
      ) : null}
      <Button
        className="mt-2 w-full"
        disabled={pending || !ready}
        size="lg"
        type="submit"
      >
        {pending ? <LoaderCircle className="animate-spin" /> : null}
        {pending
          ? mode === "login"
            ? "Đang đăng nhập…"
            : "Đang tạo tài khoản…"
          : mode === "login"
            ? "Đăng nhập"
            : "Tạo tài khoản"}
      </Button>
      {showModeLink ? (
        <p className="text-center text-sm text-muted-foreground">
          {mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
          <Link
            className="font-medium text-foreground underline-offset-4 hover:underline"
            href={otherHref}
          >
            {mode === "login" ? "Tạo tài khoản" : "Đăng nhập"}
          </Link>
        </p>
      ) : null}
    </form>
  );
}

function noopSubscribe() {
  return () => undefined;
}
