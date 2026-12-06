// Server only: Expo API routes (Neon serverless driver) and the `generate` Neon Function (pg pool).
// Relative imports so the Neon Function bundler resolves them without the `@/` alias.
import { and, count, eq, gte, sql } from 'drizzle-orm';
import type { PgDatabase } from 'drizzle-orm/pg-core';

import { DAILY_LIMIT, roomName, styleName } from './catalog';
import { designs } from './db/schema';
import { shareCardUrl, signedUrl } from './imagekit';
import { isS3Path, photoUrl } from './storage';

type Db = PgDatabase<any, any>;

// Counts reservations too. Call inside the transaction that locks the user row (see functions/generate.ts).
export async function remainingToday(db: Db, userId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(designs)
    .where(and(eq(designs.userId, userId), gte(designs.createdAt, sql`date_trunc('day', now(), 'UTC')`)));
  return Math.max(0, DAILY_LIMIT - n);
}

export async function toDesign(d: typeof designs.$inferSelect) {
  const resultPath = d.resultPath!; // callers only pass finished rows
  const [originalUrl, resultUrl] = await Promise.all([photoUrl(d.originalPath), photoUrl(resultPath)]);
  const onS3 = isS3Path(resultPath);
  return {
    id: d.id,
    roomType: d.roomType,
    style: d.style,
    createdAt: d.createdAt.toISOString(),
    originalUrl,
    resultUrl,
    hdUrl: onS3 ? null : signedUrl(resultPath, [{ aiUpscale: true }]),
    shareUrl: onS3 ? resultUrl : shareCardUrl(resultPath, d.originalPath, `${styleName(d.style)} · ${roomName(d.roomType)}`),
  };
}
