import http from "node:http";
import { readFile } from "node:fs/promises";
import { usage } from "./lib/api.js";
const assets = new Map([
  ["/", "index.html"],
  ["/project-notes", "project-notes.html"],
  ["/app.js", "app.js"],
  ["/style.css", "style.css"],
  ["/icon.svg", "icon.svg"],
]);
const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
};
const port = Number(process.env.PORT || 3000);
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/api/usage") {
        const response = usage(new Request(url, { method: req.method }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        return res.end(await response.text());
      }
      const file = assets.get(url.pathname);
      if (!file) {
        res.writeHead(404);
        return res.end("Page not found");
      }
      const body = await readFile(new URL("./public/" + file, import.meta.url));
      res.writeHead(200, { "Content-Type": types[file.split(".").pop()] });
      res.end(body);
    } catch {
      res.writeHead(500);
      res.end("Request failed");
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log("Daywatch running at http://127.0.0.1:" + port),
  );
