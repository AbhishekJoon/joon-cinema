import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
export const publicFiles = new Set([
  "index.html",
  "infopage.html",
  "home.css",
  "images/joon-cinema-mark.svg",
  "watch-free.html",
  "watch-free.css",
  "watch-free.js",
  "movie-sources.js",
  "catalog-core.js",
  "tmdb-client.js",
  "youtube-player.js",
  "session.js",
  "sign-in.js",
  "landing.js",
  "account.css",
  "theme.css",
  "regions.js",
  "data/catalog.json",
  "data/import-report.json",
]);
export const types = {
  ".json": "application/json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};
export function createServer() {
  return http.createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405);
      res.end();
      return;
    }
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const file = pathname === "/" ? "index.html" : pathname.slice(1);
      if (
        !publicFiles.has(file) &&
        !/^(images|logo|assets)\/[^/\\]+$/.test(file)
      )
        throw new Error("Not public");
      const target = path.resolve(root, file);
      if (
        path.relative(root, target).startsWith("..") ||
        !types[path.extname(file).toLowerCase()]
      )
        throw new Error("Invalid path");
      const body = await readFile(target);
      res.writeHead(200, {
        "Content-Type": types[path.extname(file).toLowerCase()],
        "Content-Length": body.length,
        "Cache-Control": "no-cache",
      });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const port = Number(process.env.PORT || 8000);
  const host = process.env.HOST || "127.0.0.1";
  const server = createServer();
  server.on("error", (error) => {
    console.error(
      error.code === "EADDRINUSE"
        ? `Port ${port} is in use. Open http://${host}:${port}, or set another PORT before running npm run dev.`
        : error.message,
    );
    process.exitCode = 1;
  });
  server.listen(port, host, () =>
    console.log(`Joon Cinema: http://${host}:${port} (Ctrl+C to stop)`),
  );
}
