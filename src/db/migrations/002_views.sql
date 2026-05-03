-- Materialized views for digest aggregation.
-- Drop and recreate so changes apply cleanly during dev.

DROP MATERIALIZED VIEW IF EXISTS market_pulse.daily_hot;
CREATE MATERIALIZED VIEW market_pulse.daily_hot AS
SELECT
  s.id              AS signal_id,
  s.source,
  s.url,
  s.title,
  s.body,
  s.cluster_hint,
  s.engagement,
  s.captured_at,
  l.id              AS label_id,
  l.is_pain_point,
  l.topic_cluster,
  l.format_fit,
  l.novelty_score,
  l.heat_velocity,
  l.voice_fit,
  l.saturation,
  l.composite_score,
  l.hook,
  l.sample_title,
  l.show_recommendation,
  l.adjacent_creators,
  l.reasoning
FROM market_pulse.market_signals s
JOIN market_pulse.signal_labels l ON l.signal_id = s.id
WHERE s.captured_at > NOW() - INTERVAL '24 hours'
  AND l.is_pain_point = TRUE
  AND l.format_fit <> 'none'
ORDER BY l.composite_score DESC
LIMIT 50;

CREATE INDEX IF NOT EXISTS idx_daily_hot_score
  ON market_pulse.daily_hot (composite_score DESC);

DROP MATERIALIZED VIEW IF EXISTS market_pulse.weekly_clusters;
CREATE MATERIALIZED VIEW market_pulse.weekly_clusters AS
SELECT
  l.topic_cluster,
  COUNT(*)                              AS signal_count,
  AVG(l.composite_score)                AS avg_score,
  MAX(l.composite_score)                AS top_score,
  ARRAY_AGG(s.id ORDER BY l.composite_score DESC)
    FILTER (WHERE l.composite_score > 5) AS top_signal_ids
FROM market_pulse.market_signals s
JOIN market_pulse.signal_labels l ON l.signal_id = s.id
WHERE s.captured_at > NOW() - INTERVAL '7 days'
GROUP BY l.topic_cluster
ORDER BY avg_score DESC;
