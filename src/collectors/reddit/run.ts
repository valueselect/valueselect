import { upsertSignals } from "../../db/signals.js";
import { pool } from "../../db/pool.js";
import { log } from "../../log.js";
import { RedditCollector } from "./collector.js";
import type { NewMarketSignal } from "../../db/types.js";

const BATCH_SIZE = 25;
const DEFAULT_CAP = 1500;

export async function runRedditCollector(maxItems = DEFAULT_CAP): Promise<{
  collected: number;
  inserted: number;
  skipped: number;
}> {
  const collector = new RedditCollector();
  const buffer: NewMarketSignal[] = [];
  let collected = 0;
  let inserted = 0;
  let skipped = 0;

  for await (const signal of collector.collect({ maxItems })) {
    buffer.push(signal);
    collected += 1;
    if (buffer.length >= BATCH_SIZE) {
      const result = await upsertSignals(buffer.splice(0));
      inserted += result.inserted;
      skipped += result.skipped;
    }
  }
  if (buffer.length > 0) {
    const result = await upsertSignals(buffer);
    inserted += result.inserted;
    skipped += result.skipped;
  }

  log.info("reddit run complete", { collected, inserted, skipped });
  return { collected, inserted, skipped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runRedditCollector()
    .then(() => pool.end())
    .catch((err) => {
      log.error("reddit run failed", { err: err.message });
      process.exit(1);
    });
}
