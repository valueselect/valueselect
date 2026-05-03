import { recordFeedback } from "../db/feedback.js";
import { pool } from "../db/pool.js";
import { log } from "../log.js";
import { parseFeedbackNotes, parseFeedbackSubject } from "./parser.js";

/**
 * Process a single inbound email's subject + body.
 * Used by the IMAP poller AND by manual `pulse feedback file.eml` runs.
 */
export async function ingestFeedback(args: {
  subject: string;
  body: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const parsed = parseFeedbackSubject(args.subject);
  if (!parsed) return { ok: false, reason: "subject did not match feedback format" };
  const notes = parseFeedbackNotes(args.body);
  try {
    const id = await recordFeedback({
      signalId: parsed.signalId,
      rating: parsed.rating,
      notes,
    });
    log.info("feedback recorded", { id, signalId: parsed.signalId, rating: parsed.rating });
    return { ok: true };
  } catch (err) {
    log.error("feedback insert failed", { err: (err as Error).message });
    return { ok: false, reason: (err as Error).message };
  }
}

/**
 * STDIN path: pipe a raw email file in.
 *   cat reply.eml | npm run feedback:intake
 * Parses extremely loosely. Real IMAP polling lives in src/feedback/imap.ts (TODO).
 */
async function fromStdin(): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  const subjectMatch = raw.match(/^Subject:\s*(.+)$/im);
  const subject = subjectMatch?.[1]?.trim() ?? "";
  const bodyStart = raw.indexOf("\n\n");
  const body = bodyStart >= 0 ? raw.slice(bodyStart + 2) : "";
  const result = await ingestFeedback({ subject, body });
  if (!result.ok) {
    log.warn("feedback skipped", { reason: result.reason, subject });
    process.exit(2);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fromStdin()
    .then(() => pool.end())
    .catch((err) => {
      log.error("feedback intake failed", { err: err.message });
      process.exit(1);
    });
}
