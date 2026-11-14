import type { Metadata } from "next";
import Link from "next/link";

import { ProductPage, ProductPageIntro } from "@/components/product/product-page";
import { policies, POLICY_DATE } from "@/features/policies/policy-content";

export const metadata: Metadata = { title: "Điều khoản và chính sách" };

export default function PoliciesPage() {
  return (
    <ProductPage width="narrow">
      <ProductPageIntro
        description={`Cập nhật ngày ${POLICY_DATE.split("-").reverse().join("/")}.`}
        title="Điều khoản và chính sách"
      />
      <div className="grid gap-2">
        {policies.map((policy) => (
          <Link
            className="rounded-surface bg-card p-5 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
            href={`/chinh-sach/${policy.slug}`}
            key={policy.slug}
          >
            <p className="text-base font-medium">{policy.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {policy.summary}
            </p>
          </Link>
        ))}
      </div>
    </ProductPage>
  );
}
