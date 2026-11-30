import raw from "../data/service-usage.json" with { type: "json" };
import { clean, report } from "./usage.js";
const data = clean(raw);
export function usage(request) {
  if (request.method !== "GET")
    return Response.json(
      { error: "Use GET." },
      { status: 405, headers: { Allow: "GET" } },
    );
  try {
    return Response.json(report(data, new URL(request.url).searchParams));
  } catch (err) {
    if (err instanceof RangeError)
      return Response.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
