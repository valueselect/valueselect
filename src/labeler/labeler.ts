import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { anthropic, estimateUsd } from "./anthropic.js";
import { parseLabel, type ParsedLabel } from "./schema.js";
import type { MarketSignal } from "../db/types.js";
import { config } from "../config.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const PROMPT_VERSION = "label_v1";

let cachedPrompt: string | null = null;
async function loadPrompt(): Promise<string> {
  if (cachedPrompt) return cachedPrompt;
  cachedPrompt = await readFile(join(__dirname, "prompts", "label_v1.md"), "utf8");
  return cachedPrompt;
}

function formatSignal(signal: MarketSignal): string {
  const parts: string[] = [
    `Source: ${signal.source} (${signal.source_subtype ?? "unknown"})`,
    `Cluster hint: ${signal.cluster_hint ?? "none"}`,
    `URL: ${signal.url ?? "none"}`,
  ];
  if (signal.engagement && Object.keys(signal.engagement).length > 0) {
    parts.push(`Engagement: ${JSON.stringify(signal.engagement)}`);
  }
  if (signal.title) parts.push(`Title: ${signal.title}`);
  if (signal.body) {
    const trimmed = signal.body.length > 4000 ? `${signal.body.slice(0, 4000)}...` : signal.body;
    parts.push(`Body:\n${trimmed}`);
  }
  return parts.join("\n");
}

export interface LabelResult {
  label: ParsedLabel;
  inputTokens: number;
  outputTokens: number;
  model: string;
  usdEstimate: number;
}

export async function labelSignal(signal: MarketSignal): Promise<LabelResult> {
  const systemPrompt = await loadPrompt();
  const model = config.anthropic.labelModel;
  const client = anthropic();

  const message = await client.messages.create({
    model,
    max_tokens: 700,
    system: systemPrompt,
    messages: [
      {
        role: "user",
        content: formatSignal(signal),
      },
    ],
  });

  const textBlock = message.content.find((c) => c.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Anthropic response had no text block");
  }
  const label = parseLabel(textBlock.text);
  const inputTokens = message.usage.input_tokens;
  const outputTokens = message.usage.output_tokens;

  return {
    label,
    inputTokens,
    outputTokens,
    model,
    usdEstimate: estimateUsd(model, inputTokens, outputTokens),
  };
}
