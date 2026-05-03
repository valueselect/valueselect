import { z } from "zod";

export const TOPIC_CLUSTERS = [
  "theology",
  "masculinity",
  "music_industry",
  "comedy",
  "dnd",
  "culture",
  "other",
] as const;

export const FORMAT_FITS = [
  "sketch",
  "song",
  "lore",
  "video_essay",
  "short",
  "none",
] as const;

export const SHOW_RECS = ["IWUS", "VSW", "HF", "Lore", "Single", "Album"] as const;

export const labelSchema = z.object({
  is_pain_point: z.boolean(),
  topic_cluster: z.enum(TOPIC_CLUSTERS),
  format_fit: z.enum(FORMAT_FITS),
  novelty_score: z.number().int().min(1).max(10),
  heat_velocity: z.number().int().min(1).max(10),
  voice_fit: z.number().int().min(1).max(10),
  saturation: z.number().int().min(1).max(10),
  hook: z.string().nullable(),
  sample_title: z.string().nullable(),
  show_recommendation: z.enum(SHOW_RECS).nullable(),
  adjacent_creators: z
    .object({
      covered_by: z.array(z.string()).optional(),
      gap: z.string().optional(),
    })
    .nullable(),
  reasoning: z.string().nullable(),
});

export type ParsedLabel = z.infer<typeof labelSchema>;

const EM_DASH = /—/g;

function stripEmDashes(input: string | null): string | null {
  if (input === null) return null;
  return input.replace(EM_DASH, ", ");
}

/**
 * Parse a model JSON response into a validated label.
 * Tolerates code fences and surrounding whitespace.
 * Em dashes in any text field are scrubbed: hard rule from operator.
 */
export function parseLabel(raw: string): ParsedLabel {
  let text = raw.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error(`No JSON object found in response: ${raw.slice(0, 200)}`);
  }
  const json = text.slice(start, end + 1);
  const parsed = labelSchema.parse(JSON.parse(json));
  return {
    ...parsed,
    hook: stripEmDashes(parsed.hook),
    sample_title: stripEmDashes(parsed.sample_title),
    reasoning: stripEmDashes(parsed.reasoning),
  };
}
