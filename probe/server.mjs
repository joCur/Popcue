import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";

const base = { id: 1, title: "Jumanji: Open World", releaseDate: "2027-02-04", poster: null };
const film = {
  ...base,
  description: "Unsere Helden sind schon einmal aus Jumanji entkommen.",
  runtime: 121,
  genres: [{ id: 12, name: "Adventure" }],
  trailer: { youtubeId: "D0pAC2qUCe4" },
};
const answers = {
  "/api/health": { status: "ok", time: new Date().toISOString(), version: "0.0.0" },
  "/api/sign-in-methods": { apple: false, google: false, development: false },
  "/api/auth/get-session": null,
  "/api/countries": { countries: [{ code: "US", name: "United States" }] },
  "/api/films": { films: [{ ...base, year: 2027 }] },
  "/api/films/1": film,
};
const types = { ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf" };
const dist = "apps/mobile/dist";

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  console.log(req.method, req.url);
  if (pathname in answers) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(answers[pathname]));
  }
  if (pathname.startsWith("/api/")) {
    return res.writeHead(404).end();
  }
  const body = await readFile(join(dist, pathname)).catch(() => readFile(join(dist, "index.html")));
  res.writeHead(200, { "content-type": types[extname(pathname)] ?? "text/html" });
  res.end(body);
}).listen(3000);
