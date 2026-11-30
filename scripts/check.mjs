import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { movies } from "../movie-sources.js";
import { freeOptions, safeUrl } from "../catalog-core.js";
for (const file of (await readdir(".")).filter((file) => file.endsWith(".js")))
  execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
for (const movie of movies) {
  if (
    !movie.id ||
    !movie.year ||
    !movie.title ||
    !movie.options.length ||
    freeOptions(movie.options).length !== movie.options.length
  )
    throw new Error("Invalid starter: " + movie.title);
  for (const option of movie.options) {
    if (!option.checkedAt || !safeUrl(option.evidenceUrl))
      throw new Error("Missing verification: " + movie.title);
    if (
      option.youtubeId &&
      (!/^[a-zA-Z0-9_-]{11}$/.test(option.youtubeId) || !option.publisher)
    )
      throw new Error("Invalid upload: " + movie.title);
  }
}
const html = await readFile("watch-free.html", "utf8");
if ((html.match(/type="search"/g) || []).length !== 1)
  throw new Error("Expected one search input");
console.log(`Syntax and ${movies.length} curated full-film entries checked.`);
