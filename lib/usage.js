const DAY = 86400000;
export const shift = (date, days) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const rate = (errors, requests) =>
  requests ? (100 * errors) / requests : null;

export function clean(raw) {
  const groups = new Map(),
    issues = [],
    rows = [];
  const note = (r, kind, detail) =>
    issues.push({
      date: r.date,
      service: r.service,
      region: r.region,
      kind,
      detail,
    });
  for (const input of raw) {
    const r = { ...input, service: input.service.trim().toLowerCase() };
    if (r.service !== input.service)
      note(r, "Name normalized", input.service + " → " + r.service);
    const key = [r.date, r.service, r.region].join("|");
    if (!groups.has(key)) groups.set(key, []);
    const group = groups.get(key);
    if (
      group.some((other) =>
        ["requests", "errors", "p95_ms", "cost_usd"].every(
          (k) => other[k] === r[k],
        ),
      )
    ) {
      note(
        r,
        "Duplicate removed",
        "One identical service, region and day record was dropped.",
      );
    } else group.push(r);
  }
  for (const group of groups.values()) {
    const [r] = group;
    if (group.length > 1) {
      note(
        r,
        "Conflict excluded",
        group.length +
          " different records share this key. All are withheld from totals.",
      );
      continue;
    }
    if (r.cost_usd < 0) {
      note(
        r,
        "Spend excluded",
        "Negative amount held for review. Other metrics retained.",
      );
      r.cost_usd = null;
    }
    if (r.p95_ms === null)
      note(
        r,
        "Latency missing",
        "Daily p95 unavailable. Other metrics retained.",
      );
    rows.push(r);
  }
  // The fixture reports a daily series per service and region. Flag absent
  // source keys independently of keys present but withheld for a conflict.
  const observedDates = raw.map((r) => r.date).sort();
  const dates = [];
  for (
    let d = observedDates[0];
    d && d <= observedDates.at(-1);
    d = shift(d, 1)
  )
    dates.push(d);
  const series = new Map(
    raw.map((r) => [
      [r.service.trim().toLowerCase(), r.region].join("|"),
      { service: r.service.trim().toLowerCase(), region: r.region },
    ]),
  );
  for (const { service, region } of series.values()) {
    for (const date of dates)
      if (!groups.has([date, service, region].join("|"))) {
        note(
          { service, region, date },
          "Record absent",
          "Expected daily series has no source record. Traffic and spend are unknown.",
        );
      }
  }
  return {
    rows,
    dates,
    series: [...series.values()],
    services: [...new Set([...series.values()].map((s) => s.service))].sort(),
    issues: issues.sort((a, b) => a.date.localeCompare(b.date)),
    sourceCount: raw.length,
  };
}

function summarize(rows) {
  let requests = 0,
    errors = 0,
    cents = 0,
    costs = 0,
    peak = null;
  for (const r of rows) {
    requests += r.requests;
    errors += r.errors;
    if (r.cost_usd !== null) {
      cents += Math.round(r.cost_usd * 100);
      costs++;
    }
    if (r.p95_ms !== null) peak = Math.max(peak ?? 0, r.p95_ms);
  }
  return {
    requests,
    errors,
    errorRate: rate(errors, requests),
    cost: costs ? cents / 100 : null,
    costs,
    count: rows.length,
    peak,
  };
}

export function report(data, params) {
  const { dates, services } = data;
  const min = dates[0],
    max = dates.at(-1);
  const start = params.get("start") || min,
    end = params.get("end") || max;
  if (!dates.includes(start) || !dates.includes(end) || start > end)
    throw new RangeError("Choose a valid range inside the dataset.");
  const service = params.get("service"),
    q = (params.get("q") || "").trim().toLowerCase();
  if (service && !services.includes(service))
    throw new RangeError("Unknown service.");
  const matchesSeries = (r) =>
    (!service || service === r.service) &&
    (r.service + " " + r.region).includes(q);
  const matches = (r) => r.date >= start && r.date <= end && matchesSeries(r);
  const rows = data.rows.filter(matches);
  const daily = dates
    .filter((d) => d >= start && d <= end)
    .map((date) => ({
      date,
      ...summarize(rows.filter((r) => r.date === date)),
    }));
  const stats = services
    .map((name) => {
      const selected = rows.filter((r) => r.service === name);
      return {
        name,
        regions: [...new Set(selected.map((r) => r.region))],
        ...summarize(selected),
      };
    })
    .filter((s) => s.count)
    .sort((a, b) => b.errors - a.errors);
  // Use the source series inventory. A region missing for the entire window
  // should still count toward the service's expected daily observations.
  const expectedRegions = new Map();
  for (const series of data.series.filter(matchesSeries)) {
    expectedRegions.set(
      series.service,
      (expectedRegions.get(series.service) ?? 0) + 1,
    );
  }
  const watch = { assessed: 0, selected: expectedRegions.size };
  const split = shift(end, -6),
    prior = shift(end, -13),
    signals = [];
  if (prior >= start)
    for (const s of stats) {
      const window = rows.filter(
        (r) => r.service === s.name && r.date >= prior,
      );
      if (window.length !== 14 * expectedRegions.get(s.name)) continue;
      const before = summarize(window.filter((r) => r.date < split)),
        after = summarize(window.filter((r) => r.date >= split));
      if (!before.requests || !after.requests) continue;
      watch.assessed++;
      const delta = after.errorRate - before.errorRate;
      if (delta >= 0.5)
        signals.push({
          service: s.name,
          before: before.errorRate,
          after: after.errorRate,
          delta,
          prior,
          split,
          end,
          beforeRequests: before.requests,
          afterRequests: after.requests,
          beforeErrors: before.errors,
          errors: after.errors,
          estimatedAdditionalErrors: Math.round(
            after.errors - (after.requests * before.errors) / before.requests,
          ),
        });
    }
  signals.sort((a, b) => b.delta - a.delta);
  return {
    min,
    max,
    start,
    end,
    services,
    summary: summarize(rows),
    daily,
    stats,
    watch,
    signal: signals[0] ?? null,
    issues: data.issues.filter(matches),
    rows,
    sourceCount: data.sourceCount,
  };
}
