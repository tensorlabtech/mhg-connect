import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductPage, ProductSurface } from "@/components/product/product-page";
import {
  findPolicy,
  policies,
  POLICY_DATE,
} from "@/features/policies/policy-content";
import { getSeller } from "@/features/policies/seller";

export function generateStaticParams() {
  return policies.map((policy) => ({ slug: policy.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const policy = findPolicy((await params).slug);
  return { title: policy?.title ?? "Chính sách" };
}

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const policy = findPolicy((await params).slug);
  if (!policy) notFound();
  const seller = getSeller();
  const contact = [
    seller.taxCode ? `Mã số thuế: ${seller.taxCode}` : null,
    seller.address ? `Địa chỉ: ${seller.address}` : null,
    seller.hotline ? `Hotline: ${seller.hotline}` : null,
    seller.email ? `Email: ${seller.email}` : null,
  ].filter(Boolean);

  return (
    <ProductPage width="narrow">
      <Link
        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        href="/chinh-sach"
      >
        Tất cả chính sách
      </Link>
      <h1 className="mt-6 font-heading text-4xl leading-tight tracking-[-0.03em] sm:text-5xl">
        {policy.title}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Cập nhật ngày {POLICY_DATE.split("-").reverse().join("/")}
      </p>
      <div className="mt-8 grid gap-4">
        {policy.sections.map((section) => (
          <ProductSurface key={section.heading}>
            <h2 className="text-lg font-medium">{section.heading}</h2>
            <ul className="mt-4 grid list-disc gap-3 pl-5 text-sm leading-7 text-muted-foreground">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </ProductSurface>
        ))}
        <ProductSurface>
          <h2 className="text-lg font-medium">Bên bán và liên hệ</h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            {seller.name}
          </p>
          {contact.map((line) => (
            <p className="text-sm leading-7 text-muted-foreground" key={line}>
              {line}
            </p>
          ))}
        </ProductSurface>
      </div>
    </ProductPage>
  );
}
