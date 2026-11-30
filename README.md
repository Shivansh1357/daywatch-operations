# Daywatch

A ten-minute morning briefing for an operations lead. Start with the reliability watch, inspect the affected service, then use the daily trend and source records to decide whether to escalate.

**[Open the live dashboard](https://daywatch-shivansh1357.netlify.app)** · [Product and architecture decisions](docs/decisions.md)

![Morning briefing showing the Search alert, comparison coverage, fleet totals, and daily error trend.](docs/morning-briefing.png)

## Run it

From this checkout with Node.js 22.12 or later installed, run `npm start`. Open **http://127.0.0.1:3000**. No install, API key, database, or network connection is needed. Set `PORT` to use a different port. Run `npm test` for the data and API tests.

## Try one investigation

1. Open the full dataset. Search had **42,156 failed requests** on October 24–30. Its error rate rose from **0.84% to 2.70%**, a **1.85 percentage-point** increase calculated before rounding.
2. Expand **Compare the two weeks**. Search handled fewer requests in the second week. Its new traffic volume at the earlier failure rate would imply about 13,147 failures, compared with the observed 42,156.
3. Choose **Inspect service**. The cards, chart, breakdown, export and data notes now refer to Search. Switch the chart to **Requests** to check whether traffic grew alongside failures. Expand **Daily values** for the numbers.
4. Open **Data notes**. The negative Search cost on October 9 was excluded from spend. Its traffic still contributes to the error rate. Copy the page URL to share the same filters.

Compare two services over the same fortnight. [Payments](https://daywatch-shivansh1357.netlify.app/?service=payments-api&start=2026-10-17) has 13 usable days and cannot be assessed. [Ledger](https://daywatch-shivansh1357.netlify.app/?service=ledger&start=2026-10-17) has all 14 days and stays below the increase threshold. The watch tells the lead which conclusion the data supports.

## Accounting for the rough edges

The [supplied fixture](https://hiring.safeai.global/datasets/service-usage.json) is preserved verbatim in `data/service-usage.json`. It covers October 1–30, 2026.

| Observation | Treatment |
| --- | --- |
| Identical payments row on Oct 12 | Count once. |
| Mixed-case Payments-API on Oct 19 collides with a different payments row | Normalize the name and withhold both conflicting records. The source does not identify an authoritative version. |
| No web-gateway row on Oct 19 | Flag the missing observation. Do not infer an owner for either conflicting payments record. |
| Two missing daily p95 values | Keep valid request, error and cost fields. Display unavailable latency as a dash. |
| Negative Search spend on Oct 9 | Keep the raw amount for audit, exclude it from reported spend and show spend coverage. A billing adjustment is plausible. |

**Reconciliation:** 241 source records − 1 repeat − 2 conflicting records = **238 usable**. These contain **44,133,921 requests**, **167,073 errors**, and **$16,616.27** across 237 priced records. Missing observations make these observed totals. Daily p95 values cannot be combined into a monthly p95, so the breakdown labels the maximum observed daily value explicitly.

## How it fits together

`lib/usage.js` cleans the fixture and produces one filtered report. `lib/api.js` exposes it through a standard Request/Response handler. The local HTTP server and the Netlify function call the same handler. A buildless browser client renders the response. GitHub Actions runs the Node tests on pushes and pull requests.

`GET /api/usage` accepts optional `service`, `start`, `end`, and `q`. Dates are inclusive ISO calendar dates within the source window. Search is a case-insensitive substring over service and region. Filters intersect. Invalid bounds or service return HTTP 400. A valid empty selection returns HTTP 200 with empty rows, applicable notes and a null error rate.

Example: [/api/usage?service=search&start=2026-10-17&end=2026-10-30](https://daywatch-shivansh1357.netlify.app/api/usage?service=search&start=2026-10-17&end=2026-10-30)

## Assessment answers

### What did you build?

I built Daywatch, a morning dashboard that helps an operations lead decide which service to investigate. It shows that Search handled fewer requests in the final week but had about 29,000 more failures than its previous error rate would predict, and it flags services where missing data prevents a reliable comparison.

### How did you use the coding agent?

I used Codex to inspect the dataset, build the API and dashboard, and test the deployed app. I asked it to review the result from an operator’s perspective, which caught a misleading message for Payments. A missing day had prevented the comparison, so we changed the dashboard to say that explicitly.

### What would you change with more time?

I’d test the alert against past incidents and each service’s reliability target. A service can stay unhealthy for two weeks without getting worse, and I’d want the morning briefing to catch that too.
