import { withClient } from "./pool.js";
import type { MarketSignal, NewMarketSignal } from "./types.js";

export interface UpsertResult {
  inserted: number;
  skipped: number;
  ids: number[];
}

export async function upsertSignals(rows: NewMarketSignal[]): Promise<UpsertResult> {
  if (rows.length === 0) return { inserted: 0, skipped: 0, ids: [] };

  return withClient(async (c) => {
    const ids: number[] = [];
    let inserted = 0;
    let skipped = 0;

    for (const r of rows) {
      const result = await c.query<{ id: number; xmax: string }>(
        `INSERT INTO market_pulse.market_signals
          (source, source_id, source_subtype, parent_source_id, url, title, body,
           author, cluster_hint, engagement, raw_metadata, source_created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (source, source_id) DO NOTHING
         RETURNING id, xmax::text`,
        [
          r.source,
          r.source_id,
          r.source_subtype ?? null,
          r.parent_source_id ?? null,
          r.url ?? null,
          r.title ?? null,
          r.body ?? null,
          r.author ?? null,
          r.cluster_hint ?? null,
          JSON.stringify(r.engagement ?? {}),
          JSON.stringify(r.raw_metadata ?? {}),
          r.source_created_at ?? null,
        ],
      );
      if (result.rows.length > 0) {
        ids.push(result.rows[0]!.id);
        inserted += 1;
      } else {
        skipped += 1;
      }
    }

    return { inserted, skipped, ids };
  });
}

export async function listUnlabeledSignals(
  promptVersion: string,
  limit = 100,
): Promise<MarketSignal[]> {
  return withClient(async (c) => {
    const r = await c.query<MarketSignal>(
      `SELECT s.*
         FROM market_pulse.market_signals s
         LEFT JOIN market_pulse.signal_labels l
           ON l.signal_id = s.id AND l.prompt_version = $1
        WHERE l.id IS NULL
        ORDER BY s.captured_at DESC
        LIMIT $2`,
      [promptVersion, limit],
    );
    return r.rows;
  });
}

export async function getSignalById(id: number): Promise<MarketSignal | null> {
  return withClient(async (c) => {
    const r = await c.query<MarketSignal>(
      `SELECT * FROM market_pulse.market_signals WHERE id = $1`,
      [id],
    );
    return r.rows[0] ?? null;
  });
}
