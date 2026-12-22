import { describe, it, expect } from "vitest";
import { apply } from "../lib/stream";
import { pct, num, signed } from "../lib/format";
import en from "../messages/en.json";
import hi from "../messages/hi.json";
import { profile } from "../lib/schema";
import { fields } from "../lib/config";

describe("evidence stream", () => {
  const state = {
    id: "a",
    last_seq: 0,
    status: "queued",
    events: [],
    stages: [],
  };
  const ev = {
    seq: 1,
    schema_version: 1,
    trial_id: "a",
    payload: {},
    type: "trial.started",
  };
  it("ignores duplicate events", () => {
    const t = apply(state, ev);
    expect(t.status).toBe("running");
    expect(apply(t, ev)).toBe(t);
  });
  it("rejects gaps", () =>
    expect(() => apply(state, { ...ev, seq: 2 })).toThrow("snapshot_required"));
  it("rejects mismatched records", () =>
    expect(() => apply(state, { ...ev, trial_id: "b" })).toThrow());
});
it("uses Indian grouping and explicit missing values", () => {
  expect(num(512345)).toBe("5,12,345");
  expect(pct(null)).toBe("Unavailable");
  expect(signed(-0.12)).toBe("−0.120");
});
it("matches locale keys", () => {
  expect(Object.keys(en)).toEqual(Object.keys(hi));
  expect(Object.keys(en.errors)).toEqual(Object.keys(hi.errors));
});
it("respects input types", () => {
  const p = Object.fromEntries(fields.map((f) => [f.name, f.default]));
  expect(profile.safeParse(p).success).toBe(true);
  expect(profile.safeParse({ ...p, annual_income: 50000.2 }).success).toBe(
    false,
  );
});
