import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.length === 0) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

function optional(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  databaseUrl: required("DATABASE_URL"),

  anthropic: {
    apiKey: required("ANTHROPIC_API_KEY"),
    labelModel: optional("ANTHROPIC_LABEL_MODEL", "claude-haiku-4-5-20251001"),
    synthesisModel: optional("ANTHROPIC_SYNTHESIS_MODEL", "claude-opus-4-7"),
  },

  reddit: {
    clientId: optional("REDDIT_CLIENT_ID"),
    clientSecret: optional("REDDIT_CLIENT_SECRET"),
    username: optional("REDDIT_USERNAME"),
    password: optional("REDDIT_PASSWORD"),
    userAgent: optional("REDDIT_USER_AGENT", "vs-market-pulse/0.1"),
  },

  youtube: {
    apiKey: optional("YOUTUBE_API_KEY"),
  },

  smtp: {
    host: optional("SMTP_HOST", "mail.privateemail.com"),
    port: Number(optional("SMTP_PORT", "465")),
    secure: optional("SMTP_SECURE", "true") === "true",
    user: optional("SMTP_USER"),
    pass: optional("SMTP_PASS"),
    from: optional("DIGEST_FROM", "pulse@valueselect.net"),
    to: optional("DIGEST_TO"),
  },

  imap: {
    host: optional("IMAP_HOST", "mail.privateemail.com"),
    port: Number(optional("IMAP_PORT", "993")),
    user: optional("IMAP_USER"),
    pass: optional("IMAP_PASS"),
  },

  tz: optional("TZ", "America/Los_Angeles"),
  logLevel: optional("LOG_LEVEL", "info"),
} as const;

export type Config = typeof config;
