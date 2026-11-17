import { readFile } from "node:fs/promises";
import { movies } from "../movie-sources.js";
import { mergeMovies, catalogStats } from "../catalog-core.js";
let snapshot = { films: [] };
try {
  snapshot = JSON.parse(
    await readFile(new URL("../data/catalog.json", import.meta.url), "utf8"),
  );
} catch {}
console.log(
  JSON.stringify(catalogStats(mergeMovies(movies, snapshot.films)), null, 2),
);
