# Decision record

These six accepted decisions cover the product, data contract, operational signal, investigation workflow, runtime, and verification strategy. Each includes the trade-off and a reason to revisit it.

## ADR 001 · Design for the morning escalation decision

**Context.** An operations lead has ten minutes and eight services. A wall of charts makes the reader discover the incident every morning.

**Decision.** Lead with the largest qualifying deterioration. Show request volume, request-weighted error rate, and reported spend. Order the service list by failed requests. The alert measures the change in reliability while the list shows absolute impact. One click scopes the evidence to the flagged service.

**Consequence.** A small service can deteriorate sharply while a large, stable service accounts for more failures. Showing both perspectives lets the lead choose whom to contact. A persistent incident can drop off the change watch once both weeks are equally bad. The absolute error rate and failure counts remain visible.

**Revisit when** operators supply service objectives or identify another decision that takes priority in the first ten minutes.

## ADR 002 · Keep the source immutable and make uncertainty visible

**Context.** A duplicate inflates totals. The conflicting payments row resembles another service, but no source identifier establishes its owner.

**Decision.** Use normalized service, region and date as the daily business key. Collapse identical observations. Withhold all variants of a conflict. Track expected calendar days per observed service-region series. Preserve raw input, report decisions in slice-specific notes, and retain independent metrics when latency or spend is unusable.

**Consequence.** The result is reproducible regardless of row order, but observed totals undercount traffic when records are withheld. Choosing the first or last conflicting row would hide uncertainty behind an ingestion-order dependency. Treating negatives as credits would reduce reported spend without confirmation. Excluding them could overstate net billing, so the KPI is explicitly reported spend, with a coverage count.

**Revisit when** the producer supplies revision IDs, activation dates, or documented credit semantics. The expected daily cadence currently assumes each observed series spans the fixture.

## ADR 003 · Use interpretable units and paired calendar weeks

**Context.** Averaging service percentages gives light and heavy traffic equal influence. Weekends have different volume. Averaging daily p95s also cannot recover a population percentile.

**Decision.** Divide summed errors by summed requests. Represent a zero denominator as unavailable. Add spend in integer cents. Present peak daily p95 with its unit. Compare the trailing seven days ending at the selected end date with the preceding seven within the selection. Require daily coverage across the included service regions, nonzero traffic in both periods and an increase of at least 0.50 percentage points. Rank candidates by absolute percentage-point change.

**Consequence.** Both windows contain each weekday once. A one-day or incomplete selection still supports exploration but cannot support this comparison. Low-volume noise can qualify, and the threshold may miss smaller changes on critical services. Display the two rates and keep the flag advisory. The rounded displayed rates can differ by 0.01 point from the separately rounded delta.

**Impact estimate.** Compare observed failures with current requests multiplied by the preceding week’s unrounded failure rate. An operator can separate a traffic-volume increase from a change in observed reliability. Changes in request mix can still move the rate. This comparison alone cannot identify the incident cause or the number of affected users.

**Coverage check.** The October 19 gap leaves Payments and Web Gateway ineligible for the final comparison. Show how many selected services could be assessed, including when none can. A quiet result can justify moving to the next service. Missing evidence calls for checking the feed.

**Revisit when** there is enough history and incident feedback to evaluate thresholds by service.

## ADR 004 · Keep investigation and handoff on the same slice

**Context.** A lead may need to send a colleague the exact observation or reconcile spend offline. Filters applied only to a chart would invite apparently contradictory numbers.

**Decision.** The server intersects service, inclusive date bounds and text search before calculating metrics, trends and signals. Apply the same predicates to the audit trail. Reflect filters in the URL and export the selected cleaned records as CSV. Pair each chart with a keyboard-accessible daily table.

**Consequence.** An empty service-day can still have a useful data note. A shared URL reproduces a slice against this immutable fixture. CSV includes missing cells for unknown values. A future mutable dataset would need snapshot IDs to preserve that replay guarantee.

**Revisit when** multiple snapshots or richer query semantics become necessary.

## ADR 005 · Share one reporting path across local and hosted runs

**Context.** A reviewer should be able to clone and run the app in one command. The fixture is about 31 KB and has no write path.

**Decision.** Use Node built-ins, plain browser modules, and an immutable JSON fixture. Normalize once per process or function instance. Local HTTP and Netlify adapt the same Web Request/Response handler. Use the existing personal deployment account for a working API-backed preview.

**Consequence.** There are no application dependencies, migrations or build steps for local startup. The API returns the rows required by export as well as the aggregates, and performs in-memory scans. At this scale simplicity outweighs caching complexity. A much larger feed would increase latency and response size.

**Revisit when** ingestion becomes continuous or responses become too large. Preserve the HTTP contract while moving aggregation and pagination behind it.

## ADR 006 · Test the decisions that can mislead the operator

**Context.** A plausible number can survive a visual review even if double-counted. Conversely, a correct API can still produce a broken drill-down or mobile layout.

**Decision.** Use constructed records to isolate weighted rates, deduplication, missing values, thresholds and window completeness. Pin a reconciliation against the original fixture. Exercise the HTTP handler's filter and error behavior. Run tests in CI and check the actual deployment and browser interactions separately.

**Consequence.** Fixture changes trigger a deliberate accounting review. A browser smoke check catches integration mistakes outside the unit tests. It is a release-time check rather than a runtime dependency.

**Revisit when** the interface grows enough that repeating the browser walkthrough becomes a release bottleneck.
