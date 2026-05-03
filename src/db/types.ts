export type SignalSource = "reddit" | "youtube" | "x" | "gtrends";

export interface MarketSignal {
  id: number;
  source: SignalSource;
  source_id: string;
  source_subtype: string | null;
  parent_source_id: string | null;
  url: string | null;
  title: string | null;
  body: string | null;
  author: string | null;
  cluster_hint: string | null;
  engagement: Record<string, unknown>;
  raw_metadata: Record<string, unknown>;
  captured_at: Date;
  source_created_at: Date | null;
}

export interface NewMarketSignal {
  source: SignalSource;
  source_id: string;
  source_subtype?: string | null;
  parent_source_id?: string | null;
  url?: string | null;
  title?: string | null;
  body?: string | null;
  author?: string | null;
  cluster_hint?: string | null;
  engagement?: Record<string, unknown>;
  raw_metadata?: Record<string, unknown>;
  source_created_at?: Date | null;
}

export type TopicCluster =
  | "theology"
  | "masculinity"
  | "music_industry"
  | "comedy"
  | "dnd"
  | "culture"
  | "other";

export type FormatFit =
  | "sketch"
  | "song"
  | "lore"
  | "video_essay"
  | "short"
  | "none";

export type ShowRecommendation =
  | "IWUS"
  | "VSW"
  | "HF"
  | "Lore"
  | "Single"
  | "Album"
  | null;

export interface SignalLabel {
  id: number;
  signal_id: number;
  is_pain_point: boolean;
  topic_cluster: TopicCluster;
  format_fit: FormatFit;
  novelty_score: number;
  heat_velocity: number;
  voice_fit: number;
  saturation: number;
  composite_score: string;
  hook: string | null;
  sample_title: string | null;
  show_recommendation: ShowRecommendation;
  adjacent_creators: { covered_by?: string[]; gap?: string } | null;
  reasoning: string | null;
  labeled_at: Date;
  model: string;
  prompt_version: string;
}

export interface NewSignalLabel {
  signal_id: number;
  is_pain_point: boolean;
  topic_cluster: TopicCluster;
  format_fit: FormatFit;
  novelty_score: number;
  heat_velocity: number;
  voice_fit: number;
  saturation: number;
  hook: string | null;
  sample_title: string | null;
  show_recommendation: ShowRecommendation;
  adjacent_creators: { covered_by?: string[]; gap?: string } | null;
  reasoning: string | null;
  model: string;
  prompt_version: string;
}

export type FeedbackRating =
  | "made_it"
  | "queued"
  | "good_idea"
  | "not_for_me"
  | "wrong_voice"
  | "already_done";
