"use server";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { userConsents } from "@/db/schema";
import { POLICY_DATE } from "@/features/policies/policy-content";
import { getSession } from "@/lib/session";

/** Ghi lại việc người vừa tạo tài khoản đã đánh dấu đồng ý điều khoản và chính sách. */
export async function recordRegistrationConsentAction() {
  const session = await getSession();
  if (!session) return;
  const [existing] = await db
    .select({ id: userConsents.id })
    .from(userConsents)
    .where(
      and(
        eq(userConsents.userId, session.user.id),
        eq(userConsents.kind, "register"),
      ),
    )
    .limit(1);
  if (existing) return;
  await db
    .insert(userConsents)
    .values({ kind: "register", policyDate: POLICY_DATE, userId: session.user.id });
}
