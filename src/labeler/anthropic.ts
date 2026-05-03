import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";

let cached: Anthropic | null = null;

export function anthropic(): Anthropic {
  if (cached) return cached;
  cached = new Anthropic({ apiKey: config.anthropic.apiKey });
  return cached;
}

/**
 * USD per million tokens.
 * Source: Anthropic published pricing as of project start. Update as needed.
 */
export const PRICING: Record<string, { input: number; output: number }> = {
  "claude-haiku-4-5-20251001": { input: 1.0, output: 5.0 },
  "claude-opus-4-7": { input: 15.0, output: 75.0 },
};

export function estimateUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICING[model] ?? { input: 1.0, output: 5.0 };
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}
