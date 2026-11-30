import test from "node:test";
import assert from "node:assert/strict";
import { clean, report } from "../lib/usage.js";
import { usage } from "../lib/api.js";

const row = {
  date: "2026-10-01",
  service: "search",
  region: "eu-west-1",
  requests: 100,
  errors: 1,
  p95_ms: 150,
  cost_usd: 3.27,
};
const view = (rows, query = "") =>
  report(clean(rows), new URLSearchParams(query));

test("canonicalizes before deduplication, quarantines every conflicting variant, preserves input", () => {
  const mixed = { ...row, service: "Search" };
  const raw = [
    row,
    mixed,
    { ...row, requests: 110 },
    { ...row, service: "auth" },
  ];
  const { rows, issues } = clean(raw);
  assert.deepEqual(rows, [raw.at(-1)]);
  assert.deepEqual(
    issues.map((i) => i.kind),
    ["Name normalized", "Duplicate removed", "Conflict excluded"],
  );
  assert.equal(mixed.service, "Search");
  assert.deepEqual(clean(raw.toReversed()).rows, rows);
});

test("weighted rates and partial spend preserve valid metrics and real zeros", () => {
  const data = view([
    row,
    {
      ...row,
      date: "2026-10-02",
      requests: 900,
      errors: 0,
      cost_usd: -1,
      p95_ms: null,
    },
  ]);
  assert.equal(data.summary.errorRate, 0.1);
  assert.equal(data.summary.cost, 3.27);
  assert.equal(data.summary.costs, 1);
  assert.equal(data.daily[1].cost, null);
  assert.equal(data.daily[1].peak, null);
  const emptyTraffic = view([
    { ...row, requests: 0, errors: 0, cost_usd: 0 },
  ]).summary;
  assert.equal(emptyTraffic.errorRate, null);
  assert.equal(emptyTraffic.cost, 0);
});

const api = (q = "") => usage(new Request("http://local/api/usage?" + q));
test("fixture reconciles from 241 source records to 238 usable records", async () => {
  const d = await api().json();
  assert.equal(d.sourceCount, 241);
  assert.equal(d.summary.count, 238);
  assert.equal(d.summary.requests, 44133921);
  assert.equal(d.summary.errors, 167073);
  assert.equal(d.summary.cost, 16616.27);
  assert.equal(d.summary.costs, 237);
  assert.equal(d.signal.service, "search");
  assert.equal(d.signal.beforeRequests, 1605568);
  assert.equal(d.signal.afterRequests, 1564182);
  assert.equal(d.signal.beforeErrors, 13495);
  assert.equal(d.signal.errors, 42156);
  assert.equal(d.signal.estimatedAdditionalErrors, 29009);
  assert.equal(
    d.issues.find((i) => i.kind === "Record absent").service,
    "web-gateway",
  );
});

test("filter intersections scope the evidence, including notes for an empty day", async () => {
  const d = await api(
    "service=web-gateway&start=2026-10-19&end=2026-10-19&q=AP-SOUTH",
  ).json();
  assert.equal(d.rows.length, 0);
  assert.equal(d.daily.length, 1);
  assert.equal(d.issues[0].kind, "Record absent");
  assert.equal(d.signal, null);
  for (const q of [
    "start=2026-10-21&end=2026-10-20",
    "service=other",
    "end=2026-02-31",
  ]) {
    assert.equal(api(q).status, 400);
  }
});

test("signal threshold includes exactly 0.50pp and requires complete paired weeks", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({
    ...row,
    date: "2026-10-" + String(i + 1).padStart(2, "0"),
    requests: 200,
    errors: i < 7 ? 1 : 2,
  }));
  assert.equal(view(rows).signal.delta, 0.5);
  assert.equal(view(rows.slice(1)).signal, null);
  assert.equal(view(rows.filter((_, i) => i !== 3)).signal, null);
  assert.equal(view(rows.map((r) => ({ ...r, errors: 1 }))).signal, null);
});

test("watch coverage counts selected services even when their daily records are unavailable", async () => {
  const window = "start=2026-10-17&end=2026-10-30";
  const fleet = await api(window).json();
  assert.deepEqual(fleet.watch, { assessed: 6, selected: 8 });
  const payments = await api(window + "&service=payments-api").json();
  assert.deepEqual(payments.watch, { assessed: 0, selected: 1 });
  assert.equal(payments.signal, null);
  const week = await api("start=2026-10-24&end=2026-10-30").json();
  assert.deepEqual(week.watch, { assessed: 0, selected: 8 });
});

test("a region absent throughout the comparison window prevents a service-wide assessment", () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    ...row,
    date: "2026-10-" + String(i + 1).padStart(2, "0"),
    errors: i < 8 ? 1 : 10,
  }));
  rows.push({ ...row, region: "us-east-1" });
  const range = "start=2026-10-02&end=2026-10-15";
  const all = view(rows, range);
  assert.deepEqual(all.watch, { assessed: 0, selected: 1 });
  assert.equal(all.signal, null);
  const east = view(rows, range + "&q=us-east");
  assert.deepEqual(east.watch, { assessed: 0, selected: 1 });
  assert.deepEqual(east.rows, []);
  const west = view(rows, range + "&q=eu-west");
  assert.deepEqual(west.watch, { assessed: 1, selected: 1 });
  assert.equal(west.signal.service, "search");
});

test("estimates additional failures at current traffic using unrounded baseline counts", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({
    ...row,
    date: "2026-10-" + String(i + 1).padStart(2, "0"),
    requests: i < 7 ? 123 : 3000,
    errors: i < 7 ? 1 : 45,
  }));
  // 315 observed, versus 170.73 expected at 1 failure per 123 requests.
  // Using the rounded baseline (0.81%) would instead estimate 145.
  assert.equal(view(rows).signal.estimatedAdditionalErrors, 144);
});
