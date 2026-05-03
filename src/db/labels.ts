import { withClient } from "./pool.js";
import type { NewSignalLabel } from "./types.js";

export async function insertLabel(label: NewSignalLabel): Promise<number> {
  return withClient(async (c) => {
    const r = await c.query<{ id: number }>(
      `INSERT INTO market_pulse.signal_labels
        (signal_id, is_pain_point, topic_cluster, format_fit,
         novelty_score, heat_velocity, voice_fit, saturation,
         hook, sample_title, show_recommendation, adjacent_creators,
         reasoning, model, prompt_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (signal_id, prompt_version) DO UPDATE SET
         is_pain_point = EXCLUDED.is_pain_point,
         topic_cluster = EXCLUDED.topic_cluster,
         format_fit = EXCLUDED.format_fit,
         novelty_score = EXCLUDED.novelty_score,
         heat_velocity = EXCLUDED.heat_velocity,
         voice_fit = EXCLUDED.voice_fit,
         saturation = EXCLUDED.saturation,
         hook = EXCLUDED.hook,
         sample_title = EXCLUDED.sample_title,
         show_recommendation = EXCLUDED.show_recommendation,
         adjacent_creators = EXCLUDED.adjacent_creators,
         reasoning = EXCLUDED.reasoning,
         model = EXCLUDED.model,
         labeled_at = NOW()
       RETURNING id`,
      [
        label.signal_id,
        label.is_pain_point,
        label.topic_cluster,
        label.format_fit,
        label.novelty_score,
        label.heat_velocity,
        label.voice_fit,
        label.saturation,
        label.hook,
        label.sample_title,
        label.show_recommendation,
        label.adjacent_creators ? JSON.stringify(label.adjacent_creators) : null,
        label.reasoning,
        label.model,
        label.prompt_version,
      ],
    );
    return r.rows[0]!.id;
  });
}

export async function recordLabelFailure(
  signalId: number,
  model: string,
  promptVersion: string,
  error: string,
  rawOutput: string | null,
): Promise<void> {
  await withClient(async (c) => {
    await c.query(
      `INSERT INTO market_pulse.label_failures
         (signal_id, model, prompt_version, error, raw_output)
       VALUES ($1, $2, $3, $4, $5)`,
      [signalId, model, promptVersion, error, rawOutput],
    );
  });
}

export async function logApiCost(args: {
  model: string;
  job: string;
  inputTokens: number;
  outputTokens: number;
  usdEstimate: number;
}): Promise<void> {
  await withClient(async (c) => {
    await c.query(
      `INSERT INTO market_pulse.api_cost_log
        (model, job, input_tokens, output_tokens, usd_estimate)
       VALUES ($1, $2, $3, $4, $5)`,
      [args.model, args.job, args.inputTokens, args.outputTokens, args.usdEstimate],
    );
  });
}
