import type { NewMarketSignal } from "../db/types.js";

export interface CollectorContext {
  /** Hard cap on items returned by a single run, applied across all clusters. */
  maxItems?: number;
}

export interface Collector {
  readonly name: string;
  collect(ctx: CollectorContext): AsyncIterable<NewMarketSignal>;
}

export const QUESTION_REGEX =
  /^(why|how|what|where|when|does|is there|anyone else|am i|i wish|someone needs to|why doesn't|why is no one|why does no one|why has no one|has anyone)/i;
