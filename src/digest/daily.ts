import { pool } from "../db/pool.js";
import {
  recordDigestDelivery,
  refreshMaterializedViews,
  selectDailyTop,
} from "../db/digest.js";
import { sendDigestEmail } from "../mailer/transport.js";
import { renderDailyEmail } from "./render.js";
import { log } from "../log.js";

export async function runDailyDigest(): Promise<{ sent: boolean; rowCount: number }> {
  await refreshMaterializedViews();
  const rows = await selectDailyTop(5);
  const { subject, html, text } = renderDailyEmail({ date: new Date(), rows });
  const messageId = await sendDigestEmail({ subject, html, text });
  await recordDigestDelivery({
    digestType: "daily",
    signalIds: rows.map((r) => r.signal_id),
    deliveryMethod: "email",
    body: text,
  });
  log.info("daily digest sent", { messageId, rowCount: rows.length });
  return { sent: true, rowCount: rows.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runDailyDigest()
    .then(() => pool.end())
    .catch((err) => {
      log.error("daily digest failed", { err: err.message });
      process.exit(1);
    });
}
