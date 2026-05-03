import type { Collector, CollectorContext } from "../types.js";
import { QUESTION_REGEX } from "../types.js";
import type { NewMarketSignal } from "../../db/types.js";
import { log } from "../../log.js";
import {
  getSubredditListing,
  getTopComments,
  type RedditPost,
  type RedditComment,
} from "./client.js";
import { SUBREDDITS } from "./subreddits.js";

const MIN_DISCUSSION_RATIO = 0.15;
const MIN_COMMENTS_FOR_MINING = 200;
const MAX_COMMENTS_PER_POST = 10;

/**
 * A Reddit post is worth ingesting if:
 *  - it is a self-post or a question-shaped link post
 *  - has a high comments-to-score ratio (signals discussion / pain)
 *  - OR title looks like an open question
 */
function shouldIngestPost(p: RedditPost): boolean {
  if (p.score < 5) return false;
  const isQuestion = QUESTION_REGEX.test(p.title);
  const ratio = p.score === 0 ? 0 : p.num_comments / p.score;
  if (p.is_self && (isQuestion || ratio > MIN_DISCUSSION_RATIO)) return true;
  if (isQuestion) return true;
  if (ratio > MIN_DISCUSSION_RATIO * 2) return true;
  return false;
}

function postToSignal(p: RedditPost, cluster: string): NewMarketSignal {
  return {
    source: "reddit",
    source_id: p.name,
    source_subtype: "post",
    url: `https://reddit.com${p.permalink}`,
    title: p.title,
    body: p.selftext || null,
    author: p.author,
    cluster_hint: cluster,
    engagement: {
      score: p.score,
      comments: p.num_comments,
      ratio: p.score > 0 ? p.num_comments / p.score : 0,
      flair: p.link_flair_text,
    },
    raw_metadata: {
      subreddit: p.subreddit,
      is_self: p.is_self,
      external_url: p.is_self ? null : p.url,
    },
    source_created_at: new Date(p.created_utc * 1000),
  };
}

function commentToSignal(c: RedditComment, parentName: string, cluster: string): NewMarketSignal {
  return {
    source: "reddit",
    source_id: c.name,
    source_subtype: "comment",
    parent_source_id: parentName,
    url: `https://reddit.com${c.permalink}`,
    title: null,
    body: c.body,
    author: c.author,
    cluster_hint: cluster,
    engagement: { score: c.score },
    raw_metadata: { link_id: c.link_id },
    source_created_at: new Date(c.created_utc * 1000),
  };
}

export class RedditCollector implements Collector {
  readonly name = "reddit";

  async *collect(ctx: CollectorContext): AsyncIterable<NewMarketSignal> {
    const seen = new Set<string>();
    let yielded = 0;
    const cap = ctx.maxItems ?? Number.POSITIVE_INFINITY;

    for (const sub of SUBREDDITS) {
      if (yielded >= cap) break;
      log.debug("reddit collect subreddit", { sub: sub.name });

      const buckets: Array<{ endpoint: "hot" | "rising" | "top"; limit: number; t?: "day" }> = [
        { endpoint: "hot", limit: 50 },
        { endpoint: "rising", limit: 25 },
        { endpoint: "top", limit: 25, t: "day" },
      ];

      const posts: RedditPost[] = [];
      for (const b of buckets) {
        try {
          const list = await getSubredditListing(sub.name, b.endpoint, { limit: b.limit, t: b.t });
          for (const p of list) {
            if (seen.has(p.name)) continue;
            seen.add(p.name);
            posts.push(p);
          }
        } catch (err) {
          log.warn("reddit listing failed", {
            sub: sub.name,
            endpoint: b.endpoint,
            err: (err as Error).message,
          });
        }
        await new Promise((r) => setTimeout(r, 600));
      }

      for (const p of posts) {
        if (yielded >= cap) break;
        if (!shouldIngestPost(p)) continue;
        yield postToSignal(p, sub.cluster);
        yielded += 1;

        if (p.num_comments >= MIN_COMMENTS_FOR_MINING) {
          try {
            const comments = await getTopComments(sub.name, p.id, MAX_COMMENTS_PER_POST);
            for (const c of comments) {
              if (yielded >= cap) break;
              if (seen.has(c.name)) continue;
              seen.add(c.name);
              if (!c.body || c.body.length < 40) continue;
              yield commentToSignal(c, p.name, sub.cluster);
              yielded += 1;
            }
          } catch (err) {
            log.warn("reddit comments failed", {
              sub: sub.name,
              postId: p.id,
              err: (err as Error).message,
            });
          }
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }

    log.info("reddit collect complete", { yielded });
  }
}
