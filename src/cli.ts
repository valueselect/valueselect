import { pool } from "./db/pool.js";
import { migrate } from "./db/migrate.js";
import { runRedditCollector } from "./collectors/reddit/run.js";
import { runLabeler } from "./labeler/run.js";
import { runDailyDigest } from "./digest/daily.js";
import { runWeeklyDigest } from "./digest/weekly.js";
import { getCostSummary } from "./cost.js";
import { start as startScheduler } from "./scheduler.js";
import { log } from "./log.js";

const COMMANDS: Record<string, () => Promise<unknown> | unknown> = {
  migrate,
  "collect:reddit": () => runRedditCollector(),
  label: runLabeler,
  "digest:daily": runDailyDigest,
  "digest:weekly": runWeeklyDigest,
  cost: async () => {
    const s = await getCostSummary();
    console.log(JSON.stringify(s, null, 2));
  },
  scheduler: () => {
    startScheduler();
    return new Promise(() => {});
  },
  help: async () => {
    console.log("Commands: " + Object.keys(COMMANDS).join(", "));
  },
};

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? "help";
  const handler = COMMANDS[cmd];
  if (!handler) {
    log.error("unknown command", { cmd });
    console.log("Commands: " + Object.keys(COMMANDS).join(", "));
    process.exit(2);
  }
  try {
    await handler();
  } catch (err) {
    log.error("command failed", { cmd, err: (err as Error).message });
    process.exit(1);
  } finally {
    if (cmd !== "scheduler") {
      await pool.end();
    }
  }
}

main();
