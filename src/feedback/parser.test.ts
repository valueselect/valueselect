import test from "node:test";
import assert from "node:assert/strict";
import { parseFeedbackNotes, parseFeedbackSubject } from "./parser.js";

test("parses well-formed feedback subject", () => {
  const r = parseFeedbackSubject("[pulse-feedback] 42 good_idea");
  assert.deepEqual(r, { signalId: 42, rating: "good_idea" });
});

test("strips re: prefix", () => {
  const r = parseFeedbackSubject("Re: [pulse-feedback] 9 not_for_me");
  assert.deepEqual(r, { signalId: 9, rating: "not_for_me" });
});

test("strips fwd: prefix", () => {
  const r = parseFeedbackSubject("Fwd: [pulse-feedback] 1 made_it");
  assert.deepEqual(r, { signalId: 1, rating: "made_it" });
});

test("rejects unknown rating", () => {
  const r = parseFeedbackSubject("[pulse-feedback] 1 maybe");
  assert.equal(r, null);
});

test("rejects missing prefix", () => {
  const r = parseFeedbackSubject("Hi Max");
  assert.equal(r, null);
});

test("rejects negative signal id", () => {
  const r = parseFeedbackSubject("[pulse-feedback] -1 good_idea");
  assert.equal(r, null);
});

test("captures notes after sentinel", () => {
  const body =
    "Optional notes (added below this line will be saved):\n\n" +
    "Already shipped this in HF#7\n";
  const notes = parseFeedbackNotes(body);
  assert.equal(notes, "Already shipped this in HF#7");
});

test("notes returns undefined when blank", () => {
  const body =
    "Optional notes (added below this line will be saved):\n\n\n\n";
  const notes = parseFeedbackNotes(body);
  assert.equal(notes, undefined);
});

test("notes truncate at quoted reply", () => {
  const body =
    "Optional notes (added below this line will be saved):\n\n" +
    "Solid hook\n\n> previous email body\n> more quote\n";
  const notes = parseFeedbackNotes(body);
  assert.equal(notes, "Solid hook");
});
