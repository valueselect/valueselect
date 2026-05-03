import cron from "node-cron";
import { config } from "./config.js";
import { log } from "./log.js";
import { runRedditCollector } from "./collectors/reddit/run.js";
import { runLabeler } from "./labeler/run.js";
import { runDailyDigest } from "./digest/daily.js";
import { runWeeklyDigest } from "./digest/weekly.js";

/**
 * In-process scheduler. Run with `npm run scheduler` and leave running.
 * For production, prefer system cron (Vercel Cron, GitHub Actions, etc.)
 * calling individual scripts so a crash does not take everything down.
 *
 * All schedules use the configured TZ (default America/Los_Angeles).
 */

function safeRun(name: string, fn: () => Promise<unknown>): () => void {
  return () => {
    log.info(`cron tick: ${name}`);
    fn().catch((err) => log.error(`cron job ${name} failed`, { err: err.message }));
  };
}

export function start(): void {
  const tz = config.tz;

  cron.schedule("0 */6 * * *", safeRun("reddit-collect", () => runRedditCollector()), { timezone: tz });
  cron.schedule("*/30 * * * *", safeRun("label", () => runLabeler()), { timezone: tz });
  // Daily digest at 5am Pacific Tue-Sun (Mon is reserved for weekly).
  cron.schedule("0 5 * * 2-6,0", safeRun("daily-digest", () => runDailyDigest()), { timezone: tz });
  // Weekly digest at 5am Pacific Monday.
  cron.schedule("0 5 * * 1", safeRun("weekly-digest", () => runWeeklyDigest()), { timezone: tz });

  log.info("scheduler started", { tz });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  start();
}
