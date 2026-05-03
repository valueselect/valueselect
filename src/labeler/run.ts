import { listUnlabeledSignals } from "../db/signals.js";
import { insertLabel, logApiCost, recordLabelFailure } from "../db/labels.js";
import { pool } from "../db/pool.js";
import { log } from "../log.js";
import { labelSignal, PROMPT_VERSION } from "./labeler.js";
import type { MarketSignal } from "../db/types.js";

const BATCH_SIZE = 100;
const CONCURRENCY = 5;
const DAILY_USD_CAP = 5; // hard cap; collector will queue overflow next run

async function runWithConcurrency<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;
  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor++;
      const item = items[idx]!;
      results[idx] = await worker(item);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => next()));
  return results;
}

async function todaysSpend(): Promise<number> {
  const { withClient } = await import("../db/pool.js");
  return withClient(async (c) => {
    const r = await c.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(usd_estimate), 0)::text AS total
         FROM market_pulse.api_cost_log
        WHERE occurred_at > NOW() - INTERVAL '24 hours'
          AND job = 'label'`,
    );
    return Number(r.rows[0]?.total ?? "0");
  });
}

async function processOne(signal: MarketSignal): Promise<{ ok: boolean; usd: number }> {
  try {
    const result = await labelSignal(signal);
    await insertLabel({
      signal_id: signal.id,
      is_pain_point: result.label.is_pain_point,
      topic_cluster: result.label.topic_cluster,
      format_fit: result.label.format_fit,
      novelty_score: result.label.novelty_score,
      heat_velocity: result.label.heat_velocity,
      voice_fit: result.label.voice_fit,
      saturation: result.label.saturation,
      hook: result.label.hook,
      sample_title: result.label.sample_title,
      show_recommendation: result.label.show_recommendation,
      adjacent_creators: result.label.adjacent_creators,
      reasoning: result.label.reasoning,
      model: result.model,
      prompt_version: PROMPT_VERSION,
    });
    await logApiCost({
      model: result.model,
      job: "label",
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      usdEstimate: result.usdEstimate,
    });
    return { ok: true, usd: result.usdEstimate };
  } catch (err) {
    log.warn("label failed", { signalId: signal.id, err: (err as Error).message });
    await recordLabelFailure(
      signal.id,
      "claude-haiku",
      PROMPT_VERSION,
      (err as Error).message,
      null,
    );
    return { ok: false, usd: 0 };
  }
}

export async function runLabeler(): Promise<{ processed: number; succeeded: number; usd: number }> {
  const spentToday = await todaysSpend();
  if (spentToday >= DAILY_USD_CAP) {
    log.warn("label daily cap reached, skipping run", { spentToday, cap: DAILY_USD_CAP });
    return { processed: 0, succeeded: 0, usd: 0 };
  }

  const signals = await listUnlabeledSignals(PROMPT_VERSION, BATCH_SIZE);
  if (signals.length === 0) {
    log.info("no unlabeled signals");
    return { processed: 0, succeeded: 0, usd: 0 };
  }

  log.info("labeling batch", { count: signals.length, prompt: PROMPT_VERSION });
  const results = await runWithConcurrency(signals, processOne, CONCURRENCY);
  const succeeded = results.filter((r) => r.ok).length;
  const usd = results.reduce((sum, r) => sum + r.usd, 0);
  log.info("labeling batch complete", {
    processed: signals.length,
    succeeded,
    usd: usd.toFixed(4),
  });
  return { processed: signals.length, succeeded, usd };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runLabeler()
    .then(() => pool.end())
    .catch((err) => {
      log.error("labeler run failed", { err: err.message });
      process.exit(1);
    });
}
