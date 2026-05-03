import { withClient } from "./db/pool.js";

export interface CostSummary {
  monthToDateUsd: number;
  last24hUsd: number;
  last7dUsd: number;
  byJob: Array<{ job: string; usd: number; calls: number }>;
}

export async function getCostSummary(): Promise<CostSummary> {
  return withClient(async (c) => {
    const mtd = await c.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(usd_estimate), 0)::text AS total
         FROM market_pulse.api_cost_log
        WHERE occurred_at >= DATE_TRUNC('month', NOW())`,
    );
    const last24h = await c.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(usd_estimate), 0)::text AS total
         FROM market_pulse.api_cost_log
        WHERE occurred_at > NOW() - INTERVAL '24 hours'`,
    );
    const last7d = await c.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(usd_estimate), 0)::text AS total
         FROM market_pulse.api_cost_log
        WHERE occurred_at > NOW() - INTERVAL '7 days'`,
    );
    const byJob = await c.query<{ job: string; total: string; calls: string }>(
      `SELECT job, SUM(usd_estimate)::text AS total, COUNT(*)::text AS calls
         FROM market_pulse.api_cost_log
        WHERE occurred_at >= DATE_TRUNC('month', NOW())
        GROUP BY job
        ORDER BY SUM(usd_estimate) DESC`,
    );
    return {
      monthToDateUsd: Number(mtd.rows[0]?.total ?? 0),
      last24hUsd: Number(last24h.rows[0]?.total ?? 0),
      last7dUsd: Number(last7d.rows[0]?.total ?? 0),
      byJob: byJob.rows.map((r) => ({
        job: r.job,
        usd: Number(r.total),
        calls: Number(r.calls),
      })),
    };
  });
}
