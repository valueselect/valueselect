import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db/pool.js";
import { logApiCost } from "../db/labels.js";
import {
  recordDigestDelivery,
  refreshMaterializedViews,
  selectWeeklyClusters,
  selectWeeklyTop,
  type DailyHotRow,
} from "../db/digest.js";
import { sendDigestEmail } from "../mailer/transport.js";
import { renderWeeklyEmail } from "./render.js";
import { anthropic, estimateUsd } from "../labeler/anthropic.js";
import { config } from "../config.js";
import { log } from "../log.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function loadSynthesisPrompt(): Promise<string> {
  return readFile(
    join(__dirname, "..", "labeler", "prompts", "synthesis_v1.md"),
    "utf8",
  );
}

function rowsToContext(rows: DailyHotRow[]): string {
  return rows
    .map(
      (r, i) =>
        `${i + 1}. [${r.topic_cluster}/${r.format_fit}] score=${Number(r.composite_score).toFixed(1)}\n` +
        `   hook: ${r.hook ?? "(none)"}\n` +
        `   title: ${r.sample_title ?? "(none)"}\n` +
        `   why: ${r.reasoning ?? "(none)"}\n` +
        `   url: ${r.url ?? "(none)"}`,
    )
    .join("\n\n");
}

async function generateSynthesis(rows: DailyHotRow[]): Promise<{
  text: string;
  usd: number;
}> {
  const systemPrompt = await loadSynthesisPrompt();
  const model = config.anthropic.synthesisModel;
  const client = anthropic();
  const message = await client.messages.create({
    model,
    max_tokens: 1200,
    system: systemPrompt,
    messages: [{ role: "user", content: rowsToContext(rows) }],
  });
  const textBlock = message.content.find((c) => c.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("synthesis returned no text");
  }
  const usd = estimateUsd(model, message.usage.input_tokens, message.usage.output_tokens);
  await logApiCost({
    model,
    job: "weekly_synthesis",
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    usdEstimate: usd,
  });
  // hard rule: scrub em dashes
  return { text: textBlock.text.replace(/—/g, ", "), usd };
}

export async function runWeeklyDigest(): Promise<{ sent: boolean; topCount: number }> {
  await refreshMaterializedViews();
  const topRows = await selectWeeklyTop(25);
  const clusters = await selectWeeklyClusters();

  if (topRows.length === 0) {
    log.warn("weekly digest: no top rows, skipping");
    return { sent: false, topCount: 0 };
  }

  const synthesis = await generateSynthesis(topRows);
  const { subject, html, text } = renderWeeklyEmail({
    date: new Date(),
    synthesis: synthesis.text,
    topRows,
    clusters,
  });
  const messageId = await sendDigestEmail({ subject, html, text });
  await recordDigestDelivery({
    digestType: "weekly",
    signalIds: topRows.map((r) => r.signal_id),
    deliveryMethod: "email",
    body: text,
  });
  log.info("weekly digest sent", {
    messageId,
    topCount: topRows.length,
    synthesisUsd: synthesis.usd.toFixed(4),
  });
  return { sent: true, topCount: topRows.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runWeeklyDigest()
    .then(() => pool.end())
    .catch((err) => {
      log.error("weekly digest failed", { err: err.message });
      process.exit(1);
    });
}
