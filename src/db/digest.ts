import { withClient } from "./pool.js";
import type { ShowRecommendation } from "./types.js";

export interface DailyHotRow {
  signal_id: number;
  source: string;
  url: string | null;
  title: string | null;
  body: string | null;
  cluster_hint: string | null;
  engagement: Record<string, unknown>;
  captured_at: Date;
  is_pain_point: boolean;
  topic_cluster: string;
  format_fit: string;
  novelty_score: number;
  heat_velocity: number;
  voice_fit: number;
  saturation: number;
  composite_score: string;
  hook: string | null;
  sample_title: string | null;
  show_recommendation: ShowRecommendation;
  reasoning: string | null;
}

export async function refreshMaterializedViews(): Promise<void> {
  await withClient(async (c) => {
    await c.query(`REFRESH MATERIALIZED VIEW market_pulse.daily_hot`);
    await c.query(`REFRESH MATERIALIZED VIEW market_pulse.weekly_clusters`);
  });
}

/**
 * Daily Hot 5: max 2 per topic_cluster, dedupes hooks against the past 30 days.
 */
export async function selectDailyTop(limit = 5): Promise<DailyHotRow[]> {
  return withClient(async (c) => {
    const r = await c.query<DailyHotRow>(
      `WITH recent_hooks AS (
         SELECT LOWER(l.hook) AS hook_lower
         FROM market_pulse.market_signals s
         JOIN market_pulse.signal_labels l ON l.signal_id = s.id
         JOIN market_pulse.digest_log d ON s.id = ANY(d.signal_ids)
         WHERE d.delivered_at > NOW() - INTERVAL '30 days'
           AND d.digest_type = 'daily'
       ),
       ranked AS (
         SELECT
           dh.*,
           ROW_NUMBER() OVER (
             PARTITION BY dh.topic_cluster
             ORDER BY dh.composite_score DESC
           ) AS cluster_rank
         FROM market_pulse.daily_hot dh
         WHERE dh.composite_score > 25
           AND (dh.hook IS NULL OR LOWER(dh.hook) NOT IN (SELECT hook_lower FROM recent_hooks))
       )
       SELECT * FROM ranked
        WHERE cluster_rank <= 2
        ORDER BY composite_score DESC
        LIMIT $1`,
      [limit],
    );
    return r.rows;
  });
}

export async function selectWeeklyTop(limit = 25): Promise<DailyHotRow[]> {
  return withClient(async (c) => {
    const r = await c.query<DailyHotRow>(
      `SELECT
         s.id              AS signal_id,
         s.source,
         s.url,
         s.title,
         s.body,
         s.cluster_hint,
         s.engagement,
         s.captured_at,
         l.is_pain_point,
         l.topic_cluster,
         l.format_fit,
         l.novelty_score,
         l.heat_velocity,
         l.voice_fit,
         l.saturation,
         l.composite_score,
         l.hook,
         l.sample_title,
         l.show_recommendation,
         l.reasoning
       FROM market_pulse.market_signals s
       JOIN market_pulse.signal_labels l ON l.signal_id = s.id
       WHERE s.captured_at > NOW() - INTERVAL '7 days'
         AND l.is_pain_point = TRUE
         AND l.format_fit <> 'none'
       ORDER BY l.composite_score DESC
       LIMIT $1`,
      [limit],
    );
    return r.rows;
  });
}

export interface WeeklyClusterRow {
  topic_cluster: string;
  signal_count: number;
  avg_score: string;
  top_score: string;
  top_signal_ids: number[] | null;
}

export async function selectWeeklyClusters(): Promise<WeeklyClusterRow[]> {
  return withClient(async (c) => {
    const r = await c.query<WeeklyClusterRow>(
      `SELECT * FROM market_pulse.weekly_clusters`,
    );
    return r.rows;
  });
}

export async function recordDigestDelivery(args: {
  digestType: "daily" | "weekly" | "monthly";
  signalIds: number[];
  deliveryMethod: "email" | "dashboard" | "skill";
  body: string;
}): Promise<number> {
  return withClient(async (c) => {
    const r = await c.query<{ id: number }>(
      `INSERT INTO market_pulse.digest_log
         (digest_type, signal_ids, delivery_method, body)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [args.digestType, args.signalIds, args.deliveryMethod, args.body],
    );
    return r.rows[0]!.id;
  });
}
