# Architecture

One Next.js App Router application owns rendering, Server Actions and Route Handlers. PostgreSQL is the source of truth; Drizzle schemas and migrations live in [`src/db/schema`](../src/db/schema) and [`drizzle`](../drizzle). Better Auth owns email/password authentication and sessions.

An account may own multiple QR codes and profiles. A QR references a published profile belonging to the same owner. Profiles resolve through `/q/[token]`; reset removes the QR assignment without deleting the profile. Published JSON snapshots and optimistic version checks protect profile reads and saves.

Admins create sticker batches at `/admin/batches`: every QR gets a random CSPRNG token and an activation code printed inside the packaging. Activation codes live in `qr_activation_codes` as peppered scrypt hashes only ([`activation-code.ts`](../src/features/qr/activation-code.ts)); the readable codes are returned once in the creating admin's response and cannot be shown again, only reissued for stickers that are still unactivated. Claiming such a QR requires the code; wrong attempts are counted under a row lock, every fifth failure locks the QR for 15 minutes up to 24 hours, and an admin can clear the counter. QR codes without a row in that table (hand-made ones) activate without a code as before. Batch helpers that take an `adminId` live in a non-action module so they are never exposed as endpoints.

Shared renderers serve profile editing, public display, card previews and printing. Enterprise membership controls optional company branding; this is not a complete multi-tenant authorization model.

[`src/lib/profile-media-storage.ts`](../src/lib/profile-media-storage.ts) owns B2 media, a legacy Blob fallback and an optional local development mode. Private local drafts require development and a loopback host and must not be deployed.

Server-side session/ownership checks protect mutation and administration. Dev catalogues are disabled in production unless explicitly enabled. Source and tests own the executable contracts.
