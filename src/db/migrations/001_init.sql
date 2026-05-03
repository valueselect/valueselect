-- VS Market Pulse: initial schema
-- Idempotent: every statement is safe to re-run.

CREATE SCHEMA IF NOT EXISTS market_pulse;

CREATE TABLE IF NOT EXISTS market_pulse.market_signals (
  id                BIGSERIAL PRIMARY KEY,
  source            TEXT NOT NULL CHECK (source IN ('reddit', 'youtube', 'x', 'gtrends')),
  source_id         TEXT NOT NULL,
  source_subtype    TEXT,
  parent_source_id  TEXT,
  url               TEXT,
  title             TEXT,
  body              TEXT,
  author            TEXT,
  cluster_hint      TEXT,
  engagement        JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  captured_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_created_at TIMESTAMPTZ,
  UNIQUE (source, source_id)
);

CREATE INDEX IF NOT EXISTS idx_signals_captured
  ON market_pulse.market_signals (captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_signals_source
  ON market_pulse.market_signals (source, source_subtype);
CREATE INDEX IF NOT EXISTS idx_signals_cluster
  ON market_pulse.market_signals (cluster_hint);

CREATE TABLE IF NOT EXISTS market_pulse.signal_labels (
  id                  BIGSERIAL PRIMARY KEY,
  signal_id           BIGINT NOT NULL REFERENCES market_pulse.market_signals(id) ON DELETE CASCADE,
  is_pain_point       BOOLEAN NOT NULL,
  topic_cluster       TEXT NOT NULL,
  format_fit          TEXT NOT NULL,
  novelty_score       INT NOT NULL CHECK (novelty_score BETWEEN 1 AND 10),
  heat_velocity       INT NOT NULL CHECK (heat_velocity BETWEEN 1 AND 10),
  voice_fit           INT NOT NULL CHECK (voice_fit BETWEEN 1 AND 10),
  saturation          INT NOT NULL CHECK (saturation BETWEEN 1 AND 10),
  composite_score     NUMERIC GENERATED ALWAYS AS
    (novelty_score * voice_fit * (11 - saturation) * heat_velocity / 100.0) STORED,
  hook                TEXT,
  sample_title        TEXT,
  show_recommendation TEXT,
  adjacent_creators   JSONB,
  reasoning           TEXT,
  labeled_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  model               TEXT NOT NULL,
  prompt_version      TEXT NOT NULL,
  UNIQUE (signal_id, prompt_version)
);

CREATE INDEX IF NOT EXISTS idx_labels_composite
  ON market_pulse.signal_labels (composite_score DESC);
CREATE INDEX IF NOT EXISTS idx_labels_cluster
  ON market_pulse.signal_labels (topic_cluster);
CREATE INDEX IF NOT EXISTS idx_labels_format
  ON market_pulse.signal_labels (format_fit);

CREATE TABLE IF NOT EXISTS market_pulse.label_failures (
  id          BIGSERIAL PRIMARY KEY,
  signal_id   BIGINT NOT NULL REFERENCES market_pulse.market_signals(id) ON DELETE CASCADE,
  model       TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  error       TEXT NOT NULL,
  raw_output  TEXT,
  attempt     INT NOT NULL DEFAULT 1,
  failed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_label_failures_signal
  ON market_pulse.label_failures (signal_id);

CREATE TABLE IF NOT EXISTS market_pulse.digest_log (
  id              BIGSERIAL PRIMARY KEY,
  digest_type     TEXT NOT NULL CHECK (digest_type IN ('daily', 'weekly', 'monthly')),
  signal_ids      BIGINT[] NOT NULL,
  delivered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivery_method TEXT NOT NULL,
  body            TEXT
);

CREATE INDEX IF NOT EXISTS idx_digest_type_date
  ON market_pulse.digest_log (digest_type, delivered_at DESC);

CREATE TABLE IF NOT EXISTS market_pulse.feedback (
  id        BIGSERIAL PRIMARY KEY,
  signal_id BIGINT NOT NULL REFERENCES market_pulse.market_signals(id) ON DELETE CASCADE,
  rating    TEXT NOT NULL CHECK (rating IN ('made_it', 'queued', 'good_idea', 'not_for_me', 'wrong_voice', 'already_done')),
  notes     TEXT,
  rated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_signal
  ON market_pulse.feedback (signal_id);

CREATE TABLE IF NOT EXISTS market_pulse.api_cost_log (
  id          BIGSERIAL PRIMARY KEY,
  model       TEXT NOT NULL,
  job         TEXT NOT NULL,
  input_tokens  INT NOT NULL,
  output_tokens INT NOT NULL,
  usd_estimate  NUMERIC(10, 5) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cost_log_occurred
  ON market_pulse.api_cost_log (occurred_at DESC);
