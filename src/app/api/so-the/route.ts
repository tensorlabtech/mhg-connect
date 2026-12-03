import { count, eq, inArray, max } from "drizzle-orm";

import { db } from "@/db";
import { profiles, qrBatches, qrCodes, scanEvents } from "@/db/schema";
import { getPrintedCard, listPrintedTokens } from "@/features/qr/printed-cards";
import {
  DEFAULT_SHEET_SYNC_AUDIENCES,
  isSheetSyncEnabled,
  isValidSheetKey,
  parseList,
  parseSheetSyncEmails,
  toSheetRow,
  verifyGoogleIdToken,
} from "@/features/qr/sheet-sync";
import { runtimeEnv } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";

async function isAllowed(request: Request): Promise<boolean> {
  const key = runtimeEnv.sheetSyncKey;
  if (
    isSheetSyncEnabled(key) &&
    isValidSheetKey(request.headers.get("x-sheet-key"), key)
  ) {
    return true;
  }
  const bearer = request.headers.get("authorization")?.match(/^Bearer (.+)$/i);
  if (!bearer?.[1]) return false;
  const email = await verifyGoogleIdToken(
    bearer[1],
    parseSheetSyncEmails(runtimeEnv.sheetSyncEmails),
    parseList(runtimeEnv.sheetSyncAudiences, DEFAULT_SHEET_SYNC_AUDIENCES),
  );
  return email !== null;
}

/**
 * Trạng thái mọi thẻ đã in, cho Google Sheet sổ quản lý thẻ. Nhận ID token Google của chủ sổ
 * (Apps Script) hoặc khoá x-sheet-key (script trên máy).
 */
export async function GET(request: Request) {
  if (!(await isAllowed(request))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const tokens = listPrintedTokens();
  const codes = tokens.length
    ? await db
        .select({
          id: qrCodes.id,
          token: qrCodes.publicToken,
          status: qrCodes.status,
          activatedAt: qrCodes.activatedAt,
          batchName: qrBatches.name,
          batchSerial: qrCodes.batchSerial,
          profileName: profiles.name,
          profileStatus: profiles.status,
        })
        .from(qrCodes)
        .leftJoin(qrBatches, eq(qrBatches.id, qrCodes.batchId))
        .leftJoin(profiles, eq(profiles.id, qrCodes.activeProfileId))
        .where(inArray(qrCodes.publicToken, tokens))
    : [];

  const ids = codes.map((code) => code.id);
  const scans = ids.length
    ? await db
        .select({
          qrCodeId: scanEvents.qrCodeId,
          total: count(),
          last: max(scanEvents.createdAt),
        })
        .from(scanEvents)
        .where(inArray(scanEvents.qrCodeId, ids))
        .groupBy(scanEvents.qrCodeId)
    : [];

  const codeByToken = new Map(codes.map((code) => [code.token, code]));
  const scanById = new Map(scans.map((scan) => [scan.qrCodeId, scan]));

  const cards = tokens.map((token) => {
    const code = codeByToken.get(token);
    const scan = code ? scanById.get(code.id) : undefined;
    const printed = getPrintedCard(token);
    return toSheetRow({
      token,
      status: code?.status ?? null,
      activatedAt: code?.activatedAt ?? null,
      batchName: code?.batchName ?? null,
      batchSerial: code?.batchSerial ?? null,
      profileName: code?.profileName ?? null,
      profileStatus: code?.profileStatus ?? null,
      scanCount: scan?.total ?? 0,
      lastScanAt: scan?.last ? new Date(scan.last) : null,
      designName: printed?.designName ?? null,
      element: printed?.element ?? null,
    });
  });

  return Response.json(
    { capNhatLuc: new Date().toISOString(), soThe: cards.length, cards },
    { headers: { "cache-control": "no-store" } },
  );
}
