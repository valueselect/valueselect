import { withClient } from "./pool.js";
import type { FeedbackRating } from "./types.js";

export async function recordFeedback(args: {
  signalId: number;
  rating: FeedbackRating;
  notes?: string;
}): Promise<number> {
  return withClient(async (c) => {
    const r = await c.query<{ id: number }>(
      `INSERT INTO market_pulse.feedback (signal_id, rating, notes)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [args.signalId, args.rating, args.notes ?? null],
    );
    return r.rows[0]!.id;
  });
}
