import { config } from "../config.js";
import type { DailyHotRow, WeeklyClusterRow } from "../db/digest.js";
import type { FeedbackRating } from "../db/types.js";

const FEEDBACK_RATINGS: Array<{ rating: FeedbackRating; label: string }> = [
  { rating: "good_idea", label: "Good idea" },
  { rating: "made_it", label: "Already made" },
  { rating: "queued", label: "Queued" },
  { rating: "not_for_me", label: "Not for me" },
  { rating: "wrong_voice", label: "Wrong voice" },
  { rating: "already_done", label: "Already exists" },
];

/**
 * Build a mailto link that pre-fills a structured reply.
 * The intake job parses these by subject prefix.
 */
function feedbackMailto(signalId: number, rating: FeedbackRating): string {
  const subject = encodeURIComponent(`[pulse-feedback] ${signalId} ${rating}`);
  const body = encodeURIComponent(
    `Optional notes (added below this line will be saved):\n\n`,
  );
  return `mailto:${config.smtp.from}?subject=${subject}&body=${body}`;
}

function escapeHtml(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtScore(s: string | number): string {
  const n = typeof s === "string" ? Number(s) : s;
  return n.toFixed(1);
}

export function renderDailyEmail(args: {
  date: Date;
  rows: DailyHotRow[];
}): { subject: string; html: string; text: string } {
  const { date, rows } = args;
  const dateStr = date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: config.tz,
  });
  const dateShort = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: config.tz,
  });

  if (rows.length === 0) {
    const subject = `Pulse ${dateShort} . Quiet day`;
    const text =
      `Pulse for ${dateStr}\n\n` +
      `Quiet day. No top picks crossed the threshold. ` +
      `The collectors and labeler ran, the signal was thin.\n`;
    const html =
      `<p>Pulse for ${escapeHtml(dateStr)}</p>` +
      `<p>Quiet day. No top picks crossed the threshold. ` +
      `The collectors and labeler ran, the signal was thin.</p>`;
    return { subject, html, text };
  }

  const topHook = rows[0]?.hook ?? rows[0]?.title ?? "no hook";
  const subject = `Pulse ${dateShort} . ${topHook.slice(0, 50)}`;

  const textLines: string[] = [`Pulse for ${dateStr}`, "", "Today's top 5:", ""];
  const htmlParts: string[] = [
    `<p style="font-family: ui-sans-serif, system-ui; font-size: 14px;">Pulse for <strong>${escapeHtml(dateStr)}</strong></p>`,
    `<p style="font-family: ui-sans-serif, system-ui; font-size: 14px;">Today's top picks:</p>`,
  ];

  rows.forEach((row, idx) => {
    const n = idx + 1;
    const hook = row.hook ?? row.title ?? "(no hook)";
    const title = row.sample_title ?? "(no title)";
    const show = row.show_recommendation ?? "Single";
    const score = fmtScore(row.composite_score);
    const reasoning = row.reasoning ?? "";
    const sourceUrl = row.url ?? "";

    textLines.push(
      `${n}. ${hook}`,
      `   Title: ${title}`,
      `   Show: ${show}  .  Score: ${score}`,
      `   Why: ${reasoning}`,
      `   Source: ${sourceUrl}`,
      `   Feedback: reply with subject [pulse-feedback] ${row.signal_id} <rating>`,
      "",
    );

    const buttons = FEEDBACK_RATINGS.map(
      ({ rating, label }) =>
        `<a href="${feedbackMailto(row.signal_id, rating)}" style="display:inline-block;margin:2px 4px 2px 0;padding:4px 8px;border:1px solid #ccc;border-radius:4px;text-decoration:none;color:#333;font-size:12px;">${label}</a>`,
    ).join("");

    htmlParts.push(`
      <div style="font-family: ui-sans-serif, system-ui; font-size: 14px; padding: 12px 0; border-top: 1px solid #eee;">
        <div style="font-weight: 600;">${n}. ${escapeHtml(hook)}</div>
        <div style="margin-top: 4px;">Title: <em>${escapeHtml(title)}</em></div>
        <div style="margin-top: 4px; color: #666;">Show: ${escapeHtml(show)} . Score: ${score} . Cluster: ${escapeHtml(row.topic_cluster)}</div>
        <div style="margin-top: 4px; color: #444;">Why: ${escapeHtml(reasoning)}</div>
        <div style="margin-top: 4px;"><a href="${escapeHtml(sourceUrl)}" style="color: #0066cc;">${escapeHtml(sourceUrl)}</a></div>
        <div style="margin-top: 8px;">${buttons}</div>
      </div>
    `);
  });

  textLines.push("Reply to any of the above with your one-click rating to train the labeler.");

  return {
    subject,
    html: htmlParts.join(""),
    text: textLines.join("\n"),
  };
}

export function renderWeeklyEmail(args: {
  date: Date;
  synthesis: string;
  topRows: DailyHotRow[];
  clusters: WeeklyClusterRow[];
}): { subject: string; html: string; text: string } {
  const { date, synthesis, topRows, clusters } = args;
  const dateStr = date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: config.tz,
  });
  const dateShort = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: config.tz,
  });
  const subject = `Pulse weekly . ${dateShort}`;

  const text = [
    `Pulse weekly for ${dateStr}`,
    "",
    "STATE OF THE NICHE",
    synthesis,
    "",
    "TOP CLUSTERS THIS WEEK",
    ...clusters.map(
      (c) =>
        `  ${c.topic_cluster}: ${c.signal_count} signals . avg ${fmtScore(c.avg_score)} . top ${fmtScore(c.top_score)}`,
    ),
    "",
    "TOP SIGNALS",
    ...topRows.map(
      (r, i) =>
        `${i + 1}. [${r.topic_cluster}] ${r.hook ?? r.title}\n   ${r.url ?? ""}`,
    ),
  ].join("\n");

  const html = `
    <div style="font-family: ui-sans-serif, system-ui; font-size: 14px;">
      <p>Pulse weekly for <strong>${escapeHtml(dateStr)}</strong></p>
      <h3>State of the niche</h3>
      <div style="white-space: pre-wrap;">${escapeHtml(synthesis)}</div>
      <h3>Top clusters this week</h3>
      <ul>
        ${clusters
          .map(
            (c) =>
              `<li><strong>${escapeHtml(c.topic_cluster)}</strong>: ${c.signal_count} signals, avg ${fmtScore(c.avg_score)}, top ${fmtScore(c.top_score)}</li>`,
          )
          .join("")}
      </ul>
      <h3>Top signals</h3>
      <ol>
        ${topRows
          .map(
            (r) =>
              `<li><strong>[${escapeHtml(r.topic_cluster)}]</strong> ${escapeHtml(r.hook ?? r.title ?? "")} <a href="${escapeHtml(r.url ?? "")}">link</a></li>`,
          )
          .join("")}
      </ol>
    </div>
  `;

  return { subject, html, text };
}
