import type { FeedbackRating } from "../db/types.js";

const VALID_RATINGS: ReadonlySet<FeedbackRating> = new Set([
  "made_it",
  "queued",
  "good_idea",
  "not_for_me",
  "wrong_voice",
  "already_done",
]);

/**
 * Parse a reply subject of the form `[pulse-feedback] {signalId} {rating}`.
 * Tolerates "Re:", "Fwd:" prefixes and surrounding whitespace.
 * Returns null if the subject does not look like a feedback reply.
 */
export function parseFeedbackSubject(
  subject: string,
): { signalId: number; rating: FeedbackRating } | null {
  const cleaned = subject
    .replace(/^(re|fwd?|fw):\s*/gi, "")
    .replace(/^(re|fwd?|fw):\s*/gi, "")
    .trim();
  const match = cleaned.match(/^\[pulse-feedback\]\s+(\d+)\s+([a-z_]+)/i);
  if (!match) return null;
  const signalId = Number.parseInt(match[1]!, 10);
  const rating = match[2]!.toLowerCase() as FeedbackRating;
  if (!Number.isFinite(signalId) || signalId <= 0) return null;
  if (!VALID_RATINGS.has(rating)) return null;
  return { signalId, rating };
}

/**
 * Extract notes from the email body. We expect operator notes to appear
 * after the prompt line we inserted into the mailto. Anything after the
 * sentinel is captured (trimmed, max 2000 chars).
 */
export function parseFeedbackNotes(body: string): string | undefined {
  if (!body) return undefined;
  const sentinel = "added below this line will be saved";
  const idx = body.toLowerCase().indexOf(sentinel);
  let notes = idx >= 0 ? body.slice(idx + sentinel.length) : body;
  notes = notes.replace(/^[^\n]*\n/, "").trim();
  notes = notes.split(/^On .* wrote:$/m)[0]!.trim();
  notes = notes.split(/^>.*$/m)[0]!.trim();
  if (!notes) return undefined;
  return notes.length > 2000 ? notes.slice(0, 2000) : notes;
}
