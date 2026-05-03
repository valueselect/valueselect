import test from "node:test";
import assert from "node:assert/strict";
import { parseLabel } from "./schema.js";

const SAMPLE = JSON.stringify({
  is_pain_point: true,
  topic_cluster: "theology",
  format_fit: "sketch",
  novelty_score: 8,
  heat_velocity: 6,
  voice_fit: 9,
  saturation: 3,
  hook: "What if confession ran like a DMV branch",
  sample_title: "How Confession Actually Feels",
  show_recommendation: "IWUS",
  adjacent_creators: { covered_by: ["Bishop Barron"], gap: "no comedic angle" },
  reasoning: "Strong pain point. No sketch coverage.",
});

test("parses raw JSON", () => {
  const r = parseLabel(SAMPLE);
  assert.equal(r.is_pain_point, true);
  assert.equal(r.topic_cluster, "theology");
});

test("parses JSON inside ```json fence", () => {
  const r = parseLabel("```json\n" + SAMPLE + "\n```");
  assert.equal(r.format_fit, "sketch");
});

test("parses JSON with preamble text", () => {
  const r = parseLabel("Here is the label:\n" + SAMPLE);
  assert.equal(r.show_recommendation, "IWUS");
});

test("rejects out-of-range scores", () => {
  const bad = JSON.stringify({
    ...JSON.parse(SAMPLE),
    novelty_score: 11,
  });
  assert.throws(() => parseLabel(bad));
});

test("rejects unknown topic cluster", () => {
  const bad = JSON.stringify({
    ...JSON.parse(SAMPLE),
    topic_cluster: "politics",
  });
  assert.throws(() => parseLabel(bad));
});

test("scrubs em dashes from hook and reasoning", () => {
  const withDashes = JSON.stringify({
    ...JSON.parse(SAMPLE),
    hook: "Confession—but at the DMV",
    reasoning: "Strong angle—no one has done it.",
  });
  const r = parseLabel(withDashes);
  assert.ok(!r.hook?.includes("—"));
  assert.ok(!r.reasoning?.includes("—"));
});
