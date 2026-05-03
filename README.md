# VS Market Pulse

Phase 1 build of the Value Select Market Pulse engine: signal collection from
Reddit, Anthropic-API labeling against the channel's voice, and a daily 5am
email digest of the top 5 ranked content opportunities.

This is the standalone collector, labeler, and delivery service. The Next.js
`/pulse` dashboard and the `vs-market-pulse` Claude skill arrive in Phase 2 and
Phase 3 respectively, after the labeler has been tuned against real operator
feedback.

## Layout

```
src/
  config.ts                  loads .env, exposes typed config
  log.ts                     JSON logger
  db/
    pool.ts                  pg pool + withClient helper
    migrate.ts               idempotent migration runner
    migrations/*.sql         schema + materialized views
    signals.ts               upsertSignals, listUnlabeledSignals
    labels.ts                insertLabel, recordLabelFailure, logApiCost
    digest.ts                selectDailyTop, selectWeeklyTop, recordDigestDelivery
    feedback.ts              recordFeedback
    types.ts                 shared TS types
  collectors/
    types.ts                 Collector adapter interface
    reddit/
      client.ts              OAuth2 client (script-type app, fetch-based)
      collector.ts           subreddit + comment ingestion
      subreddits.ts          watch list with cluster tags
      run.ts                 batch upsert entrypoint
  labeler/
    prompts/label_v1.md      versioned labeling system prompt
    prompts/synthesis_v1.md  weekly Opus memo prompt
    anthropic.ts             SDK client + USD pricing table
    schema.ts                zod validation + em-dash scrub
    labeler.ts               labelSignal()
    run.ts                   batch with concurrency 5 and daily $ cap
  digest/
    render.ts                daily + weekly email templates (HTML + text)
    daily.ts                 5am cron job
    weekly.ts                Monday cron job (Opus synthesis)
  feedback/
    parser.ts                subject + body parser for [pulse-feedback] replies
    intake.ts                stdin runner (pipe an .eml in) + ingestFeedback()
  mailer/transport.ts        nodemailer wrapper using the configured SMTP
  cost.ts                    monthly / 24h / 7d Anthropic spend
  scheduler.ts               in-process cron wiring
  cli.ts                     `npm start <command>`
```

## Environment

Copy `.env.example` to `.env` and fill in:

- `DATABASE_URL` (Postgres, e.g. Supabase or Neon connection string)
- `ANTHROPIC_API_KEY`
- `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME`, `REDDIT_PASSWORD`
  (script-type app at https://www.reddit.com/prefs/apps)
- SMTP creds for `pulse@valueselect.net` (Namecheap Private Email)
- `DIGEST_TO` (where the digest goes)

## First-run sequence

```bash
npm install
npm run migrate              # creates schema, tables, materialized views
npm run collect:reddit       # ~5 min, populates market_signals
npm run label                # labels up to 100 signals at concurrency 5
npm run digest:daily         # refreshes views, sends email, records delivery
```

## Scheduling

Recommended: deploy `npm run scheduler` on a long-running host (Mac via launchd
or pm2, Railway, Fly.io). The schedule is:

- `0 */6 * * *` - Reddit collect
- `*/30 * * * *` - Labeler
- `0 5 * * 2-6,0` - Daily digest (Tue through Sun, 5am Pacific)
- `0 5 * * 1` - Weekly digest (Monday, 5am Pacific)

If the host is unreliable, prefer system cron or a managed cron service calling
the underlying scripts directly. Each script is independent and crash-safe.

## Feedback loop

Every email row carries six mailto buttons. Each opens the operator's mail
client with a pre-filled subject of the form:

```
[pulse-feedback] {signalId} {rating}
```

Where `rating` is one of `made_it`, `queued`, `good_idea`, `not_for_me`,
`wrong_voice`, `already_done`. Reply send writes a row to `feedback`.

Two intake paths:

1. **STDIN**: `cat reply.eml | npm run feedback:intake`. Fine for manual testing.
2. **IMAP poller** (deferred): planned `src/feedback/imap.ts` polls
   `IMAP_HOST` every 10 minutes, parses INBOX for matching subjects, and calls
   `ingestFeedback()`. Until then, drop replies into the operator's local mbox
   and process via STDIN.

## Cost monitoring

```bash
npm start cost
```

Emits month-to-date, last-24h, and last-7d Anthropic spend, plus a per-job
breakdown.

The labeler enforces a hard $5/24h cap. If exceeded, the labeler skips the run
and waits for the next slot. Bump `DAILY_USD_CAP` in `src/labeler/run.ts` if
the volume justifies it.

## Test plan

### Smoke

```bash
npm run typecheck            # strict TS, must pass
npm test                     # unit tests for parsers (no network/db needed)
```

### Phase 1 acceptance

After 5 days of operation, all of the following must hold:

1. `SELECT COUNT(*) FROM market_pulse.market_signals` is growing 4x daily
   (every-6-hour collection across 30+ subreddits).
2. `SELECT COUNT(*) FROM market_pulse.signal_labels WHERE prompt_version = 'label_v1'`
   is at least 90% of the signal count (some failures expected, tracked in
   `label_failures`).
3. `digest_log` has at least 5 daily entries.
4. At least one `feedback` row exists (operator clicked a button).
5. `npm start cost` reports under $1.50/day.

### Manual checks

| What | How |
|---|---|
| Reddit OAuth works | `npm run collect:reddit` returns inserted > 0 |
| Labels are valid JSON | No rows in `label_failures` for parsing errors |
| Email arrives 5am | Check inbox; check `digest_log.delivered_at` |
| Feedback writes | Click a button, send the reply, run intake, check `feedback` table |
| Em dashes are scrubbed | `SELECT * FROM signal_labels WHERE hook LIKE '%—%' OR reasoning LIKE '%—%'` returns 0 |
| Dedupe works | Same hook should not appear in two daily digests within 30 days |

## What is deliberately deferred

| Item | When |
|---|---|
| YouTube collector | Phase 2 (Week 2) |
| Next.js `/pulse` dashboard | Phase 2 (Week 2) |
| IMAP polling for feedback intake | Phase 2 |
| Vector-embedding dedupe (cosine similarity) | Phase 3 if Levenshtein dedupe causes duplicate fatigue |
| `vs-market-pulse` Claude skill | Phase 3 (Week 3), after labeler is tuned |
| X / Twitter collector | Phase 4, only if Reddit + YouTube prove insufficient |
| Google Trends collector | Phase 4, optional |
| Monthly digest job | Phase 3, simple Opus call against `weekly_clusters` rollup |

## Open questions for the operator

These are the questions §13 of the dossier asked. Decisions land here:

1. **Hosting**: Mac via launchd (free, single point of failure) vs Railway /
   Fly.io ($5-20/mo, more reliable). Recommendation: Railway.
2. **Postgres host**: Supabase, Neon, Railway. Whatever VS Outreach uses.
3. **HTML vs plain text emails**: Currently both. HTML with plain-text fallback.
4. **Slack / Discord / iMessage delivery**: deferred, easy to add a second
   transport behind `mailer/transport.ts`.

## Style rules

- No em dashes anywhere in code, comments, prompts, or generated copy. The
  `parseLabel()` validator scrubs them automatically; the synthesis job does
  the same to Opus output.
- Lore-forward voice in operator-facing copy. Errors should sound like Max
  wrote them.
- Markdown over Word for any internal docs.
