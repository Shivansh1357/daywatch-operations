const $ = (id) => document.getElementById(id);
const form = $("filters"),
  fields = form.elements;
const integer = (n) => n.toLocaleString("en-US");
const money = (n) =>
  n === null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const percent = (n) => (n === null ? "—" : n.toFixed(2) + "%");
const shortDate = (date, year = false) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
let state,
  metric = "errorRate",
  generation = 0;
const defaults = new URLSearchParams(location.search);
function selectService(name) {
  fields.service.value = name;
  fields.service.focus();
  refresh();
}
function cell(text, tag = "td") {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function table(id, headers, records) {
  const el = document.createElement("table"),
    head = el.createTHead().insertRow();
  for (const title of headers) head.append(cell(title, "th"));
  const body = el.createTBody();
  for (const record of records) {
    const row = body.insertRow();
    for (const value of record) {
      if (value instanceof Node) row.insertCell().append(value);
      else row.append(cell(value));
    }
  }
  $(id).replaceChildren(el);
}
function chart() {
  if (!state || $("report").hidden) return;
  const w = Math.max(250, $("chart").clientWidth),
    h = 164,
    left = 55,
    right = w - 14,
    top = 8,
    bottom = h - 26;
  const data = state.daily.map((d) => (d.count ? d[metric] : null));
  const max = Math.max(...data.map((n) => n ?? 0)) || 1;
  const x = (i) =>
    data.length === 1
      ? (left + right) / 2
      : left + (i * (right - left)) / (data.length - 1);
  const y = (v) => bottom - (v / max) * (bottom - top);
  let parts = [],
    segment = [];
  function finish() {
    if (!segment.length) return;
    const points = segment.map((p) => p.join(",")).join(" ");
    parts.push(
      '<polygon points="' +
        segment[0][0] +
        "," +
        bottom +
        " " +
        points +
        " " +
        segment.at(-1)[0] +
        "," +
        bottom +
        '" fill="url(#wash)"/><polyline points="' +
        points +
        '" fill="none" stroke="#247659" stroke-width="2.7" stroke-linejoin="round"/>',
    );
    if (segment.length === 1)
      parts.push(
        '<circle cx="' +
          segment[0][0] +
          '" cy="' +
          segment[0][1] +
          '" r="3" fill="#247659"/>',
      );
    segment = [];
  }
  data.forEach((n, i) => {
    if (n === null) finish();
    else segment.push([x(i), y(n)]);
  });
  finish();
  const label = (n) =>
    metric === "errorRate"
      ? n.toFixed(2) + "%"
      : (metric === "cost" ? "$" : "") +
        Intl.NumberFormat("en", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(n);
  const grid = [0, 0.5, 1]
    .map(
      (f) =>
        '<line x1="' +
        left +
        '" x2="' +
        right +
        '" y1="' +
        y(max * f) +
        '" y2="' +
        y(max * f) +
        '" stroke="#dce4da" stroke-dasharray="3 4"/><text x="' +
        (left - 8) +
        '" y="' +
        (y(max * f) + 4) +
        '" text-anchor="end">' +
        label(max * f) +
        "</text>",
    )
    .join("");
  const ticks = [
    ...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1]),
  ]
    .map(
      (i) =>
        '<text x="' +
        x(i) +
        '" y="160" text-anchor="' +
        (data.length === 1
          ? "middle"
          : i === 0
            ? "start"
            : i === data.length - 1
              ? "end"
              : "middle") +
        '">' +
        shortDate(state.daily[i].date) +
        "</text>",
    )
    .join("");
  $("chart").innerHTML =
    '<svg role="img" aria-label="Daily trend. Exact values follow in the daily values table." viewBox="0 0 ' +
    w +
    " " +
    h +
    '" font-family="system-ui" font-size="12" fill="#4d6457"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#70b992" stop-opacity=".45"/><stop offset="1" stop-color="#70b992" stop-opacity=".05"/></linearGradient></defs>' +
    grid +
    parts.join("") +
    ticks +
    "</svg>";
  $("trendHelp").textContent = {
    errorRate: "Failed requests as a share of observed traffic.",
    requests: "Observed requests per day.",
    cost: "USD per day from records with valid spend.",
  }[metric];
}
function render() {
  const { summary: s, signal, watch, stats, issues, rows, daily } = state;
  $("through").textContent = shortDate(state.max, true);
  $("quality").disabled = false;
  $("notesCount").textContent = issues.length;
  const list = document.createElement("ul");
  for (const issue of issues) {
    const li = document.createElement("li");
    li.append(
      cell(issue.kind, "strong"),
      cell(
        shortDate(issue.date) + " · " + issue.service + " · " + issue.region,
        "small",
      ),
      cell(issue.detail, "span"),
    );
    list.append(li);
  }
  $("notesList").replaceChildren(
    issues.length ? list : cell("No recorded issues in this selection.", "p"),
  );
  $("report").hidden = !rows.length;
  $("status").textContent = rows.length
    ? ""
    : issues.length
      ? "No usable records in this selection. Open Data notes to see which observations are missing or withheld."
      : "No usable records match these filters. Adjust the range, change the search or use Reset.";
  if (!rows.length) return;
  $("volume").textContent = Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(s.requests);
  $("volume").title = integer(s.requests);
  $("volumeFoot").textContent =
    stats.length + " reporting service" + (stats.length === 1 ? "" : "s");
  $("rate").textContent = percent(s.errorRate);
  $("errorFoot").textContent = integer(s.errors) + " failed requests";
  $("spend").textContent = money(s.cost);
  $("spendFoot").textContent =
    s.costs + " of " + s.count + " usable records priced";
  let headline, evidence;
  if (signal) {
    const name = signal.service[0].toUpperCase() + signal.service.slice(1);
    headline = name + " error rate is climbing";
    evidence =
      integer(signal.errors) +
      " requests failed on " +
      shortDate(signal.split) +
      "–" +
      shortDate(signal.end) +
      ". The error rate rose from " +
      percent(signal.before) +
      " the previous week to " +
      percent(signal.after) +
      ".";
  } else if (daily.length < 14) {
    headline = "A longer window is needed";
    evidence = "Select at least 14 days to compare two full weeks.";
  } else if (watch.assessed === 0) {
    headline = "Insufficient data to compare";
    evidence =
      "The watch needs a usable record for every selected region each day and some traffic in both weeks.";
  } else {
    headline = "No qualifying increase";
    evidence =
      "Among the services compared, none rose by 0.50 percentage points or more in the latest week.";
  }
  $("signalTitle").textContent = headline;
  $("signalDesc").textContent = evidence;
  $("watchCoverage").textContent =
    watch.assessed +
    " of " +
    watch.selected +
    (watch.selected === 1 ? " service compared" : " services compared");
  $("inspect").hidden = !signal || fields.service.value === signal.service;
  $("signalViz").replaceChildren();
  $("comparison").hidden = !signal;
  if (signal) {
    table(
      "weekTable",
      ["Week starting", "Requests", "Failures", "Error rate"],
      [
        [
          shortDate(signal.prior),
          integer(signal.beforeRequests),
          integer(signal.beforeErrors),
          percent(signal.before),
        ],
        [
          shortDate(signal.split),
          integer(signal.afterRequests),
          integer(signal.errors),
          percent(signal.after),
        ],
      ],
    );
    $("impact").textContent =
      "At the previous week’s error rate, this week’s traffic would imply about " +
      integer(signal.errors - signal.estimatedAdditionalErrors) +
      " failures. Observed failures exceeded that estimate by " +
      integer(signal.estimatedAdditionalErrors) +
      ".";

    const recent = daily
      .filter((d) => d.date >= signal.prior)
      .map((d) => {
        const r = rows.filter(
          (r) => r.service === signal.service && r.date === d.date,
        );
        const requests = r.reduce((a, v) => a + v.requests, 0);
        return requests ? r.reduce((a, v) => a + v.errors, 0) / requests : null;
      });
    const high = Math.max(...recent);
    $("signalViz").innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 200 56">' +
      recent
        .map((n, i) =>
          n === null
            ? ""
            : '<rect x="' +
              (i * 14 + 2) +
              '" y="' +
              (55 - (50 * n) / high) +
              '" width="9" height="' +
              (50 * n) / high +
              '" rx="2" fill="' +
              (i < 7 ? "#80ab84" : "#c8f380") +
              '"/>',
        )
        .join("") +
      "</svg>";
    $("signalViz").append("+" + signal.delta.toFixed(2) + " percentage points");
  }
  table(
    "days",
    ["Date", "Requests", "Errors", "Error rate", "Spend"],
    daily.map((d) => [
      shortDate(d.date),
      d.count ? integer(d.requests) : "—",
      d.count ? integer(d.errors) : "—",
      percent(d.errorRate),
      money(d.cost),
    ]),
  );
  table(
    "table",
    [
      "Service",
      "Region",
      "Requests",
      "Errors",
      "Error rate",
      "Peak daily p95",
      "Spend",
    ],
    stats.map((v) => {
      const btn = cell(v.name, "button");
      btn.className = "service";
      btn.onclick = () => selectService(v.name);
      return [
        btn,
        v.regions.join(", "),
        integer(v.requests),
        integer(v.errors),
        percent(v.errorRate),
        v.peak === null ? "—" : v.peak + " ms",
        money(v.cost),
      ];
    }),
  );
  chart();
}
async function refresh(initial = false) {
  const version = ++generation;
  $("quality").disabled = true;
  const params = initial
    ? new URLSearchParams(defaults)
    : new URLSearchParams(new FormData(form));
  if (!initial && !form.reportValidity()) {
    $("report").hidden = true;
    $("status").textContent = "Choose dates within the dataset.";
    return;
  }
  for (const k of [...params.keys()]) if (!params.get(k)) params.delete(k);
  $("report").hidden = true;
  $("status").textContent = "Loading usage…";
  try {
    const res = await fetch("/api/usage?" + params);
    const result = await res.json();
    if (version !== generation) return;
    if (!res.ok) throw Error(result.error || "Unable to load usage.");
    state = result;
    fields.service.replaceChildren(
      new Option("All services", ""),
      ...state.services.map((s) => new Option(s, s)),
    );
    fields.service.value = params.get("service") || "";
    fields.q.value = params.get("q") || "";
    for (const k of ["start", "end"]) {
      fields[k].min = state.min;
      fields[k].max = state.max;
      fields[k].value = state[k];
    }
    if (params.get("start") === state.min) params.delete("start");
    if (params.get("end") === state.max) params.delete("end");
    history.replaceState(
      null,
      "",
      location.pathname + (params.size ? "?" + params : ""),
    );
    render();
  } catch (err) {
    if (version === generation) {
      $("status").textContent = err.message + " Use Reset to reload.";
      $("report").hidden = true;
    }
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  refresh();
};
form.onchange = (e) => {
  if (e.target !== fields.q) refresh();
};
fields.q.oninput = () => refresh();
$("reset").onclick = () => {
  location.assign(location.pathname);
};
$("quality").onclick = () => $("notes").showModal();
$("close").onclick = () => $("notes").close();
$("inspect").onclick = () => selectService(state.signal.service);
for (const tab of document.querySelectorAll("[data-metric]"))
  tab.onclick = () => {
    metric = tab.dataset.metric;
    document
      .querySelectorAll("[data-metric]")
      .forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
    chart();
  };
$("export").onclick = () => {
  const keys = [
    "date",
    "service",
    "region",
    "requests",
    "errors",
    "p95_ms",
    "cost_usd",
  ];
  const csv = [
    keys.join(","),
    ...state.rows.map((r) => keys.map((k) => r[k] ?? "").join(",")),
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "daywatch-" + state.start + "-" + state.end + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
new ResizeObserver(chart).observe($("chart"));
refresh(true);
