import { config } from "../../config.js";
import { log } from "../../log.js";

interface TokenCache {
  token: string;
  expiresAt: number;
}

let cached: TokenCache | null = null;

/**
 * Reddit script-type OAuth2: trade username/password for a bearer token.
 * Tokens last 1 hour. We refresh 60s before expiry.
 */
async function fetchToken(): Promise<TokenCache> {
  const { clientId, clientSecret, username, password, userAgent } = config.reddit;
  if (!clientId || !clientSecret || !username || !password) {
    throw new Error("Reddit credentials are not configured");
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "password",
    username,
    password,
  });
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "User-Agent": userAgent,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Reddit auth failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { access_token: string; expires_in: number };
  return {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
}

async function getToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  cached = await fetchToken();
  return cached.token;
}

export interface RedditPost {
  id: string;
  name: string; // fullname e.g. t3_abc
  subreddit: string;
  title: string;
  selftext: string;
  url: string;
  permalink: string;
  author: string;
  score: number;
  num_comments: number;
  created_utc: number;
  is_self: boolean;
  over_18: boolean;
  link_flair_text: string | null;
  stickied: boolean;
}

export interface RedditComment {
  id: string;
  name: string;
  body: string;
  author: string;
  score: number;
  created_utc: number;
  permalink: string;
  link_id: string;
}

interface RedditListing<T> {
  data: { children: Array<{ kind: string; data: T }> };
}

async function redditGet<T>(path: string): Promise<T> {
  const token = await getToken();
  const url = `https://oauth.reddit.com${path}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": config.reddit.userAgent,
    },
  });
  if (res.status === 429) {
    log.warn("reddit rate limited", { path });
    await new Promise((r) => setTimeout(r, 5_000));
    return redditGet(path);
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Reddit GET ${path} failed: ${res.status} ${text}`);
  }
  return (await res.json()) as T;
}

export async function getSubredditListing(
  subreddit: string,
  endpoint: "hot" | "rising" | "top",
  options: { limit?: number; t?: "hour" | "day" | "week" } = {},
): Promise<RedditPost[]> {
  const params = new URLSearchParams();
  params.set("limit", String(options.limit ?? 25));
  if (endpoint === "top" && options.t) params.set("t", options.t);
  const data = await redditGet<RedditListing<RedditPost>>(
    `/r/${subreddit}/${endpoint}?${params}`,
  );
  return data.data.children.map((c) => c.data).filter((p) => !p.stickied && !p.over_18);
}

export async function getTopComments(
  subreddit: string,
  postId: string,
  limit = 10,
): Promise<RedditComment[]> {
  const data = await redditGet<[unknown, RedditListing<RedditComment>]>(
    `/r/${subreddit}/comments/${postId}?limit=${limit}&sort=top&depth=1`,
  );
  const listing = data[1];
  return listing.data.children
    .filter((c) => c.kind === "t1")
    .map((c) => c.data)
    .filter((c) => c.author && c.author !== "[deleted]");
}
